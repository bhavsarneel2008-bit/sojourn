# Sojourn Architecture

- **Frontend:** React 18 + TypeScript + Vite 6 + Tailwind CSS + Lucide + `qrcode.react`.
- **Backend:** Python 3.12 modular monolith (`domain`, `cedar_engine`, `matcher`, `repository`, `service`, `handlers/api`) + local ASGI adapter (`local_server.py`) with automatic background expiry worker (`lifespan`).
- **Persistence:** 5 DynamoDB tables (`sojourn-facilities`, `sojourn-referrals`, `sojourn-attempts`, `sojourn-audit-events`, `sojourn-idempotency`) using `TransactWriteItems` and `ConditionExpression`s.
- **Authorization:** `cedarpy 4.12.2` schema-validated policy evaluation.
