-- Append-only indexes for reverse publication membership joins and actor-scoped intake.
CREATE INDEX "ImportBatch_submittedBy_domain_purpose_createdAt_idx" ON "ImportBatch"("submittedBy","domain","purpose","createdAt");
CREATE INDEX "PublicationEntry_factId_logicalKey_idx" ON "PublicationEntry"("factId","logicalKey");
