# E15-A — FR-001–039 implementation audit
Assessment based on repository traceability and implemented synthetic services, not production acceptance. “Existing” means implemented to documented synthetic scope; “gap” means still limited or deferred. E15 consolidates the operational surface, not a replacement for E14 release gates.

| FR | Existing implementation / gap |
|---|---|
| 001 | OIDC/MFA verification; actual government IdP and lifecycle pending |
| 002 | Assignment-scoped entitlement and tested denies; comprehensive production DB isolation pending |
| 003 | Audit events and assignment activity; independent completeness review pending |
| 004 | Direct grants/revocation; full delegation/review lifecycle limited |
| 005 | KEMIS master preview and source contracts; live approved connector pending |
| 006 | Stakeholder catalogue and feed foundation; live adapters pending |
| 007 | Bounded spreadsheet intake, quarantine and optional synthetic evidence; large-file worker pending |
| 008 | Canonical registry/crosswalk; E15 scoped identity; governed master publication pending |
| 009 | Source metadata/contracts/freshness; E15 intake and configuration summaries |
| 010 | Correction, versioned facts and history; acceptance tests exist |
| 011 | Quality-gated exports and publication; AI-specific gate deferred |
| 012 | Scoped dashboard; E15 tier-aware operations centre |
| 013 | Canonical PP1/PP2, G1–12 and four SNE stages; scope filters |
| 014 | Five-domain indicator kernel and dashboard |
| 015 | Reporting coverage and suppression; thresholds require approval |
| 016 | Choropleth, drill-down and low-bandwidth register; official geographic data pending |
| 017 | Saved reports/exports/approval; E15 lifecycle summary |
| 018 | Governed configurable rules; approved thresholds pending |
| 019 | Case/evidence/version metadata; calibration pending |
| 020 | Case lifecycle and dedup; E15 active/overdue summaries |
| 021 | Human-reviewed recommendations; no automatic consequential action |
| 022 | Review feedback foundation; representative precision/recall validation pending |
| 023 | Matched-term forecasting and holdout; calibrated intervals pending |
| 024 | Alternative scenario comparisons |
| 025 | Scenario constraints and stress checks |
| 026 | Independent intervention approval |
| 027 | Intervention evidence/ownership/deadlines |
| 028 | Milestones, outcomes, verification and reopening |
| 029 | QA visit/finding/corrective action workflow |
| 030 | Independent QA verification |
| 031 | Deferred P2 research assistant |
| 032 | Analytical/report/model lineage; broader claim provenance pending |
| 033 | Deferred P2 SchoolGenome |
| 034 | Deferred P2 Knowledge Seismograph |
| 035 | Model review/monitoring checks; production fairness, drift and rollback pending |
| 036 | Governed PDF/XLSX/CSV rendering and approval |
| 037 | Low-bandwidth register and UI states; E15 responsive directory; independent performance testing pending |
| 038 | English UI; full locale-key extraction and translated catalogues pending |
| 039 | Governed import/validation/approval/publication transitions |

Release dependencies: E14 approved integrations, persistent ingestion workers, production vault and isolation, failover and monitoring, IdP and data-sharing approval, security/load/accessibility/UAT. Do not infer acceptance from green synthetic CI.
