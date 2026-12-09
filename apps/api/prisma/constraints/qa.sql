-- E13 synthetic QA: immutable findings and event ledger, narrow mutable visit state.
ALTER TABLE "QaVisit" ADD FOREIGN KEY ("organisationId") REFERENCES "Organisation"(id) ON DELETE RESTRICT;
ALTER TABLE "QaVisit" ADD FOREIGN KEY ("institutionId") REFERENCES "Institution"(id) ON DELETE RESTRICT;
ALTER TABLE "QaVisit" ADD FOREIGN KEY ("periodId") REFERENCES "AcademicPeriod"(id) ON DELETE RESTRICT;
ALTER TABLE "QaVisit" ADD FOREIGN KEY ("inspectorId") REFERENCES "Principal"(id) ON DELETE RESTRICT;
ALTER TABLE "QaVisitEvent" ADD FOREIGN KEY ("actorId") REFERENCES "Principal"(id) ON DELETE RESTRICT;
ALTER TABLE "QaVisitEvent" ADD FOREIGN KEY ("assignmentId") REFERENCES "RoleAssignment"(id) ON DELETE RESTRICT;
ALTER TABLE "QaVisit" ADD CHECK (version>=0 AND attempt>=1);
ALTER TABLE "QaFinding" ADD CHECK (severity IN ('LOW','MEDIUM','HIGH','CRITICAL') AND "standardRef" LIKE 'DEMO-%' AND "evidenceRef" LIKE 'DEMO-EVIDENCE:%' AND "evidenceHash" ~ '^[0-9a-f]{64}$');
ALTER TABLE "QaVisitEvent" ADD CHECK (sequence>0 AND attempt>0 AND length(trim(rationale))>=5);
CREATE TRIGGER keic_qa_finding_immutable BEFORE UPDATE OR DELETE ON "QaFinding" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
CREATE TRIGGER keic_qa_event_immutable BEFORE UPDATE OR DELETE ON "QaVisitEvent" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
CREATE FUNCTION keic_qa_visit_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'QA visit cannot be deleted'; END IF;
 IF (to_jsonb(NEW)-'state'-'version'-'attempt')<>(to_jsonb(OLD)-'state'-'version'-'attempt') OR NEW.version<>OLD.version+1 OR NEW.attempt NOT IN (OLD.attempt,OLD.attempt+1) THEN RAISE EXCEPTION 'Invalid QA visit revision'; END IF;
 IF NOT ((OLD.state='DRAFT' AND NEW.state='SUBMITTED') OR (OLD.state='SUBMITTED' AND NEW.state='ISSUED') OR (OLD.state='ISSUED' AND NEW.state='PLAN_SUBMITTED') OR (OLD.state='PLAN_SUBMITTED' AND NEW.state='IMPLEMENTING') OR (OLD.state='IMPLEMENTING' AND NEW.state='AWAITING_VERIFICATION') OR (OLD.state='AWAITING_VERIFICATION' AND NEW.state IN ('VERIFIED','ISSUED')) OR (OLD.state='VERIFIED' AND NEW.state='CLOSED')) THEN RAISE EXCEPTION 'Invalid QA state transition'; END IF;
 IF NEW.attempt<>OLD.attempt+(CASE WHEN OLD.state='AWAITING_VERIFICATION' AND NEW.state='ISSUED' THEN 1 ELSE 0 END) THEN RAISE EXCEPTION 'Invalid QA attempt'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER keic_qa_visit_guard BEFORE UPDATE OR DELETE ON "QaVisit" FOR EACH ROW EXECUTE FUNCTION keic_qa_visit_guard();
-- Owner-role disposable tests only. Production RLS and ledger insert sealing remain release gates.
