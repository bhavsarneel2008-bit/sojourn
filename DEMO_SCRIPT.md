# Sojourn Demo Script (< 180 Seconds)

**Target Duration:** **160 seconds (`2:40`)** — **20-second safety margin** below 180s
**Spoken Word Count:** **192 words** (~88.6s narration at ~130 WPM + ~71.4s UI transitions)
**Precondition:** App running at `http://127.0.0.1:5173` (backend `127.0.0.1:8001` with `DEMO_TIMEOUT_SECONDS=45`), freshly reset once via **Demo Tools → Reset Demo** before recording. (See `docs/WINTER_HACKS_DEMO_SCRIPT.md` and `docs/WINTER_HACKS_DEMO_RUNBOOK.md` for full spoken narration and recovery steps.)

1. **0:00–0:18 — The Winter Problem:** Overview (`/`), hero + `LOCAL DEMO` banner; explain hospital-attendant winter shelter discovery vs. confirmed placement.
2. **0:18–0:34 — Product Differentiator:** Overview Problem Callout + Interactive Coordination Chips (`CREATED` → `ATTEMPTING` → `CONFIRMED` → `ADMITTED`).
3. **0:34–1:10 — Attendant Triage & `ATTEMPTING`:** Click **Find accommodation** → *Women/children*, *2 beds*, *Free (₹0)* → **Request Confirmed Placement**. Show `ATTEMPTING` at the simulated facility labelled `DUSIB Night Shelter NS-584` (`Simulated facility`, `~140m (est.)`, and **no QR pass** yet). *(Optional failover variant: reject as `FULL` in Operator Console to show deterministic cascade to `DUSIB NS-792`.)*
4. **1:10–1:38 — Simulated Operator Acceptance & Pass:** **Operator Console** → `DUSIB NS-584 (Gate 2) [Simulated]` → **Accept & Lock Bed** (`8 → 6`) → Return to **Find Shelter** → Show `CONFIRMED` pass + QR `SJN-XXXXX`.
5. **1:38–2:08 — Live Cedar Policy Evidence (AWS Open-Source Cedar):** **Demo Tools → Local Stack Viewer** → Show live `cedarpy` `ALLOW` (`facility-admission-baseline`), `DENY` (`forbid-blocked-freshness`, `forbid-women-children-mismatch`), and `TransactWriteItems` traces.
6. **2:08–2:25 — Arrival Check-In (`ADMITTED`):** **Operator Console** → Enter `SJN-XXXXX` + slip verification → **Confirm Arrival** → Show `ADMITTED`.
7. **2:25–2:40 — Local-Demo Boundaries & Close:** Overview / `LOCAL DEMO` banner disclosing simulated operators, ephemeral in-process Moto storage, and 49 passing backend tests.
