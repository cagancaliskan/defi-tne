-- 0007 · market — Layer 2·1, the assignment market. Owner P1.
-- Corpus: 20 §2 (the listing record) · 20 §3 (the chain and the table of exits) · 20 §4
-- (RFQ, sealed quotes) · 20 §5 (signed prices, corridor) · 20 §6 (fees) · 20 §9 (evidence
-- pack) · 20 §10 (no delivery date) · 08 §2.3 (listing cap) · 19 §5 (consent authorities) ·
-- 05 §6 (TRY, segregated books) · integrity.md §1.5, §1.12; ADR-01, 02, 03, 04, 12, 18.
--
-- ADR-01 splits the chain in two: the LISTING is the offer (intake → … → listed) and the
-- SLICE carries the lifecycle from `matched` onward. Both tables have the same machinery:
-- a transition table that is the matrix, a BEFORE UPDATE OF state trigger that looks the
-- move up in it, a named guard function that raises a reason code, a `<state>_at` stamp
-- from ops.now(), and an append-only state-event row. Neither may leave `executed`.

-- ── instrument rules (the three enums, never a bare "phase") ──────────────────────────
CREATE TABLE IF NOT EXISTS market.instrument_rule (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider            register.provider_kind NOT NULL,
  instrument          market.instrument_kind NOT NULL,
  region              text NOT NULL DEFAULT 'global',
  data_class          text NOT NULL DEFAULT 'D2',
  price_mode          market.price_mode NOT NULL DEFAULT 'desk',
  market_form         market.market_form NOT NULL DEFAULT 'assignment',
  integration_depth   market.integration_depth NOT NULL DEFAULT 'consented',
  consent_status      market.consent_status NOT NULL DEFAULT 'unknown',
  refused_in_writing  boolean NOT NULL DEFAULT false,
  refusal_document_id uuid REFERENCES core.document(id),
  min_lot             numeric(20,6),
  unit                text NOT NULL,
  divisible           boolean NOT NULL DEFAULT false,
  buyer_guarantee     boolean NOT NULL DEFAULT false,
  consent_cycle_days_p50 int,
  refused_classes     text[] NOT NULL DEFAULT '{promotional,startup,trial,grant}',
  effective_from      timestamptz NOT NULL,
  effective_to        timestamptz,
  created_at          timestamptz NOT NULL DEFAULT ops.now(),
  -- The 2·2 hook, not the 2·2 venue: a standardised form only ever trades posted.
  CONSTRAINT instrument_rule_standardised_is_posted CHECK (market_form <> 'standardised' OR price_mode = 'posted'),
  CONSTRAINT instrument_rule_validity CHECK (effective_to IS NULL OR effective_to > effective_from),
  CONSTRAINT instrument_rule_no_overlap EXCLUDE USING gist (
    provider WITH =, instrument WITH =, region WITH =, data_class WITH =,
    tstzrange(effective_from, effective_to) WITH &&
  )
);

-- 19 §5: the register of people who can actually consent. "Verbal comfort" is not consent,
-- and a channel we did not establish independently is not a channel.
CREATE TABLE IF NOT EXISTS market.consent_authority (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider              register.provider_kind NOT NULL,
  instrument            market.instrument_kind,
  provider_tenant_id    uuid REFERENCES core.tenant(id) ON DELETE SET NULL,
  person_name           text NOT NULL,
  role                  text,
  email                 text,
  channel_established_independently boolean NOT NULL,
  channel_evidence_document_id uuid REFERENCES core.document(id),
  verified_at           timestamptz,
  provider_user_id      uuid REFERENCES auth."user"(id),
  active                boolean NOT NULL DEFAULT true,
  created_at            timestamptz NOT NULL DEFAULT ops.now()
);
CREATE INDEX IF NOT EXISTS consent_authority_lookup ON market.consent_authority (provider, instrument, active);

-- ── the transition matrices (ADR-01; domain/lifecycle TRANSITIONS is the source) ──────
CREATE TABLE IF NOT EXISTS market.listing_transition (
  from_state market.listing_state NOT NULL,
  to_state   market.listing_state NOT NULL,
  exit_kind  text NOT NULL CHECK (exit_kind IN ('happy', 'exit')),
  guard_name text NOT NULL,
  PRIMARY KEY (from_state, to_state)
);

CREATE TABLE IF NOT EXISTS market.slice_transition (
  from_state market.slice_state NOT NULL,
  to_state   market.slice_state NOT NULL,
  exit_kind  text NOT NULL CHECK (exit_kind IN ('happy', 'exit')),
  guard_name text NOT NULL,
  PRIMARY KEY (from_state, to_state)
);

INSERT INTO market.listing_transition (from_state, to_state, exit_kind, guard_name) VALUES
  ('intake',           'attested',         'happy', 'g_attested'),
  ('attested',         'kyb_cleared',      'happy', 'g_kyb'),
  ('kyb_cleared',      'consent_precheck', 'happy', 'g_precheck'),
  ('consent_precheck', 'listed',           'happy', 'g_listed'),
  ('intake',           'rejected',         'exit',  'g_rejected'),
  ('attested',         'rejected',         'exit',  'g_rejected'),
  ('kyb_cleared',      'rejected',         'exit',  'g_rejected'),
  ('consent_precheck', 'rejected',         'exit',  'g_rejected'),
  ('listed',           'withdrawn',        'exit',  'free'),
  ('listed',           'expired',          'exit',  'g_listing_expired')
ON CONFLICT DO NOTHING;

INSERT INTO market.slice_transition (from_state, to_state, exit_kind, guard_name) VALUES
  ('matched',           'consent_requested', 'happy', 'g_consent_requested'),
  ('consent_requested', 'consented',         'happy', 'g_consented'),
  ('consented',         'executed',          'happy', 'g_executed'),
  ('executed',          'settled',           'happy', 'g_settled'),
  ('settled',           'printed',           'happy', 'g_printed'),
  ('matched',           'withdrawn',         'exit',  'g_withdrawn_from_matched'),
  ('matched',           'expired',           'exit',  'g_slice_expired'),
  ('consent_requested', 'expired',           'exit',  'g_slice_expired'),
  ('consented',         'expired',           'exit',  'g_slice_expired'),
  ('consent_requested', 'refused',           'exit',  'g_refused'),
  ('consented',         'failed_execution',  'exit',  'g_failed_execution'),
  ('failed_execution',  'refunded',          'exit',  'g_refunded')
ON CONFLICT DO NOTHING;

