/* T6 · THE STAFF CASE PERIMETER (LP-6, 25 Sep 2026; founder answer 5; ADR-0012 §6;
   least-privilege.md §4.4 and §7). 0605 makes the two market predicates SECURITY DEFINER, 0907
   takes the compliance case tables and columns from app_staff and gives them to app_compliance
   (compliance, head_compliance and the compliance jobs — lib/db/withSession.ts `dbRoleFor`).

     CATALOG   app_staff holds exactly the kept columns of each case table; app_compliance
               holds every one; the writes only compliance makes moved with the reads.
     LOUD      a desk session reading a moved column is refused 42501 — never an empty answer.
     GUARDS    the fail-open hazard: `party_trading_blocked` still answers TRUE for an
               undisposed hit under a desk session and a market-board session (no role, no
               user), `seller_is_suspended` for a suspended seller, `ubo_overlap` for a shared
               owner; the TM4 dedupe still finds the open alert — none of them readable by a
               customer session.
     COUNTS    `case_queue_counts()` answers the officers and compliance, and refuses the desk.
     PATHS     the staff-shaped statements the platform runs outside compliance stay green:
               the onboarding owner add and its screen, the applicant's KYB read, the TM4 raise,
               the TM6 insert, the attestation poll's suspension, the precheck's declaration
               read, the payout guard's re-verification read, the wizard's amber review.
     BARRIER   app_compliance still reads no `index_quarterly_review:%` alert (0705 is TO
               app_staff and binds its members), and a bare app_login reads no case table. */
import { beforeAll, describe, expect, it } from 'vitest'
import { testDatabase, type Sql } from '../helpers/db'
import { makeCommitment, makeInstrumentRule, makeListing, makeTenant, makeUser, type TenantRow } from '../helpers/factories'

const db = testDatabase('staff_case_perimeter')

const DESK = { roleSlug: 'desk' }
const BOARD = { roleSlug: null } // asMarketReader / asStaff(null): staff-shaped, no seat
const COMPLIANCE = { roleSlug: 'compliance' }
const HASH = 'b'.repeat(64)

/** Exactly what 0907 §1 keeps for app_staff: `kept` columns, or every column but `hidden`. */
const PERIMETER: Record<string, { kept?: string[]; hidden?: string[] }> = {
  sanctions_screen: { kept: ['id'] },
  tm_alert: { kept: ['id'] },
  tm_tuning_log: { kept: [] },
  appeal: { kept: [] },
  kyb_ubo: { kept: ['id', 'tenant_id', 'kyb_check_id'] },
  // + 0908 (W2-L7, J10, J31): a person's identity document, the vendor's match, the video-check
  // consent stamp and the duplicate-person flag are app_compliance's; app_staff keeps `subject_kind`.
  kyb_check: {
    // SECURITY-R2 (L1's 0909, SEC2-009/033): the person's identity version at submission and the
    // video check's liveness session are compliance's to read — app_staff only writes the latter.
    // + 0916 (Round 4 · Part 3, L4): the identity vendor's answer, its labels and stamps, and the F6 policy mark are
    // compliance's; app_staff reads `vendor_status` and `liveness_status` (where the applicant stands).
    hidden: ['collected', 'adverse_media_result', 'vendor_ref', 'id_document_kind', 'id_document_country', 'identity_checked_at', 'liveness_consent_at', 'duplicate_identity', 'identity_version', 'video_liveness_ref', 'vendor_answer', 'vendor_reject_type', 'vendor_labels', 'vendor_reviewed_at', 'liveness_checked_at', 'decided_by_policy'],
  },
  screen_review: { hidden: ['note', 'reviewed_by'] },
  sanction_event: { hidden: ['evidence', 'authority_user_id', 'trigger'] },
  provenance_declaration: { hidden: ['counterparty', 'acquisition_date', 'channel', 'note', 'document_id', 'reviewed_by', 'decision_note'] },
}

async function sqlstate(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    return (e as { code?: string }).code ?? 'no-sqlstate'
  }
}

