-- 0023 · the tenant write perimeter. Owner P1 (wave-4 security write-side fixer).
-- Corpus: plan Invariant 14 (FORCE RLS; tenant_rw / party_rw / provider_r / staff_r / reg_r) ·
-- Invariant 15 (append-only by grant) · Invariant 10 (T&E never principal; every broker
-- operation through lib/actions/transfers/core/*) · ADR-04 · ADR-09/10 (DB role per org type)
-- · ADR-15 (versioned acknowledgements) · 08 §2.1 (KYB tiers are granted, not claimed) ·
-- 08 §2.4 (screen bands, amber review) · 08 §6 (trusted payout accounts, four eyes) ·
-- 20 §3/§6 (slice lifecycle; the fee is invoiced separately to the party it is charged to) ·
-- 0020/0021 (the read perimeter this mirrors; none of its read decisions changes here).
--
-- THE DEFECT. 0012 granted app_tenant — every customer and provider session — INSERT, UPDATE
-- and DELETE `ON ALL TABLES IN SCHEMA core, register, desk, market, compliance`, and 0013 gave
-- every tenant_id table an all-command policy (`tenant_rw` / `party_rw`, FOR ALL) whose only
-- check is `tenant_id = core.current_tenant()`. A row that names the tenant was therefore a row
-- the tenant could write, whatever the column meant. On the live database, as app_tenant:
--   INSERT INTO compliance.kyb_check (tenant_id, tier_granted, status, …)       self-cleared KYB
--     (apply_kyb_tier runs as the invoker and then needs core.tenant — closed by 0021 — but the
--      cleared row itself is what the reverification pages and guards read)
--   INSERT INTO compliance.trusted_payout_account (…, active)                  g_kyb passes
--   UPDATE compliance.screen_review SET outcome = 'approved'                    g_listed amber passes
--   UPDATE market.listing SET screen_band = 'green', corridor_status = 'open'   screening skipped
--   UPDATE core.subscription SET tier = 'enterprise' · INSERT core.staff_tag     the four-eyes tag
--   UPDATE market.slice SET state = … · market.settlement SET payout_at = …     the broker's rows
--   UPDATE market.fee_assessment SET finalised_at = …, seller_fee = 0          the fee
--   INSERT INTO desk.deal / desk.lead · ops.outbox_message (mail as the platform)
-- none of which any application path does as app_tenant (the list below says who does).
--
-- THE RULE. Every relation app_tenant can write is exactly one of:
--   T  tenant-authored   the tenant legitimately creates (and edits) it: per-command INSERT /
--                        UPDATE policies whose WITH CHECK pins tenant_id to
--                        core.current_tenant(); DELETE is never granted (no tenant path deletes).
--   M  mixed             as T, but only the columns the tenant's own path writes are granted
--                        (column-level INSERT / UPDATE), and the check pins what the platform
--                        decides (state, the seller's KYB tier, the signer).
--   P  party path        0020's own write decisions (a party INSERT policy on a row with no
--                        tenant_id), re-asserted unchanged.
--   S  broker/staff      no tenant write privilege at all. Only app_staff (lib/actions/transfers/
--                        core/*, lib/actions/compliance/*, lib/actions/desk/*, onboarding's
--                        asStaff) or a SECURITY DEFINER function writes it.
-- and no app_tenant policy anywhere is FOR ALL: each one becomes FOR SELECT with its USING
-- expression unchanged (the NAME is kept — `tenant_rw` / `party_rw` / `provider_rw` / `chain_rw`
-- are what Invariant 14 and tests/db/{invariants,grants-rls-coverage}.test.ts look for — so the
-- read side is byte-for-byte what 0013/0020/0021 decided) plus one policy per write command.
-- tests/db/tenant-write-perimeter.test.ts enumerates pg_catalog and fails on any relation
-- app_tenant can write that has no decision here, and attempts every write as a tenant.
--
-- ── classification ─────────────────────────────────────────────────────────────────────
-- relation                          class decision (app_tenant)                    who writes it · corpus
-- core.acknowledgement              S  revoke I/U/D; staff_i FOR INSERT pinned   onboarding/acknowledgements.ts (asStaff) ·
--                                      to signed_by = core.current_user()          ADR-15 versioned, signed_at by the platform
-- core.document                     T  I (tenant_id pinned)                      wizard/quotes/csv/order forms/carve-outs as the tenant ·
--                                                                                  Invariant 15 append-only
-- core.staff_tag                    S  revoke                                    staff only · ADR-09 revenue_owner four-eyes tags
-- core.subscription                 S  revoke                                    staff only · 06 §1 tier floors, design-partner cap
-- core.trading_prohibition_record   S  revoke                                    staff/index seats only · ADR-09
-- compliance.appeal                 S  revoke                                    compliance/appeals.ts (asCompliance) · 08 §3.5
-- compliance.distress_attestation   T  I (tenant pinned, own listing)            wizard.ts signDistressAttestation · 08 §2.4
-- compliance.kyb_check              S  revoke                                    onboarding/kyb.ts, auth/organization.ts (asStaff),
--                                                                                  compliance/kyb.ts · 08 §2.1 (apply_kyb_tier unreachable)
-- compliance.kyb_ubo                S  revoke                                    onboarding/kyb.ts (asStaff) · 08 §2.1
-- compliance.provenance_declaration M  I (declaration columns; not decision/     wizard.ts declareProvenance · 08 §2.3
--                                      reviewed_*), tenant pinned, own listing     (assert_provenance runs as the seller: state only)
-- compliance.sanction_event         S  revoke                                    compliance/*, jobs; the wizard's red counter now
--                                                                                  asStaff · 08 §2.4 / §3.4 ladder
-- compliance.sanctions_screen       S  revoke                                    onboarding/kyb.ts (asStaff), jobs · 08 §2.1
-- compliance.screen_review          S  revoke                                    compliance/holds.ts; the wizard's amber hold now
--                                                                                  asStaff · 08 §2.4 four-business-hour review
-- compliance.trusted_payout_account S  revoke                                    onboarding/payout.ts (asStaff), compliance/payouts.ts ·
--                                                                                  08 §6 (assert_payout_account_change unreachable)
-- desk.azure_exchange_budget        S  revoke                                    desk only · 09 §6
-- desk.deal                         S  revoke                                    desk/deals.ts, desk/leads.ts, jobs/desk.ts · 05 §3
-- desk.fee_invoice                  S  revoke                                    desk/deals.ts · Invariant 19
-- desk.lead                         S  revoke                                    desk/leads.ts, jobs/desk.ts · 09 §6(a)
-- desk.recovery_event               S  revoke                                    desk/deals.ts · Invariant 19
-- market.attestation_poll           P  0020 party_i (seller's own listing)       wizard.ts, transfers/attestation.ts in the seller's move
-- market.buyer_nda_acceptance       M  I (tenant_id, version, accepted_by, ip),  market-buyer/nda.ts · 20 §2; append-only (0017)
--                                      tenant and accepted_by pinned
-- market.buyer_payment_method       M  I (no verified_at) · U (active)           market-buyer/payment-method.ts; verify now asStaff ·
--                                                                                  ADR-04 g_matched needs a VERIFIED method
-- market.carve_out_proposal         M  I (proposal columns) · U (signed_*, note) provider/carve-outs.ts · 19 §3; applied_* is the desk's
--                                      while unsigned, own provider org
-- market.consent_instrument         S  revoke; drop provider_i                   transfers/core/consent.ts (app_staff) · 19 §5, ADR-04
-- market.consent_request            S  revoke; drop provider_w                   transfers/core/consent.ts · 20 §3
-- market.evidence_pack              S  revoke                                    transfers/core/{evidence,settlement}.ts · 20 §9
-- market.execution_confirmation     S  revoke; drop provider_i                   transfers/core/execution.ts · 20 §3
-- market.fee_assessment             S  revoke                                    transfers/core/{match,fees,consent}.ts · 20 §6
-- market.future_delivery_request_log T I (tenant pinned)                         wizard.ts, market-buyer/rfq.ts tripwire · 20 §10
-- market.listing                    M  I (the wizard's offer columns; state =    wizard.ts createSlice; transition() and the attestation
--                                      intake; seller_kyb_tier = own tier) ·       re-poll in the seller's own moves (ADR-01, Invariant 10:
--                                      U (state, exit_reason, transfer_by,          listing.transition.* is the seller's); corridor, screen
--                                      attestation_polled_at, attestation_strength) and ask are the platform's (asStaff) · 20 §5, 08 §2.4
-- market.listing_state_event        P  0020 party_i (guard_listing_transition)   the seller's move, as the invoker
-- market.match                      S  revoke                                    transfers/core/{match,exits}.ts · 20 §5
-- market.quote                      M  I/U (price, units, currency, listing,     market-seller/quotes.ts · 20 §4 Mode 2 sealed quotes
--                                      submitted_at); U only while sealed; own listing
-- market.rfq                        M  I (request columns; state = open) ·       market-buyer/rfq.ts; close is the broker's · 20 §4
--                                      U (state, closed_at) open → cancelled only
-- market.seller_probe_receipt       M  I (not accepted_*), own listing           wizard.ts uploadProbeReceipt · 20 §8
-- market.settlement                 S  revoke                                    transfers/core/{consent,settlement}.ts, jobs · Invariant 2
-- market.slice                      S  revoke                                    transfers/core/match.ts, transition() as app_staff · ADR-01
-- ops.audit_chain_head              P  0020 chain_rw, split: chain_i / chain_u   ops.link_audit_event as the invoker · ADR-05
-- ops.audit_event                   T  I (tenant pinned)                         the tenant's own chain (0020 test path) · ADR-05
-- ops.idempotency_key               S  revoke                                    lib/queries/auth/idempotency.ts (asStaff) · Invariant 23
-- ops.outbox_message                S  revoke                                    lib/queries/auth/outbox.ts (asStaff), mock mailer · mail
--                                                                                  leaves as the platform, never as a tenant
-- register.alert                    M  I · U (acknowledged_at)                   jobs/alerts.ts as the tenant; register/alerts.ts · PRD §2.8
-- register.alert_delivery           P  0020 tenant_i                             jobs/alerts.ts as the tenant
-- register.attribution_rule         T  I · U (match, workload_id, team, active)  register/attribution.ts · PRD §2.5
-- register.commitment               T  I · U                                     register/commitment-core.ts, commitments.ts verify,
--                                                                                  pnpm te commitment load · 16 §4.4 (the customer's register)
-- register.commitment_revision      T  I                                         register.snapshot_commitment as the invoker · Invariant 15
-- register.commitment_spread        T  I                                         jobs/register.ts as the tenant · Invariant 15
-- register.commitment_step_change   T  I · U (factor, note)                      commitment-core.ts upsert · 05 §2
-- register.connector_refusal        T  I                                         register/sources.ts · Invariant 1 (the refusal is evidence)
-- register.ingest_run               M  I · U (0012's run-closing columns)         register/ingest.ts via csv.ts / jobs · 16 §5
-- register.lease_assessment         M  I · U (reviewed_by, reviewed_at)          jobs/register.ts; register/lease.ts · Invariant 18
-- register.price_point              S  revoke                                    desk/reference.ts (asDesk) · posted reference prices
-- register.provider_account         T  I · U                                     register/sources.ts, jobs/register.ts · 16 §2.2
-- register.report_access            P  0020 tenant_i                             lib/report/link.ts as the report's tenant
-- register.report_run               M  I · U (revoked_at)                        lib/report/generate.ts; register/reports.ts · 05 §2.9
-- register.stranding_forecast       T  I                                         jobs/register.ts as the tenant · Invariant 15
-- register.usage_line               T  I                                         register/ingest.ts · Invariant 15
-- register.weekly_digest            M  I · U (body, sent_at)                     jobs/digest.ts as the tenant · PRD §2.8
-- register.workload                 T  I · U (display_name, team)                register/attribution.ts · PRD §2.5
--
-- No trigger that raises a privilege is reachable by a tenant write any more: every trigger in
-- these schemas is SECURITY INVOKER, and the ones that write elsewhere hang off S tables
-- (kyb_check → core.tenant, trusted_payout_account → kyb_check, slice → listing units and
-- slice_state_event, fee_assessment rules, settlement payout, consent_instrument authority).
-- The tenant-reachable ones write only what the tenant may: guard_listing_transition (state
-- timestamps on NEW, listing_state_event via party_i), assert_provenance (listing.state),
-- snapshot_commitment (commitment_revision), link_audit_event (its own chain head).
--
-- FRESH vs LIVE — why the body is a function and a trigger. Filename order is apply order on
-- a fresh database, where this file runs BEFORE 02xx–12xx; three of the relations above are
-- created there (market.buyer_nda_acceptance 0501, market.carve_out_proposal 0800/0801,
-- compliance.appeal 0900/0901), and those files grant app_tenant writes and create FOR ALL
-- policies AFTER this file — on a fresh database a plain REVOKE here would simply be undone,
-- and applied migrations are immutable. So the decisions live in one idempotent function,
-- `ops.apply_tenant_write_perimeter()`, which this file runs once and which an AFTER INSERT
-- trigger on `ops.schema_migration` (lib/db/migrate.ts inserts the row in the same
-- transaction as each migration's body) runs again after every later migration. Both
-- databases therefore end in the same state, and a later migration that re-grants a tenant
-- write on a decided relation, or adds a FOR ALL tenant policy, is corrected in its own
-- transaction. The function does nothing it does not have to: a relation that does not exist
-- yet is skipped, privileges are rewritten only when they differ from the decision, and a
-- policy is created only when it is missing.
--
-- Nothing here adds a privilege app_tenant did not hold. The one staff policy added
-- (core.acknowledgement staff_i) opens the INSERT 0012 already granted to app_staff for the
-- one path that uses it — onboarding's acknowledgement signing, which failed RLS until now —
-- pinned to the signing user.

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
      ('market.attestation_poll', 'P', '{*}',
        'EXISTS (SELECT 1 FROM market.listing l WHERE l.id = attestation_poll.listing_id AND l.tenant_id = core.current_tenant())',
        NULL, NULL, NULL, 'party_i', 'party_u', NULL),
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
        '{state,exit_reason,transfer_by,attestation_polled_at,attestation_strength}', own, own,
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
  '0023: the tenant write perimeter — per-relation INSERT/UPDATE privileges and policies for app_tenant, no FOR ALL tenant policy. Idempotent; re-run after every migration by the ops.schema_migration trigger so later migrations cannot widen it.';

REVOKE ALL ON FUNCTION ops.apply_tenant_write_perimeter() FROM PUBLIC;

CREATE OR REPLACE FUNCTION ops.reapply_tenant_write_perimeter()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  PERFORM ops.apply_tenant_write_perimeter();
  RETURN NULL;
END
$fn$;

REVOKE ALL ON FUNCTION ops.reapply_tenant_write_perimeter() FROM PUBLIC;

DROP TRIGGER IF EXISTS tenant_write_perimeter ON ops.schema_migration;
CREATE TRIGGER tenant_write_perimeter
  AFTER INSERT ON ops.schema_migration
  FOR EACH STATEMENT EXECUTE FUNCTION ops.reapply_tenant_write_perimeter();

-- ── the one staff path that writes an acknowledgement ────────────────────────────────────
-- onboarding/acknowledgements.ts signs as the platform (asStaff with app.user_id = the signing
-- customer user). 0012 granted app_staff INSERT; no policy admitted it, so the signature failed
-- RLS. Opened for INSERT only, for the person whose session it is.
DROP POLICY IF EXISTS staff_i ON core.acknowledgement;
CREATE POLICY staff_i ON core.acknowledgement FOR INSERT TO app_staff
  WITH CHECK (signed_by = core.current_user());

SELECT ops.apply_tenant_write_perimeter();
