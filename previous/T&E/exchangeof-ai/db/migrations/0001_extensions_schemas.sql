-- 0001 · extensions, the nine schemas, the clock, and the session accessors.
-- Owner P1. Corpus: integrity.md §1 (schemas as the physical information barrier), §1.13
-- (clock), §1.14 (RLS template); plan "System architecture"; ADR-10, ADR-17.
--
-- Everything in here is the floor the other thirteen migrations stand on, so it is written
-- to be re-runnable: IF NOT EXISTS / CREATE OR REPLACE throughout.

-- ── extensions ────────────────────────────────────────────────────────────────────────
-- Already installed by db/init/00-extensions.sql on a fresh volume; the guard keeps this
-- migration runnable as app_migrator (CREATE EXTENSION needs superuser).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'btree_gist') THEN
    CREATE EXTENSION btree_gist;   -- EXCLUDE USING gist over (text WITH =, tstzrange WITH &&)
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pgcrypto') THEN
    CREATE EXTENSION pgcrypto;     -- gen_random_uuid(), digest()
  END IF;
END $$;

-- ── the nine schemas ──────────────────────────────────────────────────────────────────
-- The barrier is physical: `index` is a schema of its own, granted to app_index and
-- app_regulator only (0012). `auth` is Better Auth's (0002, P2 extends).
CREATE SCHEMA IF NOT EXISTS auth;        -- Better Auth: user, session, account, organization…
CREATE SCHEMA IF NOT EXISTS core;        -- tenancy, org profile, subscriptions, documents
CREATE SCHEMA IF NOT EXISTS register;    -- Layer 0: commitments, usage, forecasts, reports
CREATE SCHEMA IF NOT EXISTS desk;        -- Layer 1: leads, deals, recovery, desk fees
CREATE SCHEMA IF NOT EXISTS market;      -- Layer 2·1: listings, slices, consent, settlement
CREATE SCHEMA IF NOT EXISTS index;       -- Layer 3: references, series, methodology, oversight
CREATE SCHEMA IF NOT EXISTS compliance;  -- KYB, sanctions, provenance, TM, ladder
CREATE SCHEMA IF NOT EXISTS ledger;      -- double-entry accounts and journals
CREATE SCHEMA IF NOT EXISTS ops;         -- audit chain, clock, halts, four-eyes, jobs, outbox

COMMENT ON SCHEMA index IS 'Layer 3. Granted to app_index and app_regulator ONLY (ADR-10). No staff or tenant role has USAGE.';

-- ── the clock (ADR-17, integrity.md §1.13) ────────────────────────────────────────────
-- `ops.now()` is the only time source in a default, a CHECK or a trigger. `DEFAULT now()`
-- on a business timestamp is forbidden: `pnpm clock advance` must move the whole system,
-- and a seeded demo must be reproducible.
CREATE TABLE IF NOT EXISTS ops.clock_override (
  only_row boolean PRIMARY KEY DEFAULT true CHECK (only_row),   -- single row by construction
  now_at   timestamptz NOT NULL,
  set_by   uuid,
  set_at   timestamptz NOT NULL DEFAULT now()                   -- infrastructure time, not business time
);

COMMENT ON TABLE ops.clock_override IS 'Dev-only clock. The trigger refuses any write unless app.env = ''dev''.';

CREATE OR REPLACE FUNCTION ops.assert_dev_clock() RETURNS trigger AS $$
BEGIN
  IF coalesce(current_setting('app.env', true), '') <> 'dev' THEN
    RAISE EXCEPTION 'ops.clock_override is dev-only (app.env=%)', coalesce(current_setting('app.env', true), '<unset>')
      USING ERRCODE = '42501';
  END IF;
  -- NEW is NULL on DELETE, and a BEFORE trigger that returns NULL CANCELS the row: a
  -- `RETURN NEW` here would silently make the clock un-resettable.
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS clock_override_dev_only ON ops.clock_override;
CREATE TRIGGER clock_override_dev_only
  BEFORE INSERT OR UPDATE OR DELETE ON ops.clock_override
  FOR EACH ROW EXECUTE FUNCTION ops.assert_dev_clock();

-- Precedence: the stored override wins (it is what `pnpm clock advance` writes and what
-- the TypeScript clock reads back); then the transaction-local app.now that withSession
-- sets from lib/clock.ts; then wall time.
CREATE OR REPLACE FUNCTION ops.now() RETURNS timestamptz AS $$
  SELECT coalesce(
    (SELECT now_at FROM ops.clock_override LIMIT 1),
    nullif(current_setting('app.now', true), '')::timestamptz,
    now()
  )
$$ LANGUAGE sql STABLE;

COMMENT ON FUNCTION ops.now() IS 'The business clock. Never `now()` on a business timestamp (ADR-17).';

-- `ops.today()` in UTC, for date columns and business-day arithmetic in triggers.
CREATE OR REPLACE FUNCTION ops.today() RETURNS date AS $$
  SELECT (ops.now() AT TIME ZONE 'UTC')::date
$$ LANGUAGE sql STABLE;

-- ── session accessors (integrity.md §1.14) ────────────────────────────────────────────
-- These read the transaction-local GUCs that lib/db/withSession.ts sets. `, true` is the
-- missing_ok form: on a connection that never went through withSession they return NULL,
-- so `tenant_id = core.current_tenant()` is NULL — not true — and RLS fails closed.
CREATE OR REPLACE FUNCTION core.current_tenant() RETURNS uuid AS $$
  SELECT nullif(current_setting('app.tenant_id', true), '')::uuid
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION core.current_user() RETURNS uuid AS $$
  SELECT nullif(current_setting('app.user_id', true), '')::uuid
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION core.current_role() RETURNS text AS $$
  SELECT nullif(current_setting('app.role', true), '')
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION core.current_org_type() RETURNS text AS $$
  SELECT nullif(current_setting('app.org_type', true), '')
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION core.current_env() RETURNS text AS $$
  SELECT coalesce(nullif(current_setting('app.env', true), ''), 'production')
$$ LANGUAGE sql STABLE;

-- The zero uuid. Used as the platform audit-chain key and as the coalesce sentinel in the
-- dedupe / EXCLUDE expressions where a nullable uuid must still be unique-comparable.
CREATE OR REPLACE FUNCTION core.zero_uuid() RETURNS uuid AS $$
  SELECT '00000000-0000-0000-0000-000000000000'::uuid
$$ LANGUAGE sql IMMUTABLE;

-- Business days (integrity.md §5 choice 11): the 10-business-day execution window and the
-- 4-business-hour screen review are measured in the listing's first-leg calendar. The
-- holiday tables 2026-2028 live in domain/clock (TypeScript); SQL needs only the
-- weekend-skipping form for advisory checks, so it is deliberately weekends-only and says so.
CREATE OR REPLACE FUNCTION ops.add_business_days(from_at timestamptz, n int) RETURNS timestamptz AS $$
DECLARE d timestamptz := from_at; left_n int := n;
BEGIN
  WHILE left_n > 0 LOOP
    d := d + interval '1 day';
    IF extract(isodow FROM d) < 6 THEN left_n := left_n - 1; END IF;
  END LOOP;
  RETURN d;
END $$ LANGUAGE plpgsql IMMUTABLE;

COMMENT ON FUNCTION ops.add_business_days(timestamptz, int) IS
  'Weekends only. National holidays live in domain/clock (TR/US 2026-2028); SQL uses this for advisory windows.';
