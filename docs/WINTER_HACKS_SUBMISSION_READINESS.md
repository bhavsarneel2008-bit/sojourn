# SOJOURN
## Winter Hacks 2026 — Project Submission & Readiness Assessment

**Project:** Sojourn — A place to rest. A clearer way to find it.  
**Event:** Winter Hacks 2026  
**Assessment date:** 18 December 2026  
**Repository:** https://github.com/bhavsarneel2008-bit/sojourn  
**Verified commit:** `32d3f78695c6470162d68160870f75f7a86eba71` (`main`)  
**Event window:** 17 December 2026, 08:00 IST – 20 December 2026, midnight IST

---

## 1. Project Overview

Sojourn is a bilingual accommodation-referral coordination platform designed around the challenges faced by families accompanying patients at hospitals during extreme winter conditions.

Finding a shelter listing is not the same as securing a place to stay. Availability can change, eligibility requirements differ, and families may struggle to determine whether a facility can actually accommodate them.

Sojourn addresses this coordination gap by focusing on **confirmed placement rather than passive shelter discovery**.

The platform demonstrates a structured referral workflow:

1. An attendant submits basic accommodation requirements through a guided English or Hindi interface.
2. The system evaluates eligible facilities using authorization policies and deterministic matching.
3. A referral is dispatched to an operator for acceptance.
4. An operator can accept or reject the request.
5. Acceptance reserves simulated capacity and generates an illustrative referral pass.
6. Arrival can be verified through the operator interface, completing the referral lifecycle.

The intended outcome is a more transparent and accountable accommodation-referral process, with visibility into unsuccessful requests and unmet demand.

**Sojourn is a working local demonstration, not a live hospital or shelter booking service.**

## 2. Problem and Intended Impact

Families accompanying patients at major hospitals can face difficulty locating suitable accommodation, particularly during severe winter conditions.

Historical documentation from AIIMS describes accommodation facilities for patient attendants and identifies awareness and access challenges. More recent public reporting also indicates continuing accommodation pressures around the AIIMS–Safdarjung area.

Sojourn explores how fragmented facility information and uncertain availability can be addressed through a coordinated referral and operator-confirmation workflow.

Its intended impact is to:

- Reduce the uncertainty involved in finding suitable accommodation.
- Make eligibility and facility suitability explicit.
- Replace unverified discovery with an operator-confirmation step.
- Prevent simulated capacity from being allocated twice.
- Provide a traceable referral lifecycle from request to arrival.
- Make unsuccessful referrals and unmet demand visible.

There are currently no live shelter partnerships, field-impact measurements, or confirmed institutional deployments. The impact described here is the intended outcome of the proposed system, not a measured real-world result.

## 3. Technical Implementation

### Frontend

- React 18
- TypeScript
- Vite
- Tailwind CSS
- Framer Motion
- Lucide icons
- QR-code rendering

The interface supports English and Hindi, with separate attendant-facing and operator-facing experiences. It uses plain-language instructions and responsive layouts designed for mobile accessibility.

### Backend

- Python 3.12
- FastAPI local adapter
- Pydantic v2
- AWS Lambda-oriented handler structure
- `boto3` DynamoDB repository implementation
- Transactional writes and conditional expressions
- In-process Moto (`mock_aws`) for local testing

### Authorization and Policy Evaluation

Sojourn uses the open-source AWS Cedar authorization policy engine locally through `cedarpy` version `4.12.2`, a community-maintained, Rust-backed Python binding.

The implementation includes:

- Cedar policy evaluation before deterministic facility ranking.
- Schema validation of six policy definitions.
- Explicit authorization decisions.
- Fail-closed behavior when policy evaluation is unavailable or invalid.
- Runtime visibility into policy decisions and determining policy IDs.

**Attribution clarification:** Cedar is an open-source authorization policy language and engine associated with AWS. `cedarpy` is a community-maintained Python binding, not an official AWS-supported SDK. Sojourn does not use Amazon Verified Permissions.

### Data and Capacity Management

The referral workflow uses transactional and conditional-write operations to enforce important invariants:

- An attempt must still be pending and unexpired before acceptance.
- The referral must still be in the expected state and reference the active attempt.
- The facility must be accepting requests and have sufficient verified simulated capacity.
- Capacity reservation and referral confirmation occur atomically.
- Cancellation and no-show handling restore reserved capacity once.
- Idempotency keys prevent duplicate referral creation from repeated requests.

These transaction paths have been exercised against in-process Moto DynamoDB. Real AWS DynamoDB concurrency has not been verified.

