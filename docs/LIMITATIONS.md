# Limitations & Environmental Blockers

1. **DynamoDB Local & AWS SAM Local UNVERIFIED:** Docker Desktop, AWS SAM CLI, and Java are not installed (`Wsl/E_ACCESSDENIED` on WSL2). All `boto3` `TransactWriteItems` tests ran against `moto` (with a test-only client lock wrapper) rather than real DynamoDB Local.
2. **Simulated Operator Authentication:** `X-Operator-Id` maps to `SIMULATED_OPERATORS` in `cedar_engine.py`. Production deployment requires Cognito / OIDC JWT verification.
3. **Unauthenticated Referral Lookup Scope:** In local demo mode, `GET /referrals/{referralId}` treats `referralId` as a bearer lookup token (no attendant login). To minimize exposure, `GET /referrals/{referralId}` redacts group-composition booleans, session/idempotency IDs, operator IDs, and unconfirmed `referralCode`s. Production deployment requires signed session/attendant tokens.
4. **No Live Hospital / DUSIB Integration:** Facility availability and operator actions are simulated locally.
