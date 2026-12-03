-- 0009 · compliance — KYB, sanctions, provenance, transaction monitoring, the ladder,
-- concentration, payout accounts. Owner P1.
-- Corpus: 08 §2.1-§2.5 (tiers, provenance, attestation), §3.4 (the ladder), §5, §6 (payout
-- accounts, the 24-hour hold), §11 (halts) · 04 §8 · integrity.md §1.7.

CREATE TABLE IF NOT EXISTS compliance.kyb_check (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id              uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  tier_requested         core.kyb_tier NOT NULL,
  tier_granted           core.kyb_tier,
  vendor_ref             text,
  status                 compliance.kyb_status NOT NULL DEFAULT 'pending',
  collected              jsonb NOT NULL DEFAULT '{}',
  bank_account_in_own_name boolean,
  bank_jurisdiction      char(2),
  incorporation_date     date,
  video_liveness_at      timestamptz,
  adverse_media_result   text,
  checked_at             timestamptz,
  expires_at             timestamptz,             -- annual re-verification
  event_trigger          text,                    -- what re-opened it (payout change, …)
  created_at             timestamptz NOT NULL DEFAULT ops.now()
);
CREATE INDEX IF NOT EXISTS kyb_check_tenant_idx ON compliance.kyb_check (tenant_id, created_at DESC);

-- T2 is where money moves: the bank account must be in the applicant's own name and in the
-- applicant's own jurisdiction (08 §2.1). A cross-table fact, so a trigger.
CREATE OR REPLACE FUNCTION compliance.apply_kyb_tier() RETURNS trigger AS $$
DECLARE t core.tenant;
BEGIN
  IF NEW.tier_granted IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO t FROM core.tenant WHERE id = NEW.tenant_id;

  IF NEW.tier_granted >= 'T2' THEN
    IF coalesce(NEW.bank_account_in_own_name, false) IS NOT TRUE THEN
      RAISE EXCEPTION 'kyb_t2_bank_own_name: T2 requires a bank account in the applicant''s own name (08 §2.1)' USING ERRCODE = '23514';
    END IF;
    IF NEW.bank_jurisdiction IS DISTINCT FROM t.jurisdiction THEN
      RAISE EXCEPTION 'kyb_t2_bank_jurisdiction: the bank account is in % but the applicant is registered in % (08 §2.1)', NEW.bank_jurisdiction, t.jurisdiction USING ERRCODE = '23514';
    END IF;
  END IF;

  IF t.org_type = 'customer' AND NEW.tier_granted > t.kyb_tier THEN
    UPDATE core.tenant SET kyb_tier = NEW.tier_granted WHERE id = NEW.tenant_id;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS kyb_check_apply_tier ON compliance.kyb_check;
CREATE TRIGGER kyb_check_apply_tier
  BEFORE INSERT OR UPDATE OF tier_granted ON compliance.kyb_check
  FOR EACH ROW EXECUTE FUNCTION compliance.apply_kyb_tier();

-- Beneficial owners. The name is stored as a hash: the UBO-overlap check at match is a set
-- intersection, and it does not need the names to do it (08 §2.1).
-- No `share_pct >= 25` CHECK: 25% is the threshold at which a UBO must be SCREENED, not a
-- rule about what may be recorded (plan, Tables/compliance). integrity.md §1.7 sketches the
-- CHECK the other way round; the plan is the authority and this is listed in P1's report.
CREATE TABLE IF NOT EXISTS compliance.kyb_ubo (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id          uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  kyb_check_id       uuid NOT NULL REFERENCES compliance.kyb_check(id) ON DELETE CASCADE,
  name_hash          char(64) NOT NULL,
  share_pct          numeric(5,2) NOT NULL,
  pep                boolean NOT NULL DEFAULT false,
  sanctions_screen_id uuid,
  screening_required boolean GENERATED ALWAYS AS (share_pct >= 25) STORED,
  created_at         timestamptz NOT NULL DEFAULT ops.now()
);
CREATE INDEX IF NOT EXISTS kyb_ubo_tenant_idx ON compliance.kyb_ubo (tenant_id);
CREATE INDEX IF NOT EXISTS kyb_ubo_name_hash_idx ON compliance.kyb_ubo (name_hash);

