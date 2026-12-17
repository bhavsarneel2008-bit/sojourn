# Test Results (Pre-Infrastructure Release Gate)

**Date:** 2026-12-17

## 1. Backend (`pytest` — Moto-Backed DynamoDB + `cedarpy 4.12.2`)
- **Command:** `.\.venv\Scripts\python.exe -m pytest backend\tests -v`
- **Result:** **34 passed, 0 failed, 0 skipped** (41s)
  - 22 baseline tests + 6 audit regression tests + 6 release-gate tests (`test_release_gate.py`).
  - Note: Moto concurrency tests use test-only `MotoThreadSafeDynamoClient` to work around Moto's non-thread-safe in-memory store; real DynamoDB concurrent transaction locking is **UNVERIFIED** until DynamoDB Local is run.

## 2. Frontend (`Vitest`, Build & `npm audit`)
- **Test Command:** `npm.cmd --prefix frontend test`
- **Result:** **5 passed, 0 failed, 0 skipped** (`src/App.test.tsx`, `Vitest v5.1.2`, 3.19s)
- **Build Command:** `npm.cmd --prefix frontend run build`
- **Result:** **Passed** (`tsc -b && vite build`, 7.21s)
- **Audit Command:** `npm.cmd --prefix frontend audit`
- **Result:** **found 0 vulnerabilities**

## 3. Unverified / Blocked External Integrations
- **DynamoDB Local (`amazon/dynamodb-local`) & AWS SAM Local (`sam local start-api`):** **UNVERIFIED / BLOCKED** — Docker Desktop and AWS SAM CLI are not installed.
