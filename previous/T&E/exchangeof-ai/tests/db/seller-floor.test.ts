/* 0607 · THE SELLER'S FLOOR, AND DRAFTS THAT LEAVE (SECURITY-R2 SEC2-004, SEC2-038).

   SEC2-004: a desk or RFQ seller enters the lowest price it accepts on Sell screen 2 and signs it
   on screen 3. It was kept only inside the screen basis and bound nothing (probe P2: a floor of
   110 matched at 90). Now it is `market.listing.seller_floor_price`, written once with the screen,
   carried in the signed seller schedule, and a Mode 1 match below it is refused
   `below_seller_floor` — by createMatch, with no number (the desk's view stays blind, ADR-18),
   and by 0607's trigger on market.match behind it. RFQ prices are the seller's own and are not
   floored.

   SEC2-038: a draft is started under the commitment's lock (the key createMatch takes), so two
   declarations at once cannot both list the whole commitment; a draft the seller will not finish
   is discarded (`intake → withdrawn`) and frees its units; and compliance refusing a source
   declaration ends the offer it was filed on.

   Real operations against a clone; the application modules read DATABASE_URL at import, so the
   clone's URLs are installed before they are imported (dynamic imports in beforeAll), as in
   tests/db/transfers-integrity. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { testDatabase } from '../helpers/db'
import { addMember, makeCommitment, makeInstrumentRule, makeListing, makeSlice, makeTenant, makeUser, singletonTenant } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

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
        ? { tenantId: s.organizationId, orgType: s.orgType, dbRole: DB_ROLE[s.orgType], role: s.role, kybTier: s.kybTier, userId: s.userId, accountKind: 'company', grants: [], activeMembers: 2 }
        : null,
    dbRoleFor: (orgType: string) => DB_ROLE[orgType],
  }
})
vi.mock('next/cache', () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }))

const LABEL = 'seller_floor'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`
const EPOCH = '2026-09-14T09:00:00.000Z' // a Monday

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

type Mod = {
  match: typeof import('@/lib/actions/transfers/core/match')
  client: typeof import('@/lib/db/client')
  adapters: typeof import('@/adapters')
  wizard: typeof import('@/lib/actions/market-seller/wizard')
  listing: typeof import('@/lib/actions/market-seller/listing')
  provenance: typeof import('@/lib/actions/compliance/provenance')
  listings: typeof import('@/lib/queries/market-seller/listings')
  sql: typeof import('@/lib/queries/market-seller/sql')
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
    client: await import('@/lib/db/client'),
    adapters: await import('@/adapters'),
    wizard: await import('@/lib/actions/market-seller/wizard'),
    listing: await import('@/lib/actions/market-seller/listing'),
    provenance: await import('@/lib/actions/compliance/provenance'),
    listings: await import('@/lib/queries/market-seller/listings'),
    sql: await import('@/lib/queries/market-seller/sql'),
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
const key = (s: string) => `floor-${s}-${++seq}-${Math.random().toString(36).slice(2, 8)}`
const IDLE = { status: 'idle' } as const

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.set(k, v)
  return f
}

interface World {
  seller: string
  buyer: string
  sellerSigner: string
  desk: string
  compliance: string
  staffOrg: string
  listing: string
  commitment: string
  rule: string
}

/** A US seller at T2 with a listed Mode 1 offer, a GB buyer at T1 who may buy, the desk and
 *  compliance — transfers-integrity's world, trimmed to what a match and a draft read. */