-- ── the listing (20 §2) ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS market.listing (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,   -- the seller
  commitment_id       uuid NOT NULL REFERENCES register.commitment(id) ON DELETE RESTRICT,
  instrument_rule_id  uuid NOT NULL REFERENCES market.instrument_rule(id),
  state               market.listing_state NOT NULL DEFAULT 'intake',
  units               numeric(20,6) NOT NULL,
  units_available     numeric(20,6) NOT NULL,       -- decremented at match (08 §2.3)
  unit                text NOT NULL,
  min_lot             numeric(20,6),
  divisible           boolean NOT NULL DEFAULT false,
  price_mode_at_listing market.price_mode NOT NULL,
  constraints         jsonb NOT NULL DEFAULT '{}',  -- model_lock[], region, data_class, workload_restriction
  economic_structure  market.economic_structure NOT NULL,
  committed_rate      numeric(20,10) NOT NULL,
  committed_rate_currency char(3) NOT NULL,
  -- take-or-pay keeps billing the seller; prepaid does not. The buyer's all-in price is
  -- the transfer price plus this (integrity.md §5 choice 1).
  provider_billing_to_buyer numeric(20,10) GENERATED ALWAYS AS (
    CASE economic_structure WHEN 'prepaid' THEN 0 ELSE committed_rate END
  ) STORED,
  exit_cost           numeric(20,6),
  exit_cost_currency  char(3),
  use_value           numeric(20,6) NOT NULL DEFAULT 0,
  remaining_term_days int,
  expires_on          date NOT NULL,
  transfer_by         date,
  ask                 numeric(20,10),               -- Mode 3 only; signed
  ask_currency        char(3),
  consent_status      market.consent_status NOT NULL DEFAULT 'unknown',
  attestation_strength market.attestation_strength,
  attestation_document_id uuid REFERENCES core.document(id),
  attestation_polled_at timestamptz,
  seller_kyb_tier     core.kyb_tier NOT NULL DEFAULT 'T0',
  buyer_nda_accepted_at timestamptz,
  settlement_currency char(3) NOT NULL,
  usd_ref_fx_rate_id  uuid REFERENCES register.fx_rate(id),
  jurisdiction_pair   char(5) NOT NULL,
  book                market.book NOT NULL,
  delivery_basis      text NOT NULL DEFAULT 'immediate',
  desk_principal      boolean NOT NULL DEFAULT false,
  -- corridor (spread-v0.1 §6.3)
  corridor_ceiling    numeric(20,10),
  corridor_floor      numeric(20,10),
  corridor_status     market.corridor_status,
  corridor_gap        numeric(20,10),
  corridor_reference_price_point_id uuid REFERENCES register.price_point(id),
  corridor_reference_basis text,
  corridor_engine_version text NOT NULL DEFAULT 'spread-v0.1',
  corridor_computed_at timestamptz,
  -- screen (ADR-02)
  screen_band         market.screen_band,
  screen_basis        jsonb,
  screen_comparator_kind market.comparator_kind,
  screen_comparator_ref uuid,
  screen_ratio        numeric(8,4),
  screened_at         timestamptz,
  -- state stamps, written by the transition trigger
  intake_at           timestamptz NOT NULL DEFAULT ops.now(),
  attested_at         timestamptz,
  kyb_cleared_at      timestamptz,
  consent_precheck_at timestamptz,
  listed_at           timestamptz,
  exited_at           timestamptz,
  exit_reason         text,
  evidence_pack_id    uuid,
  created_by          uuid REFERENCES auth."user"(id),
  -- 05 §6 / Invariant 7: the three facts move together or not at all.
  CONSTRAINT listing_try_book CHECK ((jurisdiction_pair = 'TR-TR') = (settlement_currency = 'TRY')),
  CONSTRAINT listing_book_matches_pair CHECK ((book = 'try_domestic') = (jurisdiction_pair = 'TR-TR')),
  -- Invariant 4, structural: there is no delivery-date column, and the only basis is now.
  CONSTRAINT listing_delivery_is_immediate CHECK (delivery_basis = 'immediate'),
  -- Invariant 10: T&E is never a principal.
  CONSTRAINT listing_desk_never_principal CHECK (desk_principal = false),
  CONSTRAINT listing_units_positive CHECK (units > 0),
  CONSTRAINT listing_units_available_band CHECK (units_available >= 0 AND units_available <= units),
  CONSTRAINT listing_ask_only_when_posted CHECK (ask IS NULL OR price_mode_at_listing = 'posted'),
  CONSTRAINT listing_ask_currency CHECK ((ask IS NULL) = (ask_currency IS NULL)),
  CONSTRAINT listing_exit_cost_currency CHECK ((exit_cost IS NULL) = (exit_cost_currency IS NULL)),
  CONSTRAINT listing_divisible_not_desk CHECK (NOT divisible OR price_mode_at_listing <> 'desk'),
  CONSTRAINT listing_settlement_currency CHECK (settlement_currency IN ('USD', 'TRY')),
  CONSTRAINT listing_exit_reason_pairs CHECK ((exited_at IS NULL) = (exit_reason IS NULL))
);
CREATE INDEX IF NOT EXISTS listing_tenant_state_idx ON market.listing (tenant_id, state);
CREATE INDEX IF NOT EXISTS listing_commitment_idx ON market.listing (commitment_id);

CREATE TABLE IF NOT EXISTS market.listing_state_event (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id    uuid NOT NULL REFERENCES market.listing(id) ON DELETE CASCADE,
  from_state    market.listing_state NOT NULL,
  to_state      market.listing_state NOT NULL,
  at            timestamptz NOT NULL DEFAULT ops.now(),
  actor         uuid,
  guard_results jsonb NOT NULL DEFAULT '{}',
  note          text
);
CREATE INDEX IF NOT EXISTS listing_state_event_idx ON market.listing_state_event (listing_id, at);

