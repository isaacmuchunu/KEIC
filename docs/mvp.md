# MVP implementation ledger

Basis: PRD v1.1 amendment and retained v1.0 FR-001–039; Feature Catalogue v1.1. P0 is a pilot release gate, not a claim of present implementation.

## Increment 1
- FR-001–003: OIDC JWT verification, explicit expiring grants by domain, purpose and geography, initial indicator access audit. MFA enforcement, complete audit coverage, sensitivity controls and database-level policies remain open.
- FR-008, 012–015: initial canonical registry and validated synthetic indicator query; latest snapshot per institution, ratio-of-sums, denominators and reporting coverage. No real data ingestion.
- Routes: GET /api/v1/health; GET /api/v1/registry/jurisdictions; GET /api/v1/registry/institutions; GET /api/v1/intelligence/overview.
- Registry queries require domain and purpose; parentId optional. Intelligence requires domain, metric, year, term, purpose; jurisdictionId and level optional.
- Provision principals and grants through a controlled database administration process until an approved provisioning API exists. All protected calls deny by default. TSC grants are workforce-only.
- PostgreSQL schema is initial, not a final ERD. Geometry JSON is a temporary representation; no PostGIS dependency. Authoritative jurisdiction crosswalks, historical membership, delegation, multi-level schools, source identifiers, metric definitions, pagination and database RLS are pending.
- AlertCase is schema groundwork only. FR-018–021, 026–028 require case services, evidence, versioned rules, separation of duties, transactional approval and verification.
- FR-005–011 ingestion, quarantine, reconciliation, corrections and immutable lineage remain pending. FR-037–039 frontend and publication states remain pending.
- No validated forecasts, public data access or official integrations. Synthetic datasets only. Do not deploy against real data.
- Build, migration, security and integration testing must be completed before release. Prisma ORM 6 is deliberately pinned for schema-based connection configuration.
