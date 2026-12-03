/* The tenant read perimeter (0020_tenant_read_perimeter.sql, 0021_tenant_perimeter_followups.sql).

   The defect this pins: 0012 granted app_tenant — every customer and provider session —
   SELECT on every table in its schemas (and INSERT/UPDATE/DELETE on five of them), and 0013
   put RLS only on the tables that carry a tenant_id. A customer could read every
   organisation's fee invoices, payment events, journal lines, halts, four-eyes requests and
   waitlist emails, rewrite the lifecycle matrix and the consent authority register, and — 0021
   — set its own core.tenant.org_type to `regulator_readonly`.

   Everything here is enumerated from pg_catalog over the migrated template, so a relation
   added later without a decision fails the first describe block:

     1  CLASSIFICATION  every relation app_tenant can touch is exactly one of
          tenant       a base table with tenant_id (core.tenant: id) under FORCE RLS with an
                       app_tenant policy — 0013/0017;
          reference    REFERENCE below, one line of reason each: readable, never writable;
          party        PARTY below: FORCE RLS, a tenant reads a row only as a party to it;
          tenant view  TENANT_VIEW below: security_invoker, or filtered on current_tenant();
        and everything else is staff-only: a tenant SELECT is 42501. app_index outside the
        `index` schema holds exactly INDEX_WINDOWS (the barrier grants, ADR-10). No
        SECURITY DEFINER function is executable beyond DEFINER_EXECUTE.
     2  ROWS  two worlds, A and B, each a full transfer (seller, buyer, provider org, listing,
        slice, consent, settlement, fees, ledger, events, alerts, reports, audit, usage, lease,
        quotes, evidence) plus staff-only rows. Every relation a tenant can read is scanned as
        each of world A's three organisations: not one row id of world B comes back — and the
        symmetric scan for B. Within a world, a party reads its own side only.
     3  LEGITIMATE PATHS  the tenant writes 0020 kept (the listing move and its state event,
        alert delivery, report access, the audit chain — the attestation poll left for the
        broker in 0031) still work for the own row and fail for the other world's; ops.now()
        works for every runtime role; the index administrator's row-scoped windows admit its
        rows and no others. */
import { beforeAll, describe, expect, it } from 'vitest'
import { auditGenesis, testDatabase, type Sql } from '../helpers/db'
import { makeCommitment, makeInstrumentRule, makeListing, makeSlice, makeTenant, makeUser, type TenantRow } from '../helpers/factories'

const db = testDatabase('tenant_read_perimeter')

const SYSTEM_SCHEMAS = ['pg_catalog', 'information_schema', 'pg_toast']

/** (a) reference — platform data every tenant reads and no tenant writes. */
const REFERENCE: Record<string, string> = {
  'core.org_role': 'ADR-09 role catalogue; carries no organisation data',
  'core.subscription_tier_spec': '06 §1 published tier floors (0014)',
  'market.fee_schedule': '20 §6 published fee engines; the seller wizard and withdraw fee read it',
  'market.instrument_rule': '20 §5 class rules; every market page and guard_listing read it',
  'market.listing_transition': 'ADR-01 matrix; guard_listing_transition reads it as the invoker',
  'market.slice_transition': 'ADR-01 matrix; guard_slice_transition reads it as the invoker',
  'market.consent_authority': '19 §5 register; column SELECT without email / provider_user_id / channel evidence (0020)',
  'register.fx_rate': 'public FX reference on tenant ingest and commitment paths',
  'register.instrument_list_rate': 'published list rates',
  'register.model_grade_map': 'static dTok grade map read at ingest',
  'register.alert_rule': 'PRD §2.8 alert catalogue (/register/alerts)',
  'ops.clock_override': 'ADR-17: ops.now() reads it in every role',
  'ops.feature_flag': 'non-secret platform switches (1000)',
  'market.v_weekly_activity': 'executed-slice COUNTS per week per provider, owner-run over the staff-only matview — no party, rate, currency or tenant_id (0042)',
  'ops.matview_refresh': 'when the nightly refresh last materialised each relation; one timestamp per relation name, no organisation data (0042)',
  'market.v_weekly_value': 'executed-slice counts and face value per week × provider × currency, the value only where ≥ 5 distinct sellers and none above 30 % (the house k, 0020), else NULL and withheld; owner-run over the staff-only matview — no party, rate or tenant_id (0043)',
  'index.v_series_history': 'published days, owner-run: every day to a licensed organisation and to a person of a verified customer organisation (0707, founder answer 1), the latest and latest unflagged day of each series to every other session (0706, CHARTS-SPEC M-1) — no party, percentile or input row',
  'index.published_revision': 'the restatement feed — public (0702)',
  // Appended by lane CA (J28: append-only).
  'index.v_licensed_history': 'the history API door, owner-run over v_series_history: every published day to a licensed organisation, nothing to any other session, a verified customer included (0707, Q-F7) — no party, percentile or input row',
}

/** The one reference relation a tenant reads by column, and the columns it may not read. */
const CONSENT_AUTHORITY_HIDDEN = ['email', 'provider_user_id', 'channel_evidence_document_id']

/** (b) party — a row is readable only by a party to it. */
const PARTY: Record<string, string> = {
  'market.fee_invoice': '20 §6 invoiced to one party (party_tenant_id)',
  'market.payment_event': 'Invariant 2 money events of one settlement: its seller or buyer',
  'market.fee_waiver': '20 §6 waiver of an assessment: its seller or buyer',
  'ledger.journal_line': "05 §4.4 a line on the organisation's own account",
  'ledger.journal_entry': '05 §4.4 an entry with a line on an own account',
  'market.listing_state_event': "the listing seller's timeline; the seller's own moves insert it",
  'market.slice_state_event': 'the slice seller or buyer; slice moves are the broker’s (app_staff)',
  'market.attestation_poll': "the listing seller's polls; the broker inserts them (08 §2.5, 19 §2; 0031)",
  'market.sla_breach': "20 §3 clocks: the subject's parties, or the provider whose authority the request names",
  'market.carve_out_proposal': '19 §3 Phase B: the proposing provider org (0801)',
  'register.alert_delivery': "PRD §2.8: the alert's tenant; the alerts job inserts as it",
  'register.report_access': "05 §2.9 access log: the report's tenant; /r/[id] inserts as it",
  'register.panel_aggregate': 'PRD §6 / 19 §4 rung 1: the provider org of that kind, inside the k-anonymity bound',
  'ops.audit_chain_head': 'ADR-05: the own chain; link_audit_event moves it as the invoker',
  // Appended by W2-L8 (J28: append-only). Buyer-only: the seller reads none of it (0606 §7).
  'market.buyer_confirmation': "founder decision 4: the buyer's confirmation of a Mode 1 price and units — its buyer only (party_rw); the seller learns only a pending one's date, through market.buyer_confirmation_due",
}

/** (v) tenant views. */
const TENANT_VIEW: Record<string, string> = {
  'register.usage_line_current': 'security_invoker (0020): the tenant pages expect usage_line RLS',
  'register.lease_assessment_reviewed': 'security_invoker (0020): Invariant 18 export',
  'market.quote_revealed': 'security_invoker (0020): sealed quotes after the deadline (20 §4)',
  'register.v_committed_position': 'matview wrapper filtered on core.current_tenant() (0014)',
  'register.v_consumption_path': 'matview wrapper filtered on core.current_tenant() (0014)',
  'register.v_effective_price': 'matview wrapper filtered on core.current_tenant() (0014)',
  'register.v_stranding': 'matview wrapper filtered on core.current_tenant() (0014)',
  'market.v_provider_consent_request': "security_barrier, filtered to the session's provider tenant (0016)",
  'market.v_provider_slice': "security_barrier, filtered to the session's provider tenant (0016)",
  // Appended by L-PROVIDER (Round 4 · Part 2, debt #88; J28: append-only).
  'market.v_provider_delivery_ref': "security_barrier, filtered to the session's provider tenant: the buyer's one live account reference with that provider, for a consented slice it is delivering (0804)",
}

/** Views that carry no row id; their tenant_id column is the key the scan checks. */
const VIEW_KEY: Record<string, string> = {
  'market.v_provider_consent_request': 'consent_request_id',
  'market.v_provider_slice': 'slice_id',
  // Appended by L-PROVIDER (0804; J28: append-only).
  'market.v_provider_delivery_ref': 'slice_id',
}

