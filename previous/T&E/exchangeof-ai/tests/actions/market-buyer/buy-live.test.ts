/* `buyAction` against a real database (Round 3 · Stage 5, lane B): the "Before you buy" sheet's
   one submit, driven for real through its `"use server"` door with only the request-scoped
   session faked (the technique ./live-db.test.ts and tests/db/consent-lift.test.ts use), down to
   lane A's `liftPostedOffer` → `createMatch` → the buyer's order → the provider's letter.

   ./buy.test.ts holds the submit's logic with every door mocked. This file holds what only the
   database can say:
     · with nothing missing, one press buys: the slice exists, the provider was asked at once with
       the buyer as the letter's sender, the buyer's order is on file, and `market_buyer.buy` has
       its own audit row;
     · THE CARD STEP IS A HOP (Round 4 · Part 3, lane L3b): with no method on file a press is
       refused `payment_method_missing` and writes nothing; the Buy sheet's door
       (`/go/payment-method?id=<offer>`) opens the processor's page (the mock's here), the way back
       records the method the processor holds and lands on the same Buy sheet, and the next press
       signs the pledge and buys — the pledge with its own row and `via: market_buyer.buy`;
     · the processor's `0000` decline leaves the method on file and not verified, a press then is
       refused `payment_method_unverified`, and after a second trip with another card the press
       buys — leaving both methods on file;
     · an offer that bills the buyer takes the agreement AND buys in the same press (walk loop 2,
       E5: no `review_total` stop) — the agreement keeps its own row and version; an unticked
       agreement writes nothing; a lift refused after the agreement keeps it and buys nothing;
     · a lift refused `ask_changed` keeps the pledge that was signed on the way, and the next press
       at the right ask buys without asking for the pledge again;
     · a new ask on the live offer (`updateAskAction`) re-signs the offer, and one above the
       corridor's ceiling is refused `price_outside_corridor` before the screen — the ask, the
       signed offer and the attempt log untouched — while one AT the ceiling stands.

   The application modules read DATABASE_URL at import, so the clone's URLs are installed in the
   environment BEFORE they are imported (dynamic imports in beforeAll). */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { canonicalJson } from '@/domain/audit'
import { testDatabase } from '../../helpers/db'
import { addMember, makeCommitment, makeInstrumentRule, makeListing, makeTenant, makeUser, singletonTenant } from '../../helpers/factories'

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
    activeTenant: (s: { organizationId: string | null; orgType: string | null; role: string | null; kybTier: string; userId: string; accountKind: string }) =>
      s.organizationId && s.orgType && s.role
        ? { tenantId: s.organizationId, orgType: s.orgType, dbRole: DB_ROLE[s.orgType], role: s.role, kybTier: s.kybTier, userId: s.userId, accountKind: s.accountKind }
        : null,
    dbRoleFor: (orgType: string) => DB_ROLE[orgType],
  }
})
vi.mock('next/cache', () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }))
// The payment doors (lib/payments/doors.ts) localise paths; next-intl's navigation cannot load under vitest.
vi.mock('@/i18n/navigation', () => ({ getPathname: ({ locale, href }: { locale: string; href: string }) => `/${locale}${href}` }))

