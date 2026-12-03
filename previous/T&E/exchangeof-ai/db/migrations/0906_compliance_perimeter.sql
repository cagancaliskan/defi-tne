-- 0906 · the compliance perimeter — Layer 1/compliance (+ desk.lead, noted below). Owner SEC-L5
-- (compliance range 09xx, assigned by SECURITY-R1 §4). 24 Sep 2026. SECURITY-R1 SEC-008,
-- SEC-025, SEC-043, SEC-052, SEC-053.
--
-- No 0014 object is touched, so no `reapply-after` line. Idempotent end to end (ADD COLUMN IF
-- NOT EXISTS, CREATE TABLE/INDEX IF NOT EXISTS, CREATE OR REPLACE, DROP … IF EXISTS then
-- CREATE, GRANT/REVOKE).

-- ══ 1 · A sanctions disposition can be saved, once (SEC-008) ════════════════════════════
-- THE DEFECT. `disposeScreenAction` UPDATEs `compliance.sanctions_screen` as app_staff, and
-- 0012:123-135 revokes UPDATE on the table from every runtime role with no column grant
-- anywhere: every disposition failed 42501 (tests/db/compliance-perimeter.test.ts proves it
-- against the pre-0906 grants before asserting the fix). The screen itself — who, which
-- lists, which result, when — stays append-only.
--
-- THE FIX. A column grant on the three disposition columns only, and a RESTRICTIVE UPDATE
-- policy that admits a row only while it is undisposed and only into a complete disposition
-- (text, who, when). A second disposition finds no row (the action answers `already_decided`).
ALTER TABLE compliance.sanctions_screen ADD COLUMN IF NOT EXISTS disposed_at timestamptz;

