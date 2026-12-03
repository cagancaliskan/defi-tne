-- 0018 · `baseline_before_engagement` and `closed_lost`. Owner P1 (wave-3 fixer S).
-- Corpus: 05 §3 (PRD Layer 1) rule 1 — "The baseline is frozen and countersigned before
-- engagement" — and its schema block (`stage < 'engaged' OR baseline_signed_at IS NOT NULL`)
-- · 09 §6(c) step 2 · plan Invariant 19 · P5-B report request 5.
--
-- The defect. 0006 writes the rule as an enum comparison, and `closed_lost` is declared
-- last, so `closed_lost < 'engaged'` is false: a deal the desk qualified and lost before any
-- engagement could not be closed without inventing a baseline. domain/desk-fee `canAdvance`
-- (and the desk's close-lost action) allow `qualified → closed_lost`, so the two disagreed
-- and the database refused a legitimate move. The corpus is plain that the baseline gates
-- ENGAGEMENT; a deal that never engaged has nothing to measure a fee against.
--
-- The rule now, in two parts:
--   CHECK  a stage on the ladder at or past `engaged` needs the full frozen baseline
--          (forecast row + countersigned document + signature, as 0006); `closed_lost`
--          is not on the ladder and is judged by the trigger instead.
--   TRIGGER a deal that reached `engaged` (or later) keeps its baseline when it is lost:
--          moving it to `closed_lost` without a complete baseline, or stripping the baseline
--          from a lost deal that had one, is refused with the same constraint name.
-- Nothing is loosened for an engaged deal: it could not exist without a baseline before and
-- it cannot lose one now. The only newly legal row is a deal lost before engagement.

ALTER TABLE desk.deal DROP CONSTRAINT IF EXISTS baseline_before_engagement;
ALTER TABLE desk.deal ADD CONSTRAINT baseline_before_engagement CHECK (
  stage < 'engaged'
  OR stage = 'closed_lost'
  OR (baseline_signed_at IS NOT NULL AND baseline_forecast_id IS NOT NULL AND baseline_document_id IS NOT NULL)
);

CREATE OR REPLACE FUNCTION desk.guard_deal_lost_keeps_baseline() RETURNS trigger AS $$
DECLARE
  complete_new boolean := NEW.baseline_signed_at IS NOT NULL AND NEW.baseline_forecast_id IS NOT NULL AND NEW.baseline_document_id IS NOT NULL;
  complete_old boolean := OLD.baseline_signed_at IS NOT NULL AND OLD.baseline_forecast_id IS NOT NULL AND OLD.baseline_document_id IS NOT NULL;
BEGIN
  IF NEW.stage <> 'closed_lost' OR complete_new THEN
    RETURN NEW;
  END IF;
  -- Lost from a stage at or past engagement: the baseline that allowed the engagement stays.
  IF OLD.stage <> 'closed_lost' AND OLD.stage >= 'engaged' THEN
    RAISE EXCEPTION 'baseline_before_engagement: a deal lost after engagement keeps its frozen baseline (% -> closed_lost)', OLD.stage
      USING ERRCODE = '23514', CONSTRAINT = 'baseline_before_engagement', TABLE = 'deal', SCHEMA = 'desk';
  END IF;
  -- Already lost, and it had a complete baseline: it may not be removed afterwards.
  IF OLD.stage = 'closed_lost' AND complete_old THEN
    RAISE EXCEPTION 'baseline_before_engagement: the frozen baseline of a lost deal is immutable'
      USING ERRCODE = '23514', CONSTRAINT = 'baseline_before_engagement', TABLE = 'deal', SCHEMA = 'desk';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS deal_lost_keeps_baseline ON desk.deal;
CREATE TRIGGER deal_lost_keeps_baseline
  BEFORE UPDATE ON desk.deal
  FOR EACH ROW EXECUTE FUNCTION desk.guard_deal_lost_keeps_baseline();