async function world(): Promise<World> {
  const seller = await makeTenant(db, { kybTier: 'T2', jurisdiction: 'US', taxResidency: 'US' })
  const buyer = await makeTenant(db, { kybTier: 'T1', jurisdiction: 'GB', taxResidency: 'GB' })
  const provider = await makeTenant(db, { orgType: 'provider' })
  const staff = await singletonTenant(db, 'te_staff')
  const sellerSigner = await makeUser(db)
  const buyerOfficer = await makeUser(db)
  const authorityUser = await makeUser(db)
  const desk = await makeUser(db)
  const compliance = await makeUser(db)
  await addMember(db, seller.id, sellerSigner, 'signing_officer')
  await addMember(db, buyer.id, buyerOfficer, 'buyer_officer')
  await addMember(db, provider.id, authorityUser, 'account_owner')
  await addMember(db, staff.id, desk, 'desk')
  await addMember(db, staff.id, compliance, 'compliance')

  await db.migrator`INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction, added_at, verified_at)
                    VALUES (${seller.id}, ${`acct_${seller.slug}`}, 'Seller', 'US', '2026-09-01T00:00:00Z', '2026-09-01T00:00:00Z')`
  await db.migrator`INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction, added_at, verified_at)
                    VALUES (${buyer.id}, ${`acct_${buyer.slug}`}, 'Buyer', 'GB', '2026-09-01T00:00:00Z', '2026-09-01T00:00:00Z')`
  await db.migrator`INSERT INTO market.buyer_payment_method (tenant_id, processor_ref, brand, last4, verified_at, active)
                    VALUES (${buyer.id}, ${`pm_${buyer.slug}`}, 'visa', '4242', '2026-09-01T00:00:00Z', true)`
  await db.migrator`INSERT INTO core.acknowledgement (tenant_id, kind, version, signed_by) VALUES (${buyer.id}, 'mirror_intermediation_ban', 'v1', ${buyerOfficer})`
  await db.migrator`INSERT INTO core.acknowledgement (tenant_id, kind, version, signed_by) VALUES (${seller.id}, 'finality', 'v1', ${sellerSigner})`
  await db.migrator`INSERT INTO register.provider_account (tenant_id, provider, external_account_id, display_name, adapter)
                    VALUES (${buyer.id}, 'azure_foundry', ${`sub-${buyer.slug}`}, 'Buyer Azure', 'azure_cm_export')`

  const commitment = await makeCommitment(db, seller.id)
  const rule = await makeInstrumentRule(db)
  const listing = await makeListing(db, seller.id, commitment, rule, { state: 'listed', jurisdictionPair: 'US-GB' })
  await db.migrator`
    INSERT INTO market.consent_authority (provider, instrument, provider_tenant_id, person_name, email, channel_established_independently, verified_at, provider_user_id, active)
    VALUES ('azure_foundry', 'azure_ptu', ${provider.id}, 'Authority', 'authority@example.com', true, '2026-01-01T00:00:00Z', ${authorityUser}, true)`
  const a = await m.adapters.adapters()
  await a.attestation.arm({ commitmentRef: commitment, instrument: 'azure_ptu', remaining: '1000.000000', remainingUnit: 'PTU-month' })
  return { seller: seller.id, buyer: buyer.id, sellerSigner, desk, compliance, staffOrg: staff.id, listing, commitment, rule }
}

const deskActor = (w: World) => ({ userId: w.desk, role: 'desk' as const, tenantId: w.staffOrg, orgType: 'te_staff' as const, idempotencyKey: key('desk') })

function sellerSession(w: World) {
  return {
    sessionId: 's-seller', userId: w.sellerSigner, name: 'seller', email: 'seller@example.com', status: 'active', locale: 'en',
    organizationId: w.seller, organizationName: 'Seller', role: 'signing_officer', orgType: 'customer', kybTier: 'T2', memberships: [], impersonatedBy: null, ip: null,
  }
}
function complianceSession(w: World) {
  return {
    sessionId: 's-compliance', userId: w.compliance, name: 'analyst', email: 'analyst@example.com', status: 'active', locale: 'en',
    organizationId: w.staffOrg, organizationName: 'T&E', role: 'compliance', orgType: 'te_staff', kybTier: 'T3', memberships: [], impersonatedBy: null, ip: null,
  }
}

type AnyState = { status: string; code?: string; detail?: string }
const refusedWith = (s: AnyState) => (s.status === 'refused' ? s.code : `${s.status}:${s.code ?? ''}`)

async function setFloor(listing: string, floor: string) {
  await db.migrator`UPDATE market.listing SET seller_floor_price = ${floor} WHERE id = ${listing}`
}

async function listingState(id: string): Promise<{ state: string; exit_reason: string | null }> {
  const [r] = await db.migrator<{ state: string; exit_reason: string | null }[]>`SELECT state::text AS state, exit_reason FROM market.listing WHERE id = ${id}`
  return r
}

/** A draft at intake with every step up to the signature done: the declaration, a fresh
 *  ownership answer, an open corridor, a green screen and a transfer-by date. */
async function readyDraft(w: World, over: { floor?: string } = {}): Promise<string> {
  const draft = await makeListing(db, w.seller, w.commitment, w.rule, { state: 'intake', units: '100.000000', jurisdictionPair: 'US-GB' })
  if (over.floor) await setFloor(draft, over.floor)
  await db.migrator`INSERT INTO compliance.provenance_declaration (tenant_id, listing_id, signed_by, channel, retain_until)
                    VALUES (${w.seller}, ${draft}, ${w.sellerSigner}, 'direct_provider', '2034-09-14')`
  await db.migrator`INSERT INTO market.attestation_poll (listing_id, polled_at, strength, remaining_units, result)
                    VALUES (${draft}, ops.now(), 'strong', '1000.000000', 'ok')`
  return draft
}

