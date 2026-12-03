-- 1203 · the mock providers' record of the commitments the app knows, and the fixtures' anchor
-- day. Owner P4a (round 3 · stage 1, lane L3). Plan "make it real" Part 4a (fixtures re-dated
-- read-side) and 4c (mocks that work for data the seed did not prepare).
--
--   §1  mock.fixture_anchor — one row: the calendar day the usage/invoice fixtures are anchored
--       to. The seed writes it (the epoch's day); adapters/fixtures/index.ts reads it and moves
--       every CSV date by `diffDays('2026-09-14', anchored_on)`. No row ⇒ shift 0.
--   §2  mock.provider_commitment(ref, as_of) — the provider's answer for a commitment nobody
--       armed: found / expired / how much is left / how strong the poll is.
--   §3  the production guard, as in 1201.
--
-- WHY §2. The attestation mock (adapters/mock/attestation.ts) answered only for refs the seed
-- had armed in mock.attestation; everything else was `not_found`. So a commitment a person
-- entered through the UI could never be listed: the poll said "the provider does not know it",
-- the attested figure was 0, and the listing cap (lib/actions/market-seller/wizard.ts, 08 §2.3)
-- was 0. A real provider knows every commitment its customer holds. The stand-in for that
-- knowledge is the register itself — the commitment as it was entered — read through this
-- function, because the mock runs on the bare app_login connection (1202), which holds no
-- privilege on register.commitment and is under its row policies besides. An armed row still
-- wins (the seed's and the tests' knobs: fail_after, exhausted, a chosen remaining).
--
-- The answer, per row of register.commitment whose id is the ref (every poll site passes the
-- commitment id: wizard.ts, lib/queries/market-seller/sell.ts, lib/actions/transfers/
-- attestation.ts):
--   · found     false when the ref is not a commitment id (a non-uuid ref included — the mock
--               tests poll `p4atest-cmt-missing`, which must stay `not_found`, not a 22P02);
--   · expired   ends_on < as_of (the caller's business day; `ops.today()` when not given);
--   · remaining the instrument's units: a dollar-denominated instrument (openai_gc,
--               anthropic_pt — unit 'USD', db/seed/reference.ts) has `amount` dollars; a unit
--               instrument has floor(amount / committed_rate) whole units; NULL when the
--               commitment has no positive committed rate or its provider maps to no
--               instrument. The pure mirror is `fallbackRemaining` in
--               lib/actions/market-seller/rules.ts, and tests/db/mock-adapters.test.ts holds
--               the two to the same answer;
--   · strength  'weak' for the two instruments with no read-only capacity surface (19 §2;
--               adapters/mock/rules.ts WEAK_BY_DEFAULT_INSTRUMENTS), else 'strong'. A probe
--               receipt upgrades it in the adapter, exactly as for an armed row;
--   · remaining_unit 'USD' for a dollar instrument, else the commitment's committed_rate_unit.
-- The provider → instrument map is lib/actions/market-seller/rules.ts INSTRUMENT_FOR_PROVIDER.
--
-- Definer discipline (tests/db/definer-catalog.test.ts, A-LP8): SECURITY DEFINER, owned by
-- app_migrator (whose `migrator_all` policy from 0013 reads the register), search_path pinned,
-- every name schema-qualified, EXECUTE to app_login only (the mock's connection), never PUBLIC.
-- It returns four facts about one commitment and nothing that names its holder.
--
-- Idempotent: CREATE … IF NOT EXISTS, CREATE OR REPLACE, REVOKE then GRANT. Production: the last
-- statement drops the mock schema again (1201 dropped it; §1 re-created it), so a production
-- build carries neither the table nor the function.

CREATE SCHEMA IF NOT EXISTS mock;

-- ══ §1 · the fixtures' anchor day ════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS mock.fixture_anchor (
  id          boolean PRIMARY KEY DEFAULT true CHECK (id),
  anchored_on date NOT NULL
);

COMMENT ON TABLE mock.fixture_anchor IS
  '1203 (round 3, Part 4a): the one calendar day the provider usage/invoice fixtures are anchored to. Written by the seed (the epoch''s day); adapters/fixtures/index.ts shifts every fixture date by anchored_on − 2026-09-14. No row means no shift.';

-- 1201's default privileges already reach a table app_migrator creates in mock; said here too
-- so the grant does not depend on who ran 1201.
GRANT SELECT, INSERT, UPDATE, DELETE ON mock.fixture_anchor TO app_login;

-- ══ §2 · the provider's record of a commitment ═══════════════════════════════════════════
CREATE OR REPLACE FUNCTION mock.provider_commitment(p_ref text, p_as_of date DEFAULT NULL)
RETURNS TABLE (found boolean, expired boolean, remaining numeric, strength text, remaining_unit text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  -- Scalars, not a record, and no FOUND: the OUT column `found` shares the special
  -- variable's name, so "was there a row" is asked of a NOT NULL column instead.
  v_provider text;
  v_amount   numeric;
  v_ends_on  date;
  v_rate     numeric;
  v_unit     text;
  instrument text;
  dollars    boolean;
BEGIN
  IF p_ref IS NULL OR p_ref !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN QUERY SELECT false, false, NULL::numeric, NULL::text, NULL::text;
    RETURN;
  END IF;

  SELECT r.provider::text, r.amount, r.ends_on, r.committed_rate, r.committed_rate_unit
    INTO v_provider, v_amount, v_ends_on, v_rate, v_unit
    FROM register.commitment r
   WHERE r.id = p_ref::uuid;
  IF v_provider IS NULL THEN
    RETURN QUERY SELECT false, false, NULL::numeric, NULL::text, NULL::text;
    RETURN;
  END IF;

  -- lib/actions/market-seller/rules.ts INSTRUMENT_FOR_PROVIDER, restated.
  instrument := CASE v_provider
    WHEN 'azure_foundry' THEN 'azure_ptu'
    WHEN 'openai'        THEN 'openai_gc'
    WHEN 'google_vertex' THEN 'vertex_gsu'
    WHEN 'aws_bedrock'   THEN 'bedrock_pt'
    WHEN 'anthropic'     THEN 'anthropic_pt'
    WHEN 'together'      THEN 'neocloud_top'
  END;
  dollars := coalesce(instrument IN ('openai_gc', 'anthropic_pt'), false);

  RETURN QUERY SELECT
    true,
    v_ends_on < coalesce(p_as_of, ops.today()),
    CASE
      WHEN instrument IS NULL THEN NULL::numeric
      WHEN dollars THEN greatest(v_amount, 0)
      WHEN v_rate IS NULL OR v_rate <= 0 THEN NULL::numeric
      ELSE greatest(floor(v_amount / v_rate), 0)
    END,
    CASE WHEN dollars THEN 'weak' ELSE 'strong' END,
    CASE WHEN dollars THEN 'USD' ELSE v_unit END;
END $fn$;

COMMENT ON FUNCTION mock.provider_commitment(text, date) IS
  '1203 (round 3, Part 4c): the mock provider''s record of a commitment nobody armed in mock.attestation — found, expired (ends_on < as_of, default ops.today()), remaining (dollar instruments: amount; unit instruments: floor(amount / committed_rate)), default strength, unit. EXECUTE app_login (adapters/mock/attestation.ts); a production build has no mock schema.';

REVOKE ALL ON FUNCTION mock.provider_commitment(text, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION mock.provider_commitment(text, date) TO app_login;

-- ══ §3 · the production guard (1201) ═════════════════════════════════════════════════════
DO $$
BEGIN
  IF coalesce(current_setting('app.env', true), '') = 'production' THEN
    DROP SCHEMA mock CASCADE;
    RAISE NOTICE 'mock schema dropped: app.env = production (1203_mock_fixture_anchor_provider_record.sql)';
  END IF;
END $$;
