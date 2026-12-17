# Sojourn Design System & Information Architecture

## 1. Screen & Component Inventory (Before Redesign)
- `App.tsx`: Single dark-slate shell with 4 tabs (`Attendant Triage`, `Operator Console`, `Operations`, `Local Stack Viewer`).
- `TriageView.tsx`: 3-step dark card form + basic attempt list + QR code. Lacked editorial context, facility provenance/freshness explanation in the timeline, and existing-referral lookup.
- `OperatorConsole.tsx`: Basic dark cards; lacked capacity provenance breakdown (Published vs. Verified) and confirmation guardrails on consequential actions.
- `OpsDashboard.tsx`: Metric grid + facility table + audit log.
- `AwsInspector.tsx`: Cedar & DynamoDB trace viewer.

## 2. Design Tokens (Unified Dual-Context System)
- **Attendant & Public Context (Warm Ivory):**
  - `--bg-canvas: #FAF8F4` (Warm Ivory)
  - `--bg-surface: #FFFFFF` (Crisp Paper)
  - `--bg-subtle: #F3EFE6` (Muted Stone)
  - `--border-subtle: #E6E1D6`
  - `--text-primary: #161B22` (Deep Charcoal Ink)
  - `--text-secondary: #4A525E`
- **Operator & Trace Context (Deep Ink):**
  - `--op-canvas: #0D1117`
  - `--op-surface: #161B22`
  - `--op-border: #2A313C`
  - `--op-text: #F4F1EA`
- **Semantic Accents (Shared):**
  - Wayfinding Amber: `#B45309` (light) / `#F59E0B` (dark)
  - Confirmed Teal: `#0F766E` (light) / `#14B8A6` (dark)
  - Critical Crimson: `#B91C1C` (light) / `#F87171` (dark)
- **Typography:** `Inter`, `Noto Sans Devanagari`, system-ui. Body `16–18px`, metadata `>= 14px`, `tabular-nums` for countdowns & capacities.
- **Accessibility:** WCAG 2.2 AA contrast, `>= 48px` touch targets, `prefers-reduced-motion` support, `aria-live` status announcements, never colour-only status.
