ALTER TABLE "ImportBatch" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RawImportRecord" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ValidationIssue" ENABLE ROW LEVEL SECURITY;
CREATE POLICY keic_batch_owner ON "ImportBatch" FOR ALL USING ("submittedBy"=NULLIF(current_setting('keic.actor_id',true),'')) WITH CHECK ("submittedBy"=NULLIF(current_setting('keic.actor_id',true),'') AND synthetic);
CREATE POLICY keic_raw_owner ON "RawImportRecord" FOR ALL USING (EXISTS (SELECT 1 FROM "ImportBatch" b WHERE b.id="batchId")) WITH CHECK (EXISTS (SELECT 1 FROM "ImportBatch" b WHERE b.id="batchId"));
CREATE POLICY keic_issue_owner ON "ValidationIssue" FOR ALL USING (EXISTS (SELECT 1 FROM "ImportBatch" b WHERE b.id="batchId")) WITH CHECK (EXISTS (SELECT 1 FROM "ImportBatch" b WHERE b.id="batchId"));
