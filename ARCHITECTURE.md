# Sojourn Architecture

```mermaid
flowchart LR
    UI["React + TS + Vite Frontend"] -->|"HTTP /api"| API["SAM Local API / Local ASGI Lambda Adapter"]
    API --> Handlers["Lambda Handlers (sojourn.handlers.api)"]
    Handlers --> Cedar["Cedar Policy Engine (cedarpy)"]
    Handlers --> Matcher["Deterministic Python Matcher"]
    Handlers --> Repo["DynamoDB Repository (boto3 TransactWriteItems)"]
    Repo --> DDB["DynamoDB Local (Docker) / Moto (Isolated Tests)"]
```

## Referral State Machine

```mermaid
stateDiagram-v2
    [*] --> CREATED
    CREATED --> ATTEMPTING: Dispatch Attempt #1
    ATTEMPTING --> ATTEMPTING: Reject / Timeout -> Cascade
    ATTEMPTING --> CONFIRMED: Operator Accept (TransactWriteItems)
    ATTEMPTING --> EXHAUSTED: No Eligible Facilities Left
    ATTEMPTING --> CANCELLED: Attendant Cancels
    CONFIRMED --> ADMITTED: Arrival Verified (QR / Code)
    CONFIRMED --> NO_SHOW: Arrival Window Missed
    CONFIRMED --> CANCELLED: Attendant Cancels
```
