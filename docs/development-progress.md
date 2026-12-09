# KEIC development progress and handover
Living engineering record. Do not store chat secrets or actual source data here. Scope: PRD v1.1 and Feature Catalogue v1.1; basic education only, proposed eight-month pilot, 39 modules roadmap. Technologies: NestJS/TypeScript, React/TypeScript, hosted Prisma Postgres, Prisma ORM, pnpm, REST/OpenAPI; modular monolith. PostGIS, Redis/BullMQ and Python/FastAPI subject to validation. Application brand KEIC. Geographic heatmap, national/region/county/education subcounty/institution drilldown; separate freshness and intervention workspaces; distinct MoE/TSC authority. No official approval or live integrations implied.

## Completed source increments (not release acceptance)
- d292671: README and selected stack.
- 4164718: preliminary NestJS API, Prisma schema, OIDC and scoped indicator scaffolding; unverified.
- c399c10: architecture, logical ERD, algorithms, access model, API conventions, FR-001–039 traceability, tests and backlog.
- b7546b7: E02-A role assignments, geographic history, institution levels, academic reference, SQL constraints and read-only capability probe. Unverified.
- 8293e46: E02-B: source contracts, import and quarantine, corrections, versioned typed education facts, publication and analytical lineage. Fix missing Principal inverse role assignment relation from E02-A. Added SQL check proposals and static contract tests. No database migration applied in this increment.

- 0797fe4: E02-C: versioned rules/evaluations, deduplicated risk cases, intervention proposals/decisions/tasks/evidence, outcome verification, notifications/outbox and pure workflow transition policies; schema and SQL constraints authored, not executed.

- ca1dd29: E02-D disposable PostgreSQL CI, candidate migration generator, synthetic county/grade registry and workflow tests. Verified at 900debb in GitHub Actions run 48117530367: schema, build, tests, generated migration deployment, seed and artifact upload all passed on disposable PostgreSQL 16.
- f25a873: E03/E04 issuer-aware authentication, full assignment lookup, current scheme-based registry reads and legacy intelligence disabled. Delegation, historical policy, registry mutations and RLS pending.
- 900debb: E05/E06: academic and source catalogue reads, domain-specific source gating, bounded synthetic JSON ingestion, idempotency, typed validation and quarantine issues. No publication, CSV upload or live source integration yet.

## Next
Hardening increment adds synthetic school-specific identity/source fixtures, contract kind allowlist and disposable database integration tests. New tests awaiting CI. Remaining E03–E06 work: full source schemas/CSV, provisioning, historical scope, temporal constraints and database RLS; E07 correction/publication follows. No real records or legacy grants.

## Verification and blockers
A test connection was supplied in chat and has not been used; it is deliberately not stored here. Hosted DB capability remains unverified. Disposable CI verification recorded above; subsequent commits require new verification. Rotate shared credentials before non-test use. No production data until source agreements, approved thresholds, education jurisdiction register, OIDC/MFA, DPIA, disclosure controls and security acceptance.

## E06-R audit and remediation
8dcea47 CI run 48118049526 passed all configured checks, including PostgreSQL integration. First remediation increment adds candidate MFA, temporal integrity, agency FK, immutable logs/raw inputs, synthetic opt-in and negative tests. See security/pre-e07-remediation.md. E07 remains HOLD pending acceptance.

## Further E06-R increments
6a7fc22 CI 48119037773 passed. 3219429 bounded synthetic admin and denied-request auditing; 9c8bcd2 declarative source contracts; subsequent ingestion RLS policies and tests. Latest changes await CI. Permanent migration, comprehensive DB policy, real IdP/hosted verification, geographic data, full administrative and HTTP/concurrency acceptance remain open. No E07 implementation yet.

## E07 synthetic implementation
Baseline 0e7729a CI 48119872016 passed. 99c871d adds independent approval, correction requests, typed fact revisions, atomic publication manifests, audit and outbox. Follow-up adds immutability/history triggers and disposable integration coverage. E07 remains incomplete pending CI and production-grade scoped steward/runtime policy, migration approval, concurrency testing, and governance. See api/e07-publication.md.

## E08 A–F
E07 378fe51 CI 48121001295 passed. Added deterministic decimal analytical kernel, 15 draft metric strategies, scoped synthetic institutional evaluation endpoint and unit tests. See algorithms/e08-kernel.md. E08-G/H and production gates remain open; new CI not yet verified.

