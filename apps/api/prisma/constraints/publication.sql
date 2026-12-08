-- Append to generated disposable migration, then review permanent migration separately.
ALTER TABLE "CorrectionRequest" ADD CONSTRAINT "correction_single_target" CHECK (num_nonnulls("issueId","factId")=1);
ALTER TABLE "DataPublication" ADD CHECK (version>0);
-- Fact identity, typed measurements and published manifest entries never change.
CREATE TRIGGER keic_fact_immutable BEFORE UPDATE OR DELETE ON "FactRevision" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
CREATE TRIGGER keic_snapshot_immutable BEFORE UPDATE OR DELETE ON "GovernedSnapshot" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
CREATE TRIGGER keic_publication_immutable BEFORE UPDATE OR DELETE ON "DataPublication" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
CREATE TRIGGER keic_entry_immutable BEFORE UPDATE OR DELETE ON "PublicationEntry" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
CREATE TRIGGER keic_enrolment_immutable BEFORE UPDATE OR DELETE ON "EnrolmentFact" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
CREATE TRIGGER keic_attendance_immutable BEFORE UPDATE OR DELETE ON "AttendanceFact" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
CREATE TRIGGER keic_transition_immutable BEFORE UPDATE OR DELETE ON "TransitionFact" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
CREATE TRIGGER keic_workforce_immutable BEFORE UPDATE OR DELETE ON "WorkforceFact" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
CREATE TRIGGER keic_competency_immutable BEFORE UPDATE OR DELETE ON "CompetencyFact" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
CREATE TRIGGER keic_facility_immutable BEFORE UPDATE OR DELETE ON "FacilityFact" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
CREATE TRIGGER keic_ict_immutable BEFORE UPDATE OR DELETE ON "ICTAssetFact" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
CREATE TRIGGER keic_connectivity_immutable BEFORE UPDATE OR DELETE ON "ConnectivityFact" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
CREATE FUNCTION keic_fact_history_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW."supersedesId" IS NULL THEN
  IF NEW.revision<>1 THEN RAISE EXCEPTION 'invalid initial revision' USING ERRCODE='23514'; END IF;
 ELSE
  IF NOT EXISTS (SELECT 1 FROM "FactRevision" p WHERE p.id=NEW."supersedesId" AND p."logicalKey"=NEW."logicalKey" AND p.revision+1=NEW.revision AND p."institutionId"=NEW."institutionId" AND p."periodId"=NEW."periodId" AND p.domain=NEW.domain AND p."dimensionKey"=NEW."dimensionKey") THEN
    RAISE EXCEPTION 'invalid fact successor' USING ERRCODE='23514';
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER keic_fact_history BEFORE INSERT ON "FactRevision" FOR EACH ROW EXECUTE FUNCTION keic_fact_history_guard();
-- Published manifests are still writable by owner through INSERT: full DB sealing and
-- scoped independent steward/runtime grants remain a release blocker.

-- E10: evaluation evidence and case transition history are append-only.
CREATE TRIGGER keic_risk_evaluation_immutable BEFORE UPDATE OR DELETE ON "RiskEvaluation" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
CREATE TRIGGER keic_risk_transition_immutable BEFORE UPDATE OR DELETE ON "RiskCaseTransition" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();

-- Approved v1 rule configuration is frozen. Future retirement/revision needs reviewed transition policy.
ALTER TABLE "RiskRuleVersion" ADD CONSTRAINT "risk_independent_approval" CHECK (state <> 'APPROVED' OR ("createdBy" <> 'UNRESOLVED' AND "approvedBy" <> "createdBy" AND "approvalRationale" IS NOT NULL AND length(trim("approvalRationale")) >= 5));
CREATE FUNCTION keic_risk_rule_frozen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.state IN ('APPROVED','RETIRED') THEN
  IF TG_OP='DELETE' THEN RAISE EXCEPTION 'approved rule is immutable' USING ERRCODE='23514'; END IF;
  IF OLD.state='APPROVED' AND NEW.state='RETIRED' AND NEW."effectiveUntil">OLD."effectiveFrom" AND (to_jsonb(NEW)-'state'-'effectiveUntil')=(to_jsonb(OLD)-'state'-'effectiveUntil') THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'approved rule is immutable' USING ERRCODE='23514';
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER keic_approved_risk_rule_immutable BEFORE UPDATE OR DELETE ON "RiskRuleVersion" FOR EACH ROW EXECUTE FUNCTION keic_risk_rule_frozen();
CREATE TRIGGER keic_risk_family_immutable BEFORE UPDATE OR DELETE ON "RiskRule" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();

CREATE UNIQUE INDEX keic_risk_one_approved ON "RiskRuleVersion" ("ruleId") WHERE state='APPROVED';
CREATE UNIQUE INDEX keic_risk_one_draft ON "RiskRuleVersion" ("ruleId") WHERE state='DRAFT';
ALTER TABLE "RiskCase" ADD CHECK ("escalationLevel" BETWEEN 0 AND 3);

ALTER TABLE "RiskEvaluationFeedback" ADD CHECK (length(trim(rationale))>=5 AND length(trim("evidenceRef"))>=3);
CREATE TRIGGER keic_risk_feedback_immutable BEFORE UPDATE OR DELETE ON "RiskEvaluationFeedback" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();

-- E11 versioned proposals, decisions and transitions are append-only.
CREATE TRIGGER keic_intervention_proposal_immutable BEFORE UPDATE OR DELETE ON "InterventionProposal" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
CREATE TRIGGER keic_intervention_decision_immutable BEFORE UPDATE OR DELETE ON "InterventionDecision" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
CREATE TRIGGER keic_intervention_transition_immutable BEFORE UPDATE OR DELETE ON "InterventionTransition" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
ALTER TABLE "InterventionDecision" ADD CHECK (stage IN ('TECHNICAL','FINANCIAL'));
ALTER TABLE "InterventionProposal" ADD CHECK ("targetDirection" IS NULL OR "targetDirection" IN ('HIGHER','LOWER'));

CREATE TRIGGER keic_intervention_evidence_immutable BEFORE UPDATE OR DELETE ON "InterventionEvidence" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
ALTER TABLE "InterventionTask" ADD CHECK ("milestoneKey" BETWEEN 0 AND 20);

CREATE TRIGGER keic_outcome_immutable BEFORE UPDATE OR DELETE ON "OutcomeVerification" FOR EACH ROW EXECUTE FUNCTION keic_immutable_record();
ALTER TABLE "InterventionTask" ADD CHECK (attempt > 0);
ALTER TABLE "InterventionEvidence" ADD CHECK (attempt > 0);
