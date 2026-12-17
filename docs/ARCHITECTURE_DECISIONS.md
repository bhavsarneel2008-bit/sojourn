# Sojourn — Architecture Decisions & Consolidated Review

**Project:** Sojourn  
**Date:** 2026-12-17  
**Status:** Active — Local Development & Verification  
**Cloud Deployment:** Strictly prohibited until explicit human approval  

---

## 1. Consolidated Architecture Challenge

### 1.1 React + TypeScript + Python 3.12 + AWS Serverless (SAM / Lambda / DynamoDB / Cedar)
- **Assessment:** Appropriate and well-suited. A modular monolith in Python 3.12 packaged as AWS Lambda handlers behind API Gateway (local SAM) avoids premature microservice fragmentation while preserving clean module boundaries (`domain`, `repositories`, `cedar_engine`, `matcher`, `lifecycle`, `handlers`). React + TypeScript + Vite + Tailwind provides a fast, accessible mobile-first triage UI and a dense desktop operator/inspector console.
- **Alternative Considered:** Node.js/Express backend or Go backend. Rejected because Python 3.12 aligns with `boto3`, Pydantic v2 strict domain validation, `pytest` + `hypothesis`, and `cedarpy` (official Rust-backed Cedar Python bindings).
- **Risk:** `npm.ps1` is blocked by Windows PowerShell execution policy; mitigated by invoking `npm.cmd` and `npx.cmd` directly without weakening system security policy.

### 1.2 Referral Lifecycle: Preventing Duplicate Bookings, Stale Acceptance & Over-Allocation
- **Decision:** Enforce a strict state machine (`CREATED -> ATTEMPTING -> CONFIRMED -> ADMITTED`, or terminal `EXHAUSTED | CANCELLED | NO_SHOW`) with a single `activeAttemptId` pointer on the Referral record.
- **Mechanism:**
  - Only one `PENDING` attempt may exist per referral (`activeAttemptId`).
  - Acceptance uses DynamoDB `TransactWriteItems` across 3 records atomically:
    1. **Attempt** (`status == PENDING` AND `expiresAt > nowEpochMs`) -> `ACCEPTED`
    2. **Referral** (`status == ATTEMPTING` AND `activeAttemptId == attemptId`) -> `CONFIRMED`
    3. **Facility** (`acceptingRequests == true` AND `verifiedAvailableBeds >= headcount` AND `version == expectedVersion`) -> decrement `verifiedAvailableBeds`, increment `version`
  - **Why not DynamoDB TTL for 5-minute/10-second expiry?** DynamoDB TTL deletion is eventual (can take up to 48 hours). Application-enforced `expiresAt` checked on every read, timeout tick, and acceptance transaction guarantees deterministic expiry and rejects late operator responses.

### 1.3 Separating Public Facility Listings from Operator-Confirmed Availability
- **Decision:** Every facility record strictly separates:
  - `publishedCapacity` & `publishedOccupancy` (attributable public/historical records with `sourceName`, `sourceUrl`, `sourceDate`)
  - `verifiedAvailableBeds` & `operatorVerifiedAt` (live or simulated operator-confirmed state)
  - `operationalMode`: `PUBLIC_LISTING_ONLY` | `SIMULATED_OPERATOR` | `LIVE_OPERATOR`
- **Freshness Thresholds (Application-Defined):**
  - `FRESH`: `< 30` minutes
  - `AGING`: `30–120` minutes
  - `STALE`: `120–240` minutes
  - `BLOCKED`: `> 240` minutes (or `operatorVerifiedAt` is null)
- **Rule:** Public listings without operator verification (`BLOCKED` freshness or `admissionPolicyStatus == UNVERIFIED`) never enter the active placement pool.

### 1.4 Genuine Cedar Enforcement (Not Cosmetic)
- **Decision:** Use `cedarpy` (Rust-backed Cedar Policy engine bindings for Python) to evaluate real `.cedar` policy files against a `.cedarschema` before:
  1. Any facility enters the candidate pool (`Action::"AdmitFamily"`).
  2. Any operator performs `AcceptAttempt`, `RejectAttempt`, `PauseIntake`, `VerifyCapacity`, or `ConfirmArrival`.
- **Separation of Concerns:** Cedar handles **authorization & binary admission-policy gating** (`ALLOW`/`DENY` with determining policy IDs). Python's matcher handles **deterministic candidate ranking** among Cedar-allowed facilities only.
- **Fail-Closed:** If `cedarpy` raises an exception, receives malformed context, or cannot parse policies/entities, the engine returns `DENY` with the error recorded in the audit trace.

### 1.5 Local Demonstrability Without Paid AWS Services
- **Decision:**
  - Provide full `template.yaml` (AWS SAM) and `docker-compose.yml` (DynamoDB Local + shared Docker network) for the target local AWS stack.
  - Because **Docker Desktop** and **AWS SAM CLI** are not installed on this Windows machine (verified in Phase 0), implement a clean `Repository` interface with:
    - `DynamoDBRepository` (`boto3` with `TransactWriteItems` & `ConditionExpression`s targeting DynamoDB Local / `moto` DynamoDB server)
    - Local ASGI/FastAPI adapter (`backend/local_server.py`) that invokes the **exact same Lambda handlers** (`lambda_handler(event, context)`) so the React frontend, Cedar engine, and `boto3` DynamoDB transactions can run and be verified end-to-end locally today.
- **Honest Blocker Register:** Real `sam local start-api` and `amazon/dynamodb-local` Docker container execution remain **BLOCKED** until Docker Desktop and AWS SAM CLI are installed by the user. `moto`-backed `boto3` transaction tests verify the exact `boto3` `TransactWriteItems` and `ConditionExpression` logic in-process, and are reported separately from DynamoDB Local container tests.

### 1.6 Privacy & Minimal Data Collection
- **Decision:** Zero collection, storage, or logging of Aadhaar, ABHA, UID, UHID, medical diagnoses, or patient records.
- In-person hospital document checks store only `requiredDocumentsVerifiedInPerson: bool` and `documentsVerifiedAt: ISO8601`.
- Demo operator identities (`op-sai-sadan`, etc.) are explicitly labeled as simulated identities, not authenticated government officials.
