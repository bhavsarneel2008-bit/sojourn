# Changelog

## 0.1.0 — 2026-12-17
- Initialized **Sojourn** repository (renamed from former working name RaatSetu).
- Created AWS SAM `template.yaml`, `docker-compose.yml`, and `cedar/schema.cedarschema` + `cedar/policies.cedar`.
- Curated 11 sourced AIIMS New Delhi & DUSIB facility records in `data/facilities.seed.json`.
- Implemented Python 3.12 modular backend (`domain`, `cedar_engine`, `matcher`, `repository`, `service`, `handlers/api`, `local_server`).
- Implemented React + TypeScript + Vite + Tailwind frontend (`TriageView`, `OperatorConsole`, `OpsDashboard`, `AwsInspector`).
- Verified backend (22 pytest tests) and frontend (Vitest + Vite production build).
