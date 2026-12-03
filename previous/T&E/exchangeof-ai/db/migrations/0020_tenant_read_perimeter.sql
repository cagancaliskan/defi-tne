-- 0020 · the tenant read perimeter. Owner P1 (wave-3 security fixer).
-- Corpus: plan Invariant 14 (FORCE RLS; tenant_rw / party_rw / provider_r / staff_r /
-- reg_r; app_index default-deny except views) · Invariant 15 (append-only by grant) ·
-- ADR-10 (DB roles per org type; the barrier is a GRANT) · ADR-09 · 0012, 0013, 0015,
-- 0016, 0017 (what this builds on) · 19 §5 (the consent authority register) · 20 §3/§6.
--
-- THE DEFECT. 0012 granted app_tenant (every customer and provider org) SELECT — and, on
-- core/register/desk/market/compliance, INSERT/UPDATE/DELETE — `ON ALL TABLES IN SCHEMA`.
-- 0013 then put RLS on the tables that carry a `tenant_id`, and only those. Every other
-- table stayed a plain grant: a customer session could `SELECT * FROM compliance.tm_alert`,
-- read every organisation's fee invoices, payment events and journal lines, every
-- applicant's email on the waitlist, every seller halt — and could rewrite the lifecycle
-- matrix or `consent_authority.provider_tenant_id`, which is the key 0013's provider_r
-- policies trust. Three views owned by app_migrator (whose `migrator_all` policy sees every
-- row) had no tenant filter at all: `register.usage_line_current` returned every tenant's
-- usage to every register page (live: 26,817 rows to a tenant owning 117), and the
-- register's attribution / price / blast / report figures were computed over all of them.
-- app_index held table-wide SELECT on ops rows it was granted for its own purposes only
-- (0701/0702): seller halts, customers' payout-change requests, every internal page.
--
-- THE RULE. Every relation app_tenant can read is exactly one of:
--   tenant   has a tenant_id → 0013/0017 already FORCE RLS it (not repeated here);
--   (a)      REFERENCE — platform data every tenant may read; tenants lose every write;
--   (b)      PARTY — ENABLE + FORCE RLS; a tenant reads a row only as a party to it;
--   (v)      TENANT VIEW — filters on core.current_tenant(), or runs as the invoker;
--   (c)      STAFF-ONLY — no app_tenant privilege at all.
-- tests/db/tenant-read-perimeter.test.ts enumerates pg_catalog and fails on any relation
-- readable by app_tenant (or, outside `index`, by app_index) that has no decision.
--
-- ── classification ─────────────────────────────────────────────────────────────────────
-- table                              class  policy / revoke                         reason
-- core.org_role                      a      revoke tenant writes                    ADR-09 role catalogue; no org data
-- core.subscription_tier_spec        a      revoke tenant writes                    06 §1 published tier floors (0014 grants it)
-- market.fee_schedule                a      revoke tenant writes                    20 §6 published fee engines; seller wizard + withdraw fee read it
-- market.instrument_rule             a      revoke tenant writes                    20 §5 class rules; every market page and guard_listing read it
-- market.listing_transition          a      revoke tenant writes                    ADR-01 matrix; guard_listing_transition reads it as the invoker
-- market.slice_transition            a      revoke tenant writes                    ADR-01 matrix; guard_slice_transition reads it as the invoker
-- market.consent_authority           a      revoke tenant writes; column SELECT     19 §5 register: sellers' precheck (TS guard + g_precheck trigger)
--                                           without email/provider_user_id/        and 0013's provider_r subqueries read it; the contact channel is
--                                           channel_evidence_document_id            the desk's, established independently of the seller (08 §2)
-- register.fx_rate                   a      revoke tenant writes                    public FX reference used on tenant ingest/commitment paths
-- register.instrument_list_rate      a      revoke tenant writes                    published list rates
-- register.model_grade_map           a      revoke tenant writes                    static dTok grade map (register ingest reads it)
-- register.alert_rule                a      revoke tenant writes                    PRD §2.8 alert catalogue (/register/governance)
-- ops.clock_override                 a      (tenant holds SELECT only)              ADR-17: ops.now() reads it in every role
-- ops.feature_flag                   a      (1000; tenant holds SELECT only)        non-secret platform switches, read-granted to every role
-- index.published_series_point (v)   a      (0012 window)                           the published series (public)
-- index.v_public_headline (v)        a      (0702 window)                           the free current-day headline (public)
-- index.published_revision (v)       a      (0702 window)                           the restatement feed (public)
-- market.fee_invoice                 b      party_r: party_tenant_id; tenant SELECT  20 §6 invoiced to one party; /market/invoices
-- market.payment_event               b      party_r: settlement seller|buyer         Invariant 2 money events of one settlement
-- market.fee_waiver                  b      party_r: fee_assessment seller|buyer     20 §6 waiver of that assessment
-- ledger.journal_line                b      party_r: line's account tenant          05 §4.4 the org's own ledger view
-- ledger.journal_entry               b      party_r: has a line on an own account    05 §4.4
-- market.listing_state_event         b      party_r + party_i: listing seller        seller timeline; the seller's own wizard transitions insert it (trigger)
-- market.slice_state_event           b      party_r: slice seller|buyer; no tenant    slice moves are the broker's (actor.ts, app_staff); a tenant
--                                           INSERT                                   UPDATE of slice.state now fails closed
-- market.attestation_poll            b      party_r + party_i: listing seller        wizard poll + repoll at transition run as the seller; guard reads it
-- market.sla_breach                  b      party_r: subject's seller/buyer, or the   20 §3 clocks; provider record (19 §5) reads its slice breaches
--                                           provider whose authority the request names
-- register.alert_delivery            b      tenant_r + tenant_i: the alert's tenant  PRD §2.8; the alerts job inserts as the tenant
-- register.report_access             b      tenant_r + tenant_i: the report's tenant 05 §2.9 access log; /r/[id] inserts as the report's tenant
-- market.carve_out_proposal          b      0801 (provider fixer): provider_rw, own   19 §3 Phase B record; already FORCE RLS — not touched here
--                                           proposals of a provider org only
-- register.panel_aggregate           b      provider_r: provider kind of an own      PRD §6 / 19 §4 rung 1, k-anonymised (CHECK ≥5 tenants, ≤0.30)
--                                           authority AND the k-anon bound
-- ops.audit_chain_head               b      chain_rw: own chain (tenant) / platform   ADR-05: the audit trigger locks the head as the invoker (0015)
--                                           chain (index); staff all
-- register.usage_line_current (v)    v      security_invoker = true                  tenant pages expect RLS on usage_line; the view saw every row
-- register.lease_assessment_reviewed v      security_invoker = true                  Invariant 18 export; same defect
-- market.quote_revealed (v)          v      security_invoker = true                  sealed quotes (20 §4); same defect (no reader today)
-- register.v_committed_position etc. v      (0014: WHERE tenant_id = current_tenant) unchanged
-- market.v_provider_consent_request  v      (0016: filtered to the provider tenant)  unchanged
-- core.waitlist_entry                c      revoke all from tenant                   applicants' emails; sign-up/approval run as app_staff
-- compliance.concentration_snapshot  c      revoke all from tenant                   08 §2.3 concentration monitoring names subjects
-- compliance.tm_alert                c      revoke all from tenant                   transaction-monitoring alerts name subject tenants
-- compliance.tm_tuning_log           c      revoke all from tenant                   TM rule tuning
-- desk.deal_stage_event              c      revoke all from tenant                   desk pipeline history (page map: /desk/* is staff)
-- desk.playbook_step                 c      revoke all from tenant                   09 §6(c) desk runbook
-- desk.provider_contact              c      revoke all from tenant                   the desk's provider relationships (names, emails)
-- market.mode_evaluation             c      revoke all from tenant                   20 §4 venue mode statistics, job-internal; the mode itself is on instrument_rule
-- register.renewal_observation       c      revoke all from tenant                   provider renewal metric, desk-owned, competitor-sensitive
-- ops.four_eyes_action               c      revoke tenant; RLS, index_*: index_override  customers' payout-change requests; 0702 granted index its overrides
-- ops.halt                           c      revoke tenant; RLS, index_r: index_publication|all  seller halts name tenants; 0702 granted index the publication halt
-- ops.internal_alert                 c      revoke tenant; RLS, index_*: subject 'index%'  the internal pager; 0701 granted index its own alerts
-- ops.job / ops.job_run              c      revoke tenant; RLS, index_*: index job kinds  0701 granted index its own jobs (index_recompute, three_flagged_days,
--                                                                                   delist_20bd, quarterly_review, audit_verify)
-- ops.rate_limit_bucket              c      revoke all from tenant                   sign-in / report-link lockout buckets (keyed on addresses, report ids)
-- ops.reconciliation_run             c      revoke all from tenant                   Invariant 22 breaks name counterparties; org reads are staff-shaped (transfers/org.ts)
-- ops.schema_migration               c      revoke all from tenant                   the migrator's own ledger
--
-- Every tenant code path that reads a (b)/(c) table was checked: the (c) reads all run as
-- app_staff/app_index/app_regulator (asCompliance, asDesk, asAdmin, asStaff, withStaff in
-- transfers/org.ts, …); the (b) reads/inserts that run as app_tenant are exactly the ones
-- the party policies above admit. app_login (the mock adapters' direct connection) inherits
-- app_staff, so the staff policies cover it.
--
-- FRESH vs LIVE. Filename order is apply order on a fresh database, where this file runs
-- before 02xx–12xx. Every table and view it changes was created in 0001–0014, so both
-- databases reach the same state. The two late relations in the decision list need
-- nothing from it: ops.feature_flag (1000) is reference and grants app_tenant SELECT only,
-- and market.carve_out_proposal (0800) is put under FORCE RLS by 0801. Every statement is
-- idempotent (DROP POLICY IF EXISTS before CREATE, ENABLE/FORCE, REVOKE/GRANT, ALTER VIEW
-- SET), so the body re-applies cleanly. Nothing here loosens a policy, grant or CHECK:
-- every change removes a privilege or adds a filter, and no existing policy is replaced.

-- ── (a) · reference: readable, never writable, by a tenant ─────────────────────────────
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON
  core.org_role, core.subscription_tier_spec,
  market.fee_schedule, market.instrument_rule, market.listing_transition, market.slice_transition,
  register.fx_rate, register.instrument_list_rate, register.model_grade_map, register.alert_rule,
  ops.clock_override
FROM app_tenant;

-- The consent authority register: every column a counterparty page or a guard reads, and
-- not the contact channel. A REVOKE of the table privilege also drops column privileges,
-- so the pair below re-applies to the same end state.
REVOKE ALL ON market.consent_authority FROM app_tenant;
GRANT SELECT (id, provider, instrument, provider_tenant_id, person_name, role,
              channel_established_independently, verified_at, active, created_at)
  ON market.consent_authority TO app_tenant;

-- ── (b) · party-scoped rows ────────────────────────────────────────────────────────────
-- Shared shape for every (b) table: FORCE RLS; the migrator's explicit policy (it is not
-- BYPASSRLS — the seed, market.print() and the refresh run as it); staff read all and write
-- what their grants allow; the regulator reads all.
DO $$
DECLARE
  t text;
  staff_writes boolean;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'market.fee_invoice', 'market.payment_event', 'market.fee_waiver',
    'ledger.journal_entry', 'ledger.journal_line',
    'market.listing_state_event', 'market.slice_state_event', 'market.attestation_poll', 'market.sla_breach',
    'register.alert_delivery', 'register.report_access', 'register.panel_aggregate',
    'ops.audit_chain_head',
    -- (c) tables that keep a row-scoped window for app_index (0701/0702) get the same base
    'ops.four_eyes_action', 'ops.halt', 'ops.internal_alert', 'ops.job', 'ops.job_run'
  ] LOOP
    CONTINUE WHEN to_regclass(t) IS NULL;
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %s FORCE ROW LEVEL SECURITY', t);

    EXECUTE format('DROP POLICY IF EXISTS migrator_all ON %s', t);
    EXECUTE format('CREATE POLICY migrator_all ON %s TO app_migrator USING (true) WITH CHECK (true)', t);
    EXECUTE format('DROP POLICY IF EXISTS staff_r ON %s', t);
    EXECUTE format('CREATE POLICY staff_r ON %s FOR SELECT TO app_staff USING (true)', t);
    EXECUTE format('DROP POLICY IF EXISTS reg_r ON %s', t);
    EXECUTE format('CREATE POLICY reg_r ON %s FOR SELECT TO app_regulator USING (true)', t);

    -- Staff write where a grant lets them (0012 desk/market/compliance/ops, 0601 ledger
    -- INSERT, 0701 panel_aggregate). The grant, not the policy, decides which verbs.
    staff_writes := t NOT IN ('register.alert_delivery', 'register.report_access');
    EXECUTE format('DROP POLICY IF EXISTS staff_w ON %s', t);
    IF staff_writes THEN
      EXECUTE format('CREATE POLICY staff_w ON %s TO app_staff USING (true) WITH CHECK (true)', t);
    END IF;
  END LOOP;
END $$;

-- market.fee_invoice — the party it is addressed to.
DROP POLICY IF EXISTS party_r ON market.fee_invoice;
CREATE POLICY party_r ON market.fee_invoice FOR SELECT TO app_tenant
  USING (party_tenant_id = core.current_tenant());
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON market.fee_invoice FROM app_tenant;

-- market.payment_event — the seller or the buyer of the settlement.
DROP POLICY IF EXISTS party_r ON market.payment_event;
CREATE POLICY party_r ON market.payment_event FOR SELECT TO app_tenant
  USING (EXISTS (
    SELECT 1 FROM market.settlement st
     WHERE st.id = payment_event.settlement_id
       AND (st.tenant_id = core.current_tenant() OR st.buyer_tenant_id = core.current_tenant())
  ));
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON market.payment_event FROM app_tenant;

-- market.fee_waiver — a party to the assessment it waives.
DROP POLICY IF EXISTS party_r ON market.fee_waiver;
CREATE POLICY party_r ON market.fee_waiver FOR SELECT TO app_tenant
  USING (EXISTS (
    SELECT 1 FROM market.fee_assessment fa
     WHERE fa.id = fee_waiver.fee_assessment_id
       AND (fa.tenant_id = core.current_tenant() OR fa.buyer_tenant_id = core.current_tenant())
  ));
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON market.fee_waiver FROM app_tenant;

-- ledger.journal_line — a line on an account the tenant owns (transfers/org.ts semantics).
DROP POLICY IF EXISTS party_r ON ledger.journal_line;
CREATE POLICY party_r ON ledger.journal_line FOR SELECT TO app_tenant
  USING (EXISTS (
    SELECT 1 FROM ledger.account a
     WHERE a.id = journal_line.account_id AND a.tenant_id = core.current_tenant()
  ));

-- ledger.journal_entry — an entry with at least one line on an own account. The other
-- lines of the entry stay hidden by journal_line's own policy.
DROP POLICY IF EXISTS party_r ON ledger.journal_entry;
CREATE POLICY party_r ON ledger.journal_entry FOR SELECT TO app_tenant
  USING (EXISTS (
    SELECT 1 FROM ledger.journal_line l
      JOIN ledger.account a ON a.id = l.account_id
     WHERE l.entry_id = journal_entry.id AND a.tenant_id = core.current_tenant()
  ));

-- market.listing_state_event — the seller of the listing. The seller's own wizard moves
-- (lib/actions/market-seller/advance.ts → transition() as app_tenant, and
-- compliance.assert_provenance) fire guard_listing_transition, which inserts the event as
-- the invoker: the INSERT policy admits exactly the seller's own listing.
DROP POLICY IF EXISTS party_r ON market.listing_state_event;
CREATE POLICY party_r ON market.listing_state_event FOR SELECT TO app_tenant
  USING (EXISTS (
    SELECT 1 FROM market.listing l
     WHERE l.id = listing_state_event.listing_id AND l.tenant_id = core.current_tenant()
  ));
DROP POLICY IF EXISTS party_i ON market.listing_state_event;
CREATE POLICY party_i ON market.listing_state_event FOR INSERT TO app_tenant
  WITH CHECK (EXISTS (
    SELECT 1 FROM market.listing l
     WHERE l.id = listing_state_event.listing_id AND l.tenant_id = core.current_tenant()
  ));

-- market.slice_state_event — the seller or the buyer of the slice. No tenant INSERT: every
-- slice move is the broker's (lib/actions/transfers/actor.ts runs it as app_staff).
DROP POLICY IF EXISTS party_r ON market.slice_state_event;
CREATE POLICY party_r ON market.slice_state_event FOR SELECT TO app_tenant
  USING (EXISTS (
    SELECT 1 FROM market.slice s
     WHERE s.id = slice_state_event.slice_id
       AND (s.tenant_id = core.current_tenant() OR s.buyer_tenant_id = core.current_tenant())
  ));
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON market.slice_state_event FROM app_tenant;

-- market.attestation_poll — the seller of the listing, who polls from the wizard and whose
-- transition re-polls (lib/actions/transfers/attestation.ts) and whose guards read it.
DROP POLICY IF EXISTS party_r ON market.attestation_poll;
CREATE POLICY party_r ON market.attestation_poll FOR SELECT TO app_tenant
  USING (EXISTS (
    SELECT 1 FROM market.listing l
     WHERE l.id = attestation_poll.listing_id AND l.tenant_id = core.current_tenant()
  ));
DROP POLICY IF EXISTS party_i ON market.attestation_poll;
CREATE POLICY party_i ON market.attestation_poll FOR INSERT TO app_tenant
  WITH CHECK (EXISTS (
    SELECT 1 FROM market.listing l
     WHERE l.id = attestation_poll.listing_id AND l.tenant_id = core.current_tenant()
  ));

-- market.sla_breach — by subject: a listing's seller; a slice's seller or buyer; a consent
-- request's seller; and, for slice and consent-request clocks, the provider whose
-- authority the request names (the provider record, lib/queries/provider/record.ts).
DROP POLICY IF EXISTS party_r ON market.sla_breach;
CREATE POLICY party_r ON market.sla_breach FOR SELECT TO app_tenant
  USING (
    (sla_breach.subject_type = 'listing' AND EXISTS (
       SELECT 1 FROM market.listing l
        WHERE l.id = sla_breach.subject_ref AND l.tenant_id = core.current_tenant()))
    OR (sla_breach.subject_type = 'slice' AND EXISTS (
       SELECT 1 FROM market.slice s
        WHERE s.id = sla_breach.subject_ref
          AND (s.tenant_id = core.current_tenant() OR s.buyer_tenant_id = core.current_tenant())))
    OR (sla_breach.subject_type = 'slice' AND EXISTS (
       SELECT 1 FROM market.consent_request cr
         JOIN market.consent_authority a ON a.id = cr.authority_id
        WHERE cr.slice_id = sla_breach.subject_ref AND a.provider_tenant_id = core.current_tenant()))
    OR (sla_breach.subject_type = 'consent_request' AND EXISTS (
       SELECT 1 FROM market.consent_request cr
        WHERE cr.id = sla_breach.subject_ref AND cr.tenant_id = core.current_tenant()))
    OR (sla_breach.subject_type = 'consent_request' AND EXISTS (
       SELECT 1 FROM market.consent_request cr
         JOIN market.consent_authority a ON a.id = cr.authority_id
        WHERE cr.id = sla_breach.subject_ref AND a.provider_tenant_id = core.current_tenant()))
  );
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON market.sla_breach FROM app_tenant;

-- register.alert_delivery — the alert's tenant; lib/jobs/alerts.ts inserts as that tenant.
DROP POLICY IF EXISTS tenant_r ON register.alert_delivery;
CREATE POLICY tenant_r ON register.alert_delivery FOR SELECT TO app_tenant
  USING (EXISTS (
    SELECT 1 FROM register.alert al
     WHERE al.id = alert_delivery.alert_id AND al.tenant_id = core.current_tenant()
  ));
DROP POLICY IF EXISTS tenant_i ON register.alert_delivery;
CREATE POLICY tenant_i ON register.alert_delivery FOR INSERT TO app_tenant
  WITH CHECK (EXISTS (
    SELECT 1 FROM register.alert al
     WHERE al.id = alert_delivery.alert_id AND al.tenant_id = core.current_tenant()
  ));
REVOKE UPDATE, DELETE, TRUNCATE ON register.alert_delivery FROM app_tenant;

-- register.report_access — the report's tenant; lib/report/link.ts logs an access as the
-- report's own tenant.
DROP POLICY IF EXISTS tenant_r ON register.report_access;
CREATE POLICY tenant_r ON register.report_access FOR SELECT TO app_tenant
  USING (EXISTS (
    SELECT 1 FROM register.report_run r
     WHERE r.id = report_access.report_run_id AND r.tenant_id = core.current_tenant()
  ));
DROP POLICY IF EXISTS tenant_i ON register.report_access;
CREATE POLICY tenant_i ON register.report_access FOR INSERT TO app_tenant
  WITH CHECK (EXISTS (
    SELECT 1 FROM register.report_run r
     WHERE r.id = report_access.report_run_id AND r.tenant_id = core.current_tenant()
  ));
REVOKE UPDATE, DELETE, TRUNCATE ON register.report_access FROM app_tenant;

-- register.panel_aggregate — the provider org whose kind the row describes, and only a
-- row inside the k-anonymity bound (the CHECK already holds it; the policy says it again
-- so a later relaxation of the CHECK cannot widen what a provider reads).
DROP POLICY IF EXISTS provider_r ON register.panel_aggregate;
CREATE POLICY provider_r ON register.panel_aggregate FOR SELECT TO app_tenant
  USING (
    panel_aggregate.tenant_count >= 5 AND panel_aggregate.max_tenant_share <= 0.30
    AND EXISTS (
      SELECT 1 FROM market.consent_authority a
       WHERE a.provider_tenant_id = core.current_tenant() AND a.provider = panel_aggregate.provider
    )
  );
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON register.panel_aggregate FROM app_tenant;

-- ops.audit_chain_head — ops.link_audit_event (SECURITY INVOKER) locks, inserts and moves
-- the head of the chain it appends to as the invoking role (0015's grants). A tenant's
-- audit_event is always on its own chain (audit_event tenant_rw), so its head is the only
-- one it needs; app_index's window is the platform chain.
DROP POLICY IF EXISTS chain_rw ON ops.audit_chain_head;
CREATE POLICY chain_rw ON ops.audit_chain_head TO app_tenant
  USING (chain_key = core.current_tenant())
  WITH CHECK (chain_key = core.current_tenant());
DROP POLICY IF EXISTS index_chain ON ops.audit_chain_head;
CREATE POLICY index_chain ON ops.audit_chain_head TO app_index
  USING (chain_key = core.zero_uuid())
  WITH CHECK (chain_key = core.zero_uuid());

-- ── (c) · staff-only ───────────────────────────────────────────────────────────────────
REVOKE ALL ON
  core.waitlist_entry,
  compliance.concentration_snapshot, compliance.tm_alert, compliance.tm_tuning_log,
  desk.deal_stage_event, desk.playbook_step, desk.provider_contact,
  market.mode_evaluation, register.renewal_observation,
  ops.four_eyes_action, ops.halt, ops.internal_alert, ops.job, ops.job_run,
  ops.rate_limit_bucket, ops.reconciliation_run, ops.schema_migration
FROM app_tenant;

-- The index administrator's row-scoped windows on ops (RLS enabled in the loop above).
-- Each filter is the one lib/queries/index/read.ts, lib/actions/index/*.ts and
-- lib/jobs/index.ts already apply, so no index page loses a row it renders.
DROP POLICY IF EXISTS index_r ON ops.four_eyes_action;
CREATE POLICY index_r ON ops.four_eyes_action FOR SELECT TO app_index
  USING (kind = 'index_override');
DROP POLICY IF EXISTS index_i ON ops.four_eyes_action;
CREATE POLICY index_i ON ops.four_eyes_action FOR INSERT TO app_index
  WITH CHECK (kind = 'index_override');
DROP POLICY IF EXISTS index_w ON ops.four_eyes_action;
CREATE POLICY index_w ON ops.four_eyes_action FOR UPDATE TO app_index
  USING (kind = 'index_override') WITH CHECK (kind = 'index_override');

DROP POLICY IF EXISTS index_r ON ops.halt;
CREATE POLICY index_r ON ops.halt FOR SELECT TO app_index
  USING (scope IN ('index_publication', 'all'));

DROP POLICY IF EXISTS index_r ON ops.internal_alert;
CREATE POLICY index_r ON ops.internal_alert FOR SELECT TO app_index
  USING (subject_ref LIKE 'index%');
DROP POLICY IF EXISTS index_i ON ops.internal_alert;
CREATE POLICY index_i ON ops.internal_alert FOR INSERT TO app_index
  WITH CHECK (subject_ref LIKE 'index%');
DROP POLICY IF EXISTS index_w ON ops.internal_alert;
CREATE POLICY index_w ON ops.internal_alert FOR UPDATE TO app_index
  USING (subject_ref LIKE 'index%') WITH CHECK (subject_ref LIKE 'index%');

DO $$
DECLARE
  t text;
  kinds constant text := $k$(kind::text IN ('index_recompute', 'three_flagged_days', 'delist_20bd', 'quarterly_review', 'audit_verify'))$k$;
BEGIN
  FOREACH t IN ARRAY ARRAY['ops.job', 'ops.job_run'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS index_r ON %s', t);
    EXECUTE format('CREATE POLICY index_r ON %s FOR SELECT TO app_index USING %s', t, kinds);
    EXECUTE format('DROP POLICY IF EXISTS index_i ON %s', t);
    EXECUTE format('CREATE POLICY index_i ON %s FOR INSERT TO app_index WITH CHECK %s', t, kinds);
    EXECUTE format('DROP POLICY IF EXISTS index_w ON %s', t);
    EXECUTE format('CREATE POLICY index_w ON %s FOR UPDATE TO app_index USING %s WITH CHECK %s', t, kinds, kinds);
  END LOOP;
END $$;

-- ── (v) · views that ran as their owner ────────────────────────────────────────────────
-- Owned by app_migrator, whose migrator_all policy sees every row, and filtered on nothing
-- tenant-shaped. As the invoker, each one inherits the RLS of the table under it: a tenant
-- sees its own usage lines / lease verdicts / quotes, staff and the regulator see all.
-- (No later migration replaces these views; a CREATE OR REPLACE would reset the option,
-- and tests/db/tenant-read-perimeter.test.ts would name it.)
ALTER VIEW register.usage_line_current SET (security_invoker = true);
ALTER VIEW register.lease_assessment_reviewed SET (security_invoker = true);
ALTER VIEW market.quote_revealed SET (security_invoker = true);
