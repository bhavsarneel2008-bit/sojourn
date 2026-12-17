# Test Plan

1. **Facility & Data Integrity (`test_facilities_and_data.py`):** Seed uniqueness, AIIMS/DUSIB cluster completeness, unverified listings blocked, Pydantic rejection of negative capacity/bad dates/missing Hindi labels.
2. **Cedar Policy Engine (`test_cedar.py`):** Genuine `cedarpy` operator authorization, wrong/unknown/inactive operator denial, group composition, wheelchair, budget, unverified/blocked/paused denial, fail-closed when engine unavailable.
3. **Matcher & Freshness (`test_matcher.py`):** Exact boundaries at 30, 120, 240 minutes, fresh outranking stale, no-candidate empty result.
4. **Lifecycle & Deterministic Timeouts (`test_lifecycle_and_timeout.py`):** Create -> Accept -> Arrive, rejection cascade & exhaustion, controllable-clock boundary ticks (9.9s vs 10.0s), late acceptance conflict, idempotent `clientRequestId`, invalid referral code, no-show, cancel.
5. **Concurrency (`test_concurrency.py`):** `ThreadPoolExecutor` last-bed race and duplicate acceptance via `boto3` `TransactWriteItems`.
6. **API & Security (`test_api_and_security.py`):** All Lambda handlers, PII field rejection (`aadhaar`, `abha`, `uhid`, `diagnosis`, `phone`), >16KB payload rejection, 403 unauthorized operator, CORS & `nosniff` headers.
7. **Frontend (`App.test.tsx`):** Bilingual switch, 3-step triage -> QR pass rendering, navigation across all 4 views.
