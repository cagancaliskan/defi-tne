-- 0611 · fee invoice tax: the issuer, the tax and the issuing lifecycle on BOTH invoice tables (Round 4 · Part 3 · Stage A,
-- lane L9; the 06xx range; the plan's 0610, renumbered by L0 — P3-CONTRACTS "0610 -> 0611 fee invoice tax").
-- Plan "PART 3 › Invoicing + tax" and deviation 4 ("invoices issued after commit by a job"); ADR-0017 §3 decision 12;
-- CONNECT LIST rows 21 (USD invoicing, Stripe) and 22 (TR e-Fatura / e-Arşiv, Paraşüt).
-- Needs 0004 (core.document), 0006 (desk.fee_invoice), 0007 (market.fee_invoice), 0011 (ops.now()), 0012 (append-only
-- by grant), 0013 (migrator_all), 0304 (desk.fee_invoice's invoiced amount), 0610 (the pending-side rule this builds on).
--
-- WHY. An invoice is now issued AFTER the commit that earned it, by an issuer that answers later (Stripe finalises and
-- mails; Paraşüt files the e-document with GİB and is polled for its ETTN). So a row is written FIRST, as `pending` —
-- the intent, in the business transaction or right after it — and the issuer's answer is recorded on it afterwards:
-- `issued` (number, provider ref, ETTN, PDF) or `failed` (a code; the invoice_issue job retries it). A Turkish party
-- whose tax details are missing waits (`waiting_on = 'tax_identity_missing'`) instead of being invoiced under a name
-- GİB would refuse; Home asks them (lib/queries/work.ts setup row `invoice`).
--
-- INVARIANT 15 STAYS AS IT IS. Both tables remain append-only BY GRANT: no runtime role gains UPDATE, DELETE or a
-- column grant (tests/perimeter/inv-15-append-only.test.ts is unchanged). The one way a row moves is a SECURITY DEFINER
-- door per table — `market.fee_invoice_record(id, outcome, detail)` and `desk.fee_invoice_record(id, outcome, detail)`,
-- EXECUTE app_staff only — and a trigger (`*_fee_invoice_lifecycle`) that lets it move ONLY the lifecycle columns, ONLY
-- forward: pending → pending (waiting) | issued | failed, failed → pending | issued | failed, issued → never. What the
-- invoice says (party, side, amount, currency, issuer, net, regime, exemption) never changes after the INSERT.
--
-- THE COLUMNS (both tables):
--   issuer              US | TR — Invariant 7: TR ⇔ the bill is in TRY (market: currency; desk: the invoiced currency);
--                       named by every writer or by the insert trigger, so NULL only with triggers off (a fixture)
--   net_amount          the fee to the cent (domain/fees/tax.ts `invoiceTax`): round(amount, 2) — desk: of the bill
--   tax_amount          the tax on the net, to the cent; NULL only under us_stripe_tax until Stripe answers
--   gross_amount        net + tax, exactly
--   tax_rate            a ratio (0.2000 = 20 %); NULL under us_stripe_tax until Stripe answers
--   tax_regime          tr_kdv_standard | tr_export_exempt | us_none | us_stripe_tax (domain/fees/tax.ts TAX_TABLE)
--   tax_exemption_code  GİB's three-digit exemption code; required on a zero-rated TR invoice, zero tax with it
--   status              pending | issued | failed (DEFAULT 'issued' only so the writers that predate 0611 — tests,
--                       the seed — keep meaning what they meant; every new writer names it)
--   waiting_on          tax_identity_missing, or NULL — only while pending
--   failure_code        the issuer's refusal, a short code — exactly while failed
--   attempts, next_attempt_at   the job's backoff
--   einvoice_kind       e_fatura | e_arsiv — a TR issuer's GİB document; ettn its UUID; both required once a TR
--                       invoice with a regime is issued
--   pdf_document_id     the invoice PDF as a core.document (content-addressed in the blob store)
--   provider_ref        the issuer's own id (Stripe in_…; Paraşüt's sales invoice id) — the invoice NUMBER stays in
--                       `stripe_invoice_ref`, the column every reader already prints
-- A row written before 0611 keeps its tax columns NULL (it was issued before tax existed); a row with a regime carries
-- all of them (`*_tax_complete`).
--
-- FRESH vs LIVE. Idempotent: ADD COLUMN IF NOT EXISTS, constraints added only when absent, CREATE OR REPLACE for the
-- functions and triggers, REVOKE then GRANT. The live backfill: issuer from the bill's currency; a desk row that was
-- never issued (issued_at NULL — none is written by the app) becomes `pending`.

-- ══ §1 · market.fee_invoice ═══════════════════════════════════════════════════════════════════════════════════════
ALTER TABLE market.fee_invoice ADD COLUMN IF NOT EXISTS issuer             text;
ALTER TABLE market.fee_invoice ADD COLUMN IF NOT EXISTS net_amount         numeric(20,6);
ALTER TABLE market.fee_invoice ADD COLUMN IF NOT EXISTS tax_amount         numeric(20,6);
ALTER TABLE market.fee_invoice ADD COLUMN IF NOT EXISTS gross_amount       numeric(20,6);
ALTER TABLE market.fee_invoice ADD COLUMN IF NOT EXISTS tax_rate           numeric(5,4);
ALTER TABLE market.fee_invoice ADD COLUMN IF NOT EXISTS tax_regime         text;
ALTER TABLE market.fee_invoice ADD COLUMN IF NOT EXISTS tax_exemption_code text;
ALTER TABLE market.fee_invoice ADD COLUMN IF NOT EXISTS status             text NOT NULL DEFAULT 'issued';
ALTER TABLE market.fee_invoice ADD COLUMN IF NOT EXISTS waiting_on         text;
ALTER TABLE market.fee_invoice ADD COLUMN IF NOT EXISTS failure_code       text;
ALTER TABLE market.fee_invoice ADD COLUMN IF NOT EXISTS attempts           integer NOT NULL DEFAULT 0;
ALTER TABLE market.fee_invoice ADD COLUMN IF NOT EXISTS next_attempt_at    timestamptz;
ALTER TABLE market.fee_invoice ADD COLUMN IF NOT EXISTS einvoice_kind      text;
ALTER TABLE market.fee_invoice ADD COLUMN IF NOT EXISTS ettn               uuid;
ALTER TABLE market.fee_invoice ADD COLUMN IF NOT EXISTS pdf_document_id    uuid REFERENCES core.document(id);
ALTER TABLE market.fee_invoice ADD COLUMN IF NOT EXISTS provider_ref       text;
-- A pending row is not issued yet: the stamp is the issue, not the insert.
ALTER TABLE market.fee_invoice ALTER COLUMN issued_at DROP NOT NULL;

UPDATE market.fee_invoice SET issuer = CASE WHEN btrim(currency) = 'TRY' THEN 'TR' ELSE 'US' END WHERE issuer IS NULL;

-- ══ §2 · desk.fee_invoice ═════════════════════════════════════════════════════════════════════════════════════════
ALTER TABLE desk.fee_invoice ADD COLUMN IF NOT EXISTS issuer             text;
ALTER TABLE desk.fee_invoice ADD COLUMN IF NOT EXISTS net_amount         numeric(20,6);
ALTER TABLE desk.fee_invoice ADD COLUMN IF NOT EXISTS tax_amount         numeric(20,6);
ALTER TABLE desk.fee_invoice ADD COLUMN IF NOT EXISTS gross_amount       numeric(20,6);
ALTER TABLE desk.fee_invoice ADD COLUMN IF NOT EXISTS tax_rate           numeric(5,4);
ALTER TABLE desk.fee_invoice ADD COLUMN IF NOT EXISTS tax_regime         text;
ALTER TABLE desk.fee_invoice ADD COLUMN IF NOT EXISTS tax_exemption_code text;
ALTER TABLE desk.fee_invoice ADD COLUMN IF NOT EXISTS status             text NOT NULL DEFAULT 'issued';
ALTER TABLE desk.fee_invoice ADD COLUMN IF NOT EXISTS waiting_on         text;
ALTER TABLE desk.fee_invoice ADD COLUMN IF NOT EXISTS failure_code       text;
ALTER TABLE desk.fee_invoice ADD COLUMN IF NOT EXISTS attempts           integer NOT NULL DEFAULT 0;
ALTER TABLE desk.fee_invoice ADD COLUMN IF NOT EXISTS next_attempt_at    timestamptz;
ALTER TABLE desk.fee_invoice ADD COLUMN IF NOT EXISTS einvoice_kind      text;
ALTER TABLE desk.fee_invoice ADD COLUMN IF NOT EXISTS ettn               uuid;
ALTER TABLE desk.fee_invoice ADD COLUMN IF NOT EXISTS pdf_document_id    uuid REFERENCES core.document(id);
ALTER TABLE desk.fee_invoice ADD COLUMN IF NOT EXISTS provider_ref       text;

UPDATE desk.fee_invoice SET issuer = CASE WHEN btrim(coalesce(invoiced_currency, currency)) = 'TRY' THEN 'TR' ELSE 'US' END WHERE issuer IS NULL;
UPDATE desk.fee_invoice SET status = 'pending' WHERE issued_at IS NULL AND status = 'issued';

-- A writer that predates 0611 (the seed, older tests) names no issuer: Invariant 7 names it from the bill's currency,
-- so the CHECK below never refuses a row for a column its writer did not know about. A new writer names it.
CREATE OR REPLACE FUNCTION market.fee_invoice_issuer_default() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  IF NEW.issuer IS NULL THEN
    NEW.issuer := CASE WHEN btrim(NEW.currency) = 'TRY' THEN 'TR' ELSE 'US' END;
  END IF;
  RETURN NEW;
END $fn$;
DROP TRIGGER IF EXISTS market_fee_invoice_issuer_default ON market.fee_invoice;
CREATE TRIGGER market_fee_invoice_issuer_default BEFORE INSERT ON market.fee_invoice FOR EACH ROW EXECUTE FUNCTION market.fee_invoice_issuer_default();

CREATE OR REPLACE FUNCTION desk.fee_invoice_issuer_default() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  IF NEW.issuer IS NULL THEN
    NEW.issuer := CASE WHEN btrim(coalesce(NEW.invoiced_currency, NEW.currency)) = 'TRY' THEN 'TR' ELSE 'US' END;
  END IF;
  RETURN NEW;
END $fn$;
DROP TRIGGER IF EXISTS desk_fee_invoice_issuer_default ON desk.fee_invoice;
CREATE TRIGGER desk_fee_invoice_issuer_default BEFORE INSERT ON desk.fee_invoice FOR EACH ROW EXECUTE FUNCTION desk.fee_invoice_issuer_default();

-- ══ §3 · the CHECKs, the same on both tables (the bill's currency is the one difference) ═════════════════════════════
DO $$
DECLARE
  t record;
  bill text;
  net_of text;
BEGIN
  FOR t IN SELECT * FROM (VALUES ('market', 'fee_invoice', 'currency', 'amount'),
                                 ('desk',   'fee_invoice', 'coalesce(invoiced_currency, currency)', 'coalesce(invoiced_amount, fee)')) AS v(s, n, ccy, amt)
  LOOP
    bill := t.ccy;
    net_of := t.amt;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = t.s || '_fee_invoice_issuer' AND conrelid = (t.s || '.fee_invoice')::regclass) THEN
      -- NULL only for a row inserted with triggers off (a test fixture under session_replication_role = replica):
      -- every writer names it or the insert trigger does; a reader takes NULL as the currency's issuer.
      EXECUTE format('ALTER TABLE %I.fee_invoice ADD CONSTRAINT %I CHECK (issuer IS NULL OR (issuer IN (''US'', ''TR'') AND (issuer = ''TR'') = (btrim(%s) = ''TRY'')))',
                     t.s, t.s || '_fee_invoice_issuer', bill);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = t.s || '_fee_invoice_status' AND conrelid = (t.s || '.fee_invoice')::regclass) THEN
      EXECUTE format('ALTER TABLE %I.fee_invoice ADD CONSTRAINT %I CHECK (status IN (''pending'', ''issued'', ''failed''))', t.s, t.s || '_fee_invoice_status');
    END IF;
    -- The stamp IS the issue: an issued row has issued_at, a pending or failed one has none.
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = t.s || '_fee_invoice_status_stamp' AND conrelid = (t.s || '.fee_invoice')::regclass) THEN
      EXECUTE format('ALTER TABLE %I.fee_invoice ADD CONSTRAINT %I CHECK ((status = ''issued'') = (issued_at IS NOT NULL))', t.s, t.s || '_fee_invoice_status_stamp');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = t.s || '_fee_invoice_waiting' AND conrelid = (t.s || '.fee_invoice')::regclass) THEN
      EXECUTE format('ALTER TABLE %I.fee_invoice ADD CONSTRAINT %I CHECK (waiting_on IS NULL OR (waiting_on IN (''tax_identity_missing'') AND status = ''pending''))', t.s, t.s || '_fee_invoice_waiting');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = t.s || '_fee_invoice_failure' AND conrelid = (t.s || '.fee_invoice')::regclass) THEN
      EXECUTE format('ALTER TABLE %I.fee_invoice ADD CONSTRAINT %I CHECK ((status = ''failed'') = (failure_code IS NOT NULL) AND (failure_code IS NULL OR failure_code ~ ''^[a-z][a-z0-9_.]{0,63}$''))', t.s, t.s || '_fee_invoice_failure');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = t.s || '_fee_invoice_attempts' AND conrelid = (t.s || '.fee_invoice')::regclass) THEN
      EXECUTE format('ALTER TABLE %I.fee_invoice ADD CONSTRAINT %I CHECK (attempts >= 0)', t.s, t.s || '_fee_invoice_attempts');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = t.s || '_fee_invoice_regime' AND conrelid = (t.s || '.fee_invoice')::regclass) THEN
      EXECUTE format('ALTER TABLE %I.fee_invoice ADD CONSTRAINT %I CHECK (tax_regime IS NULL OR (tax_regime IN (''tr_kdv_standard'', ''tr_export_exempt'', ''us_none'', ''us_stripe_tax'') AND issuer IS NOT NULL AND (tax_regime LIKE ''tr\_%%'') = (issuer = ''TR'')))', t.s, t.s || '_fee_invoice_regime');
    END IF;
    -- A row with a regime carries the whole tax: the net (the bill to the cent), and — unless Stripe Tax has not
    -- answered yet — the rate, the tax and the gross, with net + tax = gross exactly. A legacy row carries none of it.
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = t.s || '_fee_invoice_tax_complete' AND conrelid = (t.s || '.fee_invoice')::regclass) THEN
      EXECUTE format($c$ALTER TABLE %I.fee_invoice ADD CONSTRAINT %I CHECK (
        (tax_regime IS NULL AND net_amount IS NULL AND tax_amount IS NULL AND gross_amount IS NULL AND tax_rate IS NULL AND tax_exemption_code IS NULL)
        OR (tax_regime IS NOT NULL AND net_amount IS NOT NULL AND net_amount > 0 AND net_amount = round(%s, 2)
            AND ((tax_amount IS NULL AND gross_amount IS NULL AND tax_rate IS NULL AND tax_regime = 'us_stripe_tax' AND status <> 'issued')
                 OR (tax_amount IS NOT NULL AND gross_amount IS NOT NULL AND tax_rate IS NOT NULL
                     AND tax_amount >= 0 AND tax_rate >= 0 AND tax_rate <= 1 AND net_amount + tax_amount = gross_amount))))$c$,
        t.s, t.s || '_fee_invoice_tax_complete', net_of);
    END IF;
    -- An exemption is a zero-rated invoice, named; a Turkish zero-rated invoice must name its exemption.
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = t.s || '_fee_invoice_exemption' AND conrelid = (t.s || '.fee_invoice')::regclass) THEN
      EXECUTE format($c$ALTER TABLE %I.fee_invoice ADD CONSTRAINT %I CHECK (
        (tax_exemption_code IS NULL OR (tax_exemption_code ~ '^[0-9]{3}$' AND tax_amount = 0 AND tax_rate = 0))
        AND (issuer <> 'TR' OR tax_regime IS NULL OR tax_rate > 0 OR tax_exemption_code IS NOT NULL))$c$,
        t.s, t.s || '_fee_invoice_exemption');
    END IF;
    -- GİB's documents are the TR issuer's; an issued TR invoice with a regime carries its kind and ETTN.
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = t.s || '_fee_invoice_einvoice' AND conrelid = (t.s || '.fee_invoice')::regclass) THEN
      EXECUTE format($c$ALTER TABLE %I.fee_invoice ADD CONSTRAINT %I CHECK (
        (einvoice_kind IS NULL OR (einvoice_kind IN ('e_fatura', 'e_arsiv') AND coalesce(issuer, '') = 'TR'))
        AND (ettn IS NULL OR einvoice_kind IS NOT NULL)
        AND (status <> 'issued' OR issuer <> 'TR' OR tax_regime IS NULL OR (einvoice_kind IS NOT NULL AND ettn IS NOT NULL)))$c$,
        t.s, t.s || '_fee_invoice_einvoice');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = t.s || '_fee_invoice_provider_ref' AND conrelid = (t.s || '.fee_invoice')::regclass) THEN
      EXECUTE format('ALTER TABLE %I.fee_invoice ADD CONSTRAINT %I CHECK (provider_ref IS NULL OR length(provider_ref) BETWEEN 1 AND 255)', t.s, t.s || '_fee_invoice_provider_ref');
    END IF;
  END LOOP;
