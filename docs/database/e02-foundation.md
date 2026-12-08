# E02 increment A — physical foundation
Adds 19 models (18 supporting models plus RolePermission) to the nine-model legacy scaffold. New tables are not yet used by existing APIs. Legacy Grant, parentId, Institution.level and jurisdictionId remain for compatibility; they are not production-authoritative. Never provision real users into legacy grants. Existing API must be replaced with issuer-aware authentication and full assignment checks before pilot use.

## Local verification
Use a disposable development database. From apps/api:
```sh
pnpm install
pnpm prisma:validate
pnpm prisma:generate
pnpm test
pnpm build
pnpm db:capabilities
pnpm exec prisma migrate dev --create-only --name foundation
```
Inspect generated SQL; append prisma/constraints/foundation.sql to the generated migration only after checking table names and compatibility. Apply to disposable DB using prisma migrate dev, then test negative inserts and clean replay. Do not run against production. No migration has been generated or applied in this commit. Static schema-contract tests do not verify SQL execution.

## Remaining E02 work
Typed domain facts, source catalogue, publication revisions, indicator lineage, rules, case/intervention workflows, audit/outbox; SQL exclusion constraints or equivalent serializable interval enforcement; hierarchy cycle prevention; same-agency role FK; seed fixtures; RLS and runtime role tests. Provider capability probe is read-only and does not certify these capabilities. A verified production migration and complete E02 acceptance are still open.
