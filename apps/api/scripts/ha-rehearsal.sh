#!/usr/bin/env bash
# Destructive only to containers and volumes created by this script. No existing DB connection is used.
set -Eeuo pipefail
umask 077
[[ "${KEIC_HA_REHEARSAL:-}" == DISPOSABLE_CI && "${KEIC_DISPOSABLE_DB:-}" == YES ]] || { echo 'Explicit disposable HA rehearsal required' >&2; exit 1; }
prefix="keic-ha-$(openssl rand -hex 8)"
network="$prefix-net"; primary="$prefix-primary"; standby="$prefix-standby"; recovery="$prefix-recovery"
vprimary="$prefix-primary-data"; vstandby="$prefix-standby-data"; vrecovery="$prefix-recovery-data"; varchive="$prefix-archive"
owner_secret=$(openssl rand -hex 32); repl_secret=$(openssl rand -hex 32)
echo "::add-mask::$owner_secret" >&2
echo "::add-mask::$repl_secret" >&2
cleanup(){
  docker rm -f "$primary" "$standby" "$recovery" >/dev/null 2>&1 || true
  docker volume rm "$vprimary" "$vstandby" "$vrecovery" "$varchive" >/dev/null 2>&1 || true
  docker network rm "$network" >/dev/null 2>&1 || true
}
trap cleanup EXIT
stage=setup
trap 'echo "HA rehearsal failed at $stage" >&2' ERR
image=postgres:16-bookworm
docker network create --internal "$network" >/dev/null
for volume in "$vprimary" "$vstandby" "$vrecovery" "$varchive"; do docker volume create "$volume" >/dev/null; done
docker run -d --name "$primary" --network "$network" --network-alias primary --restart=no \
 -e POSTGRES_USER=keic_ha_owner -e POSTGRES_DB=keic_ha -e POSTGRES_PASSWORD="$owner_secret" \
 -v "$vprimary:/var/lib/postgresql/data" -v "$vstandby:/standby" -v "$vrecovery:/recovery" -v "$varchive:/archive" \
 "$image" -c wal_level=replica -c max_wal_senders=8 -c max_replication_slots=4 \
 -c archive_mode=on -c "archive_command=test -f /archive/%f || cp %p /archive/%f" >/dev/null
