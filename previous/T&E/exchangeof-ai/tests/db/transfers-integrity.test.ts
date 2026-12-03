/* SECURITY-R1 SEC-L3 · transfers and market integrity, against a real database (0604).

   Each block drives the real operations — createMatch, sendConsentRequest,
   recordProviderResponse, recordExecution, settle, signSettledPrice, completeEvidencePack,
   the jobs — and then the database directly as the runtime roles, to show the rule holds at
   both layers:

     SEC-001  a suspended or sanctioned party does not trade (match, slice trigger, funding),
              nor one named by an unrestored seller halt
     SEC-005  the settled price is signed as the clicking person, by a named signer only
     SEC-006  bound documents; the sender never records the consent; the consent recorder
              never confirms the execution (TS and trigger)
     SEC-007  the destination actually paid carries its own hold; an open re-KYB holds it
     SEC-008  a settlement_run halt with a scope_ref is that organisation's only; a customer
              reads `payout_under_review`, never the halt or the break
     SEC-010  the fee base and the all-in in the settlement currency, with the FX row named
     SEC-015  a desk seat that sits in a party does not match it
     SEC-020  no tenant id in the schedule; no tenant reads a consent letter
     SEC-025  a red price is refused at match and at quote submit; each screen is an attempt
     SEC-026  a lift binds at the ask the buyer saw
     SEC-027  one quote, one match — concurrently too
     SEC-028  an unfunded consent expires after its funding window and frees the units
     SEC-029  `.com.tr` is not a group; a shared member and a circular funding ref are
     SEC-030  the book is read from both parties
     SEC-053  a decline is one conditional update of the buyer's own open quote
     SEC-056  market.print: no staff EXECUTE, search_path ends in pg_temp
     SEC-063  the manifest is stored and hashes to pack_sha256; a completed pack is frozen
     SEC-067  no withdrawal from under a live slice; the minimum lot; a quote bound elsewhere

   SECURITY-R2 (SEC2-L5, 0608):
     SEC2-005 no side without a signer at settle, before any money moves; the pack is sealed over
              the signatures, never the envelope's state alone; a one-sided price is never signed
     SEC2-028 one person on both sides is self_match at settle, whoever is picked first
     SEC2-029 a suspended person is never named; changed or missing bytes are signed_copy_unreadable
     SEC2-006 a pending authority_change review does not hold a payout

   The application modules read DATABASE_URL at import, so the clone's URLs are installed
   before they are imported (dynamic imports in beforeAll), exactly as tests/db/transfers.test.ts. */
import { createHash } from 'node:crypto'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { canonicalJson, type Json } from '@/domain/audit'
import { dec } from '@/domain/decimal'
import { testDatabase } from '../helpers/db'
import { addMember, makeCommitment, makeInstrumentRule, makeListing, makeTenant, makeUser, singletonTenant } from '../helpers/factories'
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

const LABEL = 'transfers_integrity'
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
  consent: typeof import('@/lib/actions/transfers/core/consent')
  execution: typeof import('@/lib/actions/transfers/core/execution')
  settlement: typeof import('@/lib/actions/transfers/core/settlement')
  evidence: typeof import('@/lib/actions/transfers/core/evidence')
  exits: typeof import('@/lib/actions/transfers/core/exits')
  jobs: typeof import('@/lib/jobs/transfers')
  client: typeof import('@/lib/db/client')
  adapters: typeof import('@/adapters')
  withSession: typeof import('@/lib/db/withSession')
  slices: typeof import('@/lib/queries/transfers/slice')
  buyerRfq: typeof import('@/lib/actions/market-buyer/rfq')
  buyerBrowse: typeof import('@/lib/actions/market-buyer/browse')
  sellerQuotes: typeof import('@/lib/actions/market-seller/quotes')
  sellerListing: typeof import('@/lib/actions/market-seller/listing')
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

async function advanceDays(days: number) {
  const [row] = await db.migrator<{ at: Date }[]>`SELECT now_at AS at FROM ops.clock_override`
  await setClock(new Date(row.at.getTime() + days * 86_400_000).toISOString())
}

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  process.env.MOCK_CLOCK = '1'
  process.env.APP_ENV = 'dev'
  m = {
    match: await import('@/lib/actions/transfers/core/match'),
    consent: await import('@/lib/actions/transfers/core/consent'),
    execution: await import('@/lib/actions/transfers/core/execution'),
    settlement: await import('@/lib/actions/transfers/core/settlement'),
    evidence: await import('@/lib/actions/transfers/core/evidence'),
    exits: await import('@/lib/actions/transfers/core/exits'),
    jobs: await import('@/lib/jobs/transfers'),
    client: await import('@/lib/db/client'),
    adapters: await import('@/adapters'),
    withSession: await import('@/lib/db/withSession'),
    slices: await import('@/lib/queries/transfers/slice'),
    buyerRfq: await import('@/lib/actions/market-buyer/rfq'),
    buyerBrowse: await import('@/lib/actions/market-buyer/browse'),
    sellerQuotes: await import('@/lib/actions/market-seller/quotes'),
    sellerListing: await import('@/lib/actions/market-seller/listing'),
  }
  await setClock(EPOCH)
  await m.adapters.adapters()
  await db.migrator`INSERT INTO register.fx_rate (base, quote, rate_date, rate, source) VALUES ('USD', 'TRY', '2026-09-01', 40.0000000000, 'test') ON CONFLICT DO NOTHING`
}, 60_000)

afterAll(async () => {
  await m?.client.closeDb()
})

beforeEach(async () => {
  await setClock(EPOCH)
  sessionState.current = null
})

let seq = 0
const key = (s: string) => `sec-${s}-${++seq}-${Math.random().toString(36).slice(2, 8)}`

interface World {
  seller: string
  buyer: string
  provider: string
  sellerSigner: string
  buyerOfficer: string
  authorityUser: string
  engineer: string
  desk: string
  desk2: string
  deskLead: string
  indexAdmin: string
  indexOrg: string
  staffOrg: string
  authority: string
  listing: string
  commitment: string
  rule: string
}

interface WorldOver {
  floor?: string
  ceiling?: string
  sellerResidency?: string
  buyerResidency?: string
  currency?: 'USD' | 'TRY'
  buyerPayment?: boolean
  structure?: 'prepaid' | 'take_or_pay'
  basis?: Record<string, unknown> | null
  sellerDomain?: string | null
  buyerDomain?: string | null
}

async function world(over: WorldOver = {}): Promise<World> {
  const sRes = over.sellerResidency ?? 'US'
  const bRes = over.buyerResidency ?? 'GB'
  const currency = over.currency ?? (sRes === 'TR' && bRes === 'TR' ? 'TRY' : 'USD')
  const seller = await makeTenant(db, { kybTier: 'T2', jurisdiction: sRes, taxResidency: sRes })
  const buyer = await makeTenant(db, { kybTier: 'T1', jurisdiction: bRes, taxResidency: bRes })
  if (over.sellerDomain) await db.migrator`UPDATE core.tenant SET corporate_domain = ${over.sellerDomain} WHERE id = ${seller.id}`
  if (over.buyerDomain) await db.migrator`UPDATE core.tenant SET corporate_domain = ${over.buyerDomain} WHERE id = ${buyer.id}`
  const provider = await makeTenant(db, { orgType: 'provider' })
  const staff = await singletonTenant(db, 'te_staff')
  const index = await singletonTenant(db, 'benchmark_admin')

  const sellerSigner = await makeUser(db)
  const buyerOfficer = await makeUser(db)
  const authorityUser = await makeUser(db)
  const engineer = await makeUser(db)
  const desk = await makeUser(db)
  const desk2 = await makeUser(db)
  const deskLead = await makeUser(db)
  const indexAdmin = await makeUser(db)
  await addMember(db, seller.id, sellerSigner, 'signing_officer')
  await addMember(db, buyer.id, buyerOfficer, 'buyer_officer')
  await addMember(db, provider.id, authorityUser, 'account_owner')
  await addMember(db, provider.id, engineer, 'provider_engineer')
  await addMember(db, staff.id, desk, 'desk')
  await addMember(db, staff.id, desk2, 'desk')
  await addMember(db, staff.id, deskLead, 'desk_lead')
  await addMember(db, index.id, indexAdmin, 'index_admin')

  await db.migrator`INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction, added_at, verified_at)
                    VALUES (${seller.id}, ${`acct_${seller.slug}`}, 'Seller', ${sRes}, '2026-09-01T00:00:00Z', '2026-09-01T00:00:00Z')`
  await db.migrator`INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction, added_at, verified_at)
                    VALUES (${buyer.id}, ${`acct_${buyer.slug}`}, 'Buyer', ${bRes}, '2026-09-01T00:00:00Z', '2026-09-01T00:00:00Z')`
  if (over.buyerPayment !== false) {
    await db.migrator`INSERT INTO market.buyer_payment_method (tenant_id, processor_ref, brand, last4, verified_at, active)
                      VALUES (${buyer.id}, ${`pm_${buyer.slug}`}, 'visa', '4242', '2026-09-01T00:00:00Z', true)`
  }
  await db.migrator`INSERT INTO core.acknowledgement (tenant_id, kind, version, signed_by) VALUES (${buyer.id}, 'mirror_intermediation_ban', 'v1', ${buyerOfficer})`
  await db.migrator`INSERT INTO register.provider_account (tenant_id, provider, external_account_id, display_name, adapter)
                    VALUES (${buyer.id}, 'azure_foundry', ${`sub-${buyer.slug}`}, 'Buyer Azure', 'azure_cm_export')`

  const commitment = await makeCommitment(db, seller.id)
  const rule = await makeInstrumentRule(db)
  const tr = currency === 'TRY'
  const listing = await makeListing(db, seller.id, commitment, rule, {
    state: 'listed',
    corridorFloor: over.floor ?? (tr ? '1000.0000000000' : '10.0000000000'),
    corridorCeiling: over.ceiling ?? (tr ? '5000.0000000000' : '120.0000000000'),
    settlementCurrency: currency,
    jurisdictionPair: tr ? 'TR-TR' : `${sRes}-${bRes === 'TR' && sRes === 'TR' ? 'US' : bRes}`,
    book: tr ? 'try_domestic' : 'usd_cross_border',
  })
  if (over.structure) await db.migrator`UPDATE market.listing SET economic_structure = ${over.structure}::market.economic_structure WHERE id = ${listing}`
  if (over.basis) await db.migrator`UPDATE market.listing SET corridor_reference_basis = ${JSON.stringify(over.basis)} WHERE id = ${listing}`
  const [authority] = await db.migrator<{ id: string }[]>`
    INSERT INTO market.consent_authority (provider, instrument, provider_tenant_id, person_name, email, channel_established_independently, verified_at, provider_user_id, active)
    VALUES ('azure_foundry', 'azure_ptu', ${provider.id}, 'Authority', 'authority@example.com', true, '2026-01-01T00:00:00Z', ${authorityUser}, true)
    RETURNING id`
  const a = await m.adapters.adapters()
  await a.attestation.arm({ commitmentRef: commitment, instrument: 'azure_ptu', remaining: '1000.000000', remainingUnit: 'PTU-month' })

  return {
    seller: seller.id, buyer: buyer.id, provider: provider.id, sellerSigner, buyerOfficer, authorityUser, engineer, desk, desk2, deskLead,
    indexAdmin, indexOrg: index.id, staffOrg: staff.id, authority: authority.id, listing, commitment, rule,
  }
}

const deskActor = (w: World, who: 'desk' | 'desk2' = 'desk') => ({ userId: who === 'desk' ? w.desk : w.desk2, role: 'desk' as const, tenantId: w.staffOrg, orgType: 'te_staff' as const, idempotencyKey: key(who) })
const leadActor = (w: World) => ({ userId: w.deskLead, role: 'desk_lead' as const, tenantId: w.staffOrg, orgType: 'te_staff' as const, idempotencyKey: key('lead') })
const authorityActor = (w: World) => ({ userId: w.authorityUser, role: 'account_owner' as const, tenantId: w.provider, orgType: 'provider' as const, idempotencyKey: key('auth') })
const engineerActor = (w: World) => ({ userId: w.engineer, role: 'provider_engineer' as const, tenantId: w.provider, orgType: 'provider' as const, idempotencyKey: key('eng') })
const buyerActor = (w: World) => ({ userId: w.buyerOfficer, role: 'buyer_officer' as const, tenantId: w.buyer, orgType: 'customer' as const, idempotencyKey: key('buyer') })

