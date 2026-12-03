/* Round 4 · Part 3 · Stage A (lane L3b) — the payment method and the payout account come from the PROCESSOR, through
   the hosted hops (`/go/<purpose>` → the processor's own page → `/back/<purpose>`), against a real clone with the mock
   processor (migrations 0503 and 0917; lib/payments/{method,payee,action,doors}.ts).

   The claims:
     · 0503: an open hosted session is the intent — a row with no processor reference, INACTIVE; the buyer's own
       session can neither name a processor, a state or a session, nor bring an open row to life; the shape CHECKs;
     · the add-method trip: the door writes the intent and opens the processor's session (the mock hosted page), the
       way back asks the processor (setupSessionStatus → paymentMethodStatus) and records the method it holds —
       verified, or the processor's decline (`0000`) — with the customer on `market.processor_party`; a second return
       records nothing twice; a cancelled trip leaves no method on file; from a Buy sheet the processor is the trade's
       route and the way back is that sheet;
     · 0917 and the one writer (`applyPayeeStatus`): the payout trip needs a fresh confirmation; the processor's
       verified bank account becomes the FIRST trusted destination (processor, last four, 24-hour hold) and switches
       payouts on; a holder that is not the organisation is TM4 (an alert, nothing written, payouts off); a DIFFERENT
       account later is never written onto the row — with a person it is filed as the four-eyes change, without one
       (a webhook, the job) payouts go off and the desk is paged; once compliance applies the change, KYB re-opens, the
       hold restarts and the next sync switches payouts back on; a mock-adopted party keeps the old behaviour;
     · the payment action: the payer's own step for a `requires_action` collection opens the processor's page, and the
       way back re-asks the operation (the reconciler) and lands on the transfer.

   Run through work/round4/dbtest.sh (one test:db at a time on this machine). */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { testDatabase } from '../helpers/db'
import { addMember, makeCommitment, makeInstrumentRule, makeListing, makeSlice, makeTenant, makeUser } from '../helpers/factories'

vi.mock('next/cache', () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }))
// The localised path, as next-intl's getPathname writes it for an `always` prefix (it cannot load under vitest).
vi.mock('@/i18n/navigation', () => ({ getPathname: ({ locale, href }: { locale: string; href: string }) => `/${locale}${href}` }))

