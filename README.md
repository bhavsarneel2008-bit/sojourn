# SOJOURN

**A place to rest. A clearer way to find it.** *(Beyond finding shelter. Confirming a place to stay.)*

Sojourn is a confirmed-placement and accommodation referral system for families accompanying hospital patients during winter, initially modeled around the AIIMS New Delhi / Safdarjung Hospital facility cluster.

> **Local Simulation Notice:** This repository runs locally with simulated operator identities and simulated bed counts backed by in-process Moto (`mock_aws`). It does **not** connect to live hospital or DUSIB systems, **no real bookings** are made, and **no AWS cloud deployment** has been performed.

---

## Why Sojourn?
During severe winter conditions in North India, families accompanying hospital patients often struggle to secure overnight shelter even when facilities exist nearby. Discovering a facility in a static directory does not establish whether it accepts the family's group composition, whether its information is fresh, whether capacity exists, or whether an operator will hold a bed.

Sojourn coordinates an auditable referral lifecycle:
**Need identified → Cedar policy & freshness check → Timed operator request → Atomic bed reservation → Confirmed referral pass → Arrival check-in (or automatic rerouting).**

---

## Architecture

```mermaid
flowchart LR
    UI["React + TypeScript + Vite<br/>(EN / हिन्दी · Triage · Operator · Ops)"] -->|/api proxy| API["FastAPI Local Lambda Adapter<br/>(sojourn.handlers.api)"]
    API --> SVC["SojournService<br/>(State Machine · Expiry Sweep · Idempotency)"]
    SVC --> CEDAR["CedarPolicyEngine<br/>(cedarpy 4.12.2 · Schema + 6 Policies)"]
    SVC --> MATCH["Deterministic Matcher<br/>(Freshness + Capacity + Est. Distance)"]
    SVC --> REPO["DynamoDBRepository<br/>(TransactWriteItems + ConditionExpressions)"]
    REPO --> DB["Tested Locally: Moto (mock_aws)<br/>(DYNAMODB_ENDPOINT_URL / AWS DynamoDB: Unverified)"]
```

### AWS Open-Source Cedar Integration
Sojourn uses the **open-source AWS Cedar authorization policy engine locally through a community-maintained Python binding** (`cedarpy` `4.12.2`, Rust-backed).
- Schema: [`cedar/schema.cedarschema`](cedar/schema.cedarschema)
- Policies (6 `@id`-tagged rules, default-deny, fail-closed): [`cedar/policies.cedar`](cedar/policies.cedar)
- Engine wrapper: [`backend/sojourn/cedar_engine.py`](backend/sojourn/cedar_engine.py)

*Note: `cedarpy` is a community-maintained Python binding, not an officially supported AWS SDK. Sojourn does not use Amazon Verified Permissions or cloud-hosted AWS services in this local build.*

---

## Key Capabilities
1. **Bilingual Attendant Triage (`EN` & `हिन्दी`):** 3-step, minimal-data request flow (`hasWomenOrChildren`, `soloMale`, `elderlyPresent`, `wheelchairRequired`, `headcount`, `budgetCapInr`).
2. **Cedar Policy Gating:** Schema-validated `ALLOW`/`DENY` decisions for `AdmitFamily` and operator actions (`AcceptAttempt`, `RejectAttempt`, `PauseIntake`, `VerifyCapacity`, `ConfirmArrival`).
3. **Freshness & Provenance Separation:** Evaluates application-defined freshness (`FRESH` < 30m, `AGING` 30–120m, `STALE` 120–240m, `BLOCKED` > 240m). Four `PUBLIC_LISTING_ONLY` facilities remain `UNVERIFIED` and excluded from matching.
4. **Atomic Capacity & Idempotency:** Conditional `TransactWriteItems` and `ConditionExpression`s are tested locally against the Moto (`mock_aws`) adapter to prevent double-allocation, negative capacity, late acceptance after timeout, and duplicate `clientRequestId` creation (real AWS DynamoDB and `DYNAMODB_ENDPOINT_URL` concurrency remain unverified).
5. **Automatic Rerouting & Arrival Check-In:** Background expiry worker + `RejectReason` (`FULL`, `ELIGIBILITY_MISMATCH`, `MAINTENANCE`, `OTHER`) cascade to the next eligible facility until `CONFIRMED` or `EXHAUSTED`. Referral passes (`SJN-XXXXX` + QR) render only after confirmation.

