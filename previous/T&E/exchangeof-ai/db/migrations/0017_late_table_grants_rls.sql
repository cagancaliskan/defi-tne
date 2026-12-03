-- 0017 · grants and RLS for tables created after 0012/0013. Owner P1 (wave-3 fixer S).
-- Corpus: plan Invariant 14 · ADR-10 · integrity.md §1.14 · orchestrator follow-up from P5-H
-- ("late-created tables miss the one-time grant/RLS loops in 0012/0013").
--
-- 0012 grants `ON ALL TABLES IN SCHEMA …` and 0013 loops over the tables that exist when it
-- runs. Both are one-shot: a table an area migration creates later gets neither, and wave 2
-- created nine. P5-H found one (compliance.appeal → 0901); the others were quieter:
-- app_regulator — "read everything, write nothing" (ADR-10) — could not read
-- desk.provider_record, desk.offer_ladder_entry, desk.manual_metric or
-- market.carve_out_proposal.
--
-- Two halves, so a fresh database and the live one converge on the same state:
--   1. DEFAULT PRIVILEGES for app_migrator (every migration runs as app_migrator): the
--      schema-wide read grants 0012 makes — app_regulator SELECT on the eight app schemas,
--      app_staff SELECT on the seven outside `index` — now attach to every future table at
--      CREATE. On a fresh database this file runs before 02xx–12xx, so their tables are
--      born with the grants.
--   2. An idempotent pass over the tables that already exist (the live database, where
--      02xx–12xx ran before this file): the same read grants, and for every table with a
--      tenant_id, ENABLE + FORCE ROW LEVEL SECURITY and any of 0013's base policies that is
--      missing. Existing policies are never dropped or rewritten — an area's own narrower
--      policy stands — and no write grant is added anywhere: several late tables are
--      deliberately append-only (register.commitment_reference, index.intake_decision,
--      market.buyer_nda_acceptance), and widening them would loosen a rule.
--
-- RLS cannot be defaulted. A future table with a tenant_id must enable it in its own
-- migration; tests/db/grants-rls-coverage.test.ts fails until it does.

-- ── 1 · future tables ─────────────────────────────────────────────────────────────────
ALTER DEFAULT PRIVILEGES FOR ROLE app_migrator IN SCHEMA core, register, desk, market, compliance, ledger, ops, index
  GRANT SELECT ON TABLES TO app_regulator;
ALTER DEFAULT PRIVILEGES FOR ROLE app_migrator IN SCHEMA core, register, desk, market, compliance, ledger, ops
  GRANT SELECT ON TABLES TO app_staff;

-- ── 2 · tables that already exist ─────────────────────────────────────────────────────
DO $$
DECLARE
  t record;
  two_sided boolean;
  tenant_expr text;
  has_policy boolean;
BEGIN
  FOR t IN
    SELECT n.nspname AS schema_name, c.relname AS table_name, c.oid,
           EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'tenant_id' AND NOT a.attisdropped) AS has_tenant
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE c.relkind IN ('r', 'p')
       AND n.nspname IN ('core', 'register', 'desk', 'market', 'compliance', 'ledger', 'ops', 'index')
       AND NOT (n.nspname = 'ops' AND c.relname = 'schema_migration')
     ORDER BY n.nspname, c.relname
  LOOP
    EXECUTE format('GRANT SELECT ON %I.%I TO app_regulator', t.schema_name, t.table_name);
    IF t.schema_name <> 'index' THEN
      EXECUTE format('GRANT SELECT ON %I.%I TO app_staff', t.schema_name, t.table_name);
    END IF;

    CONTINUE WHEN NOT t.has_tenant;

    EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY', t.schema_name, t.table_name);
    EXECUTE format('ALTER TABLE %I.%I FORCE ROW LEVEL SECURITY', t.schema_name, t.table_name);

    SELECT EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = t.oid AND p.polname = 'migrator_all') INTO has_policy;
    IF NOT has_policy THEN
      EXECUTE format('CREATE POLICY migrator_all ON %I.%I TO app_migrator USING (true) WITH CHECK (true)', t.schema_name, t.table_name);
    END IF;

    SELECT EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = t.oid AND p.polname = 'reg_r') INTO has_policy;
    IF NOT has_policy THEN
      EXECUTE format('CREATE POLICY reg_r ON %I.%I FOR SELECT TO app_regulator USING (true)', t.schema_name, t.table_name);
    END IF;

    -- The index schema is behind the barrier: no staff or tenant base policy (0013 gives
    -- index.contributor / index.licence an `index_all` for app_index instead).
    CONTINUE WHEN t.schema_name = 'index';

    SELECT EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = t.oid AND p.polname = 'staff_r') INTO has_policy;
    IF NOT has_policy THEN
      EXECUTE format('CREATE POLICY staff_r ON %I.%I FOR SELECT TO app_staff USING (true)', t.schema_name, t.table_name);
    END IF;

    SELECT EXISTS (
      SELECT 1 FROM pg_attribute a WHERE a.attrelid = t.oid AND a.attname = 'buyer_tenant_id' AND NOT a.attisdropped
    ) INTO two_sided;
    SELECT EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = t.oid AND p.polname IN ('tenant_rw', 'party_rw')) INTO has_policy;
    IF NOT has_policy THEN
      tenant_expr := CASE WHEN two_sided
        THEN '(tenant_id = core.current_tenant() OR buyer_tenant_id = core.current_tenant())'
        ELSE '(tenant_id = core.current_tenant())' END;
      EXECUTE format('CREATE POLICY %I ON %I.%I TO app_tenant USING %s WITH CHECK %s',
                     CASE WHEN two_sided THEN 'party_rw' ELSE 'tenant_rw' END,
                     t.schema_name, t.table_name, tenant_expr, tenant_expr);
    END IF;
  END LOOP;
END $$;

-- ── the migrator's own ledger is not the application's to write ───────────────────────
-- 0012's `GRANT INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA ops TO app_staff` reached
-- ops.schema_migration, which scripts/migrate.ts creates before 0001 runs. No runtime role
-- has any business rewriting which migrations were applied. (A tightening, not a loosening.)
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON ops.schema_migration FROM app_tenant, app_staff, app_index, app_regulator;
