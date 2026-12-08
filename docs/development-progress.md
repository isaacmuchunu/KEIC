# KEIC development progress and handover
Living engineering record. Do not store chat secrets or actual source data here. Scope: PRD v1.1 and Feature Catalogue v1.1; basic education only, proposed eight-month pilot, 39 modules roadmap. Technologies: NestJS/TypeScript, React/TypeScript, hosted Prisma Postgres, Prisma ORM, pnpm, REST/OpenAPI; modular monolith. PostGIS, Redis/BullMQ and Python/FastAPI subject to validation. Application brand KEIC. Geographic heatmap, national/region/county/education subcounty/institution drilldown; separate freshness and intervention workspaces; distinct MoE/TSC authority. No official approval or live integrations implied.

## Completed source increments (not release acceptance)
- d292671: README and selected stack.
- 4164718: preliminary NestJS API, Prisma schema, OIDC and scoped indicator scaffolding; unverified.
- c399c10: architecture, logical ERD, algorithms, access model, API conventions, FR-001–039 traceability, tests and backlog.
- b7546b7: E02-A role assignments, geographic history, institution levels, academic reference, SQL constraints and read-only capability probe. Unverified.
- 8293e46: E02-B: source contracts, import and quarantine, corrections, versioned typed education facts, publication and analytical lineage. Fix missing Principal inverse role assignment relation from E02-A. Added SQL check proposals and static contract tests. No database migration applied in this increment.

- E02-C: versioned rules/evaluations, deduplicated risk cases, intervention proposals/decisions/tasks/evidence, outcome verification, notifications/outbox and pure workflow transition policies; schema and SQL constraints authored, not executed.

## Next
E02-D: Prisma validation, migration generation/replay, synthetic seeds and database integrity tests. Confirm hosted PostgreSQL capabilities before using the test instance. E03 replaces legacy auth with complete assignment-based policy, including issuer and institution scopes. Do not use legacy grants for actual users.

## Verification and blockers
A test connection was supplied in chat and has not been used; it is deliberately not stored here. Hosted DB capability, Prisma validation, TypeScript build, migrations and live integration remain unverified unless separately recorded with actual test evidence. Rotate shared credentials before non-test use. No production data until source agreements, approved thresholds, education jurisdiction register, OIDC/MFA, DPIA, disclosure controls and security acceptance.
