/* Buyer-side Market: DB-backed behaviour the brief requires and wave-2 review found
   missing (P5-D#3 — "eligibility gate; NDA gate on the rate column; sealed until
   deadline; accept after reveal only; decline logged; forward-date refusal"; wave2-
   reviews.json `P5-D#3`). registry.test.ts in this same directory only ever asserted
   catalogue shape ("DB-backed behaviour ... this package did not have time to stand up
   in this pass" — its own header) — this file is that missing suite.

   It lives under tests/actions/market-buyer (this fixer's own path for the wave;
   tests/db/** belongs to P1/E-transfers) but runs the tests/db PATTERN: `testDatabase()`
   clones the migrated template for this file alone and drops the clone in `afterAll` —
   it never touches the shared `exchangeof_ai` database the founder's preview reads.
   `createRfq` (a `"use server"` Server Action) is driven for real with only the request-
   scoped session faked — Better Auth reads request headers, which do not exist here —
   the identical technique tests/db/transfers.test.ts already uses to drive this
   package's own actions from outside it. Every other assertion calls the query/core
   functions directly (`eligibilityFor`, `createMatch`, `acceptQuoteAndMatch`) — no
   session to fake, no `'use server'` boundary to cross. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { testDatabase } from '../../helpers/db'
import { addMember, makeInstrumentRule, makeListing, makeTenant, makeUser } from '../../helpers/factories'
import type { TenantContext } from '@/lib/auth/session'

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
// The payment doors (lib/payments/doors.ts) localise paths; next-intl's navigation cannot load under vitest.
vi.mock('@/i18n/navigation', () => ({ getPathname: ({ locale, href }: { locale: string; href: string }) => `/${locale}${href}` }))

const LABEL = 'market-buyer-live'
const db = testDatabase(LABEL)
const EPOCH = '2026-09-14T09:00:00.000Z'
const hoursFromEpoch = (h: number): string => new Date(Date.parse(EPOCH) + h * 3_600_000).toISOString()

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${db.name}`
  return u.toString()
}

type Mod = {
  match: typeof import('@/lib/actions/transfers/core/match')
  eligibility: typeof import('@/lib/queries/market-buyer/eligibility')
  buyerSql: typeof import('@/lib/queries/market-buyer/sql')
  rfqActions: typeof import('@/lib/actions/market-buyer/rfq')
  actionState: typeof import('@/components/market/action-state')
  constants: typeof import('@/lib/actions/market-buyer/constants')
  client: typeof import('@/lib/db/client')
  adapters: typeof import('@/adapters')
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
    match: await import('@/lib/actions/transfers/core/match'),
    eligibility: await import('@/lib/queries/market-buyer/eligibility'),
    buyerSql: await import('@/lib/queries/market-buyer/sql'),
    rfqActions: await import('@/lib/actions/market-buyer/rfq'),
    actionState: await import('@/components/market/action-state'),
    constants: await import('@/lib/actions/market-buyer/constants'),
    client: await import('@/lib/db/client'),
    adapters: await import('@/adapters'),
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
const key = (s: string) => `test-${s}-${++seq}-${Math.random().toString(36).slice(2, 8)}`

function buyerCtx(tenantId: string, userId: string, kybTier: TenantContext['kybTier']): TenantContext {
  return { tenantId, orgType: 'customer', dbRole: 'app_tenant', grants: [], accountKind: 'company', activeMembers: 2, role: 'buyer_officer', kybTier, userId }
}

// ── §1 buyer eligibility gate — the missing step, in the guard's own order ────────────────

describe('eligibilityFor — the buyer eligibility gate (20 §7; ADR-04)', () => {
  it('reports the first missing step, in order: kyb tier, provider account, payment method, mirror ack', async () => {
    const buyer = await makeTenant(db, { kybTier: 'T0' })
    const buyerUser = await makeUser(db)
    await addMember(db, buyer.id, buyerUser, 'buyer_officer')

    const eligAt = (kyb: TenantContext['kybTier']) => {
      const ctx = buyerCtx(buyer.id, buyerUser, kyb)
      return m.buyerSql.asBuyerTenant(ctx, (tx) => m.eligibility.eligibilityFor(tx, ctx))
    }

    expect((await eligAt('T0')).missingStep).toBe('kyb_tier')
    expect((await eligAt('T1')).missingStep).toBe('provider_account')

    await db.migrator`INSERT INTO register.provider_account (tenant_id, provider, external_account_id, display_name, adapter)
                       VALUES (${buyer.id}, 'azure_foundry', ${`sub-${buyer.slug}`}, 'Buyer Azure', 'azure_cm_export')`
    expect((await eligAt('T1')).missingStep).toBe('payment_method')

    await db.migrator`INSERT INTO market.buyer_payment_method (tenant_id, processor_ref, brand, last4, verified_at, active)
                       VALUES (${buyer.id}, ${`pm-${buyer.slug}`}, 'visa', '4242', ${EPOCH}, true)`
    expect((await eligAt('T1')).missingStep).toBe('mirror_ack')

    await db.migrator`INSERT INTO core.acknowledgement (tenant_id, kind, version, signed_by) VALUES (${buyer.id}, 'mirror_intermediation_ban', 'v1', ${buyerUser})`
    const complete = await eligAt('T1')
    expect(complete.missingStep).toBeNull()
    expect(complete.eligible).toBe(true)
    expect(complete.ndaAccepted).toBe(false)
  })

  it('ndaAccepted is true only at the CURRENT NDA_VERSION — a stale-version acceptance does not qualify', async () => {
    const buyer = await makeTenant(db, { kybTier: 'T1' })
    const buyerUser = await makeUser(db)
    await addMember(db, buyer.id, buyerUser, 'buyer_officer')
    await db.migrator`INSERT INTO register.provider_account (tenant_id, provider, external_account_id, display_name, adapter)
                       VALUES (${buyer.id}, 'azure_foundry', ${`sub-${buyer.slug}`}, 'Buyer Azure', 'azure_cm_export')`
    await db.migrator`INSERT INTO market.buyer_payment_method (tenant_id, processor_ref, brand, last4, verified_at, active)
                       VALUES (${buyer.id}, ${`pm-${buyer.slug}`}, 'visa', '4242', ${EPOCH}, true)`
    await db.migrator`INSERT INTO core.acknowledgement (tenant_id, kind, version, signed_by) VALUES (${buyer.id}, 'mirror_intermediation_ban', 'v1', ${buyerUser})`

    const ctx = buyerCtx(buyer.id, buyerUser, 'T1')
    const elig = () => m.buyerSql.asBuyerTenant(ctx, (tx) => m.eligibility.eligibilityFor(tx, ctx))

    // A stray, superseded-version row (the exact "old representation" the wave-3 NDA
    // decision — market.buyer_nda_acceptance, version = NDA_VERSION — refuses).
    await db.migrator`INSERT INTO market.buyer_nda_acceptance (tenant_id, version, accepted_by) VALUES (${buyer.id}, 'nda-v0', ${buyerUser})`
    expect((await elig()).ndaAccepted).toBe(false)

    await db.migrator`INSERT INTO market.buyer_nda_acceptance (tenant_id, version, accepted_by) VALUES (${buyer.id}, ${m.constants.NDA_VERSION}, ${buyerUser})`
    expect((await elig()).ndaAccepted).toBe(true)
  })
})

// ── §2 the NDA gate on the rate column, enforced where a match is actually made ───────────

/** A full, eligible-buyer, attested, corridor-open world — everything `createMatch` needs
 *  to reach its own checks rather than refuse earlier for an unrelated reason. NDA is
 *  deliberately NOT included: it is the one condition each test below adds or withholds. */