type AnyState = { status: string; code?: string; detail?: string }
function expectOk<T = unknown>(s: AnyState): asserts s is { status: 'ok'; code: string; data: T } {
  if (s.status !== 'ok') throw new Error(`expected ok, got ${JSON.stringify(s)}`)
}
const refusedWith = (s: AnyState) => (s.status === 'refused' ? s.code : `${s.status}:${s.code ?? ''}`)

async function matched(w: World, price = '60.0000000000') {
  const r = await m.match.createMatch({ listingId: w.listing, buyerTenantId: w.buyer, pricePerUnit: price, priceMode: 'desk' }, deskActor(w))
  expectOk(r)
  return (r.data as { sliceId: string }).sliceId
}

async function requested(w: World, price?: string) {
  const slice = await matched(w, price)
  expectOk(await m.consent.sendConsentRequest({ sliceId: slice, authorityId: w.authority }, deskActor(w)))
  return slice
}

async function consented(w: World, price?: string) {
  const slice = await requested(w, price)
  expectOk(await m.consent.recordProviderResponse({ sliceId: slice, outcome: 'consented' }, authorityActor(w)))
  return slice
}

async function executed(w: World, price?: string) {
  const slice = await consented(w, price)
  await advanceDays(1)
  expectOk(
    await m.execution.recordExecution(
      { sliceId: slice, opProvisioned: true, opBillingReattributed: true, opObligationNetted: true, buyerProviderTenantRef: 'azure/sub-buyer' },
      engineerActor(w),
    ),
  )
  return slice
}

async function settled(w: World) {
  const slice = await executed(w)
  await advanceDays(3)
  expectOk(await m.settlement.settle({ sliceId: slice }, deskActor(w)))
  return slice
}

const stateOf = async (slice: string) => (await db.migrator<{ state: string }[]>`SELECT state::text AS state FROM market.slice WHERE id = ${slice}`)[0].state

/** A JSON evidence document filed like the core files one: content-addressed blob + core.document row. */
async function jsonDocument(tenantId: string, kind: string, body: Record<string, unknown>): Promise<string> {
  const a = await m.adapters.adapters()
  const bytes = new TextEncoder().encode(canonicalJson(body as unknown as Json))
  const blob = await a.blobs.put(`transfers/${kind}`, bytes, 'application/json')
  const [row] = await db.migrator<{ id: string }[]>`
    INSERT INTO core.document (tenant_id, kind, storage_key, sha256, mime, byte_size)
    VALUES (${tenantId}, ${kind}, ${blob.storageKey}, ${blob.sha256}, 'application/json', ${blob.byteSize}) RETURNING id`
  return row.id
}

/** A second listing on the same seller and rule (a fresh commitment), listed and attested. */
async function anotherListing(w: World, over: Parameters<typeof makeListing>[4] = {}): Promise<string> {
  const commitment = await makeCommitment(db, w.seller)
  const listing = await makeListing(db, w.seller, commitment, w.rule, { state: 'listed', ...over })
  const a = await m.adapters.adapters()
  await a.attestation.arm({ commitmentRef: commitment, instrument: 'azure_ptu', remaining: '1000.000000', remainingUnit: 'PTU-month' })
  return listing
}

// ── SEC-001 ─────────────────────────────────────────────────────────────────────────────
describe('SEC-001 · a suspended or sanctioned party does not trade', () => {
  it('an admin-suspended seller: createMatch refuses party_suspended, and seller_is_suspended says so', async () => {
    const w = await world()
    await db.migrator`UPDATE core.tenant SET admin_suspended_at = now(), admin_suspended_reason = 'test' WHERE id = ${w.seller}`
    const r = await m.match.createMatch({ listingId: w.listing, buyerTenantId: w.buyer, pricePerUnit: '60', priceMode: 'desk' }, deskActor(w))
    expect(refusedWith(r)).toBe('party_suspended')
    const [row] = await db.migrator<{ s: boolean; b: boolean }[]>`SELECT market.seller_is_suspended(${w.seller}) AS s, market.party_trading_blocked(${w.seller}) AS b`
    expect(row).toEqual({ s: true, b: true })
  })

  it('a buyer with an undisposed sanctions hit is refused; a disposed hit no longer blocks', async () => {
    const w = await world()
    const [hit] = await db.migrator<{ id: string }[]>`
      INSERT INTO compliance.sanctions_screen (tenant_id, subject_type, subject_ref, lists, result)
      VALUES (${w.buyer}, 'org', ${w.buyer}, ARRAY['OFAC']::compliance.sanctions_list[], 'hit') RETURNING id`
    const r = await m.match.createMatch({ listingId: w.listing, buyerTenantId: w.buyer, pricePerUnit: '60', priceMode: 'desk' }, deskActor(w))
    expect(refusedWith(r)).toBe('party_suspended')
    expect(r.status === 'refused' && r.detail).toBeFalsy()
    await db.migrator`UPDATE compliance.sanctions_screen SET disposition = 'false positive — different entity', disposed_by = ${w.deskLead} WHERE id = ${hit.id}`
    expectOk(await m.match.createMatch({ listingId: w.listing, buyerTenantId: w.buyer, pricePerUnit: '60', priceMode: 'desk' }, deskActor(w)))
  })

  it('the slice_capacity trigger refuses a slice for a blocked party, whoever inserts it', async () => {
    const w = await world()
    await db.migrator`INSERT INTO compliance.sanction_event (tenant_id, step, trigger) VALUES (${w.buyer}, 'suspended', 'test')`
    await expect(
      db.as('app_staff', { userId: w.desk, roleSlug: 'desk' }, (tx) =>
        tx`INSERT INTO market.slice (tenant_id, buyer_tenant_id, listing_id, state, units) VALUES (${w.seller}, ${w.buyer}, ${w.listing}, 'matched', 100)`),
    ).rejects.toThrow(/party_suspended/)
  })

  it('an unrestored seller halt naming an organisation blocks it, and only it (the block a disposition opens)', async () => {
    const w = await world()
    await db.migrator`INSERT INTO ops.halt (scope, scope_ref, halted_by, trigger) VALUES ('seller', ${w.buyer}, ${w.deskLead}, 'sanctions_hit')`
    const r = await m.match.createMatch({ listingId: w.listing, buyerTenantId: w.buyer, pricePerUnit: '60', priceMode: 'desk' }, deskActor(w))
    expect(refusedWith(r)).toBe('party_suspended')
    const [row] = await db.migrator<{ buyer: boolean; seller: boolean }[]>`
      SELECT market.party_trading_blocked(${w.buyer}) AS buyer, market.party_trading_blocked(${w.seller}) AS seller`
    expect(row).toEqual({ buyer: true, seller: false })
  })

  it('no collection for a party suspended after the match: the consent is refused and the slice waits', async () => {
    const w = await world()
    const slice = await requested(w)
    await db.migrator`UPDATE core.tenant SET admin_suspended_at = now(), admin_suspended_reason = 'test' WHERE id = ${w.buyer}`
    const r = await m.consent.recordProviderResponse({ sliceId: slice, outcome: 'consented' }, authorityActor(w))
    expect(refusedWith(r)).toBe('party_suspended')
    expect(await stateOf(slice)).toBe('consent_requested')
    const collected = await db.migrator`SELECT 1 FROM market.settlement WHERE slice_id = ${slice}`
    expect(collected.length).toBe(0)
  })
})

// ── SEC-005 ─────────────────────────────────────────────────────────────────────────────
describe('SEC-005 · the settled price is signed by the named signer, as themselves', () => {
  it('owner → permission_denied; a second signing officer → not_a_signer; the named officer signs under their own id', async () => {
    const w = await world()
    const slice = await settled(w)
    const owner = await makeUser(db)
    await addMember(db, w.seller, owner, 'owner')
    const second = await makeUser(db)
    await addMember(db, w.seller, second, 'signing_officer')

    const asOwner = await m.evidence.signSettledPrice({ sliceId: slice }, { userId: owner, role: 'owner', tenantId: w.seller, orgType: 'customer', idempotencyKey: key('o') })
    expect(refusedWith(asOwner)).toBe('permission_denied')
    const asSecond = await m.evidence.signSettledPrice({ sliceId: slice }, { userId: second, role: 'signing_officer', tenantId: w.seller, orgType: 'customer', idempotencyKey: key('2') })
    expect(refusedWith(asSecond)).toBe('not_a_signer')

    expectOk(await m.evidence.signSettledPrice({ sliceId: slice }, { userId: w.sellerSigner, role: 'signing_officer', tenantId: w.seller, orgType: 'customer', idempotencyKey: key('s') }))
    expectOk(await m.evidence.signSettledPrice({ sliceId: slice }, { userId: w.buyerOfficer, role: 'buyer_officer', tenantId: w.buyer, orgType: 'customer', idempotencyKey: key('b') }))

    const [doc] = await db.migrator<{ sha256: string; storage_key: string }[]>`
      SELECT d.sha256, d.storage_key FROM market.evidence_pack p JOIN core.document d ON d.id = p.settled_price_document_id WHERE p.slice_id = ${slice}`
    const envelopes = await db.migrator<{ id: string }[]>`SELECT id FROM core.esign_envelope WHERE document_sha256 = ${doc.sha256}`
    expect(envelopes.length, 'one envelope, stable across calls').toBe(1)
    const signatures = await db.migrator<{ user_id: string; party: string }[]>`SELECT user_id::text AS user_id, role AS party FROM core.esign_signature WHERE envelope_id = ${envelopes[0].id} ORDER BY role`
    expect(signatures).toEqual([
      { user_id: w.buyerOfficer, party: 'countersigner' },
      { user_id: w.sellerSigner, party: 'signer' },
    ])
    // The signer list is part of the signed bytes.
    const a = await m.adapters.adapters()
    const body = JSON.parse(new TextDecoder().decode((await a.blobs.get(doc.storage_key)) as Uint8Array)) as { signers: { user_id: string; role: string }[] }
    expect(body.signers).toEqual([
      { user_id: w.sellerSigner, role: 'signer' },
      { user_id: w.buyerOfficer, role: 'countersigner' },
    ])
  })
})