END $$;

CREATE INDEX IF NOT EXISTS market_fee_invoice_open_idx ON market.fee_invoice (next_attempt_at) WHERE status <> 'issued';
CREATE INDEX IF NOT EXISTS desk_fee_invoice_open_idx ON desk.fee_invoice (next_attempt_at) WHERE status <> 'issued';

-- ══ §4 · the lifecycle trigger: only forward, only the lifecycle columns ═══════════════════════════════════════════
CREATE OR REPLACE FUNCTION market.fee_invoice_lifecycle() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  IF OLD.status = 'issued' THEN
    RAISE EXCEPTION 'fee_invoice_issued_is_final: invoice % was issued; it is never rewritten (Invariant 15)', OLD.id USING ERRCODE = '23514';
  END IF;
  IF (NEW.fee_assessment_id, NEW.party_tenant_id, NEW.side, NEW.amount, NEW.currency, NEW.usd_ref, NEW.issuer, NEW.net_amount, NEW.tax_regime, NEW.tax_exemption_code)
     IS DISTINCT FROM
     (OLD.fee_assessment_id, OLD.party_tenant_id, OLD.side, OLD.amount, OLD.currency, OLD.usd_ref, OLD.issuer, OLD.net_amount, OLD.tax_regime, OLD.tax_exemption_code)
     OR (OLD.tax_regime IS DISTINCT FROM 'us_stripe_tax' AND (NEW.tax_amount, NEW.gross_amount, NEW.tax_rate) IS DISTINCT FROM (OLD.tax_amount, OLD.gross_amount, OLD.tax_rate))
  THEN
    RAISE EXCEPTION 'fee_invoice_terms_fixed: what invoice % says is fixed at its insert; only its issuing moves', OLD.id USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $fn$;

