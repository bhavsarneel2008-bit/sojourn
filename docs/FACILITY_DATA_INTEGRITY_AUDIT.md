# Sojourn — Milestone 1: Facility Data Integrity & Credibility Audit

**Audit Date:** 2026-12-17  
**Baseline Commit:** `a702704`  
**Scope:** `data/facilities.seed.json`, `DATA_SOURCES.md`, `backend/sojourn/domain.py`, `backend/sojourn/matcher.py`, `backend/sojourn/repository.py`, `frontend/src/components/*`.

---

## 1. Complete Facility Inventory (11 Records)

| `facilityId` | Name (EN) | Category | Published Cap | Source & Date | Mode | Sim Beds | Freshness (Seed) | Est. Distance | Eligible? |
|---|---|---|---|---|---|---|---|---|---|
| `aiims-sai-sadan` | Shri Sai Vishram Sadan (AIIMS) | `AIIMS_VISHRAM_SADAN` | 100 | AIIMS Memo `2024-01-10` | `SIMULATED_OPERATOR` | 6 | `FRESH` (-5m) | 220m (est.) | Yes (families) |
| `aiims-rajgariya` | Rajgarhia Vishram Sadan (AIIMS Gate 5) | `AIIMS_VISHRAM_SADAN` | 149 | AIIMS Memo `2024-01-10` | `SIMULATED_OPERATOR` | 10 | `AGING` (-45m) | 310m (est.) | Yes (max ₹150) |
| `aiims-power-grid` | Power Grid Vishram Sadan (JPNATC AIIMS) | `AIIMS_VISHRAM_SADAN` | 300 | AIIMS / Sansad `2024-01-10` | `SIMULATED_OPERATOR` | 12 | `FRESH` (-5m) | 550m (est.) | Yes (max ₹150) |
| `aiims-aashray` | Aashray / CRPF Vishram Sadan (AIIMS) | `AIIMS_VISHRAM_SADAN` | 300 | AIIMS Memo `2024-01-10` | `PUBLIC_LISTING_ONLY` | 0 | `BLOCKED` (`null`) | `null` | **No** (`UNVERIFIED`) |
| `aiims-infosys` | Infosys Foundation Vishram Sadan | `AIIMS_VISHRAM_SADAN` | 800 | Infosys / CSRBOX `2024-01-10` | `PUBLIC_LISTING_ONLY` | 0 | `BLOCKED` (`null`) | `null` | **No** (`UNVERIFIED`) |
| `dusib-584` | DUSIB NS-584 (AIIMS Metro Gate 2) | `DUSIB_NIGHT_SHELTER` | 30 | DUSIB Directory `2026-12-01` | `SIMULATED_OPERATOR` | 8 | `FRESH` (-5m) | 140m (est.) | Yes (free) |
| `dusib-773` | DUSIB NS-773 (AIIMS Gate 3) | `DUSIB_NIGHT_SHELTER` | 20 | DUSIB Directory `2026-12-01` | `SIMULATED_OPERATOR` | 5 | `FRESH` (-5m) | 180m (est.) | Yes (solo male) |
| `dusib-536` | DUSIB NS-536 (AIIMS Site-1 / Behind Hanger) | `DUSIB_NIGHT_SHELTER` | 80 | DUSIB Directory `2026-12-01` | `SIMULATED_OPERATOR` | 15 | `STALE` (-150m) | 260m (est.) | Yes (free, penalized) |
| `dusib-575` | DUSIB NS-575 (AIIMS Gate 4 / Footover Bridge) | `DUSIB_NIGHT_SHELTER` | 50 | DUSIB Directory `2026-12-01` | `PUBLIC_LISTING_ONLY` | 0 | `BLOCKED` (`null`) | 210m (est.) | **No** (`UNVERIFIED`) |
| `dusib-792` | DUSIB NS-792 (AIIMS Gate 9 / Opp. Safdarjung) | `DUSIB_NIGHT_SHELTER` | 40 | DUSIB / Winter Plan `2026-02-01` | `SIMULATED_OPERATOR` | 9 | `FRESH` (-5m) | 340m (est.) | Yes (free, WC) |
| `dusib-793` | DUSIB Winter Tent NS-793 (Sports Injury Centre Tent-1) | `DUSIB_WINTER_TENT` | 40 | DUSIB / Rajya Sabha `2026-02-01` | `PUBLIC_LISTING_ONLY` | 0 | `BLOCKED` (`null`) | 390m (est.) | **No** (`UNVERIFIED`) |

---

## 2. Provenance Classification
- **Historical Public Information (`publishedCapacity`, `sourceName`, `sourceUrl`, `sourceDate`):** All 11 records retain attributable public capacities and dates. `publishedOccupancy` is `null` (not fabricated). `aiims-aashray`, `aiims-infosys`, `dusib-575`, and `dusib-793` remain `PUBLIC_LISTING_ONLY` / `UNVERIFIED` and never enter the candidate pool.
- **Simulated Operator Information (`verifiedAvailableBeds`, `operatorVerifiedAt`, `SIMULATED_OPERATOR`):** The 7 active demo facilities use simulated capacities and simulated operator identities (`op-*`) so the referral lifecycle can be demonstrated locally.
- **Verified Current Information:** **None.** Sojourn has zero live hospital or DUSIB integrations; no record is classified as live-verified.

---

## 3. Distance, Freshness & Capacity Audits
- **Walking Distance Audit:** `walkingDistanceMeters` values in `facilities.seed.json` are manually entered illustrative estimates without coordinates (`lat`/`lng`) or routing API provenance. **Remediation:** Relabeled in UI (`TriageView.tsx`) as `~{m}m (est.)` with explanatory tooltip/caption; `null` distances render nothing.
- **Freshness Audit:** `compute_freshness()` (`domain.py`) evaluates `operatorVerifiedAt` against application-defined thresholds (`<30m FRESH`, `30–120m AGING`, `120–240m STALE`, `>240m or null BLOCKED`, future skew `<-5m BLOCKED`). UI now explicitly discloses that these are application-defined thresholds and simulated timestamps.
- **Capacity Separation Audit:** `publishedCapacity` (historical) is never mutated or used for matching; `verifiedAvailableBeds` (simulated) is atomically decremented/restored via `TransactWriteItems` (`accept_attempt_tx`, `release_confirmed_capacity_tx`). Zero backend lifecycle defects found.
