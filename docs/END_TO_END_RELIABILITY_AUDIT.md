# Sojourn — Milestone 2: End-to-End Coordination, State-Machine & Reliability Audit

**Audit Date:** 2026-12-17  
**Baseline Commit:** `8d6beca` (`audit(data): milestone 1 facility data integrity audit and provenance labels`)  
**Scope:** Full local end-to-end coordination workflow (`frontend/src/*`, `backend/sojourn/*`, `backend/local_server.py`, `cedar/*`) without modifying backend production logic.

---

## 1. Executive Summary

Sojourn's core coordination promise — *helping families submit minimal needs, gating facilities via Cedar policies and freshness thresholds, dispatching timed operator requests, reserving capacity atomically on acceptance, rerouting on rejection/timeout, and verifying arrival* — **works reliably within its stated local-demo boundaries** for normal, rejection, timeout, cancellation, no-show, idempotency, and last-bed-race flows.

However, the audit identified **four notable reliability/security gaps** that must be understood before any production or DynamoDB Local transition:
1. **Local Moto `update_item` vs `transact_write_items` Race (P1 in Moto / N/A in real DynamoDB):** `local_server._LocalMotoClientWrapper` serializes only `transact_write_items` with an `RLock`, leaving `update_item` (`confirm_arrival`, `close_attempt_conditionally`) unlocked. Under concurrent `cancel_referral` + `confirm_arrival` in Moto, both operations succeeded once (`['ADMITTED', 'CANCELLED']` in `task-789`).
2. **Unredacted `POST /referrals` Response (P2):** While `GET /referrals` and `GET /referrals/{id}` apply `_redact_referral_for_lookup`, `POST /referrals` returns `result["referral"].model_dump(mode="json")` unredacted, exposing `referralCode` while `status == "ATTEMPTING"` as well as `clientRequestId` and `clientSessionId`.
3. **Ephemeral In-Process Persistence (P2 — Demo Boundary):** Under Moto `mock_aws()`, backend process restart wipes all referrals, attempts, idempotency keys, and audit logs, re-seeding `facilities.seed.json`.
4. **Simulated Unauthenticated Operator Identity & Unauthenticated Lookup (P2 — Demo Boundary):** `X-Operator-Id` is a trusted simulated header (`SIMULATED_OPERATORS`) and `GET /referrals/{id}` requires no session token.

---

## 2. Actual Workflow & State-Transition Diagram

### Component-to-Backend Mapping
- **Attendant Submission & Validation:** `TriageView.tsx` → `POST /referrals` → `referrals_handler` (`api.py`) → `assert_no_forbidden_pii` + `CreateReferralRequest` (`domain.py`) → `SojournService.create_referral` (`service.py`).
- **Idempotency:** `SojournService.create_referral` computes SHA-256 `requestHash` and calls `DynamoDBRepository.create_referral_idempotent_tx` (`TransactWriteItems` on `sojourn-idempotency` + `sojourn-referrals`).
- **Eligibility & Ranking:** `SojournService._dispatch_next_attempt` → `rank_candidates` (`matcher.py`) → `CedarPolicyEngine.evaluate_admission` (`cedar_engine.py`) → deterministic score (`FRESHNESS_WEIGHTS` + capacity + distance + suitability).
- **Attempt Dispatch:** `DynamoDBRepository.start_attempt_tx` (`TransactWriteItems`: `Put` attempt + `Update` referral `status=ATTEMPTING`, `activeAttemptId`, `triedFacilityIds`, `version+1`).
- **Operator Inbox & Actions:** `OperatorConsole.tsx` → `GET /facilities/{id}/attempts`, `POST /attempts/{id}/accept`, `POST /attempts/{id}/reject`, `POST /facilities/{id}/verify`, `POST /facilities/{id}/pause` → `attempts_handler` / `facilities_handler` → `CedarPolicyEngine.evaluate_operator_action` → `accept_attempt_tx` / `close_attempt_conditionally` / `update_facility_verification`.
- **Timeout & Rerouting:** `local_server._expiry_worker` (1s interval) & `POST /ops/sweep` & `POST /referrals/{id}/tick` → `SojournService.sweep_expired_attempts` → `tick_referral` → `close_attempt_conditionally(..., require_expired_ms=now_ms)` → `_dispatch_next_attempt`.
- **Arrival, Cancel & No-Show:** `POST /referrals/{id}/arrive` (`mark_referral_status`), `POST /referrals/{id}/cancel` (`release_confirmed_capacity_tx` if `CONFIRMED`, else `close_attempt_conditionally` + `mark_referral_status`), `POST /referrals/{id}/no-show` (`release_confirmed_capacity_tx`).