DROP TRIGGER IF EXISTS market_fee_invoice_lifecycle ON market.fee_invoice;
CREATE TRIGGER market_fee_invoice_lifecycle BEFORE UPDATE ON market.fee_invoice FOR EACH ROW EXECUTE FUNCTION market.fee_invoice_lifecycle();

CREATE OR REPLACE FUNCTION desk.fee_invoice_lifecycle() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  IF OLD.status = 'issued' THEN
    RAISE EXCEPTION 'fee_invoice_issued_is_final: invoice % was issued; it is never rewritten (Invariant 15)', OLD.id USING ERRCODE = '23514';
  END IF;
  IF (NEW.tenant_id, NEW.deal_id, NEW.recovered, NEW.fee, NEW.currency, NEW.invoiced_amount, NEW.invoiced_currency, NEW.fx_rate_id, NEW.usd_ref,
      NEW.recompute_fee, NEW.recompute_delta_pct, NEW.issuer, NEW.net_amount, NEW.tax_regime, NEW.tax_exemption_code)
     IS DISTINCT FROM
     (OLD.tenant_id, OLD.deal_id, OLD.recovered, OLD.fee, OLD.currency, OLD.invoiced_amount, OLD.invoiced_currency, OLD.fx_rate_id, OLD.usd_ref,
      OLD.recompute_fee, OLD.recompute_delta_pct, OLD.issuer, OLD.net_amount, OLD.tax_regime, OLD.tax_exemption_code)
     OR (OLD.tax_regime IS DISTINCT FROM 'us_stripe_tax' AND (NEW.tax_amount, NEW.gross_amount, NEW.tax_rate) IS DISTINCT FROM (OLD.tax_amount, OLD.gross_amount, OLD.tax_rate))
  THEN
    RAISE EXCEPTION 'fee_invoice_terms_fixed: what invoice % says is fixed at its insert; only its issuing moves', OLD.id USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $fn$;

