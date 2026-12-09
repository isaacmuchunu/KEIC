// Restricted read gateway. The executor owns only the function, not source tables or identity mappings.
const executor='keic_report_executor',reader='keic_report_reader';
const readTables=['Principal','Organisation','RoleAssignment','AccessRole','RolePermission','Permission','DomainEntitlement','Delegation','Institution','InstitutionJurisdictionMembership','JurisdictionRelationship','AcademicPeriod','IndicatorDefinition','AnalyticalSnapshot','AnalyticalLineage','FactRevision','GovernedSnapshot','ImportBatch','DataPublication','DataSource'];
const signature='keic_reporting.resource_indicator(text,text,text,integer,text,text,text,integer,text)';
const sql=`CREATE FUNCTION ${signature.replace('(text,text,text,integer,text,text,text,integer,text)','(assignment_id text, school_id text, period_id text, publication_version integer, domain_code text, purpose_code text, metric_code text, definition_version integer, dimensions_key text)')} RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=pg_catalog,pg_temp
SET timezone='UTC'
AS $body$
DECLARE allowed boolean; result jsonb; moment timestamptz := statement_timestamp();
BEGIN
 IF current_setting('transaction_isolation') <> 'read committed' OR
 assignment_id IS NULL OR school_id IS NULL OR period_id IS NULL OR
 publication_version IS NULL OR publication_version < 1 OR definition_version IS NULL OR definition_version < 1 OR
 purpose_code IS NULL OR length(purpose_code) NOT BETWEEN 1 AND 80 OR dimensions_key IS NULL OR length(dimensions_key)>4096 OR
 NOT COALESCE((domain_code='WORKFORCE' AND metric_code IN ('teacher_coverage','teacher_shortage','teacher_surplus')) OR
 (domain_code='INFRASTRUCTURE' AND metric_code='usable_facility_rate') OR
 (domain_code='ICT' AND metric_code IN ('operational_device_rate','faulty_device_rate','connectivity_coverage','connectivity_availability')),false)
 THEN RAISE EXCEPTION 'Resource report not authorised' USING ERRCODE='42501'; END IF;
 -- A login binding is owned by the administrator, never supplied by the caller. OID checks fail closed after role recreation.
 WITH RECURSIVE authorised AS (
   SELECT a.id,a."institutionId",a."jurisdictionId",a."authorityScheme",p."startsAt",p."endsAt"
   FROM keic_private.report_identity i
   JOIN pg_catalog.pg_roles dbrole ON dbrole.oid=i.role_oid AND dbrole.rolname=i.login_name
   JOIN public."Principal" u ON u.id=i.principal_id AND u.active
   JOIN public."RoleAssignment" a ON a."principalId"=u.id
   JOIN public."AccessRole" ar ON ar.id=a."roleId" AND ar."organisationId"=a."organisationId"
   JOIN public."Organisation" org ON org.id=a."organisationId"
   JOIN public."AcademicPeriod" p ON p.id=period_id
   WHERE i.login_name=session_user AND i.revoked_at IS NULL AND i.expires_at>moment
     AND a.id=assignment_id AND a."revokedAt" IS NULL AND a."validFrom"<=moment AND (a."validUntil" IS NULL OR a."validUntil">moment)
     AND p."endsAt"<=moment AND p."startsAt"<p."endsAt"
     AND NOT EXISTS(SELECT 1 FROM public."Delegation" d WHERE d."toAssignmentId"=a.id)
     AND (org.code NOT IN ('TSC','DEMO-TSC') OR domain_code='WORKFORCE')
     AND EXISTS(SELECT 1 FROM public."DomainEntitlement" e WHERE e."assignmentId"=a.id AND e.domain::text=domain_code AND e.purpose=purpose_code AND e.sensitivity='INTERNAL')
     AND ((a."institutionId" IS NOT NULL AND a."jurisdictionId" IS NULL AND EXISTS(SELECT 1 FROM public."RolePermission" rp JOIN public."Permission" perm ON perm.id=rp."permissionId" WHERE rp."roleId"=ar.id AND perm.code='indicator:read'))
       OR (a."institutionId" IS NULL AND a."jurisdictionId" IS NOT NULL AND EXISTS(SELECT 1 FROM public."RolePermission" rp JOIN public."Permission" perm ON perm.id=rp."permissionId" WHERE rp."roleId"=ar.id AND perm.code='indicator:geographic:read')
       AND EXISTS(SELECT 1 FROM public."RolePermission" rp JOIN public."Permission" perm ON perm.id=rp."permissionId" WHERE rp."roleId"=ar.id AND perm.code='scenario:institution:read')))
 ), descendants(id,scheme,starts_at,ends_at,visited) AS (
   SELECT a."jurisdictionId",a."authorityScheme",a."startsAt",a."endsAt",ARRAY[a."jurisdictionId"] FROM authorised a WHERE a."jurisdictionId" IS NOT NULL
   UNION ALL
   SELECT j."childId",d.scheme,d.starts_at,d.ends_at,d.visited||j."childId"
   FROM descendants d JOIN public."JurisdictionRelationship" j ON j."parentId"=d.id AND j."authorityScheme"=d.scheme
   WHERE j."validFrom"<=LEAST(d.starts_at,moment) AND (j."validUntil" IS NULL OR j."validUntil">GREATEST(d.ends_at,moment))
     AND NOT j."childId"=ANY(d.visited) AND cardinality(d.visited)<16
     AND NOT EXISTS(SELECT 1 FROM public."JurisdictionRelationship" alt WHERE alt."childId"=j."childId" AND alt."authorityScheme"=d.scheme AND alt.id<>j.id AND alt."validFrom"<=GREATEST(d.ends_at,moment) AND (alt."validUntil" IS NULL OR alt."validUntil">LEAST(d.starts_at,moment)))
 )
 SELECT EXISTS(SELECT 1 FROM authorised a WHERE a."institutionId"=school_id) OR EXISTS(
   SELECT 1 FROM descendants d JOIN public."InstitutionJurisdictionMembership" m ON m."jurisdictionId"=d.id AND m."authorityScheme"=d.scheme
   WHERE m."institutionId"=school_id AND m."validFrom"<=LEAST(d.starts_at,moment) AND (m."validUntil" IS NULL OR m."validUntil">GREATEST(d.ends_at,moment))
     AND NOT EXISTS(SELECT 1 FROM public."InstitutionJurisdictionMembership" alt WHERE alt."institutionId"=school_id AND alt."authorityScheme"=d.scheme AND alt.id<>m.id AND alt."validFrom"<=GREATEST(d.ends_at,moment) AND (alt."validUntil" IS NULL OR alt."validUntil">LEAST(d.starts_at,moment)))
 ) INTO allowed;
 IF NOT allowed THEN RAISE EXCEPTION 'Resource report not authorised' USING ERRCODE='42501'; END IF;
 -- Only exact published synthetic resource metrics, no pupil counts, competency, inclusion or occupancy data.
 SELECT jsonb_build_object('metric',def.code,'definitionVersion',def.version,'institutionId',s."institutionId",'periodId',s."periodId",'publicationVersion',pub.version,'domain',def.domain::text,'purpose',s.purpose,'dimensions',s."dimensionKey",'value',s.value::text,'unit',s."resultMetadata"->>'unit','synthetic',true)
 INTO result
 FROM public."AnalyticalSnapshot" s
 JOIN public."IndicatorDefinition" def ON def.id=s."definitionId"
 JOIN public."DataPublication" pub ON pub.id=s."publicationId"
 WHERE pub.synthetic AND pub.version=publication_version AND s."institutionId"=school_id AND s."scopeKey"='INSTITUTION:'||school_id AND s."periodId"=period_id AND s.purpose=purpose_code
 AND def.domain::text=domain_code AND def.code=metric_code AND def.version=definition_version AND s."dimensionKey"=dimensions_key AND NOT s.suppressed AND s.value IS NOT NULL
 AND s."reportingCount"=1 AND s."expectedCount"=1 AND s."resultMetadata"->>'status'='AVAILABLE'
 AND EXISTS(SELECT 1 FROM public."AnalyticalLineage" l WHERE l."indicatorId"=s.id)
 AND NOT EXISTS(
   SELECT 1 FROM public."AnalyticalLineage" l
   LEFT JOIN public."FactRevision" f ON f.id=l."factId"
   LEFT JOIN public."GovernedSnapshot" g ON g.id=f."snapshotId"
   LEFT JOIN public."ImportBatch" b ON b.id=g."batchId"
   LEFT JOIN public."DataSource" src ON src.id=b."sourceId"
   WHERE l."indicatorId"=s.id AND NOT COALESCE(f.state='PUBLISHED' AND f."institutionId"=school_id AND f."periodId"=period_id AND f.domain::text=domain_code AND g.state='PUBLISHED' AND b.synthetic AND b.state='PUBLISHED' AND b.purpose=purpose_code AND src.enabled AND src.sensitivity='INTERNAL' AND purpose_code=ANY(src."allowedPurposes") AND f.domain=ANY(src.domains),false)
 ) LIMIT 1;
 RETURN result;
END
$body$`;
const statements=[
 'CREATE ROLE '+executor+' NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION',
 'CREATE ROLE '+reader+' NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION',
 'CREATE SCHEMA keic_private','CREATE SCHEMA keic_reporting',
 'REVOKE ALL ON SCHEMA keic_private,keic_reporting FROM PUBLIC',
 'CREATE TABLE keic_private.report_identity (role_oid oid PRIMARY KEY,login_name name UNIQUE NOT NULL,principal_id text NOT NULL REFERENCES public."Principal"(id) ON DELETE RESTRICT,expires_at timestamptz NOT NULL,revoked_at timestamptz)',
 'REVOKE ALL ON keic_private.report_identity FROM PUBLIC',
 'GRANT USAGE ON SCHEMA keic_private,public TO '+executor,
 'GRANT SELECT ON keic_private.report_identity TO '+executor,
 'GRANT SELECT ON '+readTables.map(t=>'"'+t+'"').join(',')+' TO '+executor,
 // Visibility of non-synthetic rows is deliberately withheld by the release boundary.
 'CREATE POLICY keic_report_batch ON "ImportBatch" FOR SELECT TO '+executor+' USING (synthetic AND state=\'PUBLISHED\')',
 'CREATE POLICY keic_report_publication ON "DataPublication" FOR SELECT TO '+executor+' USING (synthetic)',
 'CREATE POLICY keic_report_snapshot ON "GovernedSnapshot" FOR SELECT TO '+executor+' USING (state=\'PUBLISHED\' AND EXISTS(SELECT 1 FROM public."ImportBatch" b WHERE b.id="batchId"))',
 'CREATE POLICY keic_report_fact ON "FactRevision" FOR SELECT TO '+executor+' USING (state=\'PUBLISHED\' AND EXISTS(SELECT 1 FROM public."GovernedSnapshot" g WHERE g.id="snapshotId"))',
 'CREATE POLICY keic_report_indicator ON "AnalyticalSnapshot" FOR SELECT TO '+executor+' USING (EXISTS(SELECT 1 FROM public."DataPublication" p WHERE p.id="publicationId"))',
 // Keep lineage complete for negative verification: denied source rows become NULL in LEFT JOIN.
 'CREATE POLICY keic_report_lineage ON "AnalyticalLineage" FOR SELECT TO '+executor+' USING (EXISTS(SELECT 1 FROM public."AnalyticalSnapshot" s WHERE s.id="indicatorId"))',
 'GRANT USAGE,CREATE ON SCHEMA keic_reporting TO '+executor,
 sql,'REVOKE ALL ON FUNCTION '+signature+' FROM PUBLIC',
 'ALTER FUNCTION '+signature+' OWNER TO '+executor,
 'REVOKE CREATE ON SCHEMA keic_reporting FROM '+executor,
 'GRANT USAGE ON SCHEMA keic_reporting TO '+reader,
 'GRANT EXECUTE ON FUNCTION '+signature+' TO '+reader
];
module.exports={executor,reader,signature,statements,sql};
