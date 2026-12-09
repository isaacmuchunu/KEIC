# E19 — SchoolGenome institutional digital twins

E18 baseline 51c9c0c passed all four CI workflows. SchoolGenome is a read-only longitudinal digital representation derived on demand from existing governed, immutable publications; no new operational tables or duplicated source records are required.

| Increment | Implementation |
|---|---|
| A | Scoped, searchable, paginated institution directory and current institutional identity |
| B | Academic-period timeline with effective-dated offered education levels and curriculum continuity |
| C | Exact cohort enrollment, attendance, transition, workforce, learning, facility and ICT series using E16 definitions |
| D | E17 combination-specific provision, demand and separately entitled resource gaps |
| E | E18 accessibility, assistive technology and specialist staffing profiles; learner-support counts excluded from school twins |
| F | Current risk and intervention registers and latest recorded independent verification, separately permission-gated |
| G | Deterministic evidence digests, quality/observation coverage, matched-term change and explicit unavailable values |
| H | Dedicated enterprise workspace, charts, accessible numeric tables and automated regression tests |

GET /api/v1/workspace/:assignmentId/genome uses rootId, periodId, publicationVersion, selected domain and purpose. Optional schoolId selects a single twin; without it search/page select the institution directory (100/page). Optional history selects 1–6 academic periods ending with the selected period under the same curriculum. Each period rechecks the existing sectionScope's current and historical geography; changing or ambiguous scope fails closed. Only domains with indicator entitlement in the *same* assignment and purpose are used; no union across other assignments. TSC remains workforce-only. Pathway resource measures additionally require their domain entitlement. Existing risk and intervention scope guards and permissions are reused; workflow rows are bounded at 100/domain/register. Current status is not reconstructed as of the publication, is labelled separately and excluded from the publication digest. Outcome verification is observational, not causal.

Per period up to 1,000 eligible published facts; total up to 2,000 exact metric series. Current source authorisation is reapplied to historical publication queries. All grade-specific metrics respect stable registered offered levels. Missing cells remain unavailable; enrolment requires complete same-source, same-observation sex cells. No pooling across grades, assessment instruments, pathway combinations or resource categories. Change is only computed when both selected and nearest earlier same-term observations are available, with exact dimensions, definition and curriculum. No interpolated history or composite school ranking. School names are current registry values, not historical name reconstruction. E18 learner-support counts and their fact IDs are excluded even for direct school assignments; dedicated E18 privacy rules remain authoritative. Synthetic only; no new personal data. Scope, series and fact-derived digests are evidence references, not signed proof or persistent snapshot attestation.

Production activation, authoritative geography and historical source data, official privacy policy, load tests, real integrations and release approvals remain E14 dependencies. SchoolGenome is a descriptive digital twin, not a causal or predictive simulator; E22 remains separate.
