# E17 — Competency-Based Education pathway intelligence
E16 baseline dc5a550 passed all four CI workflows. This increment uses the three broad senior-school pathways identified by the Ministry's Grade 10 Selection & Placement System: https://selection-placement.kemis.go.ke/about (consulted 2026-12-09). KEIC does not replace or connect to the selection portal.

| Increment | Implementation |
|---|---|
| A | Versioned curriculum subject-combination registry and additive typed pathway facts |
| B | Approved source contract, bounded CSV/XLSX intake, conditional nulls and exact grade/combination validation |
| C | Grade 9 first-choice demand, confirmed and unresolved placement counts |
| D | Grade 10–12 combination-specific capacity, enrolment, utilisation, local vacancies/over-capacity |
| E | Dedicated teacher allocation slots and room readiness, with additional scope permissions |
| F | Grade 9 Term 3 to next-year Grade 10 Term 1 gross demand/capacity comparison; complete exact-combination coverage required |
| G | Scoped school register, lineage digest, publication history and immutable typed records |
| H | Enterprise module and regression coverage across Python, NestJS, PostgreSQL and browser |

Reference data: three illustrative combinations in lib/synthetic, not official codes. The registry supports exact codes, track, three distinct subjects linked by curriculum and source reference. The actual approved combination register, change control and government integration remain external dependencies; no live catalogue is represented.

PATHWAY is a governed aggregate fact under LEARNERS. DEMAND records originate from junior institutions and describe a single first-choice combination; OFFER records belong to senior institutions and a selected G10/G11/G12 grade. The approved contract requires explicit nulls for inapplicable cells and explicit zero for known zero. Raw rows, approval, correction, immutable publication and original-file provenance use E06–E14 mechanisms. Independent reviewers must approve; source and reference checks repeat at publication. Demand confirmed does not imply local placement or actual admission, and unresolved is not dropout. The source must deduplicate first preferences; no learner identities or allocation logic. Teacher and room fields are optional paired counts of combination-specific allocation slots, not unique staff or whole-school inventory; never sum across combinations. Resource figures are suppressed unless the same assignment/purpose grants both WORKFORCE and INFRASTRUCTURE indicator access.

API GET /api/v1/workspace/:assignmentId/pathways requires rootId, periodId, publicationVersion, domain=LEARNERS, purpose, gradeCode. Optional combinationCode selects exact analysis, optional demandPeriodId enables aligned comparison, optional page (0–49) selects 100 institution rows. Catalogue-only mode returns no measurement. Each period independently authorises scope using sectionScope. Stable offered levels determine eligible schools. Missing records remain unknown. Gross demand minus capacity is a planning comparison only, not a projected placement shortage: cross-boundary flows, actual learner choices, admission rules, and overlapping combinations are not modelled. No aggregation across combinations. Read-only, no automatic decisions.

Database: append 20261209000000_pathways to the exact frozen initial migration; verify the live Prisma schema equals the reviewed initial schema plus the explicit extension. Initial migration digest remains enforced. New typed fact and combination immutability triggers and check constraints protect records; production runtime database isolation and official reference stewardship remain prerequisites. All development remains disposable synthetic only.

Acceptance: run exact-commit Backend, Frontend, Python analytics and Synthetic stack CI. Tests cover all three pathways in reference, conditional-null intake, scoped publication and independent approval, exact cohort and grade, completeness gates, local deficits and resource permission denial. Production privacy/disclosure policy, national-scale tests and official approvals are not established by synthetic CI.
