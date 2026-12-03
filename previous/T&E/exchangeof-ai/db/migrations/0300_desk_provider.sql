-- 0300 · desk provider record — Layer 1. Owner P5-B (desk).
-- Corpus: 19 §3-§5 (phases, phase-exit evidence, the offer ladder, the never-list, provider
-- order) · 05 §3 · P5B-desk.md build item 6 ("/desk/providers … integration_depth,
-- phase-exit evidence A→B / B→C, offer-ladder rungs 1–5 offered/declined with ceilings,
-- never-list, contacts 1–5, carve-outs, days_to_consent median").
--
-- `market.instrument_rule` already carries integration_depth / price_mode / market_form
-- PER INSTRUMENT-REGION (0007_market.sql), and `desk.provider_contact` already carries the
-- five named contacts (0006_desk.sql). What is missing is the provider-level ledger this
-- brief's /desk/providers page also needs: phase-exit evidence, the offer-ladder log with
-- ceilings, the never-list, and carve-outs. Both tables here are PROVIDER-LEVEL, never
-- tenant-scoped — the same footing as market.instrument_rule and market.consent_authority,
-- which is why they carry no tenant_id and are therefore untouched by 0013's per-tenant RLS
-- loop (it only applies to tables that HAVE a tenant_id column): a plain GRANT to app_staff
-- is the whole access story, exactly as market.instrument_rule has none either.
--
-- ownership note for the orchestrator: docs/ownership.json's B-desk row grants
-- `db/migrations/03[0-9][0-9]_*.sql` — this is that carve-out's first file.

CREATE TABLE IF NOT EXISTS desk.provider_record (
  provider                    register.provider_kind PRIMARY KEY,
  never_listed                boolean NOT NULL DEFAULT false,
  never_listed_reason         text,
  never_listed_at             timestamptz,
  phase_exit_a_to_b_at        timestamptz,
  phase_exit_a_to_b_evidence  text,
  phase_exit_b_to_c_at        timestamptz,
  phase_exit_b_to_c_evidence  text,
  carve_outs                  text[] NOT NULL DEFAULT '{}',
  note                        text,
  updated_at                  timestamptz NOT NULL DEFAULT ops.now(),
  CONSTRAINT provider_record_never_listed_reason CHECK (NOT never_listed OR never_listed_reason IS NOT NULL)
);

COMMENT ON TABLE desk.provider_record IS
  '19 §3-§5: provider-level desk ledger — stage-exit evidence (the corpus''s Phase A/Phase B progression), the never-list. One row per provider_kind, created on first write.';

CREATE TABLE IF NOT EXISTS desk.offer_ladder_entry (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider     register.provider_kind NOT NULL,
  rung         smallint NOT NULL,
  ceiling_usd  numeric(20,6),
  offered_at   timestamptz,
  declined_at  timestamptz,
  note         text,
  created_at   timestamptz NOT NULL DEFAULT ops.now(),
  CONSTRAINT offer_ladder_rung_range CHECK (rung BETWEEN 1 AND 5)
);
CREATE INDEX IF NOT EXISTS offer_ladder_entry_provider_idx ON desk.offer_ladder_entry (provider, rung);

COMMENT ON TABLE desk.offer_ladder_entry IS
  '19 §4: the five-rung offer ladder, per provider, offered/declined with ceilings.';

GRANT SELECT, INSERT, UPDATE, DELETE ON desk.provider_record, desk.offer_ladder_entry TO app_staff;
