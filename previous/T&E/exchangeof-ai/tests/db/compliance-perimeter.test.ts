/* The compliance perimeter (0906_compliance_perimeter.sql) and the carve-out signature
   (0803_carve_out_signature.sql) — SECURITY-R1 SEC-008, SEC-025, SEC-031, SEC-043, SEC-052,
   SEC-053 — against a real Postgres clone, through the same actions the pages call where an
   action exists (a mocked request session; everything below it real).

     SEC-008  the disposition could not be saved at all (0012 revokes UPDATE, no column grant —
              proven here by putting the pre-0906 grants back); now it is saved once, by column
              grant and a RESTRICTIVE policy; a disposed hit opens the SELLER halt for that
              organisation only; the nightly job pages an analyst and opens no halt.
     SEC-025  compliance.screen_attempt is append-only, staff-written, invisible to tenants.
     SEC-031  0803's trigger: the terms never change, a signing names a second person and a
              carve_out_signature document of the provider, and stamps terms_sha256 itself;
              staff may only apply. The action refuses the proposer and a non-authority.
     SEC-043  the tenant reads its own compliance rows without the analyst's free text.
     SEC-052  staff cannot write a distress attestation; every new one is the seller's own,
              with its document; the hold decision is bound to the review's own listing.
     SEC-053  one appeal per ladder step, filed under the step's own organisation.

   The application modules read DATABASE_URL at import, so the clone's URLs are installed
   before they are imported (dynamic imports in beforeAll). */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { testDatabase } from '../helpers/db'
import { addMember, makeCommitment, makeDocument, makeInstrumentRule, makeListing, makeTenant, makeUser, singletonTenant, type TenantRow } from '../helpers/factories'

const sessionState = vi.hoisted(() => ({ current: null as null | Record<string, unknown> }))
vi.mock('@/lib/auth/session', () => {
  class NotSignedIn extends Error {
    constructor() {
      super('not_signed_in')
      this.name = 'NotSignedIn'
    }
  }
  class NotPermitted extends Error {
    readonly code: string
    constructor(code: string) {
      super(code)
      this.name = 'NotPermitted'
      this.code = code
    }
  }
  return {
    NotSignedIn,
    NotPermitted,
    getSession: async () => sessionState.current,
    requireSession: async () => {
      if (!sessionState.current) throw new NotSignedIn()
      return sessionState.current
    },
  }
})
vi.mock('next/cache', () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }))