// ── SEC2-004 ─────────────────────────────────────────────────────────────────────────────
describe('SEC2-004 · a Mode 1 match is never below the floor the seller signed', () => {
  it('below the floor: refused below_seller_floor with no number, and nothing is written', async () => {
    const w = await world()
    await setFloor(w.listing, '60')
    const r = await m.match.createMatch({ listingId: w.listing, buyerTenantId: w.buyer, pricePerUnit: '59.99', priceMode: 'desk' }, deskActor(w))
    expect(refusedWith(r)).toBe('below_seller_floor')
    expect((r as AnyState).detail ?? null).toBeNull()
    expect((await db.migrator`SELECT 1 FROM market.slice WHERE listing_id = ${w.listing}`).length).toBe(0)
    expect((await db.migrator`SELECT 1 FROM market.match WHERE listing_id = ${w.listing}`).length).toBe(0)
  })

  it('at the floor: the match stands', async () => {
    const w = await world()
    await setFloor(w.listing, '60')
    const r = await m.match.createMatch({ listingId: w.listing, buyerTenantId: w.buyer, pricePerUnit: '60', priceMode: 'desk' }, deskActor(w))
    expect(r.status).toBe('ok')
    expect((await db.migrator`SELECT 1 FROM market.match WHERE listing_id = ${w.listing}`).length).toBe(1)
  })

  it('a raw insert below the floor is refused by the table; an RFQ offer is not floored', async () => {
    const w = await world()
    await setFloor(w.listing, '60')
    const slice = await makeSlice(db, w.listing, w.seller, w.buyer)
    const insertMatch = (listing: string, sliceId: string, mode: string) => db.migrator`
      INSERT INTO market.match (tenant_id, buyer_tenant_id, listing_id, slice_id, price_per_unit, price_currency, price_mode, ubo_overlap, corridor_snapshot)
      VALUES (${w.seller}, ${w.buyer}, ${listing}, ${sliceId}, 50, 'USD', ${mode}::market.price_mode, false, '{}'::jsonb)`
    await expect(insertMatch(w.listing, slice, 'desk')).rejects.toThrow(/below_seller_floor/)

    const rfqRule = await makeInstrumentRule(db, { priceMode: 'rfq' })
    const rfq = await makeListing(db, w.seller, await makeCommitment(db, w.seller), rfqRule, { state: 'listed', divisible: true, priceMode: 'rfq', jurisdictionPair: 'US-GB' })
    await setFloor(rfq, '60')
    const rfqSlice = await makeSlice(db, rfq, w.seller, w.buyer, { units: '50.000000' })
    await expect(insertMatch(rfq, rfqSlice, 'rfq')).resolves.toBeDefined()
  })

  it('the signed seller schedule carries the floor, as Sell prints it', async () => {
    const w = await world()
    const draft = await readyDraft(w, { floor: '75.5' })
    sessionState.current = sellerSession(w)
    const out = await m.wizard.sellAction(IDLE, form({ idempotencyKey: key('sign'), listingId: draft, confirm: 'on' }))
    expect(out.status).not.toBe('error')
    const [doc] = await db.migrator<{ storage_key: string }[]>`
      SELECT storage_key FROM core.document WHERE tenant_id = ${w.seller} AND kind = 'seller_slice_schedule' ORDER BY uploaded_at DESC LIMIT 1`
    const bytes = await (await m.adapters.adapters()).blobs.get(doc.storage_key)
    const schedule = JSON.parse(new TextDecoder().decode(bytes as Uint8Array)) as Record<string, unknown>
    expect(schedule.document).toBe('seller_slice_schedule')
    expect(schedule.listing_id).toBe(draft)
    expect(schedule.seller_floor_price).toBe('75.5000000000')
  })
})

