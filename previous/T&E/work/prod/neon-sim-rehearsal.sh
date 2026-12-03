#!/usr/bin/env bash
# Rehearses the HOSTED bootstrap (go-live step 9) and the walkthrough seed (step 10) on a throwaway local Postgres 17
# whose database owner is shaped like Neon's neondb_owner: LOGIN CREATEROLE CREATEDB REPLICATION BYPASSRLS, NOT a
# superuser, owning a fresh database in a fresh cluster (roles are cluster-wide, so the project's usual container,
# whose app_* roles a superuser made, cannot stand in). 20 Oct 2026: the first Neon bootstrap failed on db/roles.sql
# naming NOSUPERUSER as a non-superuser; this proves the fix and looks for the next such assumption.
# Every value here is a throwaway made at run time; nothing touches Neon, ~/.exchangeofai or the repo's .env.
#   bash work/prod/neon-sim-rehearsal.sh [--seed]      (the container is removed at the end, pass or fail)
set -uo pipefail
APP="/Users/cagancaliskan/Desktop/T&E/exchangeof-ai"
NAME=eoa-neon-sim
PORT=5440
SEED=${1:-}

if lsof -nP -iTCP:$PORT -sTCP:LISTEN >/dev/null 2>&1; then echo "port $PORT is busy; stopping"; exit 1; fi
SUPER=$(openssl rand -hex 16); OWNER=$(openssl rand -hex 16)
cleanup() { docker rm -f "$NAME" >/dev/null 2>&1; echo "rehearsal container removed"; }
trap cleanup EXIT

docker run -d --rm --name "$NAME" -e POSTGRES_PASSWORD="$SUPER" -p 127.0.0.1:$PORT:5432 postgres:17 >/dev/null || exit 1
for i in $(seq 1 60); do docker exec "$NAME" pg_isready -U postgres >/dev/null 2>&1 && break; sleep 1; done
sleep 2
SU="postgres://postgres:$SUPER@127.0.0.1:$PORT/postgres"
psql "$SU" -X -q -v ON_ERROR_STOP=1 \
  -c "CREATE ROLE neondb_owner LOGIN CREATEROLE CREATEDB REPLICATION BYPASSRLS PASSWORD '$OWNER'" \
  -c "CREATE DATABASE neondb OWNER neondb_owner" || exit 1
echo "cluster ready: neondb owned by neondb_owner (not a superuser)"

export DOTENV_CONFIG_PATH=/dev/null
export DB_PASSWORD_APP_LOGIN=$(openssl rand -hex 32) DB_PASSWORD_APP_AUTH=$(openssl rand -hex 32) DB_PASSWORD_APP_MIGRATOR=$(openssl rand -hex 32)
export DATABASE_ADMIN_URL="postgres://neondb_owner:$OWNER@127.0.0.1:$PORT/neondb"
export DATABASE_MIGRATOR_URL="postgres://app_migrator:$DB_PASSWORD_APP_MIGRATOR@127.0.0.1:$PORT/neondb"
cd "$APP" || exit 1

echo "== bootstrap (staging), first run"
APP_ENV=staging pnpm exec tsx scripts/db-bootstrap.ts --tier staging 2>&1 | tail -15
rc=${PIPESTATUS[0]}; [ "$rc" = 0 ] || { echo "BOOTSTRAP FAILED (exit $rc)"; exit 1; }
echo "== bootstrap again (idempotent)"
APP_ENV=staging pnpm exec tsx scripts/db-bootstrap.ts --tier staging 2>&1 | tail -4
rc=${PIPESTATUS[0]}; [ "$rc" = 0 ] || { echo "SECOND BOOTSTRAP FAILED (exit $rc)"; exit 1; }

echo "== the roles as the app sees them"
psql "$DATABASE_ADMIN_URL" -X -A -c "select rolname, rolsuper, rolbypassrls, rolcreaterole, rolcreatedb, rolreplication, rolcanlogin from pg_roles where rolname like 'app\_%' order by 1" \
  -c "select r.rolname as member, g.rolname as role, m.inherit_option, m.set_option from pg_auth_members m join pg_roles r on r.oid=m.member join pg_roles g on g.oid=m.roleid where r.rolname like 'app\_%' order by 1,2"

if [ "$SEED" = "--seed" ]; then
  echo "== walkthrough seed"
  export MOCK_CLOCK=0 NODE_OPTIONS=--max-old-space-size=3072
  export DATABASE_URL="postgres://app_login:$DB_PASSWORD_APP_LOGIN@127.0.0.1:$PORT/neondb"
  export DATABASE_AUTH_URL="postgres://app_auth:$DB_PASSWORD_APP_AUTH@127.0.0.1:$PORT/neondb"
  export REPORT_TOKEN_PEPPER=$(openssl rand -hex 32) SEED_PASSWORD="rehearsal-$(openssl rand -hex 8)" SEED_STAFF_PASSWORD="staff-$(openssl rand -hex 8)"
  start=$(date +%s)
  SEED_SCENARIO=walkthrough pnpm db:seed 2>&1 | tail -12
  rc=${PIPESTATUS[0]}; echo "seed exit $rc in $(( $(date +%s) - start )) s"
  [ "$rc" = 0 ] || { echo "SEED FAILED"; exit 1; }
  psql "$DATABASE_MIGRATOR_URL" -X -A -t -c "select 'size '||pg_size_pretty(pg_database_size(current_database()))" -c "select 'clock pins '||count(*) from ops.clock_override"
fi
echo "REHEARSAL PASSED"
