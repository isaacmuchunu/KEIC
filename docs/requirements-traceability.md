# Requirements traceability

Source: PRD v1.1 retained baseline pp. 7–9 (PDF page numbering), amendment pp. 1–3. Priorities preserved; v1.1 choropleth foundation is mandatory design scope. All statuses planned/unverified, not claims of implementation.

| Requirement | Priority | Owner | Deliverable | Acceptance test |
|---|---|---|---|---|
| FR-001 | P0 | Identity | OIDC/MFA | invalid token, privileged MFA |
| FR-002 | P0 | Access | scoped entitlement | cross-agency/geographic deny |
| FR-003 | P0 | Audit | access/export/change/approval events | audit completeness |
| FR-004 | P1 | Access | delegation and reviews | expiry/revoke |
| FR-005 | P0 | Integration | KEMIS approved aggregates | lineage/reconciliation |
| FR-006 | P0 | Integration | TSC/KNEC/KICD approved data | adapter contract |
| FR-007 | P0 | Ingestion | secure batch/quarantine | invalid file and duplicate |
| FR-008 | P0 | Registry | canonical institution/crosswalk | identifier uniqueness |
| FR-009 | P0 | Source catalogue | freshness/licence/classification | metadata validation |
| FR-010 | P0 | Quality | correction and revision | as-of reconstruction |
| FR-011 | P0 | Access | export/AI quality gate | denied invalid dataset |
| FR-012 | P0 | Dashboard | consistent scoped views | same definition across tiers |
| FR-013 | P0 | Academic/Indicators | dimension filters | grade/pathway compatibility |
| FR-014 | P0 | Indicators | five domains | expected fixture values |
| FR-015 | P0 | Indicators | coverage/freshness/suppression | missing and small cohort |
| FR-016 | P1 | Geography | institution and deficit maps; v1.1 core choropleth foundation | 47 counties and drilldown |
| FR-017 | P1 | Reporting | saved views/export/publication | approval gate |
| FR-018 | P0 | Rules | configurable thresholds | quality-gated breach |
| FR-019 | P0 | Alerts | evidence/version/confidence/owner | metadata completeness |
| FR-020 | P0 | Alerts | ack/escalate/dedup/verify/close | state and race tests |
| FR-021 | P0 | Interventions | no score-only action | reject autonomous approval |
| FR-022 | P1 | Rules | precision/recall | review-labelled sample |
| FR-023 | P1 | Forecast | intervals and metadata | temporal holdout |
| FR-024 | P1 | Scenarios | compare 2+ alternatives | same baseline |
| FR-025 | P1 | Scenarios | assumptions/constraints/sensitivity | constraint tests |
| FR-026 | P0 | Interventions | explicit approval | unauthorised approval deny |
| FR-027 | P0 | Interventions | case/evidence/owner/deadline/approver | required linkage |
| FR-028 | P0 | Interventions | milestones/reopen/outcomes | transition and evidence |
| FR-029 | P1 | QA | visits/findings/CAP | restricted evidence |
| FR-030 | P1 | QA | independent verification | separation of duties |
| FR-031 | P2 | AI | grounded research assistant | entitlement and citation |
| FR-032 | P1 | Model governance | claim lineage | source/version trace |
| FR-033 | P2 | SchoolGenome | digital twin | maturity gates |
| FR-034 | P2 | Knowledge Seismograph | misconception detection | cohort comparability |
| FR-035 | P1 | Model governance | model version/drift/override | rollback and fairness |
| FR-036 | P1 | Reporting | PDF/CSV/XLSX version/approval | export policy |
| FR-037 | P0 | API/frontend | low-bandwidth and UI states | payload and UX tests |
| FR-038 | P1 | Frontend | localisation-ready English | locale keys |
| FR-039 | P0 | Publication | draft/validated/approved/published | legal state transitions |
