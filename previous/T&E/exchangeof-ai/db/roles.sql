-- db/roles.sql — the eight database roles (ADR-10, ADR-0012). Owned by P1 (Schema).
--
-- Applied twice by design: docker-compose mounts this file into
-- /docker-entrypoint-initdb.d on a FRESH volume, and `pnpm db:migrate` applies it again
-- (as the superuser) before the numbered migrations, because the init mount never runs on
-- an existing volume. Everything below is therefore idempotent — DO blocks with
-- IF NOT EXISTS, ALTER ROLE for the attributes, GRANT which is a no-op when already held.
--
--   app_migrator   owns every schema and object; runs DDL and the seed; NEVER a runtime
--                  connection. NOBYPASSRLS — it reads tenant data only through the
--                  explicit `migrator_all` policies added in 0013.
--   app_login      the one LOGIN role the application connects as. Holds no privileges of
--                  its own; it is a member of the five runtime roles and `withSession`
--                  does `SET LOCAL ROLE` to exactly one of them per transaction.
--   app_tenant     customer + provider orgs      (RLS: own tenant / own side of a market row)
--   app_staff      te_staff org                  (RLS: SELECT all, writes per policy)
--   app_compliance compliance, head_compliance    (LP-6, 25 Sep 2026: a member of app_staff —
--                  and the compliance jobs          every staff privilege and `TO app_staff`
--                                                   policy — plus the case tables and columns
--                                                   0907 takes from app_staff)
--   app_index      benchmark_admin org           (index.* + a view-only window on market.*)
--   app_regulator  regulator_readonly org        (SELECT everything, writes nothing)
--   app_auth       Better Auth's own connection; the `auth` schema only.
--
-- Invariant 14: no role has BYPASSRLS. tests/db/roles.test.ts asserts it against pg_roles.
--
-- NO PASSWORD IN THIS FILE (Round 4 · Part 3 · Stage A, lane L8; ADR-0017 §3 decision 13). The three
-- LOGIN roles are created without one, and lib/db/migrate.ts `applyRoles` sets each right after
-- this file runs, from DB_PASSWORD_APP_LOGIN / DB_PASSWORD_APP_AUTH / DB_PASSWORD_APP_MIGRATOR, sent
-- as a SCRAM-SHA-256 verifier so the plain text never reaches the server or its log. On a loopback
-- database with none of them set, the password stays the role name (the Docker-local database is
-- bound to 127.0.0.1 and holds seed data only: docs/adr/0002-deviations.md, sslmode=disable); on any
-- other host a missing, short or role-named password is refused before a statement runs. A fresh
-- Docker volume therefore has password-less login roles until the first `pnpm db:migrate` — which
-- every documented path (`pnpm db:nuke`, the CI db job, the test template) runs right away.

-- The attributes are corrected only where they are wrong (20 Oct 2026, the first hosted bootstrap). A new role
-- already has LOGIN/NOLOGIN as created and the other five off. On PG16+ a non-superuser may not even NAME
-- SUPERUSER in an ALTER ROLE ("Only roles with the SUPERUSER attribute may change the SUPERUSER attribute"), nor
-- REPLICATION or BYPASSRLS without holding them, and Neon's owner (CREATEROLE, not SUPERUSER) runs this file on a
-- hosted database: naming the attributes that were already right failed it. A role that drifted is still
-- corrected, and where the owner may not correct it the ALTER fails loudly rather than leaving it.
DO $$
DECLARE
  r text;
  fix text;
  logins text[] := ARRAY['app_migrator', 'app_login', 'app_auth'];
  nologins text[] := ARRAY['app_tenant', 'app_staff', 'app_index', 'app_regulator', 'app_compliance'];
BEGIN
  FOREACH r IN ARRAY logins LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('CREATE ROLE %I LOGIN', r);
    END IF;
    -- The password is applyRoles's (lib/db/migrate.ts), never this file's: ALTER ROLE without
    -- PASSWORD leaves whatever it last set.
    SELECT concat_ws(' ',
             CASE WHEN NOT rolcanlogin THEN 'LOGIN' END, CASE WHEN rolbypassrls THEN 'NOBYPASSRLS' END,
             CASE WHEN rolsuper THEN 'NOSUPERUSER' END, CASE WHEN rolcreatedb THEN 'NOCREATEDB' END,
             CASE WHEN rolcreaterole THEN 'NOCREATEROLE' END, CASE WHEN rolreplication THEN 'NOREPLICATION' END)
      INTO fix FROM pg_roles WHERE rolname = r;
    IF fix <> '' THEN
      EXECUTE format('ALTER ROLE %I %s', r, fix);
    END IF;
  END LOOP;

  FOREACH r IN ARRAY nologins LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('CREATE ROLE %I NOLOGIN', r);
    END IF;
    SELECT concat_ws(' ',
             CASE WHEN rolcanlogin THEN 'NOLOGIN' END, CASE WHEN rolbypassrls THEN 'NOBYPASSRLS' END,
             CASE WHEN rolsuper THEN 'NOSUPERUSER' END, CASE WHEN rolcreatedb THEN 'NOCREATEDB' END,
             CASE WHEN rolcreaterole THEN 'NOCREATEROLE' END, CASE WHEN rolreplication THEN 'NOREPLICATION' END)
      INTO fix FROM pg_roles WHERE rolname = r;
    IF fix <> '' THEN
      EXECUTE format('ALTER ROLE %I %s', r, fix);
    END IF;
  END LOOP;
