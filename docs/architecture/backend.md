# KEIC backend architecture — Sprint 01

Status: proposed engineering baseline; not government approval. Sources: KEIC PRD v1.1 and Feature Catalogue v1.1, 8 December 2026, controlling amendment pp. 1–3 plus retained baseline. Basic education only; eight-month constrained pilot, proposed Kikuyu, conditional on approval. All 39 catalogue modules retained as roadmap.

## Execution model
NestJS/TypeScript modular monolith, Prisma ORM and hosted Prisma Postgres. React/TypeScript consumes versioned REST/OpenAPI. Separate worker entry point when asynchronous workloads require it. PostgreSQL-backed transactional outbox initially; Redis/BullMQ optional after workload validation. MapLibre and ECharts proposed frontend libraries; PostGIS compatibility unverified, versioned GeoJSON sufficient for initial choropleth. Python/FastAPI only for validated enhanced-MVP forecasting. No real source connections presumed.

## Dependency graph
```mermaid
flowchart TD
  API[REST controllers] --> Access[Identity and entitlement policies]
  API --> Registry[Geography and institution registry]
  API --> Read[Dashboard read models]
  Access --> Registry
  Import[Source adapters and batch ingestion] --> Quality[Validation and reconciliation]
  Quality --> Facts[Versioned published facts]
  Registry --> Facts
  Facts --> Metrics[Indicator engine]
  Metrics --> Read
  Metrics --> Rules[Rule evaluation]
  Rules --> Cases[Alert cases]
  Cases --> Actions[Intervention workflow]
  Actions --> Outcomes[Outcome verification]
  Outcomes --> Metrics
```

Each module owns its persistence writes and business invariants; other modules consume explicit services/events. Controllers validate DTOs and call use cases; calculators are pure functions. No unrestricted generic repository exposed to controllers. Shared access policy, audit, transaction handling and error contract. Cross-module writes go through transactional use cases.

## Modules and boundaries
| Module | Owns | Dependencies |
|---|---|---|
| identity | verified OIDC subject, principal status | approved IdP |
| organisations/access | role assignments, entitlements, delegations, approval scopes | identity, geography |
| geography | education jurisdiction hierarchy, geometry versions, crosswalk | source catalogue |
| institutions | stable school identity, identifiers, levels and memberships | geography, academic |
| academic | effective-dated period, curriculum, learning area, grade/pathway | reference sources |
| integration | source contracts, batches, raw artifact metadata | access |
| quality | validation, quarantine, reconciliation, correction | integration, registry |
| learners | enrolment, attendance, transition facts | quality, academic |
| workforce | establishment, deployment, specialisation facts | quality, academic |
| learning | comparable competency aggregates | quality, academic |
| infrastructure | available and usable capacity, condition | quality, registry |
| ict | inventory, operational assets, connectivity | quality, registry |
| indicators | versioned metric definitions, calculations, lineage | all fact modules |
| dashboards | scope-aware KPI, trends, geography, signal read models | indicators, alerts |
| rules/alerts | published rules, evaluations, deduplicated cases | indicators, access |
| interventions | proposals, approvals, assignments, evidence, verification | alerts, access |
| audit | append-only security/business event records | all modules |
| reporting/QA/forecasting | enhanced MVP only | core modules |

## Event consistency
Write business state, audit event and outbox row within one transaction. Worker leases jobs, retries with backoff, records failures and consumes idempotently using event ID plus handler identity. No claim of exactly-once delivery. Recompute affected indicators when a corrected snapshot is published; keep previous runs reproducible. Permission revocation invalidates scoped cache. Cache keys include entitlement fingerprint, metric version, period, filters and dataset publication version.

## Release boundaries
All 47 county features, selectable metric layers, accessible geographic register, county-to-education-subcounty-to-school drilldown; missing geography explicitly reported. Civil/electoral geometry proxies never confer authority. Source freshness and intervention lifecycle have separate workspaces; contextual quality remains with KPIs. MoE and TSC distinct. Production requires approved data access, DPIA, MFA, audit coverage, disclosure controls, validated jurisdiction data, security review and UAT. Existing source is untested scaffolding; no real datasets or secrets in public GitHub.
