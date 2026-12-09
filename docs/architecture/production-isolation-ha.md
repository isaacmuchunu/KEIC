# Production isolation and physical recovery engineering

This increment adds an isolated pooled-command interface and an executable physical replication/PITR rehearsal. It does not enable the existing full HTTP application for live data.

## Pooled request identity

The dedicated login keic_pool_gateway has no membership, owner, bypass, table grants or private key access. It can execute only the fixed keic_reporting.pooled_command function. The trusted signer takes the verified OIDC issuer/subject and exact command arguments, obtains the PostgreSQL backend PID and full transaction ID inside a READ COMMITTED interactive transaction, and authenticates an envelope containing audience, database, PID, transaction ID, issuer/subject, operation, arguments, issue and expiry times, and request ID with HMAC-SHA256. Maximum lifetime 30 seconds, bounded by the original access-token expiry. The database independently resolves the active principal from issuer and subject. Neither actor settings nor connection-local state establish identity. The envelope cannot be reused on the next transaction even on the same physical connection. The verification key is held in an administrator-owned private table; its synthetic value is provisioned from an independent random secret and deleted after CI. Signers must be isolated from arbitrary SQL access in an approved production architecture; compromise of the signer is an identity-boundary compromise. Use approved secret storage, key rotation/revocation, encrypted database backups and restricted log/statement access. No secrets or actual records in Git.

The gateway executor is NOLOGIN, has explicit narrow privileges, no underlying table ownership, uses a fixed search path and qualified objects, and executes a closed set of commands. Reporting authorization remains exact-assignment, school, domain, purpose and historical scope. Own intake status exposes metadata only. Notifications are restricted to the authenticated recipient; acknowledging one is an atomic write with an audit record. No raw data, notification payloads, arbitrary SQL, arbitrary table name or role changes are exposed. Unknown commands fail closed. Successful command audit rows are part of the caller transaction; independent non-rollback denial/audit telemetry is still required. A signed command may be invoked more than once in its original transaction; ack is idempotent. A separate NestJS entry point (pnpm start:isolated) serves only /api/v1/isolated/commands; it validates HTTPS OIDC tokens and MFA, rejects caller-supplied actors and unknown command arguments, and uses only the pooled login. It remains synthetic-only. Identity self-profile and own effective assignment metadata are also supported. All other operations remain denied on this login. Existing synthetic HTTP role has broad application-wide access and cannot be treated as isolated production authorization.

## Operation authorization disposition

| Family | Current pooled boundary |
|---|---|
| Identity profile and assignment metadata | Own active identity and effective non-delegated assignments only |
| School resource indicators | Exact existing assignment and lineage checks; read only |
| Notification list/ack | Own recipient only |
| Intake batch status | Own synthetic batch metadata only |
| Identity, assignment, delegation and registry mutation | Denied; dedicated procedures required |
| Intake submit, validate, review, correction and publication | Denied; transactional per-actor write procedures required |
| Learner, SNE, assessment and other sensitive intelligence | Denied; approved disclosure policies and scoped procedures required |
| Risks, intervention, QA, reporting, simulation, model lifecycle | Denied; independently approved per-operation read/write contracts required |
| DDL, raw table access, audit modifications | Denied |

The test inventories all public/private base relation grants on the pooled login. This is comprehensive default denial, not full functional migration. Do not grant the pooled role broad table access to make missing workflows pass. The production role declarations remain NOLOGIN and ungranted. The restricted HTTP authentication/signing integration is tested using locally signed synthetic OIDC-compatible tokens. Real IdP UAT, full application operation migration and independent security review remain release gates.

## Physical recovery rehearsal

Backend CI starts a fresh private Docker network and three disposable PostgreSQL 16 instances on the CI host, using only randomly named volumes and synthetic fixtures in lib/synthetic. The primary applies all reviewed schema migrations. A dedicated replication identity creates two independent physical base backups, verified with pg_verifybackup. A standby streams WAL and the primary requires synchronous remote_apply. After committing recovery markers, the rehearsal creates a named recovery point, commits a later marker and archives the WAL segment. It explicitly stops the old primary before promoting the standby, verifies acknowledged markers and schema/role privileges, and commits a new marker on the promoted writer. A third instance restores the second physical backup and archived WAL to the named recovery point; it must include prior markers and exclude later ones. The script records observed failover and recovery durations and marker loss, and deletes only containers/volumes it created. The archive is local, not an encrypted remote backup store. The schema is applied using the reviewed SQL, not an operational migration ledger. The rehearsal does not seed actual learner or school records.

Run only in a disposable CI checkout with generated prisma/migrations, Docker, and KEIC_DISPOSABLE_DB=YES KEIC_HA_REHEARSAL=DISPOSABLE_CI. No existing DB URL is used. The evidence file contains only synthetic counts and durations.

## Deployment and operations prerequisites

Use a dedicated approved private PostgreSQL service with primary and synchronous standby in independent failure domains and a third quorum witness or provider-managed equivalent. Require validated TLS, private endpoints, restrictive network rules, separate secrets and service identities. Use provider-managed or independently tested failover orchestration with quorum, lease fencing, old-primary STONITH/credential isolation and single-writer routing. Never promote simply because a health check timed out. Enforce connection pool draining and new transaction identity validation after failover; never replay an ambiguous write without an application idempotency key.

Configure encrypted durable offsite base backups and continuous WAL archiving, monitored retention/replication lag/archive failures, independently controlled backup access and tested restore into a separate isolated recovery environment. Backup retention, restore point objectives and service availability objectives require actual government data-owner approval. Rehearse network partition, failure-domain loss, stale-primary rejoin using rewind/rebuild, failback, signer/key recovery and pool reconnect under representative authenticated load. Local explicit stop/promote is not distributed fencing; same-host results are not contractual RTO/RPO and do not establish production disaster recovery. No live deployment or authorization is claimed.