## E08-G
Baseline b1731ff CI 48121967980 passed. PostgreSQL leased outbox worker, deterministic dependency plans, purpose-separated draft analytical snapshots and lineage, retry/dead-letter and integration tests authored. See algorithms/e08-worker.md. New CI pending; owner-role disposable synthetic only.

## E08 completion increment
Worker d293536 CI 48122741065 passed. Cross-domain resource ratios, draft expected-cell completeness, temporal comparison/decomposition and source freshness implemented as synthetic institution-scoped endpoints. Exact publication on-demand evaluation is fallback for unchanged groups. See algorithms/e08-completion.md. Tests authored; production gates remain open.

## E09 A/B
E08 final 0c6133d CI 48123589947 passed. Scoped synthetic geographic aggregation, disjoint group partition, choropleth contract with missing/proxy geometry, accessible register and unit tests authored. See api/e09-geographic.md. Boundary ingestion/validation and dashboard composition pending.

## E09 completion candidate
54ba325 passed CI 48125792053. 7999a42 adds dashboard composition, peer distributions, trends and draft eligibility; initial CI 48126430503 failed on TS7034/TS7005 trend array typing. c302b21 adds reviewed boundary import and explicit crosswalk checks. Follow-up fixes trend type and adds dashboard/boundary database tests. Actual geoBoundaries bytes not retrieved; no verified 47 polygons or approved education subcounty mapping. Synthetic MVP source only; final CI and production acceptance outstanding. See api/e09-dashboard.md and api/e09-boundary-import.md.

## E10 initial core
E09 final 7891a50 passed CI 48127247157. Added synthetic deterministic threshold governance, quality-gated evaluation, immutable evidence, active case fingerprint and atomic audit/outbox. See api/e10-risk.md. CI pending; no production risk policies approved.

## E10-B/C
698f53d passed CI 48134764625. Added robust MAD, EWMA, fixed recent-segment shift screening and independently authorised cross-domain corroboration; exact latest publication, matched-term baseline, source support and freshness gates. Exploratory only; no automatic case creation. See algorithms/e10-anomaly.md. New CI pending.

## E10 completion candidate
Anomaly baseline b2c6dcd CI 48135635519 passed; case/rule lifecycle 52aa7ea CI 48136188037 passed. 8b47668 and aa02bb9 add worker and geographic queue, exact-manifest fallback, rule activation and quality queue. CI 48136471841 failed duplicate schema back-reference, corrected. Full lifecycle integration suite authored. No real-data operational acceptance, official rule thresholds or anomaly calibration. See api/e10-case-management.md, api/e10-worker-priority.md.

E10 full operations baseline a299142 CI 48136978921 passed. Independent evaluation feedback and scoped in-app inbox plus unchanged-group fallback integration test committed in final refinement. See api/e10-completion.md. Final CI pending; synthetic only.

## E11-A–F
E10 final 277f700 CI 48137531400 passed. Synthetic intervention recommendation, versioned proposal, review, technical/financial approval and authority/cost checks committed. See api/e11-interventions.md. Task execution/outcomes and integration verification pending.

E11 proposal integration 7191efb CI 48140015275 passed; execution b0e83ce CI 48140265547 passed. f506d1b adds independent outcome verification/rework. Follow-up adds post-completion published evidence fixture and institutional dashboard. Final CI pending. Actual evidence bytes, geographic workflow permissions and production gates remain open.

E11 outcome code/regression f506d1b CI 48140633668 passed. E11 post-completion test and scoped geographic summary committed; final CI pending. See api/e11-completion.md for acceptance and gates.

## E12 frontend foundation
E11 2252805 CI 48141033473 passed. Assignment-bound workspace ab1445a CI 48238628028 passed. React/MapLibre/OIDC frontend 75af8e8 backend+frontend CI passed (48239138876/48239138947). Added scoped read-only early warnings/intervention/freshness views (1048308), browser tests and synthetic TSC workforce gate (2174d44). Sections backend TS2339 corrected; final CI pending. Actual IdP configuration, reviewed geographic datasets, remaining write forms and production multi-tenant isolation still open. See api/e12-workspace.md and api/e12-frontend.md.

E12 risk UI: baseline 34a49a3 backend+frontend CI 48241929931/48241929875 passed. a563d30 modular queue, case detail/evidence/history, versioned decision form and typed risk repository. Follow-up extracts intervention and freshness views, shares scoped request hook and adds browser fixtures for geographic read-only, direct institution decision, conflict, and filter change. Final CI pending; no actual IdP or production database.

