-- 0031 · the attestation poll is the broker's row, not the seller's.
-- Corpus: 08 §2.5 ("the attestation is re-polled at listing, at match, at the consent request
-- and every 24 hours; a poll older than 24 hours is not an attestation"; a hard failure
-- suspends the seller's listings within one cycle = Invariant 6) · 19 §2 (the attestation is
-- what the PROVIDER's read-only surface says about the commitment) · 20 §8 threat A1 ·
-- Invariant 10 (T&E is never a principal, but every broker operation is the broker's) ·
-- ADR-01 (lib/actions/lifecycle/transition.ts is the only writer of a state column) ·
-- 0020 (the read perimeter) · 0023 (the write perimeter this corrects).
--
-- THE DEFECT. 0020 gave app_tenant an INSERT policy (`party_i`) on market.attestation_poll for
-- any listing the session owns, and 0023 carried it forward as class P. But the poll row is
-- the only evidence `market.has_fresh_attestation()` reads, and that function is what
-- `g_attested` and `g_listed` (db/migrations/0007_market.sql) and their TypeScript mirrors
-- (lib/actions/lifecycle/guards.ts `freshPoll`) ask before a listing may be attested or
-- listed. So, as app_tenant, on the live database:
--   INSERT INTO market.attestation_poll (listing_id, strength, remaining_units, result)
--        VALUES (<own intake listing>, 'strong', 999999, 'ok');
--   UPDATE market.listing SET state = 'attested' WHERE id = <own intake listing>;
-- was a seller answering, in its own words, the question the platform asks the provider: is
-- this commitment still there, and how much of it is left. A1 is precisely the seller who
-- lists capacity it has already spent, and the corpus answers it with a re-poll of the
-- provider — not with a field the seller fills in. The same session could stamp
-- `market.listing.attestation_polled_at` / `attestation_strength`, which is the label a buyer
-- reads on the board (20 §2) and the freshness the 24-hour job schedules from.
--
-- THE DECISION. market.attestation_poll moves from class P to class S: app_tenant holds no
-- INSERT, no UPDATE and no DELETE on it, and `party_i` is dropped. `party_r` is untouched —
-- the seller still READS its own listing's polls, which is what the wizard and the listing
-- detail page show. market.listing keeps its tenant UPDATE of {state, exit_reason,
-- transfer_by} (Invariant 10: `listing.transition.*` is the seller's own verb) and loses
-- {attestation_polled_at, attestation_strength}, which are stamped from the same poll.
--
-- WHO WRITES IT NOW. app_staff, which has held INSERT (0012) and the `staff_w` policy (0020)
-- all along. lib/actions/transfers/attestation.ts `recordAttestationPoll` is the one writer:
-- it stores exactly what `adapters.attestation.poll()` returned and nothing a caller made up.
--   · transfers/core/match.ts, the desk's moves and lib/jobs/transfers.ts already run on an
--     app_staff transaction, so the poll joins the move and stays atomic with it;
--   · the seller's own moves — the wizard's step 4, its probe-receipt re-poll, and the
--     `listed` re-poll inside transition() — record the poll in the BROKER's own session,
--     which commits before the seller's transaction takes `FOR UPDATE` on market.listing.
--     Order matters: an app_staff INSERT into attestation_poll needs FOR KEY SHARE on the
--     listing through the foreign key, and FOR UPDATE held by the seller's transaction would
--     block it. So the poll is recorded first and the guards then read a committed row —
--     the same row, by the same query, as before.
-- Invariant 6 is unchanged in substance and stronger in fact: a hard fail now writes a `fail`
-- poll that the seller cannot overwrite, `has_fresh_attestation()` finds no `ok` row in the
-- 24-hour window, and `g_attested` / `g_listed` refuse with `attestation_stale`.
--
-- HOW. 0023's decisions live in `ops.apply_tenant_write_perimeter()`, which an AFTER INSERT
-- trigger on ops.schema_migration re-runs inside every later migration's transaction so a
-- later file cannot widen the perimeter. That function is therefore the single place a write
-- decision can be changed, and 0023 is applied and immutable — so this file replaces the
-- function with the same body and exactly two edited decisions (the two paragraphs above).
-- Everything else in it, line for line, is 0023's. tests/db/tenant-write-perimeter.test.ts
-- enumerates pg_catalog against the same table and proves the seller is refused.

CREATE OR REPLACE FUNCTION ops.apply_tenant_write_perimeter()
RETURNS void
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  tenant constant oid := 'app_tenant'::regrole;
  own    constant text := 'tenant_id = core.current_tenant()';
  d      record;
  p      record;
  rel    regclass;
  ins    text[];
  upd    text[];
  want   text[];
  have   text[];
BEGIN
  -- ── 1 · no app_tenant policy is FOR ALL ──────────────────────────────────────────────
  -- The read half of each is kept exactly (same name, same USING); the write halves are
  -- decided per relation below.
  FOR p IN
    SELECT pol.polrelid::regclass AS rel, pol.polname, pg_get_expr(pol.polqual, pol.polrelid) AS qual
      FROM pg_policy pol
     WHERE pol.polcmd = '*' AND pol.polpermissive AND pol.polroles = ARRAY[tenant]
  LOOP
    EXECUTE format('DROP POLICY %I ON %s', p.polname, p.rel);
    EXECUTE format('CREATE POLICY %I ON %s FOR SELECT TO app_tenant USING (%s)', p.polname, p.rel, coalesce(p.qual, 'false'));
  END LOOP;

  -- ── 2 · the decisions ────────────────────────────────────────────────────────────────
  -- ins / upd: NULL = no privilege · '{*}' = the whole row · a column list = those columns.
  -- ins_check / upd_using / upd_check are the policy expressions; ipol / upol their names.
  FOR d IN
    SELECT * FROM (VALUES
      -- core
      ('core.acknowledgement', 'S', NULL::text[], NULL::text, NULL::text[], NULL::text, NULL::text, 'tenant_i', 'tenant_u', NULL::text[]),
      ('core.document', 'T', '{*}', own, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('core.staff_tag', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('core.subscription', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('core.trading_prohibition_record', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      -- compliance
      ('compliance.appeal', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('compliance.distress_attestation', 'T', '{*}',
        own || ' AND EXISTS (SELECT 1 FROM market.listing l WHERE l.id = distress_attestation.listing_id AND l.tenant_id = core.current_tenant())',
        NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('compliance.kyb_check', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('compliance.kyb_ubo', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('compliance.provenance_declaration', 'M',
        '{tenant_id,listing_id,signed_by,signed_at,acquisition_date,channel,counterparty,promotional_any,granted_any,third_party_acquired,from_credit_broker,no_dispute,agreement_permits_delivery,not_encumbered,document_id,retain_until}',
        own || ' AND EXISTS (SELECT 1 FROM market.listing l WHERE l.id = provenance_declaration.listing_id AND l.tenant_id = core.current_tenant())',
        NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('compliance.sanction_event', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('compliance.sanctions_screen', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('compliance.screen_review', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('compliance.trusted_payout_account', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      -- desk
      ('desk.azure_exchange_budget', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('desk.deal', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('desk.fee_invoice', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('desk.lead', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('desk.recovery_event', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      -- market
      -- 0031: S, not P. The attestation is the PROVIDER's statement about the commitment
      -- (08 §2.5, 19 §2); a seller that can author it can author the answer its own listing
      -- guard reads. 0020's party_i is dropped with the grant.
      ('market.attestation_poll', 'S', NULL, NULL, NULL, NULL, NULL, 'party_i', 'party_u', NULL),
      ('market.buyer_nda_acceptance', 'M', '{tenant_id,version,accepted_by,ip}',
        own || ' AND accepted_by = core.current_user()',
        NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('market.buyer_payment_method', 'M', '{tenant_id,processor_ref,brand,last4,active}', own,
        '{active}', own, own, 'tenant_i', 'tenant_u', NULL),
      ('market.carve_out_proposal', 'M',
        '{provider,instrument,class,cap_per_quarter,cap_currency,evidence_pack_as_consent_record,proposed_by_tenant_id,proposed_by_user_id,proposed_at,proposal_document_id,note}',
        'proposed_by_tenant_id = core.current_tenant() AND EXISTS (SELECT 1 FROM core.tenant t WHERE t.id = core.current_tenant() AND t.org_type = ''provider'')',
        '{signed_at,signed_document_id,signed_by_user_id,note}',
        'proposed_by_tenant_id = core.current_tenant() AND signed_at IS NULL AND EXISTS (SELECT 1 FROM core.tenant t WHERE t.id = core.current_tenant() AND t.org_type = ''provider'')',
        'proposed_by_tenant_id = core.current_tenant() AND applied_at IS NULL AND EXISTS (SELECT 1 FROM core.tenant t WHERE t.id = core.current_tenant() AND t.org_type = ''provider'')',
        'provider_i', 'provider_u', NULL),
      ('market.consent_instrument', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', '{provider_i}'),
      ('market.consent_request', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', '{provider_w}'),
      ('market.evidence_pack', 'S', NULL, NULL, NULL, NULL, NULL, 'party_i', 'party_u', NULL),
      ('market.execution_confirmation', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', '{provider_i}'),
      ('market.fee_assessment', 'S', NULL, NULL, NULL, NULL, NULL, 'party_i', 'party_u', NULL),
      ('market.future_delivery_request_log', 'T', '{*}', own, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('market.listing', 'M',
        '{tenant_id,commitment_id,instrument_rule_id,units,units_available,unit,min_lot,divisible,price_mode_at_listing,constraints,economic_structure,committed_rate,committed_rate_currency,remaining_term_days,expires_on,consent_status,seller_kyb_tier,settlement_currency,jurisdiction_pair,book,created_by}',
        own || ' AND state = ''intake'' AND seller_kyb_tier = (SELECT t.kyb_tier FROM core.tenant t WHERE t.id = core.current_tenant())',
        '{state,exit_reason,transfer_by}', own, own,
        'tenant_i', 'tenant_u', NULL),
      ('market.listing_state_event', 'P', '{*}',
        'EXISTS (SELECT 1 FROM market.listing l WHERE l.id = listing_state_event.listing_id AND l.tenant_id = core.current_tenant())',
        NULL, NULL, NULL, 'party_i', 'party_u', NULL),
      ('market.match', 'S', NULL, NULL, NULL, NULL, NULL, 'party_i', 'party_u', NULL),
      ('market.quote', 'M', '{tenant_id,rfq_id,listing_id,price_per_unit,currency,units,submitted_at}',
        own || ' AND EXISTS (SELECT 1 FROM market.listing l WHERE l.id = quote.listing_id AND l.tenant_id = core.current_tenant())',
        '{listing_id,price_per_unit,currency,units,submitted_at}',
        own || ' AND state = ''sealed''',
        own || ' AND state = ''sealed'' AND EXISTS (SELECT 1 FROM market.listing l WHERE l.id = quote.listing_id AND l.tenant_id = core.current_tenant())',
        'tenant_i', 'tenant_u', NULL),
      ('market.rfq', 'M', '{tenant_id,instrument_rule_id,units,unit,region,data_class,transfer_by,deadline_at,state}',
        own || ' AND state = ''open''',
        '{state,closed_at}', own || ' AND state = ''open''', own || ' AND state = ''cancelled''',
        'tenant_i', 'tenant_u', NULL),
      ('market.seller_probe_receipt', 'M', '{tenant_id,listing_id,document_id,observed_at,headroom}',
        own || ' AND EXISTS (SELECT 1 FROM market.listing l WHERE l.id = seller_probe_receipt.listing_id AND l.tenant_id = core.current_tenant())',
        NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('market.settlement', 'S', NULL, NULL, NULL, NULL, NULL, 'party_i', 'party_u', NULL),
      ('market.slice', 'S', NULL, NULL, NULL, NULL, NULL, 'party_i', 'party_u', NULL),
      -- ops
      ('ops.audit_chain_head', 'P', '{*}', 'chain_key = core.current_tenant()',
        '{*}', 'chain_key = core.current_tenant()', 'chain_key = core.current_tenant()', 'chain_i', 'chain_u', NULL),
      ('ops.audit_event', 'T', '{*}', own, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('ops.idempotency_key', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('ops.outbox_message', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      -- register
      ('register.alert', 'M', '{*}', own, '{acknowledged_at}', own, own, 'tenant_i', 'tenant_u', NULL),
      ('register.alert_delivery', 'P', '{*}',
        'EXISTS (SELECT 1 FROM register.alert al WHERE al.id = alert_delivery.alert_id AND al.tenant_id = core.current_tenant())',
        NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('register.attribution_rule', 'T', '{*}', own, '{match,workload_id,team,active}', own, own, 'tenant_i', 'tenant_u', NULL),
      ('register.commitment', 'T', '{*}', own, '{*}', own, own, 'tenant_i', 'tenant_u', NULL),
      ('register.commitment_revision', 'T', '{*}', own, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('register.commitment_spread', 'T', '{*}', own, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('register.commitment_step_change', 'T', '{*}', own, '{factor,note}', own, own, 'tenant_i', 'tenant_u', NULL),
      ('register.connector_refusal', 'T', '{*}', own, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('register.ingest_run', 'M', '{*}', own,
        '{finished_at,status,rows_in,rows_new,cost_delta,recon_delta_pct,validation_report}', own, own, 'tenant_i', 'tenant_u', NULL),
      ('register.lease_assessment', 'M', '{*}', own, '{reviewed_by,reviewed_at}', own, own, 'tenant_i', 'tenant_u', NULL),
      ('register.price_point', 'S', NULL, NULL, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('register.provider_account', 'T', '{*}', own, '{*}', own, own, 'tenant_i', 'tenant_u', NULL),
      ('register.report_access', 'P', '{*}',
        'EXISTS (SELECT 1 FROM register.report_run r WHERE r.id = report_access.report_run_id AND r.tenant_id = core.current_tenant())',
        NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('register.report_run', 'M', '{*}', own, '{revoked_at}', own, own, 'tenant_i', 'tenant_u', NULL),
      ('register.stranding_forecast', 'T', '{*}', own, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('register.usage_line', 'T', '{*}', own, NULL, NULL, NULL, 'tenant_i', 'tenant_u', NULL),
      ('register.weekly_digest', 'M', '{*}', own, '{body,sent_at}', own, own, 'tenant_i', 'tenant_u', NULL),
      ('register.workload', 'T', '{*}', own, '{display_name,team}', own, own, 'tenant_i', 'tenant_u', NULL)
    ) AS v(rel, class, ins, ins_check, upd, upd_using, upd_check, ipol, upol, drop_pols)
  LOOP
    rel := to_regclass(d.rel);
    CONTINUE WHEN rel IS NULL;

    -- Columns that exist now (a later migration may add one; the trigger re-runs then).
    ins := CASE WHEN d.ins IS NULL OR d.ins = '{*}' THEN d.ins
                ELSE ARRAY(SELECT a.attname::text FROM pg_attribute a
                            WHERE a.attrelid = rel AND a.attnum > 0 AND NOT a.attisdropped AND a.attname = ANY (d.ins)
                            ORDER BY a.attname) END;
    upd := CASE WHEN d.upd IS NULL OR d.upd = '{*}' THEN d.upd
                ELSE ARRAY(SELECT a.attname::text FROM pg_attribute a
                            WHERE a.attrelid = rel AND a.attnum > 0 AND NOT a.attisdropped AND a.attname = ANY (d.upd)
                            ORDER BY a.attname) END;

    -- Privileges: rewrite only when the held set differs from the decision.
    want := ARRAY(
      SELECT x FROM (
        SELECT 'table:INSERT' AS x WHERE ins = '{*}'
        UNION ALL SELECT 'table:UPDATE' WHERE upd = '{*}'
        UNION ALL SELECT 'col:' || c || ':INSERT' FROM unnest(CASE WHEN ins = '{*}' THEN NULL ELSE ins END) c
        UNION ALL SELECT 'col:' || c || ':UPDATE' FROM unnest(CASE WHEN upd = '{*}' THEN NULL ELSE upd END) c
      ) s ORDER BY x);
    have := ARRAY(
      SELECT x FROM (
        SELECT 'table:' || e.privilege_type AS x
          FROM pg_class c, aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) e
         WHERE c.oid = rel AND e.grantee = tenant
           AND e.privilege_type IN ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER')
        UNION ALL
        SELECT 'col:' || a.attname || ':' || e.privilege_type
          FROM pg_attribute a, aclexplode(a.attacl) e
         WHERE a.attrelid = rel AND a.attacl IS NOT NULL AND a.attnum > 0 AND NOT a.attisdropped
           AND e.grantee = tenant AND e.privilege_type IN ('INSERT', 'UPDATE', 'REFERENCES')
      ) s ORDER BY x);

    IF want IS DISTINCT FROM have THEN
      -- A table-level REVOKE also revokes the column privileges of the same kind.
      EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON %s FROM app_tenant', rel);
      IF ins = '{*}' THEN
        EXECUTE format('GRANT INSERT ON %s TO app_tenant', rel);
      ELSIF cardinality(ins) > 0 THEN
        EXECUTE format('GRANT INSERT (%s) ON %s TO app_tenant',
                       (SELECT string_agg(quote_ident(c), ', ') FROM unnest(ins) c), rel);
      END IF;
      IF upd = '{*}' THEN
        EXECUTE format('GRANT UPDATE ON %s TO app_tenant', rel);
      ELSIF cardinality(upd) > 0 THEN
        EXECUTE format('GRANT UPDATE (%s) ON %s TO app_tenant',
                       (SELECT string_agg(quote_ident(c), ', ') FROM unnest(upd) c), rel);
      END IF;
    END IF;

    -- Policies: one per write command, created when missing; a policy of the same name on
    -- another command, or a write policy the decision does not admit, is dropped.
    IF d.ins IS NOT NULL THEN
      IF NOT EXISTS (SELECT 1 FROM pg_policy WHERE polrelid = rel AND polname = d.ipol AND polcmd = 'a') THEN
        EXECUTE format('DROP POLICY IF EXISTS %I ON %s', d.ipol, rel);
        EXECUTE format('CREATE POLICY %I ON %s FOR INSERT TO app_tenant WITH CHECK (%s)', d.ipol, rel, d.ins_check);
      END IF;
    ELSE
      EXECUTE format('DROP POLICY IF EXISTS %I ON %s', d.ipol, rel);
    END IF;

    IF d.upd IS NOT NULL THEN
      IF NOT EXISTS (SELECT 1 FROM pg_policy WHERE polrelid = rel AND polname = d.upol AND polcmd = 'w') THEN
        EXECUTE format('DROP POLICY IF EXISTS %I ON %s', d.upol, rel);
        EXECUTE format('CREATE POLICY %I ON %s FOR UPDATE TO app_tenant USING (%s) WITH CHECK (%s)', d.upol, rel, d.upd_using, d.upd_check);
      END IF;
    ELSE
      EXECUTE format('DROP POLICY IF EXISTS %I ON %s', d.upol, rel);
    END IF;

    IF d.drop_pols IS NOT NULL THEN
      FOR p IN SELECT unnest(d.drop_pols) AS polname LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON %s', p.polname, rel);
      END LOOP;
    END IF;
  END LOOP;
END
$fn$;

COMMENT ON FUNCTION ops.apply_tenant_write_perimeter() IS
  '0023, corrected by 0031: the tenant write perimeter — per-relation INSERT/UPDATE privileges and policies for app_tenant, no FOR ALL tenant policy. market.attestation_poll is the broker''s (08 §2.5, 19 §2). Idempotent; re-run after every migration by the ops.schema_migration trigger so later migrations cannot widen it.';

REVOKE ALL ON FUNCTION ops.apply_tenant_write_perimeter() FROM PUBLIC;

SELECT ops.apply_tenant_write_perimeter();