/** (c) staff-only — 0020's decisions plus the desk/matview relations never granted. */
const STAFF_ONLY: Record<string, string> = {
  'core.waitlist_entry': "applicants' emails; sign-up and approval run as app_staff",
  'compliance.concentration_snapshot': '08 §2.3 concentration monitoring names subjects',
  'compliance.tm_alert': 'transaction-monitoring alerts name subject tenants',
  'compliance.tm_tuning_log': 'TM rule tuning',
  'compliance.sanctions_screen': "08 §2.1 the screen's result is never the screened party's to read — tipping off (0904)",
  'compliance.kyb_ubo': '08 §2.1 each owner row points at its screen; the applicant counts its owners as staff (0904)',
  'desk.deal_stage_event': 'desk pipeline history (/desk is staff)',
  'desk.playbook_step': '09 §6(c) desk runbook',
  'desk.provider_contact': "the desk's provider relationships",
  'desk.provider_record': 'provider-level desk ledger (0300)',
  'desk.offer_ladder_entry': 'provider-level desk ledger (0300)',
  'desk.manual_metric': 'Friday dashboard inputs (0301)',
  'desk.mv_pipeline': 'desk pipeline matview',
  'market.mode_evaluation': '20 §4 venue mode statistics, job-internal',
  'market.mv_market_five': 'cross-tenant market dashboard matview',
  'market.mv_weekly_dashboard': 'cross-tenant weekly dashboard matview',
  'market.mv_weekly_value': 'cross-tenant weekly value matview: unwithheld face value and the k diagnostics (0043)',
  'market.v_slice_for_index': "the index barrier view (app_index's)",
  'market.v_expired_quote_for_index': "the index barrier view (app_index's)",
  'register.renewal_observation': 'provider renewal metric, desk-owned',
  'register.mv_committed_position': 'matview; tenants read the v_ wrapper',
  'register.mv_consumption_path': 'matview; tenants read the v_ wrapper',
  'register.mv_effective_price': 'matview; tenants read the v_ wrapper',
  'register.mv_stranding': 'matview; tenants read the v_ wrapper',
  'ops.four_eyes_action': "customers' payout-change requests",
  'ops.halt': 'seller halts name tenants',
  'ops.internal_alert': 'the internal pager',
  'ops.job': 'the job queue',
  'ops.job_run': 'job history',
  'ops.rate_limit_bucket': 'sign-in / report-link lockout buckets keyed on addresses',
  'ops.reconciliation_run': 'Invariant 22 breaks name counterparties',
  'ops.schema_migration': "the migrator's own ledger",
  // Not staff-readable either: held out of app_tenant AND app_staff since 0705 (SEC-044, CHARTS-SPEC F-1).
  'index.published_series_point': 'nearest-rank p10/p90 beside every point are the cheapest and dearest prints at n = 5; app_index and app_regulator only (0705); tenants read index.v_series_history',
  // Held out of app_tenant AND app_staff since 0706 (CHARTS-SPEC F-2): every published day, unlicensed.
  'index.v_public_headline': 'every published day to any session — history is a licensed feed (05 §5); app_index and app_regulator only (0706); tenants read index.v_series_history',
  // Appended by W2-L1 (J28: append-only).
  'core.v_member_authority': "who can sign or buy for every customer, names by user id (0101); staff and regulator only — a tenant's 'who acts' sentence is read staff-shaped with its own tenant filter first",
}

/** app_index outside `index`: the barrier grants, exactly (privilege letters: S I U u=column-UPDATE D). */
const INDEX_WINDOWS: Record<string, { privs: string; reason: string }> = {
  'core.tenant': { privs: 's', reason: '0012 org names for the contributor register (index_r); 0030 four columns only: id, display_name, org_type, kyb_tier' },
  'core.document': { privs: 'SI', reason: "0701/0702/0021 its own index.* documents and an evidence pack's" },
  'core.trading_prohibition_record': { privs: 'S', reason: '0703 records of benchmark_admin seats only' },
  'market.evidence_pack': { privs: 'S', reason: 'ADR-10 the evidence pack' },
  'market.v_slice_for_index': { privs: 'S', reason: 'ADR-10 the barrier view' },
  'market.v_expired_quote_for_index': { privs: 'S', reason: '20 §4 expired quotes become venue_quote' },
  'ops.audit_event': { privs: 'SI', reason: '0012 barrier_read / print.enter; 0052 its own index chains (index_r/index_i/index_chain)' },
  'ops.audit_chain_head': { privs: 'SIU', reason: '0015 index_chain; 0052 its own index chains only (index_r/index_i/index_chain), no longer the platform head' },
  'ops.clock_override': { privs: 'S', reason: '0704 ops.now()' },
  'ops.feature_flag': { privs: 'S', reason: '1000 platform switches' },
  'ops.idempotency_key': { privs: 'SIU', reason: '0701 Invariant 23 (no app_index policy: zero rows)' },
  'ops.four_eyes_action': { privs: 'SIu', reason: '0702/0020 index_override only' },
  'ops.halt': { privs: 'S', reason: '0702/0020 index_publication and all only' },
  'ops.internal_alert': { privs: 'SIu', reason: "0701/0020 subject_ref 'index%' only" },
  'ops.job': { privs: 'SIU', reason: '0701/0020 index job kinds only' },
  'ops.job_run': { privs: 'SIU', reason: '0701/0020 index job kinds only' },
}

