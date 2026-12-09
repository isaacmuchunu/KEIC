# E18 — Inclusive Education and Special Needs Education Intelligence

Baseline E17 af376c5: all four configured CI workflows passed. E18 introduces four independently authorised, typed aggregate fact families and a dedicated enterprise workspace. No live data, diagnoses, disability names, learner identifiers or medical records are collected.

| Increment | Implementation |
|---|---|
| A | Canonical SNE stage and inclusive mainstream cohort semantics; four additive typed models |
| B | Closed source contracts, Excel/CSV templates, existing validation, independent approval and immutable publication |
| C | Learner support requirement, plans and receipt, explicit missing returns and whole-family small-cell withholding |
| D | Accessibility inventory and assessment readiness by exact internal category |
| E | Assistive device requirement, inventory and functionality by category |
| F | Specialist teaching/support allocation slots by category, local unmet need |
| G | Advisory integer-unit resource scenarios, deterministic proportional allocation, quality gating, resource-only institution register and lineage |
| H | Scoped enterprise workspace, ECharts, accessible tables, backend/Python/browser regression coverage |

The canonical education levels and stages are unchanged. Mainstream cohort counts are not added to stage-based SNE or general enrolment facts; source stewards must deduplicate the reported cohort. An identified support requirement is a planning count, not a clinical diagnosis or prevalence estimate. Plans and receipt may overlap; each is bounded by identified need. Counts use complete exact cohorts, never sum across categories. Resource counts are reported allocation slots or units, not verified staffing norms, unique teacher headcount, accessibility certification or procurement prices.

API: GET /api/v1/workspace/:assignmentId/inclusion with rootId, periodId, publicationVersion, domain, purpose, kind, dimensions JSON, optional page and budgetUnits. Kind must match the selected domain: INCLUSION/LEARNERS; INCLUSION_ACCESS/INFRASTRUCTURE; INCLUSION_DEVICE/ICT; INCLUSION_STAFF/WORKFORCE. Learning outcomes continue to use existing E16 competency and assessment cohort profiles; no disability-based learner assessment records are introduced. Exact assignment entitlements, stable geography and offered level, immutable publication and source-purpose checks apply. Learner results never include per-school rows. Entire learner measure family withheld for incomplete institution coverage or a positive count/complement below ten. This heuristic does NOT guarantee complementary disclosure or anti-differencing privacy; production disclosure policy and assessment remain mandatory. Resource registers require direct school authority or scenario:institution:read; scenarios additionally require scenario:optimise. Allocation is a non-binding proportional largest-remainder example, using local deficits only, complete reporting, integer units and bounded requests; not a determination of equitable policy or approval of expenditure. Surpluses never cancel local gaps.

New migration 20261209010000_inclusion extends frozen E17 schema without editing prior migration SQL. Each subtype has FK, count/category checks and immutable trigger. Synthetic contracts are separated in lib/synthetic. E14 production restrictions, official standards and approved source agreements remain release dependencies. Tests run against disposable PostgreSQL and private Python parser. The current analytical scope is bounded to 5,000 institutions and 10,000 facts per query, not a national performance guarantee.
