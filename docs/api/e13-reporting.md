# E13-B — Versioned reporting (FR-017, FR-036)

Synthetic development only. Requires KEIC_DISPOSABLE_DB=YES, KEIC_SYNTHETIC_IMPORTS=true, KEIC_SYNTHETIC_PUBLICATION=true, KEIC_SYNTHETIC_REPORTS=true and non-production. Reports are internal synthetic outputs, never official releases.

## API and access
Under /api/v1/workspace/:assignmentId/reports:
- GET / — latest 100 saved report versions for exact selected organisation/root/period/domain/purpose.
- POST / — save immutable indicator brief or detailed register with latest publication, metric and dimensions; optional predecessor.
- GET /:reportId — metadata, eligible preview, permitted decisions and decision history.
- POST /:reportId/actions — submit, approve, reject, publish; expectedVersion and rationale required.
- GET /:reportId/download — format PDF, XLSX or CSV; published report and explicit report:export permission required.

Every endpoint requires report:read and the corresponding indicator read permission on the same active assignment. Geographic and institutional scope is resolved in the same transaction. report:draft authors may submit, independent report:approve officers approve/reject, and report:publish officers (not the author) publish internally; an approver may also publish if explicitly granted both permissions. No external publishing or automatic decisions. Report successors from rejected/published versions keep family, root, period, metric, dimensions and template. Titles can change; the predecessor remains immutable. One successor per version.

## Quality and lineage
Create, submit, approve, publish and download recompute scoped analytics against the exact latest synthetic publication. Withhold if missing, partial, suppressed, unmapped, stale, future-dated or ineligible source data. Every returned geographic group must be available; institution reporting completeness is not cell completeness. Freshness gate conservatively checks the entire scoped domain publication (not just the selected indicator's contributing rows). Canonical SHA-256 covers frozen aggregate context, values and a hash of eligible publication fact IDs. No raw fact IDs in report output. Revalidation requires the same digest. Stale versions retain metadata/decision history, but not content previews or downloads. Report content and event history immutable via disposable PostgreSQL constraints; approval records audit assignment and actor.

## Formats
- PDF: bounded A4 paginated navy/teal table, repeated header, synthetic watermark label, report ID/revision, publication and source context; ASCII-compatible built-in Helvetica, not a full Unicode typesetting engine.
- XLSX: valid OOXML ZIP with Report context and Indicators sheets, frozen headings, text-safe cells, numeric values when representable within 15 significant digits, exact text otherwise; no macros, formulas or external links.
- CSV: explicit text escaping, exact decimals retained as text; includes metadata columns.
- Server produces the bytes and SHA-256; client verifies bytes via Web Crypto before saving. No external fonts, assets or third-party rendering services. Existing E12 draft CSV remains separate and explicitly synthetic.
- Bounded to 5001 output rows and 10,000 scoped facts. No official letterhead, signatures, approved report templates, scheduled delivery, public distribution or production RLS certification. The dependency-free renderers are deliberately limited; visual/Unicode and large-scale interoperability acceptance remains open.

## Verification
Unit format and digest checks, disposable PostgreSQL lifecycle/quality checks, browser confirmation and hash verification tests. Check final CI on current head; prior backend build exposed a UUID type inference issue fixed in f317290. E13-A QA SQL delimiter repair included. E12 formal P0 sign-off remains outstanding.
