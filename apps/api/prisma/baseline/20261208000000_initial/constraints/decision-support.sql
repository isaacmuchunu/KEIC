-- Reviewed migration fragment; not automatically applied.
-- Active case uniqueness excludes terminal cases; reopen conflicts must be handled transactionally.
CREATE UNIQUE INDEX "RiskCase_active_fingerprint_key" ON "RiskCase" (fingerprint)
WHERE state NOT IN ('DISMISSED','CLOSED');
ALTER TABLE "RiskRuleVersion" ADD CHECK (version > 0 AND "minimumCoverage" BETWEEN 0 AND 100 AND ("maxAgeHours" IS NULL OR "maxAgeHours" > 0) AND ("effectiveUntil" IS NULL OR "effectiveUntil" > "effectiveFrom"));
ALTER TABLE "RiskRuleVersion" ADD CHECK (state <> 'APPROVED' OR ("approvedBy" IS NOT NULL AND "approvedAt" IS NOT NULL));
ALTER TABLE "RiskEvaluation" ADD CHECK (coverage IS NULL OR coverage BETWEEN 0 AND 100);
ALTER TABLE "RiskEvaluation" ADD CHECK (result <> 'BREACH' OR ("observedValue" IS NOT NULL AND "caseId" IS NOT NULL));
ALTER TABLE "RiskCase" ADD CHECK (version >= 0);
ALTER TABLE "RiskCaseTransition" ADD CHECK (sequence >= 0 AND length(trim(rationale)) > 0);
ALTER TABLE "Intervention" ADD CHECK (version >= 0);
ALTER TABLE "InterventionProposal" ADD CHECK (revision > 0 AND ("estimatedCost" IS NULL OR "estimatedCost" >= 0));
ALTER TABLE "InterventionDecision" ADD CHECK (length(trim(rationale)) > 0);
ALTER TABLE "InterventionTransition" ADD CHECK (sequence >= 0 AND length(trim(rationale)) > 0);
ALTER TABLE "InterventionTask" ADD CONSTRAINT "task_proposal_same_intervention" FOREIGN KEY ("proposalId","interventionId") REFERENCES "InterventionProposal"(id,"interventionId") ON DELETE RESTRICT;
ALTER TABLE "InterventionTask" ADD CHECK (version >= 0 AND (state <> 'COMPLETED' OR "completedAt" IS NOT NULL));
ALTER TABLE "OutcomeVerification" ADD CHECK ("baselineId" <> "followupId" AND length(trim(conclusion)) > 0 AND length(trim(limitations)) > 0);
ALTER TABLE "OutboxEvent" ADD CHECK (attempts >= 0 AND "schemaVersion" > 0 AND "aggregateVersion" >= 0);
ALTER TABLE "OutboxEvent" ADD CHECK (state <> 'PROCESSING' OR ("leaseUntil" IS NOT NULL AND "leaseToken" IS NOT NULL));
-- Application services must still enforce temporal authority, proposal version, separation of duties,
-- scopeKey canonicalization, history transitions, same-scope outcome comparisons, and append-only grants.