/** Run `fn` as `role` and roll it back, returning what it returned. */
class Rollback {
  constructor(readonly value: unknown) {}
}
async function rolledBack<T>(role: 'app_staff' | 'app_compliance', ctx: { roleSlug: string | null }, fn: (tx: Sql) => Promise<T>): Promise<T> {
  try {
    await db.as(role, ctx, async (tx) => {
      throw new Rollback(await fn(tx))
    })
  } catch (e) {
    if (e instanceof Rollback) return e.value as T
    throw e
  }
  throw new Error('unreachable')
}

let seller: TenantRow
let buyer: TenantRow
let blocked: TenantRow
let suspended: TenantRow
let clean: TenantRow
let userId: string
let listingId: string
let sellerCheck: string
let alertId: string
let screenId: string

beforeAll(async () => {
  ;[seller, buyer, blocked, suspended, clean] = await Promise.all([
    makeTenant(db, { kybTier: 'T2' }),
    makeTenant(db, { kybTier: 'T2' }),
    makeTenant(db, { kybTier: 'T2' }),
    makeTenant(db, { kybTier: 'T2' }),
    makeTenant(db, { kybTier: 'T2' }),
  ])
  userId = await makeUser(db)
  const m = db.migrator
  // An undisposed sanctions hit on `blocked`: the one fact the fail-open hazard is about.
  ;[{ id: screenId }] = await m<{ id: string }[]>`
    INSERT INTO compliance.sanctions_screen (tenant_id, subject_type, subject_ref, lists, result)
    VALUES (${blocked.id}, 'org', 'blocked', ARRAY['OFAC']::compliance.sanctions_list[], 'hit') RETURNING id`
  // Seller and buyer share a beneficial owner (the same name hash).
  for (const t of [seller, buyer]) {
    const [k] = await m<{ id: string }[]>`
      INSERT INTO compliance.kyb_check (tenant_id, tier_requested, status, vendor_ref, collected, adverse_media_result, event_trigger)
      VALUES (${t.id}, 'T2', 'pending', 'mock-kyb', '{"note":"analyst"}'::jsonb, 'none', 'payout_destination_change') RETURNING id`
    if (t === seller) sellerCheck = k.id
    await m`INSERT INTO compliance.kyb_ubo (tenant_id, kyb_check_id, name_hash, share_pct, pep) VALUES (${t.id}, ${k.id}, ${HASH}, 30, false)`
  }
  ;[{ id: alertId }] = await m<{ id: string }[]>`
    INSERT INTO compliance.tm_alert (rule, subject_tenant_id, evidence) VALUES ('TM4', ${seller.id}, '{"reason":"holder_name_mismatch"}'::jsonb) RETURNING id`
  await m`INSERT INTO compliance.tm_tuning_log (rule, before, after, rationale) VALUES ('TM1', '{}'::jsonb, '{}'::jsonb, 'baseline')`
  const [step] = await m<{ id: string }[]>`
    INSERT INTO compliance.sanction_event (tenant_id, step, trigger, evidence) VALUES (${seller.id}, 'observation', 'red_band_three_in_30_days_provenance_reaudit', '{}'::jsonb) RETURNING id`
  await m`INSERT INTO compliance.appeal (tenant_id, sanction_event_id, filed_by) VALUES (${seller.id}, ${step.id}, ${userId})`
  await m`INSERT INTO compliance.sanction_event (tenant_id, step, trigger) VALUES (${suspended.id}, 'suspended', 'red_band_five_in_30_days')`
  const commitment = await makeCommitment(db, seller.id)
  const rule = await makeInstrumentRule(db)
  listingId = await makeListing(db, seller.id, commitment, rule, { screenBand: 'amber' })
  await m`INSERT INTO compliance.screen_review (tenant_id, listing_id, band, due_at, note) VALUES (${seller.id}, ${listingId}, 'amber', ops.now() + interval '4 hours', 'analyst note')`
  await m`
    INSERT INTO compliance.provenance_declaration (tenant_id, listing_id, signed_by, acquisition_date, channel, counterparty, retain_until)
    VALUES (${seller.id}, ${listingId}, ${userId}, '2026-01-01', 'direct', 'a named counterparty', '2034-01-01')`
  await m`INSERT INTO ops.internal_alert (severity, title, body, subject_ref) VALUES (3, 't', 'b', 'index_quarterly_review:contributor:lp6:2026-Q3')`
}, 60_000)

