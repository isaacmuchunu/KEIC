-- Execute as administrator; grant this NOLOGIN role to a separate approved login.
CREATE ROLE keic_runtime NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
GRANT USAGE ON SCHEMA public TO keic_runtime;
GRANT SELECT ON "Principal","Organisation","AccessRole","Permission","RolePermission","RoleAssignment","DomainEntitlement","Delegation","Jurisdiction","JurisdictionRelationship","Institution","InstitutionLevel","InstitutionJurisdictionMembership","JurisdictionGeometryVersion","CurriculumVersion","AcademicPeriod","GradeReference","LearningAreaReference","SeniorPathwayReference","DataSource","SourceContract" TO keic_runtime;
GRANT SELECT,INSERT,UPDATE ON "ImportBatch" TO keic_runtime;
GRANT SELECT,INSERT ON "RawImportRecord","ValidationIssue" TO keic_runtime;
GRANT INSERT,SELECT ON "AuditEvent" TO keic_runtime;
