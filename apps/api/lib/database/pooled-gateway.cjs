// The pooled login has no direct table privileges. Only explicit signed commands are executable.
const role='keic_pool_gateway',executor='keic_pool_executor';
const report=require('./reporting-role.cjs');
const inner='keic_reporting.resource_for_actor(text,text,text,text,integer,text,text,text,integer,text)';
const publicSignature='keic_reporting.pooled_command(text,text)';
const innerSql=report.sql
 .replace('CREATE FUNCTION keic_reporting.resource_indicator(assignment_id text','CREATE FUNCTION keic_reporting.resource_for_actor(actor_id text, assignment_id text')
 .replace('FROM keic_private.report_identity i\n   JOIN pg_catalog.pg_roles dbrole ON dbrole.oid=i.role_oid AND dbrole.rolname=i.login_name\n   JOIN public."Principal" u ON u.id=i.principal_id AND u.active','FROM public."Principal" u')
 .replace('WHERE i.login_name=session_user AND i.revoked_at IS NULL AND i.expires_at>moment','WHERE u.id=actor_id AND u.active');
if(!innerSql.includes('WHERE u.id=actor_id AND u.active')||innerSql.includes('report_identity')||!innerSql.includes('resource_for_actor(actor_id'))throw Error('Reporting policy source changed');
-- Fixed direct-institution scope, no inherited geographic authority for these commands.
const workflowScopeSignature='keic_reporting.workflow_scope(text,text,text,text,text,text,text[],boolean)';
const workflowScopeSql=`CREATE FUNCTION keic_reporting.workflow_scope(actor_id text, assignment_id text, root_id text, period_id text, domain_code text, purpose_code text, required_permissions text[], moe_only boolean) RETURNS text
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog,pg_temp
AS $scope$
 SELECT a."organisationId"
 FROM public."RoleAssignment" a
 JOIN public."Principal" u ON u.id=a."principalId" AND u.active
 JOIN public."AccessRole" ar ON ar.id=a."roleId" AND ar."organisationId"=a."organisationId"
 JOIN public."Organisation" org ON org.id=a."organisationId"
 JOIN public."Institution" school ON school.id=a."institutionId"
 JOIN public."AcademicPeriod" p ON p.id=period_id
 WHERE a.id=assignment_id AND a."principalId"=actor_id AND a."institutionId"=root_id AND a."jurisdictionId" IS NULL
 AND a."revokedAt" IS NULL AND a."validFrom"<=statement_timestamp() AND (a."validUntil" IS NULL OR a."validUntil">statement_timestamp())
 AND school.code LIKE 'DEMO-%' AND p.code LIKE 'DEMO-%' AND org.code LIKE 'DEMO-%' AND purpose_code='DEMO'
 AND p."startsAt"<=statement_timestamp() AND p."startsAt"<p."endsAt"
 AND (NOT moe_only OR org.code='DEMO-MOE') AND (org.code<>'DEMO-TSC' OR domain_code='WORKFORCE')
 AND NOT EXISTS(SELECT 1 FROM public."Delegation" d WHERE d."toAssignmentId"=a.id)
 AND EXISTS(SELECT 1 FROM public."DomainEntitlement" e WHERE e."assignmentId"=a.id AND e.domain::text=domain_code AND e.purpose=purpose_code AND e.sensitivity='INTERNAL')
 AND NOT EXISTS(SELECT 1 FROM unnest(required_permissions) req(code) WHERE NOT EXISTS(SELECT 1 FROM public."RolePermission" rp JOIN public."Permission" perm ON perm.id=rp."permissionId" WHERE rp."roleId"=ar.id AND perm.code=req.code))
 LIMIT 1
$scope// The pooled login has no direct table privileges. Only explicit signed commands are executable.
const role='keic_pool_gateway',executor='keic_pool_executor';
const report=require('./reporting-role.cjs');
const inner='keic_reporting.resource_for_actor(text,text,text,text,integer,text,text,text,integer,text)';
const publicSignature='keic_reporting.pooled_command(text,text)';
const innerSql=report.sql
 .replace('CREATE FUNCTION keic_reporting.resource_indicator(assignment_id text','CREATE FUNCTION keic_reporting.resource_for_actor(actor_id text, assignment_id text')
 .replace('FROM keic_private.report_identity i\n   JOIN pg_catalog.pg_roles dbrole ON dbrole.oid=i.role_oid AND dbrole.rolname=i.login_name\n   JOIN public."Principal" u ON u.id=i.principal_id AND u.active','FROM public."Principal" u')
 .replace('WHERE i.login_name=session_user AND i.revoked_at IS NULL AND i.expires_at>moment','WHERE u.id=actor_id AND u.active');
if(!innerSql.includes('WHERE u.id=actor_id AND u.active')||innerSql.includes('report_identity')||!innerSql.includes('resource_for_actor(actor_id'))throw Error('Reporting policy source changed');
;
const commandSql=`CREATE FUNCTION keic_reporting.pooled_command(envelope text, signature text) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,pg_temp SET timezone='UTC'
AS $body$
DECLARE c jsonb; secret bytea; expected bytea; provided bytea; mismatch integer:=0; idx integer; now_epoch bigint; actor text; action text; args jsonb; result jsonb; changed integer; org_id text; permissions text[]; model record; action_name text; next_state text; next_revision integer;
BEGIN
 IF session_user<>'keic_pool_gateway' OR current_setting('transaction_isolation')<>'read committed' OR envelope IS NULL OR octet_length(envelope)>12000 OR signature IS NULL OR signature !~ '^[0-9a-f]{64}$' THEN
  RAISE EXCEPTION 'Command not authorised' USING ERRCODE='42501';
 END IF;
 SELECT key_bytes INTO secret FROM keic_private.pool_signing_key WHERE enabled;
 IF secret IS NULL THEN RAISE EXCEPTION 'Command not authorised' USING ERRCODE='42501'; END IF;
 expected:=keic_crypto.hmac(convert_to(envelope,'UTF8'),secret,'sha256');
 provided:=decode(signature,'hex');
 FOR idx IN 0..31 LOOP mismatch:=mismatch | (get_byte(expected,idx) # get_byte(provided,idx)); END LOOP;
 IF mismatch<>0 THEN RAISE EXCEPTION 'Command not authorised' USING ERRCODE='42501'; END IF;
 c:=envelope::jsonb;
 now_epoch:=floor(extract(epoch FROM clock_timestamp()))::bigint;
 IF jsonb_typeof(c)<>'object' OR NOT COALESCE(c->>'aud'='keic-pooled-v1' AND c->>'db'=current_database() AND c->>'pid'=pg_backend_pid()::text AND c->>'tx'=pg_current_xact_id()::text
  AND (c->>'iat')::bigint<=now_epoch AND (c->>'iat')::bigint>=now_epoch-30 AND (c->>'exp')::bigint>now_epoch AND (c->>'exp')::bigint<=(c->>'iat')::bigint+30,false)
 THEN RAISE EXCEPTION 'Command not authorised' USING ERRCODE='42501'; END IF;
 SELECT id INTO actor FROM public."Principal" WHERE issuer=c->>'issuer' AND subject=c->>'subject' AND active;
 action:=c->>'op'; args:=c->'args';
 IF actor IS NULL OR NOT EXISTS(SELECT 1 FROM public."Principal" p WHERE p.id=actor AND p.active) OR jsonb_typeof(args) IS DISTINCT FROM 'object' THEN
  RAISE EXCEPTION 'Command not authorised' USING ERRCODE='42501';
 END IF;
 IF action IN ('qa.register','report.register','scenario.register','model.register','registry.register','registry.restrict') THEN
  permissions:=CASE action
   WHEN 'qa.register' THEN ARRAY['qa:read']
   WHEN 'report.register' THEN ARRAY['report:read','indicator:read']
   WHEN 'scenario.register' THEN ARRAY['scenario:read','indicator:read']
   WHEN 'model.register' THEN ARRAY['model:read','forecast:read','indicator:read']
   WHEN 'registry.register' THEN ARRAY['model:read','forecast:read','indicator:read']
   ELSE ARRAY['model:read','forecast:read','indicator:read',CASE WHEN args->>'decision'='reject' THEN 'model:review' ELSE 'model:suspend' END]
  END;
  org_id:=keic_reporting.workflow_scope(actor,args->>'assignmentId',args->>'rootId',args->>'periodId',args->>'domain',args->>'purpose',permissions,action='qa.register');
  IF org_id IS NULL THEN RAISE EXCEPTION 'Command not authorised' USING ERRCODE='42501'; END IF;
 END IF;
 -- No caller-controlled SQL, table name, actor GUC or search path is used.
 CASE action
 WHEN 'resource.read' THEN
  result:=keic_reporting.resource_for_actor(actor,args->>'assignmentId',args->>'schoolId',args->>'periodId',(args->>'publicationVersion')::integer,args->>'domain',args->>'purpose',args->>'metric',(args->>'definitionVersion')::integer,args->>'dimensions');
 WHEN 'identity.me' THEN
  result:=jsonb_build_object('id',actor,'active',true);
 WHEN 'identity.assignments' THEN
  SELECT coalesce(jsonb_agg(to_jsonb(a) ORDER BY a.id),'[]'::jsonb) INTO result FROM (
   SELECT r.id,r."organisationId",r."roleId",r."institutionId",r."jurisdictionId",r."validUntil",r."authorityScheme"
   FROM public."RoleAssignment" r JOIN public."AccessRole" ar ON ar.id=r."roleId" AND ar."organisationId"=r."organisationId"
   WHERE r."principalId"=actor AND r."revokedAt" IS NULL AND r."validFrom"<=statement_timestamp() AND (r."validUntil" IS NULL OR r."validUntil">statement_timestamp())
    AND NOT EXISTS(SELECT 1 FROM public."Delegation" d WHERE d."toAssignmentId"=r.id)
   ORDER BY r.id LIMIT 100
  ) a;
 WHEN 'qa.register' THEN
  SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r."createdAt" DESC,r.id),'[]'::jsonb) INTO result FROM (
   SELECT id,state::text,version,attempt,"createdAt" FROM public."QaVisit" WHERE "organisationId"=org_id AND "institutionId"=args->>'rootId' AND "periodId"=args->>'periodId' AND domain::text=args->>'domain' AND purpose=args->>'purpose' ORDER BY "createdAt" DESC,id LIMIT 100
  ) r;
 WHEN 'report.register' THEN
  SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r."createdAt" DESC,r.id),'[]'::jsonb) INTO result FROM (
   SELECT id,state::text,version,revision,"createdAt" FROM public."ReportDocument" WHERE "organisationId"=org_id AND "rootId"=args->>'rootId' AND "periodId"=args->>'periodId' AND domain::text=args->>'domain' AND purpose=args->>'purpose' ORDER BY "createdAt" DESC,id LIMIT 100
  ) r;
 WHEN 'scenario.register' THEN
  SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r."createdAt" DESC,r.id),'[]'::jsonb) INTO result FROM (
   SELECT id,state::text,version,"createdAt" FROM public."ScenarioRun" WHERE "organisationId"=org_id AND "rootId"=args->>'rootId' AND "periodId"=args->>'periodId' AND domain::text=args->>'domain' AND purpose=args->>'purpose' ORDER BY "createdAt" DESC,id LIMIT 100
  ) r;
 WHEN 'model.register' THEN
  SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r."createdAt" DESC,r.id),'[]'::jsonb) INTO result FROM (
   SELECT id,state::text,version,"createdAt" FROM public."ModelEvaluation" WHERE "organisationId"=org_id AND "rootId"=args->>'rootId' AND "periodId"=args->>'periodId' AND domain::text=args->>'domain' AND purpose=args->>'purpose' ORDER BY "createdAt" DESC,id LIMIT 100
  ) r;
 WHEN 'registry.register' THEN
  SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r."createdAt" DESC,r.id),'[]'::jsonb) INTO result FROM (
   SELECT v.id,v.state,v.revision,v.release,v."cardDigest",v."createdAt" FROM public."GovernedModelVersion" v JOIN public."ModelEvaluation" e ON e.id=v."evaluationId"
   WHERE e."organisationId"=org_id AND e."rootId"=args->>'rootId' AND e."periodId"=args->>'periodId' AND e.domain::text=args->>'domain' AND e.purpose=args->>'purpose' ORDER BY v."createdAt" DESC,v.id LIMIT 100
  ) r;
 WHEN 'registry.restrict' THEN
  action_name:=args->>'decision';
  IF action_name IS NULL OR action_name NOT IN ('reject','suspend','retire') OR length(btrim(coalesce(args->>'rationale',''))) NOT BETWEEN 5 AND 500 OR coalesce(args->>'cardDigest','') !~ '^[a-f0-9]{64}
  SELECT coalesce(jsonb_agg(to_jsonb(n) ORDER BY n."createdAt" DESC,n.id),'[]'::jsonb) INTO result FROM
   (SELECT id,"templateCode",state::text,"createdAt","deliveredAt","readAt" FROM public."NotificationRecord" WHERE "recipientId"=actor AND channel='IN_APP' ORDER BY "createdAt" DESC,id LIMIT 100) n;
 WHEN 'notifications.ack' THEN
  IF args->>'id' IS NULL THEN RAISE EXCEPTION 'Command not authorised' USING ERRCODE='42501'; END IF;
  UPDATE public."NotificationRecord" SET "readAt"=clock_timestamp() WHERE id=args->>'id' AND "recipientId"=actor AND channel='IN_APP' AND state='DELIVERED' AND "readAt" IS NULL;
  GET DIAGNOSTICS changed=ROW_COUNT;
  IF NOT EXISTS(SELECT 1 FROM public."NotificationRecord" WHERE id=args->>'id' AND "recipientId"=actor AND channel='IN_APP' AND state='DELIVERED') THEN RAISE EXCEPTION 'Command not authorised' USING ERRCODE='42501'; END IF;
  result:=jsonb_build_object('acknowledged',true,'changed',changed=1);
 WHEN 'intake.own_status' THEN
  SELECT jsonb_build_object('id',b.id,'state',b.state::text,'createdAt',b."createdAt",'domain',b.domain::text,'purpose',b.purpose) INTO result FROM public."ImportBatch" b WHERE b.id=args->>'id' AND b."submittedBy"=actor AND b.synthetic;
  IF result IS NULL THEN RAISE EXCEPTION 'Command not authorised' USING ERRCODE='42501'; END IF;
 ELSE RAISE EXCEPTION 'Command not authorised' USING ERRCODE='42501';
 END CASE;
 INSERT INTO public."AuditEvent"(id,actor,action,target,detail) VALUES (gen_random_uuid()::text,actor,'pooled.'||action,coalesce(args->>'id',args->>'schoolId',actor),jsonb_build_object('requestId',c->>'requestId'));
 RETURN result;
