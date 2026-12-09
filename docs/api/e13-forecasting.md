# E13-C — Matched-term forecasting and temporal evaluation

Synthetic advisory module. Requires KEIC_DISPOSABLE_DB=YES, KEIC_SYNTHETIC_IMPORTS=true, KEIC_SYNTHETIC_PUBLICATION=true, KEIC_SYNTHETIC_FORECAST=true and non-production. Does not create risk cases, assign teachers, change school resources or authorise spending.

## Endpoint
GET /api/v1/workspace/:assignmentId/forecast with rootId, periodId, domain, purpose, publicationVersion, metric, optional dimensions JSON, measure, historyYears (12–16). Requires forecast:read plus same-assignment institutional or geographic indicator read; TSC remains workforce-only. Reuse scoped membership checks for every historical period. No inherited permission from another assignment, raw facts or other institutions' values in response.

Supported targets:
- ENROLMENT / reported_enrolment: sum of observed enrolment cells, not certified census.
- STAFF_REQUIREMENT / teacher_coverage: sum of reported required headcount or FTE; not ratio, actual deployment or normative optimal staffing.
- FACILITY_OCCUPANCY / capacity_utilisation: sum of reported occupancy for selected facility category; not ratio, construction need or official capacity standard.

Latest synthetic publication and most recent completed same-curriculum, same-term year required. Exact consecutive 12–16 same-duration years, one year ahead only. Stable membership across entire history/current day, stable eligible levels where selected, 100% institutional reporting, zero missing measure rows, identical school/dimension/source/contract support. Observation dates within term and no later than publication. Bounds: 500 institutions, 10,000 facts; no imputation, no calendar extrapolation if next matched term already ended. Completed historical observations intentionally need not meet live refresh cadence.

## Statistical policy
Fixed model candidates: last-value naive and drift (last value plus average historical annual change), lower bounded at zero. Initial training 5–9 years; next 3 rolling one-step selection years by MAE; final 4 rolling one-step holdout years excluded from selection. Tie selects naive. Final holdout reports MAE, RMSE, signed bias and naive comparator. Withhold projection if selected model underperforms naive on holdout; never reselect using holdout. Fit chosen rule on all observed years only after evaluation. Error range = point estimate ± maximum absolute selected-model holdout error (lower truncated at zero). This is not a calibrated prediction interval; no nominal probability or guaranteed coverage. The range uses holdout errors and has no independent interval evaluation. Zero error range in synthetic linear series does not imply certainty.

Evaluation is RETROSPECTIVE_LATEST_PUBLICATION_NOT_POINT_IN_TIME: chronological splitting excludes future observation years but does not establish the data vintage known at historical origins, and later revisions may leak information. History length selection is user-controlled and repeated evaluations are not independent evidence. No claims of real-world generalisation, calibrated uncertainty, statistically significant skill or causal demand prediction. Historical publication vintage evaluation, model registry, independent approval, monitoring and operational calibration are E13-F/E14 gates.

Results include aggregate history, observed holdout outcomes, model policy/version, SHA-256 lineage and measurement-support digests, explicit limitations and operationalAction=false. Audit event identifies assignment, scope, publication and status. Frontend is on-demand, clears old data on filter changes, has accessible table alongside chart and no synthetic fallback.

Unit tests verify chronological split, deterministic trend, baseline failure, numeric/gap rejection. Integration tests publish synthetic histories for all three targets and check scope, latest publication, insufficient history and no operational action. Browser fixtures in lib/synthetic; regression checks withholding and stale display. Latest CI status must be checked.
