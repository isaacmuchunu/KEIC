# Release assurance remediation and independent assessment plan

Baseline: E24 source merged on main at 2120264. This increment is engineering evidence, not an independent assessment or authorization.

## Database isolation and scalability

- The running disposable stack still uses an owner role. The privilege inventory reports the current connection's effective role flags, table ownership, RLS and effective privileges for each public table. Owner/bypass and unreviewed readable tables are release blockers.
- A separate NOLOGIN test role has read privileges on exactly ImportBatch, RawImportRecord and ValidationIssue. CI exercises unset/other actor denial, own-batch visibility, denial of writes and unrelated table reads. The test role is not a deployable service role. Session actor context remains trusted application input; a compromised SQL session can set it. It does not establish domain/organization/geographic isolation on the rest of the schema.
- Two additive indexes support actor-scoped intake and reverse publication-entry joins. Logical restore now compares index definitions as well as row and schema controls.
- The scale rehearsal uses temporary simplified tables (50,000 synthetic school keys, 500,000 facts and 500,000 publication memberships). Reports warm repeated query measurements before and after indexes; this is not a full-schema/authenticated concurrent workload, not a national capacity result. No production data, no persistent benchmark fixtures.
- Before deployment: independently design separate migration/owner, API, worker, audit and read-only operational roles. Inventory all query paths and grants, implement and validate row-level policies or equivalent scoped database interfaces for every sensitive table; ensure application roles cannot bypass policies, set arbitrary actor context from untrusted callers or access other agency data. Test pool reuse, concurrent writes, revoked grants, historical scope, backup isolation, failure recovery and role separation. Run representative authenticated concurrency and ingest tests in approved staging, with agreed data volumes, SLOs, resource limits and RTO/RPO; retain execution plans and workload details. Production activation stays disabled.

## Security, privacy and accessibility

Independent reviewer must be organizationally separate from implementation authors, with a written authorized scope, approved test environment and explicit rules of engagement. Repository tests are self-assessment only. Proposed assessment areas:
- Threat model and data-flow inventory; identity, MFA, revocation, authorization, API object/function scope and cross-assignment negative tests; upload validation, parser isolation, dependency and image provenance, secrets, HTTP controls, log redaction and incident response.
- Privacy assessment with data owners and designated privacy officer: data inventory, purpose and minimization, lawful authority, retention and deletion, small cells and complementary suppression, cross-release differencing and inference, data-sharing agreements, audit access and residual risk. Existing module-specific thresholds are illustrative, not approved disclosure rules.
- Accessibility: independent review of all supported screens and document exports, keyboard order, visible focus, screen-reader names and status, contrast, zoom/reflow, chart alternatives, error recovery and mobile navigation. Automated keyboard tests cover only the specific fixture paths. The target accessibility standard and conformance level must be agreed before testing.
- For each issue record severity, affected release, reproduction on approved synthetic inputs, owner, mitigation, retest result and independently accepted residual risk. Never publish sensitive findings in this public repository.

## Government UAT and authorization

The companion UAT register is an unexecuted template. Keep completed records in an approved private evidence store. Add approved test environment ID and exact release digest to the evidence package; record actual reviewer, date, outcome and evidence hash per case. No real learner data in this repository. All required cases must be executed and passed or explicitly dispositioned by the authorized acceptance body before a release recommendation. Failed cases require remediation and retest. The template includes roles and workflows, not official appointments or test results.

Proposed acceptance participants: designated education business owner, relevant stakeholder data owners, ICT operations, independent security assessor, designated privacy officer, accessibility reviewer and authorized deployment decision maker. Obtain written appointment and authority; do not infer approval from a developer or school-level demonstration. Use the existing E24 signed gate-evidence verifier for approved artifacts and independent trust store. It never enables production. Record decision, conditions, date and release/environment scope through the authorized government process. No fabricated reviewer, signatures, approvals or evidence.

## Commands and artifacts

Backend CI publishes synthetic-database-assurance (privilege inventory and scale rehearsal) and synthetic-recovery-evidence (row/schema/index restore comparison). Frontend CI executes mobile focus and skip-link checks. Stack CI checks security headers and denied response shape. These results are engineering inputs to the independent reviewers, not a substitute for their work.
