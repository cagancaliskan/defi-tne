/* THE DEFINER CATALOG (A-LP8; LP-6, 25 Sep 2026; ADR-0012 §6). Each function below answers a
   question some caller may not read the data for: a guard on the case tables (0605, 0907) run
   by a desk, buyer, seller or market-board session. It is SECURITY DEFINER with a pinned
   search_path, and EXECUTE goes to the roles named here and to no one else (never PUBLIC).

   A later `CREATE OR REPLACE FUNCTION` without `SECURITY DEFINER` silently turns one back into an
   invoker function — which, over a table its caller cannot read, either fails every guard with
   42501 or (under a row policy) answers "no" and lets the trade through. This file makes that a
   test failure. APPEND-ONLY (DECISIONS-SPEC J28): a lane that adds a definer appends its row. */
import { describe, expect, it } from 'vitest'
import { testDatabase } from '../helpers/db'
import { PERMS, type Role } from '@/lib/auth/roles'

const db = testDatabase('definer_catalog')

const DEFINERS: { fn: string; execute: string[] }[] = [
  { fn: 'market.party_trading_blocked(uuid)', execute: ['app_staff', 'app_tenant'] },
  { fn: 'market.seller_is_suspended(uuid)', execute: ['app_staff', 'app_tenant'] },
  { fn: 'compliance.ubo_overlap(uuid,uuid)', execute: ['app_staff'] },
  { fn: 'compliance.open_alert_id(text,uuid,text,text)', execute: ['app_staff'] },
  { fn: 'compliance.case_queue_counts()', execute: ['app_staff'] },
  // 0707 (CA): the verified-customer half of index.history_visible(); one boolean about the
  // caller's own organisation, whatever its RLS window on core.tenant.
  { fn: 'index.history_verified_customer()', execute: ['app_index', 'app_regulator', 'app_staff', 'app_tenant'] },
  // 0606 (W2-L8, founder decision 4): the one fact a seller learns of the buyer's confirmation —
  // a pending one's due instant, to a party of the slice only; the table itself is buyer-only.
  { fn: 'market.buyer_confirmation_due(uuid)', execute: ['app_tenant'] },
  // 0204 (W2-L6): compliance files the one reference of a commitment it verified by a terms check
  // (the request verified by the caller in this transaction, from a compliance seat); and the
  // trigger that supersedes an open terms check when a term moves — called by no role.
  { fn: 'register.record_observed_bilateral_assisted(uuid)', execute: ['app_staff'] },
  { fn: 'register.supersede_verification_requests()', execute: [] },
  // W2-L7 (J25, J30, J31; 0049, 0908): a person's identity is written and asked about only
  // through these; the two trigger functions read or guard what their caller may not.
  { fn: 'core.save_personal_identity(uuid,text,date,character,character,text,text,text,text,uuid)', execute: ['app_staff'] },
  { fn: 'core.declare_own_account(uuid,text,uuid)', execute: ['app_staff'] },
  { fn: 'core.personal_details_complete(uuid)', execute: ['app_staff', 'app_tenant'] },
  { fn: 'core.personal_identity_complete(uuid)', execute: ['app_staff', 'app_tenant'] },
  { fn: 'compliance.flag_duplicate_identity()', execute: [] },
  { fn: 'compliance.refuse_duplicate_clear()', execute: [] },
  // 0050 (SEC2-L1, SEC2-010, J31): a company profile's registration collision, told to compliance
  // only; the caller asks about its own organisation.
  { fn: 'core.note_registration_collision(uuid)', execute: ['app_staff'] },
  // 0910 (SEC2-L4, SEC2-008): the red ladder's step, fired by every attempt row whoever writes
  // it; it writes the sanction step and the compliance alert. Called by no role.
  { fn: 'compliance.red_ladder_step()', execute: [] },
  // 0106 (SEC2-L2, SEC2-002/006): the officer-seat rule on the invitation and the seat (written
  // by app_auth, which has no USAGE on core) and the review an authority change opens — trigger
  // functions called by no role; and the one answer to "has compliance seen this person's
  // authority?", asked staff-shaped and by the verifier's own tenant session (own tenant only).
  { fn: 'auth.assert_officer_by_owner()', execute: [] },
  { fn: 'core.open_authority_review()', execute: [] },
  { fn: 'core.authority_confirmed(uuid,uuid)', execute: ['app_staff', 'app_tenant'] },
  // 0205 (SEC2-L3, SEC2-023): a rename of the organisation supersedes its open terms checks — a
  // trigger function the rename's staff session could not run itself; called by no role.
  { fn: 'register.supersede_terms_checks_on_rename()', execute: [] },
  // 0207 (SEC2-L3, B1-S N-7): the digest job's one read of an organisation's weekly-summary
  // switches, to that organisation's own engine run only (the function refuses a person).
  { fn: 'register.digest_preferences_of(uuid)', execute: ['app_tenant'] },
  // 1203 (round 3 · L3, plan Part 4c): the mock provider's record of a commitment nobody armed —
  // found / expired / remaining / strength of one commitment by its id. The mock attestation runs
  // on the bare app_login connection (1202), which cannot read register.commitment; a real
  // provider knows its customer's commitments without the app's RLS. app_login only.
  { fn: 'mock.provider_commitment(text,date)', execute: ['app_login'] },
  // 1004 (round 3 · Stage 4, lane C; plan 3b): the index intake hold. The trigger holds a print whose
  // offer stood on an unchecked commitment — it reads market.listing and register.commitment, which
  // app_index cannot (ADR-10); called by no role. The release lifts those holds once a person
  // verifies the commitment, run by the listing_advance job in an index session only.
  { fn: 'index.hold_unchecked_commitment_print()', execute: [] },
  { fn: 'index.release_commitment_holds()', execute: ['app_index'] },
  // 1006 (round 3 · Stage 10, lane C; landing plan §6): the landing beacon's one write — one more
  // view or band sighting for today and a locale in ops.landing_daily, which no runtime role may
  // write. The signed-out handler runs staff-shaped (asStaff(null)); app_staff only.
  { fn: 'ops.landing_count(text,text)', execute: ['app_staff'] },
  // 0113 §1 (Round 4 · Part 2 · L-AUTHORITY; debt register #48, founder Q2): trading waits for the
  // 0106 review. The one answer sellAction, buyAction and the two trigger backstops ask — it reads
  // core.v_member_authority (staff and regulator only, 0101) for the tenant's own session; a
  // tenant asks about its own organisation only. app_staff and app_tenant.
  { fn: 'core.authority_review_pending(uuid,uuid)', execute: ['app_staff', 'app_tenant'] },
  // 0052 §1 (Round 4 · Part 2 · L-ADMIN-SEC; debt register #46): is this chain an index
  // administrator's? STABLE, search_path pinned; app_staff and app_index only.
  { fn: 'ops.is_index_chain(uuid)', execute: ['app_staff', 'app_index'] },
  // 0609 §2 (Round 4 · Part 2 · L-TRANSFERS; a standing carve-out stands as consent): does the
  // provider's signed, applied carve-out cover this slice, within its quarterly cap? Asked by the
  // consent_instrument trigger in the broker's insert; app_staff only.
  { fn: 'market.carve_out_covers(uuid,uuid)', execute: ['app_staff'] },
  // 0110 (Round 4 · Part 2 · L-EMAIL; debt register #60, SEC2-047): app_staff reads no whole
  // address; these are its doors — a mail sender's, the audited reveal's, the id of a known
  // address, a colleague's address for one organisation's list. app_staff only (app_compliance by
  // inheritance); tests/perimeter/staff-email-reads.test.ts fences the callers.
  { fn: 'auth.email_for_mail(uuid)', execute: ['app_staff'] },
  { fn: 'auth.email_reveal(uuid)', execute: ['app_staff'] },
  { fn: 'auth.user_id_by_email(text)', execute: ['app_staff'] },
  { fn: 'auth.seat_email(uuid,uuid)', execute: ['app_staff'] },
  // 1302 (Round 4 · Part 3 · Stage A, lane L7; ADR-0017 §3 decision 9): the secret store's four doors. No runtime role
  // holds any privilege on ops.secret_envelope; app_staff (the real store runs asStaff) is the only grantee.
  { fn: 'ops.secret_write(text,text,text,bytea,bytea,bytea,bytea)', execute: ['app_staff'] },
  { fn: 'ops.secret_read(text)', execute: ['app_staff'] },
  { fn: 'ops.secret_exists(text)', execute: ['app_staff'] },
  { fn: 'ops.secret_revoke(text)', execute: ['app_staff'] },
  // 1303 (lane L7; decision 10): the chunked upload's doors — the tenant and the person come from the session, so a
  // tenant session opens, fills and consumes only its own person's uploads. app_tenant only.
  { fn: 'ops.upload_open(text,bigint,text)', execute: ['app_tenant'] },
  { fn: 'ops.upload_part_put(uuid,integer,text,text,integer)', execute: ['app_tenant'] },
  { fn: 'ops.upload_consume(uuid,text)', execute: ['app_tenant'] },
  // 0210 (Round 4 · Part 3 · Stage A, lane L6; ADR-0017 §3 decision 11): the fx_ingest job's one door to a rate of
  // record. 0304's author trigger (ordered after 0210) wants a person; the job has none, so it files through this
  // definer, which takes the value from a TCMB observation and refuses a signed-in person. app_staff only.
  { fn: 'register.fx_file_rate(uuid,date,text,text)', execute: ['app_staff'] },
  // 0053 (Round 4 · Part 3 · Stage A, lane L5; ADR-0017 §3 decision 8): the first-party e-signature's doors. No runtime role
  // writes core.esign_*: the adapter (adapters/real/esign.ts) creates, signs and declines as app_staff — signing with
  // app.user_id = the signer, which esign_sign checks; a tenant reads its envelopes through the one window, bound to the
  // session's own person and organisation.
  { fn: 'core.esign_create(uuid,text,text,text,jsonb)', execute: ['app_staff'] },
  { fn: 'core.esign_sign(uuid,uuid,text,uuid,inet,text,text,text,text,text,timestamptz,bigint)', execute: ['app_staff'] },
  { fn: 'core.esign_decline(uuid,text)', execute: ['app_staff'] },
  { fn: 'core.esign_envelopes_visible(uuid[],text[],boolean)', execute: ['app_tenant'] },
  // 0053 (lane L5): erasure copies the erased name onto an erased person's signer rows (lib/actions/admin/erasure.ts).
  { fn: 'core.esign_signer_erase(uuid)', execute: ['app_staff'] },
  // 0212 (lane L5): "is a probe receipt on file for this commitment?" — the mock attestation on the bare app_login
  // connection (1202) and the real one (lane L10, as staff). Yes or no, nothing else.
  { fn: 'register.probe_receipt_on_file(text)', execute: ['app_login', 'app_staff'] },
  // 0611 (Round 4 · Part 3 · Stage A, lane L9; ADR-0017 §3 decision 12): the one way a fee invoice row moves — the
  // issuer's answer on a pending row (issued | waiting | failed); both tables stay append-only by grant. app_staff only.
  { fn: 'market.fee_invoice_record(uuid,text,jsonb)', execute: ['app_staff'] },
  { fn: 'desk.fee_invoice_record(uuid,text,jsonb)', execute: ['app_staff'] },
  // 1019 (Round 4 · Part 3 · Stage A, lane L8; ADR-0017 §3 decision 13): the runtime without the migrator — the nightly
  // refresh and the retention deletes as the migrator, and the migration head for /api/health. app_staff only.
  { fn: 'ops.refresh_all()', execute: ['app_staff'] },
  { fn: 'ops.retention_purge(jsonb)', execute: ['app_staff'] },
  { fn: 'ops.migration_head()', execute: ['app_staff'] },
]

