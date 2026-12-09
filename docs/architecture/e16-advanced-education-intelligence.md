# E16 — Advanced education intelligence
Baseline: E15 507a936; all four E15 CI workflows passed. E16 adds a read-only, governed profile engine and an integrated frontend. No additional synthetic records are imported into application code. No new official indicators, thresholds or release authority are claimed.

| Increment | Scope |
|---|---|
| A | Exact profile catalogue, dimension validation and bounded publication query |
| B | Learner participation: grade/stage sex composition, explicit zero cells, attendance and transition |
| C | Workforce: weighted establishment coverage, non-netted local deficits and surpluses, whole-category vs subject separation |
| D | Learning: comparable assessment/instrument/grade/learning area/competency cohorts |
| E | Infrastructure: facility usability, capacity utilisation and local capacity deficits |
| F | ICT: operational/faulty device rates and known connectivity/observed availability |
| G | Institutional distributions, matched earlier-term/curriculum comparisons, quality and lineage digest |
| H | Permission-filtered enterprise workspace, ECharts boxplot, accessible numeric tables and cross-domain regression coverage |

## API
GET /api/v1/workspace/:assignmentId/advanced requires exact rootId, periodId, publicationVersion, domain, purpose, profile and dimensions JSON; previousPeriodId optional. Existing OIDC, selected-assignment indicator permission, synthetic guards, period-aware sectionScope, TSC restrictions and source eligibility apply. A previous period must have the same academic term and curriculum, earlier year and non-overlapping dates. Both scopes are independently authorised. No changes to fact publication, intervention or registry records. Audit events record the scoped calculation and digest.

## Calculation contract
ENROLMENT_EQUITY selects exactly one canonical grade/stage, requiring explicit M/F/UNKNOWN cells from the same source and observation time for each institution. Incomplete or conflicting returns are excluded from composition and counted separately. Female share is among known sex, not a population participation rate; unresolved transitions are not confirmed dropout. Other profiles require exact comparable dimensions; optional workforce learning area omitted means whole-category only. Eligibility uses stable offered level where a grade is selected. Aggregate calculations reuse the existing decimal indicator kernel; institutional quartiles use linear interpolation on available per-school values only, minimum 3 observations. Weighted scope ratios are not averages of school percentages. Matched comparisons recompute each measure using the intersection of available institutions, not a before/after difference of changing populations. Differences are descriptive and may reflect changes in reporting or composition. Zero denominators, missing facts and invalid dimensions fail closed or are withheld. No composite score or autonomous allocation.

Bounds: 5,000 scoped institutions, 10,000 published facts per period; no national-scale production claim. The profile reads immutable publication entries subject to current source enablement and approved purpose; the digest includes scope, period, publication, canonical filters, selected fact identifiers, eligible cohort and baseline. It is an evidence reference, not a signed certification.

## Remaining release dependencies
Existing E14 governance gates remain. E16 does not add live APIs, approved official disclosure/metric policy, calibrated causal inference, statistical uncertainty estimates, production scaling, population denominator data, individual learner tracking or E17–E24 features. The prototype uses synthetic data only. Tests cover all eight profiles, scope denial, dimension integrity and browser navigation. Verify exact commit CI before release.
