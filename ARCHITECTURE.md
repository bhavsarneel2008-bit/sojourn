# Sojourn Architecture

```mermaid
flowchart LR
    UI["React + TS + Vite Frontend"] -->|"HTTP /api"| API["Local ASGI Lambda Adapter (127.0.0.1:8001)"]
    API --> Handlers["Lambda Handlers (sojourn.handlers.api)"]
    Handlers --> Guard["Strict Loopback Guard (_require_local_only)"]
    Handlers --> Cedar["Cedar Policy Engine (cedarpy 4.12.2)"]
    Handlers --> Matcher["Deterministic Python Matcher"]
    Handlers --> Repo["DynamoDB Repository (boto3 TransactWriteItems)"]
    Repo --> DDB["Tested Locally: Moto (mock_aws) | AWS/DDB Local: Unverified"]
```

## Referral State Machine

```mermaid
stateDiagram-v2
    [*] --> CREATED
    CREATED --> ATTEMPTING: start_attempt_tx (Attempt #1 PENDING)
    CREATED --> EXHAUSTED: No Cedar-ALLOW Facilities
    ATTEMPTING --> ATTEMPTING: reject_attempt / sweep_expired_attempts -> next candidate
    ATTEMPTING --> CONFIRMED: accept_attempt_tx (TransactWriteItems)
    ATTEMPTING --> EXHAUSTED: No Eligible Facilities Left
    ATTEMPTING --> CANCELLED: cancel_referral (closes active attempt)
    CONFIRMED --> ADMITTED: confirm_arrival (code + slip check)
    CONFIRMED --> NO_SHOW: mark_no_show (release_confirmed_capacity_tx)
    CONFIRMED --> CANCELLED: cancel_referral (release_confirmed_capacity_tx)
```

---

## Implementation-Grounded Specifications

1. **Persistence Model & Tables (`backend/sojourn/repository.py`):**
   - `sojourn-facilities` (PK: `facilityId`)
   - `sojourn-referrals` (PK: `referralId`; GSI: `referralCode-index` on `referralCode`)
   - `sojourn-attempts` (PK: `attemptId`; GSIs: `facility-status-index` on `facilityId`/`status`, `referral-sequence-index` on `referralId`/`sequence`)
   - `sojourn-audit-events` (PK: `eventId`; GSI: `referral-timestamp-index` on `referralId`/`timestamp`)
   - `sojourn-idempotency` (PK: `idempotencyKey`)
2. **Conditional-Write & Transaction Invariants:**
   - `accept_attempt_tx`: `TransactWriteItems` atomically requires attempt `#st = PENDING AND expiresAtEpochMs > :now_ms`, referral `#st = ATTEMPTING AND activeAttemptId = :aid`, and facility `acceptingRequests = true AND verifiedAvailableBeds >= :hc AND version = :ver`.
   - `start_attempt_tx`: `TransactWriteItems` creates attempt (`attribute_not_exists(attemptId)`) and updates referral (`#st IN (CREATED, ATTEMPTING) AND version = :ver`).
   - `release_confirmed_capacity_tx`: `TransactWriteItems` requires referral `#st = CONFIRMED AND version = :ver` and atomically restores `verifiedAvailableBeds + :hc`.
   - Local Moto safety: `local_server._LocalMotoClientWrapper` serializes mutating Moto calls (`transact_write_items`, `update_item`, `put_item`, `delete_item`, `batch_write_item`) with an `RLock` without affecting real AWS / DynamoDB Local clients.
3. **Referral Creation Idempotency:** `create_referral_idempotent_tx` claims `{clientSessionId}:{clientRequestId}` with SHA-256 `requestHash` and `86400s` TTL (`attribute_not_exists(idempotencyKey) OR expiresAtEpochMs <= :now_ms`). Mismatched payloads raise `409 ConflictError (IdempotencyPayloadMismatch)`.
4. **Acceptance vs. Timeout Race Handling:** `accept_attempt_tx` enforces `expiresAtEpochMs > :now_ms`, while `close_attempt_conditionally` (for `TIMED_OUT`) enforces `#st = PENDING AND expiresAtEpochMs <= :now_ms`.
5. **Capacity Reservation & Reclamation:** `publishedCapacity` (historical) is never mutated. Only `verifiedAvailableBeds` (simulated) is decremented on `accept_attempt_tx` and restored once on `CANCELLED` or `NO_SHOW` (`release_confirmed_capacity_tx`).
6. **Operator Principal Trust Boundary:** `X-Operator-Id` maps to `SIMULATED_OPERATORS` in `cedar_engine.py` (demo-only, unauthenticated). All operator, `/ops/*`, `GET /referrals`, `/tick`, and `/cancel` routes enforce `_require_local_only(event)` using `ipaddress.ip_address()` on `requestContext.identity.sourceIp`, ignoring `X-Forwarded-For`/`X-Real-IP`/`Forwarded`.
7. **Cedar Evaluation Boundary:** `cedarpy` `4.12.2` evaluates `cedar/policies.cedar` (schema-validated against `cedar/schema.cedarschema`) fail-closed (`DENY` on error/unavailability). Ranking (`matcher.py`) runs strictly *after* Cedar `ALLOW`.
8. **Local Timeout Worker & Frontend Polling:**
   - **Backend worker:** `local_server._expiry_worker` runs every `1.0s` (`SOJOURN_SWEEP_INTERVAL_SECONDS`) calling `svc.sweep_expired_attempts()`, independent of browser tabs.
   - **Frontend polling:** `TriageView` (`POST /referrals/{id}/tick` every `1.5s` while `ATTEMPTING`), `OperatorConsole` (`GET /facilities/{id}/attempts` every `1.5s`), `OpsDashboard` (`3.0s`), `AwsInspector` (`3.0s`). None pause on `document.hidden` or use backoff (known local-demo optimization opportunity).
9. **Production Architecture Gaps:** Real Cognito/JWT operator auth, session-scoped referral lookup/cancellation capabilities, durable AWS DynamoDB + EventBridge `sweep_handler` scheduling, and production hardening of the experimental `template.yaml`.
