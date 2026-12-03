-- 0006 · desk — Layer 1. Leads, deals, the frozen baseline, the playbook, recovery, fees.
-- Owner P1. Corpus: 05 §3 (deal tables) · 14 §1 (roadmap) · runbook (c) playbook order ·
-- integrity.md §1.4; Invariant 19.
--
-- The load-bearing rule in this schema is `baseline_before_engagement`: T&E may not start
-- work on a deal until a forecast row, a countersigned document and a signature exist.
-- A success fee measured against a baseline invented afterwards is not a measurement.

CREATE TABLE IF NOT EXISTS desk.lead (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  side                  desk.lead_side NOT NULL,
  commitment_id         uuid REFERENCES register.commitment(id) ON DELETE SET NULL,
  instrument            market.instrument_kind,
  projected_stranding_usd numeric(20,6),
  currency              char(3) NOT NULL DEFAULT 'USD',
  source                text NOT NULL DEFAULT 'auto',   -- auto at ≥ $150k projected stranding
  status                text NOT NULL DEFAULT 'open',
  owner_user_id         uuid REFERENCES auth."user"(id),
  note                  text,
  created_at            timestamptz NOT NULL DEFAULT ops.now()
);
CREATE INDEX IF NOT EXISTS lead_tenant_idx ON desk.lead (tenant_id, side, status);

CREATE TABLE IF NOT EXISTS desk.deal (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id              uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  lead_id                uuid REFERENCES desk.lead(id) ON DELETE SET NULL,
  commitment_id          uuid REFERENCES register.commitment(id) ON DELETE SET NULL,
  stage                  desk.deal_stage NOT NULL DEFAULT 'identified',
  play                   desk.deal_play,
  owner_user_id          uuid REFERENCES auth."user"(id),
  -- the frozen baseline: an immutable forecast row, the countersigned PDF, the signature
  baseline_forecast_id   uuid REFERENCES register.stranding_forecast(id),
  baseline_document_id   uuid REFERENCES core.document(id),
  baseline_stranded      numeric(20,6),
  baseline_currency      char(3) NOT NULL DEFAULT 'USD',
  baseline_signed_at     timestamptz,
  baseline_signed_by     uuid REFERENCES auth."user"(id),
  fee_rate               numeric(5,4) NOT NULL DEFAULT 0.15,
  fee_floor              numeric(20,6),
  fee_cap                numeric(20,6),
  realised_stranded      numeric(20,6),
  realised_model_version text,
  measured_at            timestamptz,
  projected_stranding_usd numeric(20,6),
  intra_group            boolean NOT NULL DEFAULT false,   -- pilot 1: never a print
  listing_id             uuid,                             -- set when play = consented_reassignment
  opened_at              timestamptz NOT NULL DEFAULT ops.now(),
  closed_at              timestamptz,
  CONSTRAINT deal_fee_rate_band CHECK (fee_rate BETWEEN 0.05 AND 0.25),
  -- Invariant 19. The enum's declaration order gives `<` its meaning: everything before
  -- `engaged` may exist without a baseline; nothing from `engaged` onward may.
  CONSTRAINT baseline_before_engagement CHECK (
    stage < 'engaged'
    OR (baseline_signed_at IS NOT NULL AND baseline_forecast_id IS NOT NULL AND baseline_document_id IS NOT NULL)
  )
);
CREATE INDEX IF NOT EXISTS deal_tenant_stage_idx ON desk.deal (tenant_id, stage);
CREATE INDEX IF NOT EXISTS deal_commitment_idx ON desk.deal (commitment_id);

-- Append-only stage history, written by the trigger below. Forward-only except the one
-- legitimate reverse move, `closed_lost`.
CREATE TABLE IF NOT EXISTS desk.deal_stage_event (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  deal_id    uuid NOT NULL REFERENCES desk.deal(id) ON DELETE CASCADE,
  from_stage desk.deal_stage NOT NULL,
  to_stage   desk.deal_stage NOT NULL,
  at         timestamptz NOT NULL DEFAULT ops.now(),
  actor      uuid,
  note       text
);
CREATE INDEX IF NOT EXISTS deal_stage_event_deal_idx ON desk.deal_stage_event (deal_id, at);