-- 08 §2.5: the attestation is re-polled at listing, at match, at consent request and every
-- 24h. A poll older than 24 hours is not an attestation.
CREATE TABLE IF NOT EXISTS market.attestation_poll (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id       uuid NOT NULL REFERENCES market.listing(id) ON DELETE CASCADE,
  polled_at        timestamptz NOT NULL DEFAULT ops.now(),
  strength         market.attestation_strength NOT NULL,
  remaining_units  numeric(20,6),
  result           text NOT NULL CHECK (result IN ('ok', 'fail')),
  raw              jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS attestation_poll_listing_idx ON market.attestation_poll (listing_id, polled_at DESC);

-- ── the slice (ADR-01: the lifecycle from `matched`) ──────────────────────────────────
CREATE TABLE IF NOT EXISTS market.slice (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,   -- seller
  buyer_tenant_id     uuid NOT NULL REFERENCES core.tenant(id) ON DELETE RESTRICT,
  listing_id          uuid NOT NULL REFERENCES market.listing(id) ON DELETE CASCADE,
  state               market.slice_state NOT NULL DEFAULT 'matched',
  units               numeric(20,6) NOT NULL CHECK (units > 0),
  delivery_basis      text NOT NULL DEFAULT 'immediate',
  funding_pending     boolean NOT NULL DEFAULT false,
  provider_ref        text,
  reserved_at         timestamptz NOT NULL DEFAULT ops.now(),
  released_at         timestamptz,
  matched_at          timestamptz NOT NULL DEFAULT ops.now(),
  consent_requested_at timestamptz,
  consented_at        timestamptz,
  funds_collected_at  timestamptz,
  executed_at         timestamptz,
  settled_at          timestamptz,
  printed_at          timestamptz,
  exited_at           timestamptz,
  exit_reason         text,
  CONSTRAINT slice_delivery_is_immediate CHECK (delivery_basis = 'immediate'),
  -- Invariant 3: the order of the three moments that matter.
  CONSTRAINT slice_consent_before_execution CHECK (consented_at IS NULL OR executed_at IS NULL OR consented_at < executed_at),
  CONSTRAINT slice_execution_before_settlement CHECK (executed_at IS NULL OR settled_at IS NULL OR executed_at < settled_at),
  CONSTRAINT slice_settlement_before_print CHECK (settled_at IS NULL OR printed_at IS NULL OR settled_at <= printed_at),
  CONSTRAINT slice_exit_reason_pairs CHECK ((exited_at IS NULL) = (exit_reason IS NULL))
);
CREATE INDEX IF NOT EXISTS slice_listing_idx ON market.slice (listing_id);
CREATE INDEX IF NOT EXISTS slice_buyer_idx ON market.slice (buyer_tenant_id, state);

CREATE TABLE IF NOT EXISTS market.slice_state_event (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slice_id      uuid NOT NULL REFERENCES market.slice(id) ON DELETE CASCADE,
  from_state    market.slice_state NOT NULL,
  to_state      market.slice_state NOT NULL,
  at            timestamptz NOT NULL DEFAULT ops.now(),
  actor         uuid,
  guard_results jsonb NOT NULL DEFAULT '{}',
  note          text
);
CREATE INDEX IF NOT EXISTS slice_state_event_idx ON market.slice_state_event (slice_id, at);

-- ── the match ─────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS market.match (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id              uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,   -- seller
  buyer_tenant_id        uuid NOT NULL REFERENCES core.tenant(id) ON DELETE RESTRICT,
  listing_id             uuid NOT NULL REFERENCES market.listing(id) ON DELETE CASCADE,
  slice_id               uuid NOT NULL REFERENCES market.slice(id) ON DELETE CASCADE UNIQUE,
  price_per_unit         numeric(20,10) NOT NULL,     -- signed: a seller may pay to exit (20 §5)
  price_currency         char(3) NOT NULL,
  price_mode             market.price_mode NOT NULL,
  quote_id               uuid,
  ubo_overlap_checked_at timestamptz,
  ubo_overlap            boolean NOT NULL,
  -- Invariant 10: a trade between two arms of the same group is not a market observation.
  is_print               boolean GENERATED ALWAYS AS (NOT ubo_overlap) STORED,
  effective_all_in_per_unit numeric(20,10),
  net_recovery_per_unit  numeric(20,10),
  corridor_snapshot      jsonb NOT NULL,
  buyer_documented_costs numeric(20,6),               -- withdrawn-after-match (ADR-18, [EST])
  costs_currency         char(3),
  matched_at             timestamptz NOT NULL DEFAULT ops.now(),
  CONSTRAINT match_costs_currency CHECK ((buyer_documented_costs IS NULL) = (costs_currency IS NULL))
);
CREATE INDEX IF NOT EXISTS match_listing_idx ON market.match (listing_id);

-- ── RFQ (20 §4). There is no delivery-date column; a request for one is logged. ────────
CREATE TABLE IF NOT EXISTS market.rfq (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id          uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,   -- the BUYER
  instrument_rule_id uuid NOT NULL REFERENCES market.instrument_rule(id),
  units              numeric(20,6) NOT NULL CHECK (units > 0),
  unit               text NOT NULL,
  region             text,
  data_class         text,
  transfer_by        date,
  deadline_at        timestamptz NOT NULL,
  state              market.rfq_state NOT NULL DEFAULT 'open',
  opened_at          timestamptz NOT NULL DEFAULT ops.now(),
  closed_at          timestamptz
);
CREATE INDEX IF NOT EXISTS rfq_tenant_idx ON market.rfq (tenant_id, state);

-- 20 §10, the tripwire: every refused future-dated request, so the pressure is visible.
CREATE TABLE IF NOT EXISTS market.future_delivery_request_log (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  requested_on date NOT NULL,
  surface      text NOT NULL,
  note         text NOT NULL,
  at           timestamptz NOT NULL DEFAULT ops.now()
);

CREATE TABLE IF NOT EXISTS market.quote (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,   -- the seller
  rfq_id         uuid NOT NULL REFERENCES market.rfq(id) ON DELETE CASCADE,
  listing_id     uuid REFERENCES market.listing(id) ON DELETE SET NULL,
  price_per_unit numeric(20,10) NOT NULL,
  currency       char(3) NOT NULL,
  units          numeric(20,6) NOT NULL,
  submitted_at   timestamptz NOT NULL DEFAULT ops.now(),
  valid_until    timestamptz NOT NULL,
  revealed_at    timestamptz,
  state          market.quote_state NOT NULL DEFAULT 'sealed',
  UNIQUE (rfq_id, tenant_id)
);

-- ADR-12: the 48 hours are binding FROM REVEAL, so validity is deadline + 48h, not
-- submission + 48h. A seller who quotes early is not punished for it.
CREATE OR REPLACE FUNCTION market.quote_validity() RETURNS trigger AS $$
DECLARE d timestamptz;
BEGIN
  SELECT r.deadline_at INTO d FROM market.rfq r WHERE r.id = NEW.rfq_id;
  IF d IS NULL THEN RAISE EXCEPTION 'quote_rfq_missing: rfq % not found', NEW.rfq_id USING ERRCODE = '23503'; END IF;
  IF NEW.submitted_at >= d THEN
    RAISE EXCEPTION 'quote_after_deadline: submitted_at % is not before the rfq deadline % (20 §4)', NEW.submitted_at, d
      USING ERRCODE = '23514';
  END IF;
  NEW.valid_until := d + interval '48 hours';
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS quote_validity_from_reveal ON market.quote;
CREATE TRIGGER quote_validity_from_reveal
  BEFORE INSERT OR UPDATE OF rfq_id, submitted_at ON market.quote
  FOR EACH ROW EXECUTE FUNCTION market.quote_validity();

-- Sealed until the deadline. The buyer's page reads THIS view, never the table.
CREATE OR REPLACE VIEW market.quote_revealed AS
  SELECT q.* FROM market.quote q
   JOIN market.rfq r ON r.id = q.rfq_id
  WHERE ops.now() >= r.deadline_at;

CREATE TABLE IF NOT EXISTS market.buyer_payment_method (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  processor_ref text NOT NULL,
  brand         text,
  last4         char(4),
  verified_at   timestamptz,
  active        boolean NOT NULL DEFAULT true,
  added_at      timestamptz NOT NULL DEFAULT ops.now()
);
CREATE INDEX IF NOT EXISTS buyer_payment_method_tenant_idx ON market.buyer_payment_method (tenant_id, active);

-- ── consent and execution (19 §5, 20 §3) ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS market.consent_request (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                 uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  listing_id                uuid NOT NULL REFERENCES market.listing(id) ON DELETE CASCADE,
  slice_id                  uuid NOT NULL REFERENCES market.slice(id) ON DELETE CASCADE,
  authority_id              uuid NOT NULL REFERENCES market.consent_authority(id),
  sent_at                   timestamptz NOT NULL DEFAULT ops.now(),
  channel                   text NOT NULL,
  letter_document_id        uuid REFERENCES core.document(id),
  slice_schedule_document_id uuid REFERENCES core.document(id),
  state                     text NOT NULL DEFAULT 'sent' CHECK (state IN ('sent', 'consented', 'refused', 'expired')),
  responded_at              timestamptz,
  refusal_document_id       uuid REFERENCES core.document(id),
  -- whole days from request to response. `::date` would be timezone-dependent and so not
  -- immutable; the epoch difference is the same number without the ambiguity.
  days_to_consent           int GENERATED ALWAYS AS (
    CASE WHEN responded_at IS NULL THEN NULL
         ELSE floor(extract(epoch FROM (responded_at - sent_at)) / 86400)::int END
  ) STORED
);
CREATE INDEX IF NOT EXISTS consent_request_slice_idx ON market.consent_request (slice_id);

CREATE TABLE IF NOT EXISTS market.consent_instrument (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id            uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  listing_id           uuid NOT NULL REFERENCES market.listing(id) ON DELETE CASCADE,
  slice_id             uuid NOT NULL REFERENCES market.slice(id) ON DELETE CASCADE,
  consent_request_id   uuid NOT NULL REFERENCES market.consent_request(id) ON DELETE CASCADE,
  signed_by_authority_id uuid NOT NULL REFERENCES market.consent_authority(id),
  received_at          timestamptz NOT NULL DEFAULT ops.now(),
  document_id          uuid NOT NULL REFERENCES core.document(id),
  per_transaction      boolean NOT NULL DEFAULT true,
  carve_out_ref        text,
  UNIQUE (slice_id)
);

-- "Verbal comfort is not consent": the signer must be on the register and active at the
-- moment the instrument is received (19 §5).
CREATE OR REPLACE FUNCTION market.assert_authority_on_register() RETURNS trigger AS $$
DECLARE a market.consent_authority;
BEGIN
  SELECT * INTO a FROM market.consent_authority WHERE id = NEW.signed_by_authority_id;
  IF NOT FOUND OR NOT a.active THEN
    RAISE EXCEPTION 'authority_not_on_register: consent must be signed by an ACTIVE consent authority (19 §5) — verbal comfort is not consent'
      USING ERRCODE = '23514';
  END IF;
  IF a.verified_at IS NULL OR a.verified_at > NEW.received_at THEN
    RAISE EXCEPTION 'authority_not_verified_at_receipt: authority % was not verified on the register at %', a.id, NEW.received_at
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS consent_instrument_authority ON market.consent_instrument;
CREATE TRIGGER consent_instrument_authority
  BEFORE INSERT ON market.consent_instrument
  FOR EACH ROW EXECUTE FUNCTION market.assert_authority_on_register();

CREATE TABLE IF NOT EXISTS market.execution_confirmation (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                 uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  listing_id                uuid NOT NULL REFERENCES market.listing(id) ON DELETE CASCADE,
  slice_id                  uuid NOT NULL REFERENCES market.slice(id) ON DELETE CASCADE UNIQUE,
  confirmed_at              timestamptz NOT NULL DEFAULT ops.now(),
  confirmed_by_authority_id uuid REFERENCES market.consent_authority(id),
  op_provisioned            boolean NOT NULL,
  op_billing_reattributed   boolean NOT NULL,
  op_obligation_netted      boolean NOT NULL,
  buyer_provider_tenant_ref text NOT NULL,
  document_id               uuid NOT NULL REFERENCES core.document(id),
  -- All three operations, or it is not an execution (20 §3).
  CONSTRAINT execution_three_operations CHECK (op_provisioned AND op_billing_reattributed AND op_obligation_netted)
);

-- ── settlement (Invariant 2) ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS market.settlement (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id          uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,   -- seller
  buyer_tenant_id    uuid NOT NULL REFERENCES core.tenant(id) ON DELETE RESTRICT,
  listing_id         uuid NOT NULL REFERENCES market.listing(id) ON DELETE CASCADE,
  slice_id           uuid NOT NULL REFERENCES market.slice(id) ON DELETE CASCADE UNIQUE,
  transfer_amount    numeric(20,6) NOT NULL,       -- signed
  currency           char(3) NOT NULL,
  usd_ref            numeric(20,6),
  fx_rate_id         uuid REFERENCES register.fx_rate(id),
  payer_tenant_id    uuid NOT NULL REFERENCES core.tenant(id),
  payee_tenant_id    uuid NOT NULL REFERENCES core.tenant(id),
  funds_collected_at timestamptz NOT NULL,
  payout_at          timestamptz,
  payout_amount      numeric(20,6),
  refunded_at        timestamptz,
  first_settlement_hold_until timestamptz,
  state              market.settlement_state NOT NULL DEFAULT 'collected',
  processor_ref      text,
  created_at         timestamptz NOT NULL DEFAULT ops.now(),
  -- Invariant 2, the promise the whole product rests on.
  CONSTRAINT settlement_payout_within_28_days CHECK (payout_at IS NULL OR payout_at <= funds_collected_at + interval '28 days'),
  CONSTRAINT settlement_payout_after_hold CHECK (payout_at IS NULL OR first_settlement_hold_until IS NULL OR payout_at >= first_settlement_hold_until),
  -- Never netted: the fee is invoiced separately, it is not deducted from the payout.
  CONSTRAINT settlement_payout_never_netted CHECK (payout_amount IS NULL OR payout_amount = abs(transfer_amount)),
  CONSTRAINT settlement_parties_differ CHECK (payer_tenant_id <> payee_tenant_id)
);

CREATE TABLE IF NOT EXISTS market.payment_event (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  settlement_id   uuid NOT NULL REFERENCES market.settlement(id) ON DELETE CASCADE,
  kind            market.payment_event_kind NOT NULL,
  amount          numeric(20,6) NOT NULL,
  currency        char(3) NOT NULL,
  at              timestamptz NOT NULL DEFAULT ops.now(),
  adapter_ref     text,
  idempotency_key text NOT NULL UNIQUE,
  raw             jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS payment_event_settlement_idx ON market.payment_event (settlement_id, at);

-- ── fees (20 §6) ──────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS market.fee_schedule (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code                   text NOT NULL,
  price_mode             market.price_mode,
  market_form            market.market_form NOT NULL DEFAULT 'assignment',
  -- lint-schema: allow seller_rate a ratio of the face value, not money — the currency is the invoice's (fee_assessment.invoice_currency).
  seller_rate            numeric(5,4),
  -- lint-schema: allow buyer_rate a ratio, not money — see seller_rate.
  buyer_rate             numeric(5,4),
  buyer_requires_guarantee boolean NOT NULL DEFAULT false,
  -- lint-schema: allow provider_share_cap a ratio of the seller fee (19 §4 rung 5), not money.
  provider_share_cap     numeric(5,4),
  -- lint-schema: allow flat_amount_usd the withdrawn-after-match cost is a flat USD figure carried here rather than as a constant (ADR-18); it is tagged [EST].
  flat_amount_usd        numeric(20,6),
  engine                 market.fee_engine NOT NULL DEFAULT 'face_value',
  provenance_tag         text NOT NULL DEFAULT 'EST',
  note                   text,
  effective_from         timestamptz NOT NULL,
  effective_to           timestamptz,
  CONSTRAINT fee_schedule_validity CHECK (effective_to IS NULL OR effective_to > effective_from),
  CONSTRAINT fee_schedule_no_overlap EXCLUDE USING gist (
    code WITH =, tstzrange(effective_from, effective_to) WITH &&
  )
);

CREATE TABLE IF NOT EXISTS market.fee_assessment (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id        uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,   -- seller
  buyer_tenant_id  uuid REFERENCES core.tenant(id),
  listing_id       uuid NOT NULL REFERENCES market.listing(id) ON DELETE CASCADE,
  slice_id         uuid NOT NULL REFERENCES market.slice(id) ON DELETE CASCADE UNIQUE,
  schedule_id      uuid NOT NULL REFERENCES market.fee_schedule(id),
  base_face_value  numeric(20,6) NOT NULL,         -- units × committed_rate; sign-independent
  base_currency    char(3) NOT NULL,
  seller_fee       numeric(20,6) NOT NULL DEFAULT 0,
  buyer_fee        numeric(20,6) NOT NULL DEFAULT 0,
  provider_share   numeric(20,6) NOT NULL DEFAULT 0,
  provider_tenant_id uuid REFERENCES core.tenant(id),
  invoice_currency char(3) NOT NULL,
  usd_ref          numeric(20,6),
  waived           boolean NOT NULL DEFAULT false,
  waiver_id        uuid,
  assessed_at      timestamptz NOT NULL DEFAULT ops.now(),
  finalised_at     timestamptz,
  status           text NOT NULL DEFAULT 'assessed',
  CONSTRAINT fee_base_non_negative CHECK (base_face_value >= 0),
  CONSTRAINT fee_non_negative CHECK (seller_fee >= 0 AND buyer_fee >= 0 AND provider_share >= 0),
  -- 19 §4 rung 5: the provider share never exceeds half the seller fee.
  CONSTRAINT fee_provider_share_cap CHECK (provider_share <= 0.5 * seller_fee)
);

CREATE TABLE IF NOT EXISTS market.fee_waiver (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fee_assessment_id uuid NOT NULL REFERENCES market.fee_assessment(id) ON DELETE CASCADE UNIQUE,
  reason            text NOT NULL CHECK (reason IN ('launch_first_three')),
  would_have_been   numeric(20,6) NOT NULL,
  currency          char(3) NOT NULL,
  approved_by       uuid NOT NULL REFERENCES auth."user"(id),
  at                timestamptz NOT NULL DEFAULT ops.now()
);

CREATE OR REPLACE FUNCTION market.assert_waiver_cap() RETURNS trigger AS $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM market.fee_waiver WHERE reason = 'launch_first_three';
  IF n > 3 THEN
    RAISE EXCEPTION 'waiver_cap: the launch waiver is the first three, ever (20 §6); this would be number %', n
      USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS fee_waiver_cap ON market.fee_waiver;
CREATE CONSTRAINT TRIGGER fee_waiver_cap
  AFTER INSERT ON market.fee_waiver
  DEFERRABLE INITIALLY IMMEDIATE
  FOR EACH ROW EXECUTE FUNCTION market.assert_waiver_cap();

DO $$ BEGIN
  ALTER TABLE market.fee_assessment ADD CONSTRAINT fee_assessment_waiver_fk FOREIGN KEY (waiver_id) REFERENCES market.fee_waiver(id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS market.fee_invoice (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fee_assessment_id uuid NOT NULL REFERENCES market.fee_assessment(id) ON DELETE CASCADE,
  party_tenant_id   uuid NOT NULL REFERENCES core.tenant(id),
  side              text NOT NULL CHECK (side IN ('seller', 'buyer', 'provider')),
  amount            numeric(20,6) NOT NULL,
  currency          char(3) NOT NULL,
  usd_ref           numeric(20,6),
  stripe_invoice_ref text,
  issued_at         timestamptz NOT NULL DEFAULT ops.now(),
  UNIQUE (fee_assessment_id, side)
);

-- ── the evidence pack (20 §9) ─────────────────────────────────────────────────────────
-- `complete` is generated from the presence of every item, so "the pack is complete" is a
-- fact about the rows and not a flag somebody set.
CREATE TABLE IF NOT EXISTS market.evidence_pack (
  id                          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                   uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  buyer_tenant_id             uuid NOT NULL REFERENCES core.tenant(id),
  listing_id                  uuid NOT NULL REFERENCES market.listing(id) ON DELETE CASCADE,
  slice_id                    uuid NOT NULL REFERENCES market.slice(id) ON DELETE CASCADE UNIQUE,
  seller_schedule_document_id uuid REFERENCES core.document(id),
  buyer_schedule_document_id  uuid REFERENCES core.document(id),
  consent_instrument_id       uuid REFERENCES market.consent_instrument(id),
  execution_confirmation_id   uuid REFERENCES market.execution_confirmation(id),
  settlement_id               uuid REFERENCES market.settlement(id),
  settled_price_document_id   uuid REFERENCES core.document(id),
  units                       numeric(20,6),
  unit                        text,
  instrument                  market.instrument_kind,
  constraints                 jsonb,
  remaining_term_bucket       text,
  corridor_at_match           jsonb,
  reference_basis             jsonb,
  hours_to_close              numeric(10,2),
  ubo_overlap_result          boolean,
  broker_not_principal_attested_by uuid REFERENCES auth."user"(id),
  broker_not_principal_attested_at timestamptz,
  pack_sha256                 char(64),
  completed_at                timestamptz,
  complete                    boolean GENERATED ALWAYS AS (
    seller_schedule_document_id IS NOT NULL
    AND buyer_schedule_document_id IS NOT NULL
    AND consent_instrument_id IS NOT NULL
    AND execution_confirmation_id IS NOT NULL
    AND settlement_id IS NOT NULL
    AND settled_price_document_id IS NOT NULL
    AND ubo_overlap_result IS NOT NULL
    AND broker_not_principal_attested_by IS NOT NULL
    AND broker_not_principal_attested_at IS NOT NULL
    AND pack_sha256 IS NOT NULL
  ) STORED
);

DO $$ BEGIN
  ALTER TABLE market.listing ADD CONSTRAINT listing_evidence_pack_fk FOREIGN KEY (evidence_pack_id) REFERENCES market.evidence_pack(id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Weak-attestation instruments: the seller uploads a signed rate-limit probe receipt. The
-- app never sees a key — that is the whole point of the receipt.
CREATE TABLE IF NOT EXISTS market.seller_probe_receipt (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  listing_id  uuid NOT NULL REFERENCES market.listing(id) ON DELETE CASCADE,
  document_id uuid NOT NULL REFERENCES core.document(id),
  observed_at timestamptz NOT NULL,
  headroom    jsonb NOT NULL DEFAULT '{}',
  accepted_by uuid REFERENCES auth."user"(id),
  accepted_at timestamptz
);

CREATE TABLE IF NOT EXISTS market.mode_evaluation (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  instrument_rule_id uuid NOT NULL REFERENCES market.instrument_rule(id) ON DELETE CASCADE,
  as_of              date NOT NULL,
  attested_listings  int NOT NULL DEFAULT 0,
  active_buyers      int NOT NULL DEFAULT 0,
  active_sellers     int NOT NULL DEFAULT 0,
  rfqs_per_week      int NOT NULL DEFAULT 0,
  quote_dispersion_pct numeric(8,4),
  recommended_mode   market.price_mode NOT NULL,
  applied            boolean NOT NULL DEFAULT false,
  UNIQUE (instrument_rule_id, as_of)
);

CREATE TABLE IF NOT EXISTS market.sla_breach (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_type  text NOT NULL,
  subject_ref   uuid NOT NULL,
  sla           text NOT NULL,
  due_at        timestamptz NOT NULL,
  breached_at   timestamptz NOT NULL DEFAULT ops.now(),
  resolved_at   timestamptz,
  note          text
);
CREATE INDEX IF NOT EXISTS sla_breach_subject_idx ON market.sla_breach (subject_type, subject_ref);

-- ══════════════════════════════════════════════════════════════════════════════════════
-- Guards and transition triggers (integrity.md §1.12)
-- ══════════════════════════════════════════════════════════════════════════════════════
-- Every refusal carries a reason code in DETAIL, so the UI can render REF with the corpus
-- rule beside it rather than "something went wrong".
--
-- The guard NAMES are domain/lifecycle's (`domain/lifecycle/transitions.ts` is the single
-- source and `matrix.json` its export); tests/db/transitions.test.ts asserts row-for-row
-- parity between that file and the two seed tables.

CREATE OR REPLACE FUNCTION market.refuse(code text, msg text) RETURNS void AS $$
BEGIN
  RAISE EXCEPTION '% — %', code, msg USING ERRCODE = '23514', DETAIL = 'reason=' || code;
END $$ LANGUAGE plpgsql;

-- 08 §2.5: an attestation older than 24 hours is not an attestation.
CREATE OR REPLACE FUNCTION market.has_fresh_attestation(p_listing uuid) RETURNS boolean AS $$
  SELECT EXISTS (
    SELECT 1 FROM market.attestation_poll p
     WHERE p.listing_id = p_listing AND p.result = 'ok'
       AND p.polled_at >= ops.now() - interval '24 hours'
  )
$$ LANGUAGE sql STABLE;

-- plpgsql, not sql: compliance.sanction_event is created in 0009 and a LANGUAGE sql body
-- is parsed at CREATE time. The dependency is real and one-directional (market reads the
-- ladder); plpgsql resolves it at call time.
CREATE OR REPLACE FUNCTION market.seller_is_suspended(p_tenant uuid) RETURNS boolean AS $$
DECLARE hit boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM compliance.sanction_event e
     WHERE e.tenant_id = p_tenant AND e.lifted_at IS NULL
       AND e.step IN ('suspended', 'delisted')
  ) INTO hit;
  RETURN hit;
END $$ LANGUAGE plpgsql STABLE;

-- ── listing guards ────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION market.guard_listing(g text, l market.listing) RETURNS jsonb AS $$
DECLARE
  c register.commitment;
  r market.instrument_rule;
  res jsonb := jsonb_build_object('guard', g, 'at', ops.now());
  ok boolean;
BEGIN
  SELECT * INTO c FROM register.commitment WHERE id = l.commitment_id;
  SELECT * INTO r FROM market.instrument_rule WHERE id = l.instrument_rule_id;

  IF g = 'free' THEN
    RETURN res;

  ELSIF g = 'g_attested' THEN
    IF NOT market.has_fresh_attestation(l.id) THEN
      PERFORM market.refuse('attestation_stale', 'no attestation_poll with result=ok in the last 24 hours (08 §2.5)');
    END IF;
    IF c.source_document_id IS NULL THEN
      PERFORM market.refuse('commitment_unevidenced', 'the commitment has no source document (16 §4.4)');
    END IF;
    IF c.data_quality <> 'verified' THEN
      PERFORM market.refuse('commitment_unverified', 'the commitment terms are not second-human verified');
    END IF;

  ELSIF g = 'g_kyb' THEN
    IF l.seller_kyb_tier < 'T2' THEN
      PERFORM market.refuse('kyb_failed', 'a seller is T2 or above (08 §2.1)');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM compliance.trusted_payout_account t WHERE t.tenant_id = l.tenant_id AND t.active) THEN
      PERFORM market.refuse('no_trusted_payout_account', 'no active trusted payout account in the seller''s own name (08 §6)');
    END IF;

  ELSIF g = 'g_precheck' THEN
    IF r.refused_in_writing THEN
      PERFORM market.refuse('class_refused_in_writing', 'the provider has refused this class in writing (19 §2)');
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM market.consent_authority a
       WHERE a.provider = r.provider AND (a.instrument IS NULL OR a.instrument = r.instrument) AND a.active
    ) THEN
      PERFORM market.refuse('authority_unknown', 'no active consent authority on the register for this provider (19 §5)');
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM compliance.provenance_declaration d WHERE d.listing_id = l.id AND NOT d.from_credit_broker
    ) THEN
      PERFORM market.refuse('provenance_missing', 'a signed provenance declaration is required, and never from a credit broker (08 §2.3)');
    END IF;
    IF r.consent_cycle_days_p50 IS NULL AND (l.expires_on - ops.today()) < 120 THEN
      PERFORM market.refuse('term_too_short', 'until the consent cycle is measured we work only on commitments with 120+ days left (20 §3)');
    END IF;
    IF r.consent_cycle_days_p50 IS NOT NULL AND l.transfer_by IS NOT NULL
       AND l.transfer_by > (l.expires_on - r.consent_cycle_days_p50) THEN
      PERFORM market.refuse('transfer_by_too_late', 'transfer_by leaves less than the measured consent cycle before expiry');
    END IF;

  ELSIF g = 'g_listed' THEN
    IF l.corridor_status IS DISTINCT FROM 'open' THEN
      PERFORM market.refuse('corridor_empty', 'the corridor is empty: there is no price that helps both sides (20 §5)');
    END IF;
    IF l.screen_band IS NULL THEN
      PERFORM market.refuse('not_screened', 'the listing has not been screened (08 §2.4, ADR-02)');
    END IF;
    IF l.screen_band = 'red' THEN
      PERFORM market.refuse('stolen_inventory_red', 'the screen returned red (08 §2.4)');
    END IF;
    IF l.screen_band = 'amber' THEN
      SELECT EXISTS (SELECT 1 FROM compliance.screen_review s WHERE s.listing_id = l.id AND s.outcome = 'approved') INTO ok;
      IF NOT ok THEN
        PERFORM market.refuse('amber_review_pending', 'an amber band is held until a four-business-hour review approves it (08 §2.4)');
      END IF;
      IF NOT EXISTS (SELECT 1 FROM compliance.distress_attestation d WHERE d.listing_id = l.id) THEN
        PERFORM market.refuse('distress_attestation_missing', 'an amber listing needs a signed distress attestation (08 §2.4)');
      END IF;
    END IF;
    IF NOT market.has_fresh_attestation(l.id) THEN
      PERFORM market.refuse('attestation_stale', 'a fresh attestation poll is required to enter listed (08 §2.5)');
    END IF;
    IF market.seller_is_suspended(l.tenant_id) THEN
      PERFORM market.refuse('seller_suspended', 'the seller is suspended (08 §3.4)');
    END IF;

  ELSIF g = 'g_rejected' THEN
    IF l.exit_reason IS NULL OR l.exit_reason NOT IN (
      -- domain/lifecycle REJECTED_REASON_CODES is the source: integrity.md's seven plus the
      -- three the listability trigger and the precheck guard can produce.
      'attestation_failed', 'kyb_failed', 'class_refused_in_writing', 'authority_unknown',
      'stolen_inventory_red', 'corridor_empty', 'credit_broker',
      'promotional', 'unverified_commitment', 'under_120_days'
    ) THEN
      PERFORM market.refuse('rejection_reason_unknown', 'a rejection carries one of the documented reason codes (20 §3; domain/lifecycle)');
    END IF;

  ELSIF g = 'g_listing_expired' THEN
    IF l.transfer_by IS NULL OR ops.today() <= l.transfer_by THEN
      PERFORM market.refuse('not_yet_expired', 'transfer_by has not passed (20 §3)');
    END IF;

  ELSE
    PERFORM market.refuse('guard_unknown', format('no guard named %s', g));
  END IF;

  RETURN res || jsonb_build_object('passed', true);
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION market.guard_listing_transition() RETURNS trigger AS $$
DECLARE t market.listing_transition; results jsonb;
BEGIN
  IF OLD.state = NEW.state THEN RETURN NEW; END IF;
  IF OLD.state IN ('rejected', 'withdrawn', 'expired') THEN
    PERFORM market.refuse('terminal_state', format('the listing already exited at %s (20 §3)', OLD.state));
  END IF;
  SELECT * INTO t FROM market.listing_transition WHERE from_state = OLD.state AND to_state = NEW.state;
  IF NOT FOUND THEN
    PERFORM market.refuse('transition_not_in_matrix', format('%s -> %s is not a legal listing move (20 §3)', OLD.state, NEW.state));
  END IF;
  results := market.guard_listing(t.guard_name, NEW);

  NEW.attested_at         := CASE WHEN NEW.state = 'attested'         THEN ops.now() ELSE NEW.attested_at END;
  NEW.kyb_cleared_at      := CASE WHEN NEW.state = 'kyb_cleared'      THEN ops.now() ELSE NEW.kyb_cleared_at END;
  NEW.consent_precheck_at := CASE WHEN NEW.state = 'consent_precheck' THEN ops.now() ELSE NEW.consent_precheck_at END;
  NEW.listed_at           := CASE WHEN NEW.state = 'listed'           THEN ops.now() ELSE NEW.listed_at END;
  IF t.exit_kind = 'exit' THEN
    NEW.exited_at   := ops.now();
    NEW.exit_reason := coalesce(NEW.exit_reason, NEW.state::text);
  END IF;

  INSERT INTO market.listing_state_event (listing_id, from_state, to_state, at, actor, guard_results)
  VALUES (NEW.id, OLD.state, NEW.state, ops.now(), core.current_user(), results);
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS listing_transition ON market.listing;
CREATE TRIGGER listing_transition
  BEFORE UPDATE OF state ON market.listing
  FOR EACH ROW EXECUTE FUNCTION market.guard_listing_transition();

