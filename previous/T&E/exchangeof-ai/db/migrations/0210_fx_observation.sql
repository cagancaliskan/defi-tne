-- 0210 · FX of record: the published observations and the rate chosen from them (Round 4 · Part 3 · Stage A, lane L6;
-- ADR-0017 §3 decision 11; CONNECT LIST row 11). Owner A-register (the register's 02xx range).
--
-- WHY. `register.fx_rate` has always held ONE figure per pair per day with a free-text `source`; today a person types it
-- (Desk › Reference) and the seed fills a random walk. The real venue prices in TRY on a rate somebody can name: the
-- Central Bank of the Republic of Türkiye's bulletin, cross-checked against the ECB's, filed under a rule the
-- accountant chose (founder F10). The job `fx_ingest` (1013, lib/jobs/fx-ingest.ts) files what it read here first, and
-- the rate of record second, so the rate always points at the published figure it was taken from.
--
-- WHAT IT ADDS.
--   1. register.fx_observation — what a central bank PUBLISHED, once, as published. One row per source, figure, pair
--      and the publisher's own date; written by the job and never rewritten (app_staff holds INSERT and SELECT only):
--      if a bulletin is later corrected, the first reading stands and the correction is a person's dated entry. The
--      sha-256 of the document it came from rides on the row, so the figure can be re-derived from the archive.
--        tcmb: forex_buying | forex_selling | banknote_buying | banknote_selling, USD/TRY and EUR/TRY, TRY per ONE unit
--        ecb:  reference, EUR/USD and EUR/TRY (units of the quote per ONE euro) — the cross-check's inputs
--   2. register.fx_rate.source_observation_id — the observation a rate of record cites (NULL for a rate a person typed
--      and for the seed's).
--   3. register.fx_rate.policy — the rule that chose it: `tcmb/forex_buying/same_day` (source/figure/day) for the job's
--      rate, `seed:synthetic` for the seed's random walk, NULL for a person's. The real adapter
--      (adapters/real/fx) never answers from a `seed:synthetic` rate; the seed's `source` text carries the same tag.
--   4. register.fx_file_rate(observation, day, policy, source) — SECURITY DEFINER, app_staff only: the job's one door to
--      file a rate of record. 0304's author trigger stamps `entered_by` from the signed-in person and refuses a write
--      with none (right for a rate a person types, wrong for a job), and it is created AFTER this file on a fresh
--      database, so it cannot be replaced from here; the definer runs as the migrator, which that trigger lets through,
--      and the rate's VALUE comes from the observation it cites, not from the caller. A second trigger
--      (fx_rate_provenance) lets nobody else write `source_observation_id` or `policy`, and fixes a cited rate.
--
-- Global like register.fx_rate: no tenant_id, so no RLS. SELECT reaches app_staff and app_regulator by 0017's default
-- privileges and is granted again below so a live database converges. app_tenant has no grant at all on the table
-- (the tenant surfaces read fx_rate, which already carries the cited source).
--
-- Idempotent: IF NOT EXISTS, CREATE OR REPLACE, DROP TRIGGER IF EXISTS, guarded constraints. Needs 0005 (fx_rate),
-- core.current_user() and ops.now(); nothing from 0304, which runs after it on a fresh database and before it on a live one.
-- Re-applies cleanly.

CREATE TABLE IF NOT EXISTS register.fx_observation (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source         text NOT NULL CHECK (source IN ('tcmb', 'ecb')),
  kind           text NOT NULL CHECK (kind IN ('forex_buying', 'forex_selling', 'banknote_buying', 'banknote_selling', 'reference')),
  base           char(3) NOT NULL CHECK (base ~ '^[A-Z]{3}$'),
  quote          char(3) NOT NULL CHECK (quote ~ '^[A-Z]{3}$'),
  -- The publisher's own date for the figure (the bulletin's date), not the day it was fetched.
  rate_date      date NOT NULL,
  -- lint-schema: allow rate a rate's currencies are the base/quote pair above, not a sibling column.
  rate           numeric(20,10) NOT NULL,
  -- TCMB's `Bulten_No` ('2026/195'); NULL for the ECB, which numbers nothing.
  bulletin_no    text,
  -- sha-256 (hex) of the document the figure was read from.
  payload_sha256 char(64) NOT NULL CHECK (payload_sha256 ~ '^[0-9a-f]{64}$'),
  fetched_at     timestamptz NOT NULL DEFAULT ops.now(),
  UNIQUE (source, kind, base, quote, rate_date),
  CONSTRAINT fx_observation_positive CHECK (rate > 0),
  CONSTRAINT fx_observation_pair CHECK (base <> quote),
  CONSTRAINT fx_observation_kind_of_source CHECK ((source = 'tcmb') = (kind <> 'reference'))
);

GRANT SELECT, INSERT ON register.fx_observation TO app_staff;
GRANT SELECT ON register.fx_observation TO app_regulator;
REVOKE UPDATE, DELETE, TRUNCATE ON register.fx_observation FROM app_staff;

ALTER TABLE register.fx_rate ADD COLUMN IF NOT EXISTS source_observation_id uuid REFERENCES register.fx_observation(id);
ALTER TABLE register.fx_rate ADD COLUMN IF NOT EXISTS policy text;

DO $$ BEGIN
  ALTER TABLE register.fx_rate ADD CONSTRAINT fx_rate_policy_shape
    CHECK (policy IS NULL OR policy = 'seed:synthetic' OR policy ~ '^[a-z]+/[a-z_]+/[a-z_]+$');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE register.fx_rate ADD CONSTRAINT fx_rate_observation_has_policy
    CHECK (source_observation_id IS NULL OR (policy IS NOT NULL AND policy <> 'seed:synthetic'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS fx_rate_source_observation_idx ON register.fx_rate (source_observation_id) WHERE source_observation_id IS NOT NULL;

-- The seed's random walk, tagged (rows written before this migration say `mock_fx`). Runs as app_migrator, which the
-- author trigger lets through. The tag is the same word in `policy` and at the head of `source`.
UPDATE register.fx_rate
   SET policy = 'seed:synthetic',
       source = regexp_replace(source, '^mock_fx', 'seed:synthetic')
 WHERE source LIKE 'mock\_fx%' AND source_observation_id IS NULL AND policy IS NULL;

-- ── the job's door: a rate of record is filed from an observation, never typed ──────────────────────────────────────
-- 0304's author trigger (register.reference_entered_by, created AFTER this file on a fresh database, so it cannot be
-- replaced from here) stamps `entered_by` from the signed-in person and refuses a write with none: right for a rate a
-- person types, wrong for a job. The job therefore files through this SECURITY DEFINER function, which runs as the
-- migrator (the trigger lets the migrator through, `entered_by` stays NULL = "not a person") and does the one thing a
-- rate of record is allowed to be: the figure of a published observation, under the day its policy names.
--   · the VALUE is read from the observation, not passed in: the rate cannot disagree with the figure it cites;
--   · only the central bank's figure is a rate of record (the ECB is the cross-check, ADR-0017 §3 decision 11);
--   · the day is the bulletin's own or the next one (FX_RECORD_DAY same_day | previous_day);
--   · a signed-in person is refused: a rate a human typed can never pose as a central bank's (the Desk's own form
--     is the person's door, and it carries their name);
--   · a rate already filed for the day, by anyone, stands: the answer is NULL, and nothing is overwritten.
CREATE OR REPLACE FUNCTION register.fx_file_rate(p_observation uuid, p_rate_date date, p_policy text, p_source text) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  o register.fx_observation%ROWTYPE;
  filed uuid;
BEGIN
  IF core.current_user() IS NOT NULL THEN
    RAISE EXCEPTION 'rate_of_record_is_the_jobs: a rate that cites a published observation is filed by the ingest job, not by a person'
      USING ERRCODE = '42501';
  END IF;
  SELECT * INTO o FROM register.fx_observation WHERE id = p_observation;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'fx_observation_unknown: no observation %', p_observation USING ERRCODE = '23503';
  END IF;
  IF o.source <> 'tcmb' THEN
    RAISE EXCEPTION 'rate_of_record_source: the rate of record is the central bank''s figure; the ECB is the cross-check' USING ERRCODE = '42501';
  END IF;
  IF p_rate_date NOT IN (o.rate_date, o.rate_date + 1) THEN
    RAISE EXCEPTION 'rate_of_record_day: a bulletin of % is the rate of that day or of the next, not of %', o.rate_date, p_rate_date USING ERRCODE = '22023';
  END IF;
  INSERT INTO register.fx_rate (base, quote, rate_date, rate, source, source_observation_id, policy)
  VALUES (o.base, o.quote, p_rate_date, o.rate, p_source, o.id, p_policy)
  ON CONFLICT (base, quote, rate_date) DO NOTHING
  RETURNING id INTO filed;
  RETURN filed;
END
$fn$;

REVOKE ALL ON FUNCTION register.fx_file_rate(uuid, date, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION register.fx_file_rate(uuid, date, text, text) TO app_staff;

-- ── provenance cannot be typed in or edited ──────────────────────────────────────────────────────────────────────────
-- Only the migrator (the definer door above, the seed, a migration) may write `source_observation_id` or `policy`, and
-- once a rate cites an observation its value, pair, day and citation are fixed. A person who disagrees with a rate of
-- record enters a dated rate of their own (Desk › Reference) on another day, or the day's rate is corrected by a new
-- observation and a new migration — never by an UPDATE.
CREATE OR REPLACE FUNCTION register.fx_rate_provenance() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  IF pg_has_role(current_user, 'app_migrator', 'MEMBER') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.source_observation_id IS NOT NULL OR NEW.policy IS NOT NULL THEN
      RAISE EXCEPTION 'rate_of_record_is_the_jobs: a rate that cites an observation or carries a policy tag is filed through register.fx_file_rate(), by the ingest job'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.source_observation_id IS DISTINCT FROM OLD.source_observation_id OR NEW.policy IS DISTINCT FROM OLD.policy THEN
    RAISE EXCEPTION 'rate_of_record_fixed: the observation a rate cites and the policy that chose it are never rewritten'
      USING ERRCODE = '42501';
  END IF;
  IF OLD.source_observation_id IS NOT NULL
     AND (NEW.rate IS DISTINCT FROM OLD.rate OR NEW.base IS DISTINCT FROM OLD.base OR NEW.quote IS DISTINCT FROM OLD.quote
          OR NEW.rate_date IS DISTINCT FROM OLD.rate_date) THEN
    RAISE EXCEPTION 'rate_of_record_fixed: a rate taken from a published observation is not edited; enter a dated rate of your own'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$fn$;

DROP TRIGGER IF EXISTS fx_rate_provenance ON register.fx_rate;
CREATE TRIGGER fx_rate_provenance
  BEFORE INSERT OR UPDATE ON register.fx_rate
  FOR EACH ROW EXECUTE FUNCTION register.fx_rate_provenance();