const db = testDatabase('compliance_perimeter')
const EPOCH = '2026-09-14T09:00:00.000Z'

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${db.name}`
  return u.toString()
}

async function stateOf(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    return (e as { code?: string }).code ?? 'no-sqlstate'
  }
}

async function messageOf(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    return String((e as { message?: string }).message ?? '')
  }
}

type Mod = {
  client: typeof import('@/lib/db/client')
  adapters: typeof import('@/adapters')
  jobs: typeof import('@/lib/jobs/compliance')
  sanctions: typeof import('@/lib/actions/compliance/sanctions')
  holds: typeof import('@/lib/actions/compliance/holds')
  appeals: typeof import('@/lib/actions/compliance/appeals')
  carveOuts: typeof import('@/lib/actions/provider/carve-outs')
  clock: typeof import('@/lib/clock')
}
let m: Mod

let staffOrg: TenantRow
let staffUser: string
let customer: TenantRow
let owner: string

const IDLE = { status: 'idle' } as never
let keyN = 0
const key = () => `perimeter-key-${String(++keyN).padStart(4, '0')}`
function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.set(k, v)
  return f
}

function staffSession(): Record<string, unknown> {
  return {
    sessionId: 'perimeter-session',
    userId: staffUser,
    name: 'Compliance Officer',
    email: 'compliance@perimeter.example',
    status: 'active',
    locale: 'en',
    organizationId: staffOrg.id,
    organizationName: 'Exchange of AI (staff)',
    role: 'compliance',
    orgType: 'te_staff',
    kybTier: 'T0',
    memberships: [],
    impersonatedBy: null,
    ip: null,
    stepUpAt: new m.clock.SystemClock().now().toISOString(),
  }
}

async function screen(tenantId: string, result: 'hit' | 'near_miss' | 'clear'): Promise<string> {
  const [row] = await db.migrator<{ id: string }[]>`
    INSERT INTO compliance.sanctions_screen (tenant_id, subject_type, subject_ref, lists, result)
    VALUES (${tenantId}, 'org', ${tenantId}, ARRAY['OFAC']::compliance.sanctions_list[], ${result}::compliance.screen_result) RETURNING id::text`
  return row.id
}

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  process.env.MOCK_CLOCK = '1'
  process.env.APP_ENV = 'dev'
  m = {
    client: await import('@/lib/db/client'),
    adapters: await import('@/adapters'),
    jobs: await import('@/lib/jobs/compliance'),
    sanctions: await import('@/lib/actions/compliance/sanctions'),
    holds: await import('@/lib/actions/compliance/holds'),
    appeals: await import('@/lib/actions/compliance/appeals'),
    carveOuts: await import('@/lib/actions/provider/carve-outs'),
    clock: await import('@/lib/clock'),
  }
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${EPOCH}, now())
             ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
  })
  await m.client.loadClockOverride()
  await m.adapters.adapters()

  staffOrg = await singletonTenant(db, 'te_staff')
  staffUser = await makeUser(db, { name: 'Perimeter Compliance' })
  await addMember(db, staffOrg.id, staffUser, 'compliance')
  customer = await makeTenant(db, { kybTier: 'T2', name: 'Perimeter Customer' })
  owner = await makeUser(db, { name: 'Perimeter Owner' })
  await addMember(db, customer.id, owner, 'owner')
}, 120_000)

beforeEach(() => {
  sessionState.current = staffSession()
})

afterAll(async () => {
  await m?.client.closeDb()
})

/* ── SEC-008 ───────────────────────────────────────────────────────────────────────────── */

describe('0906 §1 — a sanctions disposition is saved, once (SEC-008)', () => {
  it('before 0906 it could not be saved at all: with the pre-0906 grants back, the UPDATE is 42501', async () => {
    const id = await screen(customer.id, 'near_miss')
    await db.migrator`REVOKE UPDATE (disposition, disposed_by, disposed_at) ON compliance.sanctions_screen FROM app_staff`
    try {
      const code = await stateOf(
        db.as('app_staff', { userId: staffUser }, (tx) =>
          tx`UPDATE compliance.sanctions_screen SET disposition = 'reviewed', disposed_by = ${staffUser}, disposed_at = ops.now() WHERE id = ${id}`),
      )
      expect(code).toBe('42501')
    } finally {
      await db.migrator`GRANT UPDATE (disposition, disposed_by, disposed_at) ON compliance.sanctions_screen TO app_staff`
    }
  })

  it('staff dispose once; a second disposition finds no row; the screen itself stays append-only', async () => {
    const id = await screen(customer.id, 'near_miss')
    const dispose = () =>
      db.as('app_staff', { userId: staffUser }, async (tx) =>
        (await tx`UPDATE compliance.sanctions_screen SET disposition = 'reviewed', disposed_by = ${staffUser}, disposed_at = ops.now() WHERE id = ${id}`).count)
    expect(await dispose()).toBe(1)
    expect(await dispose()).toBe(0)
    expect(await stateOf(db.as('app_staff', { userId: staffUser }, (tx) => tx`UPDATE compliance.sanctions_screen SET result = 'clear' WHERE id = ${id}`))).toBe('42501')
  })

  it('an incomplete disposition (no moment) is refused by the policy’s check', async () => {
    const id = await screen(customer.id, 'near_miss')
    const code = await stateOf(
      db.as('app_staff', { userId: staffUser }, (tx) => tx`UPDATE compliance.sanctions_screen SET disposition = 'reviewed', disposed_by = ${staffUser} WHERE id = ${id}`),
    )
    expect(code).toBe('42501')
  })

  it('the action: a disposed HIT opens the seller halt for that organisation only; a second disposition is `already_decided`', async () => {
    const hit = await makeTenant(db, { kybTier: 'T2', name: 'Hit Holdings' })
    const id = await screen(hit.id, 'hit')
    const first = await m.sanctions.disposeScreenAction(IDLE, form({ idempotencyKey: key(), screenId: id, disposition: 'Confirmed against the list entry.' }))
    expect(first).toMatchObject({ status: 'ok', code: 'sanctions_hit_frozen' })
    const halts = await db.migrator<{ scope: string; scope_ref: string; halted_by: string; trigger: string; evidence: { sanctions_screen_id: string } }[]>`
      SELECT scope::text AS scope, scope_ref, halted_by::text AS halted_by, trigger, evidence FROM ops.halt WHERE scope_ref = ${hit.id} AND restored_at IS NULL`
    expect(halts).toEqual([{ scope: 'seller', scope_ref: hit.id, halted_by: staffUser, trigger: 'sanctions_hit', evidence: { sanctions_screen_id: id } }])
    const venueWide = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.halt WHERE scope IN ('settlement_run', 'all') AND restored_at IS NULL`
    expect(venueWide[0].n).toBe(0)
    const [row] = await db.migrator<{ disposed_by: string; disposed_at: unknown }[]>`SELECT disposed_by::text AS disposed_by, disposed_at FROM compliance.sanctions_screen WHERE id = ${id}`
    expect(row.disposed_by).toBe(staffUser)
    expect(row.disposed_at).not.toBeNull()

    const second = await m.sanctions.disposeScreenAction(IDLE, form({ idempotencyKey: key(), screenId: id, disposition: 'Again.' }))
    expect(second).toMatchObject({ status: 'refused', code: 'already_decided' })
  })

  it('fix round (verifier 3 #11): a hit disposed as a FALSE POSITIVE opens no halt, keeps its outcome, and no longer blocks trading', async () => {
    const hit = await makeTenant(db, { kybTier: 'T2', name: 'False Positive Holdings' })
    const id = await screen(hit.id, 'hit')
    const [blockedBefore] = await db.migrator<{ b: boolean }[]>`SELECT market.party_trading_blocked(${hit.id}::uuid) AS b`
    expect(blockedBefore.b).toBe(true)
    const out = await m.sanctions.disposeScreenAction(IDLE, form({ idempotencyKey: key(), screenId: id, disposition: 'Different entity: other registration number.', outcome: 'false_positive' }))
    expect(out).toMatchObject({ status: 'ok', code: 'sanctions_disposed' })
    expect(await db.migrator`SELECT 1 FROM ops.halt WHERE scope_ref = ${hit.id}`).toHaveLength(0)
    const [row] = await db.migrator<{ o: string }[]>`SELECT disposition_outcome AS o FROM compliance.sanctions_screen WHERE id = ${id}`
    expect(row.o).toBe('false_positive')
    const [blockedAfter] = await db.migrator<{ b: boolean }[]>`SELECT market.party_trading_blocked(${hit.id}::uuid) AS b`
    expect(blockedAfter.b).toBe(false)
    // The chain holds the disposition's intent row, written before the disposition itself.
    const rows = await db.migrator<{ detail: Record<string, unknown> }[]>`
      SELECT detail FROM ops.audit_event WHERE action = 'compliance.sanctions.dispose' AND resource_id = ${id} ORDER BY id`
    expect(rows[0].detail).toMatchObject({ stage: 'intent', outcome: 'false_positive' })
    // A runtime disposition of a hit without an outcome is refused by the policy.
    const bare = await screen(hit.id, 'hit')
    expect(await stateOf(db.as('app_staff', { userId: staffUser }, (tx) =>
      tx`UPDATE compliance.sanctions_screen SET disposition = 'x', disposed_by = ${staffUser}, disposed_at = ops.now() WHERE id = ${bare}`))).toBe('42501')
  })

  it('the action: a second hit on an organisation under an open seller halt opens no second halt', async () => {
    const hit = await makeTenant(db, { kybTier: 'T2', name: 'Twice Hit Holdings' })
    for (const id of [await screen(hit.id, 'hit'), await screen(hit.id, 'hit')]) {
      await m.sanctions.disposeScreenAction(IDLE, form({ idempotencyKey: key(), screenId: id, disposition: 'Confirmed.' }))
    }
    const halts = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.halt WHERE scope = 'seller' AND scope_ref = ${hit.id} AND restored_at IS NULL`
    expect(halts[0].n).toBe(1)
  })

  it('the nightly job pages an analyst on a raw hit and opens no halt (debt #36 closed)', async () => {
    // `SANCTIONED…` is the mock adapter's hit trigger (adapters/mock/sanctions.ts).
    const sanctioned = await makeTenant(db, { name: 'SANCTIONED PERIMETER LLC', jurisdiction: 'RU' })
    const summary = await m.jobs.sanctionsDelta()
    expect(summary.detail.hits).toBeGreaterThanOrEqual(1)
    const [s] = await db.migrator<{ id: string }[]>`SELECT id::text FROM compliance.sanctions_screen WHERE tenant_id = ${sanctioned.id} AND result = 'hit'`
    expect(s).toBeDefined()
    const alerts = await db.migrator<{ title: string; body: string }[]>`SELECT title, body FROM ops.internal_alert WHERE subject_ref = ${`sanctions_screen:${s.id}`}`
    expect(alerts).toHaveLength(1)
    expect(alerts[0].title).toBe('sanctions_hit')
    expect(alerts[0].body).not.toContain('SANCTIONED')
    const halts = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.halt WHERE scope_ref = ${sanctioned.id}`
    expect(halts[0].n).toBe(0)
  })
})

