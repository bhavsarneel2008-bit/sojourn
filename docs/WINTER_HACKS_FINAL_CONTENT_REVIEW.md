# Sojourn — Winter Hacks 2026 Final Submission Content Review

**Review Date:** 2026-12-17  
**Baseline Commit:** `c9d735e` (`main`)  
**Scope:** Editorial, factual, rule-compliance, and runbook-rehearsal review of `README.md`, `docs/WINTER_HACKS_SUBMISSION_READINESS.md`, `docs/WINTER_HACKS_WRITEUP_DRAFT.md`, `docs/WINTER_HACKS_DEMO_SCRIPT.md`, and `docs/WINTER_HACKS_DEMO_RUNBOOK.md`.

---

## 1. Consistency & Corrections Summary
- **Cross-Document Consistency:** All 5 documents consistently use **Sojourn**, the tagline (*A place to rest. A clearer way to find it.* / *Beyond finding shelter. Confirming a place to stay.*), the exact persisted state names (`CREATED`, `ATTEMPTING`, `CONFIRMED`, `ADMITTED`, `EXHAUSTED`, `CANCELLED`, `NO_SHOW`), the 11-facility seed counts (`4 PUBLIC_LISTING_ONLY` + `7 SIMULATED_OPERATOR`), Windows-native commands, and all documented local-demo limitations.
- **Factual Corrections Applied in Milestone 3A:**
  1. Added the official submission deadline (`December 20, 2026, midnight IST`) to `WINTER_HACKS_SUBMISSION_READINESS.md`.
  2. Standardized the five official judging criteria names (`Idea and impact`, `Built on AWS`, `Design and usability`, `The execution`, `The demo video`).
  3. Refined chronology language to state that available Git and filesystem evidence is *consistent with development beginning after the event opened on December 17, 2026 at 08:00 IST* (without claiming ordinary timestamps are tamper-proof cryptographic proof).
  4. Standardized Cedar attribution across all documents: *"Sojourn uses the open-source AWS Cedar authorization policy engine locally through a community-maintained Python binding (`cedarpy` `4.12.2`)."*
  5. Added exact spoken word counts per segment (**186 words total**, ~86s narration at ~130 WPM + ~74s UI pauses = **160s (`2:40`) total**, leaving a 20-second margin below 180s) to `WINTER_HACKS_DEMO_SCRIPT.md`.
  6. **Milestone 3B Corrections:**
     - Replaced broad "Zero PII" claims with accurate minimal-data wording grounded in `CreateReferralRequest` and `FORBIDDEN_PII_FIELDS` across `README.md`, `WINTER_HACKS_WRITEUP_DRAFT.md`, and `WINTER_HACKS_DEMO_SCRIPT.md`.
     - Distinguished tested local Moto (`mock_aws`) persistence from unverified `DYNAMODB_ENDPOINT_URL` (DynamoDB Local) and unverified real AWS DynamoDB deployment/concurrency across `README.md`, `WINTER_HACKS_WRITEUP_DRAFT.md`, and `WINTER_HACKS_SUBMISSION_READINESS.md`.
     - Added clean-checkout Windows PowerShell 5.1 setup commands (`python -m venv .venv`, `pip install -r backend\requirements.txt`, `npm.cmd --prefix frontend ci`, `.\scripts\start-sojourn.cmd`, `.\scripts\stop-sojourn.cmd`, `.\scripts\run-tests.cmd`) to `README.md`.

---

## 2. Verification & Runbook Rehearsal
- **Repository Protection:** Confirmed `main` at `c9d735e`; zero modifications in `backend/`, `frontend/`, `cedar/`, `data/`, or `scripts/`.
- **Live Runbook Rehearsal (`SOJOURN_BACKEND_PORT=8054`, `SOJOURN_FRONTEND_PORT=5199`, `DEMO_TIMEOUT_SECONDS=45`):**
  - `REHEARSAL_OK: health=ok fe=200 reset=True create=ATTEMPTING/dusib-584 accept=CONFIRMED code=SJN-UPTVF cedarAllow=2 cedarDeny=8 arrive=ADMITTED metrics=1/1/1`
  - Clean shutdown verified: `LISTENING_PORTS_AFTER_STOP: 0`.
- **Licensing & Attribution:** All Python/npm dependencies use permissive open-source licences (MIT / Apache-2.0 / BSD / ISC); zero secrets, `.env` files, or private paths tracked.

---

## 3. Outstanding Submission Blockers (Owner Actions)
1. Approve and commit `README.md` + `docs/WINTER_HACKS_*.md`.
2. Push `main` to a **Public** GitHub repository and verify signed-out access.
3. Record the `<3 min` demo per `docs/WINTER_HACKS_DEMO_SCRIPT.md` + `docs/WINTER_HACKS_DEMO_RUNBOOK.md`, upload to YouTube (`Public` or `Unlisted`), verify signed-out playback, and submit via the Winter Hacks 2026 form before `December 20, 2026, midnight IST`.
