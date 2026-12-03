/* The buyer's confirmation of a Mode 1 price and units, against a real database (founder
   decision 4, D4; founder answer Q-F5; migration 0606; decisions/buyer-confirm.md §11).

   Each block drives the real operations — the setting action, createMatch, the consent door, the
   confirmation act, the decline, the job — and then the database directly as the runtime roles,
   so each rule is seen holding at both layers:

     POLICY    append-only, the session's own person, an owner or an admin, a customer, a buyer
               somebody can buy for; latest by `seq`
     OPEN      a Mode 1 match of a buyer that chose the option opens a pending confirmation on the
               match's exact terms, due in two business days (the end of the day in the buyer's
               timezone); off → none, and the information mail
     WAIT      the consent door, the guard and a trigger refuse `buyer_confirmation_pending`
     ACT       confirm: a document under the buyer, the words' hash, the signer; the stale terms,
               the stale words, the wrong seat, the deadline
     EXITS     decline (no cost, units back), lapse (the job), void (another exit)
     REMIND    the three reminders after the first notice, each once (Q-F5)
     READ      buyer-only; the seller learns only a pending one's date — a DATE, the same in every
               timezone (SECURITY-R2 SEC2-036, 0608); the index nothing
     SELF      the confirmation that binds asks createMatch's person rule again (SEC2-028)
     SETTING   the owner's/admin's switch: step-up, audit, every owner and admin told

   The application modules read DATABASE_URL at import, so the clone's URLs are installed before
   they are imported (dynamic imports in beforeAll), as tests/db/transfers-integrity.test.ts. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { testDatabase } from '../helpers/db'
import { addMember, makeCommitment, makeInstrumentRule, makeListing, makeTenant, makeUser, singletonTenant } from '../helpers/factories'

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
  const DB_ROLE: Record<string, string> = { customer: 'app_tenant', provider: 'app_tenant', te_staff: 'app_staff', benchmark_admin: 'app_index', regulator_readonly: 'app_regulator' }
  return {
    NotSignedIn,
    NotPermitted,
    getSession: async () => sessionState.current,
    requireSession: async () => {
      if (!sessionState.current) throw new NotSignedIn()
      return sessionState.current
    },
    activeTenant: (s: { organizationId: string | null; orgType: string | null; role: string | null; kybTier: string; userId: string }) =>
      s.organizationId && s.orgType && s.role
        ? { tenantId: s.organizationId, orgType: s.orgType, dbRole: DB_ROLE[s.orgType], role: s.role, kybTier: s.kybTier, userId: s.userId, grants: [], accountKind: 'company', activeMembers: 2 }
        : null,
    dbRoleFor: (orgType: string) => DB_ROLE[orgType],
  }
})
vi.mock('next/cache', () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }))

const db = testDatabase('buyer_confirmation')
const EPOCH = '2026-09-14T09:00:00.000Z' // a Monday

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${db.name}`
  return u.toString()
}

type Mod = {
  match: typeof import('@/lib/actions/transfers/core/match')
  consent: typeof import('@/lib/actions/transfers/core/consent')
  exits: typeof import('@/lib/actions/transfers/core/exits')
  bc: typeof import('@/lib/actions/transfers/core/buyer-confirmation')
  actions: typeof import('@/lib/actions/transfers/buyer-confirmation')
  jobs: typeof import('@/lib/jobs/transfers')
  client: typeof import('@/lib/db/client')
  adapters: typeof import('@/adapters')
  clock: typeof import('@/lib/clock')
  text: typeof import('@/lib/transfers/confirmation-text')
  lifecycle: typeof import('@/domain/lifecycle/clocks')
  sheet: typeof import('@/lib/queries/market/buyer-confirmation')
  setting: typeof import('@/lib/queries/auth/buyer-confirmation')
  withSession: typeof import('@/lib/db/withSession')
}
let m: Mod

async function setClock(iso: string) {
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${iso}, now())
             ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
  })
  await m.client.loadClockOverride()
}

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  process.env.MOCK_CLOCK = '1'
  process.env.APP_ENV = 'dev'
  m = {
    match: await import('@/lib/actions/transfers/core/match'),
    consent: await import('@/lib/actions/transfers/core/consent'),
    exits: await import('@/lib/actions/transfers/core/exits'),
    bc: await import('@/lib/actions/transfers/core/buyer-confirmation'),
    actions: await import('@/lib/actions/transfers/buyer-confirmation'),
    jobs: await import('@/lib/jobs/transfers'),
    client: await import('@/lib/db/client'),
    adapters: await import('@/adapters'),
    clock: await import('@/lib/clock'),
    text: await import('@/lib/transfers/confirmation-text'),
    lifecycle: await import('@/domain/lifecycle/clocks'),
    sheet: await import('@/lib/queries/market/buyer-confirmation'),
    setting: await import('@/lib/queries/auth/buyer-confirmation'),
    withSession: await import('@/lib/db/withSession'),
  }
  await setClock(EPOCH)
  await m.adapters.adapters()
}, 60_000)

afterAll(async () => {
  await m?.client.closeDb()
})

beforeEach(async () => {
  await setClock(EPOCH)
  sessionState.current = null
})

let seq = 0
const key = (s: string) => `bc-${s}-${++seq}-${Math.random().toString(36).slice(2, 8)}`
const IDLE = { status: 'idle' } as const

interface World {
  seller: string
  buyer: string
  buyerName: string
  sellerSigner: string
  buyerOfficer: string
  buyerOwner: string
  buyerAdmin: string
  buyerFinops: string
  authority: string
  desk: string
  desk2: string
  staffOrg: string
  listing: string
}

async function world(over: { timezone?: string; residency?: string } = {}): Promise<World> {
  const bRes = over.residency ?? 'GB'
  const seller = await makeTenant(db, { kybTier: 'T2', jurisdiction: 'US', taxResidency: 'US' })
  const buyerName = `Lakeshore ${++seq}`
  const buyer = await makeTenant(db, { kybTier: 'T1', jurisdiction: bRes, taxResidency: bRes, name: buyerName })
  if (over.timezone) await db.migrator`UPDATE core.tenant SET primary_timezone = ${over.timezone} WHERE id = ${buyer.id}`
  const provider = await makeTenant(db, { orgType: 'provider' })
  const staff = await singletonTenant(db, 'te_staff')

  const sellerSigner = await makeUser(db, { name: 'Sam Signer' })
  const buyerOfficer = await makeUser(db, { name: 'Ruth Adeyemi' })
  const buyerOwner = await makeUser(db, { name: 'Dana Whitfield' })
  const buyerAdmin = await makeUser(db, { name: 'Ada Admin' })
  const buyerFinops = await makeUser(db, { name: 'Finn Ops' })
  const authorityUser = await makeUser(db)
  const desk = await makeUser(db)
  const desk2 = await makeUser(db)
  await addMember(db, seller.id, sellerSigner, 'signing_officer')
  await addMember(db, buyer.id, buyerOfficer, 'buyer_officer')
  await addMember(db, buyer.id, buyerOwner, 'owner')
  await addMember(db, buyer.id, buyerAdmin, 'admin')
  await addMember(db, buyer.id, buyerFinops, 'finops')
  await addMember(db, provider.id, authorityUser, 'account_owner')
  await addMember(db, staff.id, desk, 'desk')
  await addMember(db, staff.id, desk2, 'desk')

  await db.migrator`INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction, added_at, verified_at)
                    VALUES (${seller.id}, ${`acct_${seller.slug}`}, 'Seller', 'US', '2026-09-01T00:00:00Z', '2026-09-01T00:00:00Z')`
  await db.migrator`INSERT INTO market.buyer_payment_method (tenant_id, processor_ref, brand, last4, verified_at, active)
                    VALUES (${buyer.id}, ${`pm_${buyer.slug}`}, 'visa', '4242', '2026-09-01T00:00:00Z', true)`
  await db.migrator`INSERT INTO core.acknowledgement (tenant_id, kind, version, signed_by) VALUES (${buyer.id}, 'mirror_intermediation_ban', 'v1', ${buyerOfficer})`
  await db.migrator`INSERT INTO register.provider_account (tenant_id, provider, external_account_id, display_name, adapter)
                    VALUES (${buyer.id}, 'azure_foundry', ${`sub-${buyer.slug}`}, 'Buyer Azure', 'azure_cm_export')`

  const commitment = await makeCommitment(db, seller.id)
  const rule = await makeInstrumentRule(db)
  const listing = await makeListing(db, seller.id, commitment, rule, {
    state: 'listed',
    corridorFloor: '10.0000000000',
    corridorCeiling: '120.0000000000',
    settlementCurrency: 'USD',
    jurisdictionPair: `US-${bRes}`,
    book: 'usd_cross_border',
  })
  const [authority] = await db.migrator<{ id: string }[]>`
    INSERT INTO market.consent_authority (provider, instrument, provider_tenant_id, person_name, email, channel_established_independently, verified_at, provider_user_id, active)
    VALUES ('azure_foundry', 'azure_ptu', ${provider.id}, 'Authority', 'authority@example.com', true, '2026-01-01T00:00:00Z', ${authorityUser}, true)
    RETURNING id`
  const a = await m.adapters.adapters()
  await a.attestation.arm({ commitmentRef: commitment, instrument: 'azure_ptu', remaining: '1000.000000', remainingUnit: 'PTU-month' })
  return {
    seller: seller.id, buyer: buyer.id, buyerName, sellerSigner, buyerOfficer, buyerOwner, buyerAdmin, buyerFinops,
    authority: authority.id, desk, desk2, staffOrg: staff.id, listing,
  }
}

const deskActor = (w: World) => ({ userId: w.desk, role: 'desk' as const, tenantId: w.staffOrg, orgType: 'te_staff' as const, idempotencyKey: key('desk') })
const officerActor = (w: World) => ({ userId: w.buyerOfficer, role: 'buyer_officer' as const, tenantId: w.buyer, orgType: 'customer' as const, grants: [] as const, idempotencyKey: key('officer') })
const ownerActor = (w: World, grants: readonly ('sign' | 'buy')[] = []) => ({ userId: w.buyerOwner, role: 'owner' as const, tenantId: w.buyer, orgType: 'customer' as const, grants, idempotencyKey: key('owner') })
const sellerActor = (w: World) => ({ userId: w.sellerSigner, role: 'signing_officer' as const, tenantId: w.seller, orgType: 'customer' as const, grants: [] as const, idempotencyKey: key('seller') })

type AnyState = { status: string; code?: string; data?: unknown }
function expectOk(s: AnyState): void {
  if (s.status !== 'ok') throw new Error(`expected ok, got ${JSON.stringify(s)}`)
}
const outcome = (s: AnyState) => (s.status === 'ok' ? 'ok' : s.status === 'refused' ? s.code : `${s.status}:${s.code ?? ''}`)

/** The option on, as the migrator (the runtime path is the SETTING block's). */
async function turnOn(w: World) {
  await db.migrator`INSERT INTO market.buyer_confirmation_policy (tenant_id, required, set_by) VALUES (${w.buyer}, true, ${w.buyerOwner})`
}

