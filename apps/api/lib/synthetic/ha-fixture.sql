-- Disposable HA rehearsal only. Never insert these into an operational database.
INSERT INTO public."AuditEvent"(id,actor,action,target,detail) VALUES
('ha-before-backup','SYSTEM:HA-SYNTHETIC','ha.rehearsal','fixture','{"sequence":1,"synthetic":true}'::jsonb);
CREATE ROLE keic_ha_reader NOLOGIN NOSUPERUSER NOCREATEROLE NOCREATEDB NOINHERIT NOBYPASSRLS NOREPLICATION;
GRANT USAGE ON SCHEMA public TO keic_ha_reader;
GRANT SELECT ON public."AuditEvent" TO keic_ha_reader;