/** SECURITY DEFINER functions and who may call them. PUBLIC may call none. */
const DEFINER_EXECUTE: Record<string, { tenant: boolean; index: boolean }> = {
  'market.print(uuid)': { tenant: false, index: true },
  'market.is_evidence_document(uuid)': { tenant: false, index: true },
  // 0604 §8 (SECURITY-R1 fix round): the index returns a rejected evidence pack to the desk,
  // keeping its seal in market.evidence_pack_seal — the one write it makes on the market side.
  'market.return_evidence_pack(uuid)': { tenant: false, index: true },
  'register.record_observed_bilateral(uuid)': { tenant: true, index: false },
  'register.member_name(uuid)': { tenant: true, index: false },
  // 0210 (Round 4 · Part 3 · L6): the ingest job's one door to file the FX rate of record from a published observation; app_staff only.
  'register.fx_file_rate(uuid, date, text, text)': { tenant: false, index: false },
  // 0100, the membership perimeter: trigger functions only, called by no role — a trigger
  // fires without EXECUTE. DEFINER because app_auth holds no USAGE on schema core (ADR-10).
  'auth.assert_role_fits_org()': { tenant: false, index: false },
  'auth.assert_barrier_membership()': { tenant: false, index: false },
  // 0706 (CHARTS-SPEC M-1): one boolean — does the CALLER's organisation hold a history licence —
  // for index.v_series_history's row predicate. Every runtime role runs that view, so every runtime
  // role may call it; it returns no licence row, and for a session with no tenant it is false.
  'index.history_licensed()': { tenant: true, index: true },
  // 0707 (founder answer 1, lane CA): one boolean — is the CALLER's organisation a customer at KYB
  // T1 or higher, not suspended — for index.history_visible(). Every runtime role runs the view.
  'index.history_verified_customer()': { tenant: true, index: true },
  // 1004 (Round 3 · Stage 4, lane C): the intake hold for a print whose listing's commitment was
  // checked automatically ('auto') — a trigger function, called by no role. And its release when
  // that commitment is later verified, run by the listing_advance job as app_index only.
  'index.hold_unchecked_commitment_print()': { tenant: false, index: false },
  'index.release_commitment_holds()': { tenant: false, index: true },
  // 1006 (Round 3 · Stage 10, lane C): the landing beacon's counter write — app_staff only (the
  // signed-out handler runs asStaff(null)); never a tenant's or the index's.
  'ops.landing_count(text, text)': { tenant: false, index: false },
  // 1302 (Round 4 · Part 3 · Stage A, lane L7): the secret store's doors — app_staff only, never a tenant's.
  'ops.secret_write(text, text, text, bytea, bytea, bytea, bytea)': { tenant: false, index: false },
  'ops.secret_read(text)': { tenant: false, index: false },
  'ops.secret_exists(text)': { tenant: false, index: false },
  'ops.secret_revoke(text)': { tenant: false, index: false },
  // 1303 (lane L7): the chunked upload's doors — a tenant's own, bound to the session's tenant and person.
  'ops.upload_open(text, bigint, text)': { tenant: true, index: false },
  'ops.upload_part_put(uuid, integer, text, text, integer)': { tenant: true, index: false },
  'ops.upload_consume(uuid, text)': { tenant: true, index: false },
  // 0053 (lane L5): the first-party e-signature's doors — staff-shaped create/sign/decline, never a tenant's; and the
  // tenant's one window on its envelopes (its own person named, or over its own organisation's document).
  'core.esign_create(uuid, text, text, text, jsonb)': { tenant: false, index: false },
  'core.esign_sign(uuid, uuid, text, uuid, inet, text, text, text, text, text, timestamp with time zone, bigint)': { tenant: false, index: false },
  'core.esign_decline(uuid, text)': { tenant: false, index: false },
  'core.esign_envelopes_visible(uuid[], text[], boolean)': { tenant: true, index: false },
  'core.esign_signer_erase(uuid)': { tenant: false, index: false },
  // 0212 (lane L5): is a probe receipt on file — app_login (the mock attestation) and app_staff only.
  'register.probe_receipt_on_file(text)': { tenant: false, index: false },
  // 0611 (lane L9): the fee invoices' doors — the issuer's answer, recorded by the invoice_issue job as staff.
  'market.fee_invoice_record(uuid, text, jsonb)': { tenant: false, index: false },
  'desk.fee_invoice_record(uuid, text, jsonb)': { tenant: false, index: false },
  // 1019 (Round 4 · Part 3 · Stage A, lane L8): the runtime without the migrator — app_staff only, never a tenant's.
  'ops.refresh_all()': { tenant: false, index: false },
  'ops.retention_purge(jsonb)': { tenant: false, index: false },
  'ops.migration_head()': { tenant: false, index: false },
  // 0605 (LP-6): the two "may this party trade?" guards answer with the owner's rights once 0907
  // narrows the case tables — yes or no, never why. A seller's g_listed and a buyer's slice run
  // them in a tenant session.
  'market.party_trading_blocked(uuid)': { tenant: true, index: false },
  'market.seller_is_suspended(uuid)': { tenant: true, index: false },
  // 0907 (LP-6): staff-only doors onto the case tables — a shared owner, the open TM alert's id,
  // the overview's counts. Never a tenant's: each would be an oracle about another organisation.
  'compliance.ubo_overlap(uuid, uuid)': { tenant: false, index: false },
  'compliance.open_alert_id(text, uuid, text, text)': { tenant: false, index: false },
  'compliance.case_queue_counts()': { tenant: false, index: false },
  // 0101 (W2-L1, F1): a trigger function only, called by no role — a seat holding a live
  // authority grant is not changed or removed. DEFINER because app_auth holds no USAGE on core.
  'auth.refuse_seat_change_with_live_grant()': { tenant: false, index: false },
  // 0105 (W2-L1, D13): a trigger function only — a personal account has one seat and no invitation.
  'auth.assert_personal_seat()': { tenant: false, index: false },
  // 0606 (W2-L8, founder decision 4): the due instant of a PENDING buyer confirmation, to a party of
  // its slice only — the seller's transfer sheet reads its next step's date through it; never who,
  // why or the terms.
  'market.buyer_confirmation_due(uuid)': { tenant: true, index: false },
  // Appended by W2-L6 (J28: append-only). 0204: compliance's door to the one observed_bilateral
  // reference of a commitment it verified by a terms check (EXECUTE app_staff; a desk caller meets
  // its first check), and the trigger that supersedes an open terms check when a term moves.
  'register.record_observed_bilateral_assisted(uuid)': { tenant: false, index: false },
  'register.supersede_verification_requests()': { tenant: false, index: false },
  // W2-L7 (0049, 0908; J25, J30, J31): the only writers of a person's identity (staff-shaped
  // onboarding doors that check the session's person owns the personal account), the two
  // booleans a tenant asks about ITSELF (another tenant's id answers false), and two trigger
  // functions called by no role. Appended (J28).
  'core.save_personal_identity(uuid, text, date, character, character, text, text, text, text, uuid)': { tenant: false, index: false },
  'core.declare_own_account(uuid, text, uuid)': { tenant: false, index: false },
  'core.personal_details_complete(uuid)': { tenant: true, index: false },
  'core.personal_identity_complete(uuid)': { tenant: true, index: false },
  'compliance.flag_duplicate_identity()': { tenant: false, index: false },
  'compliance.refuse_duplicate_clear()': { tenant: false, index: false },
  // Appended by SEC2-L2 (J28). 0106: the officer-seat rule and the authority review — trigger
  // functions called by no role — and the one boolean a verifier's tenant session asks about its
  // OWN organisation's person (another tenant's id answers false).
  'auth.assert_officer_by_owner()': { tenant: false, index: false },
  'core.open_authority_review()': { tenant: false, index: false },
  'core.authority_confirmed(uuid, uuid)': { tenant: true, index: false },
  // Appended by SEC2-L3 (J28). 0205: a rename supersedes the open terms checks — a trigger function
  // called by no role. 0207: the digest job's read of its own organisation's switches, to the
  // organisation's engine run only (a person's session is refused inside).
  'register.supersede_terms_checks_on_rename()': { tenant: false, index: false },
  'register.digest_preferences_of(uuid)': { tenant: true, index: false },
  // Appended by the SEC2 hand-off commit (B1-I; J28) for two lanes that left them. 0910 (SEC2-L4,
  // SEC2-008): the red ladder's AFTER INSERT trigger on the screen attempts — called by no role.
  // 0050 (SEC2-L1, SEC2-010): the compliance-only alert and staff-chain row a registration
  // collision raises at profile save — staff-shaped, never a tenant's (it would be an oracle
  // about another organisation's number).
  'compliance.red_ladder_step()': { tenant: false, index: false },
  'core.note_registration_collision(uuid)': { tenant: false, index: false },
  // Appended by round 3 · L3 (J28). 1203: the mock provider's record of an unarmed commitment,
  // for the mock attestation on the bare app_login connection only — no tenant, no index.
  'mock.provider_commitment(text, date)': { tenant: false, index: false },
  // Appended by Round 4 · Part 2 · L-AUTHORITY (J28). 0113 §1: "is this person's authority still
  // waiting for compliance?" — asked by sellAction and buyAction and by the two trigger backstops
  // (listing → listed, slice insert); a tenant session asks about its OWN organisation only
  // (another organisation's id answers false, as 0106 §3). Never the index.
  'core.authority_review_pending(uuid, uuid)': { tenant: true, index: false },
  // Appended for L-ADMIN-SEC (J28; the row 0052's header names). 0052 §1: is this chain an index
  // administrator's? The row predicate of app_index's window and of staff_no_index_chain —
  // EXECUTE app_staff and app_index, never a tenant.
  'ops.is_index_chain(uuid)': { tenant: false, index: true },
  // Appended by Round 4 · Part 2 · L-TRANSFERS (J28). 0609 §2: does a standing carve-out cover a
  // slice? The consent_instrument trigger asks it in the broker's insert — never a tenant, never the index.
  'market.carve_out_covers(uuid, uuid)': { tenant: false, index: false },
  // Appended by Round 4 · Part 2 · L-EMAIL (J28). 0110 (debt #60): the staff email barrier's doors —
  // EXECUTE app_staff only, never a tenant (which holds no USAGE on auth) or the index.
  'auth.email_for_mail(uuid)': { tenant: false, index: false },
  'auth.email_reveal(uuid)': { tenant: false, index: false },
  'auth.seat_email(uuid, uuid)': { tenant: false, index: false },
  'auth.user_id_by_email(text)': { tenant: false, index: false },
}

type Relation = {
  qualified: string
  schema: string
  kind: string
  has_tenant: boolean
  columns: string[]
  rls: boolean
  forced: boolean
  invoker: boolean
  filters_tenant: boolean
  tenant_policy: boolean
  t_select: boolean
  t_any: boolean
  t_write: boolean
  i_privs: string
  reg_write: boolean
}

let relations: Relation[] = []

async function catalog(sql: Sql): Promise<Relation[]> {
  return sql<Relation[]>`
    SELECT n.nspname || '.' || c.relname AS qualified,
           n.nspname AS schema,
           c.relkind::text AS kind,
           EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'tenant_id' AND NOT a.attisdropped) AS has_tenant,
           coalesce((SELECT array_agg(a.attname::text ORDER BY a.attnum) FROM pg_attribute a
                      WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped), '{}') AS columns,
           c.relrowsecurity AS rls,
           c.relforcerowsecurity AS forced,
           coalesce('security_invoker=true' = ANY (c.reloptions), false) AS invoker,
           (c.relkind = 'v' AND pg_get_viewdef(c.oid) LIKE '%current_tenant()%') AS filters_tenant,
           EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid AND 'app_tenant'::regrole::oid = ANY (p.polroles)) AS tenant_policy,
           has_table_privilege('app_tenant', c.oid, 'SELECT') AS t_select,
           (has_table_privilege('app_tenant', c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
             OR has_any_column_privilege('app_tenant', c.oid, 'SELECT, INSERT, UPDATE, REFERENCES')) AS t_any,
           (has_table_privilege('app_tenant', c.oid, 'INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
             OR has_any_column_privilege('app_tenant', c.oid, 'INSERT, UPDATE, REFERENCES')) AS t_write,
           concat_ws('',
             CASE WHEN has_table_privilege('app_index', c.oid, 'SELECT') THEN 'S' WHEN has_any_column_privilege('app_index', c.oid, 'SELECT') THEN 's' END,
             CASE WHEN has_table_privilege('app_index', c.oid, 'INSERT') THEN 'I' END,
             CASE WHEN has_table_privilege('app_index', c.oid, 'UPDATE') THEN 'U' WHEN has_any_column_privilege('app_index', c.oid, 'UPDATE') THEN 'u' END,
             CASE WHEN has_table_privilege('app_index', c.oid, 'DELETE') THEN 'D' END,
             CASE WHEN has_table_privilege('app_index', c.oid, 'TRUNCATE, REFERENCES, TRIGGER') THEN 'X' END) AS i_privs,
           (has_table_privilege('app_regulator', c.oid, 'INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
             OR has_any_column_privilege('app_regulator', c.oid, 'INSERT, UPDATE, REFERENCES')) AS reg_write
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE c.relkind IN ('r', 'p', 'v', 'm', 'f')
       AND n.nspname <> ALL (${SYSTEM_SCHEMAS})
     ORDER BY 1
  `
}