### Actual Persisted State-Transition Diagram
```mermaid
stateDiagram-v2
    [*] --> CREATED: POST /referrals (PutItem / Idempotent TX)
    CREATED --> ATTEMPTING: start_attempt_tx (Attempt #1 PENDING)
    CREATED --> EXHAUSTED: No Cedar-ALLOW facilities
    ATTEMPTING --> CONFIRMED: accept_attempt_tx (Attempt ACCEPTED, beds -= headcount)
    ATTEMPTING --> ATTEMPTING: reject_attempt / tick_referral timeout -> next candidate
    ATTEMPTING --> EXHAUSTED: reject_attempt / timeout & no candidates left
    ATTEMPTING --> CANCELLED: cancel_referral (closes active attempt, beds unchanged)
    CONFIRMED --> ADMITTED: confirm_arrival (code + docs check, UpdateItem)
    CONFIRMED --> CANCELLED: release_confirmed_capacity_tx (beds += headcount)
    CONFIRMED --> NO_SHOW: release_confirmed_capacity_tx (beds += headcount)
    ADMITTED --> [*]
    EXHAUSTED --> [*]
    CANCELLED --> [*]
    NO_SHOW --> [*]
```

---

## 3. Scenario A — Successful Referral
- **Verified in:** `test_scenario_a_happy_path_and_metrics_consistency` (`backend/tests/test_milestone2_audit.py`) and live browser audit (`0ccdba17-c43f-4893-95e9-9b9390b60d79`).
- **Observed flow:** `POST /referrals` returned `201` with `status: "ATTEMPTING"` and Attempt #1 (`PENDING`). Operator inbox (`GET /facilities/{fid}/attempts?status=PENDING`) listed the attempt. `GET /referrals/{id}` returned `referralCode: null` before acceptance. `POST /attempts/{aid}/accept` with `X-Operator-Id` returned `200`, set `status: "CONFIRMED"`, and decremented `verifiedAvailableBeds` by `headcount` (`2`). Subsequent `GET /referrals/{id}` returned `referralCode: "SJN-..."`. `POST /referrals/{id}/arrive` with matching code and `requiredDocumentsVerifiedInPerson: true` transitioned to `ADMITTED` with `admittedAt` set. `GET /ops/metrics` reported `totalRequests: 1`, `confirmedPlacements: 1`, `verifiedArrivals: 1`.

---

## 4. Scenario B — Facility Rejection & Rerouting
- **Verified in:** `test_scenario_b_all_four_rejections_and_exhaustion`.
- **Observed flow:** Dispatched across all 6 eligible simulated facilities using all 4 `RejectReason` values (`FULL`, `ELIGIBILITY_MISMATCH`, `MAINTENANCE`, `OTHER`). Each rejection persisted `AttemptStatus.REJECTED` + `rejectReason`, left `verifiedAvailableBeds` untouched, rejected subsequent late `accept_attempt` with `409 ConflictError`, and linked `sequence: N+1` to the same `referralId`. Only after all 6 eligible facilities rejected did the referral transition to `EXHAUSTED` with `activeAttemptId: None` and `confirmedFacilityId: None`.

---

