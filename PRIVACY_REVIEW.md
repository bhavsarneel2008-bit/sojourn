# Privacy Review

## Data Minimization
Sojourn **never** collects, stores, logs, or transmits:
- Aadhaar, ABHA, UID, UHID
- Medical diagnoses, patient records, or medical document images
- Personal phone numbers or emails

## Enforcement
- `assert_no_forbidden_pii()` in `backend/sojourn/domain.py` recursively inspects incoming JSON payloads and rejects any prohibited field with `HTTP 400`.
- In-person hospital slip checks store only a boolean (`requiredDocumentsVerifiedInPerson`) and ISO-8601 timestamp (`documentsVerifiedAt`).
- Audit events record operational state transitions and Cedar/DynamoDB traces without personal identifiers.
