# E02-C — decision support schema and pure workflow policies

Source: PRD v1.1 FR-018–022, FR-026–030, FR-003 and v1.1 authority amendment. Proposed engineering only. Legacy AlertCase remains for scaffold compatibility; RiskCase is the intended successor.

## Rules and cases
RiskRule family -> RiskRuleVersion (immutable after approval) -> RiskEvaluation (idempotent per rule version and analytical snapshot) -> RiskCase -> RiskCaseTransition. Rule threshold is draft until approved. Insufficient/suppressed data creates no substantive risk. Case fingerprint canonicalizes rule family, actual scope and dimensions, not snapshot or rule version. SQL partial unique index enforces one active fingerprint when migration is installed. Reopening a terminal case must fail on active conflict or route to existing case. No automatic consequential action.

AnalyticalSnapshot now supports school-level scope via institutionId and scopeKey. Service must compute canonical scopeKey (jurisdiction:<id> or institution:<id>), validate membership and prevent synthetic/live mix. Existing legacy default is intentionally unresolved; do not publish it. Add scope backfill/check before any nonempty DB migration.

## Interventions
Intervention -> immutable InterventionProposal revisions -> decision tied to exact revision and ApprovalAuthority. One decision per revision for initial single-approver MVP; multi-stage authority later. Task references exact proposal and intervention; reviewed SQL adds same-intervention FK. Evidence references controlled artifact storage, hash, classification and task; no public URLs assumed. OutcomeVerification compares explicit baseline/followup snapshots, same definition/grain/scope, later period, independent verifier, documented limitations.

Pure workflow.ts defines allowed status transitions only. It is not an authorization or persistence service. Services must check active actor, complete entitlement, authority limits, maker/checker independence, current proposal revision, mandatory evidence and optimistic version; commit business transition, audit and outbox together. Escalation and assignment are auditable actions, not implicit approval. Close only after verification; reopening requires authorised reason and fresh outcome review. No new HTTP routes in this increment.

## Notifications/outbox
Outbox event identity is aggregate/type/version plus event type. Worker uses transaction-safe lease acquisition (FOR UPDATE SKIP LOCKED or equivalent), lease tokens, bounded retry, dead-letter state and consumer receipts. Notifications are deduplicated per event, recipient and channel; recheck recipient entitlement before delivery and never include restricted raw data. No worker or notification transport implemented yet.

## Migration and acceptance
Append foundation.sql, intelligence.sql and decision-support.sql to reviewed generated migrations where applicable. Partial index and checks are not installed by Prisma schema alone. Remaining: schema validation, SQL execution, temporal non-overlap and cycle protection, source history immutability, DB roles/RLS, synthetic seeds and negative integration tests. No database connection used or mutation performed in this increment.