// ── SEC-006 ─────────────────────────────────────────────────────────────────────────────
describe('SEC-006 · two people, bound documents', () => {
  it('the desk records a consent only with the provider’s document for THIS slice, and never to its own request', async () => {
    const w = await world()
    const slice = await requested(w)
    const bare = await m.consent.recordProviderResponse({ sliceId: slice, outcome: 'consented', writtenResponse: 'ok by phone' }, deskActor(w, 'desk2'))
    expect(refusedWith(bare)).toBe('consent_needs_document')

    const other = await world()
    const otherSlice = await requested(other)
    const foreign = await jsonDocument(w.seller, 'consent_instrument', { slice_id: otherSlice, signed: true })
    const wrong = await m.consent.recordProviderResponse({ sliceId: slice, outcome: 'consented', documentId: foreign }, deskActor(w, 'desk2'))
    expect(refusedWith(wrong)).toBe('document_mismatch')
    const wrongKind = await jsonDocument(w.seller, 'slice_schedule', { slice_id: slice })
    expect(refusedWith(await m.consent.recordProviderResponse({ sliceId: slice, outcome: 'consented', documentId: wrongKind }, deskActor(w, 'desk2')))).toBe('document_mismatch')

    const good = await jsonDocument(w.seller, 'consent_instrument', { slice_id: slice, signed: true })
    const self = await m.consent.recordProviderResponse({ sliceId: slice, outcome: 'consented', documentId: good }, deskActor(w, 'desk'))
    expect(refusedWith(self)).toBe('second_person_required')

    expectOk(await m.consent.recordProviderResponse({ sliceId: slice, outcome: 'consented', documentId: good }, deskActor(w, 'desk2')))
    const [ci] = await db.migrator<{ recorded_by: string; sent_by: string }[]>`
      SELECT ci.recorded_by::text AS recorded_by, cr.sent_by::text AS sent_by
        FROM market.consent_instrument ci JOIN market.consent_request cr ON cr.id = ci.consent_request_id WHERE ci.slice_id = ${slice}`
    expect(ci).toEqual({ recorded_by: w.desk2, sent_by: w.desk })

    // The execution is a third act: never the consent's recorder.
    await advanceDays(1)
    const execInput = { sliceId: slice, opProvisioned: true, opBillingReattributed: true, opObligationNetted: true, buyerProviderTenantRef: 'azure/sub-buyer' }
    expect(refusedWith(await m.execution.recordExecution(execInput, deskActor(w, 'desk2')))).toBe('second_person_required')
    expectOk(await m.execution.recordExecution(execInput, deskActor(w, 'desk')))
  })

  it('the instrument recorded from a response embeds the letter’s and the schedule’s sha256; the schedule names no tenant (SEC-020)', async () => {
    const w = await world()
    const slice = await consented(w)
    const a = await m.adapters.adapters()
    const [row] = await db.migrator<{ ikey: string; letter_sha: string; skey: string; schedule_sha: string }[]>`
      SELECT di.storage_key AS ikey, dl.sha256 AS letter_sha, ds.storage_key AS skey, ds.sha256 AS schedule_sha
        FROM market.consent_instrument ci JOIN core.document di ON di.id = ci.document_id
        JOIN market.consent_request cr ON cr.id = ci.consent_request_id
        JOIN core.document dl ON dl.id = cr.letter_document_id JOIN core.document ds ON ds.id = cr.slice_schedule_document_id
       WHERE ci.slice_id = ${slice}`
    const instrument = JSON.parse(new TextDecoder().decode((await a.blobs.get(row.ikey)) as Uint8Array)) as Record<string, unknown>
    expect(instrument.letter_sha256).toBe(row.letter_sha.trim())
    expect(instrument.schedule_sha256).toBe(row.schedule_sha.trim())
    const schedule = JSON.parse(new TextDecoder().decode((await a.blobs.get(row.skey)) as Uint8Array)) as Record<string, unknown>
    expect(Object.keys(schedule).filter((k) => /tenant|seller|buyer/.test(k))).toEqual([])
  })

  it('the triggers refuse the direct inserts', async () => {
    const w = await world()
    const slice = await requested(w)
    const [cr] = await db.migrator<{ id: string }[]>`SELECT id FROM market.consent_request WHERE slice_id = ${slice}`
    const doc = await jsonDocument(w.seller, 'consent_instrument', { slice_id: slice })
    await expect(
      db.as('app_staff', { userId: w.desk, roleSlug: 'desk' }, (tx) =>
        tx`INSERT INTO market.consent_instrument (tenant_id, listing_id, slice_id, consent_request_id, signed_by_authority_id, document_id)
           VALUES (${w.seller}, ${w.listing}, ${slice}, ${cr.id}, ${w.authority}, ${doc})`),
    ).rejects.toThrow(/second_person_required/)
    // recorded_by is the session's person, whatever the statement says.
    await db.as('app_staff', { userId: w.desk2, roleSlug: 'desk' }, (tx) =>
      tx`INSERT INTO market.consent_instrument (tenant_id, listing_id, slice_id, consent_request_id, signed_by_authority_id, document_id, recorded_by)
         VALUES (${w.seller}, ${w.listing}, ${slice}, ${cr.id}, ${w.authority}, ${doc}, ${w.desk})`)
    const [ci] = await db.migrator<{ recorded_by: string }[]>`SELECT recorded_by::text AS recorded_by FROM market.consent_instrument WHERE slice_id = ${slice}`
    expect(ci.recorded_by).toBe(w.desk2)
    const edoc = await jsonDocument(w.seller, 'execution_confirmation', { slice_id: slice })
    await expect(
      db.as('app_staff', { userId: w.desk2, roleSlug: 'desk' }, (tx) =>
        tx`INSERT INTO market.execution_confirmation (tenant_id, listing_id, slice_id, op_provisioned, op_billing_reattributed, op_obligation_netted, buyer_provider_tenant_ref, document_id)
           VALUES (${w.seller}, ${w.listing}, ${slice}, true, true, true, 'r', ${edoc})`),
    ).rejects.toThrow(/second_person_required/)
  })

  it('fix round (verifier 2 #9, #7): an instrument names its OWN slice\'s request; the desk never records against a request with no sender', async () => {
    const w = await world()
    const mine = await requested(w) // sent by desk
    const [crMine] = await db.migrator<{ id: string }[]>`SELECT id FROM market.consent_request WHERE slice_id = ${mine}`
    // Another slice's request, sent by desk2.
    const second = await anotherListing(w)
    const r2 = await m.match.createMatch({ listingId: second, buyerTenantId: w.buyer, pricePerUnit: '60', priceMode: 'desk' }, deskActor(w))
    expectOk(r2)
    const other = (r2.data as { sliceId: string }).sliceId
    expectOk(await m.consent.sendConsentRequest({ sliceId: other, authorityId: w.authority }, deskActor(w, 'desk2')))
    const [crOther] = await db.migrator<{ id: string }[]>`SELECT id FROM market.consent_request WHERE slice_id = ${other}`
    const doc = await jsonDocument(w.seller, 'consent_instrument', { slice_id: mine })
    // desk sent `mine`; naming desk2's request for it used to pass the sender check.
    await expect(
      db.as('app_staff', { userId: w.desk, roleSlug: 'desk' }, (tx) =>
        tx`INSERT INTO market.consent_instrument (tenant_id, listing_id, slice_id, consent_request_id, signed_by_authority_id, document_id)
           VALUES (${w.seller}, ${w.listing}, ${mine}, ${crOther.id}, ${w.authority}, ${doc})`),
    ).rejects.toThrow(/document_mismatch/)

    // A request whose sender is unknown (open before 0604, not recovered): the desk may not
    // answer it, in the core or directly.
    await db.migrator`UPDATE market.consent_request SET sent_by = NULL WHERE id = ${crMine.id}`
    const good = await jsonDocument(w.seller, 'consent_instrument', { slice_id: mine })
    expect(refusedWith(await m.consent.recordProviderResponse({ sliceId: mine, outcome: 'consented', documentId: good }, deskActor(w, 'desk2')))).toBe('second_person_required')
    expect(refusedWith(await m.consent.recordProviderResponse({ sliceId: mine, outcome: 'refused', documentId: good }, deskActor(w, 'desk2')))).toBe('second_person_required')
    await expect(
      db.as('app_staff', { userId: w.desk2, roleSlug: 'desk' }, (tx) =>
        tx`INSERT INTO market.consent_instrument (tenant_id, listing_id, slice_id, consent_request_id, signed_by_authority_id, document_id)
           VALUES (${w.seller}, ${w.listing}, ${mine}, ${crMine.id}, ${w.authority}, ${doc})`),
    ).rejects.toThrow(/second_person_required/)
    // The provider's own authority still answers it.
    expectOk(await m.consent.recordProviderResponse({ sliceId: mine, outcome: 'consented' }, authorityActor(w)))
  })

  it('fix round (verifier 2 #6): a desk seat records a refusal only with the provider\'s document, and never the sender', async () => {
    const w = await world()
    const slice = await requested(w) // sent by desk
    expect(refusedWith(await m.consent.recordProviderResponse({ sliceId: slice, outcome: 'refused', reason: 'made up' }, deskActor(w, 'desk2')))).toBe('refusal_needs_document')
    const doc = await jsonDocument(w.seller, 'consent_refusal', { slice_id: slice })
    expect(refusedWith(await m.consent.recordProviderResponse({ sliceId: slice, outcome: 'refused', documentId: doc }, deskActor(w)))).toBe('second_person_required')
    const [st] = await db.migrator<{ state: string }[]>`SELECT state::text FROM market.slice WHERE id = ${slice}`
    expect(st.state).toBe('consent_requested')
    expectOk(await m.consent.recordProviderResponse({ sliceId: slice, outcome: 'refused', documentId: doc }, deskActor(w, 'desk2')))
  })
})

// ── SEC-007 ─────────────────────────────────────────────────────────────────────────────
describe('SEC-007 · the destination actually paid carries its own hold', () => {
  it('a seller paid before, whose destination then changes, waits out the new destination’s 24 hours', async () => {
    const w = await world()
    await settled(w) // paid before
    const second = await anotherListing(w)
    const r2 = await m.match.createMatch({ listingId: second, buyerTenantId: w.buyer, pricePerUnit: '60', priceMode: 'desk' }, deskActor(w))
    expectOk(r2)
    const slice = (r2.data as { sliceId: string }).sliceId
    expectOk(await m.consent.sendConsentRequest({ sliceId: slice, authorityId: w.authority }, deskActor(w)))
    expectOk(await m.consent.recordProviderResponse({ sliceId: slice, outcome: 'consented' }, authorityActor(w)))
    await advanceDays(1)
    expectOk(await m.execution.recordExecution({ sliceId: slice, opProvisioned: true, opBillingReattributed: true, opObligationNetted: true, buyerProviderTenantRef: 'r' }, engineerActor(w)))
    // An approved change rewrites the destination in place and restarts its hold
    // (lib/actions/compliance/payouts.ts sets added_at = ops.now()); the migrator stands in
    // for the four-eyes move and restarts the hold alone.
    const [now] = await db.migrator<{ at: string }[]>`SELECT ops.now()::text AS at`
    await db.migrator`UPDATE compliance.trusted_payout_account SET added_at = ${now.at}::timestamptz WHERE tenant_id = ${w.seller}`

    const held = await m.settlement.settle({ sliceId: slice }, deskActor(w))
    expect(refusedWith(held)).toBe('payout_held')
    // The trigger holds the same line against a direct write.
    await expect(
      db.as('app_staff', { userId: w.desk, roleSlug: 'desk' }, (tx) =>
        tx`UPDATE market.settlement SET payout_at = ops.now(), payout_amount = abs(transfer_amount), state = 'paid_out' WHERE slice_id = ${slice}`),
    ).rejects.toThrow(/payout_held/)

    await advanceDays(2)
    expectOk(await m.settlement.settle({ sliceId: slice }, deskActor(w)))
    const [st] = await db.migrator<{ payee_account_id: string | null; account: string }[]>`
      SELECT s.payee_account_id::text AS payee_account_id, a.id::text AS account
        FROM market.settlement s JOIN compliance.trusted_payout_account a ON a.tenant_id = s.payee_tenant_id WHERE s.slice_id = ${slice}`
    expect(st.payee_account_id).toBe(st.account)
  })

  it('an open re-verification of the payee holds the payout until it clears', async () => {
    const w = await world()
    const slice = await executed(w)
    await advanceDays(3)
    const [k] = await db.migrator<{ id: string }[]>`
      INSERT INTO compliance.kyb_check (tenant_id, tier_requested, status, event_trigger) VALUES (${w.seller}, 'T2', 'pending', 'payout_destination_change') RETURNING id`
    expect(refusedWith(await m.settlement.settle({ sliceId: slice }, deskActor(w)))).toBe('payout_held')
    await db.migrator`UPDATE compliance.kyb_check SET status = 'cleared' WHERE id = ${k.id}`
    expectOk(await m.settlement.settle({ sliceId: slice }, deskActor(w)))
  })
})

// ── SEC-008 ─────────────────────────────────────────────────────────────────────────────
describe('SEC-008 · a halt covers what it names; a customer is told “under review”', () => {
  it('a settlement_run halt on A stops A’s payout and not B’s', async () => {
    const a = await world()
    const b = await world()
    const sa = await executed(a)
    await setClock(EPOCH)
    const sb = await executed(b)
    await advanceDays(3)
    await db.migrator`INSERT INTO ops.halt (scope, scope_ref, halted_by, trigger) VALUES ('settlement_run', ${a.seller}, ${a.desk}, 'sec008')`
    try {
      expect(refusedWith(await m.settlement.settle({ sliceId: sa }, deskActor(a)))).toBe('halt_open')
      expectOk(await m.settlement.settle({ sliceId: sb }, deskActor(b)))
    } finally {
      await db.migrator`DELETE FROM ops.halt WHERE trigger = 'sec008'`
    }
  })

  it('fix round (verifier 2 #1): a payee suspended or holding an undisposed hit after execution is not paid — settle, and the trigger, refuse party_suspended', async () => {
    const w = await world()
    const slice = await executed(w)
    await advanceDays(3)
    await db.migrator`UPDATE core.tenant SET admin_suspended_at = ops.now(), admin_suspended_reason = 'fix round test' WHERE id = ${w.seller}`
    try {
      expect(refusedWith(await m.settlement.settle({ sliceId: slice }, deskActor(w)))).toBe('party_suspended')
      await expect(
        db.as('app_staff', { userId: w.desk, roleSlug: 'desk' }, (tx) =>
          tx`UPDATE market.settlement SET payout_at = ops.now(), payout_amount = abs(transfer_amount), state = 'paid_out' WHERE slice_id = ${slice}`),
      ).rejects.toThrow(/party_suspended/)
      const [st] = await db.migrator<{ payout_at: string | null }[]>`SELECT payout_at FROM market.settlement WHERE slice_id = ${slice}`
      expect(st.payout_at).toBeNull()
      // Neither customer is told why; staff read the precise code.
      const seller = await m.slices.settlementView({ tenantId: w.seller, userId: w.sellerSigner, orgType: 'customer', role: 'signing_officer' }, slice)
      expect(seller?.blockers).toContain('payout_under_review')
      expect(seller?.blockers).not.toContain('party_suspended')
      const staff = await m.slices.settlementView({ tenantId: w.staffOrg, userId: w.desk, orgType: 'te_staff', role: 'desk' }, slice)
      expect(staff?.blockers).toContain('party_suspended')
    } finally {
      await db.migrator`UPDATE core.tenant SET admin_suspended_at = NULL, admin_suspended_reason = NULL WHERE id = ${w.seller}`
    }
    // A sanctions hit nobody has disposed of holds the payout the same way; the disposition lifts it.
    const [hit] = await db.migrator<{ id: string }[]>`
      INSERT INTO compliance.sanctions_screen (tenant_id, subject_type, subject_ref, lists, result)
      VALUES (${w.seller}, 'org', ${w.seller}, ARRAY['OFAC']::compliance.sanctions_list[], 'hit') RETURNING id`
    expect(refusedWith(await m.settlement.settle({ sliceId: slice }, deskActor(w)))).toBe('party_suspended')
    await db.migrator`UPDATE compliance.sanctions_screen SET disposition = 'false positive — different entity', disposed_by = ${w.deskLead}, disposed_at = ops.now() WHERE id = ${hit.id}`
    expectOk(await m.settlement.settle({ sliceId: slice }, deskActor(w)))
  })

  it('the customer’s blockers never name a halt or a break; staff read the precise code', async () => {
    const w = await world()
    const slice = await executed(w)
    await db.migrator`INSERT INTO ops.reconciliation_run (kind, status, blocks_counterparty_tenant_id, break_count, max_break_abs, sev)
                      VALUES ('ledger_processor', 'breaks_open', ${w.buyer}, 1, 5, 2)`
    const seller = await m.slices.settlementView({ tenantId: w.seller, userId: w.sellerSigner, orgType: 'customer', role: 'signing_officer' }, slice)
    const buyer = await m.slices.settlementView({ tenantId: w.buyer, userId: w.buyerOfficer, orgType: 'customer', role: 'buyer_officer' }, slice)
    const staff = await m.slices.settlementView({ tenantId: w.staffOrg, userId: w.desk, orgType: 'te_staff', role: 'desk' }, slice)
    for (const v of [seller, buyer]) {
      expect(v?.blockers).toContain('payout_under_review')
      expect(v?.blockers).not.toContain('recon_break_open')
      expect(v?.blockers).not.toContain('halt_open')
    }
    expect(staff?.blockers).toContain('recon_break_open')
  })
})