## 4. AWS Open-Source Integration Evidence

**Integration classification: Genuine local integration using AWS open-source technology.**

Sojourn integrates the open-source Cedar policy engine locally and exposes policy decisions through its Local Stack Viewer.

The implementation validates all six policy definitions against the Cedar schema.

Captured runtime examples include:

| Evaluation | Decision | Determining policies |
|---|---|---|
| Eligible family requesting an eligible facility (`AdmitFamily`) | ALLOW | `facility-admission-baseline` |
| Family requesting a blocked or unsuitable facility (`AdmitFamily`) | DENY | `forbid-blocked-freshness`, `forbid-women-children-mismatch` |
| Operator attempting an action without an applicable allowing policy (`AcceptAttempt`) | DENY | Default-deny |
| Policy engine unavailable or invalid | DENY | Fail-closed behavior |

The Local Stack Viewer displays Cedar decisions, determining policies, diagnostics and local transaction traces.

The backend also contains AWS Lambda-oriented handlers and a `boto3` DynamoDB repository, alongside an experimental SAM template.

**Deployment clarification:** The current application runs locally. It is not deployed to AWS Lambda, Amazon Verified Permissions or hosted AWS DynamoDB. The SAM template is experimental and is not deployment-ready.

## 5. Referral Lifecycle and Core Workflow

The application demonstrates the following referral states:

`CREATED → ATTEMPTING → CONFIRMED → ADMITTED`

Alternative terminal outcomes include:

- `EXHAUSTED` — no eligible facility successfully confirms the request.
- `CANCELLED` — the referral is cancelled.
- `NO_SHOW` — the confirmed arrival window is missed.

The demonstration distinguishes between an attempted referral and a confirmed placement.

A QR referral pass is displayed only after simulated operator acceptance. Arrival verification then moves the referral to `ADMITTED`.

This distinction is central to Sojourn's design: a facility listing or dispatched request is not presented as a confirmed booking.

## 6. Data Credibility and Privacy Boundaries

The demonstration intentionally separates historical public information from simulated operational data.

### Facility data

- Four facilities (`aiims-aashray`, `aiims-infosys`, `dusib-575`, `dusib-793`) are classified as `PUBLIC_LISTING_ONLY` or `UNVERIFIED`.
- These records have `verifiedAvailableBeds: 0` and are excluded from matching.
- Seven active demonstration facilities use `SIMULATED_OPERATOR` records, simulated bed counts and simulated operator identities.

**There are no live hospital or DUSIB integrations, no real beds are booked, and AIIMS or DUSIB has not endorsed Sojourn.**

### Privacy

Sojourn does not request:

- Patient names.
- Contact details.
- Aadhaar, ABHA or other government identification numbers.
- Medical records or diagnoses.

It collects only the accommodation requirements needed to demonstrate the referral workflow. Explicitly forbidden fields are rejected, and referral responses are redacted before confirmation.

The current demonstration uses simulated operator identities and local-only access boundaries. These are not substitutes for production authentication or authorization.

## 7. Verification and Test Results

**Latest recorded verification: 18 December 2026**

| Verification | Result | Evidence |
|---|---|---|
| Backend `pytest` | **49 passed, 0 failed, 0 skipped** | In-process Moto-backed test suite |
| Frontend Vitest | **6 passed, 0 failed, 0 skipped** | Frontend component tests |
| TypeScript and Vite production build | **PASS** | `tsc -b && vite build` |
| npm dependency audit | **0 vulnerabilities** | `npm audit` |
| Cedar schema and policy validation | **PASS** | Six policies validated, zero schema errors |
| Cedar ALLOW/DENY and fail-closed tests | **PASS** | Local Cedar evaluation |
| Windows-native end-to-end smoke test | **PASS** | Health, triage, dispatch, acceptance, arrival, rejection, rerouting and cancellation |

The Windows-native end-to-end smoke test was recorded on 17 December 2026 against commit `32d3f78`.

The automated test suite verifies application behavior against local test infrastructure. It does not establish production readiness or real AWS concurrency guarantees.

## 8. Known Limitations

The following limitations are explicitly acknowledged:

