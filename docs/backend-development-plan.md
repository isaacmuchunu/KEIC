# Backend development plan

Read in order: [architecture](architecture/backend.md), [technology ADR](adr/0001-technology-baseline.md), [database design](database/logical-model.md), [API conventions](api/conventions.md), [access model](security/access-model.md), [algorithms](algorithms/core.md), [traceability](requirements-traceability.md), [testing](testing/acceptance.md), [backlog](mvp-backlog.md).

Sprint 01 establishes proposed engineering baseline only. Sprint 02: verify hosted PostgreSQL capabilities in a disposable development instance, then convert logical model to reviewed Prisma schema and migrations. Existing backend is preliminary and untested; no live data or official authority. Open decisions: data owner, education jurisdiction dataset, source access/precedence, metric and staffing definitions, approval authorities, retention/disclosure thresholds, hosting and OIDC provider. No real credentials committed.