describe('CATALOG · app_staff keeps the kept columns; app_compliance reads every one', () => {
  it.each(Object.entries(PERIMETER))('compliance.%s', async (table, spec) => {
    const cols = await db.admin<{ col: string; staff: boolean; compliance: boolean }[]>`
      SELECT a.attname AS col,
             has_column_privilege('app_staff', a.attrelid, a.attname, 'SELECT') AS staff,
             has_column_privilege('app_compliance', a.attrelid, a.attname, 'SELECT') AS compliance
        FROM pg_attribute a
       WHERE a.attrelid = ${`compliance.${table}`}::regclass AND a.attnum > 0 AND NOT a.attisdropped
       ORDER BY a.attnum`
    const expected = cols.map((c) => c.col).filter((c) => (spec.kept ? spec.kept.includes(c) : !spec.hidden?.includes(c)))
    expect(cols.filter((c) => c.staff).map((c) => c.col)).toEqual(expected)
    expect(cols.filter((c) => !c.compliance)).toEqual([])
    const [t] = await db.admin<{ staff: boolean; compliance: boolean }[]>`
      SELECT has_table_privilege('app_staff', ${`compliance.${table}`}, 'SELECT') AS staff,
             has_table_privilege('app_compliance', ${`compliance.${table}`}, 'SELECT') AS compliance`
    expect(t).toEqual({ staff: false, compliance: true })
  })

  it('the writes only compliance makes moved with the reads', async () => {
    const [p] = await db.admin<Record<string, boolean>[]>`
      SELECT has_column_privilege('app_staff', 'compliance.sanctions_screen', 'disposition', 'UPDATE') AS staff_dispose,
             has_column_privilege('app_compliance', 'compliance.sanctions_screen', 'disposition', 'UPDATE') AS compliance_dispose,
             has_table_privilege('app_staff', 'compliance.tm_alert', 'UPDATE') AS staff_tm_update,
             has_table_privilege('app_compliance', 'compliance.tm_alert', 'UPDATE') AS compliance_tm_update,
             has_table_privilege('app_staff', 'compliance.tm_alert', 'INSERT') AS staff_tm_insert,
             has_table_privilege('app_staff', 'compliance.tm_tuning_log', 'INSERT') AS staff_tuning,
             has_table_privilege('app_compliance', 'compliance.tm_tuning_log', 'INSERT') AS compliance_tuning,
             has_table_privilege('app_staff', 'compliance.appeal', 'INSERT') AS staff_appeal,
             has_table_privilege('app_compliance', 'compliance.appeal', 'UPDATE') AS compliance_appeal,
             has_table_privilege('app_staff', 'compliance.sanctions_screen', 'INSERT') AS staff_screen_insert,
             has_column_privilege('app_staff', 'compliance.sanction_event', 'lifted_at', 'UPDATE') AS staff_lift`
    expect(p).toEqual({
      staff_dispose: false, compliance_dispose: true,
      staff_tm_update: false, compliance_tm_update: true,
      staff_tm_insert: true,
      staff_tuning: false, compliance_tuning: true,
      staff_appeal: false, compliance_appeal: true,
      staff_screen_insert: true,
      staff_lift: true,
    })
  })

  it('app_compliance is app_staff plus the case data: it inherits, and app_login may SET it without inheriting', async () => {
    const rows = await db.admin<{ member: string; of: string; inherit: boolean; set: boolean }[]>`
      SELECT r.rolname AS member, g.rolname AS of, m.inherit_option AS inherit, m.set_option AS set
        FROM pg_auth_members m JOIN pg_roles r ON r.oid = m.member JOIN pg_roles g ON g.oid = m.roleid
       WHERE g.rolname = 'app_compliance' OR (r.rolname = 'app_compliance')`
    expect(rows).toContainEqual({ member: 'app_compliance', of: 'app_staff', inherit: true, set: false })
    expect(rows).toContainEqual({ member: 'app_login', of: 'app_compliance', inherit: false, set: true })
    const [r] = await db.admin<{ login: boolean; bypass: boolean }[]>`SELECT rolcanlogin AS login, rolbypassrls AS bypass FROM pg_roles WHERE rolname = 'app_compliance'`
    expect(r).toEqual({ login: false, bypass: false })
  })
})

