# Production database isolation — staged engineering cutover

This release changes actual worker credentials and introduces a database-authenticated resource reporting gateway. It is **not yet the full production application database cutover**. Production activation remains disabled. No government records or credentials belong in Git or in fixture files.

## Data layout

- `apps/api/lib/synthetic/`: reproducible development and integration fixtures only; never deploy as operational records.
- `apps/api/lib/database/`: declarative role/policy and database access definitions (code, not datasets).
- `apps/api/prisma/`: append-only schema migration definitions.
- PostgreSQL: all operational records, identity bindings, publications, audit data and state. Approved external evidence storage must be private, encrypted, access-controlled and separate from the source checkout.

## Service identity boundary

The default materialisation worker now runs as an independent PostgreSQL login, `keic_materialiser`, with a separately generated secret, no membership, owner, superuser, replication, create-db, create-role, bypass-RLS or schema-create privileges. It can read published synthetic facts, their typed aggregate subtypes and approved source metadata; it cannot read raw intake, principal or audit history. It may create analytical definitions/snapshots/lineage, its own receipts, audit events and pending risk events; only lease/status columns on snapshot publication queue events are mutable. RLS scopes synthetic publications, fact ancestry, derived snapshots and worker queue event types. It remains a trusted system-wide materialiser, not a per-school tenant. The risk-evaluation worker and NestJS API still require a separate cutover; the isolated Compose API is intentionally owner-backed for synthetic tests only.

The reporting gateway uses `keic_report_reader` (NOLOGIN execute group) and a separate NOLOGIN `keic_report_executor` function owner that cannot own or modify underlying tables. The caller's **session_user** is mapped to a principal by an administrator-owned binding in keic_private.report_identity (role OID and role name, expiry and revocation). No caller-supplied actor ID or custom GUC establishes identity. Use separate per-principal PostgreSQL logins with independently approved authentication, not a common pooled API credential. A role recreated after drop must be rebound by the administrator. All base table access is denied to the reporting login.

The fixed SECURITY DEFINER function keic_reporting.resource_indicator requires exact assignment, school, period, publication, domain, purpose, metric, definition version and dimension key. It checks active principal and assignment, role organization, direct entitlement, no delegation, appropriate permission, current and historical geographic stability, and TSC workforce-only constraints. It uses READ COMMITTED, bounded geographic traversal and fully qualified identifiers. It validates lineage and currently enabled INTERNAL source/purpose before returning an exact available derived school resource value. Learner counts, learning outcomes, occupancy and inclusion measures are deliberately withheld pending approved disclosure and anti-differencing policy. It exposes only synthetic publications in this release. This function is a separately tested database interface; the existing HTTP API does not yet use it.

## Isolated rehearsal

Generate independent random hex secrets for KEIC_DB_PASSWORD, KEIC_WORKER_DB_PASSWORD and KEIC_ANALYTICS_TOKEN (openssl rand -hex 32). Use a fresh isolated disposable stack only. Initialization deploys the reviewed migrations, loads lib/synthetic fixtures, and provisions worker and reporting roles. Existing initialized volumes need separately reviewed migration/provisioning; do not destroy retained data to rerun initialization. No production activation path or live database connection is supplied.

Backend CI provisions actual password-authenticated non-owner sessions. It checks worker delivery/leases, permissions, non-published batch visibility, denied DDL, raw access and immutable facts; reporting tests cover direct/geographic access, cross-school/domain/purpose rejection, role impersonation, caller GUC forgery and revoked login bindings. Recovery verifies the public and private schema inventories and their table/function ACLs on the disposable restore. Role bindings are intentionally not portable to a different cluster without administrator revalidation.

## Requirements before live cutover

1. Provision an approved dedicated private PostgreSQL service, migration identity and encrypted backup/restore role; require verified TLS, network policies, independent secrets, restricted connect privileges and explicitly pinned connection limits. No public internet database ingress.
2. Move the API, publication and risk workers to independently scoped database interfaces. The publication manifest carry-forward currently requires global cross-scope access; replace it with a bounded transactional publication procedure that returns no unrelated records. Reconcile all direct Prisma paths, administrative operations, correction and independent approval rules. Do not simply grant the existing API unrestricted RLS access.
3. Use a database-authenticated or cryptographically verified per-request identity binding for pooled API requests. Do not rely on a caller-set custom setting for production isolation. Implement complete policy/privilege coverage for every sensitive table and explicit write authority per workflow.
4. Review privacy/disclosure policy, audit success and denied attempts outside caller-controlled rollback, role rotation, revocation, connection pool reuse and independent operations. Run actual authenticated production-scale workloads and separate-cluster recovery with RTO/RPO acceptance. Complete government authorization and independently reviewed release gates.

Until these are implemented and independently verified, no live data, production API credentials, or production activation.
