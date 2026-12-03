-- 0800 · provider carve-out proposals — Layer 1. Owner P5-G (provider).
-- Corpus: 19 §3 (Phase B — the standing carve-out is the Phase A→B exit criterion; the
-- evidence-pack-as-consent-record substitute) · 19 §5 (consent authority signs) · 20 §5
-- (`instrument_rule.consent_status`) · P5G-provider.md build item 3 ("/provider/carve-outs
-- … class, cap per quarter, evidence-pack-as-consent-record flag; Propose/Sign (mock) →
-- instrument_rule.consent_status='standing' for the class (desk applies; you record the
-- signed document and notify the desk via outbox)").
--
-- `market.instrument_rule.consent_status` already carries the target enum
-- (0007_market.sql); what is missing is the PROVIDER-SIDE proposal/signature record this
-- brief's `/provider/carve-outs` page needs — the provider proposes a class-wide standing
-- carve-out, signs it (mock e-sign), and the desk applies it to `instrument_rule` (a
-- P5-B/desk action; this package does not write `instrument_rule` — see the P5-G report's
-- "requests to other packages").
--
-- PROVIDER-LEVEL, never tenant-scoped, the same footing as `market.instrument_rule` and
-- `market.consent_authority` (0300_desk_provider.sql's own note): no `tenant_id` column, so
-- untouched by 0013's per-tenant RLS loop and carrying no RLS of its own — the access story
-- is the GRANT below plus precise TypeScript-side authorisation (this package verifies the
-- acting session's tenant is the named provider's own, via `market.consent_authority`,
-- before any write — the same "authorise in TS, run broad-grant SQL" shape every Transfers
-- operation already uses, `lib/actions/transfers/actor.ts`'s header comment).

CREATE TABLE IF NOT EXISTS market.carve_out_proposal (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider               register.provider_kind NOT NULL,
  instrument             market.instrument_kind,
  class                  text NOT NULL,                       -- e.g. 'intra_group'
  cap_per_quarter        numeric(20,6),
  cap_currency           char(3),
  evidence_pack_as_consent_record boolean NOT NULL DEFAULT false,
  proposed_by_tenant_id  uuid REFERENCES core.tenant(id) ON DELETE SET NULL,
  proposed_by_user_id    uuid REFERENCES auth."user"(id),
  proposed_at            timestamptz NOT NULL DEFAULT ops.now(),
  proposal_document_id   uuid REFERENCES core.document(id),
  signed_by_user_id      uuid REFERENCES auth."user"(id),
  signed_at              timestamptz,
  signed_document_id     uuid REFERENCES core.document(id),
  -- Stamped by the desk's own action once `instrument_rule.consent_status` is flipped to
  -- 'standing' for this class (P5-B; not yet wired — flagged in the P5-G report). This
  -- package only reads the column; nothing here writes it.
  applied_at             timestamptz,
  applied_by_user_id     uuid REFERENCES auth."user"(id),
  note                   text,
  created_at             timestamptz NOT NULL DEFAULT ops.now(),
  CONSTRAINT carve_out_proposal_cap_currency CHECK ((cap_per_quarter IS NULL) = (cap_currency IS NULL)),
  CONSTRAINT carve_out_proposal_signed_pair CHECK ((signed_at IS NULL) = (signed_document_id IS NULL)),
  CONSTRAINT carve_out_proposal_signed_after_proposed CHECK (signed_at IS NULL OR signed_at >= proposed_at),
  CONSTRAINT carve_out_proposal_applied_after_signed CHECK (applied_at IS NULL OR (signed_at IS NOT NULL AND applied_at >= signed_at))
);
CREATE INDEX IF NOT EXISTS carve_out_proposal_provider_idx ON market.carve_out_proposal (provider, instrument, class);

COMMENT ON TABLE market.carve_out_proposal IS
  '19 §3 Phase B exit criterion — the provider''s own propose/sign record. Applying it to instrument_rule.consent_status is the desk''s (P5-B) action.';

-- Providers propose and sign their own row (authorised in TS: the session''s tenant must be
-- the row''s own `proposed_by_tenant_id`, or a fresh insert naming itself); the desk reads
-- and later stamps `applied_at`. No RLS (see header) — the same footing as
-- `market.consent_authority` and `desk.provider_record`.
GRANT SELECT, INSERT, UPDATE ON market.carve_out_proposal TO app_tenant, app_staff;