END
$body$`;
const statements=[
 'CREATE ROLE '+executor+' NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION',
 'CREATE SCHEMA keic_crypto','REVOKE ALL ON SCHEMA keic_crypto FROM PUBLIC',
 'CREATE EXTENSION pgcrypto WITH SCHEMA keic_crypto',
 'REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA keic_crypto FROM PUBLIC',
 'GRANT USAGE ON SCHEMA keic_crypto TO '+executor,
 'GRANT EXECUTE ON FUNCTION keic_crypto.hmac(bytea,bytea,text) TO '+executor,
 'CREATE TABLE keic_private.pool_signing_key (singleton boolean PRIMARY KEY CHECK(singleton),key_bytes bytea NOT NULL CHECK(octet_length(key_bytes)=32),enabled boolean NOT NULL)',
 'REVOKE ALL ON keic_private.pool_signing_key FROM PUBLIC',
 'GRANT USAGE ON SCHEMA public,keic_private,keic_reporting TO '+executor,
 'GRANT SELECT ON keic_private.pool_signing_key TO '+executor,
 'GRANT SELECT (id,active,issuer,subject) ON public."Principal" TO '+executor,
 'GRANT SELECT ON public."ImportBatch",public."NotificationRecord",public."RoleAssignment",public."AccessRole",public."Delegation",public."Organisation",public."Institution",public."AcademicPeriod",public."RolePermission",public."Permission",public."DomainEntitlement",public."QaVisit",public."ReportDocument",public."ScenarioRun",public."ModelEvaluation",public."GovernedModelVersion" TO '+executor,
 'GRANT UPDATE (state,revision) ON public."GovernedModelVersion" TO '+executor,
 'GRANT INSERT ON public."GovernedModelEvent" TO '+executor,
 'GRANT UPDATE (state,revision) ON public."GovernedModelVersion" TO '+executor,
 'GRANT INSERT ON public."GovernedModelEvent" TO '+executor,
 'GRANT UPDATE ("readAt") ON public."NotificationRecord" TO '+executor,
 'GRANT INSERT ON public."AuditEvent" TO '+executor,
 'CREATE POLICY keic_pool_intake_read ON public."ImportBatch" FOR SELECT TO '+executor+' USING (synthetic)',
 'ALTER TABLE public."NotificationRecord" ENABLE ROW LEVEL SECURITY',
 'CREATE POLICY keic_pool_notification_scope ON public."NotificationRecord" FOR ALL TO '+executor+' USING (channel=\'IN_APP\') WITH CHECK (channel=\'IN_APP\')',
 'CREATE POLICY keic_api_notification_scope ON public."NotificationRecord" FOR ALL TO keic_api_synthetic USING (true) WITH CHECK (true)',
 'GRANT CREATE ON SCHEMA keic_reporting TO keic_report_executor,'+executor,
 workflowScopeSql,'REVOKE ALL ON FUNCTION '+workflowScopeSignature+' FROM PUBLIC',
 'ALTER FUNCTION '+workflowScopeSignature+' OWNER TO '+executor,
 workflowScopeSql,'REVOKE ALL ON FUNCTION '+workflowScopeSignature+' FROM PUBLIC',
 'ALTER FUNCTION '+workflowScopeSignature+' OWNER TO '+executor,
 innerSql,'REVOKE ALL ON FUNCTION '+inner+' FROM PUBLIC',
 'ALTER FUNCTION '+inner+' OWNER TO keic_report_executor',
 'GRANT EXECUTE ON FUNCTION '+inner+' TO '+executor,
 commandSql,'REVOKE ALL ON FUNCTION '+publicSignature+' FROM PUBLIC',
 'ALTER FUNCTION '+publicSignature+' OWNER TO '+executor,
 'REVOKE CREATE ON SCHEMA keic_reporting FROM keic_report_executor,'+executor,
 'GRANT USAGE ON SCHEMA keic_reporting TO '+role,
 'GRANT EXECUTE ON FUNCTION '+publicSignature+' TO '+role
];
module.exports={role,executor,statements,publicSignature};
 OR coalesce(args->>'expectedRevision','') !~ '^[0-2]
  SELECT coalesce(jsonb_agg(to_jsonb(n) ORDER BY n."createdAt" DESC,n.id),'[]'::jsonb) INTO result FROM
   (SELECT id,"templateCode",state::text,"createdAt","deliveredAt","readAt" FROM public."NotificationRecord" WHERE "recipientId"=actor AND channel='IN_APP' ORDER BY "createdAt" DESC,id LIMIT 100) n;
 WHEN 'notifications.ack' THEN
  IF args->>'id' IS NULL THEN RAISE EXCEPTION 'Command not authorised' USING ERRCODE='42501'; END IF;
  UPDATE public."NotificationRecord" SET "readAt"=clock_timestamp() WHERE id=args->>'id' AND "recipientId"=actor AND channel='IN_APP' AND state='DELIVERED' AND "readAt" IS NULL;
  GET DIAGNOSTICS changed=ROW_COUNT;
  IF NOT EXISTS(SELECT 1 FROM public."NotificationRecord" WHERE id=args->>'id' AND "recipientId"=actor AND channel='IN_APP' AND state='DELIVERED') THEN RAISE EXCEPTION 'Command not authorised' USING ERRCODE='42501'; END IF;
  result:=jsonb_build_object('acknowledged',true,'changed',changed=1);
 WHEN 'intake.own_status' THEN
  SELECT jsonb_build_object('id',b.id,'state',b.state::text,'createdAt',b."createdAt",'domain',b.domain::text,'purpose',b.purpose) INTO result FROM public."ImportBatch" b WHERE b.id=args->>'id' AND b."submittedBy"=actor AND b.synthetic;
  IF result IS NULL THEN RAISE EXCEPTION 'Command not authorised' USING ERRCODE='42501'; END IF;
 ELSE RAISE EXCEPTION 'Command not authorised' USING ERRCODE='42501';
 END CASE;
 INSERT INTO public."AuditEvent"(id,actor,action,target,detail) VALUES (gen_random_uuid()::text,actor,'pooled.'||action,coalesce(args->>'id',args->>'schoolId',actor),jsonb_build_object('requestId',c->>'requestId'));
 RETURN result;
END
$body$`;
const statements=[
 'CREATE ROLE '+executor+' NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION',
 'CREATE SCHEMA keic_crypto','REVOKE ALL ON SCHEMA keic_crypto FROM PUBLIC',
 'CREATE EXTENSION pgcrypto WITH SCHEMA keic_crypto',
 'REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA keic_crypto FROM PUBLIC',
 'GRANT USAGE ON SCHEMA keic_crypto TO '+executor,
 'GRANT EXECUTE ON FUNCTION keic_crypto.hmac(bytea,bytea,text) TO '+executor,
 'CREATE TABLE keic_private.pool_signing_key (singleton boolean PRIMARY KEY CHECK(singleton),key_bytes bytea NOT NULL CHECK(octet_length(key_bytes)=32),enabled boolean NOT NULL)',
 'REVOKE ALL ON keic_private.pool_signing_key FROM PUBLIC',
 'GRANT USAGE ON SCHEMA public,keic_private,keic_reporting TO '+executor,
 'GRANT SELECT ON keic_private.pool_signing_key TO '+executor,
 'GRANT SELECT (id,active,issuer,subject) ON public."Principal" TO '+executor,
 'GRANT SELECT ON public."ImportBatch",public."NotificationRecord",public."RoleAssignment",public."AccessRole",public."Delegation" TO '+executor,
 'GRANT UPDATE ("readAt") ON public."NotificationRecord" TO '+executor,
 'GRANT INSERT ON public."AuditEvent" TO '+executor,
 'CREATE POLICY keic_pool_intake_read ON public."ImportBatch" FOR SELECT TO '+executor+' USING (synthetic)',
 'ALTER TABLE public."NotificationRecord" ENABLE ROW LEVEL SECURITY',
 'CREATE POLICY keic_pool_notification_scope ON public."NotificationRecord" FOR ALL TO '+executor+' USING (channel=\'IN_APP\') WITH CHECK (channel=\'IN_APP\')',
 'CREATE POLICY keic_api_notification_scope ON public."NotificationRecord" FOR ALL TO keic_api_synthetic USING (true) WITH CHECK (true)',
 'GRANT CREATE ON SCHEMA keic_reporting TO keic_report_executor,'+executor,
 innerSql,'REVOKE ALL ON FUNCTION '+inner+' FROM PUBLIC',
 'ALTER FUNCTION '+inner+' OWNER TO keic_report_executor',
 'GRANT EXECUTE ON FUNCTION '+inner+' TO '+executor,
 commandSql,'REVOKE ALL ON FUNCTION '+publicSignature+' FROM PUBLIC',
 'ALTER FUNCTION '+publicSignature+' OWNER TO '+executor,
 'REVOKE CREATE ON SCHEMA keic_reporting FROM keic_report_executor,'+executor,
 'GRANT USAGE ON SCHEMA keic_reporting TO '+role,
 'GRANT EXECUTE ON FUNCTION '+publicSignature+' TO '+role
];
module.exports={role,executor,statements,publicSignature};
 THEN RAISE EXCEPTION 'Command not authorised' USING ERRCODE='42501'; END IF;
  SELECT v.id,v.state,v.revision,v."cardDigest",v."authorId",e."authorId" AS evaluation_author INTO model
   FROM public."GovernedModelVersion" v JOIN public."ModelEvaluation" e ON e.id=v."evaluationId"
   WHERE v.id=args->>'id' AND e."organisationId"=org_id AND e."rootId"=args->>'rootId' AND e."periodId"=args->>'periodId' AND e.domain::text=args->>'domain' AND e.purpose=args->>'purpose';
  IF NOT FOUND OR model.revision<>(args->>'expectedRevision')::int OR model."cardDigest"<>args->>'cardDigest' THEN RAISE EXCEPTION 'Command not authorised' USING ERRCODE='42501'; END IF;
  next_state:=CASE WHEN action_name='reject' AND model.state='DRAFT' AND model."authorId"<>actor AND model.evaluation_author<>actor THEN 'REJECTED' WHEN action_name='suspend' AND model.state='APPROVED' THEN 'SUSPENDED' WHEN action_name='retire' AND model.state IN ('APPROVED','SUSPENDED') THEN 'RETIRED' ELSE NULL END;
  IF next_state IS NULL THEN RAISE EXCEPTION 'Command not authorised' USING ERRCODE='42501'; END IF;
  next_revision:=model.revision+1;
  UPDATE public."GovernedModelVersion" SET state=next_state,revision=next_revision WHERE id=model.id AND state=model.state AND revision=model.revision AND "cardDigest"=model."cardDigest";
  GET DIAGNOSTICS changed=ROW_COUNT;
  IF changed<>1 THEN RAISE EXCEPTION 'Command not authorised' USING ERRCODE='42501'; END IF;
  INSERT INTO public."GovernedModelEvent"(id,"modelId",sequence,"actorId","assignmentId",action,rationale) VALUES(gen_random_uuid()::text,model.id,next_revision,actor,args->>'assignmentId',action_name,btrim(args->>'rationale'));
  result:=jsonb_build_object('id',model.id,'state',next_state,'revision',next_revision,'synthetic',true,'operationalAction',false);
 WHEN 'notifications.list' THEN
  SELECT coalesce(jsonb_agg(to_jsonb(n) ORDER BY n."createdAt" DESC,n.id),'[]'::jsonb) INTO result FROM
   (SELECT id,"templateCode",state::text,"createdAt","deliveredAt","readAt" FROM public."NotificationRecord" WHERE "recipientId"=actor AND channel='IN_APP' ORDER BY "createdAt" DESC,id LIMIT 100) n;
 WHEN 'notifications.ack' THEN
  IF args->>'id' IS NULL THEN RAISE EXCEPTION 'Command not authorised' USING ERRCODE='42501'; END IF;
  UPDATE public."NotificationRecord" SET "readAt"=clock_timestamp() WHERE id=args->>'id' AND "recipientId"=actor AND channel='IN_APP' AND state='DELIVERED' AND "readAt" IS NULL;
  GET DIAGNOSTICS changed=ROW_COUNT;
  IF NOT EXISTS(SELECT 1 FROM public."NotificationRecord" WHERE id=args->>'id' AND "recipientId"=actor AND channel='IN_APP' AND state='DELIVERED') THEN RAISE EXCEPTION 'Command not authorised' USING ERRCODE='42501'; END IF;
  result:=jsonb_build_object('acknowledged',true,'changed',changed=1);
 WHEN 'intake.own_status' THEN
  SELECT jsonb_build_object('id',b.id,'state',b.state::text,'createdAt',b."createdAt",'domain',b.domain::text,'purpose',b.purpose) INTO result FROM public."ImportBatch" b WHERE b.id=args->>'id' AND b."submittedBy"=actor AND b.synthetic;
  IF result IS NULL THEN RAISE EXCEPTION 'Command not authorised' USING ERRCODE='42501'; END IF;
 ELSE RAISE EXCEPTION 'Command not authorised' USING ERRCODE='42501';
 END CASE;
 INSERT INTO public."AuditEvent"(id,actor,action,target,detail) VALUES (gen_random_uuid()::text,actor,'pooled.'||action,coalesce(args->>'id',args->>'schoolId',actor),jsonb_build_object('requestId',c->>'requestId'));
 RETURN result;
