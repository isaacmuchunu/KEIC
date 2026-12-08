# Access and threat model

Default deny. One complete effective assignment must satisfy actor, agency, permission, resource scope, domain, purpose, sensitivity and time; do not combine partial grants into a new entitlement. Institutional access checks actual institution IDs, not just shared subcounty. Historical reads require a documented historical access policy in addition to historical membership. Separate MoE and TSC jurisdiction schemes; crosswalks do not confer rights.

MoE roles: Cabinet Secretary, PS Basic Education, DG/directors, analysts, RDE, CDE, SCDE and officers. TSC roles: Secretary/CEO, commissioners, directors, regional/county/subcounty and curriculum support officers. Others: county ECDE, QASO, heads, ICT, KNEC, KICD, county education board, stewards, security admins, auditors, model reviewers, researchers and public. Titles are personas only; approved role assignments and mandate policies required. Public reads separately approved aggregates. Administrators do not inherently have data-reading authority.

Authorization pseudocode:
1. Verify OIDC token; resolve active principal by issuer+subject.
2. Resolve requested operation and resource classification from trusted server data.
3. Load active assignments and agency policy; find a complete matching entitlement.
4. Resolve authorised scope, including institution-specific constraints; intersect with requested filters.
5. For approval, require explicit authority covering category, limits and proposal version; enforce separation of duties.
6. Enforce DB policy using transaction-local trusted context or scoped repository plus independently enforced DB roles/RLS where provider supports it. Fail closed if required controls unavailable.
7. Log safe decision metadata; no secrets, tokens or protected raw data.

Threats: horizontal IDOR, cross-agency privilege escalation, stale grants, overbroad cache keys, CSV injection, malicious imports, lineage tampering, duplicate approvals, small-cohort inference, abusive export, credential leakage. Controls: deny tests, scoped queries, grant expiry/revocation, bounded import parsing, immutable source hashes, transactional state/version checks, disclosure policies, export gate, secret scanning and separate runtime/migration DB roles.

Production gates: approved DPIA, lawful purpose, source agreements, MFA validation, data retention and deletion policies, tested backup/restore, independent penetration test, zero unresolved critical findings. RLS feasibility is a blocker to production, not a reason to silently omit database-layer controls.
