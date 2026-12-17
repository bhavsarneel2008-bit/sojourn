# Security Review (Release Gate)

- **Authorization:** Genuine `cedarpy 4.12.2` Rust-backed policy evaluation against `cedar/policies.cedar` and `cedar/schema.cedarschema` (fail-closed).
- **Local-Only Boundaries:** `backend/local_server.py` binds to `127.0.0.1:8001`. Admin endpoints (`/ops/reset`, `/ops/sweep`) reject non-loopback `sourceIp` when `SOJOURN_LOCAL_ONLY=1`.
- **Simulated Identity Limitation:** `X-Operator-Id` is a demo simulation header, not real authentication. `GET /referrals/{referralId}` redacts group-composition booleans, session IDs, operator IDs, and unconfirmed `referralCode`s, treating `referralId` as a local bearer lookup token (production requires signed attendant tokens).
- **Privacy:** Zero Aadhaar, ABHA, UID, UHID, medical diagnosis, or personal contact fields accepted (`assert_no_forbidden_pii()`).
- **Frontend Dependencies:** `npm audit` reports **0 vulnerabilities** after upgrading `vitest` to `5.1.2`.
