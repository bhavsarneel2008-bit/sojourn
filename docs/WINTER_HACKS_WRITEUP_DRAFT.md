# Sojourn — Winter Hacks 2026 Submission Writeup Draft

**Tagline:** *A place to rest. A clearer way to find it.* *(Beyond finding shelter. Confirming a place to stay.)*

---

## Problem
During severe winter nights in North India, families accompanying hospital patients (such as attendants outside AIIMS New Delhi and Safdarjung Hospital) often struggle to secure suitable overnight shelter. Even when public night shelters or Vishram Sadans exist nearby, families cannot easily tell which facility fits their group (women/children, solo male, wheelchair accessibility, budget), whether its information is current, or whether a bed will actually be held for them when they walk over.

## Solution
Sojourn coordinates a **confirmed-placement referral** rather than a passive shelter directory:
1. **Minimal Bilingual Triage (`EN` / `हिन्दी`):** Collects only group composition, headcount, and budget cap — never Aadhaar, ABHA, UHID, phone numbers, or medical diagnoses.
2. **Policy & Freshness Gating:** Evaluates every facility through Cedar policies and application-defined freshness thresholds (`FRESH` < 30m, `AGING` 30–120m, `STALE` 120–240m, `BLOCKED` > 240m or unverified), excluding unverified public-only listings.
3. **Timed Operator Confirmation & Auto-Rerouting:** Dispatches one active attempt at a time to the highest-ranked eligible facility. If the operator rejects (`FULL`, `ELIGIBILITY_MISMATCH`, `MAINTENANCE`, `OTHER`) or the window expires, Sojourn automatically reroutes to the next eligible facility until `CONFIRMED` or `EXHAUSTED`.
4. **Atomic Capacity & Arrival Verification:** Reserves beds atomically on acceptance and issues an illustrative QR/referral pass (`SJN-XXXXX`) only after `CONFIRMED`, then verifies arrival (`ADMITTED`) or restores capacity on `CANCELLED`/`NO_SHOW`.

## What Makes It Different
**Confirmed placement over passive discovery.** A directory only shows where a building is; Sojourn tracks eligibility, staleness, operator acceptance, capacity locking, and arrival confirmation as an auditable state machine.

## Built on AWS (Open-Source Cedar)
Sojourn uses the **open-source AWS Cedar authorization policy engine locally through a community-maintained Python binding** (`cedarpy` `4.12.2`, Rust-backed). Six schema-validated Cedar policies (`cedar/policies.cedar` + `cedar/schema.cedarschema`) enforce fail-closed authorization for both family admission eligibility (`AdmitFamily`) and operator-to-facility actions (`AcceptAttempt`, `RejectAttempt`, `PauseIntake`, `VerifyCapacity`, `ConfirmArrival`). Every `ALLOW` and `DENY` decision, along with its `determiningPolicies`, is persisted in the audit log and inspectable in the **Local Stack Viewer**. *(Note: `cedarpy` is a community binding, not an official AWS SDK; Sojourn does not use Amazon Verified Permissions or cloud-deployed AWS services in this local build.)*

## How We Built It
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Framer Motion, Lucide icons, `qrcode.react`.
- **Backend:** Python 3.12, FastAPI local Lambda API adapter (`local_server.py`), AWS Lambda-compatible handlers (`sojourn/handlers/api.py`), Pydantic v2 domain models, `boto3` repository using `TransactWriteItems` & `ConditionExpression`s—tested locally against in-process Moto (`mock_aws`), with `DYNAMODB_ENDPOINT_URL` / AWS DynamoDB unverified.
- **Verification:** 49 backend `pytest` tests (lifecycle, Cedar, concurrency, idempotency, Milestone 1–3C.2 audits), 6 frontend `Vitest` tests, `tsc -b && vite build`, `0` `npm audit` vulnerabilities, and Windows-native E2E smoke tests.

## Privacy & Limitations
- **Privacy:** Sojourn does not request names, contact details, government identification numbers, or medical records. It collects only the minimum accommodation requirements needed for the referral workflow, recursively rejects explicit forbidden fields (`aadhaar`, `abha`, `uid`, `uhid`, `diagnosis`, `phone`, `mobile`, `email`), redacts `referralCode` prior to confirmation, and strips group-composition/session fields from referral responses.
- **Local Demo Boundaries:** All operator identities (`op-*`), bed counts, and acceptances are **simulated**; 4 historical public listings remain `PUBLIC_LISTING_ONLY` and excluded; walking distances are illustrative estimates; ephemeral in-process Moto storage (`mock_aws`) does not survive backend process restarts; DynamoDB Local (`DYNAMODB_ENDPOINT_URL`) and real AWS DynamoDB concurrency and deployment remain unverified.

## AI Tooling & Credits
- **AI Engineering Assistance:** Antigravity (Google Deepmind agentic coding assistant) for architecture review, implementation, test authoring, and reliability/data-integrity auditing.
- **Open-Source Stack & Licences:** Python/FastAPI/Pydantic/Boto3/Moto/CedarPy (MIT/Apache-2.0), React/TypeScript/Vite/Tailwind/Framer Motion/Lucide/`qrcode.react` (MIT/ISC).
- **Public Seed Provenance:** AIIMS Vishram Sadan capacity figures from Jan 10, 2024 AIIMS memorandum and DUSIB night-shelter directory entries (Dec 2026 / Feb 2026 winter plan), used strictly as historical/public reference metadata.