1. **Ephemeral storage:** The current local demonstration uses in-process Moto (`mock_aws`) storage. State does not survive backend process restarts.
2. **AWS deployment:** Real AWS DynamoDB, DynamoDB Local and SAM Local have not been executed or verified.
3. **Operator authentication:** Operator identities use a simulated `SIMULATED_OPERATORS` map. Cognito/JWT authentication is not implemented.
4. **Referral access:** `GET /referrals/{id}` is unauthenticated, although its response is redacted. Production requires session-scoped referral access and cancellation capabilities.
5. **External integrations:** No live hospital, DUSIB or shelter APIs are connected.
6. **Availability:** All active demonstration bed counts and operator acceptances are simulated.
7. **Distances:** Displayed walking distances are illustrative estimates, not GPS- or routing-API-derived measurements.
8. **Polling:** The frontend uses periodic polling without hidden-tab suspension or backoff. This is acceptable for the current local demonstration but requires further optimization for production.

These limitations are part of the current implementation boundary and should not be interpreted as completed production capabilities.

## 9. Winter Hacks Judging Criteria Alignment

| Criterion | Sojourn's evidence | Remaining limitation |
|---|---|---|
| **Idea and impact** | Addresses the winter accommodation coordination problem for hospital attendants, with an emphasis on confirmed placement. | No live partners or measured field impact. |
| **Built on AWS** | Local integration of open-source AWS Cedar, schema validation, policy evaluation, AWS-oriented handlers and a `boto3` repository. | No AWS cloud deployment or Amazon Verified Permissions integration. |
| **Design and usability** | Bilingual interface, responsive design, plain-language triage, distinct operator console and referral lifecycle. | Current operator workflow is simulated. |
| **Execution** | 49 backend tests, 6 frontend tests, successful build, zero npm audit vulnerabilities and verified local workflows. | Real AWS infrastructure and production concurrency remain unverified. |
| **Demonstration** | A repeatable, approximately 160-second live application demonstration with Cedar ALLOW/DENY evidence. | Final recording and public playback verification remain outstanding. |

## 10. Demonstration Plan

**Target duration:** 160 seconds (2 minutes 40 seconds)  
**Submission limit:** Under 180 seconds  
**Spoken script:** 192 words

The demonstration follows one complete referral:

| Time | Demonstration segment |
|---|---|
| 0:00–0:18 | Introduce the winter accommodation problem and Sojourn's purpose. |
| 0:18–0:34 | Explain the distinction between discovery and confirmed placement. |
| 0:34–1:10 | Submit a bilingual accommodation request and show `ATTEMPTING`. |
| 1:10–1:38 | Accept the simulated request through the operator console and display the confirmed QR referral pass. |
| 1:38–2:08 | Open Local Stack Viewer and demonstrate live Cedar ALLOW/DENY decisions and transaction traces. |
| 2:08–2:25 | Verify arrival and demonstrate the `ADMITTED` state. |
| 2:25–2:40 | Explain local-demo boundaries and close. |

The demonstration uses a locally running application and explicitly labels simulated facilities, operators, capacity and storage.

## 11. Repository and Project Provenance

**Public repository:**  
https://github.com/bhavsarneel2008-bit/sojourn

**Verified commit:**  
`32d3f78695c6470162d68160870f75f7a86eba71`

The available Git history contains 14 linear commits on `main`, with 14 corresponding local commit entries in the available reflog.

The root commit is dated 17 December 2026 at 12:15:49 IST. The earliest observed local file timestamp is 17 December 2026 at 12:09:22 IST.

Both timestamps are later than the official event opening time of 08:00 IST.

These ordinary Git and filesystem records are consistent with development beginning after the event opened. They are not independently tamper-proof evidence and cannot conclusively establish the absence of earlier external work or historical rewriting.

The repository has been pushed to GitHub. A signed-out browser verification remains an owner-side submission check.

## 12. Final Submission Status

| Item | Status |
|---|---|
| Project implementation | Completed for local demonstration |
| Cedar integration | Verified locally |
| Backend and frontend tests | Passed |
| Production frontend build | Passed |
| Dependency security audit | Zero reported vulnerabilities |
| Windows-native startup | Verified |
| Public GitHub repository | Created and pushed |
| Demo script and runbook | Prepared |
| Final video recording | Pending |
| Signed-out repository verification | Pending |
| Official submission form | Pending |

### Final Statement

Sojourn demonstrates a working, bilingual accommodation-referral coordination workflow built around a meaningful distinction: discovering a facility is not the same as securing a confirmed placement.

Its implementation combines an accessible attendant-facing interface, deterministic matching, Cedar authorization policies, transactional capacity handling, simulated operator confirmation and an auditable referral lifecycle.

The project has been implemented and tested as a Windows-native local demonstration, with its infrastructure, data and integration limitations explicitly documented.

**Sojourn's central contribution is its focus on the transition from accommodation discovery to operator-confirmed referral and verified arrival.**