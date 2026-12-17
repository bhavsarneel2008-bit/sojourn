# Test Results (Independent Audit Re-Run)

**Date:** 2026-12-17

## 1. Backend (`pytest` — Moto-Backed DynamoDB + Genuine `cedarpy 4.12.2`)
- **Command:** `.\.venv\Scripts\python.exe -m pytest backend\tests -v`
- **Result:** **28 passed, 0 failed, 0 skipped** (28.31s)
  - 22 baseline tests + 6 new audit regression tests (`test_audit_regressions.py`).

## 2. Frontend (`Vitest` & Production Build)
- **Test Command:** `npm.cmd --prefix frontend test`
- **Result:** **4 passed, 0 failed, 0 skipped** (`src/App.test.tsx`, 7.15s)
- **Build Command:** `npm.cmd --prefix frontend run build`
- **Result:** **Passed** (`tsc -b && vite build`, 5.31s)

## 3. Blocked Integration Verification
- **DynamoDB Local (`amazon/dynamodb-local`) & AWS SAM Local (`sam local start-api`):** **BLOCKED** — Docker Desktop and AWS SAM CLI are not installed. Use `scripts/verify_dynamodb_local.py` once Docker is available.
