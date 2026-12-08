# E02-B — governed education data and typed intelligence facts
Implemented as Prisma schema additions, not a live migration or ingestion API. FR-005–015 and FR-039. Legacy SourceSnapshot and Indicator remain for existing API compatibility; GovernedSnapshot and AnalyticalSnapshot are the intended successor models.

DataSource -> SourceContract -> ImportBatch -> RawImportRecord / ValidationIssue -> GovernedSnapshot -> FactRevision -> typed fact -> DataPublication / PublicationEntry -> AnalyticalSnapshot -> AnalyticalLineage.

Source contracts version schema, classification and precedence. Composite foreign keys keep source contract and raw record/snapshot batch ownership consistent. Batch idempotency is source-scoped. Publication entries select exactly one revision per logical key in a publication. Corrections are new fact revisions; actual append-only privileges, state transition services and atomic publication remain pending.

Typed facts cover enrolment, attendance, transition, workforce, competency, facilities, ICT assets and connectivity. Do not mix totals and disaggregations; use canonical logical keys and validated dimension registry. Workforce coverage and facility utilisation can exceed 100%; bounded proportions cannot. DataSource defaults disabled; batches default synthetic. No source credentials, real records or learner identifiers are included.

## Verification
After generating a migration on a disposable database, review and append both constraints/foundation.sql and constraints/intelligence.sql before applying. Run Prisma validate/generate, build and tests first. These SQL fragments are not automatically installed. Database capability probe and hosted database verification are separate. Remaining integrity: typed fact exclusivity, domain compatibility, revision continuity, publication/lineage consistency, append-only enforcement, temporal exclusion and RLS. No new APIs yet.