CREATE TABLE IF NOT EXISTS compliance.sanctions_screen (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    uuid REFERENCES core.tenant(id) ON DELETE CASCADE,
  subject_type text NOT NULL CHECK (subject_type IN ('org', 'ubo', 'director', 'bank', 'region')),
  subject_ref  text NOT NULL,
  lists        compliance.sanctions_list[] NOT NULL,
  result       compliance.screen_result NOT NULL,
  score        numeric(5,4),
  disposition  text,
  disposed_by  uuid REFERENCES auth."user"(id),
  screened_at  timestamptz NOT NULL DEFAULT ops.now(),
  delta_run    boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS sanctions_screen_tenant_idx ON compliance.sanctions_screen (tenant_id, screened_at DESC);

DO $$ BEGIN
  ALTER TABLE compliance.kyb_ubo ADD CONSTRAINT kyb_ubo_screen_fk FOREIGN KEY (sanctions_screen_id) REFERENCES compliance.sanctions_screen(id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 08 §2.3: where did this inventory come from? Eight questions, signed, kept eight years.
CREATE TABLE IF NOT EXISTS compliance.provenance_declaration (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  listing_id               uuid NOT NULL REFERENCES market.listing(id) ON DELETE CASCADE UNIQUE,
  signed_by                uuid NOT NULL REFERENCES auth."user"(id),
  signed_at                timestamptz NOT NULL DEFAULT ops.now(),
  acquisition_date         date,
  channel                  text,
  counterparty             text,
  promotional_any          boolean NOT NULL DEFAULT false,
  granted_any              boolean NOT NULL DEFAULT false,
  third_party_acquired     boolean NOT NULL DEFAULT false,
  from_credit_broker       boolean NOT NULL DEFAULT false,
  no_dispute               boolean NOT NULL DEFAULT true,
  agreement_permits_delivery boolean NOT NULL DEFAULT true,
  not_encumbered           boolean NOT NULL DEFAULT true,
  manual_review            boolean GENERATED ALWAYS AS (promotional_any OR granted_any OR third_party_acquired) STORED,
  document_id              uuid REFERENCES core.document(id),
  retain_until             date NOT NULL
);

-- A credit broker is not a seller. The listing is rejected on the spot.
CREATE OR REPLACE FUNCTION compliance.assert_provenance() RETURNS trigger AS $$
BEGIN
  IF NEW.from_credit_broker THEN
    UPDATE market.listing
       SET state = 'rejected', exit_reason = 'credit_broker'
     WHERE id = NEW.listing_id AND state IN ('intake', 'attested', 'kyb_cleared', 'consent_precheck');
  END IF;
  RETURN NULL;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS provenance_credit_broker ON compliance.provenance_declaration;
CREATE TRIGGER provenance_credit_broker
  AFTER INSERT ON compliance.provenance_declaration
  FOR EACH ROW EXECUTE FUNCTION compliance.assert_provenance();

CREATE TABLE IF NOT EXISTS compliance.tm_alert (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rule             compliance.tm_rule NOT NULL,
  subject_tenant_id uuid REFERENCES core.tenant(id) ON DELETE CASCADE,
  evidence         jsonb NOT NULL DEFAULT '{}',
  opened_at        timestamptz NOT NULL DEFAULT ops.now(),
  owner_user_id    uuid REFERENCES auth."user"(id),
  triage_due_at    timestamptz NOT NULL DEFAULT ops.add_business_days(ops.now(), 2),
  disposition      text,
  disposed_at      timestamptz,
  false_positive   boolean,
  case_ref         text
);
CREATE INDEX IF NOT EXISTS tm_alert_open_idx ON compliance.tm_alert (disposition, triage_due_at);

CREATE TABLE IF NOT EXISTS compliance.tm_tuning_log (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rule        compliance.tm_rule NOT NULL,
  before      jsonb NOT NULL,
  after       jsonb NOT NULL,
  rationale   text NOT NULL,
  changed_by  uuid REFERENCES auth."user"(id),
  at          timestamptz NOT NULL DEFAULT ops.now()
);

-- 08 §3.4. 2·1 uses warning → suspended → delisted; the rest of the ladder is an enum hook.
CREATE TABLE IF NOT EXISTS compliance.sanction_event (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  step              compliance.sanction_step NOT NULL,
  trigger           text NOT NULL,
  evidence          jsonb NOT NULL DEFAULT '{}',
  authority_user_id uuid REFERENCES auth."user"(id),
  public            boolean NOT NULL DEFAULT false,
  at                timestamptz NOT NULL DEFAULT ops.now(),
  lifted_at         timestamptz,
  lift_four_eyes_id uuid,
  -- A suspension is never lifted by one person (08 §11).
  CONSTRAINT sanction_lift_needs_four_eyes CHECK (lifted_at IS NULL OR lift_four_eyes_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS sanction_event_tenant_idx ON compliance.sanction_event (tenant_id, at DESC);

CREATE TABLE IF NOT EXISTS compliance.concentration_snapshot (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  as_of       date NOT NULL,
  scope       text NOT NULL CHECK (scope IN ('buyer_instrument_quarter', 'amber_seller_90d', 'contributor', 'pair', 'new_seller_90d')),
  subject_ref text NOT NULL,
  share       numeric(5,4) NOT NULL,
  cap         numeric(5,4) NOT NULL,
  breached    boolean GENERATED ALWAYS AS (share > cap) STORED,
  detail      jsonb NOT NULL DEFAULT '{}',
  UNIQUE (as_of, scope, subject_ref)
);

-- 08 §6: the first payout to a newly added account waits 24 hours, and changing the
-- destination is a four-eyes action that re-opens KYB.
--
-- Postgres marks `timestamptz + interval` STABLE because a day/month interval depends on
-- the session time zone. A 24-HOUR interval does not — it is exactly 86400 seconds on the
-- epoch — so the wrapper below is honestly IMMUTABLE and the hold can be a generated column.
CREATE OR REPLACE FUNCTION compliance.hold_24h(t timestamptz) RETURNS timestamptz AS $$
  SELECT t + interval '24 hours'
$$ LANGUAGE sql IMMUTABLE;

CREATE TABLE IF NOT EXISTS compliance.trusted_payout_account (
  id                          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                   uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  processor_external_account_ref text NOT NULL,
  account_holder_name         text NOT NULL,
  bank_jurisdiction           char(2),
  added_at                    timestamptz NOT NULL DEFAULT ops.now(),
  verified_at                 timestamptz,
  first_settlement_hold_until timestamptz GENERATED ALWAYS AS (compliance.hold_24h(added_at)) STORED,
  active                      boolean NOT NULL DEFAULT true,
  -- NULL on the first account (there is nothing to change yet); required on every change,
  -- enforced by the trigger below. integrity.md §1.7 writes it NOT NULL; the first row
  -- makes that impossible, and P1's report records the choice.
  change_four_eyes_id         uuid,
  UNIQUE (tenant_id, processor_external_account_ref)
);

CREATE OR REPLACE FUNCTION compliance.assert_payout_account_change() RETURNS trigger AS $$
BEGIN
  IF NEW.processor_external_account_ref IS DISTINCT FROM OLD.processor_external_account_ref
     OR (NEW.active AND NOT OLD.active) THEN
    IF NEW.change_four_eyes_id IS NULL THEN
      RAISE EXCEPTION 'payout_change_four_eyes: changing a payout destination is a four-eyes action (08 §6)' USING ERRCODE = '42501';
    END IF;
    -- The change re-opens KYB as an event trigger; listings are held until it clears.
    INSERT INTO compliance.kyb_check (tenant_id, tier_requested, status, event_trigger)
    VALUES (NEW.tenant_id, (SELECT kyb_tier FROM core.tenant WHERE id = NEW.tenant_id), 'pending', 'payout_destination_change');
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trusted_payout_account_change ON compliance.trusted_payout_account;
CREATE TRIGGER trusted_payout_account_change
  BEFORE UPDATE ON compliance.trusted_payout_account
  FOR EACH ROW EXECUTE FUNCTION compliance.assert_payout_account_change();

CREATE TABLE IF NOT EXISTS compliance.distress_attestation (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id          uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  listing_id         uuid NOT NULL REFERENCES market.listing(id) ON DELETE CASCADE,
  expiry_within_days int NOT NULL,
  attestation_poll_id uuid REFERENCES market.attestation_poll(id),
  signed_by          uuid NOT NULL REFERENCES auth."user"(id),
  document_id        uuid REFERENCES core.document(id),
  at                 timestamptz NOT NULL DEFAULT ops.now(),
  UNIQUE (listing_id)
);

-- The amber band is held for a four-BUSINESS-hour review, not four wall-clock hours.
CREATE TABLE IF NOT EXISTS compliance.screen_review (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  listing_id  uuid NOT NULL REFERENCES market.listing(id) ON DELETE CASCADE,
  band        market.screen_band NOT NULL,
  opened_at   timestamptz NOT NULL DEFAULT ops.now(),
  due_at      timestamptz NOT NULL,
  reviewed_by uuid REFERENCES auth."user"(id),
  reviewed_at timestamptz,
  outcome     text CHECK (outcome IS NULL OR outcome IN ('approved', 'rejected')),
  note        text,
  CONSTRAINT screen_review_outcome_pairs CHECK ((outcome IS NULL) = (reviewed_at IS NULL))
);
CREATE INDEX IF NOT EXISTS screen_review_open_idx ON compliance.screen_review (outcome, due_at);