-- ── slice guards ──────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION market.guard_slice(g text, s market.slice) RETURNS jsonb AS $$
DECLARE
  l market.listing;
  res jsonb := jsonb_build_object('guard', g, 'at', ops.now());
BEGIN
  SELECT * INTO l FROM market.listing WHERE id = s.listing_id;

  IF g = 'g_consent_requested' THEN
    IF NOT EXISTS (SELECT 1 FROM market.consent_request cr WHERE cr.slice_id = s.id AND cr.state = 'sent') THEN
      PERFORM market.refuse('consent_request_missing', 'the consent request has not been sent (19 §5)');
    END IF;
    IF NOT market.has_fresh_attestation(s.listing_id) THEN
      PERFORM market.refuse('attestation_stale', 'the attestation is re-polled at consent request (08 §2.5)');
    END IF;

  ELSIF g = 'g_consented' THEN
    IF NOT EXISTS (SELECT 1 FROM market.consent_instrument ci WHERE ci.slice_id = s.id) THEN
      PERFORM market.refuse('consent_instrument_missing', 'a signed consent instrument is required (19 §5)');
    END IF;
    -- ADR-04: the money is collected on entry to `consented`, in the same transaction.
    IF NOT EXISTS (SELECT 1 FROM market.settlement st WHERE st.slice_id = s.id AND st.funds_collected_at IS NOT NULL) THEN
      PERFORM market.refuse('funds_not_collected', 'funds are collected on consent (ADR-04); the slice stays at consent_requested with funding_pending');
    END IF;

  ELSIF g = 'g_executed' THEN
    IF NOT EXISTS (SELECT 1 FROM market.execution_confirmation e WHERE e.slice_id = s.id) THEN
      PERFORM market.refuse('execution_unconfirmed', 'the provider has not confirmed the three operations (20 §3)');
    END IF;

  ELSIF g = 'g_settled' THEN
    IF NOT EXISTS (SELECT 1 FROM market.settlement st WHERE st.slice_id = s.id AND st.payout_at IS NOT NULL) THEN
      PERFORM market.refuse('payout_missing', 'the payout has not been made (20 §6; 28-day rule)');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM market.fee_assessment f WHERE f.slice_id = s.id AND f.finalised_at IS NOT NULL) THEN
      PERFORM market.refuse('fee_not_finalised', 'the fee assessment is finalised at execution and invoiced separately (Invariant 2)');
    END IF;

  ELSIF g = 'g_printed' THEN
    IF NOT EXISTS (SELECT 1 FROM market.evidence_pack p WHERE p.slice_id = s.id AND p.complete) THEN
      PERFORM market.refuse('evidence_pack_incomplete', 'a print needs a complete evidence pack (20 §9)');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM index.market_reference mr WHERE mr.slice_id = s.id AND mr.is_print) THEN
      PERFORM market.refuse('no_market_reference', 'the print is entered across the barrier by market.print() (ADR-03)');
    END IF;

  ELSIF g = 'g_withdrawn_from_matched' THEN
    IF NOT EXISTS (SELECT 1 FROM market.match m WHERE m.slice_id = s.id AND m.buyer_documented_costs IS NOT NULL) THEN
      PERFORM market.refuse('buyer_costs_undocumented', 'withdrawing after a match costs the seller the buyer''s documented costs (20 §3, ADR-18)');
    END IF;

  ELSIF g = 'g_listing_expired' THEN
    IF l.transfer_by IS NULL OR ops.today() <= l.transfer_by THEN
      PERFORM market.refuse('not_yet_expired', 'transfer_by has not passed (20 §3)');
    END IF;

  ELSIF g = 'g_refused' THEN
    IF NOT EXISTS (
      SELECT 1 FROM market.consent_request cr
       WHERE cr.slice_id = s.id AND cr.state = 'refused' AND cr.refusal_document_id IS NOT NULL
    ) THEN
      PERFORM market.refuse('refusal_undocumented', 'a refusal is a written refusal (19 §5); no fee is due');
    END IF;

  ELSIF g = 'g_failed_execution' THEN
    IF EXISTS (SELECT 1 FROM market.execution_confirmation e WHERE e.slice_id = s.id) THEN
      PERFORM market.refuse('already_executed', 'the provider confirmed execution');
    END IF;
    IF s.consented_at IS NULL OR ops.now() < ops.add_business_days(s.consented_at, 10) THEN
      PERFORM market.refuse('execution_window_open', 'the provider has ten business days from consent (integrity.md §5 choice 11)');
    END IF;

  ELSIF g = 'g_refunded' THEN
    IF NOT EXISTS (
      SELECT 1 FROM market.payment_event pe JOIN market.settlement st ON st.id = pe.settlement_id
       WHERE st.slice_id = s.id AND pe.kind = 'refund'
    ) THEN
      PERFORM market.refuse('refund_missing', 'a failed execution is refunded in full before the slice is refunded (20 §3)');
    END IF;

  ELSE
    PERFORM market.refuse('guard_unknown', format('no guard named %s', g));
  END IF;

  RETURN res || jsonb_build_object('passed', true);
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION market.guard_slice_transition() RETURNS trigger AS $$
DECLARE t market.slice_transition; results jsonb;
BEGIN
  IF OLD.state = NEW.state THEN RETURN NEW; END IF;
  -- 20 §3, the sentence the whole exit table exists to protect.
  IF OLD.state IN ('executed', 'settled', 'printed') THEN
    PERFORM market.refuse('no_exit_after_executed', format('no exit after executed: the slice is at %s (20 §3)', OLD.state));
  END IF;
  IF OLD.state IN ('withdrawn', 'expired', 'refused', 'refunded') THEN
    PERFORM market.refuse('terminal_state', format('the slice already exited at %s', OLD.state));
  END IF;
  SELECT * INTO t FROM market.slice_transition WHERE from_state = OLD.state AND to_state = NEW.state;
  IF NOT FOUND THEN
    PERFORM market.refuse('transition_not_in_matrix', format('%s -> %s is not a legal slice move (20 §3)', OLD.state, NEW.state));
  END IF;
  results := market.guard_slice(t.guard_name, NEW);

  NEW.consent_requested_at := CASE WHEN NEW.state = 'consent_requested' THEN ops.now() ELSE NEW.consent_requested_at END;
  NEW.consented_at         := CASE WHEN NEW.state = 'consented'         THEN ops.now() ELSE NEW.consented_at END;
  NEW.executed_at          := CASE WHEN NEW.state = 'executed'          THEN ops.now() ELSE NEW.executed_at END;
  NEW.settled_at           := CASE WHEN NEW.state = 'settled'           THEN ops.now() ELSE NEW.settled_at END;
  NEW.printed_at           := CASE WHEN NEW.state = 'printed'           THEN ops.now() ELSE NEW.printed_at END;
  IF t.exit_kind = 'exit' THEN
    NEW.exited_at   := ops.now();
    NEW.exit_reason := coalesce(NEW.exit_reason, NEW.state::text);
    NEW.released_at := coalesce(NEW.released_at, ops.now());
  END IF;

  INSERT INTO market.slice_state_event (slice_id, from_state, to_state, at, actor, guard_results)
  VALUES (NEW.id, OLD.state, NEW.state, ops.now(), core.current_user(), results);
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS slice_transition ON market.slice;
CREATE TRIGGER slice_transition
  BEFORE UPDATE OF state ON market.slice
  FOR EACH ROW EXECUTE FUNCTION market.guard_slice_transition();

