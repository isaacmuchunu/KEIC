-- Additive versioned synthetic curriculum prerequisite reference.
CREATE TABLE "CompetencyGraphReference" (
 "id" TEXT NOT NULL,
 "curriculumId" TEXT NOT NULL,
 "gradeCode" TEXT NOT NULL,
 "learningAreaCode" TEXT NOT NULL,
 "assessmentCode" TEXT NOT NULL,
 "instrumentVersion" TEXT NOT NULL,
 "version" INTEGER NOT NULL,
 "sourceRef" TEXT NOT NULL,
 "graph" JSONB NOT NULL,
 "synthetic" BOOLEAN NOT NULL DEFAULT true,
 CONSTRAINT "CompetencyGraphReference_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CompetencyGraphReference_scope_version_key" ON "CompetencyGraphReference"("curriculumId","gradeCode","learningAreaCode","assessmentCode","instrumentVersion","version");
ALTER TABLE "CompetencyGraphReference" ADD CONSTRAINT "CompetencyGraphReference_curriculumId_fkey" FOREIGN KEY ("curriculumId") REFERENCES "CurriculumVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CompetencyGraphReference" ADD CONSTRAINT "competency_graph_valid" CHECK ("version">0 AND "synthetic" AND jsonb_typeof("graph")='object' AND length("sourceRef")>0);
CREATE TRIGGER keic_competency_graph_immutable BEFORE UPDATE OR DELETE ON "CompetencyGraphReference" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
