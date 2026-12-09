# E13-D — Governed scenario comparisons (FR-024, FR-025)

Synthetic advisory implementation, not government deployment or policy approval. Requires non-production, KEIC_DISPOSABLE_DB=YES, KEIC_SYNTHETIC_IMPORTS=true, KEIC_SYNTHETIC_PUBLICATION=true, KEIC_SYNTHETIC_SCENARIOS=true.

## Scope and API
Under /api/v1/workspace/:assignmentId/scenarios:
- GET /baseline: root/period/domain/purpose/publication/metric/dimensions/mode; eligible observed school baseline and digest.
- GET /: exact scope register; metadata only, maximum 100.
- POST /: title, baseline digest, request UUID, explicit constraints and 2–5 substantively different alternatives; freezes baseline, assumptions, result and SHA-256 digests.
- GET /:runId: revalidated content, current actions and immutable review history.
- POST /:runId/actions: submit, approve or reject; expectedVersion and rationale.

All require scenario:read and the corresponding same-assignment indicator read. Geographic assignments additionally require scenario:institution:read because school-level data are disclosed, not merely county totals. Same organisation, exact current and historical scope; TSC workforce only. scenario:draft creates/submits; independent scenario:review approves/rejects. At least one alternative must satisfy both constraint cases to approve the comparison, not to authorise a particular allocation. No external posting, budget approval or operational changes. Author/request UUID idempotency; conflicting payloads denied.

## Baseline and mechanics
Latest synthetic publication, stable institution membership/selected offered levels, 100% institution reporting, same demand/resource fact cells, valid observations within period, current source freshness. Enrolment: observed count; staffing: whole-category HEADCOUNT required/deployed, no subject overlap or FTE transfers; infrastructure: occupancy/capacity by facility category. No cross-domain or causal inference. Max 500 institutions and 10,000 facts, 500 additions/moves per alternative; total additions/moves each <=1 million. No missing-data substitution; institutional reporting is not certification of census completeness.

Uniform user-defined demand change -50% to +100%, demand rounded upward per school; adverse sensitivity adds 0–50 percentage points and increases stated unit costs by 0–50%. Exact integer KES cost = additions × unit cost + transfers × transfer cost, with adverse unit costs rounded upward. Budget ceiling and added-unit cap apply to both cases. No actual government unit rates are inferred. Each addition requires positive explicit unit cost; each transfer requires positive explicit transfer cost. Donors may transfer only existing surplus above max(baseline demand, scenario demand); no transfer chaining or counting proposed hires as donor stock. Transfers conserve headcount; local deficits summed without offsetting school shortages against other surpluses. Infeasible alternatives are retained with reasons; no optimiser, ranking or recommended allocation. Stress is a deterministic combined adverse case, not probability or calibrated sensitivity distribution.

Immutable ScenarioRun and ScenarioEvent via disposable PostgreSQL constraints, foreign keys, monotonic state transitions and atomic audit. Recompute baseline/result and verify digests before viewing content or positive decisions. Stale runs retain metadata/history only. No draft amendment; a new request creates a distinct immutable comparison. Production RLS and insert sealing, approved cost schedule, statutory establishment rules, payroll, procurement, real capacity limits, policy approvals and UAT remain open.

## Frontend
Tailwind shared tokens and modular allocation/alternative editors, institution-level impact and sensitivity tables, register, independent review, stale handling. Browser fixtures under lib/synthetic; no client-side synthetic fallback. CI includes deterministic constraint tests, actual published synthetic school integration, negative authorization and browser tests. Verify current head before declaring acceptance.
