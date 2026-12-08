# Core intelligence algorithms (proposed definitions)

Metric definitions require owner approval, version, unit, grain, source precedence, effective period, coverage and suppression policy.

- Enrolment: sum mutually exclusive validated grade/sex cells; do not add totals to components. Growth = 100*(current-prior)/prior for compatible periods and nonzero prior.
- Attendance: 100*sum(attended learner-days)/sum(expected learner-days); denominator zero => unavailable. Attendance gaps are not confirmed dropout.
- Transition: confirmed matched eligible cohort / eligible cohort; distinguish unmatched, transferred and incomplete reporting. No learner identities in dashboards.
- Workforce: shortage per comparable staffing category = max(required-deployed,0); surplus likewise. Sum local shortages, not merely net national shortfall. Coverage = 100*sum(deployed)/sum(required); can exceed 100. Distinguish headcount/FTE and learning area coverage.
- Learning: competency attainment = valid assessed meeting approved competency / valid assessed; compare only compatible instrument and curriculum versions.
- Infrastructure: usable capacity vs approved required capacity; utilisation may exceed 100; condition and availability separate.
- ICT: operational assets/total assets, learners/operational learner devices, connected institutions/expected institutions; missing distinct from disconnected. No arbitrary composite score.

Computation: authorise -> select compatible definition -> resolve period and historical membership -> pick approved current revisions at publication version -> validate dimensions and source precedence -> aggregate at defined grain -> apply coverage and suppression -> record lineage and version. Ratio of sums, not mean of school percentages. For counts use integer/decimal precision; round only at presentation.

Rules: evaluate only approved effective rule versions with required quality, coverage and freshness; insufficient data produces quality issue, not substantive risk. Stable case fingerprint includes condition family, scope and relevant dimension; transactional unique active case prevents duplicates. Re-evaluation adds evidence; no automatic consequential action. Thresholds are configurable drafts until approved.

Interventions: draft -> submitted -> review -> approved/rejected/revision requested -> assigned -> in progress -> awaiting verification -> verified -> closed; allow controlled reopen. Each mutation verifies current state/version, actor entitlement and authority, evidence requirements; commits transition, audit and outbox atomically. Approval tied to exact proposal revision. Outcome reports compare compatible baseline/followup and disclose confounding, not causal claims without appropriate study.