END $$;

-- app_compliance is app_staff plus the compliance case data (0907). It INHERITS app_staff, so
-- every staff grant and every `TO app_staff` policy — the index barrier's restrictive ones
-- included — applies to it; SET FALSE: it has no reason to become app_staff.
GRANT app_staff TO app_compliance WITH INHERIT TRUE, SET FALSE;

-- app_login may become any of the five runtime roles and nothing else.
GRANT app_tenant, app_staff, app_index, app_regulator, app_compliance TO app_login;

-- …and it may BECOME them without INHERITING them (SECURITY-R1 SEC-055, PG16+). A plain
-- membership inherits: every privilege and RLS policy of all four roles applied to a bare
-- app_login connection before any `SET LOCAL ROLE`, so staff's SELECT-everything and the
-- index role's `index.*` were one forgotten `withSession` away. `WITH INHERIT FALSE, SET TRUE`
-- keeps `SET LOCAL ROLE` working (withSession) and takes the inheritance away.
--
-- ORDER MATTERS, and this block enforces it. The mock adapters run on the bare connection and
-- need their own grants and policies first (1202_mock_login_policies.sql): without the
-- `login_r` policy on ops.halt the CB7 gate reads zero rows and FAILS OPEN. So the switch is
-- made only once that policy exists in this database. On a fresh volume (the compose init
-- mount runs this file before any migration) the ops schema does not exist yet and the
-- membership stays inheriting; lib/db/migrate.ts applies this file again AFTER the migrations,
-- and that pass makes the switch. Never replace this with a bare `ALTER ROLE app_login
-- NOINHERIT`: on PG16+ that changes nothing for existing grants, and on its own it would be the
-- fail-open described above. Role memberships are cluster-wide: once one database has 1202,
-- every database on the cluster must be migrated to it (`pnpm db:migrate`).
-- The test reads only the catalog (pg_policies exists for a table that exists, and needs no privilege on the schema). It
-- once also asked `to_regclass('ops.halt')`, which needs USAGE on ops: a superuser has it, Neon's owner (who runs this
-- file on a hosted database and does not own the migrator's schemas) does not, and the hosted bootstrap stopped on
-- "permission denied for schema ops" (20 Oct 2026).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'ops' AND tablename = 'halt' AND policyname = 'login_r') THEN
    GRANT app_tenant, app_staff, app_index, app_regulator, app_compliance TO app_login WITH INHERIT FALSE, SET TRUE;
  END IF;
END $$;

-- The migrator owns the schemas it creates in 0001; it needs CREATE on the database.
DO $$ BEGIN
  EXECUTE format('GRANT CREATE, CONNECT, TEMPORARY ON DATABASE %I TO app_migrator', current_database());
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO app_login, app_auth', current_database());
END $$;

-- Deterministic search_path per role: nothing resolves out of `public` by accident.
ALTER ROLE app_migrator  SET search_path = core, register, desk, market, index, compliance, ledger, ops, public;
ALTER ROLE app_login     SET search_path = core, register, desk, market, index, compliance, ledger, ops, public;
ALTER ROLE app_auth      SET search_path = auth, public;

-- `public` is not a dumping ground: revoke the default CREATE from PUBLIC (PG15+ already
-- does this, kept for an older cluster) and keep the schema readable for extensions.
REVOKE CREATE ON SCHEMA public FROM PUBLIC;

-- No temporary objects for the runtime roles (SECURITY-R1 SEC-056). PUBLIC holds TEMPORARY on
-- every new database by default, and a temporary schema is searched FIRST unless a function
-- pins `pg_temp` last — so a runtime session could shadow a name a SECURITY DEFINER function
-- resolves. Nothing in the app creates a temporary table; app_migrator keeps its explicit grant
-- above.
DO $$ BEGIN
  EXECUTE format('REVOKE TEMPORARY ON DATABASE %I FROM PUBLIC', current_database());
END $$;
