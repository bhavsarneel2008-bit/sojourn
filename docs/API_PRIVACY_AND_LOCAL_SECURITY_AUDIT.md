# Sojourn — Milestone 3C: API Privacy, Response Minimisation & Local-Demo Security Audit

**Audit Date:** 2026-12-17  
**Published Baseline:** `af988c8` (`main`)  
**Scope:** Route inventory, response minimisation (M3C-01), referral listing & cancellation boundaries (M3C-02), local-only guard (M3C-03), diagnostic minimisation (M3C-04), and `template.yaml` boundary (M3C-05).

---

## 1. Complete Route Inventory

| Method & Route | Handler | Caller | Mutates? | Cedar? | Real Auth? | Local-Only Guard? | Response DTO | Frontend Consumer |
|---|---|---|---|---|---|---|---|---|
| `GET /facilities` | `facilities_handler` | Public / Demo | No | No | No | No (public catalog) | `Facility[]` + `freshnessStatus` | `TriageView`, `OperatorConsole`, `OpsDashboard` |
| `POST /facilities/{id}/verify` | `facilities_handler` | Operator (Sim) | Yes | Yes (`VerifyCapacity`) | No (`X-Operator-Id`) | **Yes** (`_require_local_only`) | `Facility` | `OperatorConsole` |
| `POST /facilities/{id}/pause` | `facilities_handler` | Operator (Sim) | Yes | Yes (`PauseIntake`) | No (`X-Operator-Id`) | **Yes** (`_require_local_only`) | `Facility` | `OperatorConsole` |
| `POST /referrals` | `referrals_handler` | Attendant | Yes | Yes (`AdmitFamily`) | No | No (public intake) | `_redact_referral_for_lookup` + `_redact_attempt_for_lookup[]` | `TriageView` |
| `GET /referrals` | `referrals_handler` | Internal | No | No | No | **Yes** (`_require_local_only`) | `_redact_referral_for_lookup[]` | None |
| `GET /referrals/{id}` | `referrals_handler` | Attendant | No | No | No (demo ID) | No (demo lookup) | `_redact_referral_for_lookup` + `_redact_attempt_for_lookup[]` | `TriageView` |
| `POST /referrals/{id}/tick` | `referrals_handler` | Attendant (Local) | Yes (if expired) | Yes (on reroute) | No | **Yes** (`_require_local_only`) | `_redact_referral_for_lookup` + `_redact_attempt_for_lookup[]` | `TriageView` |
| `POST /referrals/{id}/cancel` | `referrals_handler` | Attendant (Local) | Yes | No | No | **Yes** (`_require_local_only`) | `_redact_referral_for_lookup` | `TriageView` |
| `POST /referrals/{id}/arrive` | `referrals_handler` | Operator (Sim) | Yes | Yes (`ConfirmArrival`) | No (`X-Operator-Id`) | **Yes** (`_require_local_only`) | `_redact_referral_for_lookup` | `OperatorConsole` |
| `POST /referrals/{id}/no-show` | `referrals_handler` | Operator (Sim) | Yes | Yes (`ConfirmArrival`) | No (`X-Operator-Id`) | **Yes** (`_require_local_only`) | `_redact_referral_for_lookup` | `OperatorConsole` |
| `GET /facilities/{id}/attempts` | `attempts_handler` | Operator (Sim) | No | No | No | **Yes** (`_require_local_only`) | `_serialize_attempt_for_operator[]` | `OperatorConsole` |
| `POST /attempts/{id}/accept` | `attempts_handler` | Operator (Sim) | Yes | Yes (`AcceptAttempt`) | No (`X-Operator-Id`) | **Yes** (`_require_local_only`) | `_redact_referral_for_lookup` + `_serialize_attempt_for_operator` + `Facility` | `OperatorConsole` |
| `POST /attempts/{id}/reject` | `attempts_handler` | Operator (Sim) | Yes | Yes (`RejectAttempt`) | No (`X-Operator-Id`) | **Yes** (`_require_local_only`) | `_redact_referral_for_lookup` + `_redact_attempt_for_lookup[]` | `OperatorConsole` |
| `GET /ops/metrics` | `ops_handler` | Demo Ops | No | No | No | **Yes** (`_require_local_only`) | `OpsMetrics` | `OpsDashboard` |
| `GET /ops/audit` | `ops_handler` | Demo Ops | No | No | No | **Yes** (`_require_local_only`) | `_redact_audit_event_for_ops[]` | `OpsDashboard` |
| `GET /ops/inspector` | `ops_handler` | Demo Ops | No | No | No | **Yes** (`_require_local_only`) | `_redact_audit_event_for_ops[]` | `AwsInspector` |
| `POST /ops/reset` | `ops_handler` | Demo Admin | Yes | No | No | **Yes** (`_require_local_only`) | `{reset, facilityCount}` | `App` (Demo Tools) |
| `POST /ops/sweep` | `ops_handler` | Demo Admin | Yes | No | No | **Yes** (`_require_local_only`) | `{checked, expiredCount, cascadedReferralIds}` | Internal / CLI |

---

## 2. Findings & Remediations (M3C-01 to M3C-05)

