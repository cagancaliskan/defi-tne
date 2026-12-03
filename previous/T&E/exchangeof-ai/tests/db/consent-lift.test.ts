/* Round 3 · Stage 5 (ADR-0015) · Buy on a posted offer, against a real database, through the
   real doors: `bidLift` → `liftPostedOffer` → `createMatch` (with the buyer's order) → the order's
   Esign click → `askProviderAfterLift` → `sendConsentRequest` with the BUYER as named sender.

   What is held here:
     · the lift asks the provider at once: the slice is `consent_requested`, the request names the
       buyer's person as its sender (0604), and it went to the single instrument-specific authority
       ahead of a provider-wide one — or to the provider-wide one when it is the only one;
     · pressing Buy IS the confirmation: a buyer whose desk-deal option is on opens no window on a
       posted lift, and the letter goes;
     · the `buyer_order` document: under the buyer, at the slice's key, hashed, naming the signed
       offer's sha256 and its ask, the price, units, total, currency, the buyer and its person, and
       the instant — and signed through Esign by the person who bought;
     · nobody on the register leaves the slice at `matched` (Desk › Today's `no_person`), and the
       buy still succeeds;
     · a letter that cannot be sent never fails the buy: the slice stays at `matched` and the
       failure is audited;
     · a standing carve-out the provider signed is named on the letter — and the letter still asks;
     · a desk deal's letter is still the desk's: a buyer cannot send it.

   The application modules read DATABASE_URL at import, so the clone's URLs are installed in the
   environment BEFORE they are imported (dynamic imports in beforeAll). */
import { createHash } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { canonicalJson } from '@/domain/audit'
import { testDatabase } from '../helpers/db'
import { addMember, makeCommitment, makeDocument, makeInstrumentRule, makeListing, makeTenant, makeUser, singletonTenant } from '../helpers/factories'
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
        ? { tenantId: s.organizationId, orgType: s.orgType, dbRole: DB_ROLE[s.orgType], role: s.role, kybTier: s.kybTier, userId: s.userId }
        : null,
    dbRoleFor: (orgType: string) => DB_ROLE[orgType],
  }
})
vi.mock('next/cache', () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }))

