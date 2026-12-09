ALTER TABLE "ScenarioRun" ADD FOREIGN KEY ("organisationId") REFERENCES "Organisation"(id) ON DELETE RESTRICT;
ALTER TABLE "ScenarioRun" ADD FOREIGN KEY ("periodId") REFERENCES "AcademicPeriod"(id) ON DELETE RESTRICT;
ALTER TABLE "ScenarioRun" ADD FOREIGN KEY ("publicationVersion") REFERENCES "DataPublication"(version) ON DELETE RESTRICT;
ALTER TABLE "ScenarioRun" ADD FOREIGN KEY ("authorId") REFERENCES "Principal"(id) ON DELETE RESTRICT;
ALTER TABLE "ScenarioRun" ADD CHECK (version BETWEEN 0 AND 2 AND mode IN ('ENROLMENT','STAFFING','FACILITIES') AND "baselineDigest" ~ '^[0-9a-f]{64}$' AND "resultDigest" ~ '^[0-9a-f]{64}$' AND "inputDigest" ~ '^[0-9a-f]{64}$');
ALTER TABLE "ScenarioEvent" ADD FOREIGN KEY ("actorId") REFERENCES "Principal"(id) ON DELETE RESTRICT;
ALTER TABLE "ScenarioEvent" ADD FOREIGN KEY ("assignmentId") REFERENCES "RoleAssignment"(id) ON DELETE RESTRICT;
ALTER TABLE "ScenarioEvent" ADD CHECK (sequence BETWEEN 1 AND 2 AND action IN ('submit','approve','reject') AND length(trim(rationale))>=5);
CREATE TRIGGER keic_scenario_event_immutable BEFORE UPDATE OR DELETE ON "ScenarioEvent" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
CREATE FUNCTION keic_scenario_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Scenario cannot be deleted'; END IF;
 IF (to_jsonb(NEW)-'state'-'version')<>(to_jsonb(OLD)-'state'-'version') OR NEW.version<>OLD.version+1 THEN RAISE EXCEPTION 'Scenario content immutable'; END IF;
 IF NOT ((OLD.state='DRAFT' AND NEW.state='SUBMITTED') OR (OLD.state='SUBMITTED' AND NEW.state IN ('APPROVED','REJECTED'))) THEN RAISE EXCEPTION 'Invalid scenario state transition'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER keic_scenario_guard BEFORE UPDATE OR DELETE ON "ScenarioRun" FOR EACH ROW EXECUTE FUNCTION keic_scenario_guard();