## 5. Scenario C — Timeout & Late Responses
- **Verified in:** `test_scenario_c_timeout_late_accept_and_worker_recovery` and live browser run (`ref-917e8fc2d2`).
- **Observed flow:** With `timeout_seconds=10` and `MutableClock` advanced by `11s`, `sweep_expired_attempts()` marked Attempt #1 `TIMED_OUT` (`expiresAtEpochMs <= now_ms`) and dispatched Attempt #2 (`PENDING`) to the next candidate. A late `accept_attempt` on Attempt #1 failed with `409 ConflictError` (`ConditionalCheckFailed`) and left facility capacity untouched. A referral cannot be confirmed by two facilities.

---

## 6. Worker & Restart Recovery Findings
- **Case A (Worker Interruption):** Stopping sweeps while Moto DB remains active leaves pending attempts expired-by-clock; resuming `sweep_expired_attempts()` (or `local_server._expiry_worker`) sweeps all due attempts idempotently without creating duplicate attempts.
- **Case B & C (Backend / Full Demo Restart):** Verified via `test_restart_recovery_moto_ephemerality` (two fresh `local_server` subprocesses). Under Moto (`mock_aws`), **0 referrals survive** a backend restart and all 11 facilities reset to `facilities.seed.json`. Durable persistence requires DynamoDB Local or AWS DynamoDB (`DYNAMODB_ENDPOINT_URL`).

---

## 7. Scenario D — Cancellation & No-Show
- **Verified in:** `test_scenario_d_cancel_noshow_and_concurrent_cancel_vs_arrive`.
- **Observed flow:**
  - Cancelling `ATTEMPTING` transitions to `CANCELLED`, closes active attempt, and leaves beds unchanged.
  - Cancelling `CONFIRMED` atomically restores `verifiedAvailableBeds += headcount` once; repeated cancel raises `ConflictError` without double-restoration.
  - `mark_no_show` on `CONFIRMED` transitions to `NO_SHOW` and restores beds once; repeated `mark_no_show` raises `ConflictError`.
  - Late `confirm_arrival` on `CANCELLED` raises `ConflictError`.
  - **Concurrency anomaly in Moto:** In `task-789`, concurrent `cancel_referral` (`transact_write_items`) and `confirm_arrival` (`update_item`) on a `CONFIRMED` referral in un-wrapped Moto produced `['ADMITTED', 'CANCELLED']` due to Moto's lack of cross-API in-memory locking (passed on subsequent runs `task-800` and `task-818`).

---

## 8. Scenario E — Capacity & Concurrency
- **Verified in:** `test_scenario_e_capacity_concurrency_and_idempotency` (and `test_concurrency.py`).
- **Observed results (Moto + `_TxLockWrapper`):**
  - **Final available bed (1 bed, 2 concurrent `accept_attempt`):** Outcomes `['CONFLICT', 'OK']`, final `verifiedAvailableBeds == 0`.
  - **Capacity update while pending:** Reducing `dusib-584` from `4` beds to `1` bed while a `headcount=2` attempt was `PENDING` blocked acceptance (`ConflictError` / `PermissionError`).
- **Moto vs Real DynamoDB Distinction:** Moto runs in-process Python dictionaries and requires an `RLock` around `transact_write_items` (`_LocalMotoClientWrapper`) to avoid Python-level races. **Real DynamoDB Local and AWS DynamoDB concurrency remain unverified** in this Windows-native environment without Docker.

---

## 9. Idempotency Findings
- **Verified in:** `test_scenario_e_capacity_concurrency_and_idempotency` and `test_release_gate.py`.
- Same `clientRequestId` + same `clientSessionId` + same payload returns `deduplicated: True` (HTTP `200`).
- Same `clientRequestId` + different `clientSessionId` (`sess-1` vs `sess-2`) creates two distinct referrals (`deduplicated: False`).
- Same key + different payload raises `409 ConflictError` (`IdempotencyPayloadMismatch`).

---

