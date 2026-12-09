# E13-H — P1 integration and acceptance
Status: implementation and automated acceptance candidate, not formal government acceptance. E13-D repaired integration both CI passed 4cab420; E13-E expanded integration both CI passed f22b6ea. E13-F/G and H final combined automated regression passed at 53b0372 (backend 48261425717, frontend 48261425919). 
| Increment | Implementation evidence | Remaining approval |
|---|---|---|
| A QA | scoped visit/CAP/verification, immutable history | official rubric, byte-verified artifact storage, additional revision workflows |
| B reports | versioned templates, PDF/XLSX/CSV, independent approval | approved templates, Unicode/layout interoperability, external release |
| C forecasting | matched term, temporal holdout, baseline gate | point-in-time vintages, calibrated intervals, representative performance |
| D scenarios | common baseline, constraint/stress arithmetic, independent review | approved assumptions and cost rules |
| E allocation | bounded integer uniform-cost solution, donor protection, water filling, generated comparison | heterogeneous costs, legal staffing rules, approved equity criteria |
| F model governance | immutable evaluation, evidence revalidation, independent review and suspension | continuous drift, fairness, approved model deployment and runtime rollback |
| G visuals | scoped dot plot, coverage, scenario trade-off, forecast/holdout chart | independent usability/accessibility audit |
| H integration | synthetic unit, PostgreSQL, browser regression suite and documented UAT gate | actual approved stakeholder/security/capacity acceptance |
 
## P1 acceptance execution
1. Provision approved test identity and grants; ensure same-assignment and cross-agency/county/institution negative tests, revoke and expired-token tests. Never use real learner data in the disposable environment.
2. Exercise a complete P1 workflow: synthetic QA visit to closure; current report approval/export; forecast on held-out matched terms; model review, stale withholding and suspension; scenario and generated allocation independent review; chart/table on desktop/mobile and register-only mode. Record actors, dates, screenshots and defects; verify audit records.
3. Approve official criteria, measure definitions, cost/rule authority, historical vintage and calibration protocol, equity/fairness methodology, explicit override and rollback policy before operational decisions.
4. Agree numerical SLOs, run representative concurrent workload, restricted-bandwidth tests, backup/restore and independent security/accessibility reviews. Current automated smoke tests are not these measurements.
5. Resolve E12 formal P0 sign-off and E14 privacy, source agreements, least-privilege DB runtime, migration, production RLS, incident response and pilot go/no-go. Do not enable live data or grant operational authority by accepting this document.
 
No claim of actual stakeholder approval, production readiness, WCAG conformance or independent design-skill audit. P2 deferred. All new synthetic fixtures remain under lib/synthetic. Automated verification recorded for 53b0372: backend job 148156011163 and frontend job 148156012098 both completed successfully. Earlier model audit-call compiler error TS1005 was corrected before this successful run. This records synthetic development evidence, not P1 formal acceptance.

## Post-acceptance hardening
Added solver provenance revalidation and an immutable scoped model-monitoring ledger with portfolio selection and explicit checks. Expanded tests include generated scenario approval, idempotency provenance collision, monitoring denial, stale source, immutable check history and browser confirmation. These are new candidate changes; verify current head CI before recording final combined acceptance. Formal P0/P1 sign-off remains open.

### Reproducible browser evidence
Frontend CI now publishes a synthetic-only `keic-browser-acceptance-evidence` artifact: Playwright HTML report, JUnit results, desktop allocation/model monitoring captures, mobile area comparison capture, and failure screenshots/traces. Retention 14 days. These browser tests use intercepted HTTP with synthetic data, not an approved external IdP or live API. Inspect the artifact and record actual accessibility/security/UAT outcomes separately. No official stakeholder signatures or measured production SLOs are asserted.
