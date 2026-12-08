# Logical database design — proposed, not a migration

## ERD
```mermaid
erDiagram
  ORGANISATION ||--o{ ROLE_ASSIGNMENT : grants
  PRINCIPAL ||--o{ ROLE_ASSIGNMENT : holds
  ROLE ||--o{ ROLE_PERMISSION : contains
  ROLE ||--o{ ROLE_ASSIGNMENT : specifies
  ROLE_ASSIGNMENT ||--o{ DOMAIN_ENTITLEMENT : limits
  JURISDICTION ||--o{ ROLE_ASSIGNMENT : scopes
  JURISDICTION ||--o{ JURISDICTION_RELATIONSHIP : child
  JURISDICTION ||--o{ GEOMETRY_VERSION : maps
  JURISDICTION ||--o{ CROSSWALK : relates
  INSTITUTION ||--o{ INSTITUTION_IDENTIFIER : identifies
  INSTITUTION ||--o{ INSTITUTION_LEVEL : offers
  INSTITUTION ||--o{ MEMBERSHIP : has
  JURISDICTION ||--o{ MEMBERSHIP : contains
  SOURCE ||--o{ IMPORT_BATCH : provides
  IMPORT_BATCH ||--o{ SOURCE_SNAPSHOT : produces
  SOURCE_SNAPSHOT ||--o{ FACT_REVISION : traces
  INSTITUTION ||--o{ FACT_REVISION : reports
  ACADEMIC_PERIOD ||--o{ FACT_REVISION : dates
  FACT_REVISION ||--o{ VALIDATION_ISSUE : reviewed
  INDICATOR_DEFINITION ||--o{ INDICATOR_SNAPSHOT : defines
  INDICATOR_SNAPSHOT ||--o{ INDICATOR_LINEAGE : cites
  FACT_REVISION ||--o{ INDICATOR_LINEAGE : supports
  RULE_VERSION ||--o{ RULE_EVALUATION : executes
  INDICATOR_SNAPSHOT ||--o{ RULE_EVALUATION : input
  ALERT_CASE ||--o{ RULE_EVALUATION : evidence
  ALERT_CASE ||--o{ INTERVENTION : motivates
  INTERVENTION ||--o{ INTERVENTION_VERSION : revises
  INTERVENTION_VERSION ||--o{ APPROVAL : receives
  INTERVENTION ||--o{ MILESTONE : tracks
  INTERVENTION ||--o{ OUTCOME_VERIFICATION : measures
```

## Data dictionary and constraints
All IDs UUID unless stable external code explicitly specified. Timestamps UTC; academic reporting dates interpreted in Africa/Nairobi. Effective intervals half-open [from,to); reject end <= start. FK delete restrict for evidence/history. Use migrations for SQL constraints Prisma cannot express. Source identifiers unique by source system and applicable effective interval, not by school name.

| Entity | Core columns / invariant |
|---|---|
| Organisation | id, code unique, type, name, status |
| Principal | id, issuer, subject, active; unique(issuer,subject) |
| Role / Permission | stable code, version, agency policy; explicit role-permission mapping |
| RoleAssignment | principal, role, organisation, jurisdiction or institution, validFrom/To, grantor; explicit domain/purpose/sensitivity entitlements tied to same assignment |
| Delegation | delegator assignment, delegate, scope subset, expiry, revocation; cannot broaden authority |
| ApprovalAuthority | assignment, intervention category, geography, permitted action and limits, valid interval |
| Jurisdiction | stable code, kind, status; national/region/county/education subcounty; no geometry-derived rights |
| JurisdictionRelationship | parent, child, authority scheme, interval; no cycles or overlapping primary parents within scheme |
| GeometryVersion | jurisdiction, source, checksum, version, validation, proxy status, GeoJSON or spatial reference |
| Crosswalk | education jurisdiction, administrative boundary version, method, confidence, approval, interval |
| Institution | stable ID, status, canonical name; no unique name assumption |
| InstitutionIdentifier | institution, source, external code, interval |
| InstitutionLevel | institution, education level, interval; supports combined primary/junior schools |
| Membership | institution, jurisdiction, scheme, interval; one primary membership per scheme and instant |
| AcademicPeriod | code, year, term, start/end, curriculum version; reject incompatible comparisons |
| Source | code, owner, allowed purposes, sensitivity, precedence policy, refresh expectation |
| ImportBatch | source, artifact hash, idempotency key, schema version, state, actor; unique source+key |
| SourceSnapshot | batch, source ref, observed/imported time, validation and publication status, synthetic flag |
| FactRevision | logical fact key, revision, institution, period, dimension key, snapshot, supersedes, recordedAt, status; unique key+revision |
| ValidationIssue | batch/row, rule version, reason, severity, status, reviewer, decision |
| IndicatorDefinition | code, version, formula, unit, grain, dimensions, source precedence, privacy and coverage gates |
| IndicatorSnapshot | definition, period, scope, dimensions, publication version, numerator, denominator, value, coverage, quality |
| IndicatorLineage | indicator snapshot, fact revision, transformation version |
| RuleVersion | family, version, approved threshold, comparison, quality gates, severity, effective interval |
| RuleEvaluation | rule, indicator snapshot, result, evaluation timestamp, case; unique rule+input |
| AlertCase | condition fingerprint, scope, state, owner, severity; one active case per fingerprint |
| Intervention | case, scope, status, owner, deadline, concurrency version |
| InterventionVersion | proposal, rationale, expected outcome, baseline, author, version |
| Approval | exact proposal version, authority, actor, decision, reason, timestamp |
| Milestone / Evidence | intervention, owner, due date, status, artifact hash and access classification |
| OutcomeVerification | baseline and followup indicator IDs, verifier, conclusion, limitations |
| AuditEvent | actor, action, target, policy decision, request ID, timestamp, safe metadata; append-only application role |
| OutboxEvent | event ID, aggregate, payload schema, created time, lease, retry state |

## Domain fact grains
Physical typed tables per domain reference a common revision header; not an unrestricted EAV store. Enrolment: institution+level+grade+sex+period. Attendance: institution+grade+period with expected/attended learner-days. Transition: origin cohort+destination level+period+reconciliation status. Workforce: institution+period+staff category/learning area; separate headcount and FTE to prevent duplicate specialisation totals. Competency: assessment instrument/version+cohort+learning area+competency+period. Facility: institution+asset type+period with total/usable/capacity. ICT: institution+asset category+period with inventory/operational/fault counts; connectivity separate. Nonnegative counts, compatible units; numerator <= denominator only for bounded proportion metrics, not staffing coverage or capacity utilisation.

## Publication and history
Keep raw source artifact immutable under controlled retention; correction inserts a new revision with supersedes pointer. Atomic publication selects one current revision per logical fact key and source precedence policy. Retain historical as-of queries via publication versions. No aggregation of multiple revisions or overlapping subtotal/grade grains. Apply disclosure controls and complementary suppression to prevent inference. No learner-identifiable facts in MVP.

## Implementation order
Identity/reference tables → geographic and school history → sources/batches/revisions → five typed fact families → indicator snapshots/lineage → rules/cases → interventions/audit/outbox. Migration review, FK/unique/check constraints, negative tests and clean-database replay required. Initial nine-model scaffold must be replaced incrementally, not assumed equivalent to this model.