-- ── party and listability triggers (Invariant 10, R2) ─────────────────────────────────
CREATE OR REPLACE FUNCTION market.assert_listing_party_is_customer() RETURNS trigger AS $$
DECLARE ot core.org_type;
BEGIN
  SELECT org_type INTO ot FROM core.tenant WHERE id = NEW.tenant_id;
  IF ot IS DISTINCT FROM 'customer' THEN
    PERFORM market.refuse('party_not_customer', 'only a customer org can be a listing party — staff and index cannot trade (Invariant 10, GOV4)');
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS listing_party_is_customer ON market.listing;
CREATE TRIGGER listing_party_is_customer
  BEFORE INSERT OR UPDATE OF tenant_id ON market.listing
  FOR EACH ROW EXECUTE FUNCTION market.assert_listing_party_is_customer();

CREATE OR REPLACE FUNCTION market.assert_commitment_listable() RETURNS trigger AS $$
DECLARE c register.commitment; r market.instrument_rule;
BEGIN
  SELECT * INTO c FROM register.commitment WHERE id = NEW.commitment_id;
  SELECT * INTO r FROM market.instrument_rule WHERE id = NEW.instrument_rule_id;
  IF c.promotional THEN
    PERFORM market.refuse('promotional_not_listable', 'promotional, startup, trial and grant credits are never listable (R2; 08 §2.3)');
  END IF;
  IF c.tenant_id <> NEW.tenant_id THEN
    PERFORM market.refuse('commitment_not_owned', 'a seller may only list its own commitment');
  END IF;
  IF r.refused_in_writing THEN
    PERFORM market.refuse('class_refused_in_writing', 'the provider has refused this class in writing (19 §2)');
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS listing_commitment_listable ON market.listing;
CREATE TRIGGER listing_commitment_listable
  BEFORE INSERT OR UPDATE OF commitment_id, instrument_rule_id ON market.listing
  FOR EACH ROW EXECUTE FUNCTION market.assert_commitment_listable();

