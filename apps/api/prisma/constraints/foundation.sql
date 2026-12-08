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
