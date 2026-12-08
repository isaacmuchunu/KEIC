# MVP backlog — dependency ordered
Status: architecture draft; no official release approval. All stories open until tests pass. Existing code is preliminary.

| Epic | Deliverable | Depends | Acceptance |
|---|---|---|---|
| E01 | ADRs, contracts, traceability, threat model | none | reviewed baseline and open decisions recorded |
| E02 | DB/provider capability spike and migrations | E01 | disposable DB migration replay, extension/pooling/RLS assessment |
| E03 | Identity, agency and grant policies | E02 | scoped denial tests including same-county HOI isolation |
| E04 | Geography, crosswalk and institution registry | E03 | historical membership, 47 counties, education subcounty validation and missing geography |
| E05 | Academic references and source catalogue | E04 | level/grade/period validation and approved precedence |
| E06 | Batch ingestion and quarantine | E05 | idempotent import, invalid rows isolated, traceability |
| E07 | Correction and publication | E06 | immutable revision, atomic publish, audit/outbox |
| E08 | Five domain fact models/calculators | E07 | fixture expected values and compatible grains |
| E09 | Indicator and choropleth APIs | E08 | weighted metrics, scope isolation, null/suppression, drilldown |
| E10 | Rules and alert cases | E09 | approved rules, quality gates, deduplication, evidence |
| E11 | Intervention workflow | E10 | versioned approval, authority, independent verification, outcome |
| E12 | Frontend integration and P0 acceptance | E09–E11 | low-bandwidth states, dashboards, security/performance and UAT |
| E13 | P1 QA, reports, forecasting/scenarios | core gates | separate validation and capacity approval |
| E14 | Pilot readiness | all P0 | DPIA, data agreements, security, operations and go/no-go |

Suggested eight-month sequence per PRD: M1 discovery/design; M2–3 foundation; M3–5 core intelligence; M5–6 decision support; M6–7 validation; M8 controlled pilot. Testing/security throughout. P2 research deferred. No assumption all 39 modules delivered in eight months.
