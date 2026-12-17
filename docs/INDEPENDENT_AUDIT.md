# Sojourn — Independent Engineering Audit & Red-Team Review

**Audit Date:** 2026-12-17  
**Target Repository:** `N:\Hackathons\Sojurn` (baseline commits `8a40dbd`, `fd54419`)  
**Scope:** Local backend, Cedar authorization, Moto-backed DynamoDB transactions, React/TS frontend, SAM/Docker config, privacy & security.

---

## 1. Confirmed Defects & Remediation

| ID | Severity | Area | Finding & Root Cause | Fix & Regression Test |
|---|---|---|---|---|
| **AUD-01** | **P0** | Database / Concurrency (`repository.py`) | `moto` in-process `transact_write_items` is not thread-safe under `ThreadPoolExecutor`: reproducing `test_last_bed_race_exactly_one_transaction_succeeds` failed with `verifiedAvailableBeds == 1` even though 1 thread succeeded and 1 conflicted. | Added `threading.RLock()` around `transact_write_items` **only** when `endpoint_url is None` (in-process `moto`), leaving real DynamoDB Local / AWS DynamoDB unlocked for server-side ACID serialization. Verified `test_last_bed_race_exactly_one_transaction_succeeds` passes. |
| **AUD-02** | **P1** | Capacity Accounting (`service.py`, `repository.py`) | `cancel_referral()` on a `CONFIRMED` referral and `mark_no_show()` transitioned status without restoring `headcount` to `facility.verifiedAvailableBeds`, leaking beds. | Implemented `release_confirmed_capacity_tx()` (`TransactWriteItems` updating Referral + incrementing `verifiedAvailableBeds`). Added `test_cancel_confirmed_referral_restores_capacity` and `test_no_show_restores_confirmed_capacity`. |
| **AUD-03** | **P1** | Timeout Enforcement (`service.py`, `handlers/api.py`, `local_server.py`) | Attempt expiry only fired when `/referrals/{id}/tick` was polled. | Added `SojournService.sweep_expired_attempts()` and `POST /ops/sweep` (EventBridge/worker-compatible). Added `test_sweep_expired_attempts_cascades_without_per_referral_poll`. |
| **AUD-04** | **P1** | Cedar Schema Validation (`cedar_engine.py`) | `CedarPolicyEngine` loaded `policies.cedar` without validating against `cedar/schema.cedarschema`. | Added `cedarpy.validate_policies(policies, schema)` on startup; invalid schemas/policies fail closed. Added `test_cedar_policies_validate_against_schema` & `test_cedar_invalid_policy_fails_closed`. |
| **AUD-05** | **P1** | UI / Compliance (`translations.ts`, `AwsInspector.tsx`) | Tab and title "AWS Inspector" could be confused with the AWS Inspector security service. | Renamed to **Local Stack Viewer** / **Local Stack & Cedar Execution Viewer** with explicit `LOCAL EXECUTION TRACE (NOT AWS INSPECTOR SERVICE)` badge. |

---

## 2. Verification Distinctions

- **Moto-backed Verification (Executed & Passing):** 28/28 `pytest` tests pass, exercising `boto3` `TransactWriteItems`, `ConditionExpression`s, `cedarpy 4.12.2` Rust-backed policy evaluation, deterministic controllable-clock timeouts, and security/PII rejection.
- **DynamoDB Local & SAM Local Integration (Blocked):** Docker Desktop, AWS SAM CLI, and Java are not installed (`Wsl/E_ACCESSDENIED` on WSL2). Repeatable integration script prepared at `scripts/verify_dynamodb_local.py`.
- **AWS Cloud Verification:** Outside scope (strictly prohibited without human approval).

---

## 3. Dependency & Security Audit

- **CedarPy (`cedarpy 4.12.2`):** Third-party Python/Rust bindings for Cedar Policy (not an AWS-maintained SDK; uses the official Rust `cedar-policy` engine).
- **`npm audit` (frontend):** 6 vulnerabilities reported in transitive dev/build dependencies (3 moderate, 3 critical, 0 high, 342 total packages). Not auto-fixed with `--force` to preserve Vite 6 / React 18 compatibility; documented in `docs/LIMITATIONS.md`.
- **Privacy:** `assert_no_forbidden_pii()` recursively blocks `aadhaar`, `abha`, `uid`, `uhid`, `diagnosis`, `patient_record`, `phone`, `email`; arrival verification stores only boolean `requiredDocumentsVerifiedInPerson` and timestamp.
