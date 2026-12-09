# E15 — Enterprise application consolidation
E15 extends the E14 verified synthetic baseline (3fe7aa8) without activating production. Retains modular NestJS/React/Prisma MVC-oriented design, selected assignment and purpose, existing workflow services and Tailwind tokens. No live credentials or fixtures in application code.

| Increment | Integrated scope | Remaining acceptance limits |
|---|---|---|
| A | Requirements audit in e15-requirements-audit.md | Formal P0/P1 sign-off remains separate |
| B | Grouped enterprise sidebar, operations centre, directory search | Existing auth and assignment selection retained |
| C | Tier-aware national, regional, county, sub-county and institution operations centre using selected scope | Geographic topology and actual jurisdictions require approved mappings |
| D | Scoped school identity and period-stable offered levels with canonical grade/stage reference; existing indicator drill-through | Current school name, not historical name reconstruction; no learner PII |
| E | Administration summary of permitted bounded registry and configuration | No broad privileged management or production provisioning |
| F | Intake summary and directory links to existing source contracts, Excel/CSV, reconciliation and review | E14 live adapters, large-file orchestration and production evidence storage remain release dependencies |
| G | Versioned report lifecycle summary and links to existing report/forecast/scenario services | No unrestricted national exports |
| H | Scope-checked active/overdue case and task counts; direct institution unread filter | Existing institutional inbox scope unchanged; no external email or national assignment aggregation |
| I | Responsive cards, keyboard Escape navigation, active states, named controls, existing low bandwidth register | Independent WCAG audit pending |
| J | Backend scope regression, navigation unit tests, browser integration coverage, configured CI | CI outcome must be recorded for exact commit; production load/security/UAT pending |

The centre never infers authorisation from an institution identifier. The identity route requires registry:read under the exact selected assignment and its root, then reuses period-aware sectionScope. It returns only synthetic registry metadata and stable offered levels. Existing indicator queries, approval gates, exports and mutation APIs remain authoritative. No scope expansion for TSC or geographic staff. Counts are not national totals unless the authorised query explicitly represents national scope; bounded registers are labelled. E14 safety gates are not relaxed.
