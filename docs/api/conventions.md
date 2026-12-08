# REST API conventions
Prefix /api/v1; OpenAPI generated from DTOs and explicit response schemas. OIDC bearer token with issuer/audience/expiry verification, privileged MFA policy. No actor, role or scope accepted as trusted client input. Validate purpose against entitlement. Reject unknown DTO properties. Resource-level checks for all reads/writes, including nested objects.

GET /geography/jurisdictions?parentId=...&asOf=...
GET /geography/boundaries?scopeId=...&version=...
GET /geography/choropleth?scopeId=...&groupBy=COUNTY&metric=teacher_coverage&periodId=...
GET /institutions/:id/profile
GET /dashboards/national
GET /dashboards/counties/:id
GET /dashboards/sub-counties/:id
POST /imports (idempotency key)
POST /imports/:id/validate
POST /imports/:id/publish
POST /data-quality/issues/:id/resolve
GET /indicators/:code
GET /alerts/:id/evidence
POST /alerts/:id/acknowledge
POST /interventions/:id/submit
POST /interventions/:id/approve
POST /interventions/:id/verify

All are planned contracts, not currently implemented routes. Stable cursor pagination with deterministic order; bounded page sizes and export jobs; explicit filters for period, grade, level, school type, sex where safe, learning area, pathway. Query response carries metric version, publication version, numerator/denominator where disclosure-safe, coverage, quality, missing/suppressed reason and provenance reference. Missing is null, never zero. Map features carry boundary status and geometry version, join on stable ID. No geometry or data available: explicit status rather than fabricated map.

Errors: RFC-style problem response with code, status, requestId, safe field errors; 400 validation, 401 authentication, 403 or consistent 404 for inaccessible objects, 409 revision conflicts/illegal transition, 422 semantic import issue, 429 limits, 503 dependency unavailable. No stack traces or sensitive raw values. Mutations accept idempotency keys or optimistic version/If-Match as applicable. Audit state changes transactionally.
