# ADR 0001 — Technology baseline
Status: accepted for engineering, subject to pilot validation where noted.

User-selected: NestJS, React, TypeScript, hosted Prisma Postgres, Prisma ORM; GitHub repository isaacmuchunu/KEIC. Keep DATABASE_URL in apps/api/.env; commit example only. pnpm, REST/OpenAPI, modular monolith. Existing scaffold pins Prisma 6.19; validate compatibility and dependency security before retaining or upgrading it. No implicit switch to Laravel. No production migrations without explicit target verification.

Proposed supporting technologies from PRD v1.1: PostGIS, Redis/BullMQ, Python/FastAPI, approved OIDC IdP, ECharts, MapLibre GL. Verify provider extensions, pooling/direct migration URLs, connection limits, RLS and backup/restore support using a disposable development database. If PostGIS unavailable, use validated versioned GeoJSON and stable jurisdiction IDs; do not infer entitlement from polygons. Do not use a second database or introduce a broker without a demonstrated need.

Rationale: typed contracts, domain boundaries, relational integrity, auditable workflows, incremental scaling. Consequences: shared DB requires strict module ownership and transaction design; Prisma does not automatically enforce ABAC; policy enforcement must be explicit and independently tested at API and DB layers.
