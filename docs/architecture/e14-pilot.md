# E14 — Controlled pilot readiness
This is a development/pilot architecture candidate. No official government deployment, approved IdP, source agreements or production migration exists.

## Implemented E14-A foundation
Compose synthetic stack: React static web via reverse proxy (loopback only), NestJS API, isolated Python/FastAPI spreadsheet service, PostgreSQL and separate indicator worker. DB and parser networks internal; no host ports for API, DB or Python. Private service token, non-root app/parser, read-only runtime filesystems for API/worker/parser, bounded uploads, health/readiness and redacted structured request metadata. UI/API still synthetic-only. Database initialization is a separate one-shot job and refuses any nonempty schema. Do not attach a hosted or operational DB or run destructive commands on existing data. Web uses an approved HTTPS OIDC IdP if configured; no login bypass. Local development DB owner credential is intentionally NOT acceptable for deployed production runtime. Images and transitive dependencies still require signed, pinned digests/lockfiles, SBOM and independent vulnerability review.

## Run on a disposable local machine
Copy .env.example to .env. Generate independent URL-safe hex secrets with openssl rand -hex 32; do not commit them. Configure approved test IdP public SPA client and API claims if testing login. Run docker compose -f compose.synthetic.yml up -d --build --wait. Open http://127.0.0.1:8080. DB initialization only on fresh local volume; no automatic deletion or migration of an existing environment. For repeat runs use the original initialized stack or explicitly create a new isolated project/database after verifying it is disposable. CI removes its own ephemeral volumes only. Do not expose the loopback environment publicly.

## E14 acceptance gates
| Increment | Engineering status | Required evidence |
|---|---|---|
| A Deployment | local container scaffold and health smoke workflow | approved hosting, secret manager, TLS ingress, hardened images, infrastructure review |
| B Database | frozen initial migration digest, named local DB guard, logical backup/restore drill and existing RLS tests | permanent migration history, least-privilege runtime role, comprehensive tenant/domain/geography isolation, backup/restore and failover drills |
| C Identity | OIDC PKCE, MFA, verified direct grants | approved government IdP, lifecycle, privileged review, session revocation and MFA claim contract |
| D Data protection | aggregate-only intake and source provenance | DPIA, retention/deletion rules, legal basis, data sharing, disclosure thresholds, incident procedures |
| E Integration | file normalization, source contracts, identifier crosswalk, HOI return | approved KEMIS master import and actual KEMIS/TSC/KNEC schemas, credentials, rate limits, reconciliation |
| F Operations | health/readiness, request correlation, outbox worker | metrics, central redacted logs, alert thresholds, incident escalation, audit retention, monitoring and recovery |
| G Validation | CI unit, PostgreSQL, Python and browser/stack tests | independent pentest, accessibility audit, load and failover tests against agreed SLOs |
| H Pilot | documented P0/P1 gates | stakeholder UAT, approved data and geography, release/rollback decision and signed go/no-go |
No gate is automatically satisfied by green synthetic CI. Formal E12/E13 acceptance remains outstanding.