wait_for(){
 local n
 for n in $(seq 1 90); do if "$@"; then return 0; fi; sleep 1; done
 return 1
}
sql(){ docker exec -i "$1" psql -XqAt -v ON_ERROR_STOP=1 -U keic_ha_owner -d keic_ha -c "$2"; }
ready(){ docker exec "$1" pg_isready -h 127.0.0.1 -U keic_ha_owner -d keic_ha >/dev/null 2>&1; }
is_value(){ local value; value=$(sql "$1" "$2" 2>/dev/null) || return 1; [[ "$value" == "$3" ]]; }
wait_for ready "$primary"
docker exec -u root "$primary" chown postgres:postgres /standby /recovery /archive
docker exec -u root "$primary" chmod 700 /standby /recovery /archive
stage=migrations
shopt -s nullglob
migrations=(prisma/migrations/*/migration.sql)
[[ "${#migrations[@]}" -ge 6 ]]
for migration in "${migrations[@]}"; do
 docker exec -i "$primary" psql -Xq -v ON_ERROR_STOP=1 -U keic_ha_owner -d keic_ha < "$migration" >/dev/null
done
docker exec -i "$primary" psql -Xq -v ON_ERROR_STOP=1 -U keic_ha_owner -d keic_ha < lib/synthetic/ha-fixture.sql >/dev/null
table_count=$(sql "$primary" "SELECT count(*) FROM pg_tables WHERE schemaname='public'")
[[ "$table_count" -ge 85 ]]
sql "$primary" "CREATE ROLE keic_ha_repl LOGIN REPLICATION NOSUPERUSER NOCREATEROLE NOCREATEDB PASSWORD '$repl_secret'" >/dev/null
docker exec -u postgres "$primary" sh -c 'printf "\nhost replication keic_ha_repl all scram-sha-256\n" >> "$PGDATA/pg_hba.conf"'
sql "$primary" 'SELECT pg_reload_conf()' >/dev/null
stage=physical-base-backups
# Separate data volumes; verification before starting either recovery server.
docker exec -u postgres -e PGPASSWORD="$repl_secret" "$primary" pg_basebackup -h primary -U keic_ha_repl -D /standby -X stream -R --checkpoint=fast >/dev/null
docker exec -u postgres "$primary" pg_verifybackup /standby >/dev/null
docker exec -u postgres -e PGPASSWORD="$repl_secret" "$primary" pg_basebackup -h primary -U keic_ha_repl -D /recovery -X stream --checkpoint=fast >/dev/null
docker exec -u postgres "$primary" pg_verifybackup /recovery >/dev/null
printf 'primary:5432:*:keic_ha_repl:%s\n' "$repl_secret" | docker exec -i -u postgres "$primary" sh -c 'umask 077; cat > /standby/.pgpass'
docker exec -u postgres "$primary" sh -c "printf \"\\nprimary_conninfo = 'host=primary port=5432 user=keic_ha_repl application_name=keic_ha_standby passfile=/var/lib/postgresql/data/.pgpass'\\n\" >> /standby/postgresql.auto.conf"
stage=streaming
docker run -d --name "$standby" --network "$network" --restart=no -v "$vstandby:/var/lib/postgresql/data" "$image" -c hot_standby=on -c archive_mode=off >/dev/null
wait_for ready "$standby"
wait_for is_value "$standby" 'SELECT pg_is_in_recovery()' t
wait_for is_value "$primary" "SELECT count(*) FROM pg_stat_replication WHERE application_name='keic_ha_standby' AND state='streaming'" 1
sql "$primary" "ALTER SYSTEM SET synchronous_standby_names='FIRST 1 (keic_ha_standby)'" >/dev/null
sql "$primary" "ALTER SYSTEM SET synchronous_commit='remote_apply'" >/dev/null
sql "$primary" 'SELECT pg_reload_conf()' >/dev/null
wait_for is_value "$primary" "SELECT count(*) FROM pg_stat_replication WHERE application_name='keic_ha_standby' AND sync_state='sync'" 1
wait_for is_value "$primary" 'SHOW synchronous_commit' remote_apply
stage=restore-point
sql "$primary" "INSERT INTO public.\"AuditEvent\"(id,actor,action,target,detail) VALUES('ha-committed','SYSTEM:HA-SYNTHETIC','ha.rehearsal','fixture','{\"sequence\":2,\"synthetic\":true}')" >/dev/null
wait_for is_value "$standby" "SELECT count(*) FROM public.\"AuditEvent\" WHERE id='ha-committed'" 1
sql "$primary" "SELECT pg_create_restore_point('keic_ha_target')" >/dev/null
sql "$primary" "INSERT INTO public.\"AuditEvent\"(id,actor,action,target,detail) VALUES('ha-after-target','SYSTEM:HA-SYNTHETIC','ha.rehearsal','fixture','{\"sequence\":3,\"synthetic\":true}')" >/dev/null
wait_for is_value "$standby" "SELECT count(*) FROM public.\"AuditEvent\" WHERE id LIKE 'ha-%'" 3
wal=$(sql "$primary" 'SELECT pg_walfile_name(pg_switch_wal())')
[[ "$wal" =~ ^[0-9A-F]{24}$ ]]
archive_ready(){ docker exec "$primary" test -s "/archive/$wal"; }
wait_for archive_ready
stage=fence-and-promote
start=$(date +%s%3N)
# This is explicit local fencing by stopping the only old writer, not distributed consensus.
docker stop -t 15 "$primary" >/dev/null
[[ "$(docker inspect -f '{{.State.Running}}' "$primary")" == false ]]
docker exec -u postgres "$standby" pg_ctl -D /var/lib/postgresql/data promote -w -t 60 >/dev/null
wait_for is_value "$standby" 'SELECT pg_is_in_recovery()' f
[[ "$(sql "$standby" "SELECT count(*) FROM public.\"AuditEvent\" WHERE id LIKE 'ha-%'")" == 3 ]]
sql "$standby" "INSERT INTO public.\"AuditEvent\"(id,actor,action,target,detail) VALUES('ha-new-writer','SYSTEM:HA-SYNTHETIC','ha.rehearsal','fixture','{\"sequence\":4,\"synthetic\":true}')" >/dev/null
rto_ms=$(( $(date +%s%3N) - start ))
[[ "$(sql "$standby" "SELECT count(*) FROM public.\"AuditEvent\" WHERE id='ha-new-writer'")" == 1 ]]
[[ "$(sql "$standby" "SELECT count(*) FROM pg_tables WHERE schemaname='public'")" == "$table_count" ]]
[[ "$(sql "$standby" "SELECT has_table_privilege('keic_ha_reader','public.\"AuditEvent\"','SELECT') AND NOT has_table_privilege('keic_ha_reader','public.\"Principal\"','SELECT')")" == t ]]
stage=point-in-time-recovery
# Configure the independently verified backup only after primary is fenced. Archive is mounted read-only.
docker run --rm --network none -v "$vrecovery:/var/lib/postgresql/data" --entrypoint sh "$image" -c \
 'printf "\nrestore_command = '\''cp /archive/%%f %%p'\''\nrecovery_target_name = '\''keic_ha_target'\''\nrecovery_target_action = '\''promote'\''\n" >> /var/lib/postgresql/data/postgresql.auto.conf; touch /var/lib/postgresql/data/recovery.signal; chown postgres:postgres /var/lib/postgresql/data/recovery.signal /var/lib/postgresql/data/postgresql.auto.conf'
pitr_start=$(date +%s%3N)
docker run -d --name "$recovery" --network "$network" --restart=no -v "$vrecovery:/var/lib/postgresql/data" -v "$varchive:/archive:ro" "$image" -c archive_mode=off -c synchronous_standby_names= >/dev/null
wait_for ready "$recovery"
wait_for is_value "$recovery" 'SELECT pg_is_in_recovery()' f
[[ "$(sql "$recovery" "SELECT count(*) FROM public.\"AuditEvent\" WHERE id IN ('ha-before-backup','ha-committed')")" == 2 ]]
[[ "$(sql "$recovery" "SELECT count(*) FROM public.\"AuditEvent\" WHERE id IN ('ha-after-target','ha-new-writer')")" == 0 ]]
[[ "$(sql "$recovery" "SELECT count(*) FROM pg_tables WHERE schemaname='public'")" == "$table_count" ]]
[[ "$(sql "$recovery" "SELECT has_table_privilege('keic_ha_reader','public.\"AuditEvent\"','SELECT') AND NOT has_table_privilege('keic_ha_reader','public.\"Principal\"','SELECT')")" == t ]]
pitr_ms=$(( $(date +%s%3N) - pitr_start ))
printf '{"scope":"DISPOSABLE_SAME_HOST_PHYSICAL_REPLICATION_AND_PITR","verified":true,"productionEnabled":false,"migrations":%s,"tables":%s,"baseBackupsVerified":2,"synchronousCommit":"remote_apply","oldWriterFenced":true,"acknowledgedMarkersLost":0,"acknowledgedMarkersChecked":3,"failoverMilliseconds":%s,"pitrMilliseconds":%s,"restorePoint":"keic_ha_target","postTargetMarkersExcluded":2}\n' "${#migrations[@]}" "$table_count" "$rto_ms" "$pitr_ms"