const quote = (qualified: string) =>
  qualified
    .split('.')
    .map((p) => `"${p.replace(/"/g, '""')}"`)
    .join('.')

/** The SQLSTATE a statement fails with, or null when it succeeds. */
async function stateOf(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    return (e as { code?: string }).code ?? 'no-sqlstate'
  }
}

type World = {
  label: 'A' | 'B'
  seller: TenantRow
  buyer: TenantRow
  provider: TenantRow
  providerKind: string
  /** A user of this world — the actor an `app_staff` session carries in the 0031 paths. */
  user: string
  listing: string
  intakeListing: string
  slice: string
  authority: string
  consentRequest: string
  alert: string
  reportRun: string
  auditHead: string
  /** Every uuid this world created, for the cross-world scan. */
  ids: Set<string>
  row: Record<string, string>
}

let A: World
let B: World
let staffUser: string
let indexDoc: string
let platformDoc: string

async function buildWorld(label: 'A' | 'B', instrument: string, providerKind: string): Promise<World> {
  const seller = await makeTenant(db, { kybTier: 'T2', name: `Seller ${label}` })
  const buyer = await makeTenant(db, { kybTier: 'T2', name: `Buyer ${label}` })
  const provider = await makeTenant(db, { orgType: 'provider', name: `Provider ${label}` })
  const commitment = await makeCommitment(db, seller.id)
  const rule = await makeInstrumentRule(db, { instrument })
  const listing = await makeListing(db, seller.id, commitment, rule, { state: 'listed' })
  const intakeListing = await makeListing(db, seller.id, await makeCommitment(db, seller.id), rule, { state: 'intake' })
  const slice = await makeSlice(db, listing, seller.id, buyer.id, { state: 'executed' })
  const user = await makeUser(db)

  const [au] = await db.migrator<{ id: string }[]>`
    INSERT INTO market.consent_authority (provider, instrument, provider_tenant_id, person_name, email, channel_established_independently, verified_at, provider_user_id)
    VALUES (${providerKind}::register.provider_kind, ${instrument}::market.instrument_kind, ${provider.id}, ${`Authority ${label}`},
            ${`authority-${label.toLowerCase()}@example.com`}, true, ops.now(), ${user})
    RETURNING id`

  // Everything below the factories goes in as the superuser with triggers (and so FK and
  // chain checks) off: the rows only have to be coherent enough for the policies to judge.
  const row = await db.admin.begin(async (tx) => {
    await tx.unsafe('SET LOCAL session_replication_role = replica')
    const one = async (q: Promise<{ id: string }[]>) => (await q)[0].id
    const hex = (c: string) => c.repeat(64)
    const r: Record<string, string> = {}
    const doc = (kind: string, tenant: string | null) =>
      one(tx`INSERT INTO core.document (tenant_id, kind, storage_key, sha256) VALUES (${tenant}, ${kind}, ${`blob/${label}/${kind}`}, ${hex('a')}) RETURNING id`)

    r.docSchedule = await doc('seller_slice_schedule', seller.id)
    r.docConsent = await doc('consent_instrument', seller.id)
    r.docExecution = await doc('execution_confirmation', seller.id)
    r.docBaseline = await doc('desk_baseline', seller.id)
    r.consentRequest = await one(tx`
      INSERT INTO market.consent_request (tenant_id, listing_id, slice_id, authority_id, channel, state)
      VALUES (${seller.id}, ${listing}, ${slice}, ${au.id}, 'email', 'consented') RETURNING id`)
    r.consentInstrument = await one(tx`
      INSERT INTO market.consent_instrument (tenant_id, listing_id, slice_id, consent_request_id, signed_by_authority_id, document_id)
      VALUES (${seller.id}, ${listing}, ${slice}, ${r.consentRequest}, ${au.id}, ${r.docConsent}) RETURNING id`)
    r.execution = await one(tx`
      INSERT INTO market.execution_confirmation (tenant_id, listing_id, slice_id, confirmed_by_authority_id, op_provisioned, op_billing_reattributed,
                                                 op_obligation_netted, buyer_provider_tenant_ref, document_id)
      VALUES (${seller.id}, ${listing}, ${slice}, ${au.id}, true, true, true, ${`sub-${label}`}, ${r.docExecution}) RETURNING id`)
    r.settlement = await one(tx`
      INSERT INTO market.settlement (tenant_id, buyer_tenant_id, listing_id, slice_id, transfer_amount, currency, payer_tenant_id, payee_tenant_id, funds_collected_at)
      VALUES (${seller.id}, ${buyer.id}, ${listing}, ${slice}, 100, 'USD', ${buyer.id}, ${seller.id}, ops.now()) RETURNING id`)
    r.paymentEvent = await one(tx`
      INSERT INTO market.payment_event (settlement_id, kind, amount, currency, idempotency_key)
      VALUES (${r.settlement}, 'collect', 100, 'USD', ${`perimeter-${label}`}) RETURNING id`)
    r.feeSchedule = await one(tx`
      INSERT INTO market.fee_schedule (code, effective_from) VALUES (${`perimeter-${label}`}, ops.now()) RETURNING id`)
    r.feeAssessment = await one(tx`
      INSERT INTO market.fee_assessment (tenant_id, buyer_tenant_id, listing_id, slice_id, schedule_id, base_face_value, base_currency, seller_fee, buyer_fee, provider_share, invoice_currency)
      VALUES (${seller.id}, ${buyer.id}, ${listing}, ${slice}, ${r.feeSchedule}, 100, 'USD', 1, 1, 0, 'USD') RETURNING id`)
    r.invoiceSeller = await one(tx`
      INSERT INTO market.fee_invoice (fee_assessment_id, party_tenant_id, side, amount, currency) VALUES (${r.feeAssessment}, ${seller.id}, 'seller', 1, 'USD') RETURNING id`)
    r.invoiceBuyer = await one(tx`
      INSERT INTO market.fee_invoice (fee_assessment_id, party_tenant_id, side, amount, currency) VALUES (${r.feeAssessment}, ${buyer.id}, 'buyer', 1, 'USD') RETURNING id`)
    r.feeWaiver = await one(tx`
      INSERT INTO market.fee_waiver (fee_assessment_id, reason, would_have_been, currency, approved_by) VALUES (${r.feeAssessment}, 'launch_first_three', 1, 'USD', ${user}) RETURNING id`)
    r.accountSeller = await one(tx`INSERT INTO ledger.account (tenant_id, currency, account_type) VALUES (${seller.id}, 'USD', 'seller_payable') RETURNING id`)
    r.accountBuyer = await one(tx`INSERT INTO ledger.account (tenant_id, currency, account_type) VALUES (${buyer.id}, 'USD', 'buyer_receivable') RETURNING id`)
    r.journalEntry = await one(tx`INSERT INTO ledger.journal_entry (idempotency_key, currency, description) VALUES (${`perimeter-${label}`}, 'USD', 'collect') RETURNING id`)
    r.lineSeller = await one(tx`INSERT INTO ledger.journal_line (entry_id, account_id, credit, currency) VALUES (${r.journalEntry}, ${r.accountSeller}, 100, 'USD') RETURNING id`)
    r.lineBuyer = await one(tx`INSERT INTO ledger.journal_line (entry_id, account_id, debit, currency) VALUES (${r.journalEntry}, ${r.accountBuyer}, 100, 'USD') RETURNING id`)
    r.listingEvent = await one(tx`INSERT INTO market.listing_state_event (listing_id, from_state, to_state) VALUES (${listing}, 'consent_precheck', 'listed') RETURNING id`)
    r.sliceEvent = await one(tx`INSERT INTO market.slice_state_event (slice_id, from_state, to_state) VALUES (${slice}, 'consented', 'executed') RETURNING id`)
    r.poll = await one(tx`INSERT INTO market.attestation_poll (listing_id, strength, result) VALUES (${listing}, 'strong', 'ok') RETURNING id`)
    r.breachListing = await one(tx`INSERT INTO market.sla_breach (subject_type, subject_ref, sla, due_at) VALUES ('listing', ${listing}, 'attested', ops.now()) RETURNING id`)
    r.breachSlice = await one(tx`INSERT INTO market.sla_breach (subject_type, subject_ref, sla, due_at) VALUES ('slice', ${slice}, 'execution', ops.now()) RETURNING id`)
    r.breachRequest = await one(tx`INSERT INTO market.sla_breach (subject_type, subject_ref, sla, due_at) VALUES ('consent_request', ${r.consentRequest}, 'consent', ops.now()) RETURNING id`)
    r.alert = await one(tx`INSERT INTO register.alert (tenant_id, alert_type, bucket) VALUES (${seller.id}, 'strand_risk_opened', ${`b-${label}`}) RETURNING id`)
    r.alertDelivery = await one(tx`INSERT INTO register.alert_delivery (alert_id, channel, recipient) VALUES (${r.alert}, 'in_app', 'owner') RETURNING id`)
    r.reportRun = await one(tx`INSERT INTO register.report_run (tenant_id, kind, expires_at) VALUES (${seller.id}, 'scan', ops.now() + interval '14 days') RETURNING id`)
    r.reportAccess = await one(tx`INSERT INTO register.report_access (report_run_id, token_matched) VALUES (${r.reportRun}, true) RETURNING id`)
    r.panel = await one(tx`
      INSERT INTO register.panel_aggregate (provider, instrument, as_of, tenant_count, max_tenant_share)
      VALUES (${providerKind}::register.provider_kind, ${instrument}::market.instrument_kind, '2026-09-01', 5, 0.2) RETURNING id`)
    r.usageLine = await one(tx`
      INSERT INTO register.usage_line (tenant_id, source_id, source_line_id, occurred_on, provider, quantity, unit, cost, currency)
      VALUES (${seller.id}, 'perimeter', ${`line-${label}`}, '2026-09-01', 'azure_foundry', 1, 'token', 1, 'USD') RETURNING id`)
    r.lease = await one(tx`
      INSERT INTO register.lease_assessment (tenant_id, commitment_id, as_of, verdict, framework, rationale, reviewed_by, reviewed_at)
      VALUES (${seller.id}, ${commitment}, '2026-09-01', 'service', 'ifrs16', 'perimeter', ${user}, ops.now()) RETURNING id`)
    r.rfq = await one(tx`
      INSERT INTO market.rfq (tenant_id, instrument_rule_id, units, unit, deadline_at) VALUES (${buyer.id}, ${rule}, 10, 'PTU-month', ops.now() - interval '1 day') RETURNING id`)
    r.quote = await one(tx`
      INSERT INTO market.quote (tenant_id, rfq_id, listing_id, price_per_unit, currency, units, valid_until)
      VALUES (${seller.id}, ${r.rfq}, ${listing}, 50, 'USD', 10, ops.now() + interval '1 day') RETURNING id`)
    r.evidencePack = await one(tx`
      INSERT INTO market.evidence_pack (tenant_id, buyer_tenant_id, listing_id, slice_id, seller_schedule_document_id, consent_instrument_id, execution_confirmation_id, settlement_id)
      VALUES (${seller.id}, ${buyer.id}, ${listing}, ${slice}, ${r.docSchedule}, ${r.consentInstrument}, ${r.execution}, ${r.settlement}) RETURNING id`)
    r.carveOut = await one(tx`
      INSERT INTO market.carve_out_proposal (provider, instrument, class, proposed_by_tenant_id) VALUES (${providerKind}::register.provider_kind, ${instrument}::market.instrument_kind, 'standing', ${provider.id}) RETURNING id`)
    // Appended by W2-L8 (0606): the buyer's confirmation of this world's slice — its match id need
    // not exist (triggers, and so foreign keys, are off); the row only has to be the buyer's.
    r.buyerConfirmation = await one(tx`
      INSERT INTO market.buyer_confirmation (buyer_tenant_id, slice_id, match_id, price_per_unit, currency, units, unit, billing_moves, due_on, due_at)
      VALUES (${buyer.id}, ${slice}, gen_random_uuid(), 60, 'USD', 10, 'PTU-month', true, '2026-09-30', '2026-09-30T21:00:00Z') RETURNING id`)
    return r
  })

  // The audit chain through its own trigger (as the migrator), so the head is real.
  const genesis = await auditGenesis(db, seller.id)
  await db.migrator`INSERT INTO ops.audit_event (tenant_id, action, prev_hash, hash) VALUES (${seller.id}, 'perimeter.fixture', ${genesis}, ${(label === 'A' ? '1' : '2').repeat(64)})`

  const ids = new Set<string>([seller.id, buyer.id, provider.id, commitment, rule, listing, intakeListing, slice, au.id, ...Object.values(row)])
  return {
    label, seller, buyer, provider, providerKind, user, listing, intakeListing, slice, authority: au.id,
    consentRequest: row.consentRequest, alert: row.alert, reportRun: row.reportRun, auditHead: seller.id, ids, row,
  }
}


