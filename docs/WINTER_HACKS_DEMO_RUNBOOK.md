# Sojourn — Repeatable Demo Runbook (Windows-Native)

Use this runbook before recording the Winter Hacks 2026 demo video or running a live judge walkthrough.

---

## 1. Pre-Recording Checks
```powershell
git status --short
git log -1 --oneline
```
Expected: `c9d735e` on `main`, clean working tree.

## 2. Clean Startup (Recommended `DEMO_TIMEOUT_SECONDS=45` for Video Pacing)
```powershell
$env:DEMO_TIMEOUT_SECONDS = "45"
.\scripts\start-sojourn.cmd
```
Wait for:
- `Frontend UI : http://127.0.0.1:5173`
- `Backend API : http://127.0.0.1:8001`

Verify readiness:
```powershell
Invoke-RestMethod http://127.0.0.1:8001/health
```
Expected: `{"status":"ok","mode":"LOCAL_LAMBDA_ADAPTER_MOTO_DYNAMODB"}`.

> **Important (Ephemeral In-Process Moto Storage):** Do **not** restart the backend mid-recording; ephemeral in-process Moto storage (`mock_aws`) does not survive backend process restarts and restarts wipe active referrals.

## 3. Pre-Roll Seed Reset
1. Open `http://127.0.0.1:5173` in a clean browser window (1440×900 or 1366×768).
2. Click **Demo Tools → Reset Demo** and confirm **once before recording** so all 11 facilities start at fresh seed state (`DUSIB NS-584` = `8` simulated beds).
3. **Do not click Reset Demo during the recording** after creating your referral.

## 4. Recording Walkthrough
1. **Overview (`/`):** Toggle `हिन्दी` → `English`; click interactive coordination chips (`CREATED` → `ATTEMPTING` → `CONFIRMED`).
2. **Find Shelter:** Select *Family with women or children*, `2` beds, *Free (₹0)* → **Request Confirmed Placement**.
   - Verify `ATTEMPTING` state, `DUSIB Night Shelter NS-584`, `Simulated facility`, `~140m (est.)`, and **no QR code**.
3. **Operator Console:** Select `DUSIB NS-584 (Gate 2) [Simulated]` → **Accept & Lock Bed** → confirm.
   - Verify `Verified Beds (Sim)` drops `8 → 6` and banner shows `Confirmed SJN-XXXXX`.
4. **Find Shelter:** Verify `CONFIRMED` Referral Pass with QR code and `SJN-XXXXX`.
5. **Demo Tools → Local Stack Viewer:** Scroll to show real `cedarpy` `ALLOW` (`facility-admission-baseline`), `DENY` (`forbid-blocked-freshness` / `forbid-women-children-mismatch`), and `TransactWriteItems` entries.
6. **Operator Console (Arrival):** Enter `SJN-XXXXX`, check slip verification, click **Confirm Arrival** → `ADMITTED`.
7. **Demo Tools → Operations:** Show `totalRequests: 1`, `confirmedPlacements: 1`, `verifiedArrivals: 1`.

## 5. Recovery & Shutdown
- If an attempt times out mid-take: click **Demo Tools → Reset Demo**, wait 1s, and restart from Step 4.2.
- After recording:
```powershell
.\scripts\stop-sojourn.cmd
```