describe('LOUD · a desk session is refused the moved data with 42501, never answered empty', () => {
  it.each([
    ['sanctions_screen', 'result'],
    ['tm_alert', 'evidence'],
    ['tm_tuning_log', 'rationale'],
    ['appeal', 'decision'],
    ['kyb_ubo', 'name_hash'],
    ['kyb_check', 'collected'],
    ['screen_review', 'note'],
    ['sanction_event', 'trigger'],
    ['provenance_declaration', 'counterparty'],
  ])('compliance.%s.%s', async (table, col) => {
    expect(await sqlstate(db.as('app_staff', DESK, (tx) => tx.unsafe(`SELECT ${col} FROM compliance.${table} LIMIT 1`)))).toBe('42501')
    expect(await sqlstate(db.as('app_staff', DESK, (tx) => tx.unsafe(`SELECT * FROM compliance.${table} LIMIT 1`)))).toBe('42501')
    const read = await db.as('app_compliance', COMPLIANCE, (tx) => tx.unsafe(`SELECT ${col} FROM compliance.${table}`))
    expect(read.length).toBeGreaterThan(0)
  })

  it('a desk session cannot dispose a screen, disposition an alert or file an appeal; compliance can', async () => {
    const dispose = (tx: Sql) => tx`
      UPDATE compliance.sanctions_screen SET disposition = 'reviewed', disposed_by = ${userId}, disposed_at = ops.now(), disposition_outcome = 'false_positive'
       WHERE id = ${screenId} RETURNING id`
    expect(await sqlstate(db.as('app_staff', DESK, dispose))).toBe('42501')
    expect(await sqlstate(db.as('app_staff', DESK, (tx) => tx`UPDATE compliance.tm_alert SET owner_user_id = ${userId}`))).toBe('42501')
    expect(await sqlstate(db.as('app_staff', DESK, (tx) => tx`INSERT INTO compliance.tm_tuning_log (rule, before, after, rationale) VALUES ('TM2', '{}', '{}', 'x')`))).toBe('42501')
    // compliance, in a rolled-back probe: the disposition lands (0906's policy still binds it).
    const disposed = await rolledBack('app_compliance', COMPLIANCE, dispose)
    expect(disposed).toHaveLength(1)
  })
})

