# KEIC

Education intelligence. Evidence-driven governance.

KEIC is a proposed national basic-education intelligence and decision-support platform, not an official government-approved system or replacement for KEMIS, TSC/TMIS, KNEC or KICD.

## Scope and MVP

Pre-primary, primary, junior and senior school, including stage-based SNE (Foundation, Intermediate, Prevocational, Vocational) and inclusive education. TVET and tertiary education are excluded. The eight-month constrained pilot (proposed Kikuyu Sub-County, subject to approval) prioritises P0 requirements in PRD v1.1 and retains the 39-module catalogue as a roadmap, not a launch commitment.

Five intelligence domains: workforce, learner participation, learning outcomes, infrastructure, and ICT readiness. Decision cycle: detect → explain → recommend → approve → measure. No autonomous consequential decisions.

## Architecture

React + TypeScript frontend; NestJS modular monolith; PostgreSQL (Prisma Postgres) with Prisma ORM. Versioned REST/OpenAPI. MapLibre GL renders assignment-scoped geometry; Apache ECharts supports interactive charts. A private Python/FastAPI service normalizes bounded aggregate spreadsheets; NestJS retains canonical indicator calculations and workflow authority. Redis/BullMQ, specialist Python modelling and PostGIS remain candidate integrations.

Geographic hierarchy: national → region → county → educational sub-county → institution. Education jurisdictions are authoritative only after validation; administrative proxies are labelled. Ministry and TSC authority structures are separate.

## Repository

- apps/api — NestJS API and Prisma schema
- apps/web — React/Vite frontend, OIDC sign-in, assignment-scoped dashboards and governed workspaces
- apps/analytics — private Python/FastAPI spreadsheet processing
- compose.synthetic.yml — disposable local integration stack
- docs — requirements traceability and architecture decisions

## Local synthetic development

Node.js 22+ and pnpm 9. Use a **fresh disposable PostgreSQL database**, not a hosted or existing operational database. E24 rejects production mode and non-local or mismatched database configuration at startup.

From apps/api, configure .env with a local disposable database named keic_local (or another explicit keic_* name), matching KEIC_DISPOSABLE_DB_NAME, disposable synthetic flags, approved HTTPS OIDC issuer, audience and JWKS URL (see .env.example and docs/api/e12-frontend.md).

```sh
pnpm install
pnpm prisma:generate
pnpm build
pnpm db:verify
pnpm db:seed
# Provision dedicated roles with independent secrets while using the disposable owner URL.
node scripts/provision-api.cjs
node scripts/provision-materialiser.cjs
node scripts/provision-risk.cjs
node scripts/provision-reporting.cjs
# Switch DATABASE_URL to keic_api_synthetic before starting the application.
pnpm start:dev
```

The seed creates a synthetic registry, not a ready-to-login account or a published dataset. An authorised operator must provision principal/role assignments matching real test IdP subjects and publish synthetic data through E06/E07. The backend integration suites create disposable test fixtures and are not production provisioning scripts. Review boundary imports per docs/api/e09-boundary-import.md; missing geometry stays missing.

In a second terminal, from apps/web, copy .env.example to .env and set the public OIDC authority/client/scope. Register the exact callback URI for the local origin (e.g. http://127.0.0.1:5173/auth/callback) and configure the IdP to issue API-audience access tokens with the approved MFA claims. No client secret in the SPA.

```sh
pnpm install
pnpm dev
```

Open http://127.0.0.1:5173. Vite proxies /api/v1 to the local API on port 3000. Swagger: http://127.0.0.1:3000/docs. The app uses actual assignments from the authenticated API; no login bypass or arbitrary role picker.

For frontend-only synthetic browser verification (not a real login):
```sh
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
```

See docs/api/e12-workspace.md and docs/api/e12-frontend.md.

## Security and governance

Default-deny geographic and domain access; verified identity; explicit effective-dated grants; source provenance; validated aggregate data; human approval; audit events. No real learner records or live source credentials belong in this public repository. Production release requires DPIA, authorised data sharing, MFA, penetration testing, disclosure controls and UAT.

## Status — E24 release candidate

The E01–E23 synthetic development history has been consolidated on main. E24 adds local startup enforcement, operational diagnostics, worker health, bounded smoke and offline signed release evidence verification. See [E24 release gates](docs/architecture/e24-national-operationalization.md), [operator runbook](docs/operations/e24-runbook.md) and [development record](docs/development-progress.md). No production activation, formal government acceptance or national-size performance claim. The E24 branch requires exact-commit CI and independent review before merge.

## E14 local integration stack
See [controlled pilot architecture](docs/architecture/e14-pilot.md) and [stakeholder intake](docs/api/e14-intake.md). Local synthetic Compose only; no live data, operational database or external deployment. For standalone file intake configure the private FastAPI service as described in apps/analytics/README.md.

## Release assurance remediation
See [independent assessment plan](docs/assurance/assessment-plan.md) and [unexecuted UAT register](docs/assurance/uat-register.csv). Synthetic role and scale evidence does not authorize production.

## Database isolation engineering
See [database service identity cutover](docs/architecture/production-database-isolation.md). The isolated stack requires independent `KEIC_API_DB_PASSWORD`  `KEIC_WORKER_DB_PASSWORD` and `KEIC_RISK_WORKER_DB_PASSWORD` in addition to the owner and parser secrets. Both default application services use non-owner identities. Dedicated schema-only deployment is separate from live activation; full per-principal API/write-path isolation and live deployment are not yet enabled.

## Pooled identity and physical recovery
See [isolation and HA engineering](docs/architecture/production-isolation-ha.md). The execute-only pooled interface is limited to reviewed resource, notification and intake-status operations; the production application remains disabled. CI runs a separate-host-process physical replication and named-point recovery rehearsal on one disposable runner.

## Prisma Postgres hosted synthetic development
See [hosted development setup](docs/operations/prisma-hosted-dev.md). This explicit optional profile uses a freshly initialized Prisma Postgres Development database and the pinned Prisma 6.19 migrations. It is not production isolation; custom role provisioning and the isolated API remain local-only.