-- Fix round (verifier 3 #11): the analyst's finding, as a code the halt can act on. A free-text
-- disposition could not tell an upheld hit from a false positive, so every disposed HIT opened
-- the seller halt and a false positive took a four-eyes restore to undo. `confirmed` opens the
-- halt; `false_positive` records the analyst's reason and opens nothing. NULL only on a row
-- disposed before this column existed (and on a clear or near-miss result).
ALTER TABLE compliance.sanctions_screen ADD COLUMN IF NOT EXISTS disposition_outcome text;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sanctions_disposition_outcome' AND conrelid = 'compliance.sanctions_screen'::regclass) THEN
    ALTER TABLE compliance.sanctions_screen
      ADD CONSTRAINT sanctions_disposition_outcome CHECK (disposition_outcome IS NULL OR disposition_outcome IN ('confirmed', 'false_positive'));
  END IF;
END $$;

GRANT UPDATE (disposition, disposed_by, disposed_at, disposition_outcome) ON compliance.sanctions_screen TO app_staff;

DROP POLICY IF EXISTS staff_dispose_once ON compliance.sanctions_screen;
CREATE POLICY staff_dispose_once ON compliance.sanctions_screen AS RESTRICTIVE FOR UPDATE TO app_staff
  USING (disposition IS NULL)
  WITH CHECK (disposition IS NOT NULL AND disposed_by IS NOT NULL AND disposed_at IS NOT NULL
              AND (result <> 'hit' OR disposition_outcome IS NOT NULL));

COMMENT ON POLICY staff_dispose_once ON compliance.sanctions_screen IS
  'SECURITY-R1 SEC-008: a screen is disposed once, completely (text, who, when); the screen itself stays append-only (0012).';

-- ══ 2 · compliance.screen_attempt — every price screen, append-only (SEC-025) ═══════════
-- THE DEFECT. `runScreenAction` re-runs on the same intake draft and overwrites
-- `market.listing.screen_band`; the "reds in 30 days" ladder counts CURRENT bands, so one
-- draft is an unlimited red → green oracle, and a quote price was never screened at all.
--
-- THE TABLE (this lane); THE WRITERS (W2-L4's wizard price check, L3's quote/Mode 1 screen):
-- every attempt is one row, written in the platform's staff transaction that already records
-- the band (lib/actions/market-seller/wizard.ts runs it `asStaff`), never updated, never
-- deleted. The ladder counts these rows. A tenant holds nothing on it: the seller sees its
-- own band on its own listing, and an attempt log readable by the screened party is an
-- oracle of its own. `tenant_rw` exists (FOR SELECT, admitting nothing without a privilege)
-- because Invariant 14 names it on every tenant_id table (tests/db/{invariants,
-- grants-rls-coverage}.test.ts), the 0904 footing.
CREATE TABLE IF NOT EXISTS compliance.screen_attempt (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id        uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  surface          text NOT NULL CHECK (surface IN ('listing', 'quote', 'desk_mode1')),
  listing_id       uuid REFERENCES market.listing(id),
  quote_id         uuid REFERENCES market.quote(id),
  band             market.screen_band NOT NULL,
  ratio            numeric(8,4),                  -- the wizard's clamp: at most 9999.9999
  price_per_unit   numeric(20,10) NOT NULL,
  currency         char(3) NOT NULL,
  comparator_kind  market.comparator_kind,
  screen_basis     jsonb NOT NULL DEFAULT '{}',
  attempted_by     uuid REFERENCES auth."user"(id),
  attempted_at     timestamptz NOT NULL DEFAULT ops.now(),
  CONSTRAINT screen_attempt_subject CHECK (listing_id IS NOT NULL OR quote_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS screen_attempt_tenant_idx ON compliance.screen_attempt (tenant_id, attempted_at DESC);
CREATE INDEX IF NOT EXISTS screen_attempt_listing_idx ON compliance.screen_attempt (listing_id, attempted_at DESC);

COMMENT ON TABLE compliance.screen_attempt IS
  'SECURITY-R1 SEC-025: one row per price screen (listing, quote, desk Mode 1), written by the platform, append-only by grant; the red ladder counts attempts, not current bands.';

REVOKE ALL ON compliance.screen_attempt FROM PUBLIC, app_tenant, app_index;
GRANT SELECT, INSERT ON compliance.screen_attempt TO app_staff;
GRANT SELECT ON compliance.screen_attempt TO app_regulator;
REVOKE UPDATE, DELETE, TRUNCATE ON compliance.screen_attempt FROM app_staff, app_regulator;

ALTER TABLE compliance.screen_attempt ENABLE ROW LEVEL SECURITY;
ALTER TABLE compliance.screen_attempt FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS migrator_all ON compliance.screen_attempt;
CREATE POLICY migrator_all ON compliance.screen_attempt TO app_migrator USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS tenant_rw ON compliance.screen_attempt;
CREATE POLICY tenant_rw ON compliance.screen_attempt FOR SELECT TO app_tenant USING (tenant_id = core.current_tenant());
DROP POLICY IF EXISTS staff_r ON compliance.screen_attempt;
CREATE POLICY staff_r ON compliance.screen_attempt FOR SELECT TO app_staff USING (true);
DROP POLICY IF EXISTS staff_i ON compliance.screen_attempt;
CREATE POLICY staff_i ON compliance.screen_attempt FOR INSERT TO app_staff WITH CHECK (true);
DROP POLICY IF EXISTS reg_r ON compliance.screen_attempt;
CREATE POLICY reg_r ON compliance.screen_attempt FOR SELECT TO app_regulator USING (true);

-- ══ 3 · One appeal per ladder step (SEC-053) ════════════════════════════════════════════
-- `fileAppealAction` checked for an existing appeal and then inserted, in two statements; two
-- submits could both find none. The action now derives the tenant from the sanction event
-- and reads a 23505 on this index as `already_decided`.
CREATE UNIQUE INDEX IF NOT EXISTS appeal_one_per_sanction_event ON compliance.appeal (sanction_event_id);

-- ══ 4 · Analyst free text leaves the tenant's own rows (SEC-043) ═══════════════════════
-- THE DEFECT. 0012 granted app_tenant SELECT on every compliance (and desk) table and 0013's
-- own-tenant policy admits the organisation's own rows, so a customer session could read the
-- analyst's words about itself: KYB reject reasons and notes (`kyb_check.collected`), the
-- adverse-media result, the vendor reference and what re-opened the check; the amber
-- reviewer's note and name; a ladder step's evidence, trigger and authority; and the desk's
-- lead note and owner. No page reads them as the tenant (every reader below is app_staff),
-- but the database allowed it.
--
-- THE FIX. Column-level SELECT: the table grant is revoked and every OTHER column granted
-- back, so each tenant read that exists keeps working (checked by grep):
--   compliance.kyb_check       no tenant reader (lib/queries/auth/onboarding.ts, lib/actions/
--                              onboarding/kyb.ts: asStaff)
--   compliance.screen_review   lib/queries/inbox.ts, lib/queries/market-seller/listings.ts:
--                              id, listing_id, opened_at, due_at, outcome — kept
--   compliance.sanction_event  market.seller_is_suspended (0007, the invoker),
--                              listings.ts sellerRow, lifecycle guards: tenant_id, step,
--                              lifted_at — kept
--   desk.lead                  no tenant reader (desk/*: app_staff). In this file because the
--                              finding named it; desk.* is otherwise the desk's (0304).
-- A column added later is not granted to app_tenant until a migration says so. 0023's write
-- perimeter re-apply touches INSERT/UPDATE only, so it cannot hand SELECT back (0904 note).
DO $$
DECLARE
  spec record;
  keep text;
  hide text;
BEGIN
  FOR spec IN
    SELECT * FROM (VALUES
      ('compliance', 'kyb_check',      ARRAY['collected', 'adverse_media_result', 'event_trigger', 'vendor_ref']),
      ('compliance', 'screen_review',  ARRAY['note', 'reviewed_by']),
      ('compliance', 'sanction_event', ARRAY['evidence', 'authority_user_id', 'trigger']),
      ('desk',       'lead',           ARRAY['note', 'owner_user_id'])
    ) AS s(nsp, rel, hidden)
  LOOP
    CONTINUE WHEN to_regclass(format('%I.%I', spec.nsp, spec.rel)) IS NULL;
    SELECT string_agg(quote_ident(a.attname), ', ' ORDER BY a.attnum) FILTER (WHERE a.attname <> ALL (spec.hidden)),
           string_agg(quote_ident(a.attname), ', ' ORDER BY a.attnum) FILTER (WHERE a.attname = ANY (spec.hidden))
      INTO keep, hide
      FROM pg_attribute a
     WHERE a.attrelid = format('%I.%I', spec.nsp, spec.rel)::regclass AND a.attnum > 0 AND NOT a.attisdropped;
    -- A table-level REVOKE also removes column grants of the same kind, so a re-run starts clean.
    EXECUTE format('REVOKE SELECT ON %I.%I FROM app_tenant', spec.nsp, spec.rel);
    EXECUTE format('GRANT SELECT (%s) ON %I.%I TO app_tenant', keep, spec.nsp, spec.rel);
    RAISE NOTICE '0906: app_tenant reads %.% without (%)', spec.nsp, spec.rel, hide;
  END LOOP;
END $$;

-- ══ 5 · The distress attestation is the seller's own signed document (SEC-052) ══════════
-- THE DEFECT. `recordDistressAttestationAction` let a compliance officer write the SELLER's
-- distress statement (any expiry 0–365 days, no document) and then release the amber hold on
-- the strength of it: the reviewer authored the evidence it reviewed. `g_listed`'s amber
-- branch (0007) accepts any row of this table.
--
-- THE FIX. The staff action is gone (lib/actions/compliance/holds.ts refuses
-- `attestation_from_seller`), staff lose INSERT/UPDATE/DELETE here, and every new row must be
-- the seller's: a document of the seller's own tenant, the seller's own listing, signed by the
-- person whose session it is (the wizard's `signDistressAttestationAction`, app_tenant). So
-- every row `g_listed` and the release decision can find is a seller-signed attestation with
-- a document. Rows written before 0906 are not rewritten; the release decision
-- (decideHoldAction) additionally requires `document_id IS NOT NULL`.
--
-- A row a tenant session writes for ANOTHER organisation, or on another organisation's
-- listing, is not judged here: the tenant INSERT policy (0023) refuses it right after this
-- BEFORE trigger, with the perimeter's own 42501 (tests/db/tenant-write-perimeter.test.ts pins
-- that code), and a 23514 from here would only hide it.
CREATE OR REPLACE FUNCTION compliance.assert_distress_attestation_signed() RETURNS trigger AS $$
BEGIN
  IF core.current_tenant() IS NOT NULL
     AND (NEW.tenant_id IS DISTINCT FROM core.current_tenant()
          OR NOT EXISTS (SELECT 1 FROM market.listing l WHERE l.id = NEW.listing_id AND l.tenant_id = NEW.tenant_id)) THEN
    RETURN NEW;
  END IF;
  IF NEW.document_id IS NULL
     OR NOT EXISTS (SELECT 1 FROM core.document d WHERE d.id = NEW.document_id AND d.tenant_id = NEW.tenant_id) THEN
    RAISE EXCEPTION 'attestation_from_seller: a distress attestation is the seller''s own signed document (08 §2.4; SEC-052)' USING ERRCODE = '23514';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM market.listing l WHERE l.id = NEW.listing_id AND l.tenant_id = NEW.tenant_id) THEN
    RAISE EXCEPTION 'attestation_from_seller: the attestation is for the seller''s own listing (08 §2.4; SEC-052)' USING ERRCODE = '23514';
  END IF;
  IF core.current_user() IS NOT NULL AND NEW.signed_by IS DISTINCT FROM core.current_user() THEN
    RAISE EXCEPTION 'attestation_from_seller: the attestation is signed by the person whose session writes it (08 §2.4; SEC-052)' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS distress_attestation_signed ON compliance.distress_attestation;
CREATE TRIGGER distress_attestation_signed
  BEFORE INSERT OR UPDATE ON compliance.distress_attestation
  FOR EACH ROW EXECUTE FUNCTION compliance.assert_distress_attestation_signed();

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON compliance.distress_attestation FROM app_staff;
