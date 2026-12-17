# SOJOURN

**Beyond finding shelter. Confirming a place to stay.**

Sojourn is a confirmed-placement and accommodation referral system for families accompanying hospital patients during winter, initially modeled around the AIIMS New Delhi / Safdarjung Hospital facility cluster.

> **Local Simulation Notice:** This repository runs locally with simulated operator identities and simulated live bed counts. It does **not** connect to live hospital or DUSIB systems, and **no AWS cloud deployment** has been performed.

## Key Capabilities

1. **Bilingual Attendant Triage (English & हिन्दी):** 3-step, icon-first, minimal-data referral request flow with QR referral pass.
2. **Cedar Policy Gating (`cedarpy`):** Real Rust-backed Cedar policies enforce operator-to-facility authorization and admission eligibility (fail-closed).
3. **Deterministic Candidate Matcher:** Ranks Cedar-allowed facilities by verification freshness (`FRESH` < 30m, `AGING` 30–120m, `STALE` 120–240m, `BLOCKED` > 240m), verified capacity, and walking distance.
4. **Atomic Capacity Allocation (`TransactWriteItems`):** Prevents double-booking and negative capacity under concurrent requests.
5. **Application-Enforced Expiry & Automatic Cascade:** Rejects late operator acceptances and automatically reroutes to the next eligible facility.
6. **Operations Dashboard & AWS Inspector:** Exposes simulated unmet-demand metrics, audit logs (zero PII), and real Cedar + DynamoDB execution traces.

## Quick Start (Windows-Native Local Mode)

```powershell
# Start both backend (127.0.0.1:8001) and frontend (127.0.0.1:5173)
.\scripts\start-sojourn.cmd

# Stop managed local processes safely
.\scripts\stop-sojourn.cmd

# Run all backend, frontend, build, and npm audit checks
.\scripts\run-tests.cmd
```

Open `http://127.0.0.1:5173`.
