ALTER TABLE "ModelEvaluation" ADD FOREIGN KEY ("organisationId") REFERENCES "Organisation"(id) ON DELETE RESTRICT;
ALTER TABLE "ModelEvaluation" ADD FOREIGN KEY ("periodId") REFERENCES "AcademicPeriod"(id) ON DELETE RESTRICT;
ALTER TABLE "ModelEvaluation" ADD FOREIGN KEY ("authorId") REFERENCES "Principal"(id) ON DELETE RESTRICT;
ALTER TABLE "ModelEvaluation" ADD FOREIGN KEY ("publicationVersion") REFERENCES "DataPublication"(version) ON DELETE RESTRICT;
ALTER TABLE "ModelEvaluation" ADD CHECK (version BETWEEN 0 AND 3 AND "historyYears" BETWEEN 12 AND 16 AND "evidenceDigest" ~ '^[a-f0-9]{64}$');
ALTER TABLE "ModelEvaluationEvent" ADD FOREIGN KEY ("actorId") REFERENCES "Principal"(id) ON DELETE RESTRICT;
ALTER TABLE "ModelEvaluationEvent" ADD FOREIGN KEY ("assignmentId") REFERENCES "RoleAssignment"(id) ON DELETE RESTRICT;
ALTER TABLE "ModelEvaluationEvent" ADD CHECK (sequence BETWEEN 1 AND 3 AND action IN ('submit','approve','reject','suspend') AND length(trim(rationale))>=5);
CREATE TRIGGER keic_model_event_immutable BEFORE UPDATE OR DELETE ON "ModelEvaluationEvent" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
CREATE FUNCTION keic_model_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Model evaluation cannot be deleted'; END IF;
 IF (to_jsonb(NEW)-'state'-'version')<>(to_jsonb(OLD)-'state'-'version') OR NEW.version<>OLD.version+1 THEN RAISE EXCEPTION 'Model evaluation immutable'; END IF;
 IF NOT ((OLD.state='DRAFT' AND NEW.state='SUBMITTED') OR (OLD.state='SUBMITTED' AND NEW.state IN ('APPROVED','REJECTED')) OR (OLD.state='APPROVED' AND NEW.state='SUSPENDED')) THEN RAISE EXCEPTION 'Invalid evaluation transition'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER keic_model_guard BEFORE UPDATE OR DELETE ON "ModelEvaluation" FOR EACH ROW EXECUTE FUNCTION keic_model_guard();

ALTER TABLE "ModelMonitoringCheck" ADD FOREIGN KEY ("actorId") REFERENCES "Principal"(id) ON DELETE RESTRICT;
ALTER TABLE "ModelMonitoringCheck" ADD FOREIGN KEY ("assignmentId") REFERENCES "RoleAssignment"(id) ON DELETE RESTRICT;
ALTER TABLE "ModelMonitoringCheck" ADD FOREIGN KEY ("publicationVersion") REFERENCES "DataPublication"(version) ON DELETE RESTRICT;
ALTER TABLE "ModelMonitoringCheck" ADD CHECK ("evaluationVersion" BETWEEN 0 AND 3 AND "evidenceDigest" ~ '^[a-f0-9]{64}$' AND status IN ('REVALIDATION_REQUIRED','SUSPENDED','NOT_APPROVED','BASELINE_GATE_PASSED','BASELINE_GATE_FAILED') AND reason IN ('EVIDENCE_NOT_CURRENT','REVIEW_DESIGNATION_WITHDRAWN','INDEPENDENT_APPROVAL_REQUIRED','PUBLICATION_SUPERSEDED','EVIDENCE_REPRODUCED','BASELINE_UNDERPERFORMANCE'));
CREATE TRIGGER keic_model_monitor_immutable BEFORE UPDATE OR DELETE ON "ModelMonitoringCheck" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