## 10. Operator-Control Findings (Scenario F)
- **Verified in:** `test_scenario_f_and_g_operator_controls_and_security`.
- Intake pause (`POST /facilities/dusib-584/pause`) sets `acceptingRequests: false`; cross-facility operator (`op-rajgariya` on `dusib-584`) is denied by Cedar (`403 FORBIDDEN`).
- Invalid referral lookup returns `404`; invalid referral code on `/arrive` returns `400`; repeated `/arrive` returns `409`.
- **Demo limitation:** `X-Operator-Id` is a client-supplied header mapped to `SIMULATED_OPERATORS` without cryptographic auth.

---

## 11. Privacy & Security Findings (Scenario G)
- Nested PII (`aadhaar`, `abha`, `uid`, `uhid`, `diagnosis`, `phone`, `mobile`, `email`) and payloads `>16 KB` are rejected with `400 BAD_REQUEST`.
- `GET /referrals/{id}` redacts `referralCode` prior to `CONFIRMED`/`ADMITTED`, and strips group booleans (`hasWomenOrChildren`, `soloMale`, `elderlyPresent`, `wheelchairRequired`), `clientRequestId`, and `clientSessionId`.
- **Gap:** `POST /referrals` returns `result["referral"].model_dump(mode="json")` unredacted, exposing `referralCode` while `ATTEMPTING` and internal session/request IDs.

---

## 12. Frontend-to-Backend Consistency (Scenario H — Live Browser)
- **Verified via:** `browser` subagent (`0ccdba17-c43f-4893-95e9-9b9390b60d79`) on `http://127.0.0.1:5197/`.
- **Observed:**
  - Overview & English/Hindi toggle switched cleanly with 0 console/network errors.
  - 3-step triage created `ref-e68120795b` (`ATTEMPTING`, `#1 DUSIB Night Shelter NS-584`, `PENDING`, `~140m (est.)`, `Simulated facility`) with **no QR code** rendered before acceptance.
  - Operator Console (`DUSIB NS-584 (Gate 2) [Simulated]`) displayed the pending request (`Verified Beds (Sim): 8`, `Pending / Accepted: 1 / 0`). Accepting decremented beds `8 -> 6` and updated `0 / 1`.
  - Returning to Find Shelter showed `CONFIRMED` Referral Pass with QR code and `SJN-WTG4Z`, preserving `LOCAL DEMO` and `Simulated facility` disclosures.

---

## 13. Test Coverage & Gaps
- **Covered:** 36 existing backend `pytest` tests + 7 new Milestone 2 audit tests (`backend/tests/test_milestone2_audit.py`) + 6 frontend `Vitest` tests.
- **Gaps:** No live DynamoDB Local / AWS DynamoDB transaction contention tests (Docker/SAM not installed); no real JWT/Cognito operator authentication; no Playwright/Cypress automated multi-tab browser test in CI.

---

## 14. Severity-Ranked Issue Register