// ── SEC-010 ─────────────────────────────────────────────────────────────────────────────
describe('SEC-010 · one currency under the fee and the all-in', () => {
  it('a TRY listing with a USD committed rate: base and all-in in TRY, the FX row named', async () => {
    const { NDA_VERSION } = await import('@/lib/actions/market-buyer/constants')
    const w = await world({ sellerResidency: 'TR', buyerResidency: 'TR', structure: 'take_or_pay' })
    // The factory writes the committed rate in the settlement currency; this commitment's is USD.
    await db.migrator`UPDATE market.listing SET committed_rate_currency = 'USD' WHERE id = ${w.listing}`
    await db.migrator`INSERT INTO market.buyer_nda_acceptance (tenant_id, version, accepted_by) VALUES (${w.buyer}, ${NDA_VERSION}, ${w.buyerOfficer})`
    const slice = await matched(w, '4000.0000000000')
    const [fx] = await db.migrator<{ id: string; rate: string }[]>`
      SELECT id::text AS id, rate::text AS rate FROM register.fx_rate
       WHERE base = 'USD' AND quote = 'TRY' AND rate_date <= '2026-09-14' ORDER BY rate_date DESC LIMIT 1`
    const committedTry = dec('120').times(dec(fx.rate))
    const [fa] = await db.migrator<{ base: string; ccy: string; fx: string | null }[]>`
      SELECT base_face_value::text AS base, base_currency AS ccy, base_fx_rate_id::text AS fx FROM market.fee_assessment WHERE slice_id = ${slice}`
    // 100 units × (120 USD × the USD/TRY rate), in TRY, naming the rate.
    expect(fa).toEqual({ base: dec('100').times(committedTry).toFixed(6), ccy: 'TRY', fx: fx.id })
    const [mm] = await db.migrator<{ all_in: string }[]>`SELECT effective_all_in_per_unit::text AS all_in FROM market.match WHERE slice_id = ${slice}`
    // price 4000 + provider billing (the committed rate in TRY), no buyer fee on this schedule.
    expect(mm.all_in).toBe(dec('4000').plus(committedTry).toFixed(10))
  })

  it('the fee trigger refuses a base in another currency, or a converted base with no FX row', async () => {
    const w = await world({ sellerResidency: 'TR', buyerResidency: 'TR' })
    await db.migrator`UPDATE market.listing SET committed_rate_currency = 'USD' WHERE id = ${w.listing}`
    const slice = await matched(w, '4000.0000000000')
    const [fa] = await db.migrator<{ id: string; schedule_id: string }[]>`SELECT id, schedule_id FROM market.fee_assessment WHERE slice_id = ${slice}`
    await expect(
      db.as('app_staff', { userId: w.desk, roleSlug: 'desk' }, (tx) => tx`UPDATE market.fee_assessment SET base_currency = 'USD' WHERE id = ${fa.id}`),
    ).rejects.toThrow(/currency_mismatch/)
    await expect(
      db.as('app_staff', { userId: w.desk, roleSlug: 'desk' }, (tx) => tx`UPDATE market.fee_assessment SET base_fx_rate_id = NULL WHERE id = ${fa.id}`),
    ).rejects.toThrow(/fx_rate_missing/)
  })
})

// ── SEC-015 · SEC-030 ───────────────────────────────────────────────────────────────────
describe('SEC-015 / SEC-030 · who may match, in which book', () => {
  it('a desk seat that also sits in the buyer does not match it', async () => {
    const w = await world()
    // 0104 forbids the seat outright; replica mode stands in for a database that let one
    // through, to show the match holds the line on its own.
    await db.admin.begin(async (tx) => {
      await tx`SET LOCAL session_replication_role = replica`
      await tx`INSERT INTO auth.member (organization_id, user_id, role) VALUES (${w.buyer}, ${w.desk}, 'viewer')`
    })
    const r = await m.match.createMatch({ listingId: w.listing, buyerTenantId: w.buyer, pricePerUnit: '60', priceMode: 'desk' }, deskActor(w))
    expect(refusedWith(r)).toBe('staff_is_party')
  })

  it('TR↔TR on a USD listing, and TR→GB on a TRY listing, are book_mismatch', async () => {
    const trUsd = await world({ sellerResidency: 'TR', buyerResidency: 'TR', currency: 'USD' })
    expect(refusedWith(await m.match.createMatch({ listingId: trUsd.listing, buyerTenantId: trUsd.buyer, pricePerUnit: '60', priceMode: 'desk' }, deskActor(trUsd)))).toBe('book_mismatch')
    const trGb = await world({ sellerResidency: 'TR', buyerResidency: 'GB', currency: 'TRY' })
    expect(refusedWith(await m.match.createMatch({ listingId: trGb.listing, buyerTenantId: trGb.buyer, pricePerUnit: '4000', priceMode: 'desk' }, deskActor(trGb)))).toBe('book_mismatch')
  })
})

// ── SEC-020 ─────────────────────────────────────────────────────────────────────────────
describe('SEC-020 · the consent letter is the provider’s to read', () => {
  it('no tenant session selects a consent_letter; staff still can', async () => {
    const w = await world()
    const slice = await requested(w)
    const asSeller = await db.as('app_tenant', { tenantId: w.seller, userId: w.sellerSigner, roleSlug: 'signing_officer' }, (tx) =>
      tx<{ id: string }[]>`SELECT d.id FROM core.document d JOIN market.consent_request cr ON cr.letter_document_id = d.id WHERE cr.slice_id = ${slice}`)
    expect(asSeller.length).toBe(0)
    const asStaff = await db.as('app_staff', { userId: w.desk, roleSlug: 'desk' }, (tx) =>
      tx<{ id: string }[]>`SELECT d.id FROM core.document d JOIN market.consent_request cr ON cr.letter_document_id = d.id WHERE cr.slice_id = ${slice}`)
    expect(asStaff.length).toBe(1)
  })
})

// ── SEC-025 ─────────────────────────────────────────────────────────────────────────────
describe('SEC-025 · the price that trades is screened', () => {
  const basis = {
    kind: 'list_rate_equivalent',
    instrument_list_rate_id: '00000000-0000-0000-0000-00000000aaaa',
    rate_basis: 'list',
    list_rate: '200.0000000000',
    list_rate_currency: 'USD',
    observed_at: '2026-09-01T00:00:00.000Z',
    source: 'test',
    derived: false,
    fx: null,
    forecast_as_of: null,
    facts: { structure: 'prepaid', listRate: '200.0000000000', committedRate: '120.0000000000', exitCostPerUnit: null, useValuePerUnit: '0.0000000000', fees: { sellerRate: '0.1000', buyerRate: '0' } },
    fee_schedule_code: 'assignment_desk',
    fee_provenance: 'EST',
  }

  it('a desk price inside the corridor but red on the screen is refused; a green one matches', async () => {
    const w = await world({ basis })
    const red = await m.match.createMatch({ listingId: w.listing, buyerTenantId: w.buyer, pricePerUnit: '30', priceMode: 'desk' }, deskActor(w))
    expect(refusedWith(red)).toBe('quote_price_red')
    expect((await db.migrator`SELECT 1 FROM market.slice WHERE listing_id = ${w.listing}`).length).toBe(0)
    expectOk(await m.match.createMatch({ listingId: w.listing, buyerTenantId: w.buyer, pricePerUnit: '90', priceMode: 'desk' }, deskActor(w)))

    // 0906: each screen of the desk's price is one attempt on the seller's ladder — the red
    // one that was refused (and rolled back) as well as the green one that traded.
    const attempts = await db.migrator<{ tenant_id: string; surface: string; band: string; price: string; by: string }[]>`
      SELECT tenant_id, surface, band::text AS band, price_per_unit::text AS price, attempted_by AS by
        FROM compliance.screen_attempt WHERE listing_id = ${w.listing} ORDER BY band`
    expect(attempts.map((a) => [a.surface, a.band, dec(a.price).toString()])).toEqual([['desk_mode1', 'green', '90'], ['desk_mode1', 'red', '30']])
    expect(new Set(attempts.map((a) => a.tenant_id))).toEqual(new Set([w.seller]))
    expect(new Set(attempts.map((a) => a.by))).toEqual(new Set([w.desk]))
  })

  it('a quote is screened at submit: red is refused and never stored, green is stored — both are attempts', async () => {
    const w = await world()
    const rule = await makeInstrumentRule(db, { priceMode: 'rfq' })
    const commitment = await makeCommitment(db, w.seller)
    const listing = await makeListing(db, w.seller, commitment, rule, { state: 'listed', divisible: true, priceMode: 'rfq', units: '500.000000' })
    await db.migrator`UPDATE market.listing SET corridor_reference_basis = ${JSON.stringify(basis)} WHERE id = ${listing}`
    const [rfq] = await db.migrator<{ id: string }[]>`
      INSERT INTO market.rfq (tenant_id, instrument_rule_id, units, unit, deadline_at, state, opened_at)
      VALUES (${w.buyer}, ${rule}, '50.000000', 'PTU-month', '2026-09-15T09:00:00Z', 'open', '2026-09-14T08:00:00Z') RETURNING id`
    sessionState.current = sellerSession(w)
    const submit = (price: string) =>
      m.sellerQuotes.submitQuoteAction(IDLE, form({ idempotencyKey: key('quote'), rfqId: rfq.id, pricePerUnit: price, units: '50', confirm: 'on' }))
    expect(await submit('30')).toMatchObject({ status: 'refused', code: 'quote_price_red' })
    expect((await db.migrator`SELECT 1 FROM market.quote WHERE rfq_id = ${rfq.id}`).length).toBe(0)
    expect((await submit('90')).status).toBe('ok')
    expect((await db.migrator`SELECT 1 FROM market.quote WHERE rfq_id = ${rfq.id}`).length).toBe(1)
    const attempts = await db.migrator<{ surface: string; band: string; by: string }[]>`
      SELECT surface, band::text AS band, attempted_by AS by FROM compliance.screen_attempt WHERE listing_id = ${listing} ORDER BY band`
    expect(attempts).toEqual([
      { surface: 'quote', band: 'green', by: w.sellerSigner },
      { surface: 'quote', band: 'red', by: w.sellerSigner },
    ])
    // The screened party never reads its own attempts (0906).
    await expect(
      db.as('app_tenant', { tenantId: w.seller, userId: w.sellerSigner, roleSlug: 'signing_officer' }, (tx) => tx`SELECT count(*) FROM compliance.screen_attempt`),
    ).rejects.toThrow(/permission denied/)
  })
})