/** A payout account id for the four-eyes fixture row; the subject is a string, not an FK. */
const PERIMETER_PAYOUT_ACCOUNT = '0f0e0d0c-0b0a-4908-8706-050403020100'
beforeAll(async () => {
  relations = await catalog(db.migrator)
  A = await buildWorld('A', 'azure_ptu', 'azure_foundry')
  B = await buildWorld('B', 'openai_gc', 'openai')
  staffUser = await makeUser(db)
  await db.admin.begin(async (tx) => {
    await tx.unsafe('SET LOCAL session_replication_role = replica')
    indexDoc = (await tx<{ id: string }[]>`INSERT INTO core.document (tenant_id, kind, storage_key, sha256) VALUES (NULL, 'index.minutes', 'blob/index/minutes', ${'b'.repeat(64)}) RETURNING id`)[0].id
    platformDoc = (await tx<{ id: string }[]>`INSERT INTO core.document (tenant_id, kind, storage_key, sha256) VALUES (NULL, 'platform_notice', 'blob/platform', ${'c'.repeat(64)}) RETURNING id`)[0].id
    await tx`INSERT INTO ops.halt (scope, halted_by, trigger) VALUES ('settlement_run', ${staffUser}, 'perimeter'), ('index_publication', ${staffUser}, 'perimeter')`
    // A payout change is bound to one account and carries its values (0902
    // `four_eyes_payout_bound`); the retired `tenant:<id>` subject is refused by the CHECK,
    // which `session_replication_role = replica` does not switch off.
    await tx`INSERT INTO ops.four_eyes_action (kind, subject_ref, requested_by, payload)
             VALUES ('payout_destination_change', ${`payout_account:${PERIMETER_PAYOUT_ACCOUNT}`}, ${staffUser},
                     ${tx.json({ processor_ref: 'acct-perimeter-new', holder: 'Perimeter Seller', jurisdiction: 'US', from_ref: 'acct-perimeter' })}),
                    ('index_override', 'index:series', ${staffUser}, NULL)`
    await tx`INSERT INTO ops.internal_alert (severity, title, body, subject_ref) VALUES (2, 'tenant', 'x', ${`tenant:${A.seller.id}`}), (3, 'index', 'x', 'index:series')`
    await tx`INSERT INTO ops.job (kind) VALUES ('alerts'), ('index_recompute')`
    await tx`INSERT INTO ops.job_run (kind) VALUES ('alerts'), ('index_recompute')`
    await tx`INSERT INTO ops.reconciliation_run (kind, status, blocks_counterparty_tenant_id, break_count, max_break_abs, sev) VALUES ('ledger_processor', 'breaks_open', ${A.buyer.id}, 1, 5, 2)`
    await tx`INSERT INTO compliance.tm_alert (rule, subject_tenant_id, evidence) VALUES ('TM4', ${A.seller.id}, '{}')`
    await tx`INSERT INTO core.waitlist_entry (email, company, corporate_domain) VALUES ('applicant@example.com', 'Applicant', 'example.com')`
  })
}, 120_000)

const byName = (q: string) => relations.find((r) => r.qualified === q)
const isTenantTable = (r: Relation) =>
  (r.kind === 'r' || r.kind === 'p') && (r.has_tenant || r.qualified === 'core.tenant') && r.rls && r.forced && r.tenant_policy

/* ── 1 · classification ─────────────────────────────────────────────────────────────── */