async function matched(w: World, price = '60.0000000000'): Promise<string> {
  const r = await m.match.createMatch({ listingId: w.listing, buyerTenantId: w.buyer, pricePerUnit: price, priceMode: 'desk' }, deskActor(w))
  expectOk(r)
  return ((r as { data?: unknown }).data as { sliceId: string }).sliceId
}

type BcRow = { id: string; state: string; due_on: string; due_at: Date; price_per_unit: string; currency: string; units: string; decided_by: string | null; document_id: string | null; decline_reason: string | null; text_sha256: string | null }
async function bcOf(slice: string): Promise<BcRow | undefined> {
  const [r] = await db.migrator<BcRow[]>`
    SELECT id, state, due_on::text AS due_on, due_at, price_per_unit::text AS price_per_unit, trim(currency) AS currency, units::text AS units,
           decided_by, document_id, decline_reason, trim(text_sha256) AS text_sha256
      FROM market.buyer_confirmation WHERE slice_id = ${slice}`
  return r
}
const sliceOf = async (slice: string) =>
  (await db.migrator<{ state: string; exit_reason: string | null }[]>`SELECT state::text AS state, exit_reason FROM market.slice WHERE id = ${slice}`)[0]
const emailOf = async (user: string) => (await db.migrator<{ email: string }[]>`SELECT email FROM auth."user" WHERE id = ${user}`)[0].email
const mails = async (template: string, to: string) =>
  (await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.outbox_message WHERE template = ${template} AND to_address = ${to}`)[0].n

/** What the buyer saw: the terms of its pending confirmation and the words' hash, in English. */
async function confirmInput(w: World, slice: string, over: Partial<Record<string, string>> = {}) {
  const bc = (await bcOf(slice)) as BcRow
  const words = m.text.confirmationText('en', { org: w.buyerName, billingMoves: false, priceBelowZero: false })
  return {
    sliceId: slice,
    expectedPrice: bc.price_per_unit,
    expectedUnits: bc.units,
    expectedCurrency: bc.currency,
    textVersion: words.version,
    textSha256: words.sha256,
    locale: 'en' as const,
    ...over,
  }
}

async function failure(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    const err = e as { message?: string; code?: string }
    return err.message?.match(/^([a-z0-9_]+) — /)?.[1] ?? err.code ?? 'unknown'
  }
}

// ── POLICY ──────────────────────────────────────────────────────────────────────────────
describe('POLICY · the option is append-only, the person’s own, an owner’s or an admin’s', () => {
  it('a tenant session cannot write it (42501); a staff session only as the person, an owner or an admin, of a customer', async () => {
    const w = await world()
    expect(await failure(db.as('app_tenant', { tenantId: w.buyer, userId: w.buyerOwner }, (tx) => tx`INSERT INTO market.buyer_confirmation_policy (tenant_id, required, set_by) VALUES (${w.buyer}, true, ${w.buyerOwner})`))).toBe('42501')
    expect(await failure(db.as('app_staff', { userId: w.buyerAdmin }, (tx) => tx`INSERT INTO market.buyer_confirmation_policy (tenant_id, required, set_by) VALUES (${w.buyer}, true, ${w.buyerOwner})`))).toBe('policy_not_the_session')
    expect(await failure(db.as('app_staff', { userId: w.buyerFinops }, (tx) => tx`INSERT INTO market.buyer_confirmation_policy (tenant_id, required, set_by) VALUES (${w.buyer}, true, ${w.buyerFinops})`))).toBe('policy_owner_admin_only')
    const provider = await makeTenant(db, { orgType: 'provider' })
    expect(await failure(db.migrator`INSERT INTO market.buyer_confirmation_policy (tenant_id, required, set_by) VALUES (${provider.id}, true, ${w.buyerOwner})`)).toBe('policy_customer_only')
    expect(await failure(db.as('app_staff', { userId: w.buyerAdmin }, (tx) => tx`INSERT INTO market.buyer_confirmation_policy (tenant_id, required, set_by) VALUES (${w.buyer}, true, ${w.buyerAdmin})`))).toBeNull()
  })

  it('is never rewritten (policy_append_only) and is refused on with nobody who can buy (confirmer_missing)', async () => {
    const w = await world()
    await turnOn(w)
    expect(await failure(db.migrator`UPDATE market.buyer_confirmation_policy SET required = false WHERE tenant_id = ${w.buyer}`)).toBe('policy_append_only')
    expect(await failure(db.migrator`DELETE FROM market.buyer_confirmation_policy WHERE tenant_id = ${w.buyer}`)).toBe('policy_append_only')
    const lone = await makeTenant(db, { kybTier: 'T1' })
    const owner = await makeUser(db)
    await addMember(db, lone.id, owner, 'owner')
    expect(await failure(db.migrator`INSERT INTO market.buyer_confirmation_policy (tenant_id, required, set_by) VALUES (${lone.id}, true, ${owner})`)).toBe('confirmer_missing')
  })

  it('is off with no row, and the latest by seq wins even after the clock is rewound', async () => {
    const w = await world()
    const req = async () => (await db.migrator<{ on: boolean }[]>`SELECT market.buyer_confirmation_required(${w.buyer}) AS on`)[0].on
    expect(await req()).toBe(false)
    await setClock('2026-09-20T09:00:00.000Z')
    await turnOn(w)
    await setClock('2026-09-10T09:00:00.000Z')
    await db.migrator`INSERT INTO market.buyer_confirmation_policy (tenant_id, required, set_by) VALUES (${w.buyer}, false, ${w.buyerOwner})`
    expect(await req()).toBe(false)
  })

  it('the database floor equals CONFIRMATION_WINDOW_BUSINESS_DAYS', async () => {
    const [r] = await db.migrator<{ n: number }[]>`SELECT market.confirmation_window_business_days() AS n`
    expect(r.n).toBe(m.lifecycle.CONFIRMATION_WINDOW_BUSINESS_DAYS)
  })
})

// ── OPEN ────────────────────────────────────────────────────────────────────────────────
describe('OPEN · a Mode 1 match of a buyer that chose the option waits for it', () => {
  it('on: one pending row on the match’s exact terms, due at the end of the second business day; the request mail to the buyer', async () => {
    const w = await world()
    await turnOn(w)
    const slice = await matched(w)
    const bc = (await bcOf(slice)) as BcRow
    expect(bc.state).toBe('pending')
    expect(bc.price_per_unit).toBe('60.0000000000')
    expect(bc.units).toBe('100.000000')
    expect(bc.due_on).toBe(m.lifecycle.confirmationDueOn(EPOCH, 'US'))
    expect(bc.due_on).toBe('2026-09-16')
    expect(bc.due_at.toISOString()).toBe('2026-09-17T00:00:00.000Z')
    expect(await mails('transfer.confirm_requested', await emailOf(w.buyerOfficer))).toBe(1)
    expect(await mails('transfer.matched', await emailOf(w.buyerOfficer))).toBe(0)
    expect(await mails('transfer.confirm_requested', await emailOf(w.buyerOwner))).toBe(0)
  })

  it('the deadline is the end of the day in the buyer’s own timezone; the seller learns only its date (SEC2-036)', async () => {
    const w = await world({ timezone: 'Europe/Istanbul' })
    await turnOn(w)
    const slice = await matched(w)
    expect(((await bcOf(slice)) as BcRow).due_at.toISOString()).toBe('2026-09-16T21:00:00.000Z')
    // The seller's door answers the DATE, the same wherever the buyer sits: an Istanbul buyer's
    // 21:00 UTC and a London buyer's 00:00 UTC both read 16 Sep, and nothing says where it is.
    const [due] = await db.as('app_tenant', { tenantId: w.seller }, (tx) => tx<{ on_date: string | null }[]>`SELECT market.buyer_confirmation_due(${slice})::text AS on_date`)
    expect(due.on_date).toBe('2026-09-16')
    const [ret] = await db.migrator<{ t: string }[]>`SELECT pg_get_function_result('market.buyer_confirmation_due(uuid)'::regprocedure) AS t`
    expect(ret.t).toBe('date')
  })

  it('off: no confirmation, and the one information mail with no price', async () => {
    const w = await world()
    const slice = await matched(w)
    expect(await bcOf(slice)).toBeUndefined()
    expect(await mails('transfer.matched', await emailOf(w.buyerOfficer))).toBe(1)
  })

  it('on with nobody who can buy now: the desk is refused buyer_confirmer_missing and nothing is written', async () => {
    const w = await world()
    await turnOn(w)
    await db.migrator`UPDATE auth."user" SET status = 'suspended' WHERE id = ${w.buyerOfficer}`
    const r = await m.match.createMatch({ listingId: w.listing, buyerTenantId: w.buyer, pricePerUnit: '60.0000000000', priceMode: 'desk' }, deskActor(w))
    expect(outcome(r)).toBe('buyer_confirmer_missing')
    expect((await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM market.slice WHERE listing_id = ${w.listing}`)[0].n).toBe(0)
  })

  it('a confirmation never opens off its match’s terms, or when the option is off (the trigger)', async () => {
    const w = await world()
    const slice = await matched(w)
    const [mt] = await db.migrator<{ id: string }[]>`SELECT id FROM market.match WHERE slice_id = ${slice}`
    const insert = (price: string) =>
      db.as('app_staff', { userId: w.desk }, (tx) => tx`
        INSERT INTO market.buyer_confirmation (buyer_tenant_id, slice_id, match_id, price_per_unit, currency, units, unit, billing_moves, due_on)
        VALUES (${w.buyer}, ${slice}, ${mt.id}, ${price}, 'USD', 100, 'PTU-month', false, '2026-09-16')`)
    expect(await failure(insert('60'))).toBe('confirmation_not_required')
    await turnOn(w)
    expect(await failure(insert('61'))).toBe('confirmation_terms_mismatch')
  })
})