-- ── the slice cap and Mode 1 (08 §2.3, ADR-01) ────────────────────────────────────────
CREATE OR REPLACE FUNCTION market.assert_slice_capacity() RETURNS trigger AS $$
DECLARE l market.listing; reserved numeric(20,6); remaining numeric(20,6); ot core.org_type; n int;
BEGIN
  SELECT * INTO l FROM market.listing WHERE id = NEW.listing_id FOR UPDATE;

  SELECT org_type INTO ot FROM core.tenant WHERE id = NEW.buyer_tenant_id;
  IF ot IS DISTINCT FROM 'customer' THEN
    PERFORM market.refuse('party_not_customer', 'only a customer org can be a buyer (Invariant 10)');
  END IF;
  IF NEW.buyer_tenant_id = l.tenant_id THEN
    PERFORM market.refuse('self_match', 'a seller may not buy its own slice');
  END IF;

  -- Mode 1: exactly one slice per listing (ADR-01).
  IF NOT l.divisible THEN
    SELECT count(*) INTO n FROM market.slice s WHERE s.listing_id = l.id AND s.id <> NEW.id AND s.released_at IS NULL;
    IF n >= 1 THEN
      PERFORM market.refuse('mode_one_slice_only', 'an indivisible listing carries exactly one slice (ADR-01)');
    END IF;
  END IF;

  SELECT coalesce(sum(units), 0) INTO reserved
    FROM market.slice s WHERE s.listing_id = l.id AND s.id <> NEW.id AND s.released_at IS NULL;
  IF reserved + NEW.units > l.units THEN
    PERFORM market.refuse('over_reserved', 'reserved units would exceed the listing (08 §2.3 listing cap)');
  END IF;

  SELECT p.remaining_units INTO remaining
    FROM market.attestation_poll p WHERE p.listing_id = l.id AND p.result = 'ok'
   ORDER BY p.polled_at DESC LIMIT 1;
  IF remaining IS NOT NULL AND l.units > remaining THEN
    PERFORM market.refuse('listing_exceeds_attested', 'the listing exceeds the attested remaining units (08 §2.3)');
  END IF;

  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS slice_capacity ON market.slice;
