-- DBA review required. Run on a NEW dedicated PostgreSQL database, not an existing/shared cluster.
-- Roles are intentionally NOLOGIN. Provision independent approved logins and passwords outside Git.
-- The migration role is the dedicated database owner, never a runtime service identity.
CREATE ROLE keic_prod_migrator NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION;
CREATE ROLE keic_prod_api NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION;
CREATE ROLE keic_prod_materialiser NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION;
CREATE ROLE keic_prod_risk NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION;
CREATE ROLE keic_prod_audit NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION;
CREATE ROLE keic_prod_backup NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION;
-- No grants to these runtime roles yet. Do not grant ownership, broad table access or BYPASSRLS.
-- Database creation, CONNECT revocation, SSL enforcement and migration login provisioning are performed by the authorized DBA.
