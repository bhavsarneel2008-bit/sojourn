# Local AWS Stack Setup

## Current Local Mode (No Docker / SAM CLI Required)
Run the local Lambda ASGI adapter backed by in-process `moto` DynamoDB and genuine `cedarpy`:
```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.local_server:app --host 127.0.0.1 --port 8001
npm.cmd --prefix frontend run dev
```

## Full Docker + AWS SAM Local Mode (When Docker Desktop & SAM CLI Are Installed)
1. Install Docker Desktop (Windows x64) and AWS SAM CLI (`AWS_SAM_CLI_64_PY3.msi`).
2. Start DynamoDB Local:
   ```powershell
   docker compose up -d dynamodb-local
   ```
3. Bootstrap tables and seed facilities:
   ```powershell
   $env:DYNAMODB_ENDPOINT_URL="http://localhost:8000"
   .\.venv\Scripts\python.exe -m backend.sojourn.bootstrap
   ```
4. Start SAM local API on port 3001:
   ```powershell
   sam local start-api --docker-network sojourn-net --port 3001
   ```
