/* Round 4 · Part 3 · Stage A (lane L3a) — the transfers money path on payments v2, against a real clone, through the
   real operations (plan "PART 3", deviations 1 and 4; ADR-0017 §3 decision 5; migrations 0610 and 0613).

   What is promised here, end to end on the mock processor:
     · ROUTE  the book and the payee's residency choose the processor (TRY TR↔TR → iyzico, USD non-TR payee → Stripe);
              a USD trade paying a Turkish payee is refused at the MATCH while F4 is open (a real processor);
     · NEGATIVE PRICE  the seller pays and the buyer is paid: the swap happens before routing, the PAYER's method is
              charged whatever its side, and a negative-price match without the seller's method or the buyer's payout
              account is refused at the match, by name;
     · INTENTS  every collection, release and refund is an operation row written in the business transaction, asked
              after the commit by its key and completed in a second transaction — idempotent: a double consent collects
              once, a pending payment (3-D Secure) waits at `funding_pending` and is completed by `processor_sync` or by
              the processor's webhook, a call with no answer is finished by `processor_sync` with the same key, a failed
              card completes its operation and the retry starts attempt 2;
     · RELEASE  a processor's refusal takes the payout stamp back; the payee's processor switch is a blocker;
     · REFUND  an exit's refund is an intent asked after the commit; the 28-day clock pages at 21 and 26 and refunds on
              28 unless a halt covers the payout (Sev-1 then, no refund) — and the two-person "refund now" (F7, 0614)
              gives it back under the halt: the intent in the approval's transaction, the processor after it, the
              halt untouched; before day 28 it refuses `refund_not_due`;
     · RECON  the money leg compares the ledger with the processor cache on open settlements: clean when they agree, a
              Sev-2 break when the cache disagrees. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { testDatabase } from '../helpers/db'
import { addMember, makeCommitment, makeInstrumentRule, makeListing, makeTenant, makeUser, singletonTenant } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

vi.mock('next/cache', () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }))

const LABEL = 'transfers_money'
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
  execution: typeof import('@/lib/actions/transfers/core/execution')
  settlement: typeof import('@/lib/actions/transfers/core/settlement')
  exits: typeof import('@/lib/actions/transfers/core/exits')
  processor: typeof import('@/lib/actions/transfers/core/processor')
  sync: typeof import('@/lib/jobs/processor-sync')
  refundDue: typeof import('@/lib/jobs/refund-due')
  refundClock: typeof import('@/lib/actions/transfers/core/refund-clock')
  actor: typeof import('@/lib/actions/transfers/actor')
  withSession: typeof import('@/lib/db/withSession')
  jobs: typeof import('@/lib/jobs/transfers')
  webhooks: typeof import('@/lib/transfers/webhook-handlers')
  client: typeof import('@/lib/db/client')
  adapters: typeof import('@/adapters')
  paymentsV2: typeof import('@/adapters/mock/payments-v2')
  dispute: typeof import('@/lib/actions/transfers/core/dispute')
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

async function advanceMinutes(minutes: number) {
  const [row] = await db.migrator<{ at: Date }[]>`SELECT now_at AS at FROM ops.clock_override`
  await setClock(new Date(row.at.getTime() + minutes * 60_000).toISOString())
}
const advanceDays = (days: number) => advanceMinutes(days * 1440)

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  process.env.MOCK_CLOCK = '1'
  process.env.APP_ENV = 'dev'
  delete process.env.ADAPTER_PAYMENTS
  m = {
    match: await import('@/lib/actions/transfers/core/match'),
    consent: await import('@/lib/actions/transfers/core/consent'),
    execution: await import('@/lib/actions/transfers/core/execution'),
    settlement: await import('@/lib/actions/transfers/core/settlement'),
    exits: await import('@/lib/actions/transfers/core/exits'),
    processor: await import('@/lib/actions/transfers/core/processor'),
    sync: await import('@/lib/jobs/processor-sync'),
    refundDue: await import('@/lib/jobs/refund-due'),
    refundClock: await import('@/lib/actions/transfers/core/refund-clock'),
    actor: await import('@/lib/actions/transfers/actor'),
    withSession: await import('@/lib/db/withSession'),
    jobs: await import('@/lib/jobs/transfers'),
    webhooks: await import('@/lib/transfers/webhook-handlers'),
    client: await import('@/lib/db/client'),
    adapters: await import('@/adapters'),
    paymentsV2: await import('@/adapters/mock/payments-v2'),
    dispute: await import('@/lib/actions/transfers/core/dispute'),
  }
  await setClock(EPOCH)
  await m.adapters.adapters()
  // Fill the three launch waivers so every settlement here invoices its fee (20 §6).
  await db.migrator`INSERT INTO register.fx_rate (base, quote, rate_date, rate, source) VALUES ('USD', 'TRY', '2026-09-01', 40.0000000000, 'test') ON CONFLICT DO NOTHING`
}, 60_000)

afterAll(async () => {
  await m?.client.closeDb()
})

beforeEach(async () => {
  await setClock(EPOCH)
})

let seq = 0
const key = (s: string) => `money-${s}-${++seq}-${Math.random().toString(36).slice(2, 8)}`

interface World {
  seller: string
  buyer: string
  provider: string
  sellerSigner: string
  buyerOfficer: string
  authorityUser: string
  engineer: string
  desk: string
  staffOrg: string
  authority: string
  listing: string
}

async function world(over: {
  floor?: string
  ceiling?: string
  seller?: string
  buyer?: string
  buyerLast4?: string
  sellerMethod?: boolean
  buyerPayout?: boolean
  transferBy?: string
} = {}): Promise<World> {
  const sellerC = over.seller ?? 'US'
  const buyerC = over.buyer ?? 'GB'
  const tr = sellerC === 'TR' && buyerC === 'TR'
  const seller = await makeTenant(db, { kybTier: 'T2', jurisdiction: sellerC, taxResidency: sellerC })
  const buyer = await makeTenant(db, { kybTier: 'T1', jurisdiction: buyerC, taxResidency: buyerC })
  const provider = await makeTenant(db, { orgType: 'provider' })
  const staff = await singletonTenant(db, 'te_staff')
  const sellerSigner = await makeUser(db)
  const buyerOfficer = await makeUser(db)
  const authorityUser = await makeUser(db)
  const engineer = await makeUser(db)
  const desk = await makeUser(db)
  await addMember(db, seller.id, sellerSigner, 'signing_officer')
  await addMember(db, buyer.id, buyerOfficer, 'buyer_officer')
  await addMember(db, provider.id, authorityUser, 'account_owner')
  await addMember(db, provider.id, engineer, 'provider_engineer')
  await addMember(db, staff.id, desk, 'desk')

  await db.migrator`INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction, added_at, verified_at)
                    VALUES (${seller.id}, ${`ba_${seller.slug}`}, 'Seller', ${sellerC}, '2026-09-01T00:00:00Z', '2026-09-01T00:00:00Z')`
  if (over.buyerPayout !== false) {
    await db.migrator`INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction, added_at, verified_at)
                      VALUES (${buyer.id}, ${`ba_${buyer.slug}`}, 'Buyer', ${buyerC}, '2026-09-01T00:00:00Z', '2026-09-01T00:00:00Z')`
  }
  await db.migrator`INSERT INTO market.buyer_payment_method (tenant_id, processor_ref, brand, last4, verified_at, active)
                    VALUES (${buyer.id}, ${`pm_${buyer.slug}`}, 'visa', ${over.buyerLast4 ?? '4242'}, '2026-09-01T00:00:00Z', true)`
  if (over.sellerMethod) {
    await db.migrator`INSERT INTO market.buyer_payment_method (tenant_id, processor_ref, brand, last4, verified_at, active)
                      VALUES (${seller.id}, ${`pm_${seller.slug}`}, 'visa', '4242', '2026-09-01T00:00:00Z', true)`
  }
  await db.migrator`INSERT INTO core.acknowledgement (tenant_id, kind, version, signed_by) VALUES (${buyer.id}, 'mirror_intermediation_ban', 'v1', ${buyerOfficer})`
  await db.migrator`INSERT INTO register.provider_account (tenant_id, provider, external_account_id, display_name, adapter)
                    VALUES (${buyer.id}, 'azure_foundry', ${`sub-${buyer.slug}`}, 'Buyer Azure', 'azure_cm_export')`
  const commitment = await makeCommitment(db, seller.id)
  const rule = await makeInstrumentRule(db)
  const listing = await makeListing(db, seller.id, commitment, rule, {
    state: 'listed',
    corridorFloor: over.floor ?? (tr ? '1000.0000000000' : '10.0000000000'),
    corridorCeiling: over.ceiling ?? (tr ? '5000.0000000000' : '120.0000000000'),
    settlementCurrency: tr ? 'TRY' : 'USD',
    jurisdictionPair: `${sellerC}-${buyerC}`,
    book: tr ? 'try_domestic' : 'usd_cross_border',
    transferBy: over.transferBy ?? '2027-03-31',
  })
  const [authority] = await db.migrator<{ id: string }[]>`
    INSERT INTO market.consent_authority (provider, instrument, provider_tenant_id, person_name, email, channel_established_independently, verified_at, provider_user_id, active)
    VALUES ('azure_foundry', 'azure_ptu', ${provider.id}, 'Authority', 'authority@example.com', true, '2026-01-01T00:00:00Z', ${authorityUser}, true)
    RETURNING id`
  const a = await m.adapters.adapters()
  await a.attestation.arm({ commitmentRef: commitment, instrument: 'azure_ptu', remaining: '1000.000000', remainingUnit: 'PTU-month' })
  return { seller: seller.id, buyer: buyer.id, provider: provider.id, sellerSigner, buyerOfficer, authorityUser, engineer, desk, staffOrg: staff.id, authority: authority.id, listing }
}

const deskActor = (w: World) => ({ userId: w.desk, role: 'desk' as const, tenantId: w.staffOrg, orgType: 'te_staff' as const, idempotencyKey: key('desk') })
const authorityActor = (w: World, k = key('auth')) => ({ userId: w.authorityUser, role: 'account_owner' as const, tenantId: w.provider, orgType: 'provider' as const, idempotencyKey: k })
const engineerActor = (w: World) => ({ userId: w.engineer, role: 'provider_engineer' as const, tenantId: w.provider, orgType: 'provider' as const, idempotencyKey: key('eng') })
const buyerActor = (w: World) => ({ userId: w.buyerOfficer, role: 'buyer_officer' as const, tenantId: w.buyer, orgType: 'customer' as const, idempotencyKey: key('buyer') })

function expectOk(s: { status: string; code?: string }): asserts s is { status: 'ok'; code: string } {
  if (s.status !== 'ok') throw new Error(`expected ok, got ${JSON.stringify(s)}`)
}
const codeOf = (s: { status: string; code?: string }) => s.code ?? s.status
const dataOf = (s: unknown) => (s as { data: Record<string, unknown> }).data

async function matched(w: World, price = '60.0000000000') {
  const r = await m.match.createMatch({ listingId: w.listing, buyerTenantId: w.buyer, pricePerUnit: price, priceMode: 'desk' }, deskActor(w))
  expectOk(r)
  return dataOf(r).sliceId as string
}
async function requested(w: World, price?: string) {
  const slice = await matched(w, price)
  expectOk(await m.consent.sendConsentRequest({ sliceId: slice, authorityId: w.authority }, deskActor(w)))
  return slice
}
async function consented(w: World, price?: string) {
  const slice = await requested(w, price)
  const r = await m.consent.recordProviderResponse({ sliceId: slice, outcome: 'consented' }, authorityActor(w))
  expectOk(r)
  expect(r.code).toBe('consented')
  return slice
}
async function executed(w: World, price?: string) {
  const slice = await consented(w, price)
  await advanceDays(1)
  expectOk(await m.execution.recordExecution(
    { sliceId: slice, opProvisioned: true, opBillingReattributed: true, opObligationNetted: true, buyerProviderTenantRef: 'azure/sub-buyer' },
    engineerActor(w),
  ))
  return slice
}

const stateOf = async (slice: string) => (await db.migrator<{ state: string; funding_pending: boolean }[]>`SELECT state::text AS state, funding_pending FROM market.slice WHERE id = ${slice}`)[0]
const ops = (slice: string) => db.migrator<{ id: string; kind: string; state: string; idempotency_key: string; processor: string; completed: boolean; payer: string; payee: string; request: { payer?: { methodRef: string } }; failure_code: string | null; processor_ref: string | null }[]>`
  SELECT id::text, kind, state, idempotency_key, processor, completed_at IS NOT NULL AS completed, payer_tenant_id::text AS payer, payee_tenant_id::text AS payee,
         request, failure_code, processor_ref
    FROM market.processor_operation WHERE slice_id = ${slice} ORDER BY created_at, idempotency_key`
const settlementOf = async (slice: string) =>
  (await db.migrator<{ id: string; processor: string | null; payee_processor_ref: string | null; payer: string; payee: string; payout_at: Date | null; refunded_at: Date | null; state: string; transfer_amount: string; refund_clock_stage: string | null }[]>`
    SELECT id::text, processor, payee_processor_ref, payer_tenant_id::text AS payer, payee_tenant_id::text AS payee, payout_at, refunded_at, state::text AS state,
           transfer_amount::text AS transfer_amount, refund_clock_stage
      FROM market.settlement WHERE slice_id = ${slice}`)[0]

describe('the route (deviation 1)', () => {
  it('USD with a payee outside Türkiye goes through Stripe; the collect, settlement and party name it', async () => {
    const w = await world()
    const slice = await consented(w)
    const [op] = await ops(slice)
    expect(op).toMatchObject({ kind: 'collect', state: 'succeeded', processor: 'stripe', completed: true, payer: w.buyer, payee: w.seller })
    expect(op.idempotency_key).toBe(`collect:${slice}:1`)
    const st = await settlementOf(slice)
    expect(st.processor).toBe('stripe')
    expect(st.payee_processor_ref).toBe(m.processor.adoptedAccountRef(w.seller))
    expect(st.payer).toBe(w.buyer)
    expect((await stateOf(slice))).toEqual({ state: 'consented', funding_pending: false })
  })

  it('TRY TR ↔ TR goes through iyzico', async () => {
    const w = await world({ seller: 'TR', buyer: 'TR' })
    const slice = await consented(w, '4000.0000000000')
    expect((await settlementOf(slice)).processor).toBe('iyzico')
  })

  it('a USD trade paying a Turkish seller is refused at the match on a real processor (F4); the mock stands in for iyzico', async () => {
    const w = await world({ seller: 'TR', buyer: 'US' })
    process.env.ADAPTER_PAYMENTS = 'real'
    try {
      const r = await m.match.createMatch({ listingId: w.listing, buyerTenantId: w.buyer, pricePerUnit: '60.0000000000', priceMode: 'desk' }, deskActor(w))
      expect(codeOf(r)).toBe('payee_processor_unavailable')
    } finally {
      delete process.env.ADAPTER_PAYMENTS
    }
    const slice = await consented(w)
    expect((await settlementOf(slice)).processor).toBe('iyzico')
  })
})

describe('the payer\'s method at the trade\'s processor (SEAMS item 5)', () => {
  it('a buyer whose only verified method is at the other processor is refused at the match, by name; one at this processor matches', async () => {
    const w = await world()
    // The world's legacy method (processor NULL) is the mock's to adopt for either route: move it to iyzico.
    await db.migrator`UPDATE market.buyer_payment_method SET processor = 'iyzico', state = 'verified', kind = 'card' WHERE tenant_id = ${w.buyer}`
    const r = await m.match.createMatch({ listingId: w.listing, buyerTenantId: w.buyer, pricePerUnit: '60.0000000000', priceMode: 'desk' }, deskActor(w))
    expect(codeOf(r)).toBe('payment_method_processor_mismatch')
    expect(await db.migrator`SELECT 1 FROM market.slice WHERE listing_id = ${w.listing}`).toHaveLength(0)

    await db.migrator`INSERT INTO market.buyer_payment_method (tenant_id, processor_ref, brand, last4, verified_at, active, processor, state, kind)
                      VALUES (${w.buyer}, ${`pm_stripe_${w.buyer.slice(0, 8)}`}, 'visa', '4242', '2026-09-01T00:00:00Z', true, 'stripe', 'verified', 'card')`
    const slice = await consented(w)
    expect((await settlementOf(slice)).processor).toBe('stripe')
  })
})

describe('a negative price: the seller pays, the buyer is paid (20 §5)', () => {
  it('without the seller\'s own payment method the match is refused, by name', async () => {
    const w = await world({ floor: '-50.0000000000', ceiling: '120.0000000000' })
    const r = await m.match.createMatch({ listingId: w.listing, buyerTenantId: w.buyer, pricePerUnit: '-5.0000000000', priceMode: 'desk' }, deskActor(w))
    expect(codeOf(r)).toBe('payer_payment_method_missing')
  })

  it('without the buyer\'s payout account the match is refused, by name', async () => {
    const w = await world({ floor: '-50.0000000000', ceiling: '120.0000000000', sellerMethod: true, buyerPayout: false })
    const r = await m.match.createMatch({ listingId: w.listing, buyerTenantId: w.buyer, pricePerUnit: '-5.0000000000', priceMode: 'desk' }, deskActor(w))
    expect(codeOf(r)).toBe('payee_account_missing')
  })

  it('the seller\'s method is charged and the buyer\'s account paid, the route read from the buyer as payee', async () => {
    const w = await world({ floor: '-50.0000000000', ceiling: '120.0000000000', sellerMethod: true })
    const slice = await executed(w, '-5.0000000000')
    const [collect] = await ops(slice)
    expect(collect).toMatchObject({ kind: 'collect', payer: w.seller, payee: w.buyer, processor: 'stripe', state: 'succeeded' })
    const [sellerMethod] = await db.migrator<{ ref: string }[]>`SELECT processor_ref AS ref FROM market.buyer_payment_method WHERE tenant_id = ${w.seller}`
    expect(collect.request.payer?.methodRef).toBe(sellerMethod.ref)
    const st = await settlementOf(slice)
    expect(st).toMatchObject({ payer: w.seller, payee: w.buyer, transfer_amount: '-500.000000' })
    expect(st.payee_processor_ref).toBe(m.processor.adoptedAccountRef(w.buyer))
    await advanceDays(2)
    const settled = await m.settlement.settle({ sliceId: slice }, deskActor(w))
    expectOk(settled)
    const release = (await ops(slice)).find((o) => o.kind === 'release')
    expect(release).toMatchObject({ payer: w.seller, payee: w.buyer, state: 'succeeded', completed: true })
    const [pay] = await db.migrator<{ payee_account: string; release_state: string }[]>`
      SELECT payee_account, release_state FROM mock.payment WHERE ref = ${`slice:${slice}`}`
    expect(pay).toEqual({ payee_account: m.processor.adoptedAccountRef(w.buyer), release_state: 'released' })
  })
})

describe('intents: idempotent, completed after the commit (deviation 4)', () => {
  it('a double consent collects once: one operation, one processor payment, one collect event', async () => {
    const w = await world()
    const slice = await requested(w)
    const k = key('double')
    const first = await m.consent.recordProviderResponse({ sliceId: slice, outcome: 'consented' }, authorityActor(w, k))
    const second = await m.consent.recordProviderResponse({ sliceId: slice, outcome: 'consented' }, authorityActor(w, k))
    expect(second.status).toBe('ok')
    expect(dataOf(second)).toEqual(dataOf(first))
    expect((await ops(slice)).length).toBe(1)
    expect((await db.migrator`SELECT 1 FROM mock.payment WHERE ref = ${`slice:${slice}`}`).length).toBe(1)
    expect((await db.migrator`SELECT 1 FROM market.payment_event pe JOIN market.settlement st ON st.id = pe.settlement_id WHERE st.slice_id = ${slice} AND pe.kind = 'collect'`).length).toBe(1)
  })

  it('3-D Secure: the consent stands, funding waits; once the payer finishes, processor_sync completes it', async () => {
    const w = await world({ buyerLast4: '3155' })
    const slice = await requested(w)
    const r = await m.consent.recordProviderResponse({ sliceId: slice, outcome: 'consented' }, authorityActor(w))
    expectOk(r)
    expect(r.code).toBe('funding_pending')
    expect(dataOf(r).reason).toBe('payment_requires_action')
    expect(await stateOf(slice)).toEqual({ state: 'consent_requested', funding_pending: true })
    const [op] = await ops(slice)
    expect(op).toMatchObject({ state: 'pending', completed: false })
    expect(await settlementOf(slice)).toBeUndefined()

    // Nothing yet: the reconciler re-fetches and finds it still pending.
    await advanceMinutes(2)
    await m.sync.processorSync()
    expect((await stateOf(slice)).state).toBe('consent_requested')

    await m.paymentsV2.createMockPaymentsV2().completePaymentAction(op.processor_ref as string, 'complete')
    await advanceMinutes(10)
    const run = await m.sync.processorSync()
    expect(run.detail.completed).toBeGreaterThanOrEqual(1)
    expect(await stateOf(slice)).toEqual({ state: 'consented', funding_pending: false })
    const [done] = await ops(slice)
    expect(done).toMatchObject({ state: 'succeeded', completed: true })
    expect((await db.migrator`SELECT 1 FROM mock.payment WHERE ref = ${`slice:${slice}`}`).length).toBe(1)
  })

  it('the processor\'s webhook completes a pending payment sooner, by re-fetching it', async () => {
    const w = await world({ buyerLast4: '3155' })
    const slice = await requested(w)
    await m.consent.recordProviderResponse({ sliceId: slice, outcome: 'consented' }, authorityActor(w))
    const [op] = await ops(slice)
    await m.paymentsV2.createMockPaymentsV2().completePaymentAction(op.processor_ref as string, 'complete')
    const handler = m.webhooks.stripeMoneyHandler()
    const event = {
      id: '00000000-0000-4000-8000-000000000001', provider: 'stripe' as const, eventId: 'evt_test_1', eventType: 'payment_intent.succeeded', scope: 'connect' as const,
      // The payload names the payment and nothing it says is trusted: the processor is asked.
      payload: { id: 'evt_test_1', type: 'payment_intent.succeeded', data: { object: { id: op.processor_ref, status: 'requires_action' } } },
      attempts: 0,
    }
    await handler.handle(event)
    expect((await stateOf(slice)).state).toBe('consented')
    // Delivered twice: nothing more happens.
    await handler.handle(event)
    expect((await ops(slice)).length).toBe(1)
  })

  it('a declined card completes its operation; the retry with a working card is attempt 2', async () => {
    const w = await world({ buyerLast4: '9995' })
    const slice = await requested(w)
    const r = await m.consent.recordProviderResponse({ sliceId: slice, outcome: 'consented' }, authorityActor(w))
    expectOk(r)
    expect(r.code).toBe('funding_pending')
    expect(dataOf(r).reason).toBe('insufficient_funds')
    expect((await ops(slice))[0]).toMatchObject({ state: 'failed', completed: true, failure_code: 'insufficient_funds' })

    await db.migrator`UPDATE market.buyer_payment_method SET active = false WHERE tenant_id = ${w.buyer}`
    await db.migrator`INSERT INTO market.buyer_payment_method (tenant_id, processor_ref, brand, last4, verified_at, active, added_at)
                      VALUES (${w.buyer}, ${`pm_new_${slice.slice(0, 8)}`}, 'visa', '4242', '2026-09-02T00:00:00Z', true, '2026-09-02T00:00:00Z')`
    const retry = await m.consent.retryFunding({ sliceId: slice }, buyerActor(w))
    expectOk(retry)
    expect(retry.code).toBe('consented')
    const all = await ops(slice)
    expect(all.map((o) => [o.idempotency_key, o.state])).toEqual([[`collect:${slice}:1`, 'failed'], [`collect:${slice}:2`, 'succeeded']])
  })

  it('a call with no answer (the processor unreachable) leaves the intent open; processor_sync asks again by the same key', async () => {
    const w = await world()
    const slice = await requested(w)
    // The parties are already onboarded at the processor, so the real-mode call below has someone to ask about.
    const v2 = m.paymentsV2.createMockPaymentsV2()
    await db.migrator`INSERT INTO market.processor_party (tenant_id, processor, customer_ref) VALUES (${w.buyer}, 'stripe', ${`cus_${w.buyer.slice(0, 8)}`})`
    await db.migrator`INSERT INTO market.processor_party (tenant_id, processor, account_ref, payouts_enabled) VALUES (${w.seller}, 'stripe', ${`acct_${w.seller.slice(0, 8)}`}, true)`
    const [pm] = await db.migrator<{ ref: string }[]>`SELECT processor_ref AS ref FROM market.buyer_payment_method WHERE tenant_id = ${w.buyer} AND active`
    await v2.adoptParty({ side: 'payer', tenantId: w.buyer, processor: 'stripe', customerRef: `cus_${w.buyer.slice(0, 8)}`, methodRef: pm.ref, last4: '4242', kind: 'card', brand: 'visa' })
    await v2.adoptParty({ side: 'payee', tenantId: w.seller, processor: 'stripe', accountRef: `acct_${w.seller.slice(0, 8)}`, country: 'US', external: { ref: 'ba_x', last4: '0001', holderName: 'Seller', country: 'US', bankName: 'Bank' } })

    process.env.ADAPTER_PAYMENTS = 'real'
    m.adapters.resetAdapters()
    let r
    try {
      r = await m.consent.recordProviderResponse({ sliceId: slice, outcome: 'consented' }, authorityActor(w))
    } finally {
      delete process.env.ADAPTER_PAYMENTS
      m.adapters.resetAdapters()
    }
    expectOk(r)
    expect(r.code).toBe('funding_pending')
    expect(dataOf(r).reason).toBe('processor_unanswered')
    const [open] = await ops(slice)
    expect(open).toMatchObject({ state: 'sent', completed: false })

    await advanceMinutes(5)
    await m.sync.processorSync()
    expect(await stateOf(slice)).toEqual({ state: 'consented', funding_pending: false })
    const [done] = await ops(slice)
    expect(done).toMatchObject({ id: open.id, state: 'succeeded', completed: true })
    expect(done.idempotency_key).toBe(open.idempotency_key)
  })
})

describe('release (deviation 4)', () => {
  it('pays out after the commit, invoices the fee after it, and is idempotent', async () => {
    await db.migrator`
      INSERT INTO market.fee_waiver (fee_assessment_id, reason, would_have_been, currency, approved_by)
      SELECT fa.id, 'launch_first_three', 1, 'USD', ${await makeUser(db)}
        FROM market.fee_assessment fa
       WHERE NOT EXISTS (SELECT 1 FROM market.fee_waiver fw WHERE fw.fee_assessment_id = fa.id)
       LIMIT greatest(0, 3 - (SELECT count(*) FROM market.fee_waiver))`
    const w = await world()
    const slice = await executed(w)
    await advanceDays(2)
    const r = await m.settlement.settle({ sliceId: slice }, deskActor(w))
    expectOk(r)
    expect(r.code).toBe('settled')
    expect((await stateOf(slice)).state).toBe('settled')
    const release = (await ops(slice)).find((o) => o.kind === 'release')
    expect(release).toMatchObject({ state: 'succeeded', completed: true })
    const invoices = await db.migrator<{ issued: boolean; number: string | null }[]>`
      SELECT fi.issued_at IS NOT NULL AS issued, fi.stripe_invoice_ref AS number
        FROM market.fee_invoice fi JOIN market.fee_assessment fa ON fa.id = fi.fee_assessment_id WHERE fa.slice_id = ${slice}`
    expect(invoices.length).toBeGreaterThan(0)
    for (const i of invoices) expect(i).toMatchObject({ issued: true })
    const again = await m.settlement.settle({ sliceId: slice }, deskActor(w))
    expect(codeOf(again)).toBe('already_settled')
    expect((await ops(slice)).filter((o) => o.kind === 'release').length).toBe(1)
  })

  it('a processor refusal takes the payout stamp back; the payee\'s switch then blocks; switched back on, it pays', async () => {
    const w = await world()
    const slice = await executed(w)
    await advanceDays(2)
    const account = m.processor.adoptedAccountRef(w.seller)
    await db.migrator`UPDATE mock.payee_account SET payouts_enabled = false WHERE account_ref = ${account}`
    const r = await m.settlement.settle({ sliceId: slice }, deskActor(w))
    expect(codeOf(r)).toBe('payee_payouts_disabled')
    const st = await settlementOf(slice)
    expect(st.payout_at).toBeNull()
    expect(st.state).toBe('collected')
    expect((await stateOf(slice)).state).toBe('executed')
    expect((await ops(slice)).find((o) => o.kind === 'release')).toMatchObject({ state: 'failed', completed: true, failure_code: 'payee_payouts_disabled' })

    // A day on, processor_sync re-reads the payee: the switch the blocker reads is now off.
    await advanceDays(1)
    await m.sync.processorSync()
    const blocked = await m.settlement.settle({ sliceId: slice }, deskActor(w))
    expect(codeOf(blocked)).toBe('payee_payouts_disabled')
    expect((await ops(slice)).filter((o) => o.kind === 'release').length).toBe(1)

    await db.migrator`UPDATE mock.payee_account SET payouts_enabled = true WHERE account_ref = ${account}`
    await db.migrator`UPDATE market.processor_party SET status_checked_at = NULL WHERE account_ref = ${account}`
    await m.sync.processorSync()
    const paid = await m.settlement.settle({ sliceId: slice }, deskActor(w))
    expectOk(paid)
    expect((await ops(slice)).filter((o) => o.kind === 'release').map((o) => o.idempotency_key)).toEqual([
      `release:${st.id}:1`, `release:${st.id}:2`,
    ])
  })

  it('an open dispute holds the release (dispute_open); the Stripe dispute webhook opens it', async () => {
    const w = await world()
    const slice = await executed(w)
    const [collect] = await ops(slice)
    await m.webhooks.stripeDisputeHandler().handle({
      id: '00000000-0000-4000-8000-000000000002', provider: 'stripe', eventId: 'evt_dispute_1', eventType: 'charge.dispute.created', scope: 'connect',
      payload: { data: { object: { id: 'dp_1', payment_intent: collect.processor_ref } } }, attempts: 0,
    })
    await advanceDays(2)
    const r = await m.settlement.settle({ sliceId: slice }, deskActor(w))
    expect(codeOf(r)).toBe('dispute_open')
  })

  it('a person records the dispute won: the hold clears and the payout goes; lost: the payout stays held (SEAMS item 8, F8 pending)', async () => {
    const open = async (w: World) => {
      const slice = await executed(w)
      const [collect] = await ops(slice)
      await m.webhooks.stripeDisputeHandler().handle({
        id: '00000000-0000-4000-8000-000000000003', provider: 'stripe', eventId: `evt_dispute_${slice.slice(0, 8)}`, eventType: 'charge.dispute.created', scope: 'connect',
        payload: { data: { object: { id: `dp_${slice.slice(0, 8)}`, payment_intent: collect.processor_ref } } }, attempts: 0,
      })
      return slice
    }
    const close = (slice: string, outcome: 'won' | 'lost') => m.withSession.withStaff({ userId: null, role: null }, (tx) => m.dispute.settleDisputeInTx(tx, slice, outcome))

    const w = await world()
    const won = await open(w)
    await advanceDays(2)
    expect(codeOf(await m.settlement.settle({ sliceId: won }, deskActor(w)))).toBe('dispute_open')
    expect(await close(won, 'won')).toMatchObject({ ok: true, outcome: 'won' })
    expect(await close(won, 'won'), 'a second press finds nothing open').toEqual({ ok: false, code: 'dispute_not_open' })
    expectOk(await m.settlement.settle({ sliceId: won }, deskActor(w)))
    expect((await settlementOf(won)).payout_at).not.toBeNull()

    const v = await world()
    const lost = await open(v)
    await advanceDays(2)
    expect(await close(lost, 'lost')).toMatchObject({ ok: true, outcome: 'lost' })
    expect(codeOf(await m.settlement.settle({ sliceId: lost }, deskActor(v)))).toBe('dispute_lost')
    expect((await settlementOf(lost)).payout_at).toBeNull()
    expect(await close('00000000-0000-4000-8000-0000000000ff', 'won')).toEqual({ ok: false, code: 'slice_unknown' })
  })

  it('the dispute webhook names the bare PaymentIntent; a settlement storing `<acct_…>/<pi_…>` is still found', async () => {
    const w = await world()
    const slice = await executed(w)
    // The real adapter's id carries its connected account (adapters/real/payments.ts joinRef).
    const [{ processor_ref: mockRef }] = await db.migrator`SELECT processor_ref FROM market.settlement WHERE slice_id = ${slice}::uuid`
    await db.migrator`UPDATE market.settlement SET processor_ref = 'acct_1TEST/pi_3TEST' WHERE slice_id = ${slice}::uuid`
    await m.webhooks.stripeDisputeHandler().handle({
      id: '00000000-0000-4000-8000-000000000003', provider: 'stripe', eventId: 'evt_dispute_2', eventType: 'charge.dispute.created', scope: 'connect',
      payload: { data: { object: { id: 'dp_2', payment_intent: 'pi_3TEST' } } }, attempts: 0,
    })
    const [row] = await db.migrator`SELECT dispute_state, dispute_ref FROM market.settlement WHERE slice_id = ${slice}::uuid`
    expect(row).toMatchObject({ dispute_state: 'open', dispute_ref: 'dp_2' })
    // Back to the mock's own id, so a later clock run in this database does not ask the mock about a real one.
    await db.migrator`UPDATE market.settlement SET processor_ref = ${mockRef} WHERE slice_id = ${slice}::uuid`
  })
})

describe('refunds (20 §3) and the 28-day clock (03 §5)', () => {
  it('an expiry refunds after the commit: the operation, the settlement, the event and the reversed ledger', async () => {
    const w = await world({ transferBy: '2026-09-20' })
    const slice = await consented(w)
    await setClock('2026-09-22T09:00:00.000Z')
    const r = await m.exits.expire({ kind: 'slice', id: slice }, deskActor(w))
    expectOk(r)
    expect(dataOf(r).refunded).toBe(true)
    const st = await settlementOf(slice)
    expect(st.state).toBe('refunded')
    expect(st.refunded_at).not.toBeNull()
    expect((await ops(slice)).find((o) => o.kind === 'refund')).toMatchObject({ state: 'succeeded', completed: true })
    const events = await db.migrator`SELECT 1 FROM market.payment_event WHERE settlement_id = ${st.id} AND kind = 'refund' AND idempotency_key = ${`refund:${st.id}`}`
    expect(events.length).toBe(1)
    const [net] = await db.migrator<{ net: string }[]>`
      SELECT coalesce(sum(l.debit) - sum(l.credit), 0)::text AS net FROM ledger.journal_line l
        JOIN ledger.journal_entry e ON e.id = l.entry_id JOIN ledger.account a ON a.id = l.account_id
       WHERE e.external_ref = ${slice} AND a.account_type = 'processor_clearing'`
    expect(net.net).toBe('0.000000')
    const [pay] = await db.migrator<{ state: string }[]>`SELECT state::text AS state FROM mock.payment WHERE ref = ${`slice:${slice}`}`
    expect(pay.state).toBe('refunded')
  })

  it('day 21 Sev-3, day 26 Sev-2 (each once), day 28 refunded as expired; the slice keeps its state', async () => {
    const w = await world()
    const slice = await executed(w)
    const st0 = await settlementOf(slice)
    const alerts = (code: string) => db.migrator`SELECT 1 FROM ops.internal_alert WHERE title = ${code} AND subject_ref = ${`slice:${slice}`}`
    await setClock('2026-10-05T10:00:00.000Z') // day 21
    await m.refundDue.refundDue()
    await m.refundDue.refundDue()
    expect((await alerts('refund.due_day21')).length).toBe(1)
    expect((await settlementOf(slice)).refund_clock_stage).toBe('day21')
    await setClock('2026-10-10T10:00:00.000Z') // day 26
    await m.refundDue.refundDue()
    expect((await alerts('refund.due_day26')).length).toBe(1)
    await setClock('2026-10-12T10:00:00.000Z') // day 28
    const run = await m.refundDue.refundDue()
    expect(run.detail.refunded).toBeGreaterThanOrEqual(1)
    const st = await settlementOf(slice)
    expect(st).toMatchObject({ id: st0.id, state: 'refunded', refund_clock_stage: 'day28' })
    expect((await stateOf(slice)).state).toBe('executed')
    // A refunded collection is not asked to pay out.
    await m.jobs.settlementRun()
    expect((await ops(slice)).some((o) => o.kind === 'release')).toBe(false)
  })

  it('day 28 under a halt: no refund, one Sev-1 asking for the two-person refund now', async () => {
    const w = await world()
    const slice = await executed(w)
    const haltBy = await makeUser(db)
    const [halt] = await db.migrator<{ id: string }[]>`
      INSERT INTO ops.halt (scope, scope_ref, halted_by, trigger) VALUES ('seller', ${w.seller}, ${haltBy}, 'test') RETURNING id`
    try {
      await setClock('2026-10-12T10:00:00.000Z')
      await m.refundDue.refundDue()
      await m.refundDue.refundDue()
      const st = await settlementOf(slice)
      expect(st.refunded_at).toBeNull()
      expect(st.refund_clock_stage).toBe('day28')
      const sev1 = await db.migrator<{ severity: number }[]>`SELECT severity FROM ops.internal_alert WHERE title = 'refund.due_halted' AND subject_ref = ${`slice:${slice}`}`
      expect(sev1.length).toBe(1)
      expect((await ops(slice)).some((o) => o.kind === 'refund')).toBe(false)

      // The way out (F7, 0614): two people. The approval's transaction writes the refund intent (the compliance
      // seat inherits the staff grants); the processor is asked after it; the halt is not touched and the slice keeps
      // its state. A second ask finds it already given back.
      const actor = deskActor(w)
      const ctx = m.actor.systemCtx(actor)
      const asked = await m.withSession.withSession(ctx, (tx) => m.refundClock.refundNowInTx(tx, slice))
      if (!asked.ok) throw new Error(`refund now refused: ${asked.code}`)
      expect(asked).toMatchObject({ sliceId: slice, settlementId: st.id, sellerTenantId: w.seller, currency: 'USD' })
      expect(asked.opId).not.toBeNull()
      expect((await ops(slice)).find((o) => o.kind === 'refund')).toMatchObject({ state: 'intent', completed: false })
      const r = await m.refundClock.settleRefundNow(asked.opId as string, actor)
      expect(r.refunded).toBe(true)
      const after = await settlementOf(slice)
      expect(after).toMatchObject({ state: 'refunded', refund_clock_stage: 'day28' })
      expect(after.refunded_at).not.toBeNull()
      expect((await ops(slice)).find((o) => o.kind === 'refund')).toMatchObject({ state: 'succeeded', completed: true })
      expect((await stateOf(slice)).state).toBe('executed')
      const [open] = await db.migrator<{ n: string }[]>`SELECT count(*)::text AS n FROM ops.halt WHERE id = ${halt.id} AND restored_at IS NULL`
      expect(open.n).toBe('1')
      const again = await m.withSession.withSession(ctx, (tx) => m.refundClock.refundNowInTx(tx, slice))
      expect(again).toEqual({ ok: false, code: 'already_refunded' })
    } finally {
      await db.migrator`DELETE FROM ops.halt WHERE id = ${halt.id}`
    }
  })

  it('refund now applies only to the collection the clock left for a person: before day 28 it is not due; a consented slice is not its', async () => {
    const w = await world()
    const slice = await executed(w)
    const ctx = m.actor.systemCtx(deskActor(w))
    expect(await m.withSession.withSession(ctx, (tx) => m.refundClock.refundNowInTx(tx, slice))).toEqual({ ok: false, code: 'refund_not_due' })
    const w2 = await world()
    const consentedSlice = await consented(w2)
    expect(await m.withSession.withSession(ctx, (tx) => m.refundClock.refundNowInTx(tx, consentedSlice))).toEqual({ ok: false, code: 'state_mismatch' })
    expect((await ops(slice)).some((o) => o.kind === 'refund')).toBe(false)
  })
})

describe('the money reconciliation: ledger vs the processor cache, open settlements only', () => {
  it('is clean when they agree and opens a Sev-2 break when the cache says otherwise', async () => {
    const w = await world()
    const slice = await consented(w)
    await m.jobs.recon()
    const open = (t: string) => db.migrator`SELECT 1 FROM ops.reconciliation_run WHERE status = 'breaks_open' AND blocks_counterparty_tenant_id = ${t}`
    expect((await open(w.buyer)).length).toBe(0)
    const cached = await db.migrator`SELECT 1 FROM ops.processor_balance_tx WHERE slice_id = ${slice} AND kind = 'collect'`
    expect(cached.length).toBe(1)

    await db.migrator`INSERT INTO ops.processor_balance_tx (processor, txn_ref, kind, amount, currency, at, ref, slice_id)
                      VALUES ('mock', ${`tamper-${slice}`}, 'collect', 1, 'USD', now(), ${`slice:${slice}`}, ${slice})`
    await m.jobs.recon()
    expect((await open(w.buyer)).length).toBe(1)
    expect((await open(w.seller)).length).toBe(1)
  })
})
