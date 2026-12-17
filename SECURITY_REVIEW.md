# Security Review

## Controls Implemented
- **Authorization (Cedar):** Every operator action (`AcceptAttempt`, `RejectAttempt`, `PauseIntake`, `VerifyCapacity`, `ConfirmArrival`) is gated by `cedarpy` against `cedar/policies.cedar`. Unassigned, unknown, or inactive operators receive `403 Forbidden`.
- **Fail-Closed Policy Engine:** If `cedarpy` is unavailable or returns an evaluation error, `CedarPolicyEngine` returns `DENY`.
- **Input & Payload Validation:** Strict Pydantic v2 `extra="forbid"` schemas; 16 KB request body limit; `X-Content-Type-Options: nosniff`; restricted CORS (`http://localhost:5173`).
- **Concurrency & Replay Protection:** Atomic `TransactWriteItems` with `expiresAtEpochMs > now` and `version = :ver` optimistic locking; `clientRequestId` idempotency on referral creation.
- **Rate Limiting:** Local sliding-window rate limiter (`120 req / 10s` per IP).

## Known Limitations
- **Simulated Operator Identity:** `X-Operator-Id` maps to `SIMULATED_OPERATORS` for local demonstration. Production deployment requires Cognito / OIDC JWT verification at API Gateway.
