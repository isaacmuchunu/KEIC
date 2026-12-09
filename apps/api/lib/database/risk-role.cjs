// Risk evaluator is a separate trusted synthetic system identity; it cannot change rule approvals.
const materialiser=require('./materialiser-role.cjs');
const role='keic_risk_evaluator';
const readers=[...materialiser.readerTables,'RoleAssignment','AccessRole','RolePermission','Permission','DomainEntitlement','Delegation','Organisation','RiskRule','RiskRuleVersion','RiskCase','RiskEvaluation','RiskCaseTransition'];
const ident=t=>'"'+t+'"',list=t=>t.map(ident).join(',');
const scope=[
 ['RiskRule',"code LIKE 'DEMO-RISK-%'"],
 ['RiskRuleVersion','EXISTS(SELECT 1 FROM public."RiskRule" r WHERE r.id="ruleId")'],
 ['RiskCase','EXISTS(SELECT 1 FROM public."RiskRule" r WHERE r.id="ruleId")'],
 ['RiskEvaluation','EXISTS(SELECT 1 FROM public."RiskRuleVersion" v WHERE v.id="ruleVersionId") AND EXISTS(SELECT 1 FROM public."AnalyticalSnapshot" s WHERE s.id="indicatorId")'],
 ['RiskCaseTransition','EXISTS(SELECT 1 FROM public."RiskCase" c WHERE c.id="caseId")']
];
const statements=[
 'GRANT USAGE ON SCHEMA public TO '+role,
 'GRANT SELECT ON '+list(readers)+' TO '+role,
 'GRANT SELECT ("id","active") ON "Principal" TO '+role,
 'GRANT INSERT ON "AnalyticalSnapshot","AnalyticalLineage","RiskEvaluation","RiskCase","RiskCaseTransition","OutboxEvent","EventReceipt","AuditEvent" TO '+role,
 'GRANT UPDATE ("state","attempts","availableAt","leaseUntil","leaseToken","lastErrorCode","deliveredAt") ON "OutboxEvent" TO '+role,
 ...materialiser.statements.filter(s=>s.startsWith('CREATE POLICY keic_materialiser_read ')||s.startsWith('CREATE POLICY keic_materialiser_published_batch ')||s.startsWith('CREATE POLICY keic_materialiser_snapshot ')||s.startsWith('CREATE POLICY keic_materialiser_lineage ')).map(s=>s.replaceAll('keic_materialiser',role)),
 ...scope.flatMap(([table,predicate])=>[
  'ALTER TABLE '+ident(table)+' ENABLE ROW LEVEL SECURITY',
  'CREATE POLICY keic_risk_evaluator_scope ON '+ident(table)+' FOR ALL TO '+role+' USING ('+predicate+') WITH CHECK ('+predicate+')',
  'CREATE POLICY keic_api_risk_scope ON '+ident(table)+' FOR ALL TO keic_api_synthetic USING ('+predicate+') WITH CHECK ('+predicate+')'
 ]),
 'CREATE POLICY keic_risk_queue_read ON "OutboxEvent" FOR SELECT TO '+role+' USING ("eventType" IN (\'risk.snapshots.ready\',\'risk.case.opened\') AND payload @> \'{"synthetic":true}\'::jsonb)',
 'CREATE POLICY keic_risk_queue_update ON "OutboxEvent" FOR UPDATE TO '+role+' USING ("eventType"=\'risk.snapshots.ready\' AND payload @> \'{"synthetic":true}\'::jsonb) WITH CHECK ("eventType"=\'risk.snapshots.ready\' AND payload @> \'{"synthetic":true}\'::jsonb)',
 'CREATE POLICY keic_risk_queue_insert ON "OutboxEvent" FOR INSERT TO '+role+' WITH CHECK ("eventType"=\'risk.case.opened\' AND state=\'PENDING\' AND attempts=0 AND payload @> \'{"synthetic":true}\'::jsonb)',
 'CREATE POLICY keic_risk_receipt ON "EventReceipt" FOR ALL TO '+role+' USING (handler=\'keic.risk.evaluate.v1\') WITH CHECK (handler=\'keic.risk.evaluate.v1\')'
];
module.exports={role,statements};
