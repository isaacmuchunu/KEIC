# KEIC

Education intelligence. Evidence-driven governance.

KEIC is a proposed national basic-education intelligence and decision-support platform, not an official government-approved system or replacement for KEMIS, TSC/TMIS, KNEC or KICD.

## Scope and MVP

Pre-primary, primary, junior and senior school, including inclusive education. TVET and tertiary education are excluded. The eight-month constrained pilot (proposed Kikuyu Sub-County, subject to approval) prioritises P0 requirements in PRD v1.1 and retains the 39-module catalogue as a roadmap, not a launch commitment.

Five intelligence domains: workforce, learner participation, learning outcomes, infrastructure, and ICT readiness. Decision cycle: detect → explain → recommend → approve → measure. No autonomous consequential decisions.

## Architecture

React + TypeScript frontend; NestJS modular monolith; PostgreSQL (Prisma Postgres) with Prisma ORM. Versioned REST/OpenAPI. Redis/BullMQ, Python analytics workers, MapLibre and PostGIS are proposed later integrations, subject to validation.

Geographic hierarchy: national → region → county → educational sub-county → institution. Education jurisdictions are authoritative only after validation; administrative proxies are labelled. Ministry and TSC authority structures are separate.

## Repository

- apps/api — NestJS API and Prisma schema
- apps/web — planned React frontend
- docs — requirements traceability and architecture decisions

## Backend development

Install Node.js 22+, enable pnpm via Corepack or install pnpm separately. From apps/api:

```sh
pnpm install
cp .env.example .env
pnpm prisma:generate
pnpm prisma:migrate
pnpm start:dev
```

Set DATABASE_URL to your Prisma Postgres direct connection string in apps/api/.env. Configure approved OIDC issuer, audience and JWKS URL. Never commit credentials. Migrations require a development database with appropriate permissions; review generated migrations before deployment. Swagger: /docs; API prefix: /api/v1.

## Security and governance

Default-deny geographic and domain access; verified identity; explicit effective-dated grants; source provenance; validated aggregate data; human approval; audit events. No real learner records or live source credentials belong in this public repository. Production release requires DPIA, authorised data sharing, MFA, penetration testing, disclosure controls and UAT.

## Status

Foundation development. See docs/mvp.md for implemented versus planned capabilities. All pilot indicators must be synthetic until source access and validation are approved.
