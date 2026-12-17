# Sojourn Demo Script

1. **Attendant Triage (Mobile/Bilingual):** Open `http://localhost:5173`, toggle `हिन्दी / English`, select *Family with women or children*, set 2 beds, *Free shelter only*, and submit.
2. **Live Dispatch & Countdown:** Observe the 10s countdown and Cedar-gated dispatch to `DUSIB NS-584`.
3. **Automatic Cascade:** Let the 10s timer expire (or click `FULL` in **Operator Console**) and watch automatic rerouting to `DUSIB NS-792`.
4. **Operator Acceptance & QR Pass:** In **Operator Console**, select `DUSIB NS-792` and click **Accept & Reserve**. Switch back to **Attendant Triage** to see the **CONFIRMED** QR referral pass and code (`SJN-XXXXX`).
5. **Arrival Check-In:** Enter the Referral ID and Code in **Operator Console**, confirm arrival, and observe `ADMITTED`.
6. **AWS Inspector & Operations:** Inspect real `cedarpy` `ALLOW`/`DENY` traces, policy IDs, and `TransactWriteItems` outcomes in **AWS Inspector**.
