# Test Results (Observed Verification Summary)

**Latest Verification Date:** `2026-12-18 18:50 IST`
**Commit / Branch:** `32d3f78` on `main` (synced with `origin/main`, plus uncommitted doc/heading reconciliation)
**Environment:** Windows 11, Python 3.12.10, `cedarpy 4.12.2`, Node.js, npm (`npm.cmd`)

---

## 1. Current Verification Matrix (`2026-12-18`)

| Check | Result | Counts | Timestamp | Evidence | Limitations |
|---|---|---|---|---|---|
| **Backend `pytest`** (`.\.venv\Scripts\python.exe -m pytest backend\tests -v`) | **PASS** | **49 passed, 0 failed, 0 skipped** (`1` Starlette `httpx` deprecation warning) | `2026-12-18 18:50 IST` | `.\scripts\run-tests.cmd` (`task-1268`) | Runs against in-process Moto (`mock_aws`), not real AWS DynamoDB |
| **Frontend `Vitest`** (`npm.cmd --prefix frontend test`) | **PASS** | **6 passed, 0 failed, 0 skipped** (`2.26s`) | `2026-12-18 18:50 IST` | `frontend/src/App.test.tsx` (`task-1268`) | Uses mocked `fetch` + JSDOM |
| **Frontend Build** (`tsc -b && vite build`) | **PASS** | `2033` modules transformed (`3.14s`) | `2026-12-18 18:50 IST` | `frontend/dist/` (`task-1268`) | Production static bundle only |
| **Frontend `npm audit`** | **PASS** | **0 vulnerabilities** | `2026-12-18 18:50 IST` | `.\scripts\run-tests.cmd` (`task-1268`) | Reflects current `package-lock.json` |
| **Cedar Schema & Policy Validation** (`cedarpy 4.12.2`) | **PASS** | `6` policies validated; `0` schema errors; `ALLOW`/`DENY`/fail-closed verified | `2026-12-18 18:50 IST` | `test_cedar.py`, `test_audit_regressions.py` | Local community binding (`cedarpy`), not Amazon Verified Permissions |
| **Windows-Native E2E Smoke Test** (`8057`/`5202`) | **PASS** | Health, triage, `/tick`, accept, pass, `ADMITTED`, `reject`+reroute, `cancel`+restore, `LISTENING_PORTS_AFTER_STOP: 0` | `2026-12-17 23:44 IST` (on identical `32d3f78` code) | `task-1141` | Local Moto adapter |
| **Docker / DynamoDB Local / SAM Local** | **BLOCKED** | N/A | `2026-12-18` | `LIMITATIONS.md` | Docker Desktop & SAM CLI not installed; WSL2 `Wsl/E_ACCESSDENIED` |

---

## 2. Historical Baseline (`2026-12-17` — Phase 1 Initial Build)
*(Retained for audit provenance; superseded by Section 1 above.)*
- Initial Phase 1 scaffold verification recorded **22 passed** backend `pytest` tests (`21.99s`) and **3 passed** `Vitest` tests (`src/App.test.tsx`). Subsequent milestones (independent audit, release gate, Milestone 1–3C.2) expanded coverage to **49 backend tests** and **6 frontend tests** and resolved the initial 6 `npm audit` dev-dependency advisories to **0**.
