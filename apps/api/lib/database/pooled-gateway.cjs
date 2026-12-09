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
const commandSql=`CREATE FUNCTION keic_reporting.pooled_command(envelope text, signature text) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,pg_temp SET timezone='UTC'
AS $body$
DECLARE c jsonb; secret bytea; expected bytea; provided bytea; mismatch integer:=0; idx integer; now_epoch bigint; actor text; action text; args jsonb; result jsonb; changed integer;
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