describe('every relation a tenant can touch has a decision', () => {
  it('enumerates a realistic catalogue', () => {
    expect(relations.length).toBeGreaterThan(130)
    expect(relations.filter((r) => r.t_any).length).toBeGreaterThan(60)
  })

  it('lists no relation that does not exist, and no relation in two classes', () => {
    const lists = { REFERENCE, PARTY, TENANT_VIEW, STAFF_ONLY }
    const seen = new Map<string, string>()
    const problems: string[] = []
    for (const [list, entries] of Object.entries(lists)) {
      for (const q of Object.keys(entries)) {
        if (!byName(q)) problems.push(`${list}: ${q} does not exist`)
        if (seen.has(q)) problems.push(`${q} is in ${seen.get(q)} and ${list}`)
        seen.set(q, list)
      }
    }
    for (const q of Object.keys(INDEX_WINDOWS)) if (!byName(q)) problems.push(`INDEX_WINDOWS: ${q} does not exist`)
    expect(problems).toEqual([])
  })

  it('fails on any relation readable or writable by app_tenant without a decision', () => {
    const undecided = relations
      .filter((r) => r.t_any)
      .filter((r) => !(r.qualified in REFERENCE) && !(r.qualified in PARTY) && !(r.qualified in TENANT_VIEW) && !isTenantTable(r))
      .map((r) => `${r.qualified} (kind ${r.kind}, tenant_id ${r.has_tenant}, rls ${r.rls}/${r.forced})`)
    expect(undecided).toEqual([])
  })

  it('holds every staff-only relation out of app_tenant entirely', () => {
    expect(relations.filter((r) => r.qualified in STAFF_ONLY && r.t_any).map((r) => r.qualified)).toEqual([])
  })

  it('keeps reference relations free of tenant data and of tenant writes', () => {
    const problems: string[] = []
    for (const q of Object.keys(REFERENCE)) {
      const r = byName(q)
      if (!r) continue
      if (r.has_tenant) problems.push(`${q}: carries tenant_id, so it is not reference data`)
      if (r.t_write) problems.push(`${q}: app_tenant holds a write privilege`)
      if (q !== 'market.consent_authority' && !r.t_select) problems.push(`${q}: app_tenant cannot SELECT it`)
    }
    expect(problems).toEqual([])
  })

  it('puts every party relation under FORCE row level security with an app_tenant policy and no tenant grant beyond its path', () => {
    const problems: string[] = []
    for (const q of Object.keys(PARTY)) {
      const r = byName(q)
      if (!r) continue
      if (!r.rls || !r.forced) problems.push(`${q}: RLS not enabled and forced`)
      if (!r.tenant_policy) problems.push(`${q}: no app_tenant policy`)
      if (!r.t_select) problems.push(`${q}: app_tenant cannot SELECT (a party read would break)`)
    }
    expect(problems).toEqual([])
  })

  it('makes every tenant view a read-only window that filters by the session', () => {
    const problems: string[] = []
    for (const q of Object.keys(TENANT_VIEW)) {
      const r = byName(q)
      if (!r) continue
      if (r.kind !== 'v') problems.push(`${q}: not a view`)
      if (!r.invoker && !r.filters_tenant) problems.push(`${q}: neither security_invoker nor filtered on core.current_tenant()`)
      if (r.t_write) problems.push(`${q}: app_tenant holds a write privilege on a view (0021)`)
    }
    // A view a tenant can read that is not listed would already fail the "no decision" test;
    // this is the other direction: no view owned by a policy-exempt role returns rows unfiltered.
    for (const r of relations.filter((x) => x.kind === 'v' && x.t_select && !(x.qualified in REFERENCE))) {
      if (!(r.qualified in TENANT_VIEW)) problems.push(`${r.qualified}: a readable view with no decision`)
    }
    expect(problems).toEqual([])
  })

  it('refuses a SELECT on every relation app_tenant holds no privilege on (42501), in every schema', async () => {
    const closed = relations.filter((r) => !r.t_any)
    expect(closed.length).toBeGreaterThan(40)
    const opened: string[] = []
    for (const r of closed) {
      const code = await stateOf(db.as('app_tenant', { tenantId: A.seller.id }, (tx) => tx.unsafe(`SELECT 1 FROM ${quote(r.qualified)} LIMIT 1`)))
      if (code !== '42501') opened.push(`${r.qualified}: ${code ?? 'readable'}`)
    }
    expect(opened).toEqual([])
  })

  it('reads every reference relation and writes none of them (42501)', async () => {
    const problems: string[] = []
    for (const q of Object.keys(REFERENCE)) {
      const r = byName(q)
      if (!r) continue
      const cols = q === 'market.consent_authority' ? 'id, provider, instrument, provider_tenant_id, person_name, role, active, verified_at' : '*'
      const read = await stateOf(db.as('app_tenant', { tenantId: A.seller.id }, (tx) => tx.unsafe(`SELECT ${cols} FROM ${quote(q)} LIMIT 1`)))
      if (read !== null) problems.push(`${q}: SELECT failed with ${read}`)
      // A view refuses DML at rewrite (55000) before the privilege check, so only a base table
      // proves the grant by attempt; the catalogue test above holds the view's grants.
      if (r.kind !== 'r' && r.kind !== 'p') continue
      const del = await stateOf(db.as('app_tenant', { tenantId: A.seller.id }, (tx) => tx.unsafe(`DELETE FROM ${quote(q)} WHERE false`)))
      if (del !== '42501') problems.push(`${q}: DELETE gave ${del ?? 'success'}`)
      const col = r.columns[0]
      const upd = await stateOf(db.as('app_tenant', { tenantId: A.seller.id }, (tx) => tx.unsafe(`UPDATE ${quote(q)} SET "${col}" = "${col}" WHERE false`)))
      if (upd !== '42501') problems.push(`${q}: UPDATE gave ${upd ?? 'success'}`)
    }
    expect(problems).toEqual([])
  })

  it('hides the consent authority contact channel from a tenant', async () => {
    for (const col of CONSENT_AUTHORITY_HIDDEN) {
      const code = await stateOf(db.as('app_tenant', { tenantId: A.seller.id }, (tx) => tx.unsafe(`SELECT ${col} FROM market.consent_authority LIMIT 1`)))
      expect(code, col).toBe('42501')
    }
    // …and the precheck read the seller's guard and TS mirror make still works.
    const [row] = await db.as('app_tenant', { tenantId: A.seller.id }, (tx) =>
      tx<{ ok: boolean }[]>`SELECT EXISTS (SELECT 1 FROM market.consent_authority a WHERE a.provider = 'azure_foundry' AND a.active) AS ok`)
    expect(row.ok).toBe(true)
  })

  it('gives app_index outside `index` exactly the barrier windows', () => {
    const actual = Object.fromEntries(relations.filter((r) => r.schema !== 'index' && r.i_privs !== '').map((r) => [r.qualified, r.i_privs]))
    const expected = Object.fromEntries(Object.entries(INDEX_WINDOWS).map(([q, w]) => [q, w.privs]))
    expect(actual).toEqual(expected)
    const unscoped = Object.keys(INDEX_WINDOWS)
      .map((q) => byName(q))
      .filter((r): r is Relation => !!r && (r.kind === 'r' || r.kind === 'p'))
      .filter((r) => !r.rls || !r.forced)
      .map((r) => r.qualified)
    // Base tables in the window are all row-scoped except the two platform tables with no rows to scope.
    expect(unscoped.sort()).toEqual(['ops.clock_override', 'ops.feature_flag'])
  })

  it('lets app_regulator write nothing anywhere', () => {
    expect(relations.filter((r) => r.reg_write).map((r) => r.qualified)).toEqual([])
  })

  it('lets nobody but the named roles call a SECURITY DEFINER function', async () => {
    const rows = await db.migrator<{ fn: string; public_exec: boolean; tenant: boolean; index: boolean }[]>`
      SELECT n.nspname || '.' || p.proname || '(' || oidvectortypes(p.proargtypes) || ')' AS fn,
             EXISTS (SELECT 1 FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x WHERE x.grantee = 0 AND x.privilege_type = 'EXECUTE') AS public_exec,
             has_function_privilege('app_tenant', p.oid, 'EXECUTE') AS tenant,
             has_function_privilege('app_index', p.oid, 'EXECUTE') AS index
        FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE p.prosecdef AND n.nspname <> ALL (${SYSTEM_SCHEMAS})
       ORDER BY 1`
    expect(rows.filter((r) => r.public_exec).map((r) => r.fn)).toEqual([])
    expect(Object.fromEntries(rows.map((r) => [r.fn, { tenant: r.tenant, index: r.index }]))).toEqual(DEFINER_EXECUTE)
  })
})

/* ── 2 · rows ───────────────────────────────────────────────────────────────────────── */

type Viewer = { role: 'seller' | 'buyer' | 'provider'; tenant: TenantRow }
const viewersOf = (w: World): Viewer[] => [
  { role: 'seller', tenant: w.seller },
  { role: 'buyer', tenant: w.buyer },
  { role: 'provider', tenant: w.provider },
]

/** The uuid columns a scan compares against the other world's ids. */
function keyColumnsOf(r: Relation): string[] {
  const key = VIEW_KEY[r.qualified]
  const cols = ['id', 'chain_key', 'tenant_id', 'buyer_tenant_id', 'party_tenant_id', key].filter((c): c is string => !!c && r.columns.includes(c))
  return [...new Set(cols)]
}

async function visibleIds(viewer: TenantRow, r: Relation, cols: string[]): Promise<string[]> {
  const select = cols.map((c) => `"${c}"::text AS "${c}"`).join(', ')
  const rows = await db.as('app_tenant', { tenantId: viewer.id }, (tx) => tx.unsafe<Record<string, string | null>[]>(`SELECT ${select} FROM ${quote(r.qualified)}`))
  return rows.flatMap((row) => cols.map((c) => row[c]).filter((v): v is string => typeof v === 'string'))
}