describe('GUARDS · the predicates answer with the owner\'s rights (the fail-open hazard)', () => {
  it('party_trading_blocked is TRUE for an undisposed hit under a desk session and a market-board session', async () => {
    const ask = (ctx: { roleSlug: string | null }, id: string) =>
      db.as('app_staff', ctx, (tx) => tx<{ hit: boolean }[]>`SELECT market.party_trading_blocked(${id}::uuid) AS hit`).then((r) => r[0].hit)
    expect(await ask(DESK, blocked.id)).toBe(true)
    expect(await ask(BOARD, blocked.id)).toBe(true)
    expect(await ask(DESK, suspended.id)).toBe(true)
    expect(await ask(DESK, clean.id)).toBe(false)
    // …and under a customer session (a seller's g_listed, a buyer's slice).
    const tenant = await db.as('app_tenant', { tenantId: clean.id }, (tx) => tx<{ hit: boolean }[]>`SELECT market.party_trading_blocked(${blocked.id}::uuid) AS hit`)
    expect(tenant[0].hit).toBe(true)
  })

  it('seller_is_suspended is TRUE for a suspended seller under a desk session', async () => {
    const r = await db.as('app_staff', DESK, (tx) => tx<{ s: boolean; c: boolean }[]>`
      SELECT market.seller_is_suspended(${suspended.id}::uuid) AS s, market.seller_is_suspended(${clean.id}::uuid) AS c`)
    expect(r[0]).toEqual({ s: true, c: false })
  })

  it('ubo_overlap is TRUE for a shared owner under a desk session, and no customer may ask', async () => {
    const r = await db.as('app_staff', DESK, (tx) => tx<{ shared: boolean; none: boolean }[]>`
      SELECT compliance.ubo_overlap(${seller.id}::uuid, ${buyer.id}::uuid) AS shared, compliance.ubo_overlap(${seller.id}::uuid, ${clean.id}::uuid) AS none`)
    expect(r[0]).toEqual({ shared: true, none: false })
    expect(await sqlstate(db.as('app_tenant', { tenantId: seller.id }, (tx) => tx`SELECT compliance.ubo_overlap(${seller.id}::uuid, ${buyer.id}::uuid)`))).toBe('42501')
  })

  it('open_alert_id finds the open TM4 alert for the staff-shaped payout path, and no customer may ask', async () => {
    const r = await db.as('app_staff', BOARD, (tx) => tx<{ id: string | null; other: string | null }[]>`
      SELECT compliance.open_alert_id('TM4', ${seller.id}::uuid, 'reason', 'holder_name_mismatch')::text AS id,
             compliance.open_alert_id('TM4', ${seller.id}::uuid, 'reason', 'jurisdiction_mismatch')::text AS other`)
    expect(r[0]).toEqual({ id: alertId, other: null })
    expect(await sqlstate(db.as('app_tenant', { tenantId: seller.id }, (tx) => tx`SELECT compliance.open_alert_id('TM4', ${seller.id}::uuid, 'reason', 'x')`))).toBe('42501')
  })
})

describe('COUNTS · case_queue_counts answers compliance and the officers, and refuses every other seat', () => {
  it.each([
    ['app_staff', 'officer_ceo'],
    ['app_staff', 'officer_fin'],
    ['app_compliance', 'compliance'],
    ['app_compliance', 'head_compliance'],
  ] as const)('%s as %s reads the counts', async (role, seat) => {
    const r = await db.as(role, { roleSlug: seat }, (tx) => tx<{ sanctions_open: string; tm_open: string; appeals_open: string }[]>`SELECT * FROM compliance.case_queue_counts()`)
    expect(r[0]).toMatchObject({ sanctions_open: '1', tm_open: '1', appeals_open: '1' })
  })

  it.each(['desk', 'desk_lead', 'ops_admin', ''])('a %s seat is refused 42501', async (seat) => {
    expect(await sqlstate(db.as('app_staff', { roleSlug: seat }, (tx) => tx`SELECT * FROM compliance.case_queue_counts()`))).toBe('42501')
  })
})

