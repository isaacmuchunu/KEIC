# Frontend data layer
api/http.ts — authenticated HTTP transport, no caching or fallback.
api/workspace.ts — typed workspace repository (context, report, sections). React consumes this contract, never PostgreSQL or Prisma.
synthetic/workspace.ts — deterministic browser-only fixture data, imported by browser tests only. Synthetic polygons are deliberately artificial and are not official boundaries. Test mode does not proxy to the live API. Never import fixture modules from application code. To connect an approved database configure the NestJS DATABASE_URL, provision authorized data and identity, and use the authenticated repository. No UI rewrites or fixture replacement in components.

Application builds reject fixture/test module imports. The test Vite server runs only in browser-test mode and never proxies API requests. Browser tests mock HTTP explicitly; all real application requests remain authenticated.
