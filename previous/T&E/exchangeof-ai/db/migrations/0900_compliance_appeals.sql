-- 0900 · compliance — the appeal record (08 §3.5) and the provenance-declaration decision
-- columns 0009 left out. Owner P5-H.
--
-- Corpus: 08 §3.5 (appeals: 10 business days to decide, raw evidence exported under NDA,
-- decision published, retroactive restoration + fee credit) · 08 §2.3 (a provenance
-- declaration's manual-review queue needs somewhere to record the decision — 0009_compliance
-- created `manual_review` as a trigger condition but no decision columns to close it out).
--
-- Also widens ops.job_kind with the five kinds this package's jobs need
-- (monthly_full_screen, tm_rules, concentration, halt_notices, screen_review_sla) — the
-- same pattern P5-E's 0601_transfers.sql used for its own three job kinds, since
-- ops.job_kind is a single closed enum and no other migration range owns it.

-- 08 §3.5: filed within the ladder step's public-flag window, decided within 10 business
-- days, published, and — when overturned — retroactively restored with a fee credit.
CREATE TABLE IF NOT EXISTS compliance.appeal (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             uuid NOT NULL REFERENCES core.tenant(id) ON DELETE CASCADE,
  sanction_event_id     uuid NOT NULL REFERENCES compliance.sanction_event(id) ON DELETE CASCADE,
  filed_by              uuid REFERENCES auth."user"(id),
  filed_at              timestamptz NOT NULL DEFAULT ops.now(),
  due_at                timestamptz NOT NULL DEFAULT ops.add_business_days(ops.now(), 10),
  -- the raw evidence, exported under NDA — a document, not inline text (08 §3.5).
  evidence_document_id  uuid REFERENCES core.document(id),
  decision              text CHECK (decision IS NULL OR decision IN ('upheld', 'overturned')),
  decided_by            uuid REFERENCES auth."user"(id),
  decided_at            timestamptz,
  decision_note         text,
  published_at          timestamptz,
  -- overturned ⇒ retroactive restoration + a fee credit (08 §3.5).
  restored_at           timestamptz,
  fee_credit_amount     numeric(20,6),
  fee_credit_currency   char(3),
  CONSTRAINT appeal_decision_pairs CHECK ((decision IS NULL) = (decided_at IS NULL)),
  CONSTRAINT appeal_overturn_restoration CHECK (decision IS DISTINCT FROM 'overturned' OR restored_at IS NOT NULL OR decided_at IS NULL)
);
CREATE INDEX IF NOT EXISTS appeal_tenant_idx ON compliance.appeal (tenant_id, filed_at DESC);
CREATE INDEX IF NOT EXISTS appeal_open_idx ON compliance.appeal (decision, due_at);

-- The manual-review decision on a provenance declaration (0009 defined the trigger
-- condition, `manual_review`, but no columns to record the decision that closes it).
ALTER TABLE compliance.provenance_declaration ADD COLUMN IF NOT EXISTS reviewed_by uuid REFERENCES auth."user"(id);
ALTER TABLE compliance.provenance_declaration ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;
ALTER TABLE compliance.provenance_declaration ADD COLUMN IF NOT EXISTS decision text;
ALTER TABLE compliance.provenance_declaration ADD COLUMN IF NOT EXISTS decision_note text;
DO $$ BEGIN
  ALTER TABLE compliance.provenance_declaration ADD CONSTRAINT provenance_declaration_decision_check
    CHECK (decision IS NULL OR decision IN ('cleared', 'rejected'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE compliance.provenance_declaration ADD CONSTRAINT provenance_declaration_decision_pairs
    CHECK ((decision IS NULL) = (reviewed_at IS NULL));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Job kinds this package's lib/jobs/compliance.ts needs. ops.job_kind is one closed enum
-- (0011_ops.sql, P1) shared by every job-owning package; P5-E's 0601_transfers.sql set the
-- precedent of widening it from a later migration rather than blocking on P1/P0.
ALTER TYPE ops.job_kind ADD VALUE IF NOT EXISTS 'monthly_full_screen';
ALTER TYPE ops.job_kind ADD VALUE IF NOT EXISTS 'tm_rules';
ALTER TYPE ops.job_kind ADD VALUE IF NOT EXISTS 'concentration';
ALTER TYPE ops.job_kind ADD VALUE IF NOT EXISTS 'halt_notices';
ALTER TYPE ops.job_kind ADD VALUE IF NOT EXISTS 'screen_review_sla';
