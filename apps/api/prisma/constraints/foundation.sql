-- Apply via a reviewed Prisma migration, after generated table creation.
-- Not automatically applied by prisma db push. No extensions required.
ALTER TABLE "RoleAssignment" ADD CONSTRAINT "assignment_one_scope" CHECK (num_nonnulls("jurisdictionId","institutionId") = 1);
ALTER TABLE "RoleAssignment" ADD CONSTRAINT "assignment_interval" CHECK ("validUntil" IS NULL OR "validUntil" > "validFrom");
ALTER TABLE "ApprovalAuthority" ADD CONSTRAINT "authority_interval" CHECK ("validUntil" IS NULL OR "validUntil" > "validFrom");
ALTER TABLE "ApprovalAuthority" ADD CONSTRAINT "authority_limit" CHECK ("monetaryLimit" IS NULL OR "monetaryLimit" >= 0);
ALTER TABLE "Delegation" ADD CONSTRAINT "delegation_interval" CHECK ("validUntil" > "validFrom" AND "fromAssignmentId" <> "toAssignmentId");
ALTER TABLE "JurisdictionRelationship" ADD CONSTRAINT "jurisdiction_relationship_valid" CHECK ("parentId" <> "childId" AND ("validUntil" IS NULL OR "validUntil" > "validFrom"));
ALTER TABLE "JurisdictionGeometryVersion" ADD CONSTRAINT "geometry_interval" CHECK ("validUntil" IS NULL OR "validUntil" > "validFrom");
ALTER TABLE "JurisdictionCrosswalk" ADD CONSTRAINT "crosswalk_interval" CHECK ("validUntil" IS NULL OR "validUntil" > "validFrom");
ALTER TABLE "InstitutionIdentifier" ADD CONSTRAINT "identifier_interval" CHECK ("validUntil" IS NULL OR "validUntil" > "validFrom");
ALTER TABLE "InstitutionLevel" ADD CONSTRAINT "level_interval" CHECK ("validUntil" IS NULL OR "validUntil" > "validFrom");
ALTER TABLE "InstitutionJurisdictionMembership" ADD CONSTRAINT "membership_interval" CHECK ("validUntil" IS NULL OR "validUntil" > "validFrom");
ALTER TABLE "CurriculumVersion" ADD CONSTRAINT "curriculum_interval" CHECK ("validUntil" IS NULL OR "validUntil" > "validFrom");
ALTER TABLE "AcademicPeriod" ADD CONSTRAINT "academic_period_valid" CHECK ("endsAt" > "startsAt" AND "term" BETWEEN 1 AND 3);
-- Remaining: interval exclusion constraints (provider capability), hierarchy cycles,
-- same-organisation role assignment FK/trigger, and immutable history/RLS.

-- Same-agency role assignment integrity.
ALTER TABLE "AccessRole" ADD CONSTRAINT "role_agency_pair" UNIQUE (id,"organisationId");
ALTER TABLE "RoleAssignment" ADD CONSTRAINT "assignment_role_agency" FOREIGN KEY ("roleId","organisationId") REFERENCES "AccessRole"(id,"organisationId") ON DELETE RESTRICT;
-- Serialize topology modifications; reject overlapping relationships and temporal cycles.
CREATE FUNCTION keic_guard_hierarchy() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(831001);
 IF EXISTS (SELECT 1 FROM "JurisdictionRelationship" r WHERE r.id<>NEW.id AND r."childId"=NEW."childId" AND r."authorityScheme"=NEW."authorityScheme" AND tsrange(r."validFrom",r."validUntil",'[)') && tsrange(NEW."validFrom",NEW."validUntil",'[)')) THEN
 RAISE EXCEPTION 'overlapping jurisdiction parent' USING ERRCODE='23514'; END IF;
 IF EXISTS (
 WITH RECURSIVE walk(node, span, visited) AS (
 SELECT NEW."parentId",tsrange(NEW."validFrom",NEW."validUntil",'[)'),ARRAY[NEW."parentId"]
 UNION ALL
 SELECT r."parentId",w.span * tsrange(r."validFrom",r."validUntil",'[)'),w.visited||r."parentId"
 FROM walk w JOIN "JurisdictionRelationship" r ON r."childId"=w.node
 WHERE r.id<>NEW.id AND r."authorityScheme"=NEW."authorityScheme" AND w.span && tsrange(r."validFrom",r."validUntil",'[)') AND NOT r."parentId"=ANY(w.visited)
 ) SELECT 1 FROM walk WHERE node=NEW."childId"
 ) THEN RAISE EXCEPTION 'jurisdiction cycle' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER keic_hierarchy_guard BEFORE INSERT OR UPDATE ON "JurisdictionRelationship" FOR EACH ROW EXECUTE FUNCTION keic_guard_hierarchy();
CREATE FUNCTION keic_guard_membership() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(831002);
 IF EXISTS (SELECT 1 FROM "InstitutionJurisdictionMembership" r WHERE r.id<>NEW.id AND r."institutionId"=NEW."institutionId" AND r."authorityScheme"=NEW."authorityScheme" AND tsrange(r."validFrom",r."validUntil",'[)') && tsrange(NEW."validFrom",NEW."validUntil",'[)')) THEN RAISE EXCEPTION 'overlapping membership' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER keic_membership_guard BEFORE INSERT OR UPDATE ON "InstitutionJurisdictionMembership" FOR EACH ROW EXECUTE FUNCTION keic_guard_membership();
CREATE FUNCTION keic_immutable_record() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'immutable record' USING ERRCODE='23514'; END $$;
CREATE TRIGGER keic_audit_immutable BEFORE UPDATE OR DELETE ON "AuditEvent" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
CREATE TRIGGER keic_raw_immutable BEFORE UPDATE OR DELETE ON "RawImportRecord" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
