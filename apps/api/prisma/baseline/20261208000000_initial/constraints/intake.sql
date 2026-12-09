ALTER TABLE "DataSource" ADD CHECK ("intakeChannel" IN ('LEGACY_SYNTHETIC','HOI','AGENCY') AND ("intakeChannel"='LEGACY_SYNTHETIC' AND "submitterOrgCode" IS NULL AND "identifierScheme" IS NULL OR "intakeChannel" IN ('HOI','AGENCY') AND "submitterOrgCode" IS NOT NULL));
ALTER TABLE "ImportBatch" ADD CHECK (("uploadHash" IS NULL AND "uploadFormat" IS NULL AND "uploadTemplate" IS NULL AND "parserVersion" IS NULL) OR ("uploadHash" IS NOT NULL AND "uploadHash" ~ '^[a-f0-9]{64}$' AND "uploadFormat" IN ('CSV','XLSX') AND "uploadTemplate" IS NOT NULL AND "parserVersion" IS NOT NULL));

CREATE FUNCTION keic_upload_provenance_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF ROW(NEW."uploadHash",NEW."uploadFormat",NEW."uploadTemplate",NEW."parserVersion") IS DISTINCT FROM ROW(OLD."uploadHash",OLD."uploadFormat",OLD."uploadTemplate",OLD."parserVersion") THEN RAISE EXCEPTION 'upload provenance immutable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER keic_upload_provenance_guard BEFORE UPDATE ON "ImportBatch" FOR EACH ROW EXECUTE FUNCTION keic_upload_provenance_guard();
