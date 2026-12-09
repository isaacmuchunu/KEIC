# E12 — Frontend integration and P0 acceptance

Status: synthetic implementation complete for the listed workspaces; release acceptance remains open. This is not an official government deployment, live-data certification, or production sign-off.

## Implementation and verified checkpoints

| Capability | Commit | Backend / frontend CI |
|---|---|---|
| Intervention execution baseline | 090a233 | Passed |
| Independent outcome verification, close, return for work, reopen | d6288ba | 48247742360 / 48247742298 passed |
| Assignment-scoped batch intake, validation, correction, publication | 3015b28 | 48247967593 / 48247967625 passed |
| Data-governance React workspace | 653e4bc | 48248188726 / 48248188664 passed |
| Versioned rule administration and inbox | 9ecb89c | 48248526678 / 48248526441 passed |
| Registry, curriculum/source inspection, grants/revocation and personal activity | 397022b | 48249018174 / 48249018273 passed |
| Geometry-free register, lazy map loading and descriptive period comparison | dfe88a4 | 48249611867 / 48249611881 passed |
| Explicit permission and quality-gated synthetic CSV export | c0755642 | 48249748289 / 48249748267 passed |
| Outcome and geometry-free integration regressions | c26ae8c | 48250424440 / 48250424453 passed |
| Governance acceptance integration and bandwidth browser test | a213608 | Check latest CI |
| Dashboard filter component extraction | fb98aee | Check latest CI |

## Acceptance matrix

- Scoped dashboard: national, county, subcounty, institution, workforce-only synthetic TSC; geographic drill-down cannot widen selected assignment. Backend PostgreSQL tests and intercepted-HTTP browser tests.
- Access states: no silent fallback on denied requests; stale responses discarded on filter changes; explicit assignment-bound reads and writes.
- Data governance: CSV contract intake, idempotency, validation/quarantine, independent approval, correction and atomic publication; bounded registers and source inspection. No personal data or live connectors.
- Risk: rule version lifecycle, case actions and scoped notifications. No automated operational decisions.
- Intervention: evidence-linked recommendation, proposal/revision, independent decisions, tasks, execution, declared artifact evidence, completion, independent observational outcome verification and corrective work. Artifact hashes are declared, not byte-verified.
- Administration: registry and reference views, synthetic school/source registration, expiring grants and revocation; approval authority inspection only. Source registration remains disabled until approved configuration. No unrestricted system-wide audit browsing; personal assignment activity only.
- Bandwidth: geometry-free server response, lazy map renderer, bounded lists; period comparison requests at most four periods and makes no causal or matched-cohort claim. No operational load certification.
- Reporting: synthetic CSV with explicit permission, latest publication, complete reporting and fresh sources, and audit record. PDF/XLSX, scheduled reports, predictive modelling and approved external publication are not silently treated as E12 deliverables; see E13.
- UI design: feature components, typed API repositories, shared resource/mutation hooks and Tailwind design tokens. Synthetic browser fixtures under lib/synthetic, not production entry points. External design-skill audit and independent accessibility review not performed.

## P0 sign-off blockers and UAT script

The original E12 acceptance includes security, performance and UAT, not just implementation. Automated tests run in a disposable PostgreSQL environment and a browser with intercepted synthetic API responses. They do not replace stakeholder UAT, real authentication tests or a representative production load test.

1. Provision approved test IdP, role/assignment matrix and least-privilege database runtime roles. Demonstrate actual sign-in, expiry, revocation and negative cross-organisation tests.
2. Approve and import authoritative geographic boundaries and education subcounty crosswalks; demonstrate correct 47-county coverage and historical mapping with named reviewers.
3. Run independent authorised security review, accessibility review and representative constrained-bandwidth/concurrency/load measurements. Agree numerical SLOs before certification. Record remediation and retest evidence.
4. With authorised synthetic test accounts, exercise all five domains, geographic and HOI scopes, TSC restriction, denied requests, batch approval/correction/publication, rule/case lifecycle, intervention decisions and outcomes, admin grant/revoke and export gates. Capture actual participant, date, result, screenshots and defects.
5. Obtain approval for production source contracts, approval authority provisioning policy, comprehensive audit access policy, DPIA, data-sharing agreements, permanent migrations and production RLS. Do not enable live ingestion or authority changes before this approval.
6. Obtain signed P0 acceptance or recorded exceptions. E14 remains a separate pilot go/no-go.

No approval or sign-off is presumed.
