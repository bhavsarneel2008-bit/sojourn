# Limitations & Environmental Blockers

1. **DynamoDB Local & AWS SAM Local UNVERIFIED:** Docker Desktop, AWS SAM CLI, and Java are not installed (`Wsl/E_ACCESSDENIED` on WSL2). All `boto3` `TransactWriteItems` tests ran against `moto` (with a test-only client lock wrapper) rather than real DynamoDB Local.
2. **Simulated Operator Authentication:** `X-Operator-Id` maps to `SIMULATED_OPERATORS` in `cedar_engine.py`. Production deployment requires Cognito / OIDC JWT verification.
3. **No Live Hospital / DUSIB Integration:** Facility availability and operator actions are simulated locally.