DROP TRIGGER IF EXISTS desk_fee_invoice_lifecycle ON desk.fee_invoice;
CREATE TRIGGER desk_fee_invoice_lifecycle BEFORE UPDATE ON desk.fee_invoice FOR EACH ROW EXECUTE FUNCTION desk.fee_invoice_lifecycle();

-- ══ §5 · the doors: the issuer's answer, recorded (SECURITY DEFINER, app_staff only) ═══════════════════════════════
-- p_outcome:
--   'issued'   the issuer took it: number, provider_ref, einvoice_kind, ettn, pdf_document_id; under us_stripe_tax also
--              tax_amount (what Stripe charged; the gross and the rate follow from it). Once.
--   'waiting'  still pending — on the party's tax details (waiting_on 'tax_identity_missing') or on the issuer
--              (waiting_on NULL; a Paraşüt e-document being filed): provider_ref may be learned, next_attempt_at set.
--   'failed'   the issuer refused: failure_code, next_attempt_at; the job asks again.
-- Answers the row's status after the call. An issued row answers 'issued' and nothing moves (a retry is a no-op).
-- The detail is jsonb so one signature serves every outcome; unknown keys are ignored.
CREATE OR REPLACE FUNCTION market.fee_invoice_record(p_id uuid, p_outcome text, p_detail jsonb) RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  r market.fee_invoice%ROWTYPE;
  d jsonb := coalesce(p_detail, '{}'::jsonb);
  charged numeric;
