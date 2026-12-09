# E24 — National operationalization and release acceptance

KEIC is a proposed basic-education intelligence platform, not an authorized national deployment. E23 commit 9b2c635 passed all four workflows; main a62d108 contains it and the earlier development history, with no source-tree differences. E24 extends that consolidated source baseline. The application deliberately has no production activation path.

## Engineering delivery and acceptance boundaries

| Gate | Synthetic engineering evidence | External evidence required before national release |
|---|---|---|
| A Deployment | Loopback-only Compose, separated DB/parser networks, resource and process limits, bounded restart, explicit runtime startup refusal | Approved hosting/data residency, signed immutable container images, pinned dependencies and independently reviewed SBOM, TLS, egress controls, secret manager, infrastructure review |
| B Database and recovery | Named local DB identity checks, additive migration history, constraint/row restore tests, limited RLS tests | Least-privilege roles for all services, comprehensive tenant/domain isolation, operational migration process, encrypted offsite backups, PITR, separate-instance failover and measured RTO/RPO |
| C Identity | HTTPS OIDC/JWKS validation before requests, required MFA when configured, existing effective-dated permissions | Approved IdP and claims, actual login UAT, account provisioning/deprovisioning, revocation and privileged access reviews |
| D Data protection | Aggregate-only synthetic workflow, immutable provenance, bounded evidence and parser interfaces | Approved DPIA, legal basis, retention/disposal, disclosure and anti-differencing controls, encrypted evidence store, malware scanning, audit policy |
| E Integration | Existing versioned source contracts, school master preview, bounded CSV/XLSX parsing | Authoritative KEMIS registry reconciliation/publication, approved KEMIS/TSC/KNEC/KICD agreements and schemas, durable large-file jobs, actual stakeholder connections |
| F Operations | Health readiness, heartbeat, read-only queue diagnostics, redacted logs, alerts and operator runbook | Central metrics/logs, alert ownership and response, on-call staffing, risk worker configuration, audited recovery procedures, tested operational escalation |
| G Validation | Backend, PostgreSQL, browser, Python, container and release-evidence tests; bounded local smoke | Independent penetration test, accessibility audit, realistic authenticated national workload/scale validation, data-quality acceptance, prospective model assurance |
| H Acceptance | Source manifest, offline signed gate evidence verification and no automatic activation | Independent sign-off on the exact deployed release and actual artifacts; stakeholder UAT, approved rollout and rollback decision |

The eight gates are complementary; passing automated synthetic CI is not formal acceptance. A source manifest is not a deployed image manifest or a software bill of materials. All gate signatures must be produced by separately authorized reviewers over actual evidence; signatures alone cannot prove correctness, or that a stated author is the actual author. Trust store custody, authorization and revocation remain governance duties.

## Run the candidate locally

Use a fresh disposable stack. Copy the root .env.example to .env, generate independent random URL-safe secrets (openssl rand -hex 32), and leave all OIDC settings empty for unauthenticated smoke only or configure an approved HTTPS test IdP with MFA. Do not add actual school or learner records.

    docker compose -f compose.synthetic.yml up -d --build --wait
    node scripts/synthetic-smoke.cjs
    docker compose -f compose.synthetic.yml exec -T api node scripts/operational-check.cjs

Open http://127.0.0.1:8080. Do not expose it publicly. A first deployment seeds only the synthetic registry; it does not configure authorized users or publish observations. The db-init job refuses nonempty databases. For existing initialized volumes, do not rerun initialization or delete volumes to make a health check pass. Start existing containers with docker compose start; use fresh isolated volumes for a new verification rehearsal. Do not attach any live DB, including a locally forwarded hosted DB.

Runtime checks reject production, unknown release mode, remote database hosts, missing disposable opt-in, wrong DB/schema, invalid boolean flags, partial identity configuration and non-private parser configurations. These checks supplement existing per-service gates; localhost alone is not a proof of data isolation. The running DB remains owner-role synthetic infrastructure. The worker heartbeat is a local liveness signal, not proof of delivered events. The separate risk worker requires an explicit synthetic evaluator principal and is not provisioned automatically.

## Release evidence

Run from a clean tracked checkout:

    node scripts/release-manifest.cjs > release-manifest.json
    node --test scripts/release-evidence.test.cjs

The manifest binds Git commit, tree and SHA-256 of the tracked tree listing. Generated artifacts and external deployment configuration are not included. For actual independent review, prepare the external evidence directory with regular files named by SHA-256 (up to 16 MiB each), a separate reviewer trust JSON array and a signed evidence JSON array. Neither evidence nor private keys belong in this public repo.

Trust entries: id (reviewer identity), gates (array of exact gate codes above), publicKey (Ed25519 PEM SPKI). Evidence entries: gate, releaseDigest (manifest sourceDigest or independently agreed release digest), artifactDigest (SHA-256 of artifact bytes), author, reviewer, approved (true), expiresAt (ISO 8601), signature (base64 Ed25519 signature of UTF-8 canonical JSON of the seven unsigned fields; see unsigned/canonical in script). Provision the trust store through an independent process, not the author. Sign only verified real evidence with controlled keys. Do not create artificial approvals.

    node scripts/release-evidence.cjs RELEASE_DIGEST /private/evidence.json /private/trust.json /private/artifacts

Exit 0 means the eight signed file checks passed and are eligible for independent review; 2 means incomplete, invalid or rejected evidence; 1 means invalid configuration. All results have productionEnabled:false. No command can switch the platform to production. A separate approved engineering and release process must implement actual production prerequisites.

## Release order

1. Verify exact commit CI (Backend, Frontend, Python analytics, Synthetic stack, Release readiness) and capture manifest, recovery and workflow artifacts.
2. Independent source/security review and synthetic UAT; record defects and retest the same candidate.
3. Resolve all external evidence gaps in the gate matrix. Do not treat a synthetic school directory or policy assumption as authoritative.
4. Separate approved pilot architecture and isolated test environment with a defined migration/rollback procedure, then independent security/privacy/scale assessment.
5. Formal go/no-go with government data owners, deployment authority, DPO, security and operations. No production activation in this repository release.

## Known limits that survive E24

The E14 intake adapter retains bounded originals only when configured; orphan cleanup, durable bulk import and production evidence storage remain unresolved. E16–E21 analytical results are synthetic, exact-cohort, bounded and not certified national statistics. E21 uses controlled deterministic natural language, not general-purpose LLM/RAG. E22 uses conditional growth and one-time costs with max 500 institutions per baseline; no national scale or causal effect certification. E23 validates deterministic forecast methods retrospectively, not live drift or deployable ML artifacts. A national-size system, official data and external approvals cannot be demonstrated using the current disposable fixture. No claim of production readiness is made.
