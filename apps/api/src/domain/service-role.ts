import type {PrismaClient} from '@prisma/client';
export async function assertMaterialiserRole(db:PrismaClient){
 const [r]=await db.$queryRaw<{name:string;session:string;superuser:boolean;bypass:boolean;createDb:boolean;createRole:boolean;replication:boolean;owns:boolean;members:boolean;raw:boolean;principal:boolean;publicationWrite:boolean;ddl:boolean}[]>`
 SELECT current_user::text AS name,session_user::text AS session,rolsuper AS superuser,rolbypassrls AS bypass,rolcreatedb AS "createDb",rolcreaterole AS "createRole",rolreplication AS replication,
 EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND pg_has_role(c.relowner,'MEMBER')) AS owns,
 EXISTS(SELECT 1 FROM pg_auth_members WHERE member=pg_roles.oid) AS members,
 has_table_privilege('public."RawImportRecord"','SELECT') AS raw,
 has_table_privilege('public."Principal"','SELECT') AS principal,
 has_table_privilege('public."DataPublication"','INSERT,UPDATE,DELETE') AS "publicationWrite",
 has_schema_privilege('public','CREATE') AS ddl FROM pg_roles WHERE rolname=current_user`;
 if(!r||r.name!=='keic_materialiser'||r.session!==r.name||r.superuser||r.bypass||r.createDb||r.createRole||r.replication||r.owns||r.members||r.raw||r.principal||r.publicationWrite||r.ddl)throw Error('Materialiser database identity or privilege boundary invalid');
}

export async function assertSyntheticApiRole(db:PrismaClient){
 const [r]=await db.$queryRaw<{name:string;session:string;superuser:boolean;bypass:boolean;createDb:boolean;createRole:boolean;replication:boolean;owns:boolean;members:boolean;ddl:boolean;destructive:boolean;identityWrite:boolean;auditWrite:boolean;factWrite:boolean}[]>`
 SELECT current_user::text AS name,session_user::text AS session,rolsuper AS superuser,rolbypassrls AS bypass,rolcreatedb AS "createDb",rolcreaterole AS "createRole",rolreplication AS replication,
 EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND pg_has_role(c.relowner,'MEMBER')) AS owns,
 EXISTS(SELECT 1 FROM pg_auth_members WHERE member=pg_roles.oid) AS members,
 has_schema_privilege('public','CREATE') AS ddl,
 EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND has_table_privilege(c.oid,'DELETE,TRUNCATE,TRIGGER')) AS destructive,
 has_table_privilege('public."Principal"','INSERT,UPDATE,DELETE') OR has_table_privilege('public."RolePermission"','INSERT,UPDATE,DELETE') AS "identityWrite",
 has_table_privilege('public."AuditEvent"','UPDATE,DELETE') AS "auditWrite",
 has_table_privilege('public."FactRevision"','UPDATE,DELETE') OR has_table_privilege('public."DataPublication"','UPDATE,DELETE') AS "factWrite"
 FROM pg_roles WHERE rolname=current_user`;
 if(!r||r.name!=='keic_api_synthetic'||r.session!==r.name||r.superuser||r.bypass||r.createDb||r.createRole||r.replication||r.owns||r.members||r.ddl||r.destructive||r.identityWrite||r.auditWrite||r.factWrite)throw Error('API database identity or privilege boundary invalid');
}

export async function assertRiskEvaluatorRole(db:PrismaClient){
 const [r]=await db.$queryRaw<{name:string;session:string;privileged:boolean;owns:boolean;members:boolean;ddl:boolean;raw:boolean;subject:boolean;approvalWrite:boolean;factWrite:boolean}[]>`
 SELECT current_user::text AS name,session_user::text AS session,rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolreplication AS privileged,
 EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND pg_has_role(c.relowner,'MEMBER')) AS owns,
 EXISTS(SELECT 1 FROM pg_auth_members WHERE member=pg_roles.oid) AS members,has_schema_privilege('public','CREATE') AS ddl,
 has_table_privilege('public."RawImportRecord"','SELECT') AS raw,
 has_column_privilege('public."Principal"','subject','SELECT') AS subject,
 has_table_privilege('public."RiskRuleVersion"','INSERT,UPDATE,DELETE') AS "approvalWrite",
 has_table_privilege('public."FactRevision"','INSERT,UPDATE,DELETE') OR has_table_privilege('public."DataPublication"','INSERT,UPDATE,DELETE') AS "factWrite"
 FROM pg_roles WHERE rolname=current_user`;
 if(!r||r.name!=='keic_risk_evaluator'||r.session!==r.name||r.privileged||r.owns||r.members||r.ddl||r.raw||r.subject||r.approvalWrite||r.factWrite)throw Error('Risk evaluator database identity or privilege boundary invalid');
}
