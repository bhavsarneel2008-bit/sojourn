# Sojourn — Winter Hacks 2026 Submission Readiness Assessment

**Assessment Date:** 2026-12-17  
**Baseline Commit:** `c9d735e` (`main`)  
**Official Event Window:** `2026-12-17 08:00:00 IST` to `2026-12-20 midnight IST`

---

## 1. Gate A — Project Chronology & Eligibility
- **Classification:** **VERIFIED CONSISTENT WITH EVENT START**
- **Statement:** The available Git and filesystem evidence is consistent with development beginning after the event opened on December 17, 2026 at 08:00 IST. *(Note: ordinary Git and filesystem timestamps are operational records, not tamper-proof cryptographic proof.)*
- **Root Commit:** `8a40dbd1d93993f215cb9890a2c42ca65778828c`
  - **Author Timestamp:** `2026-12-17 12:15:49 +0530` (IST)
  - **Committer Timestamp:** `2026-12-17 12:15:49 +0530` (IST)
  - **Message:** `feat: implement Sojourn backend, Cedar policies, DynamoDB repo, and 22-test suite`
- **Earliest Local File Timestamp:** `2026-12-17 12:09:22 IST` (`.venv/pyvenv.cfg`).
- **Branch & Reflog Integrity:** Single branch `main` with 12 linear commits (`8a40dbd` → `c9d735e`, latest `2026-12-17 19:27:33 +0530`), 12 matching `git reflog` entries, no rebases, amends, squashes, or pre-event code.

---

## 2. Gate B — AWS Open-Source Integration Proof (Cedar)
- **Classification:** **VERIFIED GENUINE LOCAL INTEGRATION**
- **Accurate Attribution:** *"Sojourn uses the open-source AWS Cedar authorization policy engine locally, through a community-maintained Python binding (`cedarpy` `4.12.2`)."*
- **Important Disclaimers:**
  - `cedarpy` (`4.12.2`, Apache-2.0) is a community-maintained Rust-backed Python binding (`_cedarpy.cp312-win_amd64.pyd`), **not** an official AWS-supported SDK.
  - Sojourn does **not** use Amazon Verified Permissions, AWS Lambda in the cloud, or hosted AWS DynamoDB.
- **Schema & Policy Validation:** `CedarPolicyEngine.__init__` validates all 6 `@id`-tagged policies in `cedar/policies.cedar` against `cedar/schema.cedarschema` via `cedarpy.Schema.from_str` and `cedarpy.validate_policies` (`schema_validation_errors == []`).
- **Captured Runtime Evidence:**
  - **ALLOW (`AdmitFamily`):** `principal: Sojourn::FamilyGroup::"ref-demo"`, `resource: Sojourn::Facility::"dusib-584"` → `decision: "ALLOW"`, `determiningPolicies: ["facility-admission-baseline"]`.
  - **DENY (`AdmitFamily`):** `principal: Sojourn::FamilyGroup::"ref-demo"`, `resource: Sojourn::Facility::"aiims-aashray"` → `decision: "DENY"`, `determiningPolicies: ["forbid-blocked-freshness", "forbid-women-children-mismatch"]`.
  - **DENY (`AcceptAttempt`):** `principal: Sojourn::Operator::"op-rajgariya"`, `resource: Sojourn::Facility::"dusib-584"` → `decision: "DENY"`, `determiningPolicies: []` (default-deny).
  - **Fail-Closed:** `force_unavailable=True` or invalid policies return `DENY` with explicit error diagnostics.

---

## 3. Gate C — Product & Evidence Credibility Boundaries
- **Historical vs. Simulated vs. Live:**
  - 4 facilities (`aiims-aashray`, `aiims-infosys`, `dusib-575`, `dusib-793`) are `PUBLIC_LISTING_ONLY` / `UNVERIFIED` (`verifiedAvailableBeds: 0`, excluded from matching).
  - 7 active demo facilities (`SIMULATED_OPERATOR`) use simulated bed counts and simulated operator identities (`op-*`).
  - **Zero live hospital or DUSIB integrations exist; zero real beds are booked; AIIMS/DUSIB have not endorsed Sojourn.**
