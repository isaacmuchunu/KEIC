-- Synthetic saved report versions, immutable content and append-only decisions.
ALTER TABLE "ReportDocument" ADD FOREIGN KEY ("organisationId") REFERENCES "Organisation"(id) ON DELETE RESTRICT;
ALTER TABLE "ReportDocument" ADD FOREIGN KEY ("periodId") REFERENCES "AcademicPeriod"(id) ON DELETE RESTRICT;
ALTER TABLE "ReportDocument" ADD FOREIGN KEY ("authorId") REFERENCES "Principal"(id) ON DELETE RESTRICT;
ALTER TABLE "ReportDocument" ADD FOREIGN KEY ("publicationVersion") REFERENCES "DataPublication"(version) ON DELETE RESTRICT;
ALTER TABLE "ReportDocument" ADD CHECK (revision>=1 AND version>=0 AND digest ~ '^[0-9a-f]{64}$' AND template IN ('INDICATOR_BRIEF','DETAILED_REGISTER','ENROLMENT_PROFILE'));
ALTER TABLE "ReportDocumentEvent" ADD FOREIGN KEY ("actorId") REFERENCES "Principal"(id) ON DELETE RESTRICT;
ALTER TABLE "ReportDocumentEvent" ADD FOREIGN KEY ("assignmentId") REFERENCES "RoleAssignment"(id) ON DELETE RESTRICT;
ALTER TABLE "ReportDocumentEvent" ADD CHECK (sequence>0 AND length(trim(rationale))>=5);
CREATE TRIGGER keic_report_event_immutable BEFORE UPDATE OR DELETE ON "ReportDocumentEvent" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
CREATE FUNCTION keic_report_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Report version cannot be deleted'; END IF;
 IF (to_jsonb(NEW)-'state'-'version')<>(to_jsonb(OLD)-'state'-'version') OR NEW.version<>OLD.version+1 THEN RAISE EXCEPTION 'Report content is immutable'; END IF;
 IF NOT ((OLD.state='DRAFT' AND NEW.state='SUBMITTED') OR (OLD.state='SUBMITTED' AND NEW.state IN ('APPROVED','REJECTED')) OR (OLD.state='APPROVED' AND NEW.state='PUBLISHED')) THEN RAISE EXCEPTION 'Invalid report transition'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER keic_report_guard BEFORE UPDATE OR DELETE ON "ReportDocument" FOR EACH ROW EXECUTE FUNCTION keic_report_guard();
-- Disposable owner-role implementation; production RLS/insert sealing not yet certified.