// ── SEC-026 · SEC-027 · SEC-067 (quotes and asks) ───────────────────────────────────────
function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.set(k, v)
  return f
}

function buyerSession(w: World) {
  return {
    sessionId: 's-buyer', userId: w.buyerOfficer, name: 'buyer', email: 'buyer@example.com', status: 'active', locale: 'en',
    organizationId: w.buyer, organizationName: 'Buyer', role: 'buyer_officer', orgType: 'customer', kybTier: 'T1', memberships: [], impersonatedBy: null, ip: null,
  }
}
function sellerSession(w: World) {
  return {
    sessionId: 's-seller', userId: w.sellerSigner, name: 'seller', email: 'seller@example.com', status: 'active', locale: 'en',
    organizationId: w.seller, organizationName: 'Seller', role: 'signing_officer', orgType: 'customer', kybTier: 'T2', memberships: [], impersonatedBy: null, ip: null,
  }
}
const IDLE = { status: 'idle' } as const

async function rfqWorld(w: World, over: { units?: string } = {}) {
  const rule = await makeInstrumentRule(db, { priceMode: 'rfq' })
  const commitment = await makeCommitment(db, w.seller)
  const listing = await makeListing(db, w.seller, commitment, rule, { state: 'listed', divisible: true, priceMode: 'rfq', units: over.units ?? '500.000000' })
  const a = await m.adapters.adapters()
  await a.attestation.arm({ commitmentRef: commitment, instrument: 'azure_ptu', remaining: '1000.000000', remainingUnit: 'PTU-month' })
  const [rfq] = await db.migrator<{ id: string }[]>`
    INSERT INTO market.rfq (tenant_id, instrument_rule_id, units, unit, deadline_at, state, opened_at)
    VALUES (${w.buyer}, ${rule}, '50.000000', 'PTU-month', '2026-09-14T08:00:00Z', 'open', '2026-09-12T08:00:00Z') RETURNING id`
  const [quote] = await db.migrator<{ id: string }[]>`
    INSERT INTO market.quote (tenant_id, rfq_id, listing_id, price_per_unit, currency, units, submitted_at, valid_until)
    VALUES (${w.seller}, ${rfq.id}, ${listing}, 55.0000000000, 'USD', '50.000000', '2026-09-13T08:00:00Z', '2026-09-16T08:00:00Z') RETURNING id`
  return { rule, listing, rfq: rfq.id, quote: quote.id }
}

describe('SEC-026 · a lift binds at the ask the buyer saw', () => {
  it('ask moved between render and submit → ask_changed, no slice; the shown ask → matched', async () => {
    const w = await world()
    const rule = await makeInstrumentRule(db, { priceMode: 'posted' })
    const commitment = await makeCommitment(db, w.seller)
    const listing = await makeListing(db, w.seller, commitment, rule, { state: 'listed', divisible: true, priceMode: 'posted', units: '1000.000000' })
    await db.migrator`UPDATE market.listing SET ask = 50.0000000000, ask_currency = 'USD' WHERE id = ${listing}`
    const a = await m.adapters.adapters()
    await a.attestation.arm({ commitmentRef: commitment, instrument: 'azure_ptu', remaining: '1000.000000', remainingUnit: 'PTU-month' })
    sessionState.current = buyerSession(w)
    // Fix round (verifier 2 #2): a lift that does not say which ask it was shown is invalid, and
    // the door no longer fills the gap with its own read of the ask.
    const blind = await m.buyerBrowse.bidLift(IDLE, form({ idempotencyKey: key('lift'), listingId: listing, units: '10' }))
    expect(blind.status).toBe('invalid')
    expect((await db.migrator`SELECT 1 FROM market.slice WHERE listing_id = ${listing}`).length).toBe(0)
    const moved = await m.buyerBrowse.bidLift(IDLE, form({ idempotencyKey: key('lift'), listingId: listing, units: '10', expectedAsk: '45' }))
    expect(moved).toMatchObject({ status: 'refused', code: 'ask_changed' })
    expect((await db.migrator`SELECT 1 FROM market.slice WHERE listing_id = ${listing}`).length).toBe(0)
    const tooMuch = await m.buyerBrowse.bidLift(IDLE, form({ idempotencyKey: key('lift'), listingId: listing, units: '10', expectedAsk: '50', maxTotal: '499' }))
    expect(tooMuch).toMatchObject({ status: 'refused', code: 'ask_changed' })
    const ok = await m.buyerBrowse.bidLift(IDLE, form({ idempotencyKey: key('lift'), listingId: listing, units: '10', expectedAsk: '50', maxTotal: '500' }))
    expect(ok.status).toBe('ok')
  })
})