describe('a tenant of one world reads zero rows of the other', () => {
  it('holds for every party, tenant and view relation, as the seller, the buyer and the provider — both directions', async () => {
    const scanned = relations.filter((r) => r.t_select && !(r.qualified in REFERENCE))
    expect(scanned.length).toBeGreaterThan(60)
    const leaks: string[] = []
    const keyless: string[] = []
    for (const [mine, theirs] of [[A, B], [B, A]] as const) {
      for (const v of viewersOf(mine)) {
        for (const r of scanned) {
          const cols = keyColumnsOf(r)
          if (!cols.length) {
            keyless.push(r.qualified)
            continue
          }
          const foreign = (await visibleIds(v.tenant, r, cols)).filter((id) => theirs.ids.has(id))
          if (foreign.length) leaks.push(`${r.qualified}: ${mine.label}'s ${v.role} reads ${foreign.length} value(s) of world ${theirs.label}`)
        }
      }
    }
    expect(leaks).toEqual([])
    expect([...new Set(keyless)]).toEqual([])
  })

  it('has world B rows in every party relation, so the scan above is not vacuous', async () => {
    const empty: string[] = []
    for (const q of Object.keys(PARTY)) {
      const r = byName(q)!
      const col = r.columns.includes('id') ? 'id' : 'chain_key'
      const [row] = await db.admin<{ n: number }[]>`SELECT count(*)::int AS n FROM ${db.admin(q.split('.')[0])}.${db.admin(q.split('.')[1])} WHERE ${db.admin(col)}::text = ANY (${[...B.ids]}::text[])`
      if (row.n === 0) empty.push(q)
    }
    expect(empty).toEqual([])
  })

  it('has world B rows behind the invoker views and the provider views', async () => {
    for (const q of ['register.usage_line_current', 'register.lease_assessment_reviewed', 'market.quote_revealed']) {
      const [row] = await db.admin<{ n: number }[]>`SELECT count(*)::int AS n FROM ${db.admin(q.split('.')[0])}.${db.admin(q.split('.')[1])} WHERE tenant_id = ${B.seller.id}`
      expect(row.n, q).toBeGreaterThan(0)
    }
    for (const q of ['market.v_provider_consent_request', 'market.v_provider_slice']) {
      const [row] = await db.as('app_tenant', { tenantId: B.provider.id }, (tx) => tx.unsafe<{ n: number }[]>(`SELECT count(*)::int AS n FROM ${q}`))
      expect(row.n, q).toBeGreaterThan(0)
    }
  })
})

describe('within a world, a party reads its own side and nothing more', () => {
  const sees = async (viewer: TenantRow, relation: string, id: string, col = 'id') => {
    const [row] = await db.as('app_tenant', { tenantId: viewer.id }, (tx) =>
      tx.unsafe<{ n: number }[]>(`SELECT count(*)::int AS n FROM ${quote(relation)} WHERE "${col}" = $1`, [id]))
    return row.n > 0
  }

  it('the seller', async () => {
    const s = A.seller
    const r = A.row
    const yes: [string, string, string?][] = [
      ['market.fee_invoice', r.invoiceSeller], ['market.payment_event', r.paymentEvent], ['market.fee_waiver', r.feeWaiver],
      ['ledger.journal_line', r.lineSeller], ['ledger.journal_entry', r.journalEntry], ['market.listing_state_event', r.listingEvent],
      ['market.slice_state_event', r.sliceEvent], ['market.attestation_poll', r.poll], ['market.sla_breach', r.breachListing],
      ['market.sla_breach', r.breachSlice], ['market.sla_breach', r.breachRequest], ['register.alert_delivery', r.alertDelivery],
      ['register.report_access', r.reportAccess], ['ops.audit_chain_head', s.id, 'chain_key'], ['register.usage_line_current', r.usageLine],
      ['register.lease_assessment_reviewed', r.lease], ['market.quote_revealed', r.quote],
    ]
    for (const [rel, id, col] of yes) expect(await sees(s, rel, id, col), `${rel} ${id}`).toBe(true)
    for (const [rel, id] of [['market.fee_invoice', r.invoiceBuyer], ['ledger.journal_line', r.lineBuyer], ['register.panel_aggregate', r.panel], ['market.carve_out_proposal', r.carveOut]] as const) {
      expect(await sees(s, rel, id), `${rel} ${id}`).toBe(false)
    }
  })

  it('the buyer', async () => {
    const b = A.buyer
    const r = A.row
    for (const [rel, id] of [['market.fee_invoice', r.invoiceBuyer], ['market.payment_event', r.paymentEvent], ['market.fee_waiver', r.feeWaiver],
      ['ledger.journal_line', r.lineBuyer], ['ledger.journal_entry', r.journalEntry], ['market.slice_state_event', r.sliceEvent], ['market.sla_breach', r.breachSlice]] as const) {
      expect(await sees(b, rel, id), `${rel} ${id}`).toBe(true)
    }
    for (const [rel, id] of [['market.fee_invoice', r.invoiceSeller], ['ledger.journal_line', r.lineSeller], ['market.listing_state_event', r.listingEvent],
      ['market.attestation_poll', r.poll], ['market.sla_breach', r.breachListing], ['market.sla_breach', r.breachRequest], ['register.alert_delivery', r.alertDelivery],
      ['register.report_access', r.reportAccess], ['register.usage_line_current', r.usageLine], ['register.lease_assessment_reviewed', r.lease]] as const) {
      expect(await sees(b, rel, id), `${rel} ${id}`).toBe(false)
    }
  })

  it('the provider', async () => {
    const p = A.provider
    const r = A.row
    for (const [rel, id, col] of [['market.sla_breach', r.breachSlice, 'id'], ['market.sla_breach', r.breachRequest, 'id'], ['register.panel_aggregate', r.panel, 'id'],
      ['market.carve_out_proposal', r.carveOut, 'id'], ['market.v_provider_consent_request', r.consentRequest, 'consent_request_id'], ['market.v_provider_slice', A.slice, 'slice_id']] as const) {
      expect(await sees(p, rel, id, col), `${rel} ${id}`).toBe(true)
    }
    for (const [rel, id] of [['market.fee_invoice', r.invoiceSeller], ['market.fee_invoice', r.invoiceBuyer], ['market.payment_event', r.paymentEvent], ['ledger.journal_line', r.lineSeller],
      ['market.listing_state_event', r.listingEvent], ['market.attestation_poll', r.poll], ['market.sla_breach', r.breachListing], ['register.alert_delivery', r.alertDelivery]] as const) {
      expect(await sees(p, rel, id), `${rel} ${id}`).toBe(false)
    }
  })

  it("a customer never reads the index's own documents; a platform document stays readable", async () => {
    const ids = await db.as('app_tenant', { tenantId: A.seller.id }, (tx) => tx<{ id: string }[]>`SELECT id::text FROM core.document WHERE tenant_id IS NULL`)
    expect(ids.map((x) => x.id)).toContain(platformDoc)
    expect(ids.map((x) => x.id)).not.toContain(indexDoc)
  })
})

/* ── 3 · legitimate paths ───────────────────────────────────────────────────────────── */

