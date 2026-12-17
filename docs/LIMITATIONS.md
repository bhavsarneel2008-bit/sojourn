# Limitations & Environmental Blockers

1. **Docker Desktop & AWS SAM CLI Not Installed:** `sam local start-api` and `amazon/dynamodb-local` container tests cannot run on this machine. `moto`-backed `boto3` tests are NOT a substitute for real DynamoDB Local verification.
2. **WSL2 Access Denied (`Wsl/E_ACCESSDENIED`):** Must be resolved by the user before Docker Desktop WSL2 backend can start.
3. **Concurrent `clientRequestId` Idempotency:** Under simultaneous identical `POST /referrals` with the same `clientRequestId`, `find_referral_by_client_request_id` uses a scan before `put_referral` rather than a dedicated idempotency lock table.
4. **Simulated Operator Auth:** `X-Operator-Id` maps to `SIMULATED_OPERATORS`; production requires Cognito/OIDC JWT validation.
5. **Frontend `npm audit`:** Reports 6 transitive vulnerabilities (3 moderate, 3 critical) in build/dev dependencies.
