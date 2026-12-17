# Bug Tracker (Audit Updated)

| ID | Severity | Defect | Root Cause | Resolution | Status |
|---|---|---|---|---|---|
| BUG-01 | P1 | Cedar `AdmitFamily` evaluated `DENY` for all facilities | Used `in` instead of `.contains(...)` for set membership | Fixed `cedar/policies.cedar` | FIXED |
| BUG-02 | P1 | `determiningPolicies` empty in `cedarpy` | Read `determining_policies` instead of `diagnostics.reasons` + `id_annotations_by_reason` | Fixed `cedar_engine.py` | FIXED |
| BUG-03 | P2 | `tsc -b` failed on `import.meta.env` & unused `React` | Missing `vite-env.d.ts` | Added `vite-env.d.ts`, cleaned `App.tsx` | FIXED |
| AUD-01 | P0 | `moto` `transact_write_items` race under `ThreadPoolExecutor` | In-process `moto` dict mutation not thread-safe | Added `RLock` when `endpoint_url is None` | FIXED |
| AUD-02 | P1 | `cancel_referral` (when `CONFIRMED`) & `mark_no_show` leaked beds | Status updated without incrementing `verifiedAvailableBeds` | Added `release_confirmed_capacity_tx()` | FIXED |
| AUD-03 | P1 | Expiry only triggered on per-referral `/tick` | No batch sweep method/endpoint | Added `sweep_expired_attempts()` & `POST /ops/sweep` | FIXED |
| AUD-04 | P1 | Cedar policies not validated against `.cedarschema` on init | Missing `validate_policies` call | Added schema validation on init (fail-closed) | FIXED |
| AUD-05 | P1 | "AWS Inspector" label could be confused with AWS service | Naming ambiguity | Renamed to "Local Stack & Cedar Execution Viewer" | FIXED |
| BLK-01 | — | `sam local` & `dynamodb-local` tests blocked | Docker Desktop & SAM CLI not installed | Scripted in `scripts/verify_dynamodb_local.py` | BLOCKED |