BEGIN
  -- A driver that sends the detail as a JSON text scalar (postgres.js with a string parameter) is read as its object.
  IF jsonb_typeof(d) = 'string' THEN
    d := (d #>> '{}')::jsonb;
  END IF;
  IF jsonb_typeof(d) <> 'object' THEN
    RAISE EXCEPTION 'fee_invoice_detail_not_object' USING ERRCODE = '22023';
  END IF;
  IF p_outcome NOT IN ('issued', 'waiting', 'failed') THEN
    RAISE EXCEPTION 'fee_invoice_outcome_unknown: %', p_outcome USING ERRCODE = '22023';
  END IF;
  SELECT * INTO r FROM market.fee_invoice WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'fee_invoice_unknown: %', p_id USING ERRCODE = 'P0002';
  END IF;
  IF r.status = 'issued' THEN
    RETURN 'issued';
  END IF;
  IF p_outcome = 'issued' THEN
    charged := nullif(d->>'tax_amount', '')::numeric;
    UPDATE market.fee_invoice
       SET status = 'issued', issued_at = ops.now(), waiting_on = NULL, failure_code = NULL, next_attempt_at = NULL,
           attempts = attempts + 1,
           stripe_invoice_ref = coalesce(nullif(d->>'number', ''), stripe_invoice_ref),
           provider_ref = coalesce(nullif(d->>'provider_ref', ''), provider_ref),
           einvoice_kind = coalesce(nullif(d->>'einvoice_kind', ''), einvoice_kind),
           ettn = coalesce(nullif(d->>'ettn', '')::uuid, ettn),
           pdf_document_id = coalesce(nullif(d->>'pdf_document_id', '')::uuid, pdf_document_id),
           tax_amount = CASE WHEN tax_regime = 'us_stripe_tax' AND charged IS NOT NULL THEN round(charged, 2) ELSE tax_amount END,
           gross_amount = CASE WHEN tax_regime = 'us_stripe_tax' AND charged IS NOT NULL THEN net_amount + round(charged, 2) ELSE gross_amount END,
           tax_rate = CASE WHEN tax_regime = 'us_stripe_tax' AND charged IS NOT NULL THEN round(round(charged, 2) / net_amount, 4) ELSE tax_rate END
     WHERE id = p_id;
  ELSIF p_outcome = 'waiting' THEN
    UPDATE market.fee_invoice
       SET status = 'pending', failure_code = NULL,
           waiting_on = nullif(d->>'waiting_on', ''),
           attempts = attempts + CASE WHEN coalesce((d->>'attempted')::boolean, false) THEN 1 ELSE 0 END,
           provider_ref = coalesce(nullif(d->>'provider_ref', ''), provider_ref),
           next_attempt_at = nullif(d->>'next_attempt_at', '')::timestamptz
     WHERE id = p_id;
  ELSE
    UPDATE market.fee_invoice
       SET status = 'failed', waiting_on = NULL,
           failure_code = coalesce(nullif(d->>'failure_code', ''), 'issuer_failed'),
           attempts = attempts + 1,
           provider_ref = coalesce(nullif(d->>'provider_ref', ''), provider_ref),
           next_attempt_at = nullif(d->>'next_attempt_at', '')::timestamptz
     WHERE id = p_id;
  END IF;
  SELECT status INTO r.status FROM market.fee_invoice WHERE id = p_id;
  RETURN r.status;
END $fn$;

CREATE OR REPLACE FUNCTION desk.fee_invoice_record(p_id uuid, p_outcome text, p_detail jsonb) RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  r desk.fee_invoice%ROWTYPE;
  d jsonb := coalesce(p_detail, '{}'::jsonb);
  charged numeric;
BEGIN
  -- A driver that sends the detail as a JSON text scalar (postgres.js with a string parameter) is read as its object.
  IF jsonb_typeof(d) = 'string' THEN
    d := (d #>> '{}')::jsonb;
  END IF;
  IF jsonb_typeof(d) <> 'object' THEN
    RAISE EXCEPTION 'fee_invoice_detail_not_object' USING ERRCODE = '22023';
  END IF;
  IF p_outcome NOT IN ('issued', 'waiting', 'failed') THEN
    RAISE EXCEPTION 'fee_invoice_outcome_unknown: %', p_outcome USING ERRCODE = '22023';
  END IF;
  SELECT * INTO r FROM desk.fee_invoice WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'fee_invoice_unknown: %', p_id USING ERRCODE = 'P0002';
  END IF;
  IF r.status = 'issued' THEN
    RETURN 'issued';
  END IF;
  IF p_outcome = 'issued' THEN
    charged := nullif(d->>'tax_amount', '')::numeric;
    UPDATE desk.fee_invoice
       SET status = 'issued', issued_at = ops.now(), waiting_on = NULL, failure_code = NULL, next_attempt_at = NULL,
           attempts = attempts + 1,
           stripe_invoice_ref = coalesce(nullif(d->>'number', ''), stripe_invoice_ref),
           provider_ref = coalesce(nullif(d->>'provider_ref', ''), provider_ref),
           einvoice_kind = coalesce(nullif(d->>'einvoice_kind', ''), einvoice_kind),
           ettn = coalesce(nullif(d->>'ettn', '')::uuid, ettn),
           pdf_document_id = coalesce(nullif(d->>'pdf_document_id', '')::uuid, pdf_document_id),
           tax_amount = CASE WHEN tax_regime = 'us_stripe_tax' AND charged IS NOT NULL THEN round(charged, 2) ELSE tax_amount END,
           gross_amount = CASE WHEN tax_regime = 'us_stripe_tax' AND charged IS NOT NULL THEN net_amount + round(charged, 2) ELSE gross_amount END,
           tax_rate = CASE WHEN tax_regime = 'us_stripe_tax' AND charged IS NOT NULL THEN round(round(charged, 2) / net_amount, 4) ELSE tax_rate END
     WHERE id = p_id;
  ELSIF p_outcome = 'waiting' THEN
    UPDATE desk.fee_invoice
       SET status = 'pending', failure_code = NULL,
           waiting_on = nullif(d->>'waiting_on', ''),
           attempts = attempts + CASE WHEN coalesce((d->>'attempted')::boolean, false) THEN 1 ELSE 0 END,
           provider_ref = coalesce(nullif(d->>'provider_ref', ''), provider_ref),
           next_attempt_at = nullif(d->>'next_attempt_at', '')::timestamptz
     WHERE id = p_id;
  ELSE
    UPDATE desk.fee_invoice
       SET status = 'failed', waiting_on = NULL,
           failure_code = coalesce(nullif(d->>'failure_code', ''), 'issuer_failed'),
           attempts = attempts + 1,
           provider_ref = coalesce(nullif(d->>'provider_ref', ''), provider_ref),
           next_attempt_at = nullif(d->>'next_attempt_at', '')::timestamptz
     WHERE id = p_id;
  END IF;
  SELECT status INTO r.status FROM desk.fee_invoice WHERE id = p_id;
  RETURN r.status;
END $fn$;

REVOKE ALL ON FUNCTION market.fee_invoice_record(uuid, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION market.fee_invoice_record(uuid, text, jsonb) TO app_staff;
REVOKE ALL ON FUNCTION desk.fee_invoice_record(uuid, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION desk.fee_invoice_record(uuid, text, jsonb) TO app_staff;

COMMENT ON FUNCTION market.fee_invoice_record(uuid, text, jsonb) IS
  '0611 (ADR-0017 §3 decision 12): the one way a market fee invoice moves — the issuer''s answer (issued | waiting | failed) on a pending row; an issued row never moves. SECURITY DEFINER, app_staff only; the table stays append-only by grant (Invariant 15).';
COMMENT ON FUNCTION desk.fee_invoice_record(uuid, text, jsonb) IS
  '0611 (ADR-0017 §3 decision 12): the one way a desk fee invoice moves — the issuer''s answer (issued | waiting | failed) on a pending row; an issued row never moves. SECURITY DEFINER, app_staff only; the table stays append-only by grant (Invariant 15).';