describe('the tenant writes 0020 kept still work, for the own row only', () => {
  it('a seller moves its own listing intake → attested, which writes its state event as the invoker', async () => {
    // 0031: the poll itself is the PROVIDER's statement (08 §2.5, 19 §2), so the broker
    // records it and the seller cannot — it may only READ its own listing's polls (party_r).
    // The move is still the seller's (Invariant 10) and still writes its own state event.
    await db.as('app_staff', { userId: A.user }, (tx) =>
      tx`INSERT INTO market.attestation_poll (listing_id, strength, remaining_units, result) VALUES (${A.intakeListing}, 'strong', 1000, 'ok')`)
    await db.as('app_tenant', { tenantId: A.seller.id }, (tx) =>
      tx`UPDATE market.listing SET state = 'attested' WHERE id = ${A.intakeListing}`)
    const [ev] = await db.as('app_tenant', { tenantId: A.seller.id }, (tx) =>
      tx<{ n: number }[]>`SELECT count(*)::int AS n FROM market.listing_state_event WHERE listing_id = ${A.intakeListing} AND to_state = 'attested'`)
    expect(ev.n).toBe(1)
    const [mine] = await db.as('app_tenant', { tenantId: A.seller.id }, (tx) =>
      tx<{ n: number }[]>`SELECT count(*)::int AS n FROM market.attestation_poll WHERE listing_id = ${A.intakeListing}`)
    expect(mine.n).toBe(1)
    for (const listing of [A.intakeListing, B.listing]) {
      expect(await stateOf(db.as('app_tenant', { tenantId: A.seller.id }, (tx) =>
        tx`INSERT INTO market.attestation_poll (listing_id, strength, result) VALUES (${listing}, 'strong', 'ok')`))).toBe('42501')
    }
  })

  it("a tenant cannot write a slice's state event, a fee invoice or a payment event directly", async () => {
    const as = (q: string) => stateOf(db.as('app_tenant', { tenantId: A.seller.id }, (tx) => tx.unsafe(q, [A.slice])))
    expect(await as(`INSERT INTO market.slice_state_event (slice_id, from_state, to_state) VALUES ($1, 'executed', 'settled')`)).toBe('42501')
    expect(await as(`DELETE FROM market.fee_invoice WHERE id = $1`)).toBe('42501')
    expect(await as(`UPDATE market.payment_event SET amount = 0 WHERE settlement_id = $1`)).toBe('42501')
  })

  it("the alerts job delivers as the alert's tenant; the report link logs as the report's tenant", async () => {
    await db.as('app_tenant', { tenantId: A.seller.id }, async (tx) => {
      await tx`INSERT INTO register.alert_delivery (alert_id, channel, recipient) VALUES (${A.alert}, 'email', 'finance')`
      await tx`INSERT INTO register.report_access (report_run_id, token_matched) VALUES (${A.reportRun}, false)`
    })
    expect(await stateOf(db.as('app_tenant', { tenantId: A.seller.id }, (tx) =>
      tx`INSERT INTO register.alert_delivery (alert_id, channel, recipient) VALUES (${B.alert}, 'email', 'finance')`))).toBe('42501')
    expect(await stateOf(db.as('app_tenant', { tenantId: A.seller.id }, (tx) =>
      tx`INSERT INTO register.report_access (report_run_id, token_matched) VALUES (${B.reportRun}, false)`))).toBe('42501')
  })

  it('a tenant appends to its own audit chain through the chain-head trigger, and not to another', async () => {
    const [head] = await db.migrator<{ h: string }[]>`SELECT last_hash AS h FROM ops.audit_chain_head WHERE chain_key = ${A.seller.id}`
    await db.as('app_tenant', { tenantId: A.seller.id }, (tx) =>
      tx`INSERT INTO ops.audit_event (tenant_id, action, prev_hash, hash) VALUES (${A.seller.id}, 'perimeter.append', ${head.h}, ${'3'.repeat(64)})`)
    const [moved] = await db.migrator<{ h: string }[]>`SELECT last_hash AS h FROM ops.audit_chain_head WHERE chain_key = ${A.seller.id}`
    expect(moved.h).toBe('3'.repeat(64))
    // Another organisation's chain: its head is invisible to this session, so the trigger or
    // the tenant_rw check refuses — either way nothing moves on B's chain.
    const [bHead] = await db.migrator<{ h: string }[]>`SELECT last_hash AS h FROM ops.audit_chain_head WHERE chain_key = ${B.seller.id}`
    for (const prev of [bHead.h, await auditGenesis(db, B.seller.id)]) {
      expect(await stateOf(db.as('app_tenant', { tenantId: A.seller.id }, (tx) =>
        tx`INSERT INTO ops.audit_event (tenant_id, action, prev_hash, hash) VALUES (${B.seller.id}, 'perimeter.append', ${prev}, ${'4'.repeat(64)})`))).not.toBeNull()
    }
    const [bAfter] = await db.migrator<{ h: string }[]>`SELECT last_hash AS h FROM ops.audit_chain_head WHERE chain_key = ${B.seller.id}`
    expect(bAfter.h).toBe(bHead.h)
  })

  it('a tenant reads its own organisation and can no longer rewrite it (0021)', async () => {
    const [me] = await db.as('app_tenant', { tenantId: A.seller.id }, (tx) => tx<{ org_type: string }[]>`SELECT org_type::text FROM core.tenant WHERE id = ${A.seller.id}`)
    expect(me.org_type).toBe('customer')
    const as = (q: string) => stateOf(db.as('app_tenant', { tenantId: A.seller.id }, (tx) => tx.unsafe(q, [A.seller.id])))
    expect(await as(`UPDATE core.tenant SET org_type = 'regulator_readonly' WHERE id = $1`)).toBe('42501')
    expect(await as(`UPDATE core.tenant SET kyb_tier = 'T3' WHERE id = $1`)).toBe('42501')
    expect(await as(`DELETE FROM core.tenant WHERE id = $1`)).toBe('42501')
  })

  it('ops.now() answers for every runtime role, the migrator and the login role', async () => {
    for (const role of ['app_tenant', 'app_staff', 'app_index', 'app_regulator'] as const) {
      const [row] = await db.as(role, { tenantId: role === 'app_tenant' ? A.seller.id : null }, (tx) => tx<{ ok: boolean }[]>`SELECT ops.now() IS NOT NULL AS ok`)
      expect(row.ok, role).toBe(true)
    }
    expect((await db.migrator<{ ok: boolean }[]>`SELECT ops.now() IS NOT NULL AS ok`)[0].ok).toBe(true)
    expect((await db.login<{ ok: boolean }[]>`SELECT ops.now() IS NOT NULL AS ok`)[0].ok).toBe(true)
  })
})

describe("the index administrator's windows admit its rows and no others", () => {
  const indexSees = async (q: string) => db.as('app_index', {}, (tx) => tx.unsafe<Record<string, string>[]>(q))

  it('ops.halt: the publication halt, not a settlement halt', async () => {
    const rows = await indexSees(`SELECT scope::text FROM ops.halt WHERE trigger = 'perimeter'`)
    expect(rows.map((r) => r.scope)).toEqual(['index_publication'])
  })

  it('ops.four_eyes_action: index overrides only', async () => {
    const rows = await indexSees(`SELECT DISTINCT kind::text FROM ops.four_eyes_action`)
    expect(rows.map((r) => r.kind)).toEqual(['index_override'])
  })

  it("ops.internal_alert, ops.job, ops.job_run: the index's own", async () => {
    expect((await indexSees(`SELECT subject_ref FROM ops.internal_alert`)).every((r) => r.subject_ref.startsWith('index'))).toBe(true)
    expect((await indexSees(`SELECT DISTINCT kind::text FROM ops.job`)).map((r) => r.kind)).toEqual(['index_recompute'])
    expect((await indexSees(`SELECT DISTINCT kind::text FROM ops.job_run`)).map((r) => r.kind)).toEqual(['index_recompute'])
  })

  it("core.document: its own index.* documents and an evidence pack's, never a desk baseline (0021)", async () => {
    const ids = new Set((await indexSees(`SELECT id::text FROM core.document`)).map((r) => r.id))
    for (const w of [A, B]) {
      expect(ids.has(w.row.docSchedule), 'seller schedule').toBe(true)
      expect(ids.has(w.row.docConsent), 'consent instrument').toBe(true)
      expect(ids.has(w.row.docExecution), 'execution confirmation').toBe(true)
      expect(ids.has(w.row.docBaseline), 'desk baseline').toBe(false)
    }
    expect(ids.has(indexDoc)).toBe(true)
    expect(ids.has(platformDoc)).toBe(false)
    // …and it still registers its own documents (write.ts: INSERT … RETURNING).
    const [doc] = await db.as('app_index', {}, (tx) =>
      tx<{ id: string }[]>`INSERT INTO core.document (tenant_id, kind, storage_key, sha256) VALUES (NULL, 'index.barrier_test', 'blob/index/bt', ${'d'.repeat(64)}) RETURNING id::text`)
    expect(doc.id).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('reads nothing of register, desk, compliance or ledger', async () => {
    for (const q of ['register.commitment', 'desk.deal', 'compliance.kyb_check', 'ledger.journal_line']) {
      expect(await stateOf(indexSees(`SELECT 1 FROM ${q} LIMIT 1`)), q).toBe('42501')
    }
  })
})

/* ── 4 · the net catches the defect ─────────────────────────────────────────────────── */

describe('the checks above fail on the defect they exist for', () => {
  it('names a staff-only table re-granted to app_tenant, and a tenant view that runs as its owner again', async () => {
    await db.admin.unsafe('GRANT SELECT ON ops.halt TO app_tenant; ALTER VIEW register.usage_line_current SET (security_invoker = false)')
    try {
      const undecided = (await catalog(db.migrator))
        .filter((r) => r.t_any && !(r.qualified in REFERENCE) && !(r.qualified in PARTY) && !(r.qualified in TENANT_VIEW) && !isTenantTable(r))
        .map((r) => r.qualified)
      expect(undecided).toEqual(['ops.halt'])
      const r = (await catalog(db.migrator)).find((x) => x.qualified === 'register.usage_line_current')!
      const foreign = (await visibleIds(A.seller, r, keyColumnsOf(r))).filter((id) => B.ids.has(id))
      expect(foreign.length).toBeGreaterThan(0)
    } finally {
      await db.admin.unsafe('REVOKE SELECT ON ops.halt FROM app_tenant; ALTER VIEW register.usage_line_current SET (security_invoker = true)')
    }
  })
})