describe('SEC-027 / SEC-067 · one quote, one match, on its own listing', () => {
  it('two concurrent accepts of one quote: one matched, one quote_not_acceptable', async () => {
    const w = await world()
    const r = await rfqWorld(w)
    const [first, second] = await Promise.all([
      m.match.acceptQuoteAndMatch({ quoteId: r.quote }, buyerActor(w)),
      m.match.acceptQuoteAndMatch({ quoteId: r.quote }, buyerActor(w)),
    ])
    const outcomes = [first, second].map((x) => (x.status === 'ok' ? 'ok' : refusedWith(x))).sort()
    expect(outcomes).toEqual(['ok', 'quote_not_acceptable'])
    expect((await db.migrator`SELECT 1 FROM market.match WHERE quote_id = ${r.quote}`).length).toBe(1)
    const [idx] = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM pg_indexes WHERE schemaname = 'market' AND indexname = 'match_quote_once'`
    expect(idx.n).toBe(1)
  })

  it('a quote bound to an RFQ listing of another instrument rule is not accepted', async () => {
    const w = await world()
    const r = await rfqWorld(w)
    // The seller's larger RFQ offer on ANOTHER rule — what the largest-offer binding picked.
    const otherRule = await makeInstrumentRule(db, { priceMode: 'rfq' })
    const commitment = await makeCommitment(db, w.seller)
    const other = await makeListing(db, w.seller, commitment, otherRule, { state: 'listed', divisible: true, priceMode: 'rfq', units: '900.000000' })
    const a = await m.adapters.adapters()
    await a.attestation.arm({ commitmentRef: commitment, instrument: 'azure_ptu', remaining: '1000.000000', remainingUnit: 'PTU-month' })
    await db.migrator`UPDATE market.quote SET listing_id = ${other} WHERE id = ${r.quote}`
    const out = await m.match.acceptQuoteAndMatch({ quoteId: r.quote }, buyerActor(w))
    expect(refusedWith(out)).toBe('quote_not_acceptable')
    expect((await db.migrator`SELECT 1 FROM market.match WHERE quote_id = ${r.quote}`).length).toBe(0)
  })

  it('SEC-053: the buyer declines only its own quote, and only while it is open', async () => {
    const w = await world()
    const r = await rfqWorld(w)
    const stranger = await world()
    sessionState.current = buyerSession(stranger)
    expect(await m.buyerRfq.declineQuote(IDLE, form({ idempotencyKey: key('dec'), quoteId: r.quote }))).toMatchObject({ status: 'refused', code: 'quote_not_revealed' })
    expectOk(await m.match.acceptQuoteAndMatch({ quoteId: r.quote }, buyerActor(w)))
    sessionState.current = buyerSession(w)
    expect(await m.buyerRfq.declineQuote(IDLE, form({ idempotencyKey: key('dec'), quoteId: r.quote }))).toMatchObject({ status: 'refused', code: 'quote_not_revealed' })
    const [q] = await db.migrator<{ state: string }[]>`SELECT state::text AS state FROM market.quote WHERE id = ${r.quote}`
    expect(q.state).toBe('accepted')
  })
})

describe('SEC-067 · the offer, the lot', () => {
  it('an offer with a live slice is not withdrawn from under it', async () => {
    const w = await world()
    const r = await rfqWorld(w)
    expectOk(await m.match.acceptQuoteAndMatch({ quoteId: r.quote }, buyerActor(w)))
    const out = await m.exits.withdrawListing({ listingId: r.listing }, deskActor(w))
    expect(refusedWith(out)).toBe('listing_has_live_slices')
  })

  it('the seller’s Withdraw refuses an offer with two transfers running on it, before anything is written', async () => {
    const w = await world()
    const rule = await makeInstrumentRule(db, { priceMode: 'posted' })
    const commitment = await makeCommitment(db, w.seller)
    const listing = await makeListing(db, w.seller, commitment, rule, { state: 'listed', divisible: true, priceMode: 'posted', units: '100.000000' })
    await db.migrator`UPDATE market.listing SET ask = 50.0000000000, ask_currency = 'USD' WHERE id = ${listing}`
    const a = await m.adapters.adapters()
    await a.attestation.arm({ commitmentRef: commitment, instrument: 'azure_ptu', remaining: '1000.000000', remainingUnit: 'PTU-month' })
    const lift = (units: string) => m.match.createMatch({ listingId: listing, buyerTenantId: w.buyer, pricePerUnit: '50', priceMode: 'posted', units }, buyerActor(w))
    expectOk(await lift('10'))
    expectOk(await lift('10'))
    sessionState.current = sellerSession(w)
    const out = await m.sellerListing.withdrawListingAction(IDLE, form({ idempotencyKey: key('withdraw'), listingId: listing, confirmCosts: 'on' }))
    expect(out).toMatchObject({ status: 'refused', code: 'listing_has_live_slices' })
    const states = await db.migrator<{ state: string }[]>`SELECT state::text AS state FROM market.slice WHERE listing_id = ${listing}`
    expect(states.map((x) => x.state)).toEqual(['matched', 'matched'])
    const [l] = await db.migrator<{ state: string }[]>`SELECT state::text AS state FROM market.listing WHERE id = ${listing}`
    expect(l.state).toBe('listed')
  })

  it('a slice below the minimum lot is refused unless it takes the rest', async () => {
    const w = await world()
    const rule = await makeInstrumentRule(db, { priceMode: 'posted' })
    const commitment = await makeCommitment(db, w.seller)
    const listing = await makeListing(db, w.seller, commitment, rule, { state: 'listed', divisible: true, priceMode: 'posted', units: '100.000000' })
    await db.migrator`UPDATE market.listing SET ask = 50.0000000000, ask_currency = 'USD', min_lot = 40 WHERE id = ${listing}`
    const a = await m.adapters.adapters()
    await a.attestation.arm({ commitmentRef: commitment, instrument: 'azure_ptu', remaining: '1000.000000', remainingUnit: 'PTU-month' })
    const lift = (units: string) => m.match.createMatch({ listingId: listing, buyerTenantId: w.buyer, pricePerUnit: '50', priceMode: 'posted', units }, buyerActor(w))
    expect(refusedWith(await lift('10'))).toBe('below_min_lot')
    expectOk(await lift('70'))
    expectOk(await lift('30')) // the remainder, below the lot, may go
  })
})

// ── SEC-028 ─────────────────────────────────────────────────────────────────────────────
describe('SEC-028 · an unfunded consent expires after its funding window', () => {
  it('two business days after a failed collection the job expires the slice and frees its units', async () => {
    const w = await world({ buyerPayment: false })
    await db.migrator`INSERT INTO market.buyer_payment_method (tenant_id, processor_ref, verified_at, active) VALUES (${w.buyer}, 'pm_later', '2026-09-01T00:00:00Z', true)`
    const slice = await requested(w)
    await db.migrator`UPDATE market.buyer_payment_method SET active = false WHERE tenant_id = ${w.buyer}`
    const r = await m.consent.recordProviderResponse({ sliceId: slice, outcome: 'consented' }, authorityActor(w))
    expect(r.status === 'ok' && r.code).toBe('funding_pending')

    await advanceDays(2) // Wednesday: the deadline day still funds
    await m.jobs.transferByExpiry()
    expect(await stateOf(slice)).toBe('consent_requested')

    await advanceDays(1) // Thursday: past it
    const summary = await m.jobs.transferByExpiry()
    expect(summary.detail.fundingLapsed).toBeGreaterThanOrEqual(1)
    const [row] = await db.migrator<{ state: string; exit_reason: string; released: boolean }[]>`
      SELECT state::text AS state, exit_reason, released_at IS NOT NULL AS released FROM market.slice WHERE id = ${slice}`
    expect(row).toEqual({ state: 'expired', exit_reason: 'funding_lapsed', released: true })
    const [l] = await db.migrator<{ available: string }[]>`SELECT units_available::text AS available FROM market.listing WHERE id = ${w.listing}`
    expect(l.available).toBe('100.000000')
  })
})

// ── SEC-029 ─────────────────────────────────────────────────────────────────────────────
describe('SEC-029 · the same-group check', () => {
  const overlap = (s: string, b: string) => m.withSession.withStaff({ userId: null, role: null }, (tx) => m.match.uboOverlap(tx, s, b))

  it('two unrelated .com.tr companies are not one group', async () => {
    const w = await world({ sellerDomain: 'alpha.com.tr', buyerDomain: 'beta.com.tr' })
    expect((await overlap(w.seller, w.buyer)).basis).not.toContain('corporate_domain')
    const same = await world({ sellerDomain: 'enerji.anadolu.com.tr', buyerDomain: 'perakende.anadolu.com.tr' })
    expect((await overlap(same.seller, same.buyer)).basis).toContain('corporate_domain')
  })

  it('a shared member and a circular funding reference are one group', async () => {
    const w = await world()
    const person = await makeUser(db)
    await addMember(db, w.seller, person, 'viewer')
    await addMember(db, w.buyer, person, 'viewer')
    expect((await overlap(w.seller, w.buyer)).basis).toContain('shared_member')

    const v = await world()
    const [acct] = await db.migrator<{ ref: string }[]>`SELECT processor_external_account_ref AS ref FROM compliance.trusted_payout_account WHERE tenant_id = ${v.seller}`
    await db.migrator`INSERT INTO market.buyer_payment_method (tenant_id, processor_ref, verified_at, active) VALUES (${v.buyer}, ${acct.ref}, '2026-09-01T00:00:00Z', true)`
    expect((await overlap(v.seller, v.buyer)).basis).toContain('funding_payout_ref')
  })

  it('a processor-held pair is not compared by reference (pm_… never equals ba_…): it is noted unchecked (SEAMS item 6)', async () => {
    const v = await world()
    const [acct] = await db.migrator<{ ref: string }[]>`SELECT processor_external_account_ref AS ref FROM compliance.trusted_payout_account WHERE tenant_id = ${v.seller}`
    await db.migrator`INSERT INTO market.buyer_payment_method (tenant_id, processor_ref, verified_at, active, processor, state, kind)
                      VALUES (${v.buyer}, ${acct.ref}, '2026-09-01T00:00:00Z', true, 'stripe', 'verified', 'card')`
    const r = await overlap(v.seller, v.buyer)
    expect(r.basis).not.toContain('funding_payout_ref')
    expect(r.unchecked).toContain('funding_payout_ref')
  })
})

// ── SEC-056 ─────────────────────────────────────────────────────────────────────────────
describe('SEC-056 · the print door', () => {
  it('app_staff cannot execute market.print; app_index can; its search_path ends in pg_temp', async () => {
    const [row] = await db.migrator<{ staff: boolean; idx: boolean; config: string[] }[]>`
      SELECT has_function_privilege('app_staff', 'market.print(uuid)', 'EXECUTE') AS staff,
             has_function_privilege('app_index', 'market.print(uuid)', 'EXECUTE') AS idx,
             p.proconfig AS config
        FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'market' AND p.proname = 'print'`
    expect(row.staff).toBe(false)
    expect(row.idx).toBe(true)
    const path = row.config.find((c) => c.startsWith('search_path=')) ?? ''
    expect(path.split(',').map((s) => s.trim()).pop()).toBe('pg_temp')
    expect(path.startsWith('search_path=pg_catalog')).toBe(true)
  })
})

// ── SEC-063 ─────────────────────────────────────────────────────────────────────────────
describe('SEC-063 · a completed pack carries its manifest and is frozen', () => {
  it('sha256(canonical manifest) = pack_sha256; a rewrite is refused; completing again answers the seal', async () => {
    const w = await world()
    const slice = await settled(w)
    expectOk(await m.evidence.signSettledPrice({ sliceId: slice }, { userId: w.sellerSigner, role: 'signing_officer', tenantId: w.seller, orgType: 'customer', idempotencyKey: key('s') }))
    expectOk(await m.evidence.signSettledPrice({ sliceId: slice }, { userId: w.buyerOfficer, role: 'buyer_officer', tenantId: w.buyer, orgType: 'customer', idempotencyKey: key('b') }))
    const first = await m.evidence.completeEvidencePack({ sliceId: slice }, leadActor(w))
    expectOk(first)
    const [p] = await db.migrator<{ id: string; sha: string; manifest: Json }[]>`SELECT id, pack_sha256 AS sha, manifest FROM market.evidence_pack WHERE slice_id = ${slice}`
    expect(createHash('sha256').update(canonicalJson(p.manifest), 'utf8').digest('hex')).toBe(p.sha)
    expect((p.manifest as unknown as { consent_letter?: { sha256?: string } }).consent_letter?.sha256).toMatch(/^[0-9a-f]{64}$/)

    await expect(
      db.as('app_staff', { userId: w.deskLead, roleSlug: 'desk_lead' }, (tx) => tx`UPDATE market.evidence_pack SET hours_to_close = 1 WHERE id = ${p.id}`),
    ).rejects.toThrow(/evidence_pack_frozen/)
    const again = await m.evidence.completeEvidencePack({ sliceId: slice }, leadActor(w))
    expectOk(again)
    expect((again.data as { packSha256: string }).packSha256).toBe(p.sha.trim())

    const view = await m.slices.evidenceView({ tenantId: w.seller, userId: w.sellerSigner, orgType: 'customer', role: 'signing_officer' }, { sliceId: slice })
    expect(view?.manifest).toEqual(p.manifest)
  })

  it('fix round (verifier 2 #5): the index returns a rejected pack; the desk re-seals it once; the old seal is kept; a returned pack is not printed', async () => {
    const w = await world()
    const slice = await settled(w)
    expectOk(await m.evidence.signSettledPrice({ sliceId: slice }, { userId: w.sellerSigner, role: 'signing_officer', tenantId: w.seller, orgType: 'customer', idempotencyKey: key('s') }))
    expectOk(await m.evidence.signSettledPrice({ sliceId: slice }, { userId: w.buyerOfficer, role: 'buyer_officer', tenantId: w.buyer, orgType: 'customer', idempotencyKey: key('b') }))
    expectOk(await m.evidence.completeEvidencePack({ sliceId: slice }, leadActor(w)))
    const [before] = await db.migrator<{ id: string; sha: string }[]>`SELECT id, pack_sha256 AS sha FROM market.evidence_pack WHERE slice_id = ${slice}`

    // Staff cannot mark a pack returned; only the index's definer does.
    await expect(
      db.as('app_staff', { userId: w.deskLead, roleSlug: 'desk_lead' }, (tx) => tx`UPDATE market.evidence_pack SET returned_at = ops.now() WHERE id = ${before.id}`),
    ).rejects.toThrow(/evidence_pack_frozen/)
    await expect(
      db.as('app_staff', { userId: w.deskLead, roleSlug: 'desk_lead' }, (tx) => tx`SELECT market.return_evidence_pack(${slice}::uuid)`),
    ).rejects.toMatchObject({ code: '42501' })
    await db.as('app_index', { userId: w.indexAdmin, roleSlug: 'index_admin' }, (tx) => tx`SELECT market.return_evidence_pack(${slice}::uuid)`)
    // Idempotent: a second return changes nothing and keeps one history row.
    await db.as('app_index', { userId: w.indexAdmin, roleSlug: 'index_admin' }, (tx) => tx`SELECT market.return_evidence_pack(${slice}::uuid)`)
    const seals = await db.migrator<{ sha: string; returned_by: string }[]>`SELECT pack_sha256 AS sha, returned_by::text FROM market.evidence_pack_seal WHERE slice_id = ${slice}`
    expect(seals).toEqual([{ sha: before.sha.trim(), returned_by: w.indexAdmin }])

    // A returned pack is not printed as it was.
    const print = await m.evidence.enterPrint({ sliceId: slice }, { userId: w.indexAdmin, role: 'index_admin', tenantId: w.indexOrg, orgType: 'benchmark_admin', idempotencyKey: key('print') })
    expect(refusedWith(print)).toBe('evidence_pack_incomplete')

    // A partial rewrite that does not re-seal is still refused while returned.
    await expect(
      db.as('app_staff', { userId: w.deskLead, roleSlug: 'desk_lead' }, (tx) => tx`UPDATE market.evidence_pack SET hours_to_close = 1 WHERE id = ${before.id}`),
    ).rejects.toThrow(/evidence_pack_frozen/)

    // The desk seals it again: a new hash, the return consumed, frozen once more.
    const again = await m.evidence.completeEvidencePack({ sliceId: slice }, leadActor(w))
    expectOk(again)
    const [after] = await db.migrator<{ sha: string; returned_at: string | null }[]>`SELECT pack_sha256 AS sha, returned_at FROM market.evidence_pack WHERE slice_id = ${slice}`
    expect(after.returned_at).toBeNull()
    expect(after.sha.trim()).toBe((again.data as { packSha256: string }).packSha256)
    expect(after.sha.trim()).not.toBe(before.sha.trim())
    await expect(
      db.as('app_staff', { userId: w.deskLead, roleSlug: 'desk_lead' }, (tx) => tx`UPDATE market.evidence_pack SET hours_to_close = 1 WHERE id = ${before.id}`),
    ).rejects.toThrow(/evidence_pack_frozen/)
    // History is insert-only for every runtime role.
    await expect(
      db.as('app_staff', { userId: w.deskLead, roleSlug: 'desk_lead' }, (tx) => tx`DELETE FROM market.evidence_pack_seal WHERE slice_id = ${slice}`),
    ).rejects.toMatchObject({ code: '42501' })
  })
})

// ── SECURITY-R2 · SEC2-L5 (0608) ─────────────────────────────────────────────────────────
const sellerSignerActor = (w: World) => ({ userId: w.sellerSigner, role: 'signing_officer' as const, tenantId: w.seller, orgType: 'customer' as const, idempotencyKey: key('s') })

/** What a payout leaves behind: the stamp, the payment event, the processor's own payout. */
async function payoutFacts(slice: string): Promise<{ paidAt: Date | null; payoutEvents: number; processorPayout: string | null }> {
  const [st] = await db.migrator<{ id: string; payout_at: Date | null; processor_ref: string | null }[]>`
    SELECT id, payout_at, processor_ref FROM market.settlement WHERE slice_id = ${slice}`
  const [ev] = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM market.payment_event WHERE settlement_id = ${st.id} AND kind = 'payout'`
  const [pay] = await db.migrator<{ payout_id: string | null }[]>`SELECT payout_id::text AS payout_id FROM mock.payment WHERE id::text = ${st.processor_ref ?? ''}`
  return { paidAt: st.payout_at, payoutEvents: ev.n, processorPayout: pay?.payout_id ?? null }
}
const NOTHING_PAID = { paidAt: null, payoutEvents: 0, processorPayout: null }

/** The settled price's document and its envelope. */
async function settledPriceOf(slice: string): Promise<{ id: string; sha256: string; storageKey: string; envelopeId: string | null }> {
  const [d] = await db.migrator<{ id: string; sha256: string; storage_key: string }[]>`
    SELECT d.id, trim(d.sha256) AS sha256, d.storage_key FROM market.evidence_pack p JOIN core.document d ON d.id = p.settled_price_document_id
     WHERE p.slice_id = ${slice}`
  const [e] = await db.migrator<{ id: string }[]>`SELECT id::text AS id FROM core.esign_envelope WHERE document_sha256 = ${d.sha256}`
  return { id: d.id, sha256: d.sha256, storageKey: d.storage_key, envelopeId: e?.id ?? null }
}

describe('SEC2-005 · a settled price is signed by both sides, or no money moves', () => {
  it('a buyer with nobody who can buy: settle refuses buyer_signer_missing before the payout — no payout event, no processor payout, no document', async () => {
    const w = await world()
    const slice = await executed(w)
    await advanceDays(3)
    await db.migrator`DELETE FROM auth.member WHERE organization_id = ${w.buyer} AND user_id = ${w.buyerOfficer}`
    expect(refusedWith(await m.settlement.settle({ sliceId: slice }, deskActor(w)))).toBe('buyer_signer_missing')
    expect(await payoutFacts(slice)).toEqual(NOTHING_PAID)
    expect(await stateOf(slice)).toBe('executed')
    expect((await db.migrator`SELECT 1 FROM market.evidence_pack WHERE slice_id = ${slice} AND settled_price_document_id IS NOT NULL`).length).toBe(0)

    // Somebody who can buy again: the same settle pays, and the price names both sides.
    await addMember(db, w.buyer, w.buyerOfficer, 'buyer_officer')
    expectOk(await m.settlement.settle({ sliceId: slice }, deskActor(w)))
    expect((await payoutFacts(slice)).payoutEvents).toBe(1)
  })

  it('SEC2-029: a suspended signing officer is never named — seller_signer_missing, and nothing is paid', async () => {
    const w = await world()
    const slice = await executed(w)
    await advanceDays(3)
    await db.migrator`UPDATE auth."user" SET status = 'suspended' WHERE id = ${w.sellerSigner}`
    expect(refusedWith(await m.settlement.settle({ sliceId: slice }, deskActor(w)))).toBe('seller_signer_missing')
    expect(await payoutFacts(slice)).toEqual(NOTHING_PAID)
    const picked = await m.withSession.withStaff({ userId: null, role: null }, (tx) => m.settlement.signersFor(tx, { seller_tenant_id: w.seller, buyer_tenant_id: w.buyer }))
    expect(picked.map((x) => [x.userId, x.role])).toEqual([[w.buyerOfficer, 'countersigner']])
  })

  it('SEC2-028: one person who can buy for the buyer takes a signing seat at the seller — self_match at settle, though the seller’s first pick is someone else', async () => {
    const w = await world()
    const slice = await executed(w)
    await advanceDays(3)
    await addMember(db, w.seller, w.buyerOfficer, 'signing_officer')
    expect(refusedWith(await m.settlement.settle({ sliceId: slice }, deskActor(w)))).toBe('self_match')
    expect(await payoutFacts(slice)).toEqual(NOTHING_PAID)
  })

  it('the pack is sealed over the signatures: an envelope that says countersigned without the buyer’s click is settled_price_unsigned', async () => {
    const w = await world()
    const slice = await settled(w)
    expectOk(await m.evidence.signSettledPrice({ sliceId: slice }, sellerSignerActor(w)))
    const price = await settledPriceOf(slice)
    expect(price.envelopeId).not.toBeNull()
    // A vendor's optimistic state is not a signature.
    await db.migrator`UPDATE core.esign_envelope SET state = 'countersigned', countersignature_ref = document_sha256 WHERE id = ${price.envelopeId}::uuid`
    expect(refusedWith(await m.evidence.completeEvidencePack({ sliceId: slice }, leadActor(w)))).toBe('settled_price_unsigned')
    expect((await db.migrator`SELECT 1 FROM market.evidence_pack WHERE slice_id = ${slice} AND completed_at IS NOT NULL`).length).toBe(0)

    expectOk(await m.evidence.signSettledPrice({ sliceId: slice }, buyerActor(w)))
    expectOk(await m.evidence.completeEvidencePack({ sliceId: slice }, leadActor(w)))
  })

  it('a settled price that names one side only is never signed by both: signing and the pack answer settled_price_unsigned', async () => {
    const w = await world()
    const slice = await settled(w)
    // A document written before SEC2-005 could freeze one side (the buyer's officer gone at payout).
    const oneSided = await jsonDocument(w.seller, 'settled_price', { slice_id: slice, signers: [{ user_id: w.sellerSigner, role: 'signer' }] })
    await db.migrator`UPDATE market.evidence_pack SET settled_price_document_id = ${oneSided} WHERE slice_id = ${slice}`
    const [d] = await db.migrator<{ sha256: string }[]>`SELECT trim(sha256) AS sha256 FROM core.document WHERE id = ${oneSided}`
    const a = await m.adapters.adapters()
    const { envelopeId } = await a.esign.createEnvelope({ title: 'one-sided', sha256: d.sha256, signers: [{ userId: w.sellerSigner, name: 'Seller', email: 's@example.com', role: 'signer' }] })
    const { buildSigningAct } = await import('@/lib/auth/signing-act')
    await a.esign.sign(envelopeId, buildSigningAct({ userId: w.sellerSigner, organizationId: w.seller }, 'signer'))
    // The first-party contract (0053, SEC2-005 in SQL): an empty countersigner group is never satisfied.
    expect((await a.esign.status(envelopeId)).state).toBe('signed')

    expect(refusedWith(await m.evidence.signSettledPrice({ sliceId: slice }, sellerSignerActor(w)))).toBe('settled_price_unsigned')
    expect(refusedWith(await m.evidence.completeEvidencePack({ sliceId: slice }, leadActor(w)))).toBe('settled_price_unsigned')
  })
})

describe('SEC2-029 · the frozen signers are read from bytes that still hash to the document', () => {
  it('changed or missing bytes are signed_copy_unreadable — never re-derived; the bytes back, the named officer signs', async () => {
    const w = await world()
    const slice = await settled(w)
    const price = await settledPriceOf(slice)
    const [blob] = await db.migrator<{ bytes: Uint8Array; mime: string; sha256: string; byte_size: string }[]>`
      SELECT bytes, mime, sha256, byte_size::text AS byte_size FROM mock.blob WHERE storage_key = ${price.storageKey}`
    expect(blob, 'the settled price bytes are in the store').toBeTruthy()

    const forged = Buffer.from(canonicalJson({ slice_id: slice, signers: [{ user_id: w.sellerSigner, role: 'signer' }, { user_id: w.desk, role: 'countersigner' }] } as unknown as Json), 'utf8')
    await db.migrator`UPDATE mock.blob SET bytes = ${forged} WHERE storage_key = ${price.storageKey}`
    expect(refusedWith(await m.evidence.signSettledPrice({ sliceId: slice }, sellerSignerActor(w)))).toBe('signed_copy_unreadable')

    await db.migrator`DELETE FROM mock.blob WHERE storage_key = ${price.storageKey}`
    expect(refusedWith(await m.evidence.signSettledPrice({ sliceId: slice }, sellerSignerActor(w)))).toBe('signed_copy_unreadable')
    expect(refusedWith(await m.evidence.completeEvidencePack({ sliceId: slice }, leadActor(w)))).toBe('signed_copy_unreadable')

    await db.migrator`INSERT INTO mock.blob (storage_key, bytes, mime, sha256, byte_size) VALUES (${price.storageKey}, ${Buffer.from(blob.bytes)}, ${blob.mime}, ${blob.sha256}, ${blob.byte_size}::bigint)`
    expectOk(await m.evidence.signSettledPrice({ sliceId: slice }, sellerSignerActor(w)))
  })
})

describe('SEC2-006 · an authority review does not hold a payout (founder default Q3; 0608)', () => {
  it('a pending authority_change review of the payee: no payout_held blocker, and settle pays through the trigger', async () => {
    const w = await world()
    const slice = await executed(w)
    await advanceDays(3)
    // One pending review (0106 may already have opened it for the officer seat world() adds).
    await db.migrator`INSERT INTO compliance.kyb_check (tenant_id, tier_requested, status, event_trigger)
                      SELECT ${w.seller}, 'T2', 'pending', 'authority_change'
                       WHERE NOT EXISTS (SELECT 1 FROM compliance.kyb_check k WHERE k.tenant_id = ${w.seller} AND k.status = 'pending' AND k.event_trigger = 'authority_change')`
    expect((await db.migrator`SELECT 1 FROM compliance.kyb_check WHERE tenant_id = ${w.seller} AND status = 'pending' AND event_trigger = 'authority_change'`).length).toBe(1)
    const blockers = await m.withSession.withStaff({ userId: w.desk, role: 'desk' }, (tx) =>
      m.settlement.settlementBlockers(tx, { id: slice, seller_tenant_id: w.seller, buyer_tenant_id: w.buyer }),
    )
    expect(blockers).not.toContain('payout_held')
    expectOk(await m.settlement.settle({ sliceId: slice }, deskActor(w)))
    expect((await payoutFacts(slice)).payoutEvents).toBe(1)
  })
})

/* ── Round 4 · Part 2 (L-TRANSFERS) ──────────────────────────────────────────────────────────
   0609: a standing carve-out stands as consent — the TS path and the trigger. #59: the desk lead
   re-freezes a settled price whose signed copy cannot be read back. Appended last: a carve-out is
   provider-wide (no tenant), so every one these tests sign is deleted after its test, before any
   other world could name it on a letter. */

const carveOuts: string[] = []

async function carveOut(
  w: World,
  over: { cap?: string | null; currency?: string; applied?: boolean; consentRecord?: boolean; standing?: boolean } = {},
): Promise<string> {
  const proposer = await makeUser(db)
  await addMember(db, w.provider, proposer, 'account_owner')
  const cap = over.cap === undefined ? '100000.000000' : over.cap
  const currency = cap === null ? null : (over.currency ?? 'USD')
  const [p] = await db.migrator<{ id: string }[]>`
    INSERT INTO market.carve_out_proposal (provider, instrument, class, cap_per_quarter, cap_currency, evidence_pack_as_consent_record,
                                           proposed_by_tenant_id, proposed_by_user_id, proposed_at)
    VALUES ('azure_foundry', 'azure_ptu', 'intra_group', ${cap}, ${currency}, ${over.consentRecord ?? true},
            ${w.provider}, ${proposer}, '2026-09-01T00:00:00Z')
    RETURNING id`
  carveOuts.push(p.id)
  const [doc] = await db.migrator<{ id: string }[]>`
    INSERT INTO core.document (tenant_id, kind, storage_key, sha256, mime, byte_size)
    VALUES (${w.provider}, 'carve_out_signature', ${`test/carve-out/${p.id}`}, ${'c'.repeat(64)}, 'application/pdf', 1024) RETURNING id`
  await db.migrator`UPDATE market.carve_out_proposal SET signed_by_user_id = ${w.authorityUser}, signed_at = '2026-09-04T10:00:00Z', signed_document_id = ${doc.id}
                     WHERE id = ${p.id}`
  if (over.applied !== false) {
    await db.migrator`UPDATE market.carve_out_proposal SET applied_at = '2026-09-05T00:00:00Z', applied_by_user_id = ${w.deskLead} WHERE id = ${p.id}`
  }
  if (over.standing !== false) await db.migrator`UPDATE market.instrument_rule SET consent_status = 'standing' WHERE id = ${w.rule}`
  return p.id
}

describe('0609 · a standing carve-out stands as consent', () => {
  afterEach(async () => {
    while (carveOuts.length) await db.migrator`DELETE FROM market.carve_out_proposal WHERE id = ${carveOuts.pop() as string}`
  })

  it('a covering carve-out: the slice is consented in the request’s own transaction, the signer recorded, the authority told, the pack cites it', async () => {
    const w = await world()
    const proposal = await carveOut(w)
    const slice = await matched(w)
    // The desk's sheet, before the letter: the read model says the carve-out covers (the letter note).
    const deskReader = { tenantId: w.staffOrg, userId: w.desk, orgType: 'te_staff' as const, role: 'desk' as const }
    expect(await m.slices.consentView(deskReader, slice)).toMatchObject({ requestState: null, basis: null, carveOutCovers: true })
    const sent = await m.consent.sendConsentRequest({ sliceId: slice, authorityId: w.authority }, deskActor(w))
    expectOk<Record<string, unknown>>(sent)
    expect(sent.code).toBe('consented')
    expect(sent.data).toMatchObject({ basis: 'standing_carve_out', carveOutProposalId: proposal, quarterUsed: '6000.000000' })
    expect(await stateOf(slice)).toBe('consented')
    // After it: every reader's <ConsentStatus> names the basis and the signing day; the seller too.
    expect(await m.slices.consentView(deskReader, slice)).toMatchObject({
      requestState: 'consented', basis: 'standing_carve_out', carveOutSignedAt: '2026-09-04T10:00:00.000Z', carveOutCovers: false,
    })
    expect(await m.slices.consentView({ tenantId: w.seller, userId: w.sellerSigner, orgType: 'customer', role: 'signing_officer' }, slice)).toMatchObject({
      basis: 'standing_carve_out', carveOutSignedAt: '2026-09-04T10:00:00.000Z',
    })

    const [ci] = await db.migrator<{ basis: string; carve_out_proposal_id: string; recorded_by: string; per_transaction: boolean; authority_user: string }[]>`
      SELECT ci.basis, ci.carve_out_proposal_id::text AS carve_out_proposal_id, ci.recorded_by::text AS recorded_by, ci.per_transaction,
             a.provider_user_id::text AS authority_user
        FROM market.consent_instrument ci JOIN market.consent_authority a ON a.id = ci.signed_by_authority_id WHERE ci.slice_id = ${slice}`
    expect(ci).toEqual({ basis: 'standing_carve_out', carve_out_proposal_id: proposal, recorded_by: w.authorityUser, per_transaction: false, authority_user: w.authorityUser })
    const [cr] = await db.migrator<{ state: string; sent_by: string }[]>`SELECT state, sent_by::text AS sent_by FROM market.consent_request WHERE slice_id = ${slice}`
    expect(cr).toEqual({ state: 'consented', sent_by: w.desk })
    expect((await db.migrator`SELECT 1 FROM market.settlement WHERE slice_id = ${slice}`).length, 'funded on consent').toBe(1)

    // The letter is a notice, and the authority is told, not asked.
    const a = await m.adapters.adapters()
    const [letter] = await db.migrator<{ storage_key: string }[]>`
      SELECT d.storage_key FROM market.consent_request cr JOIN core.document d ON d.id = cr.letter_document_id WHERE cr.slice_id = ${slice}`
    const body = JSON.parse(new TextDecoder().decode((await a.blobs.get(letter.storage_key)) as Uint8Array)) as Record<string, unknown>
    expect(body).toMatchObject({ per_transaction: false, consent_basis: 'standing_carve_out', standing_carve_out: { proposal_id: proposal } })
    expect(String(body.notice)).toMatch(/standing carve-out you signed on 2026-09-04\. No answer is needed\./)
    const mails = await db.migrator<{ template: string }[]>`SELECT template FROM ops.outbox_message WHERE body LIKE ${'%' + slice + '%'} OR subject LIKE ${'%' + slice + '%'}`
    expect(mails.map((x) => x.template)).toContain('consent.recorded_by_carve_out')
    expect(mails.map((x) => x.template)).not.toContain('consent.request')

    const [audit] = await db.migrator<{ detail: Record<string, unknown> }[]>`
      SELECT detail FROM ops.audit_event WHERE action = 'transfers.consent.recorded' AND resource_type = 'slice' AND resource_id = ${slice}`
    expect(audit.detail).toMatchObject({ basis: 'standing_carve_out', proposal_id: proposal, quarter_used: '6000.000000' })
    expect(String(audit.detail.terms_sha256)).toMatch(/^[0-9a-f]{64}$/)

    // The engineer is not the consenter; the pack cites the carve-out.
    await advanceDays(1)
    expectOk(await m.execution.recordExecution({ sliceId: slice, opProvisioned: true, opBillingReattributed: true, opObligationNetted: true, buyerProviderTenantRef: 'azure/sub-buyer' }, engineerActor(w)))
    await advanceDays(3)
    expectOk(await m.settlement.settle({ sliceId: slice }, deskActor(w)))
    expectOk(await m.evidence.signSettledPrice({ sliceId: slice }, sellerSignerActor(w)))
    expectOk(await m.evidence.signSettledPrice({ sliceId: slice }, buyerActor(w)))
    expectOk(await m.evidence.completeEvidencePack({ sliceId: slice }, leadActor(w)))
    const [pack] = await db.migrator<{ manifest: Record<string, unknown> }[]>`SELECT manifest FROM market.evidence_pack WHERE slice_id = ${slice}`
    expect(pack.manifest).toMatchObject({ consent_basis: 'standing_carve_out', standing_carve_out: { id: proposal, signed_document: { sha256: 'c'.repeat(64) } } })
  })

  it.each([
    ['not applied', { applied: false }, 'not_applied'],
    ['not the consent record', { consentRecord: false }, 'not_a_consent_record'],
    ['the rule is not standing', { standing: false }, 'rule_not_standing'],
    ['no cap', { cap: null }, 'no_cap'],
    ['another currency', { currency: 'TRY' }, 'currency_mismatch'],
    ['over this quarter’s cap', { cap: '1000.000000' }, 'cap_exceeded'],
  ] as const)('%s: today’s letter, per transaction, and the reason on the request’s own row', async (_name, over, reason) => {
    const w = await world()
    const proposal = await carveOut(w, over)
    const slice = await matched(w)
    const sent = await m.consent.sendConsentRequest({ sliceId: slice, authorityId: w.authority }, deskActor(w))
    expectOk(sent)
    expect(sent.code).toBe('consent_requested')
    expect(await stateOf(slice)).toBe('consent_requested')
    const [audit] = await db.migrator<{ detail: Record<string, unknown> }[]>`
      SELECT detail FROM ops.audit_event WHERE action = 'consent.request' AND resource_type = 'slice' AND resource_id = ${slice} ORDER BY id DESC LIMIT 1`
    expect(audit.detail).toMatchObject({ outcome: 'ok', carveOut: 'not_covering', carveOutReason: reason, carveOutProposalId: proposal })
    expect((await db.migrator`SELECT 1 FROM market.consent_instrument WHERE slice_id = ${slice}`).length).toBe(0)
    const deskReader = { tenantId: w.staffOrg, userId: w.desk, orgType: 'te_staff' as const, role: 'desk' as const }
    expect(await m.slices.consentView(deskReader, slice)).toMatchObject({ requestState: 'sent', basis: null, carveOutSignedAt: null, carveOutCovers: false })
    // The provider answers per transaction as always.
    expectOk(await m.consent.recordProviderResponse({ sliceId: slice, outcome: 'consented' }, authorityActor(w)))
    const [ci] = await db.migrator<{ basis: string; recorded_by: string }[]>`SELECT basis, recorded_by::text AS recorded_by FROM market.consent_instrument WHERE slice_id = ${slice}`
    expect(ci).toEqual({ basis: 'per_transaction', recorded_by: w.authorityUser })
    expect(await m.slices.consentView(deskReader, slice)).toMatchObject({ requestState: 'consented', basis: 'per_transaction', carveOutSignedAt: null })
  })

  it('the cap counts this quarter: a second slice that would pass it is asked per transaction', async () => {
    const w = await world()
    await carveOut(w, { cap: '10000.000000' })
    const first = await matched(w)
    const one = await m.consent.sendConsentRequest({ sliceId: first, authorityId: w.authority }, deskActor(w))
    expectOk(one)
    expect(one.code).toBe('consented')
    const second = await m.match.createMatch({ listingId: await anotherListing(w), buyerTenantId: w.buyer, pricePerUnit: '60.0000000000', priceMode: 'desk' }, deskActor(w))
    expectOk<{ sliceId: string }>(second)
    const two = await m.consent.sendConsentRequest({ sliceId: second.data.sliceId, authorityId: w.authority }, deskActor(w))
    expectOk(two)
    expect(two.code).toBe('consent_requested')
  })

  it('the trigger: a carve-out basis that does not cover is refused carve_out_not_covering, whoever inserts it; a covered one records the SIGNER', async () => {
    const w = await world()
    const slice = await requested(w)
    const [cr] = await db.migrator<{ id: string }[]>`SELECT id FROM market.consent_request WHERE slice_id = ${slice}`
    const doc = await jsonDocument(w.seller, 'consent_instrument', { slice_id: slice })
    const insert = (proposal: string) =>
      db.as('app_staff', { userId: w.desk2, roleSlug: 'desk' }, (tx) =>
        tx`INSERT INTO market.consent_instrument (tenant_id, listing_id, slice_id, consent_request_id, signed_by_authority_id, document_id, per_transaction, basis, carve_out_proposal_id)
           VALUES (${w.seller}, ${w.listing}, ${slice}, ${cr.id}, ${w.authority}, ${doc}, false, 'standing_carve_out', ${proposal})`)
    const notApplied = await carveOut(w, { applied: false })
    await expect(insert(notApplied)).rejects.toThrow(/carve_out_not_covering/)
    // A per-transaction row may not name a carve-out (CHECK).
    await expect(
      db.as('app_staff', { userId: w.desk2, roleSlug: 'desk' }, (tx) =>
        tx`INSERT INTO market.consent_instrument (tenant_id, listing_id, slice_id, consent_request_id, signed_by_authority_id, document_id, basis, carve_out_proposal_id)
           VALUES (${w.seller}, ${w.listing}, ${slice}, ${cr.id}, ${w.authority}, ${doc}, 'per_transaction', ${notApplied})`),
    ).rejects.toThrow(/consent_instrument_basis_agrees/)

    const covering = await carveOut(w)
    await insert(covering)
    const [ci] = await db.migrator<{ recorded_by: string; per_transaction: boolean }[]>`SELECT recorded_by::text AS recorded_by, per_transaction FROM market.consent_instrument WHERE slice_id = ${slice}`
    expect(ci, 'the signer, never the session’s user').toEqual({ recorded_by: w.authorityUser, per_transaction: false })
    const [covers] = await db.as('app_staff', { userId: w.desk, roleSlug: 'desk' }, (tx) => tx<{ c: boolean }[]>`SELECT market.carve_out_covers(${slice}, ${notApplied}) AS c`)
    expect(covers.c).toBe(false)
  })
})

describe('#59 · the desk lead re-freezes a settled price whose signed copy cannot be read back', () => {
  const freshLead = async (w: World) => {
    const { SystemClock } = await import('@/lib/clock')
    return { ...leadActor(w), stepUpAt: new SystemClock().iso() }
  }
  const leadSession = (w: World) => ({ userId: w.deskLead, role: 'desk_lead', organizationId: w.staffOrg, orgType: 'te_staff', grants: [], impersonatedBy: null, hold: null, ip: null })
  const refreeze = async () => import('@/lib/actions/transfers/core/refreeze')

  it('only while the copy is unreadable, only the desk lead, only after step-up — then a new document naming the old one, signed again, sealed', async () => {
    const w = await world()
    const slice = await settled(w)
    const r = await refreeze()
    const before = await settledPriceOf(slice)
    expect(await r.refreezeOffered(leadSession(w) as never, slice), 'a readable copy offers nothing').toBe(false)
    expect(refusedWith(await r.refreezeSettledPrice({ sliceId: slice, reason: 'test' }, await freshLead(w)))).toBe('state_mismatch')

    await db.migrator`DELETE FROM mock.blob WHERE storage_key = ${before.storageKey}`
    expect(refusedWith(await m.evidence.signSettledPrice({ sliceId: slice }, sellerSignerActor(w)))).toBe('signed_copy_unreadable')
    expect(await r.refreezeOffered(leadSession(w) as never, slice)).toBe(true)
    expect(await r.refreezeOffered({ ...leadSession(w), userId: w.desk, role: 'desk' } as never, slice), 'never to the desk').toBe(false)

    expect(refusedWith(await r.refreezeSettledPrice({ sliceId: slice, reason: 'lost copy' }, { ...deskActor(w), stepUpAt: (await freshLead(w)).stepUpAt }))).toBe('permission_denied')
    expect(refusedWith(await r.refreezeSettledPrice({ sliceId: slice, reason: 'lost copy' }, leadActor(w)))).toBe('step_up_required')

    const done = await r.refreezeSettledPrice({ sliceId: slice, reason: 'the stored copy was lost' }, await freshLead(w))
    expectOk<{ documentId: string; replaces: string }>(done)
    expect(done.data.replaces).toBe(before.id)
    const after = await settledPriceOf(slice)
    expect(after.id).toBe(done.data.documentId)
    const a = await m.adapters.adapters()
    const body = JSON.parse(new TextDecoder().decode((await a.blobs.get(after.storageKey)) as Uint8Array)) as Record<string, unknown>
    expect(body).toMatchObject({ slice_id: slice, replaces: { id: before.id, sha256: before.sha256.trim() }, refrozen: { by: w.deskLead, reason: 'the stored copy was lost' } })
    expect(body.signers).toEqual([{ user_id: w.sellerSigner, role: 'signer' }, { user_id: w.buyerOfficer, role: 'countersigner' }])
    const [row] = await db.migrator<{ detail: Record<string, unknown> }[]>`
      SELECT detail FROM ops.audit_event WHERE action = 'transfers.settled_price.refreeze' AND resource_id = ${slice} AND detail->>'outcome' = 'ok'`
    expect(row.detail).toMatchObject({ replaces: before.id, documentId: after.id, reason: 'the stored copy was lost' })
    expect(await r.refreezeOffered(leadSession(w) as never, slice), 'readable again: nothing to offer').toBe(false)

    expectOk(await m.evidence.signSettledPrice({ sliceId: slice }, sellerSignerActor(w)))
    expectOk(await m.evidence.signSettledPrice({ sliceId: slice }, buyerActor(w)))
    expectOk(await m.evidence.completeEvidencePack({ sliceId: slice }, leadActor(w)))
    expect(refusedWith(await r.refreezeSettledPrice({ sliceId: slice, reason: 'again' }, await freshLead(w))), 'a sealed pack is sealed').toBe('evidence_pack_frozen')
  })

  it('a posted offer’s price is never re-frozen: nobody signs it', async () => {
    const w = await world()
    const slice = await settled(w)
    const before = await settledPriceOf(slice)
    await db.migrator`DELETE FROM mock.blob WHERE storage_key = ${before.storageKey}`
    await db.migrator`UPDATE market.match SET price_mode = 'posted' WHERE slice_id = ${slice}`
    const r = await refreeze()
    expect(refusedWith(await r.refreezeSettledPrice({ sliceId: slice, reason: 'lost copy' }, await freshLead(w)))).toBe('state_mismatch')
    expect(await r.refreezeOffered(leadSession(w) as never, slice)).toBe(false)
  })
})