/* ── SEC-025 ───────────────────────────────────────────────────────────────────────────── */

describe('0906 §2 — compliance.screen_attempt is append-only and the platform’s (SEC-025)', () => {
  let listing: string
  beforeAll(async () => {
    listing = await makeListing(db, customer.id, await makeCommitment(db, customer.id), await makeInstrumentRule(db), { state: 'intake', corridorStatus: null, screenBand: null })
  })
  const insert = (tx: import('../helpers/db').Sql) =>
    tx`INSERT INTO compliance.screen_attempt (tenant_id, surface, listing_id, band, ratio, price_per_unit, currency, comparator_kind, attempted_by)
       VALUES (${customer.id}, 'listing', ${listing}, 'red', 0.3000, 12.5, 'USD', 'list_rate_equivalent', ${staffUser}) RETURNING id::text AS id`

  it('staff write an attempt; nobody updates or deletes one', async () => {
    const [row] = await db.as('app_staff', { userId: staffUser }, (tx) => insert(tx))
    expect(row.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(await stateOf(db.as('app_staff', { userId: staffUser }, (tx) => tx`UPDATE compliance.screen_attempt SET band = 'green' WHERE id = ${row.id}`))).toBe('42501')
    expect(await stateOf(db.as('app_staff', { userId: staffUser }, (tx) => tx`DELETE FROM compliance.screen_attempt WHERE id = ${row.id}`))).toBe('42501')
  })

  it('the screened organisation can neither read nor write its attempts', async () => {
    expect(await stateOf(db.as('app_tenant', { tenantId: customer.id, userId: owner }, (tx) => tx`SELECT band FROM compliance.screen_attempt`))).toBe('42501')
    expect(await stateOf(db.as('app_tenant', { tenantId: customer.id, userId: owner }, (tx) => insert(tx)))).toBe('42501')
  })

  it('the regulator reads them; the table carries the policies every tenant_id table does', async () => {
    const rows = await db.as('app_regulator', { userId: null }, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM compliance.screen_attempt`)
    expect(rows[0].n).toBeGreaterThanOrEqual(1)
    const policies = await db.migrator<{ polname: string }[]>`SELECT polname FROM pg_policy WHERE polrelid = 'compliance.screen_attempt'::regclass ORDER BY 1`
    expect(policies.map((p) => p.polname)).toEqual(['migrator_all', 'reg_r', 'staff_i', 'staff_r', 'tenant_rw'])
  })
})

/* ── SEC-053 ───────────────────────────────────────────────────────────────────────────── */

describe('0906 §3 — one appeal per ladder step, under the step’s own organisation (SEC-053)', () => {
  async function ladderStep(tenantId: string): Promise<string> {
    const [row] = await db.migrator<{ id: string }[]>`
      INSERT INTO compliance.sanction_event (tenant_id, step, trigger, authority_user_id) VALUES (${tenantId}, 'warning', 'exhibit', ${staffUser}) RETURNING id::text`
    return row.id
  }

  it('the database refuses a second appeal of one step (23505)', async () => {
    const event = await ladderStep(customer.id)
    await db.migrator`INSERT INTO compliance.appeal (tenant_id, sanction_event_id) VALUES (${customer.id}, ${event})`
    expect(await stateOf(db.migrator`INSERT INTO compliance.appeal (tenant_id, sanction_event_id) VALUES (${customer.id}, ${event})`)).toBe('23505')
  })

  it('the action files under the event’s organisation whatever the form says, and a second filing is `already_decided`', async () => {
    const event = await ladderStep(customer.id)
    const other = await makeTenant(db, { kybTier: 'T1' })
    expect(await m.appeals.fileAppealAction(IDLE, form({ idempotencyKey: key(), sanctionEventId: event, tenantId: other.id }))).toMatchObject({ status: 'refused', code: 'not_found' })
    expect(await m.appeals.fileAppealAction(IDLE, form({ idempotencyKey: key(), sanctionEventId: event }))).toMatchObject({ status: 'ok', code: 'appeal_filed' })
    const rows = await db.migrator<{ tenant_id: string }[]>`SELECT tenant_id::text AS tenant_id FROM compliance.appeal WHERE sanction_event_id = ${event}`
    expect(rows).toEqual([{ tenant_id: customer.id }])
    expect(await m.appeals.fileAppealAction(IDLE, form({ idempotencyKey: key(), sanctionEventId: event }))).toMatchObject({ status: 'refused', code: 'already_decided' })
  })
})

/* ── SEC-043 ───────────────────────────────────────────────────────────────────────────── */

describe('0906 §4 — the tenant reads its own compliance rows without the analyst’s words (SEC-043)', () => {
  beforeAll(async () => {
    await db.migrator`INSERT INTO compliance.kyb_check (tenant_id, tier_requested, status, collected, vendor_ref, adverse_media_result, event_trigger)
                      VALUES (${customer.id}, 'T2', 'failed', '{"reject_reason":"analyst words"}', 'vendor-1', 'adverse', 'payout_destination_change')`
    await db.migrator`INSERT INTO compliance.sanction_event (tenant_id, step, trigger, evidence, authority_user_id)
                      VALUES (${customer.id}, 'warning', 'analyst trigger', '{"note":"analyst evidence"}', ${staffUser})`
    await db.migrator`INSERT INTO desk.lead (tenant_id, side, note, owner_user_id) VALUES (${customer.id}, 'seller', 'desk words', ${staffUser})`
  })
  const asOwner = (q: string) => db.as('app_tenant', { tenantId: customer.id, userId: owner, roleSlug: 'owner' }, (tx) => tx.unsafe(q))

  it.each([
    ['compliance.kyb_check', 'collected'],
    ['compliance.kyb_check', 'adverse_media_result'],
    ['compliance.kyb_check', 'event_trigger'],
    ['compliance.kyb_check', 'vendor_ref'],
    ['compliance.screen_review', 'note'],
    ['compliance.screen_review', 'reviewed_by'],
    ['compliance.sanction_event', 'evidence'],
    ['compliance.sanction_event', 'authority_user_id'],
    ['compliance.sanction_event', 'trigger'],
    ['desk.lead', 'note'],
    ['desk.lead', 'owner_user_id'],
  ])('%s.%s → 42501 for the organisation it is about', async (rel, col) => {
    expect(await stateOf(asOwner(`SELECT ${col} FROM ${rel}`))).toBe('42501')
  })

  it('every read the application makes as the tenant still answers — its own rows, the other columns', async () => {
    const [k] = await asOwner('SELECT count(*)::int AS n FROM compliance.kyb_check WHERE status = \'failed\'')
    expect(k.n).toBe(1)
    const [e] = await asOwner("SELECT count(*)::int AS n FROM compliance.sanction_event WHERE lifted_at IS NULL AND step IN ('warning', 'suspended')")
    expect(e.n).toBeGreaterThanOrEqual(1)
    const [r] = await asOwner('SELECT count(*)::int AS n FROM compliance.screen_review WHERE outcome IS NULL')
    expect(r.n).toBeGreaterThanOrEqual(0)
    const [s] = await asOwner(`SELECT market.seller_is_suspended('${customer.id}') AS s`)
    expect(s.s).toBe(false)
  })

  // LP-6 (0907): the analyst's words are compliance's alone — app_compliance reads every column,
  // app_staff (the desk, officers, ops) no longer reads this one (tests/db/staff-case-perimeter.test.ts).
  it('compliance keeps every column', async () => {
    const rows = await db.as('app_compliance', { userId: staffUser, roleSlug: 'compliance' }, (tx) => tx<{ c: unknown }[]>`SELECT collected AS c FROM compliance.kyb_check WHERE tenant_id = ${customer.id}`)
    expect(JSON.stringify(rows)).toContain('analyst words')
  })
})

/* ── SEC-052 ───────────────────────────────────────────────────────────────────────────── */

describe('0906 §5 — the distress attestation is the seller’s own signed document (SEC-052)', () => {
  let seller: TenantRow
  let sellerUser: string
  let amberA: string
  let amberB: string
  let docA: string
  let reviewA: string
  let reviewB: string

  beforeAll(async () => {
    seller = await makeTenant(db, { kybTier: 'T2', name: 'Amber Seller' })
    sellerUser = await makeUser(db)
    await addMember(db, seller.id, sellerUser, 'signing_officer')
    const rule = await makeInstrumentRule(db)
    amberA = await makeListing(db, seller.id, await makeCommitment(db, seller.id), rule, { state: 'intake', screenBand: 'amber' })
    amberB = await makeListing(db, seller.id, await makeCommitment(db, seller.id), rule, { state: 'intake', screenBand: 'amber' })
    docA = await makeDocument(db, seller.id, 'distress_attestation')
    const review = async (listing: string) =>
      (await db.migrator<{ id: string }[]>`INSERT INTO compliance.screen_review (tenant_id, listing_id, band, due_at) VALUES (${seller.id}, ${listing}, 'amber', ops.now() + interval '4 hours') RETURNING id::text`)[0].id
    reviewA = await review(amberA)
    reviewB = await review(amberB)
  })

  const asSeller = (fn: (tx: import('../helpers/db').Sql) => Promise<unknown>) => db.as('app_tenant', { tenantId: seller.id, userId: sellerUser }, fn)

  it('staff cannot write one (42501)', async () => {
    expect(await stateOf(db.as('app_staff', { userId: staffUser }, (tx) =>
      tx`INSERT INTO compliance.distress_attestation (tenant_id, listing_id, expiry_within_days, signed_by, document_id) VALUES (${seller.id}, ${amberA}, 30, ${staffUser}, ${docA})`))).toBe('42501')
  })

  it('the seller’s session writes one only with its own document, for its own listing, signed by the person whose session it is', async () => {
    expect(await messageOf(asSeller((tx) => tx`INSERT INTO compliance.distress_attestation (tenant_id, listing_id, expiry_within_days, signed_by) VALUES (${seller.id}, ${amberA}, 30, ${sellerUser})`)))
      .toMatch(/^attestation_from_seller/)
    const someoneElse = await makeUser(db)
    expect(await messageOf(asSeller((tx) => tx`INSERT INTO compliance.distress_attestation (tenant_id, listing_id, expiry_within_days, signed_by, document_id) VALUES (${seller.id}, ${amberA}, 30, ${someoneElse}, ${docA})`)))
      .toMatch(/^attestation_from_seller/)
    expect(await stateOf(asSeller((tx) => tx`INSERT INTO compliance.distress_attestation (tenant_id, listing_id, expiry_within_days, signed_by, document_id) VALUES (${seller.id}, ${amberA}, 30, ${sellerUser}, ${docA})`))).toBeNull()
  })

  it('compliance’s old attestation action is a refusal, audited', async () => {
    const state = await m.holds.recordDistressAttestationAction(IDLE, form({ idempotencyKey: key(), listingId: amberB, tenantId: seller.id, expiryWithinDays: '30' }))
    expect(state).toMatchObject({ status: 'refused', code: 'attestation_from_seller' })
    const rows = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM compliance.distress_attestation WHERE listing_id = ${amberB}`
    expect(rows[0].n).toBe(0)
  })

  it('listing A’s attestation cannot release listing B’s hold; B without its own is `distress_attestation_required`', async () => {
    expect(await m.holds.decideHoldAction(IDLE, form({ idempotencyKey: key(), reviewId: reviewB, listingId: amberA, decision: 'release' }))).toMatchObject({ status: 'refused', code: 'not_found' })
    expect(await m.holds.decideHoldAction(IDLE, form({ idempotencyKey: key(), reviewId: reviewB, listingId: amberB, decision: 'release' }))).toMatchObject({ status: 'refused', code: 'distress_attestation_required' })
  })

  it('A’s hold is released on A’s own signed attestation, once', async () => {
    expect(await m.holds.decideHoldAction(IDLE, form({ idempotencyKey: key(), reviewId: reviewA, listingId: amberA, decision: 'release' }))).toMatchObject({ status: 'ok', code: 'hold_released' })
    expect(await m.holds.decideHoldAction(IDLE, form({ idempotencyKey: key(), reviewId: reviewA, decision: 'reject' }))).toMatchObject({ status: 'refused', code: 'already_decided' })
    const [r] = await db.migrator<{ outcome: string; reviewed_by: string }[]>`SELECT outcome, reviewed_by::text AS reviewed_by FROM compliance.screen_review WHERE id = ${reviewA}`
    expect(r).toEqual({ outcome: 'approved', reviewed_by: staffUser })
  })
})

/* ── SEC-031 ───────────────────────────────────────────────────────────────────────────── */

describe('0803 — the standing carve-out signature binds its terms (SEC-031)', () => {
  let provider: TenantRow
  let proposer: string
  let signer: string
  let bystander: string

  beforeAll(async () => {
    provider = await makeTenant(db, { orgType: 'provider', name: 'Perimeter Provider' })
    proposer = await makeUser(db, { name: 'Proposing Authority' })
    signer = await makeUser(db, { name: 'Second Authority' })
    bystander = await makeUser(db, { name: 'Owner, not an authority' })
    for (const u of [proposer, signer, bystander]) await addMember(db, provider.id, u, 'account_owner')
    for (const [u, name] of [[proposer, 'P. Authority'], [signer, 'S. Authority']] as const) {
      await db.migrator`
        INSERT INTO market.consent_authority (provider, instrument, provider_tenant_id, person_name, channel_established_independently, verified_at, provider_user_id)
        VALUES ('azure_foundry', 'azure_ptu', ${provider.id}, ${name}, true, ${EPOCH}, ${u})`
    }
  })

  const providerSession = (userId: string) => ({
    sessionId: 'provider-session',
    userId,
    organizationId: provider.id,
    orgType: 'provider',
    role: 'account_owner',
    ip: null,
    kybTier: 'T0',
    impersonatedBy: null,
  })
  async function propose(): Promise<string> {
    sessionState.current = providerSession(proposer)
    const out = await m.carveOuts.proposeCarveOutAction(IDLE, form({ idempotencyKey: key(), class: 'intra_group', capPerQuarter: '500000', capCurrency: 'USD', evidencePackAsConsentRecord: 'on' }))
    expect(out.status).toBe('ok')
    return (out as unknown as { data: { proposalId: string } }).data.proposalId
  }
  const sign = (userId: string, proposalId: string) => {
    sessionState.current = providerSession(userId)
    return m.carveOuts.signCarveOutAction(IDLE, form({ idempotencyKey: key(), proposalId }))
  }

  it('the proposer cannot sign; an owner who is not a verified authority cannot sign', async () => {
    const id = await propose()
    expect(await sign(proposer, id)).toMatchObject({ status: 'refused', code: 'signer_is_proposer' })
    expect(await sign(bystander, id)).toMatchObject({ status: 'refused', code: 'no_active_authority' })
    const [p] = await db.migrator<{ signed_at: unknown }[]>`SELECT signed_at FROM market.carve_out_proposal WHERE id = ${id}`
    expect(p.signed_at).toBeNull()
  })

  it('a second authority signs: the row’s terms_sha256 is the database’s hash of its terms, and the terms are frozen', async () => {
    const id = await propose()
    expect(await sign(signer, id)).toMatchObject({ status: 'ok', code: 'signed' })
    const [p] = await db.migrator<{ stamped: string; computed: string; signed_by: string }[]>`
      SELECT p.terms_sha256 AS stamped, market.carve_out_terms_sha256(p) AS computed, p.signed_by_user_id::text AS signed_by
        FROM market.carve_out_proposal p WHERE p.id = ${id}`
    expect(p.stamped).toMatch(/^[0-9a-f]{64}$/)
    expect(p.stamped).toBe(p.computed)
    expect(p.signed_by).toBe(signer)
    // Frozen for everyone, the migrator included: the terms, and the signature.
    expect(await messageOf(db.migrator`UPDATE market.carve_out_proposal SET cap_per_quarter = 9000000 WHERE id = ${id}`)).toMatch(/^carve_out_terms_frozen/)
    expect(await messageOf(db.migrator`UPDATE market.carve_out_proposal SET note = 'edited after signing' WHERE id = ${id}`)).toMatch(/^carve_out_signed_frozen/)
  })

  it('staff may apply a signed proposal, once, and change nothing else (42501 on the terms)', async () => {
    const id = await propose()
    await sign(signer, id)
    expect(await stateOf(db.as('app_staff', { userId: staffUser }, (tx) => tx`UPDATE market.carve_out_proposal SET class = 'anything' WHERE id = ${id}`))).toBe('42501')
    const applied = await db.as('app_staff', { userId: staffUser }, async (tx) =>
      (await tx`UPDATE market.carve_out_proposal SET applied_at = ops.now(), applied_by_user_id = ${staffUser} WHERE id = ${id}`).count)
    expect(applied).toBe(1)
    expect(await messageOf(db.as('app_staff', { userId: staffUser }, (tx) => tx`UPDATE market.carve_out_proposal SET applied_at = ops.now() + interval '1 day' WHERE id = ${id}`))).toMatch(/carve_out_signed_frozen/)
  })

  it('at the database, a proposer-signer, a signature for someone else and a document that is not the provider’s signature are refused', async () => {
    const id = await propose()
    const provDoc = await makeDocument(db, provider.id, 'carve_out_signature')
    const otherDoc = await makeDocument(db, customer.id, 'carve_out_signature')
    const tryAs = (userId: string, doc: string, signedBy: string = userId) =>
      messageOf(db.as('app_tenant', { tenantId: provider.id, userId }, (tx) =>
        tx`UPDATE market.carve_out_proposal SET signed_at = ops.now(), signed_document_id = ${doc}, signed_by_user_id = ${signedBy} WHERE id = ${id}`))
    expect(await tryAs(proposer, provDoc)).toMatch(/^carve_out_signer_is_proposer/)
    // The proposer's session cannot name the second authority as the signer either.
    expect(await tryAs(proposer, provDoc, signer)).toMatch(/^carve_out_signer_not_session/)
    expect(await tryAs(signer, otherDoc)).toMatch(/^carve_out_signature_document/)
    expect(await tryAs(signer, provDoc)).toBeNull()
  })
})

/* ── The waitlist queue shows why Approve refuses (SEC-L2's SEC-040 hand-off) ──────────────
   L2's `approveWaitlistEntryAction` refuses `email_unverified` until the applicant has
   confirmed their address. The queue reads that flag beside each entry — as staff, matched on
   the address without regard to case, exactly as the action matches it — so the officer sees
   the reason before pressing Approve. null: the applicant has no account yet. */
describe('the waitlist queue carries the applicant’s email confirmation', () => {
  it('true, false, and null when there is no account — matched without regard to case', async () => {
    const tag = key()
    const verified = `verified-${tag}@perimeter.example`
    const unverified = `unverified-${tag}@perimeter.example`
    const noAccount = `nobody-${tag}@perimeter.example`
    const v = await makeUser(db, { email: verified })
    await db.migrator`UPDATE auth."user" SET email_verified = true WHERE id = ${v}`
    await makeUser(db, { email: unverified })
    await db.migrator`INSERT INTO core.waitlist_entry (email, company) VALUES
      (${verified.toUpperCase()}, 'Verified Co'), (${unverified}, 'Unverified Co'), (${noAccount}, 'No Account Co')`
    const { pendingWaitlist } = await import('@/lib/queries/compliance/waitlist')
    const queue = await pendingWaitlist(staffSession() as never)
    const flag = new Map(queue.map((r) => [r.email.toLowerCase(), r.applicantEmailVerified]))
    expect(flag.get(verified)).toBe(true)
    expect(flag.get(unverified)).toBe(false)
    expect(flag.get(noAccount)).toBeNull()
  })
})