// ── SEC2-038 ─────────────────────────────────────────────────────────────────────────────
describe('SEC2-038 · drafts', () => {
  /** "Put it on offer" for the whole of what is left: nothing unusual, bought from the provider. */
  const offer = (w: World, units: string) =>
    form({ idempotencyKey: key('sell'), commitmentId: w.commitment, units, price: '100', unusual: 'no', channel: 'direct_provider', confirm: 'on' })

  it('two offers at once for the whole commitment: one draft, one listing_cap_exceeded', async () => {
    const w = await world()
    // The world's listed offer holds 100 of the 1,000 the provider confirms: 900 are left. The
    // press that wins the lock starts the draft and carries on with the checks (this world has
    // no reference data, so it stops there); the other finds nothing left to list.
    sessionState.current = sellerSession(w)
    const [a, b] = await Promise.all([m.wizard.sellAction(IDLE, offer(w, '900')), m.wizard.sellAction(IDLE, offer(w, '900'))])
    const codes = [a, b].map((s) => refusedWith(s as AnyState))
    expect(codes.filter((c) => c === 'listing_cap_exceeded')).toHaveLength(1)
    const drafts = await db.migrator`SELECT 1 FROM market.listing WHERE commitment_id = ${w.commitment} AND state = 'intake'`
    expect(drafts.length).toBe(1)
  })

  it('a discarded draft frees its units, and leaves its declaration on file', async () => {
    const w = await world()
    const draft = await readyDraft(w)
    const before = await m.sql.asSeller({ tenantId: w.seller, userId: w.sellerSigner, orgType: 'customer', dbRole: 'app_tenant', role: 'signing_officer', kybTier: 'T2', grants: [], accountKind: 'company', activeMembers: 2 } as never, (tx) =>
      m.listings.capInputs(tx, w.commitment, null),
    )
    sessionState.current = sellerSession(w)
    const out = await m.wizard.discardDraftAction(IDLE, form({ idempotencyKey: key('discard'), listingId: draft }))
    expect(out).toMatchObject({ status: 'ok', code: 'draft_discarded' })
    expect(await listingState(draft)).toEqual({ state: 'withdrawn', exit_reason: 'withdrawn' })
    const after = await m.sql.asSeller({ tenantId: w.seller, userId: w.sellerSigner, orgType: 'customer', dbRole: 'app_tenant', role: 'signing_officer', kybTier: 'T2', grants: [], accountKind: 'company', activeMembers: 2 } as never, (tx) =>
      m.listings.capInputs(tx, w.commitment, null),
    )
    expect(Number(before.alreadyListed) - Number(after.alreadyListed)).toBe(100) // lint-fmt-allow: units in a test, not money
    expect((await db.migrator`SELECT 1 FROM compliance.provenance_declaration WHERE listing_id = ${draft}`).length).toBe(1)
    const [row] = await db.migrator<{ action: string }[]>`SELECT action FROM ops.audit_event WHERE resource_type = 'listing' AND resource_id = ${draft} AND action = 'market.listing.discard'`
    expect(row?.action).toBe('market.listing.discard')
  })

  it('only a draft is discarded; the exits panel\'s withdraw discards a draft too', async () => {
    const w = await world()
    sessionState.current = sellerSession(w)
    expect(await m.wizard.discardDraftAction(IDLE, form({ idempotencyKey: key('discard'), listingId: w.listing }))).toMatchObject({ status: 'refused', code: 'listing_not_draft' })
    expect((await listingState(w.listing)).state).toBe('listed')
    const draft = await readyDraft(w)
    expect(await m.listing.withdrawListingAction(IDLE, form({ idempotencyKey: key('withdraw'), listingId: draft }))).toMatchObject({ status: 'ok', code: 'withdrawn_free' })
    expect((await listingState(draft)).state).toBe('withdrawn')
  })

  it('compliance refusing a source declaration ends the offer it was filed on; clearing one leaves it', async () => {
    const w = await world()
    const refusedDraft = await readyDraft(w)
    const clearedDraft = await readyDraft(w)
    const [r] = await db.migrator<{ id: string }[]>`SELECT id FROM compliance.provenance_declaration WHERE listing_id = ${refusedDraft}`
    const [c] = await db.migrator<{ id: string }[]>`SELECT id FROM compliance.provenance_declaration WHERE listing_id = ${clearedDraft}`
    sessionState.current = complianceSession(w)
    expect(await m.provenance.decideProvenanceAction({ status: 'idle' } as never, form({ idempotencyKey: key('decide'), declarationId: r.id, decision: 'rejected' }))).toMatchObject({ status: 'ok' })
    expect(await m.provenance.decideProvenanceAction({ status: 'idle' } as never, form({ idempotencyKey: key('decide'), declarationId: c.id, decision: 'cleared' }))).toMatchObject({ status: 'ok' })
    expect(await listingState(refusedDraft)).toEqual({ state: 'rejected', exit_reason: 'unverified_commitment' })
    expect((await listingState(clearedDraft)).state).toBe('intake')
  })
})
