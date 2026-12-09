# E13-A — Quality assurance and corrective-action workflow

FR-029 / FR-030. Synthetic development only. Requires KEIC_DISPOSABLE_DB=YES, KEIC_SYNTHETIC_IMPORTS=true, KEIC_SYNTHETIC_PUBLICATION=true, KEIC_SYNTHETIC_QA=true and non-production environment. No approved official inspection rubric is implied.

## API

Under /api/v1/workspace/:assignmentId/qa:
- GET / — bounded inspection register and permitted institutions.
- POST / — create immutable findings with a draft visit, restricted observation and declared artifact metadata.
- GET /:visitId — record, redacted evidence, history and currently permitted actions.
- POST /:visitId/actions — optimistic versioned decisions, plan or completion as required.

All routes require rootId, periodId, domain and purpose; no publication dependency. Only DEMO-MOE, active direct or geographic assignments, same organisation, internal purpose entitlement and explicit qa:read. Geographic scope uses stable historical and current education membership. Institution reads exclude draft/submitted visits. qa:evidence separately authorises restricted observations and metadata. No artifact bytes are stored or verified.

## Workflow and permission

| Action | Permission | Actor restriction |
|---|---|---|
| Create/submit | qa:inspect | Geographic inspector; creation additionally requires qa:evidence |
| Issue | qa:review, qa:evidence | Geographic, not inspector |
| Submit corrective plan | qa:respond | Direct institution assignment |
| Accept plan | qa:review, qa:evidence | Geographic, not inspector or plan author |
| Record completion | qa:respond | Direct institution assignment |
| Verify/return for work/close | qa:verify, qa:evidence | Geographic; not inspector, issuer, plan author, plan reviewer or completion author |

One plan item per finding, deadlines within 366 days. Completion must cover every finding exactly once. Rework increments attempt, preserves history, requires new plan and distinct declared evidence identifiers/hashes. Verification requires an explicit evidence-review declaration. No autonomous remediation, official compliance score or regulatory enforcement.

Records are bounded to 20 findings, 100 events and 10 attempts. The latest 100 visits form the register, counts are loaded-record counts. Creation is deliberately immutable; draft amendment/cancellation and rejection/revision of submitted plans need further governed workflow design.

PostgreSQL disposable constraints protect immutable findings/events, enforce foreign keys and allowed visit transitions. Owner-role database tests do not establish production RLS or full insert sealing. Official standards, reviewer authority provisioning, actual protected artifact storage, expiry/escalation policy, operational acceptance and representative load remain outstanding.

## Implementation checkpoints

E12 label regression a35c4fe: both CI pipelines passed (48252526963 / 48252527231). E13-A API d17eb7a initially failed TS2352 in redaction; UI 9d22cc7 frontend passed. JSON redaction corrected in 0feba96; final workflow, browser and database regression runs must be checked on current head.

Other E13 work remains: versioned reporting, validated forecasting, constraint-based scenario comparison, model governance and additional P1 acceptance. E12 formal P0 sign-off remains open; E13 synthetic work is exploratory and not release authorisation.
