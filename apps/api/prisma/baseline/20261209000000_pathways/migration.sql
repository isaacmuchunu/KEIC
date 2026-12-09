-- Additive E17 migration. The reviewed initial migration remains unchanged.
CREATE TABLE "SeniorCombinationReference" (
 "id" TEXT NOT NULL,
 "curriculumId" TEXT NOT NULL,
 "pathwayCode" TEXT NOT NULL,
 "code" TEXT NOT NULL,
 "track" TEXT NOT NULL,
 "subjectCodes" TEXT[],
 "sourceRef" TEXT NOT NULL,
 CONSTRAINT "SeniorCombinationReference_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SeniorCombinationReference_curriculumId_code_key" ON "SeniorCombinationReference"("curriculumId","code");
ALTER TABLE "SeniorCombinationReference" ADD CONSTRAINT "SeniorCombinationReference_curriculumId_pathwayCode_fkey" FOREIGN KEY ("curriculumId","pathwayCode") REFERENCES "SeniorPathwayReference"("curriculumId","code") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SeniorCombinationReference" ADD CONSTRAINT "combination_subjects" CHECK (COALESCE(cardinality("subjectCodes"),0)=3 AND array_position("subjectCodes",NULL) IS NULL AND "subjectCodes"[1]<>"subjectCodes"[2] AND "subjectCodes"[1]<>"subjectCodes"[3] AND "subjectCodes"[2]<>"subjectCodes"[3]);
CREATE TABLE "PathwayFact" (
 "factId" TEXT NOT NULL,
 "recordType" TEXT NOT NULL,
 "gradeCode" TEXT NOT NULL,
 "pathwayCode" TEXT NOT NULL,
 "combinationCode" TEXT NOT NULL,
 "demand" INTEGER,
 "confirmed" INTEGER,
 "unresolved" INTEGER,
 "capacity" INTEGER,
 "enrolled" INTEGER,
 "teacherRequired" INTEGER,
 "teacherDeployed" INTEGER,
 "roomRequired" INTEGER,
 "roomReady" INTEGER,
 CONSTRAINT "PathwayFact_pkey" PRIMARY KEY ("factId")
);
ALTER TABLE "PathwayFact" ADD CONSTRAINT "PathwayFact_factId_fkey" FOREIGN KEY ("factId") REFERENCES "FactRevision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PathwayFact" ADD CONSTRAINT "pathway_record_type" CHECK ("recordType" IN ('DEMAND','OFFER'));
ALTER TABLE "PathwayFact" ADD CONSTRAINT "pathway_grade" CHECK (("recordType"='DEMAND' AND "gradeCode"='G9') OR ("recordType"='OFFER' AND "gradeCode" IN ('G10','G11','G12')));
ALTER TABLE "PathwayFact" ADD CONSTRAINT "pathway_demand_cells" CHECK (CASE WHEN "recordType"='DEMAND' THEN num_nonnulls(demand,confirmed,unresolved)=3 AND demand>=0 AND confirmed>=0 AND unresolved>=0 AND confirmed::bigint+unresolved::bigint<=demand AND num_nonnulls(capacity,enrolled,"teacherRequired","teacherDeployed","roomRequired","roomReady")=0 ELSE num_nonnulls(demand,confirmed,unresolved)=0 END);
ALTER TABLE "PathwayFact" ADD CONSTRAINT "pathway_offer_cells" CHECK (CASE WHEN "recordType"='OFFER' THEN num_nonnulls(capacity,enrolled)=2 AND capacity>=0 AND enrolled>=0 ELSE num_nonnulls(capacity,enrolled)=0 END);
ALTER TABLE "PathwayFact" ADD CONSTRAINT "pathway_teacher_pair" CHECK (num_nonnulls("teacherRequired","teacherDeployed")=0 OR (num_nonnulls("teacherRequired","teacherDeployed")=2 AND "teacherRequired">=0 AND "teacherDeployed">=0));
ALTER TABLE "PathwayFact" ADD CONSTRAINT "pathway_room_pair" CHECK (num_nonnulls("roomRequired","roomReady")=0 OR (num_nonnulls("roomRequired","roomReady")=2 AND "roomRequired">=0 AND "roomReady">=0));
CREATE TRIGGER keic_pathway_fact_immutable BEFORE UPDATE OR DELETE ON "PathwayFact" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
CREATE TRIGGER keic_combination_immutable BEFORE UPDATE OR DELETE ON "SeniorCombinationReference" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