| ID | Severity | Summary | Affected Files | Consequence | Recommended Remediation |
|---|---|---|---|---|---|
| **M2-01** | **P1** (Moto only) | `_LocalMotoClientWrapper` locks `transact_write_items` but not `update_item`; concurrent `cancel_referral` + `confirm_arrival` in Moto produced `['ADMITTED', 'CANCELLED']` in `task-789`. | `backend/local_server.py` (`_LocalMotoClientWrapper`), `backend/sojourn/repository.py` (`mark_referral_status`) | In local Moto demo, rare concurrent cancel + arrival can both succeed. | Wrap `update_item` (and `put_item`) with `self._lock` in `_LocalMotoClientWrapper`, or use `transact_write_items` for `confirm_arrival`. |
| **M2-02** | **P2** | `POST /referrals` returns unredacted `Referral` model, exposing `referralCode` during `ATTEMPTING` and `clientRequestId`/`clientSessionId`. | `backend/sojourn/handlers/api.py` (`referrals_handler` line 222) | Client receives `referralCode` before facility confirmation (though `/arrive` still enforces `CONFIRMED`). | Apply `_redact_referral_for_lookup` to `POST /referrals` response as well. |
| **M2-03** | **P2** | Moto in-process state is ephemeral; backend restart erases all referrals and re-seeds facilities. | `backend/local_server.py` | Local demo state does not survive process restarts. | Documented demo boundary; run against DynamoDB Local (`DYNAMODB_ENDPOINT_URL`) for persistence. |
| **M2-04** | **P2** | Simulated unauthenticated `X-Operator-Id` header and unauthenticated `GET /referrals/{id}`. | `backend/sojourn/cedar_engine.py`, `backend/sojourn/handlers/api.py` | Anyone on loopback can act as any simulated operator or query a known `referralId`. | Production requires Cognito/JWT operator auth and session-scoped referral tokens. |
| **M2-05** | **P3** | `window.scrollTo` not implemented in JSDOM logs non-fatal errors during Vitest; 10s demo timeout can expire during slow manual demos. | `frontend/src/App.tsx`, `backend/local_server.py` | Console noise in Vitest; tight manual demo window. | Guard `window.scrollTo` in `App.tsx` or mock in `App.test.tsx`; tune `DEMO_TIMEOUT_SECONDS` when demoing. |

---

## 15. Production vs Local-Demo Limitations
- Local runtime uses in-process **Moto** (`mock_aws`) + FastAPI adapter (`local_server.py`), not AWS API Gateway + Lambda + DynamoDB.
- Facility capacities, operator identities (`op-*`), and acceptances are **simulated**.
- No SMS/WhatsApp notifications, no real hospital/DUSIB APIs, no Cognito/IAM auth.

---

## 16. Recommended Remediation Sequence (Pending Owner Approval)
1. **Approve & apply M2-01:** Extend `_LocalMotoClientWrapper` in `backend/local_server.py` to serialize `update_item` and `put_item` under `self._lock` (or move `confirm_arrival` to a conditional transaction).
2. **Approve & apply M2-02:** Redact `POST /referrals` response via `_redact_referral_for_lookup` in `backend/sojourn/handlers/api.py`.
3. **Verify against DynamoDB Local:** When Docker/DynamoDB Local is available, run `test_concurrency.py` and `test_milestone2_audit.py` against `DYNAMODB_ENDPOINT_URL`.

---

## 17. Exact Evidence Paths & Logs
- Audit test suite: `backend/tests/test_milestone2_audit.py`
- `task-789` (initial run showing Moto `['ADMITTED', 'CANCELLED']` race): `C:\Users\Neel\.gemini\antigravity\brain\3bc0173a-4eab-4f3e-9380-c24dfdcb4583\.system_generated\steps\789\output.txt`
- `task-818` (final 7/7 passing run): `C:\Users\Neel\.gemini\antigravity\brain\3bc0173a-4eab-4f3e-9380-c24dfdcb4583\.system_generated\tasks\task-818.log`
- Browser audit screenshots (`0ccdba17-c43f-4893-95e9-9b9390b60d79`):
  - `ATTEMPTING` (no QR): `browser_sandbox\screenshots\step_38_shot_1.png`
  - Operator Inbox: `browser_sandbox\screenshots\step_38_shot_2.png`
  - Operator Confirmed: `browser_sandbox\screenshots\step_38.png`
  - Confirmed QR Pass (`SJN-WTG4Z`): `browser_sandbox\screenshots\step_45_shot_1.png`

---

## 18. Actual Commands & Test Outcomes
- `.\.venv\Scripts\python.exe -m pytest backend/tests/test_milestone2_audit.py -vv -s -x` → **7 passed in 23.02s** (exit code `0`).
- Live browser audit (`http://127.0.0.1:5197/`, backend `127.0.0.1:8052`) → **COMPLETED / TASK_COMPLETED** (0 console errors; both daemons stopped after audit).

---

## 19. Git Status & Uncommitted Changes
- Baseline commit: `8d6beca`
- Uncommitted files (as instructed, **not committed** pending review):
  - `backend/tests/test_milestone2_audit.py` (new isolated audit test suite)
  - `docs/END_TO_END_RELIABILITY_AUDIT.md` (this report)

