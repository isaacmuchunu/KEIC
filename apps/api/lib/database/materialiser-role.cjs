// Explicit system materialiser grants. No raw inputs, principals, assignment mutations or published fact writes.
const readerTables=['DataPublication','PublicationEntry','FactRevision','GovernedSnapshot','ImportBatch','DataSource','Institution','AcademicPeriod','InstitutionJurisdictionMembership','EnrolmentFact','AttendanceFact','TransitionFact','WorkforceFact','CompetencyFact','FacilityFact','ICTAssetFact','ConnectivityFact','PathwayFact','InclusionFact','InclusionAccessFact','InclusionDeviceFact','InclusionStaffFact','IndicatorDefinition','AnalyticalSnapshot','AnalyticalLineage','OutboxEvent','EventReceipt'];
const ident=t=>'"'+t+'"';
const role='keic_materialiser';
const selectPolicy=(table,predicate)=>['ALTER TABLE '+ident(table)+' ENABLE ROW LEVEL SECURITY','CREATE POLICY keic_materialiser_read ON '+ident(table)+' FOR SELECT TO '+role+' USING ('+predicate+')'];
const statements=[
 'GRANT USAGE ON SCHEMA public TO '+role,
 'GRANT SELECT ON '+readerTables.map(ident).join(',')+' TO '+role,
 'GRANT INSERT ON "IndicatorDefinition","AnalyticalSnapshot","AnalyticalLineage","EventReceipt","OutboxEvent","AuditEvent" TO '+role,
 'GRANT UPDATE ("state","attempts","availableAt","leaseUntil","leaseToken","lastErrorCode","deliveredAt") ON "OutboxEvent" TO '+role,
 'CREATE POLICY keic_materialiser_published_batch ON "ImportBatch" FOR SELECT TO '+role+' USING (synthetic AND state=\'PUBLISHED\')',
 ...selectPolicy('DataPublication','synthetic'),
 ...selectPolicy('GovernedSnapshot','state=\'PUBLISHED\' AND EXISTS(SELECT 1 FROM public."ImportBatch" b WHERE b.id="batchId")'),
 ...selectPolicy('FactRevision','state=\'PUBLISHED\' AND EXISTS(SELECT 1 FROM public."GovernedSnapshot" s WHERE s.id="snapshotId")'),
 ...selectPolicy('PublicationEntry','EXISTS(SELECT 1 FROM public."FactRevision" f WHERE f.id="factId") AND EXISTS(SELECT 1 FROM public."DataPublication" p WHERE p.id="publicationId")'),
 ...['EnrolmentFact','AttendanceFact','TransitionFact','WorkforceFact','CompetencyFact','FacilityFact','ICTAssetFact','ConnectivityFact','PathwayFact','InclusionFact','InclusionAccessFact','InclusionDeviceFact','InclusionStaffFact'].flatMap(t=>selectPolicy(t,'EXISTS(SELECT 1 FROM public."FactRevision" f WHERE f.id="factId")')),
 'ALTER TABLE "AnalyticalSnapshot" ENABLE ROW LEVEL SECURITY',
 'CREATE POLICY keic_materialiser_snapshot ON "AnalyticalSnapshot" FOR ALL TO '+role+' USING (EXISTS(SELECT 1 FROM public."DataPublication" p WHERE p.id="publicationId")) WITH CHECK (EXISTS(SELECT 1 FROM public."DataPublication" p WHERE p.id="publicationId"))',
 'ALTER TABLE "AnalyticalLineage" ENABLE ROW LEVEL SECURITY',
 'CREATE POLICY keic_materialiser_lineage ON "AnalyticalLineage" FOR ALL TO '+role+' USING (EXISTS(SELECT 1 FROM public."AnalyticalSnapshot" s WHERE s.id="indicatorId") AND EXISTS(SELECT 1 FROM public."FactRevision" f WHERE f.id="factId")) WITH CHECK (EXISTS(SELECT 1 FROM public."AnalyticalSnapshot" s WHERE s.id="indicatorId") AND EXISTS(SELECT 1 FROM public."FactRevision" f WHERE f.id="factId"))',
 'ALTER TABLE "OutboxEvent" ENABLE ROW LEVEL SECURITY',
 'CREATE POLICY keic_materialiser_events_read ON "OutboxEvent" FOR SELECT TO '+role+' USING ("eventType" IN (\'snapshot.published\',\'risk.snapshots.ready\'))',
 'CREATE POLICY keic_materialiser_events_update ON "OutboxEvent" FOR UPDATE TO '+role+' USING ("eventType"=\'snapshot.published\') WITH CHECK ("eventType"=\'snapshot.published\')',
 'CREATE POLICY keic_materialiser_events_insert ON "OutboxEvent" FOR INSERT TO '+role+' WITH CHECK ("eventType"=\'risk.snapshots.ready\' AND state=\'PENDING\' AND attempts=0)',
 'ALTER TABLE "EventReceipt" ENABLE ROW LEVEL SECURITY',
 'CREATE POLICY keic_materialiser_receipt ON "EventReceipt" FOR ALL TO '+role+' USING (handler=\'keic.indicator.materialise.v1\') WITH CHECK (handler=\'keic.indicator.materialise.v1\')'
];
module.exports={role,readerTables,statements};
