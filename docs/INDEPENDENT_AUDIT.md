# Sojourn — Independent Engineering Audit & Pre-Infrastructure Release Gate

**Date:** 2026-12-17  
**Repository:** `N:\Hackathons\Sojurn`  

---

## 1. Pre-Infrastructure Release Gate Remediations

1. **Moto Concurrency Workaround Isolated (`AUD-01` Corrected):**
   - **Root Cause:** `DynamoDBRepository` previously attached a `threading.RLock()` whenever `endpoint_url is None`, which would also affect ordinary AWS DynamoDB clients.
   - **Fix:** Removed `self._tx_lock` and `_transact_write()` completely from `backend/sojourn/repository.py`. Isolated Moto thread-safety serialization into test-only `MotoThreadSafeDynamoClient` (`backend/tests/conftest.py`) and `_LocalMotoClientWrapper` (`backend/local_server.py`, used only when `mock_aws()` is active).
   - **Classification:** `test_last_bed_race_exactly_one_transaction_succeeds` verifies DynamoDB `ConditionExpression`s and conflict handling under Moto; real concurrent DynamoDB locking remains **UNVERIFIED** until tested against DynamoDB Local.
2. **Automatic Local Expiration Worker:**
   - **Fix:** Added FastAPI `lifespan` background `asyncio.Task` in `backend/local_server.py` (`SOJOURN_SWEEP_INTERVAL_SECONDS`, controlled cancellation on shutdown, single worker stored on `app.state.expiry_task`), calling `SojournService.sweep_expired_attempts()`. Added `sweep_handler` in `backend/sojourn/handlers/api.py` for future EventBridge Lambda invocation.
   - **Verification:** `test_automatic_background_expiry_worker_cascades_without_tick` verifies expiry and cascade occur automatically without calling `/tick` or `/ops/sweep`.
3. **DynamoDB-Backed `clientRequestId` Idempotency:**
   - **Fix:** Added `sojourn-idempotency` table (`template.yaml`, `repository.py`), `IdempotencyRecord` (`domain.py`), SHA-256 `requestHash`, `clientSessionId` scoping, 24h retention (`expiresAtEpochMs`), and atomic `create_referral_idempotent_tx()` (`TransactWriteItems` across `sojourn-idempotency` and `sojourn-referrals`).
   - **Verification:** Regression tests cover sequential retries, concurrent 4-thread retries, payload-mismatch `409 Conflict`, failed-transaction zero-orphan guarantee, and expired idempotency record reuse.
4. **npm Audit Resolution (0 Vulnerabilities):**
   - **Prior Findings (6 total — 3 moderate, 3 critical):** `@vitest/mocker` (GHSA-82fw-gwwq-j7x9, GHSA-qxg6-89mg-rqv8), `esbuild` (GHSA-67mh-4wv8-2f99), `tinypool` (GHSA-5gmw-xhrv-c9v3, GHSA-85c8-ppgw-ccpr), `vite` (GHSA-4w7w-66w2-5vf9, GHSA-v6wh-96g9-6wx3, GHSA-587h-7wmj-h5pm, GHSA-9jrq-w75r-8gcw, GHSA-rq7h-c2jc-7f22, GHSA-fx2h-pf6j-xcff, GHSA-p4f5-76q4-ffq7), `vite-node`, `vitest` (GHSA-5xrq-8626-4rwp) — all in devDependencies.
   - **Resolution:** Upgraded `vitest` devDependency to `5.1.2` (`npm.cmd --prefix frontend install -D vitest@latest`) and updated `frontend/src/test/setup.ts` to `@testing-library/jest-dom/vitest`.
   - **Result:** `npm audit` now reports **0 vulnerabilities**.
5. **Local-Only Security Boundaries:**
   - `backend/local_server.py` defaults to `127.0.0.1:8001`.
   - `/ops/reset` and `/ops/sweep` enforce loopback-only `sourceIp` when `SOJOURN_LOCAL_ONLY=1` (`403 Forbidden` otherwise).
   - `X-Operator-Id` is explicitly documented as a simulated local identity, not production authentication.