async function tradeableWorld(over: { priceMode?: 'posted' | 'rfq' | 'desk'; divisible?: boolean; economicStructure?: 'prepaid' | 'take_or_pay' } = {}) {
  const seller = await makeTenant(db, { kybTier: 'T2' })
  const buyer = await makeTenant(db, { kybTier: 'T1' })
  const buyerOfficer = await makeUser(db)
  await addMember(db, buyer.id, buyerOfficer, 'buyer_officer')

  await db.migrator`INSERT INTO register.provider_account (tenant_id, provider, external_account_id, display_name, adapter)
                     VALUES (${buyer.id}, 'azure_foundry', ${`sub-${buyer.slug}`}, 'Buyer Azure', 'azure_cm_export')`
  await db.migrator`INSERT INTO market.buyer_payment_method (tenant_id, processor_ref, brand, last4, verified_at, active)
                     VALUES (${buyer.id}, ${`pm-${buyer.slug}`}, 'visa', '4242', ${EPOCH}, true)`
  await db.migrator`INSERT INTO core.acknowledgement (tenant_id, kind, version, signed_by) VALUES (${buyer.id}, 'mirror_intermediation_ban', 'v1', ${buyerOfficer})`

  const sellerVerifier = await makeUser(db)
  const [commitment] = await db.migrator<{ id: string }[]>`
    INSERT INTO register.commitment (tenant_id, provider, kind, label, amount, currency, starts_on, ends_on, promotional,
                                      data_quality, verified_by, verified_at, committed_rate, committed_rate_unit, committed_rate_currency)
    VALUES (${seller.id}, 'azure_foundry', 'reserved_throughput', 'Test commitment', '1000000.000000', 'USD',
            '2026-01-01', '2027-12-31', false, 'verified', ${sellerVerifier}, ${EPOCH}, '120.0000000000', 'per_ptu_month', 'USD')
    RETURNING id`
  const ruleId = await makeInstrumentRule(db, { priceMode: over.priceMode ?? 'posted' })
  const listing = await makeListing(db, seller.id, commitment.id, ruleId, {
    state: 'listed',
    divisible: over.divisible ?? false,
    priceMode: over.priceMode ?? 'posted',
    corridorFloor: '10.0000000000',
    corridorCeiling: '120.0000000000',
  })
  if (over.economicStructure) {
    await db.migrator`UPDATE market.listing SET economic_structure = ${over.economicStructure} WHERE id = ${listing}`
  }
  // Mode 3 lifts the POSTED ask, read under the listing lock (SECURITY-R1 SEC-026): a posted
  // offer with no ask has nothing to lift. The ask is the price these tests lift at.
  if ((over.priceMode ?? 'posted') === 'posted') {
    await db.migrator`UPDATE market.listing SET ask = '60.0000000000', ask_currency = 'USD' WHERE id = ${listing}`
  }

  const a = await m.adapters.adapters()
  await a.attestation.arm({ commitmentRef: commitment.id, instrument: 'azure_ptu', remaining: '1000.000000', remainingUnit: 'PTU-month' })

  return { seller: seller.id, buyer: buyer.id, buyerOfficer, listing, ruleId }
}

