-- 0303 · desk.deal — the frozen-baseline e-sign envelope. Owner P5-B (desk).
-- Corpus: 09 §6(c) step 2 ("we draft, the customer signs"); P5B-desk.md build item 4
-- ("generate the baseline document via BlobStore + Esign envelope to the customer's signing
-- officer; immutable once countersigned"). `desk.deal` (0006, P1) has baseline_document_id
-- and baseline_signed_at but nothing tracking the IN-FLIGHT envelope between "we generated
-- the document" and "the customer countersigned it" — this one nullable column closes that
-- gap without touching anything 0006 already defined.

ALTER TABLE desk.deal ADD COLUMN IF NOT EXISTS baseline_envelope_id text;