- **M3C-01 (Response Data Minimisation):** Previously, `tick`, `cancel`, `arrive`, `no-show`, `GET /facilities/{id}/attempts`, `accept`, and `reject` returned full Pydantic `.model_dump()` payloads, exposing `clientSessionId`, `clientRequestId`, `respondedByOperatorId`, `documentsVerifiedAt`, and unconfirmed `referralCode`.
  - **Fix:** Separated attendant DTOs (`_redact_referral_for_lookup`, `_redact_attempt_for_lookup`) from operator attempt DTO (`_serialize_attempt_for_operator`, which retains `headcount` + group booleans required for safe operator decisions while stripping `respondedByOperatorId` and `respondedAt`). Applied across every mutation endpoint.
  - **Frontend fix:** Updated `OperatorConsole.tsx` line 146 to `res.referral.referralCode || res.referral.referralId` so `NO_SHOW` (whose `referralCode` is now `None`) renders cleanly.
- **M3C-02 (Referral Listing & Cancellation):** `GET /referrals` had no frontend consumer and exposed referral IDs globally; `POST /referrals/{id}/cancel` had no caller boundary.
  - **Fix:** Guarded both `GET /referrals` and `POST /referrals/{id}/cancel` with `_require_local_only(event)`. Production deployment still requires a scoped cancellation capability token or session-bound authorization.
- **M3C-03 (Consolidated Strict Loopback Guard — M3C.2):** Added `_is_loopback_ip(raw_ip)` + `_require_local_only(event)` in `backend/sojourn/handlers/api.py` using Python's `ipaddress.ip_address()`. Accepts only genuine loopback IPs (`127.0.0.1`, `127.0.0.2`, `::1`, and IPv4-mapped IPv6 `::ffff:127.0.0.1` via `ip_obj.ipv4_mapped.is_loopback`). Rejects hostnames (`localhost`), test-client strings (`testclient`), non-loopback IPs (`192.0.2.10`, `203.0.113.5`), missing/empty/malformed IPs (`403 FORBIDDEN`), and ignores `X-Forwarded-For`, `X-Real-IP`, and `Forwarded`. In `backend/tests/test_release_gate.py`, `TestClient(ls.app, client=("127.0.0.1", 50000))` supplies an actual loopback address strictly in test code.
- **M3C-04 (Diagnostics Minimisation):** Added `_redact_audit_event_for_ops` for `/ops/audit` and `/ops/inspector`, stripping `actorId`, `referralId`, and `cedarTrace.context` while preserving `cedarTrace.principal`, `action`, `resource`, `decision`, `determiningPolicies`, `errors`, `dbOperation`, and `dbOutcome`.
- **M3C-05 (`template.yaml` Boundary):** Added an explicit experimental / non-deployment-ready header notice in `template.yaml` (unverified `dynamodb-local` endpoint, no explicit DynamoDB IAM policies, no EventBridge schedule for `sweep_handler`).

---

## 3. Cedar vs. Authentication Distinction
Cedar evaluates authorization decisions for a supplied principal (`Sojourn::Operator::"op-..."` or `Sojourn::FamilyGroup::"ref-..."`). In this local demonstration, `X-Operator-Id` is a **simulated identity header** (`SIMULATED_OPERATORS`), not an authenticated token. Real Cognito/JWT authentication remains a future production requirement.

---

## 4. Before / After HTTP Response Example (`POST /referrals/{id}/cancel` on `ATTEMPTING`)
- **Before (M3C-01):** Exposed `referralCode: "SJN-..."`, `clientRequestId`, `clientSessionId`, `hasWomenOrChildren`, `soloMale`, `elderlyPresent`, `wheelchairRequired`, `volunteerAssisted`.
- **After (M3C-01):**
```json
{
  "referral": {
    "referralId": "ref-abc123",
    "referralCode": null,
    "status": "CANCELLED",
    "headcount": 1,
    "budgetCapInr": 0,
    "activeAttemptId": null,
    "confirmedFacilityId": null,
    "triedFacilityIds": ["dusib-584"],
    "createdAt": "...",
    "updatedAt": "...",
    "admittedAt": null,
    "version": 3
  }
}
```

---

## 5. Verification Results & Uncommitted Changes
- **Targeted Security Regression Suite (`test_m3c_security_hardening.py`):** **4 passed** (verifying all 11 IP cases: allow `127.0.0.1`, `127.0.0.2`, `::1`, `::ffff:127.0.0.1`; deny `192.0.2.10`, `203.0.113.5`, `localhost`, `testclient`, empty, missing, malformed + forged forwarding headers).
- **Full Suite (`.\scripts\run-tests.cmd`, exit code `0`, 1m6s):**
  - Backend `pytest`: **49 passed** (`1` Starlette `httpx` warning).
  - Frontend `Vitest`: **6 passed (6)** in `3.93s`.
  - Frontend build (`tsc -b && vite build`): succeeded in `6.99s`.
  - Frontend `npm audit`: **0 vulnerabilities**.
- **Windows-Native Smoke Test (`8057`/`5202`, exit code `0`):**
  `SMOKE_M3C2_OK: health=ok fe=200 tick=ATTEMPTING pass=SJN-43A7Y arrive=ADMITTED reroute=ATTEMPTING/dusib-792 cancel=CANCELLED bedsRestored=True cedarTraces=31 totalReq=2`, `LISTENING_PORTS_AFTER_STOP: 0`.
- **Unresolved Production Requirements:** Real Cognito/JWT operator auth, session-scoped referral lookup/cancellation tokens, AWS DynamoDB / EventBridge IAM wiring.
- **Changed Files (Uncommitted, Baseline `af988c8`):**
  - `M backend/sojourn/handlers/api.py`
  - `M backend/tests/test_api_and_security.py`
  - `M backend/tests/test_release_gate.py`
  - `M frontend/src/components/OperatorConsole.tsx`
  - `M template.yaml`
  - `?? backend/tests/test_m3c_security_hardening.py`
  - `?? docs/API_PRIVACY_AND_LOCAL_SECURITY_AUDIT.md`