function buyerActor(w: { buyer: string; buyerOfficer: string }) {
  return { userId: w.buyerOfficer, role: 'buyer_officer' as const, tenantId: w.buyer, orgType: 'customer' as const, idempotencyKey: key('buyer') }
}

describe('createMatch — the NDA gate on provider_billing_to_buyer (20 §2)', () => {
  it('a take-or-pay listing (provider_billing_to_buyer > 0) refuses buyer_nda_missing until the buyer accepts the current NDA', async () => {
    const w = await tradeableWorld({ priceMode: 'posted', economicStructure: 'take_or_pay' })

    const refused = await m.match.createMatch({ listingId: w.listing, buyerTenantId: w.buyer, pricePerUnit: '60.0000000000', priceMode: 'posted' }, buyerActor(w))
    expect(refused.status).toBe('refused')
    if (refused.status === 'refused') expect(refused.code).toBe('buyer_nda_missing')

    await db.migrator`INSERT INTO market.buyer_nda_acceptance (tenant_id, version, accepted_by) VALUES (${w.buyer}, ${m.constants.NDA_VERSION}, ${w.buyerOfficer})`
    const ok = await m.match.createMatch({ listingId: w.listing, buyerTenantId: w.buyer, pricePerUnit: '60.0000000000', priceMode: 'posted' }, buyerActor(w))
    expect(ok.status).toBe('ok')
  })

  it('a prepaid listing (provider_billing_to_buyer = 0) never asks for the NDA', async () => {
    const w = await tradeableWorld({ priceMode: 'posted', economicStructure: 'prepaid' })
    const ok = await m.match.createMatch({ listingId: w.listing, buyerTenantId: w.buyer, pricePerUnit: '60.0000000000', priceMode: 'posted' }, buyerActor(w))
    expect(ok.status).toBe('ok')
  })
})

// ── §3 RFQ: sealed until deadline, reveal, accept within 48h — through createMatch ────────