CREATE TRIGGER slice_capacity
  BEFORE INSERT OR UPDATE OF units, listing_id, buyer_tenant_id ON market.slice
  FOR EACH ROW EXECUTE FUNCTION market.assert_slice_capacity();

-- units_available decrements at match and comes back on release (08 §2.3).
CREATE OR REPLACE FUNCTION market.sync_units_available() RETURNS trigger AS $$
BEGIN
  UPDATE market.listing l
     SET units_available = l.units - coalesce((
           SELECT sum(s.units) FROM market.slice s WHERE s.listing_id = l.id AND s.released_at IS NULL
         ), 0)
   WHERE l.id = coalesce(NEW.listing_id, OLD.listing_id);
  RETURN NULL;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS slice_units_available ON market.slice;
CREATE TRIGGER slice_units_available
  AFTER INSERT OR UPDATE OF units, released_at OR DELETE ON market.slice
  FOR EACH ROW EXECUTE FUNCTION market.sync_units_available();

-- ── the match price lives inside the corridor (20 §5) ─────────────────────────────────
-- A cross-table rule, so a trigger rather than a CHECK; the corridor is on the listing.
CREATE OR REPLACE FUNCTION market.assert_price_within_corridor() RETURNS trigger AS $$
DECLARE l market.listing;
BEGIN
  SELECT * INTO l FROM market.listing WHERE id = NEW.listing_id;
  IF l.corridor_status IS DISTINCT FROM 'open' THEN
    PERFORM market.refuse('corridor_empty', 'there is no corridor to price inside (20 §5; no override in v0, ADR-18)');
  END IF;
  IF l.corridor_floor IS NULL OR l.corridor_ceiling IS NULL THEN
    PERFORM market.refuse('corridor_uncomputed', 'the corridor has not been computed for this listing');
  END IF;
  IF NEW.price_per_unit < l.corridor_floor OR NEW.price_per_unit > l.corridor_ceiling THEN
    PERFORM market.refuse('price_outside_corridor', format('%s is outside [%s, %s] (20 §5)', NEW.price_per_unit, l.corridor_floor, l.corridor_ceiling));
  END IF;
  IF NEW.price_currency <> l.settlement_currency THEN
    PERFORM market.refuse('currency_mismatch', 'the match prices in the listing''s settlement currency (05 §6)');
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS match_price_within_corridor ON market.match;
CREATE TRIGGER match_price_within_corridor
  BEFORE INSERT OR UPDATE OF price_per_unit, listing_id ON market.match
  FOR EACH ROW EXECUTE FUNCTION market.assert_price_within_corridor();