const LABEL = 'consent_lift'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`
const EPOCH = '2026-09-14T09:00:00.000Z'

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

type Mod = {
  match: typeof import('@/lib/actions/transfers/core/match')
  consent: typeof import('@/lib/actions/transfers/core/consent')
  documents: typeof import('@/lib/actions/transfers/core/documents')
  client: typeof import('@/lib/db/client')
  adapters: typeof import('@/adapters')
  buyerBrowse: typeof import('@/lib/actions/market-buyer/browse')
  withSession: typeof import('@/lib/db/withSession')
  actor: typeof import('@/lib/actions/transfers/actor')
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
    documents: await import('@/lib/actions/transfers/core/documents'),
    client: await import('@/lib/db/client'),
    adapters: await import('@/adapters'),
    buyerBrowse: await import('@/lib/actions/market-buyer/browse'),
    withSession: await import('@/lib/db/withSession'),
    actor: await import('@/lib/actions/transfers/actor'),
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
  // One provider (azure_foundry) for every test: each test's register is the authorities it adds,
  // so a person another test put on the register is retired first.
  await db.migrator`UPDATE market.consent_authority SET active = false WHERE active`
})

let seq = 0
const key = (s: string) => `test-${s}-${++seq}-${Math.random().toString(36).slice(2, 8)}`
const IDLE = { status: 'idle' } as const

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.set(k, v)
  return f
}

type Instrument = 'azure_ptu' | 'vertex_gsu' | 'neocloud_top' | 'anthropic_pt' | 'openai_gc' | 'bedrock_pt'

interface World {
  seller: string
  buyer: string
  provider: string
  buyerOfficer: string
  buyerOwner: string
  authorityUser: string
  desk: string
  staffOrg: string
  listing: string
  rule: string
  instrument: Instrument
  offer: { id: string; sha256: string }
}

/** One posted offer at an ask of 50 USD on a fresh instrument rule of `instrument` (each test
 *  takes its own instrument, so the register's authorities of one test never answer another's). */
async function postedWorld(instrument: Instrument, mode: 'posted' | 'desk' = 'posted'): Promise<World> {
  const seller = await makeTenant(db, { kybTier: 'T2', jurisdiction: 'US', taxResidency: 'US' })
  const buyer = await makeTenant(db, { kybTier: 'T1', jurisdiction: 'GB', taxResidency: 'GB' })
  const provider = await makeTenant(db, { orgType: 'provider' })
  const staff = await singletonTenant(db, 'te_staff')
  const sellerSigner = await makeUser(db)
  const buyerOfficer = await makeUser(db, { name: 'Buyer Person', email: `buyer-${seq}-${Math.random().toString(36).slice(2, 6)}@example.com` })
  const buyerOwner = await makeUser(db)
  const authorityUser = await makeUser(db)
  const desk = await makeUser(db)
  await addMember(db, seller.id, sellerSigner, 'signing_officer')
  await addMember(db, buyer.id, buyerOfficer, 'buyer_officer')
  await addMember(db, buyer.id, buyerOwner, 'owner')
  await addMember(db, provider.id, authorityUser, 'account_owner')
  await addMember(db, staff.id, desk, 'desk')

  await db.migrator`INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction, added_at, verified_at)
                    VALUES (${seller.id}, ${`acct_${seller.slug}`}, 'Seller', 'US', '2026-09-01T00:00:00Z', '2026-09-01T00:00:00Z')`
  await db.migrator`INSERT INTO market.buyer_payment_method (tenant_id, processor_ref, brand, last4, verified_at, active)
                    VALUES (${buyer.id}, ${`pm_${buyer.slug}`}, 'visa', '4242', '2026-09-01T00:00:00Z', true)`
  await db.migrator`INSERT INTO core.acknowledgement (tenant_id, kind, version, signed_by) VALUES (${buyer.id}, 'mirror_intermediation_ban', 'v1', ${buyerOfficer})`
  await db.migrator`INSERT INTO register.provider_account (tenant_id, provider, external_account_id, display_name, adapter)
                    VALUES (${buyer.id}, 'azure_foundry', ${`sub-${buyer.slug}`}, 'Buyer Azure', 'azure_cm_export')`

  const commitment = await makeCommitment(db, seller.id)
  const rule = await makeInstrumentRule(db, { priceMode: mode, instrument })
  const listing = await makeListing(db, seller.id, commitment, rule, {
    state: 'listed',
    divisible: mode !== 'desk',
    priceMode: mode,
    units: '1000.000000',
    jurisdictionPair: 'US-GB',
  })
  if (mode === 'posted') await db.migrator`UPDATE market.listing SET ask = 50.0000000000, ask_currency = 'USD' WHERE id = ${listing}`

  // The seller's signed offer, as the wizard files it: canonical JSON at listing/<id>/seller-schedule.
  const offerBody = { document: 'seller_slice_schedule', listing_id: listing, price_mode: mode, ask: mode === 'posted' ? '50.0000000000' : null, ask_currency: mode === 'posted' ? 'USD' : null, signed_by: sellerSigner }
  const a = await m.adapters.adapters()
  const put = await a.blobs.put(`listing/${listing}/seller-schedule`, new TextEncoder().encode(canonicalJson(offerBody as never)), 'application/json')
  const [offer] = await db.migrator<{ id: string }[]>`
    INSERT INTO core.document (tenant_id, kind, storage_key, sha256, byte_size, mime, uploaded_by, uploaded_at)
    VALUES (${seller.id}, 'seller_slice_schedule', ${put.storageKey}, ${put.sha256}, ${put.byteSize}, 'application/json', ${sellerSigner}, '2026-09-10T00:00:00Z')
    RETURNING id::text AS id`
  await a.attestation.arm({ commitmentRef: commitment, instrument, remaining: '1000.000000', remainingUnit: 'PTU-month' })

  return {
    seller: seller.id, buyer: buyer.id, provider: provider.id, buyerOfficer, buyerOwner, authorityUser, desk,
    staffOrg: staff.id, listing, rule, instrument, offer: { id: offer.id, sha256: put.sha256 },
  }
}

async function authority(w: World, scope: 'instrument' | 'provider', over: { verified?: boolean } = {}): Promise<string> {
  const [row] = await db.migrator<{ id: string }[]>`
    INSERT INTO market.consent_authority (provider, instrument, provider_tenant_id, person_name, email, channel_established_independently, verified_at, provider_user_id, active)
    VALUES ('azure_foundry', ${scope === 'instrument' ? w.instrument : null}::market.instrument_kind, ${w.provider}, ${`Authority ${scope}`},
            ${`authority-${scope}-${w.instrument}@example.com`}, true, ${over.verified === false ? null : '2026-01-01T00:00:00Z'}, ${w.authorityUser}, true)
    RETURNING id`
  return row.id
}

function buyerSession(w: World) {
  return {
    sessionId: 's-buyer', userId: w.buyerOfficer, name: 'Buyer Person', email: 'buyer@example.com', status: 'active', locale: 'en',
    organizationId: w.buyer, organizationName: 'Buyer', role: 'buyer_officer', orgType: 'customer', kybTier: 'T1', memberships: [], impersonatedBy: null, ip: null,
  }
}

async function lift(w: World, units = '10') {
  sessionState.current = buyerSession(w)
  const r = await m.buyerBrowse.bidLift(IDLE, form({ idempotencyKey: key('lift'), listingId: w.listing, units, expectedAsk: '50' }))
  expect(r, JSON.stringify(r)).toMatchObject({ status: 'ok' })
  const [slice] = await db.migrator<{ id: string; state: string }[]>`SELECT id::text AS id, state::text AS state FROM market.slice WHERE listing_id = ${w.listing}`
  return slice
}

async function letterBody(sliceId: string): Promise<Record<string, unknown>> {
  const [doc] = await db.migrator<{ storage_key: string }[]>`
    SELECT d.storage_key FROM market.consent_request cr JOIN core.document d ON d.id = cr.letter_document_id WHERE cr.slice_id = ${sliceId}`
  const a = await m.adapters.adapters()
  const bytes = await a.blobs.get(doc.storage_key)
  return JSON.parse(new TextDecoder().decode(bytes as Uint8Array)) as Record<string, unknown>
}

describe('Buy on a posted offer asks the provider at once (ADR-0015)', () => {
  it('sends the letter with the buyer as its named sender, to the single instrument-specific authority', async () => {
    const w = await postedWorld('azure_ptu')
    await authority(w, 'provider')
    const specific = await authority(w, 'instrument')
    const slice = await lift(w)
    expect(slice.state).toBe('consent_requested')
    const [cr] = await db.migrator<{ authority_id: string; sent_by: string; state: string }[]>`
      SELECT authority_id::text AS authority_id, sent_by::text AS sent_by, state FROM market.consent_request WHERE slice_id = ${slice.id}`
    expect(cr).toEqual({ authority_id: specific, sent_by: w.buyerOfficer, state: 'sent' })
    const letter = await letterBody(slice.id)
    expect(letter.broker_not_principal).toBeTruthy()
    expect(letter).not.toHaveProperty('standing_carve_out')
    // The operation's own audit row names the buyer's person.
    const [audit] = await db.migrator<{ n: number }[]>`
      SELECT count(*)::int AS n FROM ops.audit_event
       WHERE action = 'consent.request' AND resource_id = ${slice.id} AND actor_user_id = ${w.buyerOfficer} AND detail->>'outcome' = 'ok'`
    expect(audit.n).toBe(1)
  })

  it('falls back to the provider-wide authority, and names a signed standing carve-out on the letter — which still asks', async () => {
    const w = await postedWorld('vertex_gsu')
    const wide = await authority(w, 'provider')
    const doc = await makeDocument(db, w.provider, 'carve_out_signature')
    const [proposal] = await db.migrator<{ id: string }[]>`
      INSERT INTO market.carve_out_proposal (provider, instrument, class, proposed_by_tenant_id, proposed_by_user_id, proposed_at, signed_at, signed_document_id, signed_by_user_id)
      VALUES ('azure_foundry', 'vertex_gsu', 'reserved_capacity', ${w.provider}, ${w.authorityUser}, '2026-09-01T00:00:00Z', '2026-09-02T00:00:00Z', ${doc}, ${w.authorityUser})
      RETURNING id::text AS id`
    const slice = await lift(w)
    expect(slice.state).toBe('consent_requested')
    const [cr] = await db.migrator<{ authority_id: string }[]>`SELECT authority_id::text AS authority_id FROM market.consent_request WHERE slice_id = ${slice.id}`
    expect(cr.authority_id).toBe(wide)
    const letter = await letterBody(slice.id)
    expect(letter.per_transaction).toBe(true)
    expect(letter.standing_carve_out).toMatchObject({ proposal_id: proposal.id, class: 'reserved_capacity', applied: false })
    expect(String((letter.standing_carve_out as { note: string }).note)).toMatch(/still asks for consent/)
  })

  it('pressing Buy is the confirmation: a buyer whose desk-deal option is on opens no window, and the letter goes', async () => {
    const w = await postedWorld('neocloud_top')
    await authority(w, 'instrument')
    await db.migrator`INSERT INTO market.buyer_confirmation_policy (tenant_id, required, set_by) VALUES (${w.buyer}, true, ${w.buyerOwner})`
    const slice = await lift(w)
    expect(slice.state).toBe('consent_requested')
    expect((await db.migrator`SELECT 1 FROM market.buyer_confirmation WHERE slice_id = ${slice.id}`).length).toBe(0)
  })

  it('writes the buyer’s order in the match: hashed, under the buyer, naming the signed offer, the terms, the buyer and the instant — and signed by the person who bought', async () => {
    const w = await postedWorld('anthropic_pt')
    await authority(w, 'instrument')
    const slice = await lift(w, '10')
    const docs = await db.migrator<{ id: string; tenant_id: string; storage_key: string; sha256: string; uploaded_by: string }[]>`
      SELECT id::text AS id, tenant_id::text AS tenant_id, storage_key, trim(sha256) AS sha256, uploaded_by::text AS uploaded_by
        FROM core.document WHERE kind = 'buyer_order' AND storage_key LIKE ${`slice/${slice.id}/buyer-order/%`}`
    expect(docs).toHaveLength(1)
    expect(docs[0]).toMatchObject({ tenant_id: w.buyer, uploaded_by: w.buyerOfficer })

    const a = await m.adapters.adapters()
    const bytes = (await a.blobs.get(docs[0].storage_key)) as Uint8Array
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(docs[0].sha256)
    const body = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>
    const [match] = await db.migrator<{ id: string; placed: Date }[]>`SELECT id::text AS id, matched_at AS placed FROM market.match WHERE slice_id = ${slice.id}`
    expect(body).toMatchObject({
      document: 'buyer_order',
      slice_id: slice.id,
      match_id: match.id,
      listing_id: w.listing,
      price_mode: 'posted',
      offer_document: { id: w.offer.id, sha256: w.offer.sha256, ask: '50.0000000000' },
      price_per_unit: '50.0000000000',
      units: '10.000000',
      total: '500.000000',
      currency: 'USD',
      buyer_tenant_id: w.buyer,
      buyer_user_id: w.buyerOfficer,
    })
    expect(new Date(String(body.placed_at)).getTime()).toBe(match.placed.getTime())
    // The seller is not named in the order.
    expect(JSON.stringify(body)).not.toContain(w.seller)

    // The one reader the proof pack uses finds it, and it agrees with the trade.
    const order = await m.withSession.withSession(m.actor.systemCtx(m.actor.jobActor('test')), (tx) => m.documents.buyerOrderOf(tx, slice.id))
    expect(order?.id).toBe(docs[0].id)
    expect(m.documents.orderMatchesTrade(order!.body, { price: '50.0000000000', units: '10.000000', currency: 'USD' })).toBe(true)

    // Signed through Esign like the offer: one envelope over the order's sha256, clicked by the buyer.
    const [env] = await db.migrator<{ id: string; state: string }[]>`SELECT id, state FROM core.esign_envelope WHERE document_sha256 = ${docs[0].sha256}`
    expect(env).toBeTruthy()
    const status = await a.esign.status(env.id)
    expect(status.signatures).toEqual([{ userId: w.buyerOfficer, role: 'signer' }])
  })
})

describe('the chain never fails the buy', () => {
  it('nobody on the register leaves the slice at matched for the desk (no_person) — the buy succeeded', async () => {
    const w = await postedWorld('bedrock_pt')
    await authority(w, 'instrument', { verified: false })
    const slice = await lift(w)
    expect(slice.state).toBe('matched')
    expect((await db.migrator`SELECT 1 FROM market.consent_request WHERE slice_id = ${slice.id}`).length).toBe(0)
    expect((await db.migrator`SELECT 1 FROM core.document WHERE kind = 'buyer_order' AND storage_key LIKE ${`slice/${slice.id}/%`}`).length).toBe(1)
  })

  it('a letter that cannot be sent leaves the slice at matched and is audited; the buy succeeded', async () => {
    const w = await postedWorld('openai_gc')
    await authority(w, 'instrument')
    const a = await m.adapters.adapters()
    const put = a.blobs.put.bind(a.blobs)
    a.blobs.put = async (k, bytes, mime) => {
      if (k.startsWith('transfers/consent_letter')) throw new Error('blob store down')
      return put(k, bytes, mime)
    }
    let slice: { id: string; state: string }
    try {
      slice = await lift(w)
    } finally {
      a.blobs.put = put
    }
    expect(slice.state).toBe('matched')
    expect((await db.migrator`SELECT 1 FROM market.consent_request WHERE slice_id = ${slice.id}`).length).toBe(0)
    const [audit] = await db.migrator<{ n: number }[]>`
      SELECT count(*)::int AS n FROM ops.audit_event
       WHERE action = 'consent.request' AND resource_id = ${slice.id} AND detail->>'outcome' IN ('error', 'refused')`
    expect(audit.n).toBe(1)
  })
})

describe('a desk deal keeps its desk letter', () => {
  it('the buyer of a desk-mode slice may not send its letter (the desk does)', async () => {
    const w = await postedWorld('azure_ptu', 'desk')
    const auth = await authority(w, 'instrument')
    const deskActor = { userId: w.desk, role: 'desk' as const, tenantId: w.staffOrg, orgType: 'te_staff' as const, idempotencyKey: key('desk') }
    const made = await m.match.createMatch({ listingId: w.listing, buyerTenantId: w.buyer, pricePerUnit: '60.0000000000', priceMode: 'desk' }, deskActor)
    expect(made.status, JSON.stringify(made)).toBe('ok')
    const sliceId = (made as { data: { sliceId: string; buyerOrderId?: string } }).data.sliceId
    expect((made as { data: { buyerOrderId?: string } }).data.buyerOrderId).toBeUndefined()
    const buyerActor = { userId: w.buyerOfficer, role: 'buyer_officer' as const, tenantId: w.buyer, orgType: 'customer' as const, idempotencyKey: key('buyer') }
    const r = await m.consent.sendConsentRequest({ sliceId, authorityId: auth }, buyerActor)
    expect(r).toMatchObject({ status: 'refused', code: 'permission_denied' })
    // And the post-lift chain does nothing for a desk deal.
    expect(await m.consent.askProviderAfterLift(sliceId, buyerActor)).toEqual({ outcome: 'not_posted' })
    expect((await db.migrator<{ state: string }[]>`SELECT state::text AS state FROM market.slice WHERE id = ${sliceId}`)[0].state).toBe('matched')
  })
})