async function makeRfqAndQuote(w: { buyer: string; seller: string; ruleId: string; listing: string }, over: { deadlineHours: number; unitsRfq?: string; unitsQuote?: string }) {
  const deadlineAt = hoursFromEpoch(over.deadlineHours)
  const validUntil = hoursFromEpoch(over.deadlineHours + 48)
  const [rfq] = await db.migrator<{ id: string }[]>`
    INSERT INTO market.rfq (tenant_id, instrument_rule_id, units, unit, deadline_at, state)
    VALUES (${w.buyer}, ${w.ruleId}, ${over.unitsRfq ?? '10.000000'}, 'PTU-month', ${deadlineAt}::timestamptz, 'open')
    RETURNING id`
  const [quote] = await db.migrator<{ id: string }[]>`
    INSERT INTO market.quote (tenant_id, rfq_id, listing_id, price_per_unit, currency, units, valid_until, state)
    VALUES (${w.seller}, ${rfq.id}, ${w.listing}, '60.0000000000', 'USD', ${over.unitsQuote ?? '10.000000'}, ${validUntil}::timestamptz, 'sealed')
    RETURNING id`
  return { rfqId: rfq.id, quoteId: quote.id, deadlineAt, validUntil }
}

describe('acceptQuoteAndMatch — sealed until the deadline, then acceptable only within the 48h window (ADR-12)', () => {
  it('refuses before the deadline, then matches once the deadline has revealed it', async () => {
    const w = await tradeableWorld({ priceMode: 'rfq', divisible: true })
    const { quoteId, deadlineAt } = await makeRfqAndQuote(w, { deadlineHours: 6 })

    const before = await m.match.acceptQuoteAndMatch({ quoteId }, buyerActor(w))
    expect(before.status).toBe('refused')
    if (before.status === 'refused') expect(before.code).toBe('quote_not_acceptable')

    await setClock(deadlineAt)
    const after = await m.match.acceptQuoteAndMatch({ quoteId }, buyerActor(w))
    expect(after.status).toBe('ok')
  })

  it('refuses a quote once its 48h validity window has passed, even though the RFQ itself is still open', async () => {
    const w = await tradeableWorld({ priceMode: 'rfq', divisible: true })
    const { quoteId, validUntil } = await makeRfqAndQuote(w, { deadlineHours: 1 })

    await setClock(hoursFromEpoch(1 + 48 + 1)) // one hour past valid_until
    const outcome = await m.match.acceptQuoteAndMatch({ quoteId }, buyerActor(w))
    expect(outcome.status).toBe('refused')
    if (outcome.status === 'refused') expect(outcome.code).toBe('quote_not_acceptable')
    expect(Date.parse(validUntil)).toBeLessThan(Date.parse(hoursFromEpoch(1 + 48 + 1)))
  })
})

// ── §4 future delivery: the mere presence of a delivery-date field, refused and logged ────

describe('createRfq — a delivery-date field on the form is refused before anything else is validated (Invariant 4; 20 §10)', () => {
  it('refuses future_delivery_refused and writes one market.future_delivery_request_log row', async () => {
    const buyer = await makeTenant(db, { kybTier: 'T1' })
    const buyerUser = await makeUser(db)
    await addMember(db, buyer.id, buyerUser, 'buyer_officer')

    sessionState.current = {
      sessionId: 'sess-future-delivery',
      userId: buyerUser,
      name: 'Buyer Officer',
      email: 'buyer@example.com',
      status: 'active',
      locale: 'en',
      organizationId: buyer.id,
      organizationName: buyer.slug,
      role: 'buyer_officer',
      orgType: 'customer',
      kybTier: 'T1',
      memberships: [],
      impersonatedBy: null,
      ip: '127.0.0.1',
    }

    const before = await db.migrator<{ n: number }[]>`select count(*)::int as n from market.future_delivery_request_log where tenant_id = ${buyer.id}`

    const form = new FormData()
    // No instrumentRuleId, no idempotencyKey: the presence check runs before either would
    // ever be validated — a well-behaved client's schema has no such field at all, so this
    // is exactly what a tampered request looks like.
    form.set('deliveryDate', '2027-01-01')
    const result = await m.rfqActions.createRfq(m.actionState.IDLE, form)

    expect(result.status).toBe('refused')
    if (result.status === 'refused') expect(result.code).toBe('future_delivery_refused')

    const after = await db.migrator<{ n: number }[]>`select count(*)::int as n from market.future_delivery_request_log where tenant_id = ${buyer.id}`
    expect(after[0].n).toBe(before[0].n + 1)
  })

  it('the same tripwire fires for the deliveryStart alias', async () => {
    const buyer = await makeTenant(db, { kybTier: 'T1' })
    const buyerUser = await makeUser(db)
    await addMember(db, buyer.id, buyerUser, 'buyer_officer')
    sessionState.current = {
      sessionId: 'sess-future-delivery-2',
      userId: buyerUser,
      name: 'Buyer Officer',
      email: 'buyer2@example.com',
      status: 'active',
      locale: 'en',
      organizationId: buyer.id,
      organizationName: buyer.slug,
      role: 'buyer_officer',
      orgType: 'customer',
      kybTier: 'T1',
      memberships: [],
      impersonatedBy: null,
      ip: '127.0.0.1',
    }
    const form = new FormData()
    form.set('deliveryStart', '2027-01-01')
    const result = await m.rfqActions.createRfq(m.actionState.IDLE, form)
    expect(result.status).toBe('refused')
    if (result.status === 'refused') expect(result.code).toBe('future_delivery_refused')
  })
})