const LABEL = 'market-buyer-buy-live'
const db = testDatabase(LABEL)
const EPOCH = '2026-09-14T09:00:00.000Z'

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${db.name}`
  return u.toString()
}

type Mod = {
  buy: typeof import('@/lib/actions/market-buyer/buy')
  constants: typeof import('@/lib/actions/market-buyer/constants')
  client: typeof import('@/lib/db/client')
  adapters: typeof import('@/adapters')
  listing: typeof import('@/lib/actions/market-seller/listing')
  evidence: typeof import('@/lib/actions/transfers/core/evidence')
}
let m: Mod

async function setClock(iso: string): Promise<void> {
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
    buy: await import('@/lib/actions/market-buyer/buy'),
    constants: await import('@/lib/actions/market-buyer/constants'),
    client: await import('@/lib/db/client'),
    adapters: await import('@/adapters'),
    listing: await import('@/lib/actions/market-seller/listing'),
    evidence: await import('@/lib/actions/transfers/core/evidence'),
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
  // One provider (azure_foundry) for every test: each test's register is the authority it adds.
  await db.migrator`UPDATE market.consent_authority SET active = false WHERE active`
})

let seq = 0
const key = (s: string) => `test-${s}-${++seq}-${Math.random().toString(36).slice(2, 8)}`
const IDLE = { status: 'idle' } as const
const ASK = '50.0000000000'

type Instrument = 'azure_ptu' | 'vertex_gsu' | 'neocloud_top' | 'anthropic_pt'

interface World {
  seller: string
  buyer: string
  provider: string
  buyerOfficer: string
  sellerSigner: string
  authorityUser: string
  listing: string
  instrument: Instrument
}

/** One posted offer at an ask of 50 USD, with its signed offer on file and its attestation armed,
 *  and a buyer at T1 with a provider account. What ELSE the buyer has on file — a verified card,
 *  the pledge — is each test's choice (`over`), because those are the sheet's sections. */
async function postedWorld(
  instrument: Instrument,
  over: { card?: boolean; pledge?: boolean; billsBuyer?: boolean } = {},
): Promise<World> {
  const seller = await makeTenant(db, { kybTier: 'T2', jurisdiction: 'US', taxResidency: 'US' })
  const buyer = await makeTenant(db, { kybTier: 'T1', jurisdiction: 'GB', taxResidency: 'GB' })
  const provider = await makeTenant(db, { orgType: 'provider' })
  const staff = await singletonTenant(db, 'te_staff')
  const sellerSigner = await makeUser(db)
  const buyerOfficer = await makeUser(db, { name: 'Buyer Person', email: `buyer-${seq}-${Math.random().toString(36).slice(2, 6)}@example.com` })
  const authorityUser = await makeUser(db)
  const desk = await makeUser(db)
  await addMember(db, seller.id, sellerSigner, 'signing_officer')
  await addMember(db, buyer.id, buyerOfficer, 'buyer_officer')
  await addMember(db, provider.id, authorityUser, 'account_owner')
  await addMember(db, staff.id, desk, 'desk')

  await db.migrator`INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction, added_at, verified_at)
                    VALUES (${seller.id}, ${`acct_${seller.slug}`}, 'Seller', 'US', '2026-09-01T00:00:00Z', '2026-09-01T00:00:00Z')`
  await db.migrator`INSERT INTO register.provider_account (tenant_id, provider, external_account_id, display_name, adapter)
                    VALUES (${buyer.id}, 'azure_foundry', ${`sub-${buyer.slug}`}, 'Buyer Azure', 'azure_cm_export')`
  if (over.card !== false) {
    await db.migrator`INSERT INTO market.buyer_payment_method (tenant_id, processor_ref, brand, last4, verified_at, active)
                      VALUES (${buyer.id}, ${`pm_${buyer.slug}`}, 'visa', '4242', '2026-09-01T00:00:00Z', true)`
  }
  if (over.pledge !== false) {
    await db.migrator`INSERT INTO core.acknowledgement (tenant_id, kind, version, signed_by) VALUES (${buyer.id}, 'mirror_intermediation_ban', 'v1', ${buyerOfficer})`
  }

  const commitment = await makeCommitment(db, seller.id)
  const rule = await makeInstrumentRule(db, { priceMode: 'posted', instrument })
  const listing = await makeListing(db, seller.id, commitment, rule, {
    state: 'listed',
    divisible: true,
    priceMode: 'posted',
    units: '1000.000000',
    jurisdictionPair: 'US-GB',
  })
  await db.migrator`UPDATE market.listing SET ask = ${ASK}, ask_currency = 'USD' WHERE id = ${listing}`
  // Take-or-pay keeps billing the buyer (0007's generated provider_billing_to_buyer): the offer
  // that needs the confidentiality agreement.
  if (over.billsBuyer) await db.migrator`UPDATE market.listing SET economic_structure = 'take_or_pay' WHERE id = ${listing}`

  // The seller's signed offer, as the wizard files it: canonical JSON at listing/<id>/seller-schedule.
  const offerBody = { document: 'seller_slice_schedule', listing_id: listing, price_mode: 'posted', ask: ASK, ask_currency: 'USD', signed_by: sellerSigner }
  const a = await m.adapters.adapters()
  const put = await a.blobs.put(`listing/${listing}/seller-schedule`, new TextEncoder().encode(canonicalJson(offerBody as never)), 'application/json')
  await db.migrator`
    INSERT INTO core.document (tenant_id, kind, storage_key, sha256, byte_size, mime, uploaded_by, uploaded_at)
    VALUES (${seller.id}, 'seller_slice_schedule', ${put.storageKey}, ${put.sha256}, ${put.byteSize}, 'application/json', ${sellerSigner}, '2026-09-10T00:00:00Z')`
  await a.attestation.arm({ commitmentRef: commitment, instrument, remaining: '1000.000000', remainingUnit: 'PTU-month' })

  // The provider's one active verified authority for this instrument: the letter's addressee.
  await db.migrator`
    INSERT INTO market.consent_authority (provider, instrument, provider_tenant_id, person_name, email, channel_established_independently, verified_at, provider_user_id, active)
    VALUES ('azure_foundry', ${instrument}::market.instrument_kind, ${provider.id}, 'Authority', ${`authority-${instrument}-${seq}@example.com`}, true, '2026-01-01T00:00:00Z', ${authorityUser}, true)`

  return { seller: seller.id, buyer: buyer.id, provider: provider.id, buyerOfficer, sellerSigner, authorityUser, listing, instrument }
}

function signIn(w: World): void {
  sessionState.current = {
    sessionId: `s-buyer-${w.buyer}`, userId: w.buyerOfficer, name: 'Buyer Person', email: 'buyer@example.com', status: 'active', locale: 'en',
    organizationId: w.buyer, organizationName: 'Buyer', role: 'buyer_officer', orgType: 'customer', accountKind: 'company', kybTier: 'T1',
    memberships: [], impersonatedBy: null, ip: '203.0.113.9',
  }
}

/** The Buy sheet's card step (Round 4 · Part 3, lane L3b): the door for this offer, the processor's page (the mock's)
 *  finished with `last4`, and the way back. Returns where the way back lands (the Buy sheet, locale-less). */
async function hopCard(w: World, last4: string): Promise<string | null> {
  signIn(w)
  const session = sessionState.current as never
  const ORIGIN = 'http://localhost:3100'
  const { goPaymentMethod, backPaymentMethod } = await import('@/lib/payments/doors')
  const go = await goPaymentMethod()({ session, locale: 'en', id: w.listing, origin: ORIGIN, backUrl: `${ORIGIN}/en/back/payment-method` })
  if (!('url' in go)) throw new Error(`the door refused: ${go.refused}`)
  const ref = new URL(go.url, ORIGIN).searchParams.get('ref') as string
  const { completeHosted } = await import('@/adapters/mock/hosted')
  await completeHosted('payment-method', ref, { outcome: 'complete', last4, kind: 'card' })
  return backPaymentMethod()({ session, locale: 'en', outcome: 'complete', ref })
}

/** One press of Buy: the lift's fields plus whatever sections the sheet drew. */
async function press(w: World, fields: Record<string, string> = {}) {
  signIn(w)
  const f = new FormData()
  f.set('idempotencyKey', key('buy'))
  f.set('listingId', w.listing)
  f.set('units', '10')
  f.set('expectedAsk', '50')
  for (const [k, v] of Object.entries(fields)) f.set(k, v)
  return m.buy.buyAction(IDLE, f)
}

async function slices(w: World) {
  return db.migrator<{ id: string; state: string }[]>`SELECT id::text AS id, state::text AS state FROM market.slice WHERE listing_id = ${w.listing}`
}

/** The buyer chain's audit rows for this buyer's person, in the order they were written. */
async function auditTrail(w: World) {
  return db.migrator<{ action: string; detail: Record<string, unknown> }[]>`
    SELECT action, detail FROM ops.audit_event
     WHERE tenant_id = ${w.buyer} AND actor_user_id = ${w.buyerOfficer}
       AND action IN ('market_buyer.buy', 'market_buyer.payment_method.add', 'market_buyer.payment_method.verify',
                      'onboarding.acknowledgement.sign', 'market_buyer.nda.accept')
     ORDER BY id`
}

/** The corridor basis the wizard writes (the ask screen re-reads it): list and committed rate 60,
 *  prepaid, no buyer fee — so the ceiling the corridor step records is 60 − 0 − 0 = 60. */
const ASK_BASIS = {
  kind: 'list_rate_equivalent', instrument_list_rate_id: '00000000-0000-4000-8000-00000000a5c0', rate_basis: 'list', list_rate: '60', list_rate_currency: 'USD',
  observed_at: '2026-09-01T00:00:00.000Z', source: 'test', derived: false, fx: null, forecast_as_of: null,
  facts: { structure: 'prepaid', listRate: '60.0000000000', committedRate: '60.0000000000', exitCostPerUnit: null, useValuePerUnit: '0', fees: { sellerRate: '0.1000', buyerRate: '0' } },
  fee_schedule_code: 'assignment_desk', fee_provenance: 'EST',
}

/** The seller's signing officer changes the live offer's ask ("Change the price"). */
async function changeAsk(w: World, ask: string) {
  sessionState.current = {
    sessionId: `s-seller-${w.seller}`, userId: w.sellerSigner, name: 'Seller Person', email: 'seller@example.com', status: 'active', locale: 'en',
    organizationId: w.seller, organizationName: 'Seller', role: 'signing_officer', orgType: 'customer', accountKind: 'company', kybTier: 'T2',
    memberships: [], impersonatedBy: null, ip: '203.0.113.8',
  }
  const f = new FormData()
  f.set('idempotencyKey', key('ask'))
  f.set('listingId', w.listing)
  f.set('ask', ask)
  return m.listing.updateAskAction(IDLE, f)
}

/** The offer's signed versions, newest first. */
async function offerVersions(w: World) {
  return db.migrator<{ id: string; storage_key: string; sha256: string }[]>`
    SELECT id::text AS id, storage_key, trim(sha256) AS sha256 FROM core.document
     WHERE tenant_id = ${w.seller} AND kind = 'seller_slice_schedule' AND storage_key LIKE ${`listing/${w.listing}/seller-schedule/%`}
     ORDER BY uploaded_at DESC, id DESC`
}

describe('buyAction — one press buys a posted offer (ADR-0015)', () => {
  it('with nothing missing: the slice is matched and the provider asked, the order is on file, and the buy has its audit row', async () => {
    const w = await postedWorld('azure_ptu')
    const r = await press(w)
    expect(r, JSON.stringify(r)).toMatchObject({ status: 'ok', code: 'matched' })

    const found = await slices(w)
    expect(found).toHaveLength(1)
    expect(r).toMatchObject({ ref: found[0].id })
    expect(found[0].state).toBe('consent_requested')

    const [cr] = await db.migrator<{ sent_by: string; state: string }[]>`SELECT sent_by::text AS sent_by, state FROM market.consent_request WHERE slice_id = ${found[0].id}`
    expect(cr).toEqual({ sent_by: w.buyerOfficer, state: 'sent' })

    const orders = await db.migrator<{ tenant_id: string }[]>`
      SELECT tenant_id::text AS tenant_id FROM core.document WHERE kind = 'buyer_order' AND storage_key LIKE ${`slice/${found[0].id}/buyer-order/%`}`
    expect(orders).toEqual([{ tenant_id: w.buyer }])

    // No section ran, so the trail is the buy's own row and nothing else.
    expect((await auditTrail(w)).map((e) => [e.action, e.detail.outcome])).toEqual([['market_buyer.buy', 'ok']])
  })

  it('with nothing on file on a prepaid offer: the press is refused until the card step\'s hop; after it, the press signs the pledge and buys', async () => {
    const w = await postedWorld('vertex_gsu', { card: false, pledge: false })
    const refused = await press(w, { pledge: 'yes' })
    expect(refused, JSON.stringify(refused)).toMatchObject({ status: 'refused', code: 'payment_method_missing' })
    expect(await slices(w)).toHaveLength(0)
    expect((await db.migrator`SELECT 1 FROM core.acknowledgement WHERE tenant_id = ${w.buyer}`).length, 'nothing written before the method').toBe(0)

    const landed = await hopCard(w, '4242')
    expect(landed, 'the way back is the Buy sheet that sent the person out').toBe(`/market?sheet=buy&id=${w.listing}`)
    const [method] = await db.migrator<{ brand: string; last4: string; verified_at: Date | null; active: boolean; state: string; processor: string }[]>`
      SELECT brand, last4, verified_at, active, state, processor FROM market.buyer_payment_method WHERE tenant_id = ${w.buyer} AND active`
    expect(method).toMatchObject({ brand: 'visa', last4: '4242', active: true, state: 'verified', processor: 'stripe' })
    expect(method.verified_at?.toISOString()).toBe(EPOCH)

    const r = await press(w, { pledge: 'yes' })
    expect(r, JSON.stringify(r)).toMatchObject({ status: 'ok', code: 'matched' })
    expect((await slices(w)).map((x) => x.state)).toEqual(['consent_requested'])

    const [ack] = await db.migrator<{ version: string; signed_by: string }[]>`
      SELECT version, signed_by::text AS signed_by FROM core.acknowledgement WHERE tenant_id = ${w.buyer} AND kind = 'mirror_intermediation_ban'`
    expect(ack).toEqual({ version: 'v1', signed_by: w.buyerOfficer })

    const trail = await auditTrail(w)
    expect(trail.map((e) => [e.action, e.detail.outcome ?? null])).toEqual([
      ['market_buyer.buy', 'refused'],
      ['market_buyer.payment_method.add', null],
      ['market_buyer.payment_method.verify', null],
      ['onboarding.acknowledgement.sign', null],
      ['market_buyer.buy', 'ok'],
    ])
    expect(trail[1].detail).toMatchObject({ via: 'hosted', processor: 'stripe', kind: 'card', last4: '4242' })
    expect(trail[3].detail).toMatchObject({ kind: 'mirror_intermediation_ban', version: 'v1', alreadySigned: false, via: 'market_buyer.buy' })
    // The agreement was never asked for: a prepaid offer bills the buyer nothing.
    expect((await db.migrator`SELECT 1 FROM market.buyer_nda_acceptance WHERE tenant_id = ${w.buyer}`).length).toBe(0)
  })

  it('the processor’s 0000 decline leaves the method on file and not verified; a press is refused; after another trip with another card the press buys', async () => {
    const w = await postedWorld('neocloud_top', { card: false })
    await hopCard(w, '0000')
    const declined = await press(w)
    expect(declined, JSON.stringify(declined)).toMatchObject({ status: 'refused', code: 'payment_method_unverified' })
    expect(await slices(w)).toHaveLength(0)

    // By last4, never by id: the ids are random uuids, and both rows carry the same frozen added_at.
    const methods = () => db.migrator<{ last4: string; verified_at: Date | null; active: boolean; state: string }[]>`
      SELECT last4, verified_at, active, state FROM market.buyer_payment_method WHERE tenant_id = ${w.buyer} ORDER BY last4`
    expect(await methods()).toEqual([{ last4: '0000', verified_at: null, active: true, state: 'failed' }])
    expect((await auditTrail(w)).map((e) => [e.action, e.detail.outcome ?? e.detail.reason ?? null])).toEqual([
      ['market_buyer.payment_method.add', null],
      ['market_buyer.payment_method.verify', 'verification_failed'],
      ['market_buyer.buy', 'refused'],
    ])

    await hopCard(w, '4242')
    const bought = await press(w)
    expect(bought, JSON.stringify(bought)).toMatchObject({ status: 'ok', code: 'matched' })
    expect((await slices(w)).map((x) => x.state)).toEqual(['consent_requested'])
    const after = await methods()
    expect(after).toHaveLength(2)
    const card = after.find((x) => x.last4 === '4242')
    expect(card?.verified_at?.toISOString()).toBe(EPOCH)
    expect(after.find((x) => x.last4 === '0000')?.verified_at).toBeNull()
  })

  it('an offer that bills the buyer: one press accepts the agreement and buys; an unticked agreement writes nothing', async () => {
    const w = await postedWorld('anthropic_pt', { billsBuyer: true })

    const unticked = await press(w)
    expect(unticked, JSON.stringify(unticked)).toMatchObject({ status: 'refused', code: 'nda_not_accepted' })
    expect((await db.migrator`SELECT 1 FROM market.buyer_nda_acceptance WHERE tenant_id = ${w.buyer}`).length).toBe(0)
    expect(await slices(w)).toHaveLength(0)

    const bought = await press(w, { nda: 'yes' })
    expect(bought, JSON.stringify(bought)).toMatchObject({ status: 'ok', code: 'matched' })
    const found = await slices(w)
    expect(found.map((s) => s.state)).toEqual(['consent_requested'])
    expect(bought).toMatchObject({ ref: found[0].id })
    const [nda] = await db.migrator<{ version: string; accepted_by: string }[]>`
      SELECT version, accepted_by::text AS accepted_by FROM market.buyer_nda_acceptance WHERE tenant_id = ${w.buyer}`
    expect(nda).toEqual({ version: m.constants.NDA_VERSION, accepted_by: w.buyerOfficer })

    expect((await auditTrail(w)).map((e) => [e.action, e.detail.outcome ?? e.detail.reason ?? e.detail.via ?? null])).toEqual([
      ['market_buyer.buy', 'refused'],
      ['market_buyer.nda.accept', 'market_buyer.buy'],
      ['market_buyer.buy', 'ok'],
    ])
  })

  it('a lift refused after the agreement keeps the agreement on file and buys nothing; the next press buys without asking again', async () => {
    const w = await postedWorld('anthropic_pt', { billsBuyer: true })
    const moved = await press(w, { nda: 'yes', expectedAsk: '49' })
    expect(moved, JSON.stringify(moved)).toMatchObject({ status: 'refused', code: 'ask_changed' })
    expect(await slices(w)).toHaveLength(0)
    expect((await db.migrator`SELECT 1 FROM market.buyer_nda_acceptance WHERE tenant_id = ${w.buyer}`).length).toBe(1)

    const bought = await press(w)
    expect(bought, JSON.stringify(bought)).toMatchObject({ status: 'ok', code: 'matched' })
    expect((await auditTrail(w)).map((e) => [e.action, e.detail.outcome ?? e.detail.reason ?? e.detail.via ?? null])).toEqual([
      ['market_buyer.nda.accept', 'market_buyer.buy'],
      ['market_buyer.buy', 'refused'],
      ['market_buyer.buy', 'ok'],
    ])
  })

  it('a lift refused ask_changed keeps the pledge signed on the way; the next press at the right ask buys without the pledge section', async () => {
    const w = await postedWorld('azure_ptu', { pledge: false })
    const moved = await press(w, { pledge: 'yes', expectedAsk: '49' })
    expect(moved, JSON.stringify(moved)).toMatchObject({ status: 'refused', code: 'ask_changed' })
    expect(await slices(w)).toHaveLength(0)
    expect((await db.migrator`SELECT 1 FROM core.acknowledgement WHERE tenant_id = ${w.buyer} AND kind = 'mirror_intermediation_ban'`).length).toBe(1)

    // The sheet re-read: no pledge section, so the form carries no tick — and the buy goes through.
    const bought = await press(w)
    expect(bought, JSON.stringify(bought)).toMatchObject({ status: 'ok', code: 'matched' })
    expect((await slices(w)).map((s) => s.state)).toEqual(['consent_requested'])
    expect((await auditTrail(w)).map((e) => e.action)).toEqual([
      'onboarding.acknowledgement.sign',
      'market_buyer.buy',
      'market_buyer.buy',
    ])
  })

  it('a new ask re-signs the offer: the buy at the new ask names the new version, and the posted-price proof holds', async () => {
    const w = await postedWorld('vertex_gsu')
    await db.migrator`UPDATE market.listing SET corridor_reference_basis = ${JSON.stringify(ASK_BASIS)} WHERE id = ${w.listing}`
    const updated = await changeAsk(w, '55')
    expect(updated, JSON.stringify(updated)).toMatchObject({ status: 'ok', code: 'ask_updated' })

    const offers = await offerVersions(w)
    expect(offers).toHaveLength(2)
    const a = await m.adapters.adapters()
    const newest = JSON.parse(new TextDecoder().decode((await a.blobs.get(offers[0].storage_key)) as Uint8Array)) as Record<string, unknown>
    expect(newest).toMatchObject({ ask: '55.0000000000', ask_currency: 'USD', price_mode: 'posted', signed_by: w.sellerSigner, supersedes: { id: offers[1].id, sha256: offers[1].sha256 } })

    const bought = await press(w, { expectedAsk: '55' })
    expect(bought, JSON.stringify(bought)).toMatchObject({ status: 'ok', code: 'matched' })
    const [slice] = await db.migrator<{ id: string; price: string; units: string; currency: string }[]>`
      SELECT s.id::text AS id, mt.price_per_unit::text AS price, s.units::text AS units, l.settlement_currency AS currency
        FROM market.slice s JOIN market.match mt ON mt.slice_id = s.id JOIN market.listing l ON l.id = s.listing_id
       WHERE s.listing_id = ${w.listing}`
    const [doc] = await db.migrator<{ storage_key: string }[]>`
      SELECT storage_key FROM core.document WHERE kind = 'buyer_order' AND storage_key LIKE ${`slice/${slice.id}/buyer-order/%`}`
    const order = JSON.parse(new TextDecoder().decode((await a.blobs.get(doc.storage_key)) as Uint8Array))
    expect(order.offer_document).toEqual({ id: offers[0].id, sha256: offers[0].sha256, ask: '55.0000000000' })
    const offer = { id: offers[0].id, sha256: offers[0].sha256, ask: newest.ask as string, askCurrency: newest.ask_currency as string }
    expect(m.evidence.postedPriceProof({ trade: { price: slice.price, units: slice.units, currency: slice.currency }, order: { body: order }, offer })).toBeNull()
  })
})

describe('updateAskAction — a live offer never moves above the ceiling (20 §5; the transfer walk, Z9)', () => {
  it('an ask above the ceiling is refused price_outside_corridor before the screen: the ask, the signed offer and the attempt log are untouched; at the ceiling it stands', async () => {
    const w = await postedWorld('vertex_gsu')
    await db.migrator`UPDATE market.listing SET corridor_reference_basis = ${JSON.stringify(ASK_BASIS)}, corridor_ceiling = 60 WHERE id = ${w.listing}`
    const attempts = async () => (await db.migrator`SELECT 1 FROM compliance.screen_attempt WHERE listing_id = ${w.listing} AND surface = 'listing'`).length

    const above = await changeAsk(w, '60.01')
    expect(above, JSON.stringify(above)).toMatchObject({ status: 'refused', code: 'price_outside_corridor', detail: 'above:60.0000000000' })
    const [kept] = await db.migrator<{ ask: string }[]>`SELECT ask::text AS ask FROM market.listing WHERE id = ${w.listing}`
    expect(kept.ask, 'the offer keeps its last ask').toBe(ASK)
    expect(await offerVersions(w), 'no new version is signed').toHaveLength(1)
    expect(await attempts(), 'refused before the screen: no attempt row (the ladder is the screen\'s)').toBe(0)
    // The refusal is on the record: the audit row the state names.
    const ref = above.status === 'refused' ? above.ref : undefined
    expect(ref, 'the refusal names its audit row').toBeTruthy()
    const [audit] = await db.migrator<{ action: string; detail: Record<string, unknown> }[]>`SELECT action, detail FROM ops.audit_event WHERE id = ${ref as string}`
    expect(audit).toMatchObject({ action: 'listing.ask.update', detail: { outcome: 'refused', reason: 'price_outside_corridor' } })

    // At the ceiling the buyer pays no more than list: screened, written, and the offer re-signed (Stage 5).
    const at = await changeAsk(w, '60')
    expect(at, JSON.stringify(at)).toMatchObject({ status: 'ok', code: 'ask_updated' })
    const [moved] = await db.migrator<{ ask: string }[]>`SELECT ask::text AS ask FROM market.listing WHERE id = ${w.listing}`
    expect(moved.ask).toBe('60.0000000000')
    expect(await offerVersions(w)).toHaveLength(2)
    expect(await attempts()).toBe(1)
  })
})
