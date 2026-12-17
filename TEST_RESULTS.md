# Test Results (Observed)

**Date:** 2026-12-17  
**Environment:** Windows 11, Python 3.12.10, Node v26.15.0, npm 11.21.3 (`npm.cmd`)

## 1. Backend Test Suite (`pytest`)
- **Command:** `.\.venv\Scripts\python.exe -m pytest backend\tests -v`
- **Result:** **22 passed, 0 failed, 0 skipped** (Duration: 21.99s)
- **Suites:**
  - `test_facilities_and_data.py`: 4/4 passed
  - `test_cedar.py`: 4/4 passed (genuine `cedarpy 4.12.2` Rust-backed evaluation + fail-closed test)
  - `test_matcher.py`: 3/3 passed (30/120/240m boundaries, freshness ranking, empty pool)
  - `test_lifecycle_and_timeout.py`: 6/6 passed (deterministic controllable clock, 9.9s vs 10.0s boundary, cascade, exhaustion, late acceptance conflict, idempotency, arrival/no-show/cancel)
  - `test_concurrency.py`: 2/2 passed (`ThreadPoolExecutor` last-bed race & duplicate acceptance via `boto3` `TransactWriteItems` on `moto`)
  - `test_api_and_security.py`: 3/3 passed (PII rejection, >16KB payload rejection, 403 unauthorized operator, CORS & `nosniff` headers)

## 2. Frontend Test Suite (`Vitest`) & Build (`tsc -b && vite build`)
- **Test Command:** `npm.cmd --prefix frontend test`
- **Result:** **3 passed, 0 failed, 0 skipped** (`src/App.test.tsx`, Duration: 23s)
- **Build Command:** `npm.cmd --prefix frontend run build`
- **Result:** **Passed** (`tsc -b && vite build` built `dist/` in 7.95s)

## 3. Live Local HTTP Server E2E Integration
- **Command:** `uvicorn backend.local_server:app --host 127.0.0.1 --port 8001` probed via `httpx`
- **Observed Output:**
  - `HEALTH: {'status': 'ok', 'mode': 'LOCAL_LAMBDA_ADAPTER_MOTO_DYNAMODB'}`
  - `FACILITIES: 11`
  - `CREATED: ATTEMPTING dusib-584`
  - `ACCEPTED: CONFIRMED SJN-HVLEM`
  - `ARRIVED: ADMITTED`
  - `INSPECTOR_CEDAR: 11 INSPECTOR_DDB: 4`

## 4. Blocked Integration Tests (External Dependencies Missing)
- **Docker Compose + DynamoDB Local (`amazon/dynamodb-local`) + AWS SAM Local (`sam local start-api`):** **BLOCKED** — Docker Desktop and AWS SAM CLI are not installed on this machine, and WSL2 returned `Wsl/E_ACCESSDENIED`.
