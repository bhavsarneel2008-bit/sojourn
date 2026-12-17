# Bug Tracker & Defect-Remediation Log

| ID | Defect | Root Cause | Resolution | Regression Test | Status |
|---|---|---|---|---|---|
| BUG-01 | Cedar `AdmitFamily` evaluated to `DENY` for all facilities | Used `resource.freshnessStatus in [...]` instead of Cedar set-membership `[...].contains(resource.freshnessStatus)` | Fixed `cedar/policies.cedar` to use `.contains(...)` | `test_cedar_admission_group_and_constraint_policies` | FIXED |
| BUG-02 | `determiningPolicies` returned `[]` in `cedarpy` | `cedarpy` `AuthzResult` exposes policy IDs via `diagnostics.reasons` and `diagnostics.id_annotations_by_reason` | Updated `CedarPolicyEngine._run_cedar()` to resolve `@id` annotations | `test_cedar_operator_authorization_allow_and_deny` | FIXED |
| BUG-03 | Frontend `tsc -b` failed on `import.meta.env` & unused `React` | Missing `frontend/src/vite-env.d.ts` and unused `React` import in `App.tsx` | Added `vite-env.d.ts` and removed unused import | `npm.cmd --prefix frontend run build` | FIXED |
| BLK-01 | `sam local start-api` & `amazon/dynamodb-local` container tests blocked | Docker Desktop & AWS SAM CLI not installed; WSL2 `E_ACCESSDENIED` | Documented in `LIMITATIONS.md` & `AWS_LOCAL_SETUP.md`; verified `boto3` transactions via `moto` | N/A (external) | BLOCKED |