---

## Setup & Quick Start (Windows PowerShell 5.1)

**Evaluator Prerequisites:** Python 3.12 and Node.js (with `npm.cmd`). No Docker, WSL, or AWS account required.

### Clean-Checkout Installation
```powershell
# 1. Create Python 3.12 virtual environment at .venv and install backend dependencies
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt

# 2. Install frontend dependencies from package-lock.json
npm.cmd --prefix frontend ci
```

### Run, Stop & Test
```powershell
# Start both backend (127.0.0.1:8001) and frontend (127.0.0.1:5173)
.\scripts\start-sojourn.cmd

# Stop managed local processes safely
.\scripts\stop-sojourn.cmd

# Run all backend pytest, frontend Vitest, TypeScript/Vite build, and npm audit checks
.\scripts\run-tests.cmd
```

Open `http://127.0.0.1:5173`. Optional port overrides: `SOJOURN_BACKEND_PORT` and `SOJOURN_FRONTEND_PORT`; optional demo timeout override: `DEMO_TIMEOUT_SECONDS`.

---

## Privacy & Known Limitations
- **Minimal Data Collection & Response Minimisation:** Sojourn does not request names, contact details, government identification numbers, or medical records. It collects only the minimum accommodation requirements needed for the referral workflow, recursively rejects explicit forbidden fields (`aadhaar`, `abha`, `uid`, `uhid`, `diagnosis`, `phone`, `mobile`, `email`, and related keys in `FORBIDDEN_PII_FIELDS`), redacts `referralCode` prior to `CONFIRMED`/`ADMITTED`, and strips internal session/group/operator fields from attendant and mutation responses.
- **Strict Local-Only Demo Boundary:** Simulated operator, diagnostic (`/ops/*`), referral listing (`GET /referrals`), `/tick`, and `/cancel` routes enforce a fail-closed loopback IP guard (`ipaddress` validation on `requestContext.identity.sourceIp`, ignoring untrusted forwarding headers), and the local server binds exclusively to `127.0.0.1`.
- **Known Local-Demo Limitations:**
  - **Tested Local Persistence:** In-process Moto (`mock_aws`) state does not survive backend process restarts. `DYNAMODB_ENDPOINT_URL` (DynamoDB Local) and real AWS DynamoDB deployment/concurrency are **unverified** locally.
  - **Simulated Identity & Lookup:** Operator identity (`X-Operator-Id`) is simulated (`SIMULATED_OPERATORS`) and `GET /referrals/{id}` is unauthenticated.
  - **Illustrative Distances:** Walking distances (`~Xm (est.)`) are manual demonstration estimates without GPS coordinates or routing APIs.

---

## Documentation & Audits
- [`DATA_SOURCES.md`](DATA_SOURCES.md) — Seed facility provenance (AIIMS Jan 10, 2024 memo & DUSIB directory).
- [`docs/FACILITY_DATA_INTEGRITY_AUDIT.md`](docs/FACILITY_DATA_INTEGRITY_AUDIT.md) — Milestone 1 data provenance & label audit.
- [`docs/END_TO_END_RELIABILITY_AUDIT.md`](docs/END_TO_END_RELIABILITY_AUDIT.md) — Milestone 2/2A state-machine, concurrency, and security audit.
- [`docs/API_PRIVACY_AND_LOCAL_SECURITY_AUDIT.md`](docs/API_PRIVACY_AND_LOCAL_SECURITY_AUDIT.md) — Milestone 3C/3C.2 API response minimisation and strict loopback guard audit.
- [`docs/WINTER_HACKS_SUBMISSION_READINESS.md`](docs/WINTER_HACKS_SUBMISSION_READINESS.md) — Eligibility, Cedar proof, and submission checklist.

## Licences & Attribution
All project dependencies use permissive open-source licences (MIT, Apache-2.0, BSD, ISC), including FastAPI, Pydantic, Boto3, Moto, CedarPy (`4.12.2`), React, TypeScript, Vite, Tailwind CSS, Framer Motion, Lucide, and `qrcode.react`.