describe('PATHS · the staff-shaped statements outside compliance stay green', () => {
  it('onboarding: the owner add writes its screen (returning id) and the owner; the applicant read counts owners', async () => {
    const out = await rolledBack('app_staff', BOARD, async (tx) => {
      const [s] = await tx<{ id: string }[]>`
        INSERT INTO compliance.sanctions_screen (tenant_id, subject_type, subject_ref, lists, result)
        VALUES (${seller.id}, 'ubo', ${HASH}, ARRAY['OFAC']::compliance.sanctions_list[], 'clear') RETURNING id`
      await tx`
        INSERT INTO compliance.kyb_ubo (tenant_id, kyb_check_id, name_hash, share_pct, pep, sanctions_screen_id)
        SELECT k.tenant_id, k.id, ${'c'.repeat(64)}, 10, false, ${s.id}::uuid FROM compliance.kyb_check k WHERE k.id = ${sellerCheck} AND k.tenant_id = ${seller.id}`
      const [applicant] = await tx<{ n: string; status: string }[]>`
        SELECT k.status, (SELECT count(*)::text FROM compliance.kyb_ubo u WHERE u.kyb_check_id = k.id) AS n
          FROM compliance.kyb_check k WHERE k.id = ${sellerCheck}`
      const [liveness] = await tx<{ id: string }[]>`
        UPDATE compliance.kyb_check SET video_liveness_at = ops.now() WHERE id = ${sellerCheck} AND tenant_id = ${seller.id} RETURNING id::text AS id`
      return { screen: s.id, applicant, liveness: liveness.id }
    })
    expect(out.screen).toMatch(/^[0-9a-f-]{36}$/)
    expect(out.applicant).toEqual({ status: 'pending', n: '2' })
    expect(out.liveness).toBe(sellerCheck)
  })

  it('TM4 and TM6: a staff-shaped session raises an alert and reads back its id; TM6 inserts without one', async () => {
    const out = await rolledBack('app_staff', BOARD, async (tx) => {
      const [made] = await tx<{ id: string }[]>`
        INSERT INTO compliance.tm_alert (rule, subject_tenant_id, evidence) VALUES ('TM4', ${buyer.id}, jsonb_build_object('reason', 'jurisdiction_mismatch'::text)) RETURNING id::text AS id`
      const [joined] = await tx<{ id: string | null }[]>`SELECT compliance.open_alert_id('TM4', ${buyer.id}::uuid, 'reason', 'jurisdiction_mismatch')::text AS id`
      await tx`INSERT INTO compliance.tm_alert (rule, subject_tenant_id, evidence) VALUES ('TM6', ${buyer.id}, '{}'::jsonb)`
      return { made: made.id, joined: joined.id }
    })
    expect(out.joined).toBe(out.made)
  })

  it('desk: the attestation poll suspends once; the precheck reads the declaration; the payout guard reads an open re-verification', async () => {
    const out = await rolledBack('app_staff', DESK, async (tx) => {
      const open = await tx<{ id: string }[]>`
        SELECT id FROM compliance.sanction_event WHERE tenant_id = ${seller.id} AND lifted_at IS NULL AND step IN ('suspended', 'delisted') LIMIT 1`
      await tx`INSERT INTO compliance.sanction_event (tenant_id, step, trigger, evidence, at) VALUES (${clean.id}, 'suspended', 'attestation_hard_fail', '{}'::jsonb, ops.now())`
      const [decl] = await tx<{ present: boolean; broker: boolean }[]>`
        SELECT count(*) > 0 AS present, coalesce(bool_or(d.from_credit_broker), false) AS broker FROM compliance.provenance_declaration d WHERE d.listing_id = ${listingId}`
      const [held] = await tx<{ hit: boolean }[]>`
        SELECT EXISTS (SELECT 1 FROM compliance.kyb_check k WHERE k.tenant_id = ${seller.id} AND k.status = 'pending' AND k.event_trigger IS NOT NULL) AS hit`
      return { open: open.length, decl, held: held.hit }
    })
    expect(out).toEqual({ open: 0, decl: { present: true, broker: false }, held: true })
  })

  it('the wizard and the inbox: the amber review is written and its hold read back without the note', async () => {
    const out = await rolledBack('app_staff', BOARD, async (tx) => {
      await tx`INSERT INTO compliance.screen_review (tenant_id, listing_id, band, opened_at, due_at) VALUES (${seller.id}, ${listingId}, 'amber', ops.now(), ops.now() + interval '4 hours')`
      return tx<{ outcome: string | null }[]>`
        SELECT r.id::text, r.opened_at, r.due_at, r.outcome FROM compliance.screen_review r WHERE r.listing_id = ${listingId} ORDER BY r.opened_at DESC LIMIT 1`
    })
    expect(out[0].outcome).toBeNull()
  })
})

describe('BARRIER · membership carries the barrier and nothing past it', () => {
  it('app_compliance reads no index_quarterly_review alert (0705 is TO app_staff and binds its members)', async () => {
    const r = await db.as('app_compliance', COMPLIANCE, (tx) =>
      tx<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.internal_alert WHERE subject_ref LIKE 'index_quarterly_review:%'`)
    expect(r[0].n).toBe(0)
  })

  it('a bare app_login reads no case table', async () => {
    expect(await sqlstate(db.login`SELECT id FROM compliance.tm_alert LIMIT 1`)).toBe('42501')
    expect(await sqlstate(db.login`SELECT id FROM compliance.sanctions_screen LIMIT 1`)).toBe('42501')
  })
})