-- ── settlement: halts and reconciliation breaks stop a payout ─────────────────────────
CREATE OR REPLACE FUNCTION market.assert_payout_allowed() RETURNS trigger AS $$
BEGIN
  IF NEW.payout_at IS NULL OR NEW.payout_at IS NOT DISTINCT FROM OLD.payout_at THEN RETURN NEW; END IF;

  IF EXISTS (
    SELECT 1 FROM ops.halt h
     WHERE h.restored_at IS NULL
       AND (h.scope = 'all'
            OR h.scope = 'settlement_run'
            OR (h.scope = 'seller' AND h.scope_ref = NEW.tenant_id::text))
  ) THEN
    PERFORM market.refuse('halt_open', 'a halt covering this payout is open (08 §11, CB table)');
  END IF;

  IF EXISTS (
    SELECT 1 FROM ops.reconciliation_run r
     WHERE r.status = 'breaks_open'
       AND r.blocks_counterparty_tenant_id IN (NEW.tenant_id, NEW.buyer_tenant_id)
  ) THEN
    PERFORM market.refuse('recon_break_open', 'an unresolved reconciliation break blocks this counterparty''s next settlement (Invariant 22)');
  END IF;

  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS settlement_payout_allowed ON market.settlement;
CREATE TRIGGER settlement_payout_allowed
  BEFORE UPDATE OF payout_at ON market.settlement
  FOR EACH ROW EXECUTE FUNCTION market.assert_payout_allowed();

-- ── fee assessment: the cross-table half of the fee CHECKs (20 §6) ────────────────────
CREATE OR REPLACE FUNCTION market.assert_fee_assessment() RETURNS trigger AS $$
DECLARE sch market.fee_schedule; r market.instrument_rule;
BEGIN
  SELECT * INTO sch FROM market.fee_schedule WHERE id = NEW.schedule_id;
  SELECT ir.* INTO r FROM market.instrument_rule ir JOIN market.listing l ON l.instrument_rule_id = ir.id WHERE l.id = NEW.listing_id;

  IF NEW.buyer_fee > 0 AND NOT (coalesce(sch.buyer_requires_guarantee, false) AND coalesce(r.buyer_guarantee, false)) THEN
    PERFORM market.refuse('buyer_fee_without_guarantee', 'the buyer fee exists only where the buyer guarantee does (20 §6)');
  END IF;
  IF NEW.provider_share > 0 AND r.integration_depth <> 'native' THEN
    PERFORM market.refuse('provider_share_not_native', 'a provider revenue share exists only at native depth (19 §4 rung 5)');
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS fee_assessment_rules ON market.fee_assessment;
CREATE TRIGGER fee_assessment_rules
  BEFORE INSERT OR UPDATE OF buyer_fee, provider_share, schedule_id ON market.fee_assessment
  FOR EACH ROW EXECUTE FUNCTION market.assert_fee_assessment();

-- ══════════════════════════════════════════════════════════════════════════════════════
-- ADR-03 · market.print(slice_id) — the one door through the barrier
-- ══════════════════════════════════════════════════════════════════════════════════════
-- app_index has no grants on market.* beyond the evidence pack, expired quotes and the
-- index view. This SECURITY DEFINER function is how a print gets from the market side to
-- the index side, and it verifies the evidence pack first. P5-E extends it with the audit
-- rows (`print.enter`, `barrier_read`); the refusal and the reference insert are here.
CREATE OR REPLACE FUNCTION market.print(p_slice uuid) RETURNS uuid AS $$
DECLARE
  s market.slice; l market.listing; m market.match; p market.evidence_pack; st market.settlement;
  r market.instrument_rule; ci market.consent_instrument; doc_sha text; ref_id uuid;
BEGIN
  SELECT * INTO s FROM market.slice WHERE id = p_slice;
  IF NOT FOUND THEN
    PERFORM market.refuse('slice_unknown', format('no slice %s', p_slice));
  END IF;
  SELECT * INTO p FROM market.evidence_pack WHERE slice_id = p_slice;
  IF NOT FOUND OR NOT p.complete THEN
    PERFORM market.refuse('evidence_pack_incomplete', 'a print requires a complete evidence pack (20 §9, ADR-03)');
  END IF;

  SELECT * INTO l FROM market.listing WHERE id = s.listing_id;
  SELECT * INTO m FROM market.match WHERE slice_id = p_slice;
  SELECT * INTO st FROM market.settlement WHERE slice_id = p_slice;
  SELECT * INTO r FROM market.instrument_rule WHERE id = l.instrument_rule_id;
  SELECT * INTO ci FROM market.consent_instrument WHERE slice_id = p_slice;
  SELECT d.sha256 INTO doc_sha FROM core.document d WHERE d.id = ci.document_id;

  IF l.desk_principal THEN
    PERFORM market.refuse('desk_principal', 'T&E is never a principal (Invariant 10)');
  END IF;

  INSERT INTO index.market_reference (
    instrument, grade, region, data_class, tenor_start, tenor_end, basis, unit,
    rate, currency, n_inputs, methodology_version, effective_from, observed_at,
    consent_instrument_ref, countersignature_ref, desk_principal,
    listing_id, slice_id, evidence_pack_id, seller_tenant_id, buyer_tenant_id,
    pair_key, contributor_tenant_id, is_print
  ) VALUES (
    r.instrument, NULL, r.region, r.data_class, l.listed_at, l.expires_on::timestamptz,
    'desk_brokered', r.unit,
    coalesce(m.effective_all_in_per_unit, m.price_per_unit), m.price_currency, 1,
    (SELECT version FROM index.methodology ORDER BY effective_from DESC LIMIT 1),
    coalesce(st.payout_at, s.settled_at, ops.now()), coalesce(st.payout_at, s.settled_at, ops.now()),
    ci.id::text || ':' || coalesce(doc_sha, ''),
    p.id::text || ':' || p.pack_sha256,
    false,
    l.id, s.id, p.id, l.tenant_id, s.buyer_tenant_id,
    encode(digest(
      least(l.tenant_id::text, s.buyer_tenant_id::text) || '|' || greatest(l.tenant_id::text, s.buyer_tenant_id::text),
      'sha256'), 'hex'),
    l.tenant_id,
    m.is_print
  ) RETURNING id INTO ref_id;

  RETURN ref_id;
END $$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = market, index, core, register, ops, public;

COMMENT ON FUNCTION market.print(uuid) IS
  'ADR-03. The only path from market.* to index.market_reference. Refuses before the evidence pack is complete.';