CREATE OR REPLACE FUNCTION desk.guard_deal_stage() RETURNS trigger AS $$
BEGIN
  IF NEW.stage = OLD.stage THEN RETURN NEW; END IF;
  IF NEW.stage <> 'closed_lost' AND NEW.stage < OLD.stage THEN
    RAISE EXCEPTION 'deal_stage_forward_only: % -> % (only closed_lost may move backwards)', OLD.stage, NEW.stage
      USING ERRCODE = '23514';
  END IF;
  INSERT INTO desk.deal_stage_event (deal_id, from_stage, to_stage, at, actor)
  VALUES (OLD.id, OLD.stage, NEW.stage, ops.now(), core.current_user());
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS deal_stage_forward_only ON desk.deal;
CREATE TRIGGER deal_stage_forward_only
  BEFORE UPDATE OF stage ON desk.deal
  FOR EACH ROW EXECUTE FUNCTION desk.guard_deal_stage();

-- Invariant 19: a recovery without evidence is an assertion. The URI is not optional and
-- not empty.
CREATE TABLE IF NOT EXISTS desk.recovery_event (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id            uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  deal_id              uuid NOT NULL REFERENCES desk.deal(id) ON DELETE CASCADE,
  kind                 desk.recovery_kind NOT NULL,
  amount               numeric(20,6) NOT NULL,
  currency             char(3) NOT NULL DEFAULT 'USD',
  evidence_document_id uuid NOT NULL REFERENCES core.document(id),
  evidence_uri         text NOT NULL,
  occurred_on          date NOT NULL,
  recorded_at          timestamptz NOT NULL DEFAULT ops.now(),
  recorded_by          uuid REFERENCES auth."user"(id),
  CONSTRAINT recovery_evidence_uri_present CHECK (length(evidence_uri) > 0)
);
CREATE INDEX IF NOT EXISTS recovery_event_deal_idx ON desk.recovery_event (deal_id);

-- The runbook (c) order, one row per step, so the desk page is data and not a hard-coded list.
CREATE TABLE IF NOT EXISTS desk.playbook_step (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  deal_id    uuid NOT NULL REFERENCES desk.deal(id) ON DELETE CASCADE,
  seq        int NOT NULL,
  step       text NOT NULL,
  status     text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'done', 'refused', 'skipped')),
  refused_reason text,
  started_at timestamptz,
  done_at    timestamptz,
  UNIQUE (deal_id, seq)
);

-- The $50,000 rolling-12-month Azure reservation-exchange cap (runbook (c) step 3).
CREATE TABLE IF NOT EXISTS desk.azure_exchange_budget (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  billing_profile_ref text NOT NULL,
  window_start        date NOT NULL,
  refunded_to_date    numeric(20,6) NOT NULL DEFAULT 0,
  cap_amount          numeric(20,6) NOT NULL DEFAULT 50000,
  currency            char(3) NOT NULL DEFAULT 'USD',
  updated_at          timestamptz NOT NULL DEFAULT ops.now(),
  UNIQUE (tenant_id, billing_profile_ref, window_start),
  CONSTRAINT azure_budget_within_cap CHECK (refunded_to_date <= cap_amount)
);

CREATE TABLE IF NOT EXISTS desk.provider_contact (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider              register.provider_kind NOT NULL,
  person_name           text NOT NULL,
  role                  text,
  email                 text,
  relationship_strength int NOT NULL DEFAULT 1,
  last_contact_at       timestamptz,
  note                  text,
  created_at            timestamptz NOT NULL DEFAULT ops.now(),
  CONSTRAINT provider_contact_strength CHECK (relationship_strength BETWEEN 1 AND 5)
);

-- The desk success fee. Invoiced separately from anything the market settles (Invariant 2).
-- `blocked` is generated, not set: an independent recompute more than 1% away from the
-- first one blocks the invoice until a human looks (Invariant 19).
CREATE TABLE IF NOT EXISTS desk.fee_invoice (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  deal_id             uuid NOT NULL REFERENCES desk.deal(id) ON DELETE CASCADE,
  recovered           numeric(20,6) NOT NULL,
  fee                 numeric(20,6) NOT NULL,
  currency            char(3) NOT NULL,           -- TRY for a TR-resident customer, else USD
  usd_ref             numeric(20,6),
  fx_rate_id          uuid REFERENCES register.fx_rate(id),
  recompute_fee       numeric(20,6),
  recompute_delta_pct numeric(8,4),
  blocked             boolean GENERATED ALWAYS AS (coalesce(recompute_delta_pct, 0) > 1.0) STORED,
  stripe_invoice_ref  text,
  issued_at           timestamptz,
  created_at          timestamptz NOT NULL DEFAULT ops.now(),
  CONSTRAINT desk_fee_invoice_not_issued_while_blocked CHECK (issued_at IS NULL OR coalesce(recompute_delta_pct, 0) <= 1.0)
);
CREATE INDEX IF NOT EXISTS desk_fee_invoice_deal_idx ON desk.fee_invoice (deal_id);
