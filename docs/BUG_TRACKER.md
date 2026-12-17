# Bug Tracker (Release Gate Updated)

| ID | Severity | Defect | Resolution | Status |
|---|---|---|---|---|
| BUG-01..03 | P1/P2 | Cedar set syntax, `cedarpy` diagnostics, `vite-env.d.ts` | Fixed & verified | FIXED |
| AUD-01 | P0 | `RLock` in `DynamoDBRepository` when `endpoint_url is None` | Removed from production `DynamoDBRepository`; isolated to Moto test fixture & Moto local wrapper | FIXED |
| AUD-02 | P1 | Capacity leak on `CONFIRMED -> CANCELLED` / `NO_SHOW` | Added `release_confirmed_capacity_tx()` | FIXED |
| AUD-03 | P1 | Manual-only `/ops/sweep` | Added automatic FastAPI `lifespan` background expiry worker + `sweep_handler` | FIXED |
| AUD-04 | P1 | Cedar schema not validated on init | Added `cedarpy.validate_policies()` on init | FIXED |
| AUD-05 | P1 | "AWS Inspector" naming ambiguity | Renamed to "Local Stack & Cedar Execution Viewer" | FIXED |
| GATE-01 | P1 | `clientRequestId` race before `put_referral` | Added `sojourn-idempotency` table + `create_referral_idempotent_tx()` | FIXED |
| GATE-02 | P1 | 6 `npm audit` vulnerabilities in devDependencies | Upgraded `vitest` to `5.1.2` (`0 vulnerabilities`) | FIXED |
| BLK-01 | — | Docker / DynamoDB Local / SAM CLI missing | Documented; `scripts/verify_dynamodb_local.py` ready | BLOCKED |