const RUNTIME = ['app_tenant', 'app_staff', 'app_compliance', 'app_index', 'app_regulator', 'app_login', 'app_auth']

describe('SECURITY DEFINER, pinned search_path, EXECUTE only where named', () => {
  it.each(DEFINERS)('$fn', async ({ fn, execute }) => {
    const [p] = await db.admin<{ definer: boolean; config: string[] | null; owner: string; public_exec: boolean }[]>`
      SELECT p.prosecdef AS definer, p.proconfig AS config, pg_get_userbyid(p.proowner) AS owner,
             has_function_privilege('public', p.oid, 'EXECUTE') AS public_exec
        FROM pg_proc p WHERE p.oid = ${fn}::regprocedure`
    expect(p.definer, 'SECURITY DEFINER').toBe(true)
    expect(p.config, 'a pinned search_path').toContain('search_path=pg_catalog, pg_temp')
    expect(p.owner, 'owned by the migrator, which has no BYPASSRLS').toBe('app_migrator')
    expect(p.public_exec, 'no EXECUTE for PUBLIC').toBe(false)
    // Direct grants only (a member of app_staff, app_compliance, inherits; app_login does not).
    const [acl] = await db.admin<{ grantees: string[] }[]>`
      SELECT coalesce(array_agg(DISTINCT g.rolname ORDER BY g.rolname), '{}') AS grantees
        FROM pg_proc p, aclexplode(p.proacl) a JOIN pg_roles g ON g.oid = a.grantee
       WHERE p.oid = ${fn}::regprocedure AND a.privilege_type = 'EXECUTE' AND g.rolname = ANY (${RUNTIME})`
    expect(acl.grantees).toEqual([...execute].sort())
  })
})

describe('the seat check inside compliance.case_queue_counts() is the overview\'s read rule', () => {
  it('names exactly the roles that hold compliance.case.read or compliance.overview.read', async () => {
    const [d] = await db.admin<{ def: string }[]>`SELECT pg_get_functiondef('compliance.case_queue_counts()'::regprocedure) AS def`
    const listed = /NOT IN \(([^)]*)\)/.exec(d.def)?.[1].match(/'([a-z_]+)'/g)?.map((s) => s.slice(1, -1)).sort()
    const holders = (Object.keys(PERMS) as Role[])
      .filter((r) => PERMS[r].includes('compliance.case.read') || PERMS[r].includes('compliance.overview.read'))
      .sort()
    expect(listed).toEqual(holders)
  })
})
