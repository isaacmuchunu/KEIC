-- Additive E18 synthetic migration; previous migration bytes remain untouched.
CREATE TABLE "InclusionFact" (
 "factId" TEXT NOT NULL,
 "level" "Level" NOT NULL,
 "gradeCode" TEXT NOT NULL,
 "provisionMode" TEXT NOT NULL,
 "enrolled" INTEGER NOT NULL,
 "supportRequired" INTEGER NOT NULL,
 "supportPlanned" INTEGER NOT NULL,
 "supportReceived" INTEGER NOT NULL,
 CONSTRAINT "InclusionFact_pkey" PRIMARY KEY ("factId")
);
ALTER TABLE "InclusionFact" ADD CONSTRAINT "InclusionFact_factId_fkey" FOREIGN KEY ("factId") REFERENCES "FactRevision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InclusionFact" ADD CONSTRAINT "inclusion_counts" CHECK (enrolled >= 0 AND "supportRequired" >= 0 AND "supportRequired" <= enrolled AND "supportPlanned" >= 0 AND "supportPlanned" <= "supportRequired" AND "supportReceived" >= 0 AND "supportReceived" <= "supportRequired");
ALTER TABLE "InclusionFact" ADD CONSTRAINT "inclusion_category" CHECK ((("level"='SNE' AND "provisionMode"='STAGE_BASED' AND "gradeCode" IN ('SNE_FOUNDATION','SNE_INTERMEDIATE','SNE_PREVOCATIONAL','SNE_VOCATIONAL')) OR ("provisionMode"='MAINSTREAM' AND (("level"='PRE_PRIMARY' AND "gradeCode" IN ('PP1','PP2')) OR ("level"='PRIMARY' AND "gradeCode" IN ('G1','G2','G3','G4','G5','G6')) OR ("level"='JUNIOR' AND "gradeCode" IN ('G7','G8','G9')) OR ("level"='SENIOR' AND "gradeCode" IN ('G10','G11','G12'))))));
CREATE TRIGGER keic_inclusion_immutable BEFORE UPDATE OR DELETE ON "InclusionFact" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();

CREATE TABLE "InclusionAccessFact" (
 "factId" TEXT NOT NULL,
 "categoryCode" TEXT NOT NULL,
 "required" INTEGER NOT NULL,
 "assessed" INTEGER NOT NULL,
 "accessible" INTEGER NOT NULL,
 CONSTRAINT "InclusionAccessFact_pkey" PRIMARY KEY ("factId")
);
ALTER TABLE "InclusionAccessFact" ADD CONSTRAINT "InclusionAccessFact_factId_fkey" FOREIGN KEY ("factId") REFERENCES "FactRevision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InclusionAccessFact" ADD CONSTRAINT "inclusionAccess_counts" CHECK (required >= 0 AND assessed >= 0 AND accessible >= 0 AND accessible <= assessed AND assessed <= required);
ALTER TABLE "InclusionAccessFact" ADD CONSTRAINT "inclusionAccess_category" CHECK ("categoryCode" IN ('ENTRANCE','ROUTE','CLASSROOM','SANITATION','EMERGENCY_EGRESS'));
CREATE TRIGGER keic_inclusionaccess_immutable BEFORE UPDATE OR DELETE ON "InclusionAccessFact" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();

CREATE TABLE "InclusionDeviceFact" (
 "factId" TEXT NOT NULL,
 "categoryCode" TEXT NOT NULL,
 "required" INTEGER NOT NULL,
 "available" INTEGER NOT NULL,
 "functional" INTEGER NOT NULL,
 CONSTRAINT "InclusionDeviceFact_pkey" PRIMARY KEY ("factId")
);
ALTER TABLE "InclusionDeviceFact" ADD CONSTRAINT "InclusionDeviceFact_factId_fkey" FOREIGN KEY ("factId") REFERENCES "FactRevision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InclusionDeviceFact" ADD CONSTRAINT "inclusionDevice_counts" CHECK (required >= 0 AND available >= 0 AND functional >= 0 AND functional <= available);
ALTER TABLE "InclusionDeviceFact" ADD CONSTRAINT "inclusionDevice_category" CHECK ("categoryCode" IN ('MOBILITY','VISION','HEARING','COMMUNICATION','ADAPTIVE_LEARNING'));
CREATE TRIGGER keic_inclusiondevice_immutable BEFORE UPDATE OR DELETE ON "InclusionDeviceFact" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();

CREATE TABLE "InclusionStaffFact" (
 "factId" TEXT NOT NULL,
 "categoryCode" TEXT NOT NULL,
 "required" INTEGER NOT NULL,
 "deployed" INTEGER NOT NULL,
 CONSTRAINT "InclusionStaffFact_pkey" PRIMARY KEY ("factId")
);
ALTER TABLE "InclusionStaffFact" ADD CONSTRAINT "InclusionStaffFact_factId_fkey" FOREIGN KEY ("factId") REFERENCES "FactRevision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InclusionStaffFact" ADD CONSTRAINT "inclusionStaff_counts" CHECK (required >= 0 AND deployed >= 0);
ALTER TABLE "InclusionStaffFact" ADD CONSTRAINT "inclusionStaff_category" CHECK ("categoryCode" IN ('SPECIALIST_TEACHER','LEARNER_SUPPORT','COMMUNICATION_SUPPORT'));
CREATE TRIGGER keic_inclusionstaff_immutable BEFORE UPDATE OR DELETE ON "InclusionStaffFact" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