- **Documented Limitations (Preserved):**
  - Moto in-process persistence (`mock_aws`) does not survive backend process restarts.
  - Operator identity (`X-Operator-Id`) is simulated and unauthenticated; `GET /referrals/{id}` is unauthenticated.
  - Real AWS DynamoDB / DynamoDB Local concurrency and SAM deployment remain unverified without Docker/AWS.
  - Walking distances (`~Xm (est.)`) are manual illustrative estimates without GPS coordinates or routing APIs.

---

## 4. Judging Criteria Mapping

| Criterion | Strongest Evidence | Weakness / Gap | Must Demonstrate in Video | Claims to Avoid |
|---|---|---|---|---|
| **1. Idea and impact** | Addresses documented winter attendant-accommodation gap around AIIMS New Delhi; focuses on *confirmed placement* rather than passive shelter lists. | No live shelter partnerships or field impact metrics. | Side-by-side problem framing + 3-step bilingual triage (`EN`/`हिन्दी`). | "Live beds", "official AIIMS/DUSIB app", or "real-world impact measured". |
| **2. Built on AWS** | Genuine Rust-backed Cedar policy evaluation (`cedarpy 4.12.2`) with schema validation, fail-closed gating, and live Inspector traces; SAM/DynamoDB-compatible architecture. | Runs locally on Moto + `cedarpy` without cloud deployment or Amazon Verified Permissions. | **Local Stack Viewer** showing real Cedar `ALLOW`/`DENY` traces & `determiningPolicies`. | "Deployed on AWS", "Amazon Verified Permissions", or "`cedarpy` is an official AWS SDK". |
| **3. Design and usability** | Editorial alabaster/pine/amber UI, bilingual English/हिन्दी, plain-language family copy, separated Demo Tools, mobile drawer. | 10s default attempt window requires `DEMO_TIMEOUT_SECONDS=45` for comfortable live narration. | Triage flow, `ATTEMPTING` state (no pass yet), and `CONFIRMED` QR pass. | Overstating illustrative QR pass as a binding real-world ticket. |
| **4. The execution** | 45 passing backend tests + 6 Vitest tests + `tsc/vite` build + 0 npm audit vulns; Milestone 1 & 2/2A audits; atomic capacity & idempotency tested on Moto. | Moto concurrency requires `_LocalMotoClientWrapper`; `DYNAMODB_ENDPOINT_URL` & real AWS DynamoDB unverified. | Operator accept + atomic bed decrement + arrival check-in (`ADMITTED`). | Claiming Moto tests prove AWS production concurrency. |
| **5. The demo video** | Coherent 160-second (`2:40`, 186 spoken words) end-to-end story with repeatable runbook and real local app. | Video not yet recorded/uploaded. | Complete live flow in `~160s` with visible Cedar `ALLOW`/`DENY`. | Static slides instead of live Cedar traces. |

---

## 5. Public Repository Readiness Checklist (Requires Owner Approval)
- [x] Zero secrets, API keys, or `.env` files tracked (`git ls-files` verified).
- [x] Zero personal machine paths (`Users\Neel`) in source/docs outside system logs.
- [x] `.gitignore` excludes `.venv`, `node_modules`, `.sojourn-pids.json`, `.sojourn-*.log`.
- [x] Open-source dependency licences verified (MIT / Apache-2.0 / BSD / ISC across Python & npm).
- [ ] **Owner Action:** Create GitHub repository, set remote, push `main`, verify visibility = **Public**, and check in a signed-out browser.
- [ ] **Owner Action:** Record `<3 min` demo video per `docs/WINTER_HACKS_DEMO_SCRIPT.md`, upload to YouTube (`Public` or `Unlisted`), verify signed-out playback.
- [ ] **Owner Action:** Submit repository URL, YouTube URL, and `docs/WINTER_HACKS_WRITEUP_DRAFT.md` via the Winter Hacks 2026 form before deadline.
