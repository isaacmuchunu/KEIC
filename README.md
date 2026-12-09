# KEIC

Education intelligence. Evidence-driven governance.

KEIC is a proposed national basic-education intelligence and decision-support platform, not an official government-approved system or replacement for KEMIS, TSC/TMIS, KNEC or KICD.

## Scope and MVP

Pre-primary, primary, junior and senior school, including inclusive education. TVET and tertiary education are excluded. The eight-month constrained pilot (proposed Kikuyu Sub-County, subject to approval) prioritises P0 requirements in PRD v1.1 and retains the 39-module catalogue as a roadmap, not a launch commitment.

Five intelligence domains: workforce, learner participation, learning outcomes, infrastructure, and ICT readiness. Decision cycle: detect → explain → recommend → approve → measure. No autonomous consequential decisions.

## Architecture

React + TypeScript frontend; NestJS modular monolith; PostgreSQL (Prisma Postgres) with Prisma ORM. Versioned REST/OpenAPI. MapLibre GL renders assignment-scoped geometry; Redis/BullMQ, Python analytics workers and PostGIS remain proposed integrations.

Geographic hierarchy: national → region → county → educational sub-county → institution. Education jurisdictions are authoritative only after validation; administrative proxies are labelled. Ministry and TSC authority structures are separate.

## Repository

- apps/api — NestJS API and Prisma schema
- apps/web — React/Vite frontend, OIDC sign-in, assignment-scoped dashboard and read-only workspaces
- docs — requirements traceability and architecture decisions

## Local synthetic development

Node.js 22+ and pnpm 9. Use a **fresh disposable PostgreSQL database**, not a hosted or existing operational database. The synthetic APIs are deliberately disabled in production.

From apps/api, configure .env with the local connection, disposable synthetic flags, approved HTTPS OIDC issuer, audience and JWKS URL (see .env.example and docs/api/e12-frontend.md).

```sh
pnpm install
pnpm prisma:generate
pnpm build
pnpm db:verify
pnpm db:seed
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

## Status

E12 React foundation and scoped analytical/read-only workspaces implemented for synthetic development. Workflow write screens, real IdP provisioning, approved boundary data, production tenant isolation, permanent migrations, and P0 acceptance remain outstanding. See docs/development-progress.md.