E12 intervention proposals: b22a642 assignment-bound read and write API; backend/frontend CI 48245745732/48245745713 passed (also fixed risk action label). 8c3c77c modular register, advisory recommendations, draft/revision, staged decisions. Added PostgreSQL integration checks for explicit selected assignment approval authority, geographic read-only and draft/decision operations, plus browser fixtures in lib/synthetic. Execution/evidence/outcome UI still pending. Final CI pending.

## E12 frontend completion candidate
Outcome verification/rework, data-governance workflow, risk rule lifecycle/inbox, bounded administration and personal audit activity, low-bandwidth geographic register, period comparison and permission/quality-gated CSV export implemented. All functional implementation commits through c0755642 passed both CI pipelines; outcome/geometry regression c26ae8c also passed. Expanded acceptance tests and filter refactoring committed separately. See [E12 acceptance](api/e12-acceptance.md) for exact checkpoints, limits and remaining security/performance/UAT sign-off. No production certification or official data approval is implied.

## E13-A quality assurance
E12 final browser regression repaired at a35c4fe (both CI passed). Added synthetic QA visit/findings/CAP lifecycle and immutable evidence/history, assignment-bound API and React workspace, independent issuance and verification, corrective rework. First backend build failed TS2352 in JSON redaction, subsequently corrected; final CI pending. See api/e13-quality-assurance.md. P0 formal sign-off and other E13 modules remain open.

## E13-B versioned reporting
Implemented report register, frozen aggregate and source lineage digest, independent approval/publication, successor versions, controlled PDF/XLSX/CSV renderers, typed React reporting workspace and verified downloads. Tests cover denied stale data, independent approval, immutable content and file structure; latest CI pending. See api/e13-reporting.md. QA migration delimiter regression addressed. Production acceptance remains open.

## E13-C forecasting
E13-B both CI passed at 991395a. Implemented assignment-scoped matched-term enrolment, reported staffing requirement and facility occupancy forecasting with chronological selection/holdout, baseline gate, exploratory error range, lineage digest and React forecast workspace. No operational action or calibrated interval claim. See api/e13-forecasting.md. Expanded tests committed; check latest CI. Point-in-time validation and independent model governance remain open.

## E13-D scenario comparisons
Added common latest-publication baseline, alternative constraints and deterministic adverse stress, whole-headcount conservation and donor protection, independent advisory review, immutable audit/history and Tailwind planning workspace. E13-C both CI passed at eba6e85; E13-D initial API both CI passed at 9e0c4b8. Expanded tests and requirements documentation committed; final CI must be checked. No official resource decisions or production release authorisation. See api/e13-scenarios.md.

## E13-E–H
E13-D verified both pipelines at 4cab420; E13-E uniform-cost robust allocation and governed proposal save verified both pipelines f22b6ea. E13-F evaluation evidence review/suspension and E13-G scoped comparison visualisations committed. E13-H acceptance candidate adds cross-feature browser regressions and acceptance matrix. Initial model API had TS1005 audit syntax error corrected; check latest CI. See api/e13-acceptance.md. P0/P1 formal sign-off, calibrated forecasts, continuous model monitoring/runtime rollback and E14 production pilot remain open.

E13-H automated verification: commit 53b0372 passed backend run 48261425717 (job 148156011163) and frontend run 48261425919 (job 148156012098). E13 functional increments are implemented to the documented synthetic scope; FR-023/032/035 retain validation and operational governance gaps. P1 formal acceptance and E14 are not signed off. Documentation-only checkpoint.

## E14 initial government integration and deployment
E13 final 143ff1f passed backend/frontend CI (48263004102/48263003942). E14 classification 001afa7 passed both, Python parser d2ff358 and API integration b99b0ed passed all three CI. Stakeholder catalogue, Excel/CSV upload UI, ECharts, cross-service SNE publication/profile report and disposable Compose stack added. Verify current head before stating final combined CI acceptance. No live government connections, approved master-school mapping, production deployment or formal sign-off. See architecture/e14-pilot.md, api/e14-intake.md, api/e14-enrolment-report.md and design/visualisation-standard.md.


## E24 — consolidated synthetic release candidate
Main a62d108 is a descendant of E23 9b2c635 with identical source-tree contents. E23 passed all four CI workflows. E24 adds explicit synthetic runtime startup boundaries, database identity checks, worker heartbeat, bounded local smoke, read-only diagnostics, offline Ed25519 gate evidence checks and source manifest. See architecture/e24-national-operationalization.md and operations/e24-runbook.md. Earlier phase notes are historical, not current acceptance. Formal production acceptance remains blocked by the external gate evidence identified in the E24 matrix. E24 exact commit CI must be independently checked.
