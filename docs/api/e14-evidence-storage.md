# E14-E.2 — Local synthetic original-file evidence

The bounded spreadsheet intake optionally retains original bytes after the private parser has verified the digest and the API has rechecked the source, contract and selected assignment and resolved every row into scope. No new public endpoint or storage credentials are introduced.

## Local configuration (Linux, disposable synthetic development only)
Create a dedicated directory owned by the API service user, mode 0700, outside the repository and web root. Use its absolute canonical path as KEIC_EVIDENCE_DIR. Set KEIC_EVIDENCE_MODE=LOCAL_SYNTHETIC for the API process. Default is DISABLED. This adapter refuses NODE_ENV=production. Do not mount any live data. Use a dedicated size-limited volume; the existing read-only container filesystem requires an explicitly provisioned writable volume.

Objects are named by SHA-256, written via exclusive temporary files with mode 0600, synced and published via atomic hard links without overwriting. Repeated identical files are verified byte-for-byte. Filesystem errors fail intake when enabled. The existing ImportBatch uploadHash links successful submissions to their content. Do not expose digest-addressed files publicly.

Filesystem and database cannot share a transaction: failed or rolled-back ingestion can leave unreferenced objects. Do not automatically delete them; reconciliation and authorised retention policy are not implemented. School-master preview is not a retained import and remains excluded. No malware scanning, encryption key management, WORM, production evidence store, download API, retention enforcement, backup integration or storage quota enforcement is claimed. Production must use separately approved storage with audited access, quarantine, encryption, retention and recovery controls.

Regression test: apps/api/test/evidence-storage.test.cjs. Run the normal API test suite on Linux. Branch CI and integration verification remain required.
