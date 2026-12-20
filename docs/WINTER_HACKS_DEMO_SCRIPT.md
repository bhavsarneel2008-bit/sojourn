# Sojourn — Winter Hacks 2026 Demo Script (< 180 Seconds)

**Target Duration:** **160 seconds (`2:40`)** — **20-second safety margin** below the 180-second limit
**Spoken Word Count:** **192 words**
**Timing Breakdown:** ~88.6 seconds narration (at ~130 WPM natural pace) + ~71.4 seconds UI interaction & transition pauses = **160 seconds total**
**Precondition:** App running locally at `http://127.0.0.1:5173` (backend `127.0.0.1:8001` with `DEMO_TIMEOUT_SECONDS=45`), freshly reset once via **Demo Tools → Reset Demo** before recording.

---

| Time | Duration | Segment | Screen / Route & Action | Spoken Narration (192 words total) |
|---|---|---|---|---|
| **0:00–0:18** | 18s | **1. The Winter Problem** *(33 words)* | Overview (`/`), hero + `LOCAL DEMO` banner. | *"Outside hospitals like AIIMS New Delhi on winter nights, families accompanying patients often sleep outdoors—not because zero shelters exist, but because finding one that accepts their group and holds a bed is broken."* |
| **0:18–0:34** | 16s | **2. Product Differentiator** *(22 words)* | Overview Problem Callout + Coordination Chips (`CREATED` → `ATTEMPTING` → `CONFIRMED` → `ADMITTED`). | *"Sojourn is not a shelter directory. It coordinates a confirmed placement: checking eligibility, requesting operator acceptance, reserving beds atomically, and verifying arrival."* |
| **0:34–1:10** | 36s | **3. Attendant Triage & `ATTEMPTING`** *(40 words)* | Click **Find accommodation** → *Women/children*, *2 beds*, *Free (₹0)* → **Request Confirmed Placement**. Show `ATTEMPTING` (no QR pass yet!) and `Simulated facility`. | *"Sojourn does not request names, contact details, government IDs, or medical records. It dispatches one timed request to a simulated facility labelled DUSIB Night Shelter NS-584. Notice the referral is in `ATTEMPTING` state—no QR pass appears until the facility accepts."* |
| **1:10–1:38** | 28s | **4. Simulated Operator Acceptance & Pass** *(27 words)* | **Operator Console** → `DUSIB NS-584 (Gate 2) [Simulated]` → **Accept & Lock Bed** → Return to **Find Shelter** → Show `CONFIRMED` pass + QR `SJN-XXXXX`. | *"In the simulated operator console, accepting decrements verified beds from 8 to 6 and transitions the referral to `CONFIRMED`, revealing the referral code and illustrative QR pass."* |
| **1:38–2:08** | 30s | **5. Live Cedar Policy Evidence (AWS Open-Source Cedar)** *(30 words)* | **Demo Tools → Local Stack Viewer** → Show live `cedarpy` `ALLOW` (`facility-admission-baseline`) and `DENY` (`forbid-blocked-freshness`, `forbid-women-children-mismatch`) traces. | *"Sojourn uses the open-source AWS Cedar authorization policy engine locally through a community-maintained Python binding. Here are the live schema-validated `ALLOW` and `DENY` decisions—blocking unverified public listings and cross-facility operators."* |
| **2:08–2:25** | 17s | **6. Arrival Check-In (`ADMITTED`)** *(15 words)* | **Operator Console** → Enter `SJN-XXXXX` + slip verification → **Confirm Arrival** → Show `ADMITTED`. | *"When the family arrives, the operator verifies the referral code, transitioning the referral to `ADMITTED`."* |
| **2:25–2:40** | 15s | **7. Local-Demo Boundaries & Close** *(25 words)* | Overview / `LOCAL DEMO` banner. | *"Everything runs locally with simulated operators and ephemeral in-process Moto storage—no live hospital claims, and 49 passing backend tests. Sojourn: confirming a place to stay."* |