const db = testDatabase('payment_method_v2')
const EPOCH = '2026-09-14T09:00:00.000Z'
const ORIGIN = 'http://localhost:3100'

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${db.name}`
  return u.toString()
}

type Mod = {
  doors: typeof import('@/lib/payments/doors')
  payee: typeof import('@/lib/payments/payee')
  action: typeof import('@/lib/payments/action')
  hosted: typeof import('@/adapters/mock/hosted')
  mockPayments: typeof import('@/adapters/mock/payments-v2')
  mockDb: typeof import('@/adapters/mock/db')
  client: typeof import('@/lib/db/client')
  clock: typeof import('@/lib/clock')
  adapters: typeof import('@/adapters')
}
let m: Mod

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  process.env.MOCK_CLOCK = '1'
  process.env.APP_ENV = 'dev'
  m = {
    doors: await import('@/lib/payments/doors'),
    payee: await import('@/lib/payments/payee'),
    action: await import('@/lib/payments/action'),
    hosted: await import('@/adapters/mock/hosted'),
    mockPayments: await import('@/adapters/mock/payments-v2'),
    mockDb: await import('@/adapters/mock/db'),
    client: await import('@/lib/db/client'),
    clock: await import('@/lib/clock'),
    adapters: await import('@/adapters'),
  }
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${EPOCH}, now())
              ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
  })
  await m.client.loadClockOverride()
  m.mockDb.setMockSql(db.login as never)
  await m.adapters.adapters()
}, 60_000)

afterAll(async () => {
  await m?.client.closeDb()
})

let seq = 0

/** SEC-011: confirmed within ten minutes of WALL-CLOCK time, which the business clock never moves. */
const steppedUpNow = () => new m.clock.SystemClock().now().toISOString()

type Session = Record<string, unknown> & { userId: string; organizationId: string }

async function org(o: { name?: string; jurisdiction?: string; role?: string; stepUp?: boolean } = {}) {
  const name = o.name ?? `Harbour Freight ${++seq}`
  const t = await makeTenant(db, { name, jurisdiction: o.jurisdiction ?? 'US', kybTier: 'T2' })
  const user = await makeUser(db, { name: 'Person' })
  const role = o.role ?? 'owner'
  await addMember(db, t.id, user, role)
  const session: Session = {
    sessionId: `s-${t.slug}`, userId: user, name: 'Person', email: `p-${t.slug}@example.com`, status: 'active', locale: 'en',
    organizationId: t.id, organizationName: name, role, orgType: 'customer', kybTier: 'T2', grants: [], accountKind: 'company',
    activeMembers: 1, memberships: [], impersonatedBy: null, ip: '203.0.113.9',
    stepUpAt: o.stepUp === false ? null : steppedUpNow(),
  }
  return { id: t.id, slug: t.slug, name, user, session }
}

const ctx = (session: Session, purpose: string, id: string | null = null) => ({
  session: session as never,
  locale: 'en' as const,
  id,
  origin: ORIGIN,
  backUrl: `${ORIGIN}/en/back/${purpose}`,
})
const refOf = (url: string) => new URL(url, ORIGIN).searchParams.get('ref') as string

async function methods(tenantId: string) {
  return db.migrator<{ id: string; processor: string | null; processor_ref: string | null; customer_ref: string | null; kind: string | null; brand: string | null; last4: string | null; state: string | null; active: boolean; verified_at: Date | null; session_ref: string | null; return_listing_id: string | null }[]>`
    SELECT id::text AS id, processor, processor_ref, customer_ref, kind, brand, btrim(last4) AS last4, state, active, verified_at, session_ref,
           return_listing_id::text AS return_listing_id
      FROM market.buyer_payment_method WHERE tenant_id = ${tenantId} ORDER BY added_at, id`
}

async function party(tenantId: string) {
  const [row] = await db.migrator<{ processor: string; customer_ref: string | null; account_ref: string | null; payouts_enabled: boolean; origin: string }[]>`
    SELECT processor, customer_ref, account_ref, payouts_enabled, origin FROM market.processor_party WHERE tenant_id = ${tenantId}`
  return row ?? null
}

async function destinations(tenantId: string) {
  return db.migrator<{ id: string; ref: string; holder: string; jurisdiction: string; processor: string | null; last4: string | null; payouts_enabled: boolean | null; hold: Date; added_at: Date; change_four_eyes_id: string | null }[]>`
    SELECT id::text AS id, processor_external_account_ref AS ref, account_holder_name AS holder, btrim(bank_jurisdiction::text) AS jurisdiction,
           processor, btrim(last4) AS last4, payouts_enabled, first_settlement_hold_until AS hold, added_at, change_four_eyes_id::text AS change_four_eyes_id
      FROM compliance.trusted_payout_account WHERE tenant_id = ${tenantId} ORDER BY added_at, id`
}

async function audit(tenantId: string | null, action: string) {
  return db.migrator<{ detail: Record<string, unknown>; resource_id: string | null }[]>`
    SELECT detail, resource_id FROM ops.audit_event WHERE action = ${action} AND tenant_id IS NOT DISTINCT FROM ${tenantId}::uuid ORDER BY id`
}

/* ── 0503 · the row is the intent ─────────────────────────────────────────────────────────────────────────────── */

describe('0503 — market.buyer_payment_method learns the processor', () => {
  it('an open session has no reference and is inactive; the buyer\'s session cannot reactivate it, nor name a processor', async () => {
    const o = await org({ role: 'buyer_officer' })
    const [open] = await db.migrator<{ id: string }[]>`
      INSERT INTO market.buyer_payment_method (tenant_id, processor, state, active) VALUES (${o.id}, 'stripe', 'open', false) RETURNING id::text AS id`
    // The Remove button's UPDATE is the buyer's one grant — it cannot bring an open session to life.
    await expect(
      db.as('app_tenant', { tenantId: o.id, userId: o.user }, (tx) => tx`UPDATE market.buyer_payment_method SET active = true WHERE id = ${open.id}`),
    ).rejects.toThrow(/buyer_payment_method_(open_inactive|ref_present)/)
    // The processor columns are the platform's: the buyer cannot insert them, nor update them.
    await expect(
      db.as('app_tenant', { tenantId: o.id, userId: o.user }, (tx) => tx`
        INSERT INTO market.buyer_payment_method (tenant_id, processor_ref, active, processor, state) VALUES (${o.id}, 'pm_forged', true, 'stripe', 'verified')`),
    ).rejects.toThrow(/permission denied/)
    await expect(
      db.as('app_tenant', { tenantId: o.id, userId: o.user }, (tx) => tx`UPDATE market.buyer_payment_method SET state = 'verified' WHERE id = ${open.id}`),
    ).rejects.toThrow(/permission denied/)
    // A row from before Part 3 is still the buyer's to insert (the seeds, the old flow): no processor, no state.
    await db.as('app_tenant', { tenantId: o.id, userId: o.user }, (tx) => tx`
      INSERT INTO market.buyer_payment_method (tenant_id, processor_ref, brand, last4, active) VALUES (${o.id}, 'pm_legacy', 'visa', '4242', true)`)
  })

  it('the shape CHECKs: processor and state together, a reference once anything came back, verified means stamped', async () => {
    const o = await org()
    const insert = (cols: { processor?: string | null; state?: string | null; ref?: string | null; active?: boolean; verified?: boolean }) => db.migrator`
      INSERT INTO market.buyer_payment_method (tenant_id, processor, state, processor_ref, active, verified_at)
      VALUES (${o.id}, ${cols.processor ?? null}, ${cols.state ?? null}, ${cols.ref ?? null}, ${cols.active ?? false}, ${cols.verified ? EPOCH : null})`
    await expect(insert({ processor: 'stripe', state: null, ref: 'pm_1' })).rejects.toThrow(/buyer_payment_method_hosted_pair/)
    await expect(insert({ processor: 'stripe', state: 'verified', ref: null, verified: true })).rejects.toThrow(/buyer_payment_method_ref_present/)
    await expect(insert({ processor: 'stripe', state: 'open', ref: null, active: true })).rejects.toThrow(/buyer_payment_method_open_inactive/)
    await expect(insert({ processor: 'stripe', state: 'verified', ref: 'pm_2', active: true, verified: false })).rejects.toThrow(/buyer_payment_method_verified_stamped/)
    await expect(insert({ processor: 'paypal', state: 'open' })).rejects.toThrow(/buyer_payment_method_processor/)
    await insert({ processor: 'iyzico', state: 'failed', ref: 'pm_3', active: true })
  })
})

/* ── the add-method trip ─────────────────────────────────────────────────────────────────────────────────────── */

describe('/go/payment-method → the processor\'s page → /back/payment-method', () => {
  it('the door writes the intent and opens the session; the way back records the method the processor holds — once', async () => {
    const o = await org({ role: 'buyer_officer' })
    const go = await m.doors.goPaymentMethod()(ctx(o.session, 'payment-method'))
    expect(go).toMatchObject({ url: expect.stringMatching(/^http:\/\/localhost:3100\/en\/dev\/mock-hosted\/payment-method\?ref=ss_/) })
    const url = (go as { url: string }).url
    const [intent] = await methods(o.id)
    expect(intent).toMatchObject({ processor: 'stripe', state: 'open', active: false, processor_ref: null, session_ref: refOf(url), return_listing_id: null })
    expect(intent.customer_ref).toMatch(/^cus_/)
    expect(await party(o.id), 'the customer is on the party row the money path reads').toMatchObject({ processor: 'stripe', customer_ref: intent.customer_ref, origin: 'onboarded' })

    // The same trip asked again (a double click) reuses the open session.
    const again = await m.doors.goPaymentMethod()(ctx(o.session, 'payment-method'))
    expect((again as { url: string }).url).toBe(url)
    expect(await methods(o.id)).toHaveLength(1)

    await m.hosted.completeHosted('payment-method', refOf(url), { outcome: 'complete', last4: '4242', kind: 'card' })
    expect(await m.doors.backPaymentMethod()({ session: o.session as never, locale: 'en', outcome: 'complete', ref: refOf(url) }), 'from Settings: the landing').toBeNull()
    const [row] = await methods(o.id)
    expect(row).toMatchObject({ state: 'verified', active: true, kind: 'card', brand: 'visa', last4: '4242', customer_ref: intent.customer_ref })
    expect(row.processor_ref).toMatch(/^pm_/)
    expect(row.verified_at?.toISOString()).toBe(EPOCH)
    expect((await audit(o.id, 'market_buyer.payment_method.add')).map((a) => a.detail)).toEqual([expect.objectContaining({ via: 'hosted', processor: 'stripe', kind: 'card', last4: '4242' })])
    expect(await audit(o.id, 'market_buyer.payment_method.verify')).toHaveLength(1)

    // A second return (the processor's own retry, a reload) records nothing twice.
    await m.doors.backPaymentMethod()({ session: o.session as never, locale: 'en', outcome: 'complete', ref: refOf(url) })
    expect(await audit(o.id, 'market_buyer.payment_method.add')).toHaveLength(1)
  })

  it('the processor\'s decline (0000) is a method on file, not verified; a cancelled trip leaves no method on file', async () => {
    const o = await org({ role: 'buyer_officer' })
    const declined = (await m.doors.goPaymentMethod()(ctx(o.session, 'payment-method'))) as { url: string }
    await m.hosted.completeHosted('payment-method', refOf(declined.url), { outcome: 'complete', last4: '0000', kind: 'card' })
    await m.doors.backPaymentMethod()({ session: o.session as never, locale: 'en', outcome: 'complete', ref: refOf(declined.url) })
    expect(await methods(o.id)).toEqual([expect.objectContaining({ state: 'failed', active: true, verified_at: null, last4: '0000' })])
    expect((await audit(o.id, 'market_buyer.payment_method.verify'))[0]?.detail).toMatchObject({ outcome: 'verification_failed' })

    const p = await org({ role: 'buyer_officer' })
    const cancelled = (await m.doors.goPaymentMethod()(ctx(p.session, 'payment-method'))) as { url: string }
    await m.hosted.completeHosted('payment-method', refOf(cancelled.url), { outcome: 'cancel' })
    await m.doors.backPaymentMethod()({ session: p.session as never, locale: 'en', outcome: 'cancel', ref: refOf(cancelled.url) })
    expect(await methods(p.id)).toEqual([expect.objectContaining({ state: 'open', active: false, processor_ref: null })])
    expect(await audit(p.id, 'market_buyer.payment_method.add')).toHaveLength(0)
  })

  it('a bank debit is a method too (Stripe US bank debit beside cards; CONNECT LIST row 20)', async () => {
    const o = await org({ role: 'buyer_officer' })
    const go = (await m.doors.goPaymentMethod()(ctx(o.session, 'payment-method'))) as { url: string }
    await m.hosted.completeHosted('payment-method', refOf(go.url), { outcome: 'complete', last4: '6789', kind: 'bank_debit' })
    await m.doors.backPaymentMethod()({ session: o.session as never, locale: 'en', outcome: 'complete', ref: refOf(go.url) })
    expect(await methods(o.id)).toEqual([expect.objectContaining({ kind: 'bank_debit', brand: 'ach', last4: '6789', state: 'verified' })])
  })

  it('from a Buy sheet: the processor is the trade\'s route, the way back is that sheet; not an offer it can buy → not_found', async () => {
    // The seller's own seat that buys: its own offer is not one it can buy.
    const seller = await org({ jurisdiction: 'TR', role: 'buyer_officer' })
    const commitment = await makeCommitment(db, seller.id)
    const rule = await makeInstrumentRule(db)
    const listing = await makeListing(db, seller.id, commitment, rule, { state: 'listed', book: 'try_domestic', settlementCurrency: 'TRY', jurisdictionPair: 'TR-TR' })
    const buyer = await org({ role: 'buyer_officer', jurisdiction: 'TR' })

    const go = (await m.doors.goPaymentMethod()(ctx(buyer.session, 'payment-method', listing))) as { url: string }
    const [intent] = await methods(buyer.id)
    expect(intent).toMatchObject({ processor: 'iyzico', return_listing_id: listing })
    await m.hosted.completeHosted('payment-method', refOf(go.url), { outcome: 'complete', last4: '4242' })
    expect(await m.doors.backPaymentMethod()({ session: buyer.session as never, locale: 'en', outcome: 'complete', ref: refOf(go.url) })).toBe(`/market?sheet=buy&id=${listing}`)

    // The seller's own offer, a malformed id, an offer that is not listed: nothing opened.
    expect(await m.doors.goPaymentMethod()(ctx(seller.session, 'payment-method', listing))).toEqual({ refused: 'not_found' })
    expect(await m.doors.goPaymentMethod()(ctx(buyer.session, 'payment-method', 'not-a-uuid'))).toEqual({ refused: 'not_found' })
    // A seat that does not buy for the organisation opens nothing.
    const reader = await org({ role: 'viewer' })
    expect(await m.doors.goPaymentMethod()(ctx(reader.session, 'payment-method'))).toEqual({ refused: 'permission_denied' })
  })

  it('from the Ask sheet (0504, SEAMS item 4): keyed by instrument — the payer\'s own processor, the way back is that Ask sheet', async () => {
    const buyer = await org({ role: 'buyer_officer', jurisdiction: 'TR' })
    const go = (await m.doors.goPaymentMethod()(ctx(buyer.session, 'payment-method', 'azure_ptu'))) as { url: string }
    const [intent] = await methods(buyer.id)
    expect(intent).toMatchObject({ processor: 'iyzico', return_listing_id: null })
    const [{ return_instrument }] = await db.migrator<{ return_instrument: string | null }[]>`
      SELECT return_instrument::text AS return_instrument FROM market.buyer_payment_method WHERE id = ${intent.id}::uuid`
    expect(return_instrument).toBe('azure_ptu')
    await m.hosted.completeHosted('payment-method', refOf(go.url), { outcome: 'complete', last4: '4242' })
    expect(await m.doors.backPaymentMethod()({ session: buyer.session as never, locale: 'en', outcome: 'complete', ref: refOf(go.url) })).toBe('/market?i=azure_ptu&sheet=ask')
    // A word that is no instrument opens nothing; one row never names both ways back.
    expect(await m.doors.goPaymentMethod()(ctx(buyer.session, 'payment-method', 'gpu_rental'))).toEqual({ refused: 'not_found' })
    const seller = await org({ jurisdiction: 'TR' })
    const listing = await makeListing(db, seller.id, await makeCommitment(db, seller.id), await makeInstrumentRule(db), { state: 'listed', book: 'try_domestic', settlementCurrency: 'TRY', jurisdictionPair: 'TR-TR' })
    await expect(
      db.migrator`UPDATE market.buyer_payment_method SET return_listing_id = ${listing}::uuid WHERE id = ${intent.id}::uuid`,
    ).rejects.toThrow(/buyer_payment_method_one_way_back/)
  })
})

/* ── 0917 · the payout account, and the one writer ───────────────────────────────────────────────────────────── */

describe('/go/payout-account → the processor\'s page → /back/payout-account (0917, applyPayeeStatus)', () => {
  async function onboard(o: Awaited<ReturnType<typeof org>>, account: { holderName: string; last4: string; country?: string }) {
    const go = await m.doors.goPayoutAccount()(ctx(o.session, 'payout-account'))
    if (!('url' in go)) throw new Error(`refused ${go.refused}`)
    await m.hosted.completeHosted('payout-account', refOf(go.url), { outcome: 'complete', holderName: account.holderName, last4: account.last4, country: account.country ?? 'US', bankName: 'Mock Bank' })
    await m.doors.backPayoutAccount()({ session: o.session as never, locale: 'en', outcome: 'complete', ref: refOf(go.url) })
    return refOf(go.url)
  }

  it('needs a confirmation from the last ten minutes, and the seat that keeps the payout account', async () => {
    const stale = await org({ stepUp: false })
    expect(await m.doors.goPayoutAccount()(ctx(stale.session, 'payout-account'))).toEqual({ refused: 'step_up_required' })
    const buyer = await org({ role: 'buyer_officer' })
    expect(await m.doors.goPayoutAccount()(ctx(buyer.session, 'payout-account'))).toEqual({ refused: 'permission_denied' })
    expect(await party(stale.id), 'nothing opened at the processor').toBeNull()
  })

  it('the processor-verified account becomes the FIRST destination: processor, last four, the 24-hour hold, payouts on', async () => {
    const o = await org({ name: 'Northwind Systems Inc' })
    const go = await m.doors.goPayoutAccount()(ctx(o.session, 'payout-account'))
    expect(go).toMatchObject({ url: expect.stringMatching(/\/en\/dev\/mock-hosted\/payout-account\?ref=acct_/) })
    expect(await party(o.id), 'onboarding is not finished: payouts off').toMatchObject({ processor: 'stripe', payouts_enabled: false, origin: 'onboarded' })
    // The processor's page is pre-filled with what the app sent it.
    expect(await m.hosted.hostedDefaults('payout-account', refOf((go as { url: string }).url))).toEqual({ holderName: 'Northwind Systems Inc', country: 'US' })

    await m.hosted.completeHosted('payout-account', refOf((go as { url: string }).url), { outcome: 'complete', holderName: 'Northwind Systems Inc', last4: '6789', country: 'US', bankName: 'Mock Bank' })
    await m.doors.backPayoutAccount()({ session: o.session as never, locale: 'en', outcome: 'complete', ref: null })
    const [d] = await destinations(o.id)
    expect(d).toMatchObject({ holder: 'Northwind Systems Inc', jurisdiction: 'US', processor: 'stripe', last4: '6789', payouts_enabled: true, change_four_eyes_id: null })
    expect(d.ref).toMatch(/^ba_/)
    expect(d.hold.getTime() - d.added_at.getTime(), 'the 24-hour hold').toBe(24 * 3600 * 1000)
    expect(await party(o.id)).toMatchObject({ payouts_enabled: true })
    expect((await audit(o.id, 'onboarding.payout.add'))[0]?.detail).toMatchObject({ first: true, source: 'processor', processor: 'stripe' })

    // Applying the same answer again changes nothing (a webhook and the job after the return).
    const again = await m.payee.syncPayee(o.id, 'stripe')
    expect(again).toMatchObject({ outcome: 'on_file', payoutsEnabled: true, changed: false })
    expect(await destinations(o.id)).toHaveLength(1)

    // Onboarded: the door asks for the EXISTING account by name (`accountRef`), and the processor answers its
    // account-update page (Stripe's Account Link `type: account_update`; the mock's page again) — "Change…" on
    // Settings › Payments is a trip, never a second account. The same account is recorded, payouts stay on.
    const again2 = await m.doors.goPayoutAccount()(ctx(o.session, 'payout-account'))
    expect(again2).toMatchObject({ url: expect.stringContaining(`/en/dev/mock-hosted/payout-account?ref=${refOf((go as { url: string }).url)}`) })
    expect(await party(o.id)).toMatchObject({ account_ref: refOf((go as { url: string }).url), payouts_enabled: true, origin: 'onboarded' })
    // Returning without changing anything applies what the processor holds: the same account, nothing filed.
    await m.doors.backPayoutAccount()({ session: o.session as never, locale: 'en', outcome: 'complete', ref: null })
    expect(await destinations(o.id)).toHaveLength(1)
    expect(await db.migrator`SELECT 1 FROM ops.four_eyes_action WHERE kind = 'payout_destination_change' AND subject_ref = ${`payout_account:${d.id}`}`).toHaveLength(0)
  })

  it('no intent row (ADR-0017 §3 decision 5): a trip whose record was lost re-asks under the same key and gets the SAME account', async () => {
    // Onboarding is the one hop that writes nothing before the network (0610's processor_party_has_ref refuses a party
    // naming nothing), so the party row is the processor's answer. A request that dies between that answer and the
    // write leaves an account the app does not know of; the next trip asks under `payee:<tenant>:<processor>` again and
    // the processor answers the account it already made — one account, one row, never a second.
    const o = await org({ name: 'Keel Marine LLC' })
    const first = await m.doors.goPayoutAccount()(ctx(o.session, 'payout-account'))
    if (!('url' in first)) throw new Error(`refused ${first.refused}`)
    expect(await party(o.id)).toMatchObject({ account_ref: refOf(first.url), origin: 'onboarded' })
    await db.migrator`DELETE FROM market.processor_party WHERE tenant_id = ${o.id}`
    expect(await party(o.id), 'the record of the answer is lost').toBeNull()

    const again = await m.doors.goPayoutAccount()(ctx(o.session, 'payout-account'))
    expect(again).toMatchObject({ url: expect.stringContaining(`/en/dev/mock-hosted/payout-account?ref=${refOf(first.url)}`) })
    expect(await party(o.id)).toMatchObject({ account_ref: refOf(first.url), payouts_enabled: false, origin: 'onboarded' })
    expect(await db.login`SELECT 1 FROM mock.payee_account WHERE tenant_id = ${o.id}`, 'one account at the processor').toHaveLength(1)
  })

  it('TM4: an account in another name is not written — an alert for compliance, payouts off', async () => {
    const o = await org({ name: 'Harbour Lines Ltd' })
    await onboard(o, { holderName: 'Someone Else LLC', last4: '1111' })
    expect(await destinations(o.id)).toEqual([])
    expect(await party(o.id)).toMatchObject({ payouts_enabled: false })
    const alerts = await db.migrator<{ evidence: Record<string, unknown> }[]>`
      SELECT evidence FROM compliance.tm_alert WHERE subject_tenant_id = ${o.id} AND rule = 'TM4'`
    expect(alerts.map((a) => a.evidence)).toEqual([{ reason: 'holder_name_mismatch', source: 'processor' }])
  })

  it('a DIFFERENT account later is a four-eyes change — never written onto the row; once applied, KYB re-opens, the hold restarts and payouts come back', async () => {
    const o = await org({ name: 'Quay Freight Corp' })
    const accountRef = await onboard(o, { holderName: 'Quay Freight Corp', last4: '6789' })
    const [before] = await destinations(o.id)

    // The payee changes the bank account on the processor's page, and NO person comes back: the webhook / the job.
    await m.hosted.completeHosted('payout-account', accountRef, { outcome: 'complete', holderName: 'Quay Freight Corp', last4: '4321', country: 'US', bankName: 'Mock Bank' })
    const unfiled = await m.payee.syncPayee(o.id, 'stripe')
    expect(unfiled).toMatchObject({ outcome: 'change_unfiled', payoutsEnabled: false, changed: true })
    expect(await destinations(o.id), 'the destination is untouched').toEqual([expect.objectContaining({ id: before.id, ref: before.ref, last4: '6789' })])
    expect(await party(o.id), 'no release reaches an account nobody approved').toMatchObject({ payouts_enabled: false })
    const paged = await db.migrator`SELECT 1 FROM ops.internal_alert WHERE title = 'payout.destination_changed' AND subject_ref = ${`tenant:${o.id}`}`
    expect(paged.length).toBe(1)

    // The owner comes back through the door: the change is filed as the four-eyes request, by that person.
    await m.doors.backPayoutAccount()({ session: o.session as never, locale: 'en', outcome: 'complete', ref: null })
    const requests = await db.migrator<{ id: string; requested_by: string; payload: Record<string, unknown> }[]>`
      SELECT id::text AS id, requested_by::text AS requested_by, payload FROM ops.four_eyes_action
       WHERE kind = 'payout_destination_change' AND subject_ref = ${`payout_account:${before.id}`}`
    expect(requests).toHaveLength(1)
    expect(requests[0].requested_by).toBe(o.user)
    expect(requests[0].payload).toMatchObject({ holder: 'Quay Freight Corp', jurisdiction: 'US', from_ref: before.ref, source: 'processor', processor: 'stripe', last4: '4321' })
    expect(requests[0].payload.processor_ref).toMatch(/^ba_/)
    expect(requests[0].payload.processor_ref).not.toBe(before.ref)
    expect((await audit(o.id, 'onboarding.payout.change_requested'))[0]?.detail).toMatchObject({ fourEyes: 'required', source: 'processor' })
    // Asked again, nothing is filed twice.
    expect(await m.payee.syncPayee(o.id, 'stripe', { session: o.session as never })).toMatchObject({ outcome: 'change_open', payoutsEnabled: false })

    // A second person approves; compliance applies it (lib/actions/compliance/payouts.ts's write): the trigger re-opens
    // KYB and restarts the hold (0905).
    const approver = await makeUser(db, { name: 'Compliance' })
    await db.as('app_staff', { userId: approver }, (tx) => tx`UPDATE ops.four_eyes_action SET approved_by = ${approver}, approved_at = ops.now() WHERE id = ${requests[0].id}`)
    await db.as('app_staff', { userId: approver }, (tx) => tx`
      UPDATE compliance.trusted_payout_account
         SET processor_external_account_ref = ${requests[0].payload.processor_ref as string}, account_holder_name = 'Quay Freight Corp',
             bank_jurisdiction = 'US', change_four_eyes_id = ${requests[0].id}
       WHERE id = ${before.id}`)
    const reopened = await db.migrator`SELECT 1 FROM compliance.kyb_check WHERE tenant_id = ${o.id} AND event_trigger = 'payout_destination_change'`
    expect(reopened.length, 're-KYB').toBe(1)

    const applied = await m.payee.syncPayee(o.id, 'stripe')
    expect(applied).toMatchObject({ outcome: 'on_file', payoutsEnabled: true, changed: true })
    const [after] = await destinations(o.id)
    expect(after).toMatchObject({ id: before.id, last4: '4321', processor: 'stripe', payouts_enabled: true })
    expect(after.hold.getTime() - after.added_at.getTime(), 'a new 24-hour hold').toBe(24 * 3600 * 1000)
  })

  it('a party the mock adopted (a destination typed before Part 3) keeps the processor\'s switch and its typed row', async () => {
    const o = await org({ name: 'Old Harbour Co' })
    await db.migrator`INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction, added_at)
                      VALUES (${o.id}, ${`acct-${o.slug}`}, 'Old Harbour Co', 'US', '2026-08-01T00:00:00Z')`
    const [p] = await db.migrator<{ id: string }[]>`
      INSERT INTO market.processor_party (tenant_id, processor, account_ref, payouts_enabled, origin) VALUES (${o.id}, 'stripe', ${`acct_adopted_${o.slug}`}, true, 'adopted') RETURNING id::text AS id`
    const r = await m.payee.applyPayeeStatus(p.id, { payoutsEnabled: true, requirementsDue: [], externalAccount: { ref: 'ba_elsewhere', last4: '9999', holderName: 'Someone', country: 'GB', bankName: 'x' } })
    expect(r).toMatchObject({ outcome: 'adopted', payoutsEnabled: true })
    expect(await destinations(o.id)).toEqual([expect.objectContaining({ ref: `acct-${o.slug}`, processor: null, last4: null })])
  })
})

/* ── the payer's own step ────────────────────────────────────────────────────────────────────────────────────── */

describe('/go/payment-action → the bank\'s step → /back/payment-action', () => {
  it('opens the processor\'s page for a collection waiting on the payer, and the way back re-asks it and lands on the transfer', async () => {
    const seller = await org()
    const buyer = await org({ role: 'buyer_officer', jurisdiction: 'GB' })
    const commitment = await makeCommitment(db, seller.id)
    const rule = await makeInstrumentRule(db)
    const listing = await makeListing(db, seller.id, commitment, rule, { state: 'listed' })
    const sliceId = await makeSlice(db, listing, seller.id, buyer.id)

    // On the mock processor: the buyer's method ends 3155 (3-D Secure), so an off-session collect waits on the payer.
    const pay = m.mockPayments.createMockPaymentsV2()
    const setup = await pay.addPaymentMethod({ tenantId: buyer.id, processor: 'stripe', methods: ['card'], returnUrl: '/en/back/payment-method', cancelUrl: '/en/back/payment-method', idempotencyKey: `pa-${sliceId}` })
    const done = await pay.completeSetupSession(setup.sessionRef, { last4: '3155', kind: 'card' })
    const payee = await pay.onboardPayee({ tenantId: seller.id, processor: 'stripe', country: 'US', returnUrl: '/en/back/payout-account', refreshUrl: '/en/go/payout-account', idempotencyKey: `pa-payee-${sliceId}` })
    const collected = await pay.collect({ idempotencyKey: `collect:${sliceId}:1`, payer: { processor: 'stripe', customerRef: setup.customerRef, methodRef: done.methodRef }, payee: { processor: 'stripe', accountRef: payee.accountRef }, amount: '100' as never, currency: 'USD', ref: `slice:${sliceId}`, offSession: true })
    expect(collected).toMatchObject({ state: 'pending', why: 'requires_action' })
    const paymentId = (collected as { paymentId: string }).paymentId
    const [inserted] = await db.migrator<{ id: string }[]>`
      INSERT INTO market.processor_operation (kind, idempotency_key, processor, slice_id, payer_tenant_id, payee_tenant_id, amount, currency, state, pending_why, processor_ref)
      VALUES ('collect', ${`collect:${sliceId}:1`}, 'stripe', ${sliceId}, ${buyer.id}, ${seller.id}, 100, 'USD', 'pending', 'requires_action', ${paymentId})
      RETURNING id::text AS id`

    // The mail (plan "Payments": pending + actionLink by mail): the payer's buying seats, once per operation, with the
    // app's own door — never the processor's page. Asked again (every reconcile finds it still waiting), nothing new.
    const mails = () => db.migrator<{ to_address: string; locale: string; body: string; template: string }[]>`
      SELECT to_address, locale, body, template FROM ops.outbox_message WHERE template = 'payment.action_required' ORDER BY queued_at`
    expect(await m.action.noticePaymentAction(inserted.id, { origin: ORIGIN })).toBe(1)
    expect(await m.action.noticePaymentAction(inserted.id, { origin: ORIGIN })).toBe(1)
    const sent = await mails()
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({ locale: 'en', template: 'payment.action_required' })
    expect(sent[0].body).toContain(`${ORIGIN}/en/go/payment-action?id=${sliceId}`)
    expect(sent[0].body).not.toContain('mock-hosted')
    // Not the seller's, not another operation's: an id that is not a waiting collect queues nothing.
    expect(await m.action.noticePaymentAction('00000000-0000-4000-8000-000000000000', { origin: ORIGIN })).toBe(0)
    // The Home row's fact: the buyer's slice waits for the payer's own step; the seller has nothing waiting.
    expect(await m.action.pendingActionSliceIds(buyer.id)).toEqual([sliceId])
    expect(await m.action.pendingActionSliceIds(seller.id)).toEqual([])

    // Not the payer, no id, an id with nothing waiting: nothing opened.
    expect(await m.doors.goPaymentAction()(ctx(seller.session, 'payment-action', sliceId))).toEqual({ refused: 'permission_denied' })
    expect(await m.doors.goPaymentAction()(ctx(buyer.session, 'payment-action'))).toEqual({ refused: 'not_found' })
    const other = await org({ role: 'buyer_officer' })
    expect(await m.doors.goPaymentAction()(ctx(other.session, 'payment-action', sliceId))).toEqual({ refused: 'payment_not_pending' })

    const go = await m.doors.goPaymentAction()(ctx(buyer.session, 'payment-action', sliceId))
    expect(go).toMatchObject({ url: expect.stringContaining(`/en/dev/mock-hosted/payment-action?ref=${paymentId}`) })
    await m.hosted.completeHosted('payment-action', paymentId, { outcome: 'complete' })
    expect(await m.doors.backPaymentAction()({ session: buyer.session as never, locale: 'en', outcome: 'complete', ref: paymentId })).toBe(`/market?sheet=transfer&id=${sliceId}`)
    const [op] = await db.migrator<{ state: string }[]>`SELECT state FROM market.processor_operation WHERE slice_id = ${sliceId} AND kind = 'collect'`
    expect(op.state, 'the reconciler re-asked the processor: collected').toBe('succeeded')
    expect(await m.action.pendingActionSliceIds(buyer.id), 'nothing waits any more').toEqual([])
    expect(await m.action.noticePaymentAction(inserted.id, { origin: ORIGIN }), 'a finished operation is not mailed').toBe(0)
  })
})