---

## 20. Decisions Requiring Explicit Approval
1. **Approve committing** the Milestone 2 + 2A changes (`backend/local_server.py`, `backend/sojourn/handlers/api.py`, `backend/tests/test_milestone2_audit.py`, `docs/END_TO_END_RELIABILITY_AUDIT.md`) after review.

---

## 21. Milestone 2A: Targeted Remediation Log (M2-01 & M2-02)

### M2-01 — Local Moto Concurrency Wrapper Consistency
- **Files Changed:** `backend/local_server.py` (`_LocalMotoClientWrapper`)
- **Remediation:** Extended `_LocalMotoClientWrapper` to serialize all mutating DynamoDB operations (`transact_write_items`, `update_item`, `put_item`, `delete_item`, `batch_write_item`) under the same `threading.RLock`, while leaving read-only operations (`get_item`, `query`, `scan`, `list_tables`) unlocked and keeping real AWS / DynamoDB Local clients unwrapped.
- **Production DynamoDB Conditional-Write Analysis:**
  - `confirm_arrival` (`service.py` line 566, 586 → `repository.py` `mark_referral_status` line 629) executes `update_item` with `ConditionExpression="attribute_exists(referralId) AND #st = :expected_st AND version = :ver"` where `:expected_st` is `CONFIRMED`.
  - `cancel_referral` (`service.py` line 513 → `repository.py` `release_confirmed_capacity_tx` line 657) executes `transact_write_items` with `ConditionExpression="attribute_exists(referralId) AND #st = :confirmed AND version = :ver"`.
  - Both increment `version = version + 1`. In real AWS DynamoDB / DynamoDB Local, `UpdateItem` and `TransactWriteItems` on the same `referralId` partition key are serialized by DynamoDB, so at most one transition can succeed. Moto's in-memory Python backend lacked cross-API locking until `_LocalMotoClientWrapper` was updated.
- **Regression Evidence:** `test_m2_01_local_moto_wrapper_serializes_concurrent_cancel_vs_arrive` ran 10 consecutive concurrent `cancel_referral` vs `confirm_arrival` barrier races against `local_server._LocalMotoClientWrapper` — **10/10** resolved cleanly as `['ADMITTED', 'CONFLICT']` or `['CANCELLED', 'CONFLICT']` with exact capacity consistency.

### M2-02 — `POST /referrals` Response Redaction
- **Files Changed:** `backend/sojourn/handlers/api.py` (`referrals_handler`)
- **Remediation:** Applied `_redact_referral_for_lookup` and `_redact_attempt_for_lookup` to the `POST /referrals` response (both `201` creation and `200` idempotent retry).
- **Verified Contract:** `referralCode` is `null` while `status == "ATTEMPTING"`, and `clientSessionId`, `clientRequestId`, group-composition booleans, and `respondedByOperatorId` are stripped. `GET /referrals/{id}` reveals `referralCode` only after `CONFIRMED`/`ADMITTED`.
- **Regression Evidence:** `test_m2_02_post_referrals_redacts_sensitive_and_unconfirmed_fields` passed; full suite (`.\scripts\run-tests.cmd`) passed **45/45 backend pytest**, **6/6 frontend Vitest**, **tsc/vite build**, and **0 npm audit vulnerabilities**; Windows-native smoke test on `8053`/`5198` verified redacted creation, operator acceptance, pass reveal (`SJN-DZN4L`), single arrival (`ADMITTED`), duplicate arrival (`409`), and clean shutdown.

### Remaining Unimplemented Items (Out of Scope for M2A)
- **M2-03** (ephemeral Moto storage vs DynamoDB Local), **M2-04** (simulated `X-Operator-Id` / unauthenticated lookup), and **M2-05** (`window.scrollTo` JSDOM noise / 10s demo timeout) remain documented demo limitations.
