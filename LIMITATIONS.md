# Known Limitations & Environmental Blockers

1. **Docker Desktop & AWS SAM CLI Not Installed:** `sam local start-api` and the `amazon/dynamodb-local` Docker container have not been executed on this machine. All `boto3` `TransactWriteItems` and `ConditionExpression` paths were verified via `moto` in-process DynamoDB and the local Lambda ASGI adapter.
2. **WSL2 Access Denied (`Wsl/E_ACCESSDENIED`):** Checked during Phase 0; requires user-level Windows configuration before Docker Desktop WSL2 backend can run.
3. **Simulated Operator Identities:** `X-Operator-Id` uses the local `SIMULATED_OPERATORS` map, not real Cognito/OIDC authentication.
4. **No Live Hospital / DUSIB APIs:** All availability updates are simulated; historical facility records are preserved with original publication dates.
5. **npm Audit Notice:** `npm install` reported 6 vulnerabilities (3 moderate, 3 critical) in transitive dev/build dependencies; not auto-fixed with `--force` to avoid breaking Vite/esbuild pins.