// ── a payment method is added on the processor's own page (Round 4 · Part 3, lane L3b) ───────
// The typed card is gone: `/go/payment-method` opens the processor's hosted page (the mock hosted
// page here), and `/back/payment-method` records what the processor reports. The mock processor
// keeps the input-keyed decline: a method whose last four are 0000 is held but never verified.

describe('a payment method added on the processor\'s page — verified unless the processor declines it (0000)', () => {
  async function buyerSignedIn(tag: string) {
    const buyer = await makeTenant(db, { kybTier: 'T1' })
    const buyerUser = await makeUser(db)
    await addMember(db, buyer.id, buyerUser, 'buyer_officer')
    sessionState.current = {
      sessionId: `sess-pm-${tag}`,
      userId: buyerUser,
      name: 'Buyer Officer',
      email: `buyer-pm-${tag}@example.com`,
      status: 'active',
      locale: 'en',
      organizationId: buyer.id,
      organizationName: buyer.slug,
      role: 'buyer_officer',
      orgType: 'customer',
      kybTier: 'T1',
      grants: [],
      accountKind: 'company',
      memberships: [],
      impersonatedBy: null,
      ip: '127.0.0.1',
    }
    return { buyer, buyerUser, session: sessionState.current as never }
  }

  /** The round trip: the door, the processor's page finished with `last4`, the way back. */
  async function hop(session: never, last4: string): Promise<void> {
    const ORIGIN = 'http://localhost:3100'
    const { goPaymentMethod, backPaymentMethod } = await import('@/lib/payments/doors')
    const go = await goPaymentMethod()({ session, locale: 'en', id: null, origin: ORIGIN, backUrl: `${ORIGIN}/en/back/payment-method` })
    if (!('url' in go)) throw new Error(`refused: ${go.refused}`)
    const ref = new URL(go.url, ORIGIN).searchParams.get('ref') as string
    const { completeHosted } = await import('@/adapters/mock/hosted')
    await completeHosted('payment-method', ref, { outcome: 'complete', last4, kind: 'card' })
    await backPaymentMethod()({ session, locale: 'en', outcome: 'complete', ref })
  }

  it('an ordinary card is on file and verified, and the eligibility gate moves past payment_method', async () => {
    const { buyer, buyerUser, session } = await buyerSignedIn('ok')
    await hop(session, '4242')

    const [row] = await db.migrator<{ verified_at: Date | null; active: boolean; state: string; processor: string; last4: string }[]>`
      SELECT verified_at, active, state, processor, last4 FROM market.buyer_payment_method WHERE tenant_id = ${buyer.id}`
    expect(row).toMatchObject({ active: true, state: 'verified', processor: 'stripe', last4: '4242' })
    expect(row.verified_at?.toISOString()).toBe(EPOCH)

    await db.migrator`INSERT INTO register.provider_account (tenant_id, provider, external_account_id, display_name, adapter)
                       VALUES (${buyer.id}, 'azure_foundry', ${`sub-${buyer.slug}`}, 'Buyer Azure', 'azure_cm_export')`
    const ctx = buyerCtx(buyer.id, buyerUser, 'T1')
    const elig = await m.buyerSql.asBuyerTenant(ctx, (tx) => m.eligibility.eligibilityFor(tx, ctx))
    expect(elig.missingStep).toBe('mirror_ack')
  })

  it('last4 0000 is on file but not verified — the "added, not yet verified" state stays demonstrable', async () => {
    const { buyer } = await buyerSignedIn('0000')
    await hop(sessionState.current as never, '0000')
    const [row] = await db.migrator<{ verified_at: Date | null; state: string; active: boolean }[]>`
      SELECT verified_at, state, active FROM market.buyer_payment_method WHERE tenant_id = ${buyer.id}`
    expect(row).toMatchObject({ verified_at: null, state: 'failed', active: true })
  })
})
