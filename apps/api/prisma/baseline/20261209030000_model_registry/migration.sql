-- Additive E23 governed model lifecycle; original evaluation history is unchanged.
CREATE TABLE "GovernedModelVersion" (
 "id" TEXT NOT NULL,
 "evaluationId" TEXT NOT NULL,
 "familyKey" TEXT NOT NULL,
 "release" INTEGER NOT NULL,
 "authorId" TEXT NOT NULL,
 "requestId" TEXT NOT NULL,
 "card" JSONB NOT NULL,
 "cardDigest" TEXT NOT NULL,
 "state" TEXT NOT NULL DEFAULT 'DRAFT',
 "revision" INTEGER NOT NULL DEFAULT 0,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "GovernedModelVersion_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "GovernedModelVersion_evaluationId_key" ON "GovernedModelVersion"("evaluationId");
CREATE UNIQUE INDEX "GovernedModelVersion_familyKey_release_key" ON "GovernedModelVersion"("familyKey","release");
CREATE UNIQUE INDEX "GovernedModelVersion_authorId_requestId_key" ON "GovernedModelVersion"("authorId","requestId");
ALTER TABLE "GovernedModelVersion" ADD FOREIGN KEY ("evaluationId") REFERENCES "ModelEvaluation"(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GovernedModelVersion" ADD FOREIGN KEY ("authorId") REFERENCES "Principal"(id) ON DELETE RESTRICT;
ALTER TABLE "GovernedModelVersion" ADD CONSTRAINT "governed_model_card" CHECK ("familyKey" ~ '^[a-f0-9]{64}$' AND "cardDigest" ~ '^[a-f0-9]{64}$' AND release>0 AND jsonb_typeof(card)='object');
ALTER TABLE "GovernedModelVersion" ADD CONSTRAINT "governed_model_state" CHECK ((state='DRAFT' AND revision=0) OR (state IN ('APPROVED','REJECTED') AND revision=1) OR (state='SUSPENDED' AND revision=2) OR (state='RETIRED' AND revision IN (2,3)));
CREATE FUNCTION keic_governed_model_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Governed model version cannot be deleted'; END IF;
 IF (to_jsonb(NEW)-'state'-'revision')<>(to_jsonb(OLD)-'state'-'revision') OR NEW.revision<>OLD.revision+1 THEN RAISE EXCEPTION 'Immutable model card'; END IF;
 IF NOT ((OLD.state='DRAFT' AND NEW.state IN ('APPROVED','REJECTED')) OR (OLD.state='APPROVED' AND NEW.state IN ('SUSPENDED','RETIRED')) OR (OLD.state='SUSPENDED' AND NEW.state='RETIRED')) THEN RAISE EXCEPTION 'Invalid model version transition'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER keic_governed_model_guard BEFORE UPDATE OR DELETE ON "GovernedModelVersion" FOR EACH ROW EXECUTE FUNCTION keic_governed_model_guard();
CREATE TABLE "GovernedModelEvent" (
 "id" TEXT NOT NULL,
 "modelId" TEXT NOT NULL,
 "sequence" INTEGER NOT NULL,
 "actorId" TEXT NOT NULL,
 "assignmentId" TEXT NOT NULL,
 "action" TEXT NOT NULL,
 "rationale" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "GovernedModelEvent_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "GovernedModelEvent_modelId_sequence_key" ON "GovernedModelEvent"("modelId","sequence");
ALTER TABLE "GovernedModelEvent" ADD FOREIGN KEY ("modelId") REFERENCES "GovernedModelVersion"(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GovernedModelEvent" ADD FOREIGN KEY ("actorId") REFERENCES "Principal"(id) ON DELETE RESTRICT;
ALTER TABLE "GovernedModelEvent" ADD FOREIGN KEY ("assignmentId") REFERENCES "RoleAssignment"(id) ON DELETE RESTRICT;
ALTER TABLE "GovernedModelEvent" ADD CONSTRAINT "governed_model_event" CHECK (sequence >= 1 AND sequence <= 3 AND action IN ('approve','reject','suspend','retire') AND length(trim(rationale))>=5);
CREATE TRIGGER keic_governed_model_event_immutable BEFORE UPDATE OR DELETE ON "GovernedModelEvent" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
CREATE TABLE "GovernedModelCheck" (
 "id" TEXT NOT NULL,
 "modelId" TEXT NOT NULL,
 "actorId" TEXT NOT NULL,
 "assignmentId" TEXT NOT NULL,
 "modelRevision" INTEGER NOT NULL,
 "publicationVersion" INTEGER NOT NULL,
 "status" TEXT NOT NULL,
 "evidence" JSONB NOT NULL,
 "evidenceDigest" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "GovernedModelCheck_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "GovernedModelCheck_modelId_createdAt_idx" ON "GovernedModelCheck"("modelId","createdAt");
ALTER TABLE "GovernedModelCheck" ADD FOREIGN KEY ("modelId") REFERENCES "GovernedModelVersion"(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GovernedModelCheck" ADD FOREIGN KEY ("actorId") REFERENCES "Principal"(id) ON DELETE RESTRICT;
ALTER TABLE "GovernedModelCheck" ADD FOREIGN KEY ("assignmentId") REFERENCES "RoleAssignment"(id) ON DELETE RESTRICT;
ALTER TABLE "GovernedModelCheck" ADD FOREIGN KEY ("publicationVersion") REFERENCES "DataPublication"(version) ON DELETE RESTRICT;
ALTER TABLE "GovernedModelCheck" ADD CONSTRAINT "governed_model_check" CHECK ("modelRevision" >= 0 AND "modelRevision" <= 3 AND status IN ('CURRENT','REVIEW_REQUIRED','UNAVAILABLE','INACTIVE') AND "evidenceDigest" ~ '^[a-f0-9]{64}$' AND jsonb_typeof(evidence)='object');
CREATE TRIGGER keic_governed_model_check_immutable BEFORE UPDATE OR DELETE ON "GovernedModelCheck" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
