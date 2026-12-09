# E24 — Synthetic operator runbook

## Operating boundary

Only a locally isolated, disposable synthetic environment. Do not use real government data, credentials, or a publicly reachable origin. Never run the seed, migration verification or volume-removal commands on a database with data you need to retain. Do not use production mode as a workaround for configuration refusal.

## Daily checks

- Run docker compose -f compose.synthetic.yml ps. API, analytics and worker should be healthy; db-init should have exited successfully. Check http://127.0.0.1:8080/api/v1/health/ready (status ready, synthetic true, productionEnabled false).
- Run docker compose -f compose.synthetic.yml exec -T api node scripts/operational-check.cjs. The read-only JSON result contains queue states/counts, oldest eligible event age, expired leases, latest synthetic publication metadata and configuration booleans. A strict run (--strict) exits 2 for review alerts; exit 1 means diagnostics failed. Missing identity/published data is expected before setup, not proof of healthy end-to-end operation.
- Readiness and bounded smoke measure only unauthenticated paths; do not extrapolate their latency to authenticated national workloads. Treat the 300 second queue-age threshold as a synthetic operator trigger, not a contractual SLO.

## Incident triage

| Signal | First response | Escalate / resume |
|---|---|---|
| Startup refused | Check local DB name, schema, flags, HTTPS identity/MFA, private parser token presence; do not print secrets | Operator resolves configuration; validate environment before starting |
| Readiness unavailable | Check DB/parser health and redacted component logs; do not loosen security gates | Data/platform owner resolves failure; confirm readiness and repeat smoke |
| Worker heartbeat stale | Check worker process and bounded restart status; inspect queue and DB health | Operations reviews leases and retries; never blindly edit outbox rows |
| Dead letters/expired leases | Capture counts, event type and timestamp; investigate root cause in restricted environment | Authorized steward decides correction/replay after verifying idempotency; no automatic replay CLI supplied |
| Unauthorized or anomalous access | Preserve request correlation and audit evidence securely; isolate affected service if necessary | Security owner reviews assignments and incident scope |
| Source or publication mismatch | Stop affected synthetic ingestion; retain original digest and validation issues | Data steward reconciles exact source contract and independent publication review |
| Database incident | Stop writers; protect current volume and preserve evidence; restore to a new disposable target, never overwrite | Verify row/schema controls, restored authorization and application smoke; independent recovery acceptance |
| Suspected personal data or leaked secret | Stop intake/access, isolate environment, notify designated privacy/security owner, rotate affected credentials | Follow approved incident procedure; no sensitive incident details in public issues |

No personal data, bearer tokens, DB URLs, parser tokens, raw request bodies or private logs in public GitHub issues. Use approved private incident channels. Severity assignment, notification deadlines, actual escalation contacts and retention are to be approved by the organization.

## Recovery and rollback

CI performs a logical restore into a distinct database on one disposable instance. Download and inspect the synthetic-recovery-evidence artifact from the exact backend workflow. This is not a separate-host recovery rehearsal or PITR. No claim of measured production RTO/RPO. For a failed candidate, stop new writes and preserve the failing candidate and evidence. Recreate a **new isolated** environment from the previous reviewed commit and its compatible recovery artifact. Never downgrade a live schema, drop a volume, or apply old images to a changed database without a separately reviewed compatibility and restore plan.

## UAT checklist (not signed acceptance)

Test with authorized test IdP accounts for national, county, sub-county, institution and TSC workforce roles. Verify scoped read/drilldown, denied cross-domain access, CSV/XLSX validation, independent approval and publication, risks/interventions, QA, reports, forecasts and model registry, CBE/SNE classifications, SchoolGenome, Seismograph, research abstention and policy constraints. Record exact commit, test account role (not password), expected/actual result, defect ID, reviewer and date. Repeat after fixes. Test keyboard navigation, focus, chart table equivalents, low bandwidth and screen-reader usage with independent reviewers. Existing browser fixtures are not real-IdP UAT.