// ── WAIT, ACT ───────────────────────────────────────────────────────────────────────────
describe('WAIT and ACT · nothing goes to the provider until a person who can buy confirms', () => {
  it('the door refuses, the trigger refuses; the act files the buyer’s document, and then the provider can be asked', async () => {
    const w = await world()
    await turnOn(w)
    const slice = await matched(w)

    const waiting = await m.consent.sendConsentRequest({ sliceId: slice, authorityId: w.authority }, deskActor(w))
    expect(outcome(waiting)).toBe('buyer_confirmation_pending')
    expect((await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM market.consent_request WHERE slice_id = ${slice}`)[0].n).toBe(0)
    const [s] = await db.migrator<{ listing_id: string; tenant_id: string }[]>`SELECT listing_id, tenant_id FROM market.slice WHERE id = ${slice}`
    expect(await failure(db.as('app_staff', { userId: w.desk }, (tx) => tx`
      INSERT INTO market.consent_request (tenant_id, listing_id, slice_id, authority_id, channel, state)
      VALUES (${s.tenant_id}, ${s.listing_id}, ${slice}, ${w.authority}, 'email', 'sent')`))).toBe('buyer_confirmation_pending')

    const done = await m.bc.confirmBuyerTerms(await confirmInput(w, slice), officerActor(w))
    expectOk(done)
    const bc = (await bcOf(slice)) as BcRow
    expect(bc.state).toBe('confirmed')
    expect(bc.decided_by).toBe(w.buyerOfficer)
    expect(bc.text_sha256).toBe(m.text.confirmationText('en', { org: w.buyerName, billingMoves: false, priceBelowZero: false }).sha256)
    const [doc] = await db.migrator<{ tenant_id: string; kind: string }[]>`SELECT tenant_id, kind FROM core.document WHERE id = ${bc.document_id}`
    expect(doc).toEqual({ tenant_id: w.buyer, kind: 'buyer_price_confirmation' })
    // On the buyer's chain, never the seller's.
    const audit = await db.migrator<{ tenant_id: string | null }[]>`SELECT tenant_id FROM ops.audit_event WHERE action = 'slice.buyer_confirm' AND resource_type = 'slice' AND resource_id = ${slice}`
    expect(audit.map((a) => a.tenant_id)).toEqual([w.buyer])

    expectOk(await m.consent.sendConsentRequest({ sliceId: slice, authorityId: w.authority }, deskActor(w)))
  })

  it('refuses the stale terms, the stale words, the seats that cannot buy, and the passed deadline', async () => {
    const w = await world()
    await turnOn(w)
    const slice = await matched(w)
    expect(outcome(await m.bc.confirmBuyerTerms(await confirmInput(w, slice, { expectedPrice: '59.0000000000' }), officerActor(w)))).toBe('terms_changed')
    expect(outcome(await m.bc.confirmBuyerTerms(await confirmInput(w, slice, { textSha256: 'a'.repeat(64) }), officerActor(w)))).toBe('confirmation_text_changed')
    expect(outcome(await m.bc.confirmBuyerTerms(await confirmInput(w, slice, { textVersion: 'v0' }), officerActor(w)))).toBe('confirmation_text_changed')
    expect(outcome(await m.bc.confirmBuyerTerms(await confirmInput(w, slice), ownerActor(w)))).toBe('permission_denied')
    expect(outcome(await m.bc.confirmBuyerTerms(await confirmInput(w, slice), sellerActor(w)))).toBe('permission_denied')
    expect(outcome(await m.bc.confirmBuyerTerms(await confirmInput(w, slice), { ...officerActor(w), impersonatedBy: w.desk }))).toBe('impersonation_refused')
    await setClock('2026-09-17T00:00:00.000Z')
    expect(outcome(await m.bc.confirmBuyerTerms(await confirmInput(w, slice), officerActor(w)))).toBe('confirmation_lapsed')
    expect(((await bcOf(slice)) as BcRow).state).toBe('pending')
  })

  it('an owner holding the buy grant confirms as its grant; without it the database says not_a_confirmer', async () => {
    const w = await world()
    await turnOn(w)
    const slice = await matched(w)
    const bc = (await bcOf(slice)) as BcRow
    // The trigger: a person with no buy authority is not a confirmer, whatever path wrote it.
    const doc = await db.migrator<{ id: string }[]>`INSERT INTO core.document (tenant_id, kind, storage_key, sha256) VALUES (${w.buyer}, 'buyer_price_confirmation', 'x', ${'b'.repeat(64)}) RETURNING id`
    expect(await failure(db.as('app_staff', { userId: w.buyerOwner }, (tx) => tx`
      UPDATE market.buyer_confirmation SET state = 'confirmed', document_id = ${doc[0].id}, envelope_id = 'e', text_version = 'v1', text_locale = 'en', text_sha256 = ${'c'.repeat(64)}
       WHERE id = ${bc.id}`))).toBe('not_a_confirmer')
    await db.migrator`INSERT INTO core.member_grant (tenant_id, user_id, authority, granted_by) VALUES (${w.buyer}, ${w.buyerOwner}, 'buy', ${w.buyerOwner})`
    expectOk(await m.bc.confirmBuyerTerms(await confirmInput(w, slice), ownerActor(w, ['buy'])))
    expect(((await bcOf(slice)) as BcRow).decided_by).toBe(w.buyerOwner)
    // Decided once.
    expect(outcome(await m.bc.confirmBuyerTerms(await confirmInput(w, slice), officerActor(w)))).toBe('confirmation_not_pending')
    expect(await failure(db.migrator`UPDATE market.buyer_confirmation SET state = 'declined' WHERE id = ${bc.id}`)).toBe('confirmation_decided')
  })

  it('SEC2-028: nobody confirms while one person can sign for the seller and buy for the buyer (self_match); declining stays open', async () => {
    const w = await world()
    await turnOn(w)
    const slice = await matched(w)
    // After the match, the buyer's officer takes a signing seat at the seller: the match never saw it.
    await addMember(db, w.seller, w.buyerOfficer, 'signing_officer')
    expect(outcome(await m.bc.confirmBuyerTerms(await confirmInput(w, slice), officerActor(w)))).toBe('self_match')
    // Whoever confirms: an owner holding the buy grant is refused the same while the seat stands.
    await db.migrator`INSERT INTO core.member_grant (tenant_id, user_id, authority, granted_by) VALUES (${w.buyer}, ${w.buyerOwner}, 'buy', ${w.buyerOwner})`
    expect(outcome(await m.bc.confirmBuyerTerms(await confirmInput(w, slice), ownerActor(w, ['buy'])))).toBe('self_match')
    const bc = (await bcOf(slice)) as BcRow
    expect(bc.state).toBe('pending')
    expect(bc.document_id).toBeNull()
    // The way out binds nothing and costs nobody anything: it stays open.
    expectOk(await m.bc.declineBuyerTerms({ sliceId: slice, reason: null }, officerActor(w)))
    expect(await sliceOf(slice)).toEqual({ state: 'withdrawn', exit_reason: 'buyer_declined' })
  })
})

// ── EXITS ───────────────────────────────────────────────────────────────────────────────
describe('EXITS · decline, lapse and void cost nothing', () => {
  it('decline: matched → withdrawn (buyer_declined), fees voided, units back, no costs; the seller hears one neutral sentence', async () => {
    const w = await world()
    await turnOn(w)
    const slice = await matched(w)
    const r = await m.bc.declineBuyerTerms({ sliceId: slice, reason: 'price' }, officerActor(w))
    expectOk(r)
    expect(await sliceOf(slice)).toEqual({ state: 'withdrawn', exit_reason: 'buyer_declined' })
    const bc = (await bcOf(slice)) as BcRow
    expect(bc.state).toBe('declined')
    expect(bc.decline_reason).toBe('price')
    const [mt] = await db.migrator<{ costs: string | null }[]>`SELECT buyer_documented_costs::text AS costs FROM market.match WHERE slice_id = ${slice}`
    expect(mt.costs).toBeNull()
    const [l] = await db.migrator<{ available: string }[]>`SELECT units_available::text AS available FROM market.listing WHERE id = ${w.listing}`
    expect(l.available).toBe('100.000000')
    const [fee] = await db.migrator<{ status: string }[]>`SELECT status FROM market.fee_assessment WHERE slice_id = ${slice}`
    expect(fee.status).toBe('void_withdrawn')
    expect(await mails('transfer.ended_before_consent', await emailOf(w.sellerSigner))).toBe(1)
  })

  it('without a decline the seller’s withdrawal rule is unchanged (buyer_costs_undocumented at the guard)', async () => {
    const w = await world()
    const slice = await matched(w)
    expect(await failure(db.migrator`UPDATE market.slice SET state = 'withdrawn', exit_reason = 'x' WHERE id = ${slice}`)).toBe('buyer_costs_undocumented')
  })

  it('the job reminds three times, each once, then lapses it: matched → expired (confirmation_lapsed)', async () => {
    const w = await world()
    await turnOn(w)
    const slice = await matched(w) // due 2026-09-17T00:00Z
    const officer = await emailOf(w.buyerOfficer)
    await setClock('2026-09-15T23:59:00.000Z')
    await m.jobs.transferByExpiry()
    expect(await mails('transfer.confirm_due', officer)).toBe(0)
    await setClock('2026-09-16T00:00:00.000Z')
    await m.jobs.transferByExpiry()
    await m.jobs.transferByExpiry()
    expect(await mails('transfer.confirm_due', officer)).toBe(1)
    await setClock('2026-09-16T20:00:00.000Z')
    await m.jobs.transferByExpiry()
    expect(await mails('transfer.confirm_due', officer)).toBe(2)
    await setClock('2026-09-16T23:00:00.000Z')
    await m.jobs.transferByExpiry()
    await m.jobs.transferByExpiry()
    expect(await mails('transfer.confirm_due', officer)).toBe(3)
    expect(await sliceOf(slice)).toEqual({ state: 'matched', exit_reason: null })

    await setClock('2026-09-17T00:00:00.000Z')
    const sum = await m.jobs.transferByExpiry()
    // Every world of this file shares the clone and the clock: this run lapses this one among others.
    expect(Number(sum.detail.confirmationsLapsed)).toBeGreaterThanOrEqual(1)
    expect(await sliceOf(slice)).toEqual({ state: 'expired', exit_reason: 'confirmation_lapsed' })
    expect(((await bcOf(slice)) as BcRow).state).toBe('lapsed')
    expect(await mails('transfer.confirm_lapsed', officer)).toBe(1)
    expect(await mails('transfer.ended_before_consent', await emailOf(w.sellerSigner))).toBe(1)
    const [l] = await db.migrator<{ available: string }[]>`SELECT units_available::text AS available FROM market.listing WHERE id = ${w.listing}`
    expect(l.available).toBe('100.000000')
  })

  it('a lapse is refused before the deadline, by the core and the trigger', async () => {
    const w = await world()
    await turnOn(w)
    const slice = await matched(w)
    const r = await m.exits.lapseConfirmation({ sliceId: slice }, { userId: null, role: null, tenantId: null, orgType: null, idempotencyKey: key('job') })
    expect(outcome(r)).toBe('not_yet_expired')
    expect(await failure(db.migrator`UPDATE market.buyer_confirmation SET state = 'lapsed' WHERE slice_id = ${slice}`)).toBe('not_yet_expired')
  })

  it('void: a seller’s withdrawal of a waiting transfer voids the open confirmation', async () => {
    const w = await world()
    await turnOn(w)
    const slice = await matched(w)
    const r = await m.exits.withdrawSlice({ sliceId: slice }, deskActor(w))
    expectOk(r)
    expect(((await bcOf(slice)) as BcRow).state).toBe('void')
  })
})

// ── READ ────────────────────────────────────────────────────────────────────────────────
describe('READ · buyer-only; the seller learns a pending one’s date and nothing else', () => {
  it('the buyer reads its row; the seller and a third tenant read none; the definer door answers the seller the date only', async () => {
    const w = await world()
    await turnOn(w)
    const slice = await matched(w)
    const count = (tenantId: string) => db.as('app_tenant', { tenantId }, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM market.buyer_confirmation`)
    expect((await count(w.buyer))[0].n).toBe(1)
    expect((await count(w.seller))[0].n).toBe(0)
    const third = await makeTenant(db, { kybTier: 'T1' })
    expect((await count(third.id))[0].n).toBe(0)
    // SEC2-036 (0608): the date, as its own text — never the instant that named the buyer's timezone.
    const due = (tenantId: string) => db.as('app_tenant', { tenantId }, (tx) => tx<{ on_date: string | null }[]>`SELECT market.buyer_confirmation_due(${slice})::text AS on_date`)
    expect((await due(w.seller))[0].on_date).toBe('2026-09-16')
    expect((await due(third.id))[0].on_date).toBeNull()
    expect(await failure(db.as('app_index', {}, (tx) => tx`SELECT 1 FROM market.buyer_confirmation`))).toBe('42501')

    // The sheet's reads, per reader.
    const sheet = (tenantId: string, reader: 'holder' | 'buyer' | 'seller') =>
      m.withSession.withSession({ tenantId, userId: null, orgType: 'customer', role: null }, (tx) => m.sheet.confirmationForSheet(tx, slice, reader))
    const seller = await sheet(w.seller, 'seller')
    expect(seller).toEqual({ reader: 'seller', state: 'pending', dueOn: '2026-09-16' })
    const holder = await sheet(w.buyer, 'holder')
    expect(holder?.terms).toMatchObject({ pricePerUnit: '60.0000000000', units: '100.000000', currency: 'USD', total: '6000' })
    expect(holder?.org).toBe(w.buyerName)
    const other = await sheet(w.buyer, 'buyer')
    expect(other?.names).toEqual(['Ruth Adeyemi'])
    expect(other?.terms).toBeUndefined()
    expect(await sheet(w.seller, 'holder')).toBeNull()
  })
})

// ── SETTING ─────────────────────────────────────────────────────────────────────────────
describe('SETTING · the owner’s or admin’s switch', () => {
  const steppedUpNow = () => new m.clock.SystemClock().now().toISOString()
  const sessionFor = (w: World, user: string, role: string, stepUpAt: string | null) => ({
    sessionId: `s-${role}`, userId: user, name: role, email: `${role}@example.com`, status: 'active', locale: 'en',
    organizationId: w.buyer, organizationName: w.buyerName, role, orgType: 'customer', kybTier: 'T1', memberships: [], impersonatedBy: null, ip: null,
    grants: [], accountKind: 'company', activeMembers: 4, stepUpAt,
  })
  function form(fields: Record<string, string>): FormData {
    const f = new FormData()
    for (const [k, v] of Object.entries(fields)) f.set(k, v)
    return f
  }
  const set = (required: 'on' | 'off') => m.actions.setBuyerConfirmationAction(IDLE, form({ required, idempotencyKey: key('set') }))

  it('an owner with a fresh step-up turns it on: a row, an audit row, every owner and admin told; the view says so', async () => {
    const w = await world()
    sessionState.current = sessionFor(w, w.buyerOwner, 'owner', null)
    expect(outcome((await set('on')) as AnyState)).toBe('step_up_required')
    sessionState.current = sessionFor(w, w.buyerOwner, 'owner', steppedUpNow())
    const r = (await set('on')) as AnyState
    expect(r).toMatchObject({ status: 'ok', code: 'buyer_confirmation_on' })
    const [p] = await db.migrator<{ required: boolean; set_by: string }[]>`SELECT required, set_by FROM market.buyer_confirmation_policy WHERE tenant_id = ${w.buyer} ORDER BY seq DESC LIMIT 1`
    expect(p).toEqual({ required: true, set_by: w.buyerOwner })
    const audit = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.audit_event WHERE tenant_id = ${w.buyer} AND action = 'settings.buyer_confirmation.set'`
    expect(audit[0].n).toBeGreaterThanOrEqual(1)
    expect(await mails('security.buyer_confirmation_changed', await emailOf(w.buyerOwner))).toBe(1)
    expect(await mails('security.buyer_confirmation_changed', await emailOf(w.buyerAdmin))).toBe(1)
    expect(outcome((await set('on')) as AnyState)).toBe('already_set')

    const view = await m.setting.buyerConfirmationSetting({ tenantId: w.buyer, orgType: 'customer', dbRole: 'app_tenant', role: 'owner', kybTier: 'T1', userId: w.buyerOwner, grants: [], accountKind: 'company', activeMembers: 4 })
    expect(view).toMatchObject({ required: true, confirmers: ['Ruth Adeyemi'], nobody: false, self: false })
    expect(view?.setByName).toBe('Dana Whitfield')
    const finops = await m.setting.buyerConfirmationSetting({ tenantId: w.buyer, orgType: 'customer', dbRole: 'app_tenant', role: 'finops', kybTier: 'T1', userId: w.buyerFinops, grants: [], accountKind: 'company', activeMembers: 4 })
    expect(finops).toBeNull()
  })

  it('an admin may turn it off; finops may not; nobody turns it on with no one who can buy', async () => {
    const w = await world()
    await turnOn(w)
    sessionState.current = sessionFor(w, w.buyerFinops, 'finops', steppedUpNow())
    expect(outcome((await set('off')) as AnyState)).toBe('permission_denied')
    sessionState.current = sessionFor(w, w.buyerAdmin, 'admin', steppedUpNow())
    expect((await set('off')) as AnyState).toMatchObject({ status: 'ok', code: 'buyer_confirmation_off' })
    await db.migrator`UPDATE auth."user" SET status = 'suspended' WHERE id = ${w.buyerOfficer}`
    expect(outcome((await set('on')) as AnyState)).toBe('confirmer_missing')
  })
})