END
$body$`;
const statements=[
 'CREATE ROLE '+executor+' NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION',
 'CREATE SCHEMA keic_crypto','REVOKE ALL ON SCHEMA keic_crypto FROM PUBLIC',
 'CREATE EXTENSION pgcrypto WITH SCHEMA keic_crypto',
 'REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA keic_crypto FROM PUBLIC',
 'GRANT USAGE ON SCHEMA keic_crypto TO '+executor,
 'GRANT EXECUTE ON FUNCTION keic_crypto.hmac(bytea,bytea,text) TO '+executor,
 'CREATE TABLE keic_private.pool_signing_key (singleton boolean PRIMARY KEY CHECK(singleton),key_bytes bytea NOT NULL CHECK(octet_length(key_bytes)=32),enabled boolean NOT NULL)',
 'REVOKE ALL ON keic_private.pool_signing_key FROM PUBLIC',
 'GRANT USAGE ON SCHEMA public,keic_private,keic_reporting TO '+executor,
 'GRANT SELECT ON keic_private.pool_signing_key TO '+executor,
 'GRANT SELECT (id,active,issuer,subject) ON public."Principal" TO '+executor,
 'GRANT SELECT ON public."ImportBatch",public."NotificationRecord",public."RoleAssignment",public."AccessRole",public."Delegation" TO '+executor,
 'GRANT UPDATE ("readAt") ON public."NotificationRecord" TO '+executor,
 'GRANT INSERT ON public."AuditEvent" TO '+executor,
 'CREATE POLICY keic_pool_intake_read ON public."ImportBatch" FOR SELECT TO '+executor+' USING (synthetic)',
 'ALTER TABLE public."NotificationRecord" ENABLE ROW LEVEL SECURITY',
 'CREATE POLICY keic_pool_notification_scope ON public."NotificationRecord" FOR ALL TO '+executor+' USING (channel=\'IN_APP\') WITH CHECK (channel=\'IN_APP\')',
 'CREATE POLICY keic_api_notification_scope ON public."NotificationRecord" FOR ALL TO keic_api_synthetic USING (true) WITH CHECK (true)',
 'GRANT CREATE ON SCHEMA keic_reporting TO keic_report_executor,'+executor,
 innerSql,'REVOKE ALL ON FUNCTION '+inner+' FROM PUBLIC',
 'ALTER FUNCTION '+inner+' OWNER TO keic_report_executor',
 'GRANT EXECUTE ON FUNCTION '+inner+' TO '+executor,
 commandSql,'REVOKE ALL ON FUNCTION '+publicSignature+' FROM PUBLIC',
 'ALTER FUNCTION '+publicSignature+' OWNER TO '+executor,
 'REVOKE CREATE ON SCHEMA keic_reporting FROM keic_report_executor,'+executor,
 'GRANT USAGE ON SCHEMA keic_reporting TO '+role,
 'GRANT EXECUTE ON FUNCTION '+publicSignature+' TO '+role
];
module.exports={role,executor,statements,publicSignature};
