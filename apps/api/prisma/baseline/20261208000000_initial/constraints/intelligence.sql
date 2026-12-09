-- Append to reviewed generated migration. Not applied automatically.
ALTER TABLE "SourceContract" ADD CHECK ("version" > 0 AND ("validUntil" IS NULL OR "validUntil" > "validFrom"));
ALTER TABLE "DataSource" ADD CHECK ("refreshHours" IS NULL OR "refreshHours" > 0);
ALTER TABLE "RawImportRecord" ADD CHECK ("rowNumber" > 0);
ALTER TABLE "FactRevision" ADD CHECK ("revision" > 0 AND ("supersedesId" IS NULL OR "supersedesId" <> id));
ALTER TABLE "CorrectionRequest" ADD CHECK (num_nonnulls("issueId","factId") >= 1);
ALTER TABLE "EnrolmentFact" ADD CHECK (count >= 0);
ALTER TABLE "AttendanceFact" ADD CHECK ("attendedDays" >= 0 AND "expectedDays" >= "attendedDays");
ALTER TABLE "TransitionFact" ADD CHECK (eligible >= 0 AND confirmed >= 0 AND unresolved >= 0 AND confirmed::bigint + unresolved::bigint <= eligible);
ALTER TABLE "WorkforceFact" ADD CHECK (deployed >= 0 AND required >= 0 AND "measureUnit" IN ('HEADCOUNT','FTE'));
ALTER TABLE "CompetencyFact" ADD CHECK (attained >= 0 AND assessed >= attained);
ALTER TABLE "FacilityFact" ADD CHECK (usable >= 0 AND total >= usable AND (capacity IS NULL OR capacity >= 0) AND (occupancy IS NULL OR occupancy >= 0));
ALTER TABLE "ICTAssetFact" ADD CHECK (operational >= 0 AND faulty >= 0 AND operational::bigint + faulty::bigint <= inventory);
ALTER TABLE "ConnectivityFact" ADD CHECK (("bandwidthMbps" IS NULL OR "bandwidthMbps" >= 0) AND ("availableMinutes" IS NULL OR "availableMinutes" >= 0) AND ("observedMinutes" IS NULL OR "observedMinutes" >= 0) AND ("availableMinutes" IS NULL OR "observedMinutes" IS NOT NULL AND "availableMinutes" <= "observedMinutes"));
ALTER TABLE "IndicatorDefinition" ADD CHECK ("version" > 0 AND ("minCoverage" IS NULL OR "minCoverage" BETWEEN 0 AND 100) AND ("minCohort" IS NULL OR "minCohort" > 0) AND ("effectiveUntil" IS NULL OR "effectiveUntil" > "effectiveFrom"));
ALTER TABLE "AnalyticalSnapshot" ADD CHECK ("reportingCount" >= 0 AND "expectedCount" >= "reportingCount" AND (NOT suppressed OR (value IS NULL AND numerator IS NULL AND denominator IS NULL)));
-- Cross-table domain/type, history continuity, publication state and lineage consistency
-- must be enforced by transactional services and reviewed DB triggers before pilot.

-- Materialised analytical snapshots and their existing lineage cannot be rewritten.
CREATE TRIGGER keic_analytical_snapshot_immutable BEFORE UPDATE OR DELETE ON "AnalyticalSnapshot" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
CREATE TRIGGER keic_analytical_lineage_immutable BEFORE UPDATE OR DELETE ON "AnalyticalLineage" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
