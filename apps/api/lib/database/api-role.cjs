// Trusted synthetic application role, NOT a production tenant boundary. Explicit table and mutation allowlists.
const role='keic_api_synthetic';
const reference=['Organisation','Jurisdiction','Institution','Principal','AccessRole','Permission','RolePermission','RoleAssignment','DomainEntitlement','ApprovalAuthority','Delegation','JurisdictionRelationship','JurisdictionGeometryVersion','AdministrativeBoundary','JurisdictionCrosswalk','InstitutionIdentifier','InstitutionLevel','InstitutionJurisdictionMembership','CurriculumVersion','AcademicPeriod','GradeReference','LearningAreaReference','SeniorPathwayReference','SeniorCombinationReference','CompetencyGraphReference','DataSource','SourceContract'];
const typed=['EnrolmentFact','AttendanceFact','TransitionFact','WorkforceFact','CompetencyFact','FacilityFact','ICTAssetFact','ConnectivityFact','PathwayFact','InclusionFact','InclusionAccessFact','InclusionDeviceFact','InclusionStaffFact'];
const publication=['ImportBatch','RawImportRecord','ValidationIssue','GovernedSnapshot','FactRevision','CorrectionRequest','DataPublication','PublicationEntry',...typed];
const workflow=['AuditEvent','IndicatorDefinition','AnalyticalSnapshot','AnalyticalLineage','RiskRule','RiskRuleVersion','RiskEvaluation','RiskCase','RiskCaseTransition','Intervention','InterventionProposal','InterventionDecision','InterventionTransition','InterventionTask','InterventionEvidence','OutcomeVerification','NotificationRecord','OutboxEvent','RiskEvaluationFeedback','QaVisit','QaFinding','QaVisitEvent','ReportDocument','ReportDocumentEvent','ScenarioRun','ScenarioEvent','ModelEvaluation','ModelEvaluationEvent','ModelMonitoringCheck','GovernedModelVersion','GovernedModelEvent','GovernedModelCheck'];
const readers=[...reference,...publication,...workflow];
const inserts=['Institution','InstitutionLevel','InstitutionJurisdictionMembership','RoleAssignment','DomainEntitlement','DataSource',...publication,'AuditEvent','RiskRule','RiskRuleVersion','RiskEvaluation','RiskCase','RiskCaseTransition','Intervention','InterventionProposal','InterventionDecision','InterventionTransition','InterventionTask','InterventionEvidence','OutcomeVerification','NotificationRecord','OutboxEvent','RiskEvaluationFeedback','QaVisit','QaFinding','QaVisitEvent','ReportDocument','ReportDocumentEvent','ScenarioRun','ScenarioEvent','ModelEvaluation','ModelEvaluationEvent','ModelMonitoringCheck','GovernedModelVersion','GovernedModelEvent','GovernedModelCheck'];
const updates={
 RoleAssignment:['revokedAt'],ImportBatch:['state','approvedBy','approvedAt'],ValidationIssue:['state','resolvedBy','resolvedAt','resolution'],CorrectionRequest:['state','decidedBy','decidedAt','decisionReason'],
 RiskRuleVersion:['state','effectiveUntil','effectiveFrom','approvedBy','approvedAt','approvalRationale'],
 RiskCase:['state','ownerId','reviewDueAt','escalationLevel','version','closedAt','updatedAt'],
 Intervention:['state','version','deadline','updatedAt'],InterventionTask:['state','version','completedAt','attempt'],NotificationRecord:['readAt'],
 QaVisit:['state','version','attempt'],ReportDocument:['state','version'],ScenarioRun:['state','version'],ModelEvaluation:['state','version'],GovernedModelVersion:['state','revision']
};
const ident=t=>'"'+t+'"',list=t=>t.map(ident).join(',');
const policy=(table,predicate)=>['ALTER TABLE '+ident(table)+' ENABLE ROW LEVEL SECURITY','CREATE POLICY keic_api_synthetic_access ON '+ident(table)+' FOR ALL TO '+role+' USING ('+predicate+') WITH CHECK ('+predicate+')'];
const statements=[
 'GRANT USAGE ON SCHEMA public TO '+role,
 'GRANT SELECT ON '+list(readers)+' TO '+role,
 'GRANT INSERT ON '+list(inserts)+' TO '+role,
 ...Object.entries(updates).map(([table,cols])=>'GRANT UPDATE ('+list(cols)+') ON '+ident(table)+' TO '+role),
 ...policy('ImportBatch','synthetic'),
 ...policy('DataPublication','synthetic'),
 ...policy('GovernedSnapshot','EXISTS(SELECT 1 FROM public."ImportBatch" b WHERE b.id="batchId")'),
 ...policy('FactRevision','EXISTS(SELECT 1 FROM public."GovernedSnapshot" s WHERE s.id="snapshotId")'),
 ...policy('PublicationEntry','EXISTS(SELECT 1 FROM public."DataPublication" p WHERE p.id="publicationId") AND EXISTS(SELECT 1 FROM public."FactRevision" f WHERE f.id="factId")'),
 ...typed.flatMap(t=>policy(t,'EXISTS(SELECT 1 FROM public."FactRevision" f WHERE f.id="factId")')),
 ...policy('AnalyticalSnapshot','EXISTS(SELECT 1 FROM public."DataPublication" p WHERE p.id="publicationId")'),
 ...policy('AnalyticalLineage','EXISTS(SELECT 1 FROM public."AnalyticalSnapshot" s WHERE s.id="indicatorId") AND EXISTS(SELECT 1 FROM public."FactRevision" f WHERE f.id="factId")'),
 ...policy('OutboxEvent','payload @> \'{"synthetic":true}\'::jsonb')
];
module.exports={role,readers,inserts,updates,statements};
