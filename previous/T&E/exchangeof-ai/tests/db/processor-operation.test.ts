/* Round 4 · Part 3 · Stage A (lane L3a) — every money call is an intent row first (deviation 4; migration 0610
   `market.processor_operation`; lib/actions/transfers/core/processor.ts).

   The intent table on its own, against a real clone:
     · one row per idempotency key, and at most ONE open row per (slice, kind) — the database says so too;
     · `writeIntent` returns the open operation instead of starting a second, and a new attempt only once the last is
       completed (the key gains its attempt number);
     · the shape CHECKs: a failed row names its code, a succeeded row the processor's id, a completed row is final;
     · `callOperation` asks the processor once per answer: a second call of an answered row asks nothing;
     · adoption: on the mock processor a pre-Part-3 payment method or payout account becomes a processor party
       (`origin = 'adopted'`); told it is a real processor, the same tenant is refused by name;
     · the grants: app_staff writes, the regulator reads, a tenant session reads nothing (0610 §5). */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { testDatabase } from '../helpers/db'
import { makeCommitment, makeInstrumentRule, makeListing, makeSlice, makeTenant } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

const LABEL = 'processor_operation'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`
const EPOCH = '2026-09-14T09:00:00.000Z'

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

type Mod = {
  processor: typeof import('@/lib/actions/transfers/core/processor')
  client: typeof import('@/lib/db/client')
  withSession: typeof import('@/lib/db/withSession')
  actor: typeof import('@/lib/actions/transfers/actor')
  adapters: typeof import('@/adapters')
}
let m: Mod

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  process.env.MOCK_CLOCK = '1'
  process.env.APP_ENV = 'dev'
  m = {
    processor: await import('@/lib/actions/transfers/core/processor'),
    client: await import('@/lib/db/client'),
    withSession: await import('@/lib/db/withSession'),
    actor: await import('@/lib/actions/transfers/actor'),
    adapters: await import('@/adapters'),
  }
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${EPOCH}, now())
             ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
  })
  await m.client.loadClockOverride()
  await m.adapters.adapters()
}, 60_000)

afterAll(async () => {
  await m?.client.closeDb()
})

const staff = () => m.actor.systemCtx(m.actor.jobActor('processor_operation_test'))

async function slice(): Promise<{ id: string; seller: string; buyer: string }> {
  const seller = await makeTenant(db, { kybTier: 'T2' })
  const buyer = await makeTenant(db, { kybTier: 'T1', jurisdiction: 'GB', taxResidency: 'GB' })
  const commitment = await makeCommitment(db, seller.id)
  const rule = await makeInstrumentRule(db)
  const listing = await makeListing(db, seller.id, commitment, rule, { state: 'listed' })
  const id = await makeSlice(db, listing, seller.id, buyer.id)
  return { id, seller: seller.id, buyer: buyer.id }
}

const request = { payer: { processor: 'stripe', customerRef: 'cus_x', methodRef: 'pm_x' }, payee: { processor: 'stripe', accountRef: 'acct_x' }, ref: 'slice:x' } as const

describe('market.processor_operation — one intent per key, one open per slice and kind', () => {
  it('writeIntent returns the open operation, and starts attempt 2 only once attempt 1 is completed', async () => {
    const s = await slice()
    const spec = { kind: 'collect' as const, processor: 'stripe' as const, sliceId: s.id, payerTenantId: s.buyer, payeeTenantId: s.seller, amount: '-250.5', currency: 'USD', request, createdBy: null }
    const first = await m.withSession.withSession(staff(), (tx) => m.processor.writeIntent(tx, spec))
    const again = await m.withSession.withSession(staff(), (tx) => m.processor.writeIntent(tx, spec))
    expect(again.id).toBe(first.id)
    expect(first.idempotencyKey).toBe(`collect:${s.id}:1`)
    expect(first.amount).toBe('250.500000') // the absolute value: a negative price swaps the parties, never the sign of a payment
    expect(first.state).toBe('intent')

    await db.migrator`UPDATE market.processor_operation SET state = 'failed', failure_code = 'card_declined', completed_at = now() WHERE id = ${first.id}`
    const second = await m.withSession.withSession(staff(), (tx) => m.processor.writeIntent(tx, spec))
    expect(second.id).not.toBe(first.id)
    expect(second.idempotencyKey).toBe(`collect:${s.id}:2`)
  })

  it('the database holds the same lines: one open row per (slice, kind), one row per key', async () => {
    const s = await slice()
    const insert = (key: string) => db.migrator`
      INSERT INTO market.processor_operation (kind, idempotency_key, processor, slice_id, payer_tenant_id, payee_tenant_id, amount, currency)
      VALUES ('collect', ${key}, 'stripe', ${s.id}, ${s.buyer}, ${s.seller}, 10, 'USD')`
    await insert(`k1-${s.id}`)
    await expect(insert(`k2-${s.id}`)).rejects.toThrow(/processor_operation_one_open/)
    await db.migrator`UPDATE market.processor_operation SET state = 'succeeded', processor_ref = 'pay_1', completed_at = now() WHERE idempotency_key = ${`k1-${s.id}`}`
    await insert(`k2-${s.id}`)
    await db.migrator`UPDATE market.processor_operation SET state = 'failed', failure_code = 'card_declined', completed_at = now() WHERE idempotency_key = ${`k2-${s.id}`}`
    await expect(insert(`k1-${s.id}`)).rejects.toThrow(/processor_operation_key_once/)
  })

  it('the shape CHECKs: failed names a code, succeeded names the processor id, completed is final, parties differ', async () => {
    const s = await slice()
    await expect(db.migrator`INSERT INTO market.processor_operation (kind, idempotency_key, processor, slice_id, payer_tenant_id, payee_tenant_id, amount, currency, state)
                             VALUES ('refund', ${`c1-${s.id}`}, 'iyzico', ${s.id}, ${s.buyer}, ${s.seller}, 10, 'TRY', 'failed')`).rejects.toThrow(/processor_operation_failed_pairs/)
    await expect(db.migrator`INSERT INTO market.processor_operation (kind, idempotency_key, processor, slice_id, payer_tenant_id, payee_tenant_id, amount, currency, state)
                             VALUES ('refund', ${`c2-${s.id}`}, 'iyzico', ${s.id}, ${s.buyer}, ${s.seller}, 10, 'TRY', 'succeeded')`).rejects.toThrow(/processor_operation_succeeded_ref/)
    await expect(db.migrator`INSERT INTO market.processor_operation (kind, idempotency_key, processor, slice_id, payer_tenant_id, payee_tenant_id, amount, currency, completed_at)
                             VALUES ('refund', ${`c3-${s.id}`}, 'iyzico', ${s.id}, ${s.buyer}, ${s.seller}, 10, 'TRY', now())`).rejects.toThrow(/processor_operation_completed_final/)
    await expect(db.migrator`INSERT INTO market.processor_operation (kind, idempotency_key, processor, slice_id, payer_tenant_id, payee_tenant_id, amount, currency)
                             VALUES ('refund', ${`c4-${s.id}`}, 'iyzico', ${s.id}, ${s.buyer}, ${s.buyer}, 10, 'TRY')`).rejects.toThrow(/processor_operation_parties_differ/)
    await expect(db.migrator`INSERT INTO market.processor_operation (kind, idempotency_key, processor, slice_id, payer_tenant_id, payee_tenant_id, amount, currency)
                             VALUES ('release', ${`c5-${s.id}`}, 'iyzico', ${s.id}, ${s.buyer}, ${s.seller}, 10, 'TRY')`).rejects.toThrow(/processor_operation_release_names_settlement/)
    await expect(db.migrator`INSERT INTO market.processor_operation (kind, idempotency_key, processor, slice_id, payer_tenant_id, payee_tenant_id, amount, currency)
                             VALUES ('refund', ${`c6-${s.id}`}, 'iyzico', ${s.id}, ${s.buyer}, ${s.seller}, 0, 'TRY')`).rejects.toThrow(/processor_operation_amount/)
  })
})

describe('adoption — who a pre-Part-3 party is at the processor', () => {
  it('on the mock processor a typed card and a typed payout account become processor parties, adopted', async () => {
    const s = await slice()
    await db.migrator`INSERT INTO market.buyer_payment_method (tenant_id, processor_ref, brand, last4, verified_at, active)
                      VALUES (${s.buyer}, ${`pm_adopt_${s.buyer}`}, 'visa', '4242', '2026-09-01T00:00:00Z', true)`
    await db.migrator`INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction, added_at, verified_at)
                      VALUES (${s.seller}, ${`ba_adopt_${s.seller}`}, 'Seller', 'US', '2026-09-01T00:00:00Z', '2026-09-01T00:00:00Z')`
    const r = await m.withSession.withSession(staff(), async (tx) => ({
      payer: await m.processor.resolvePayer(tx, s.buyer, 'stripe', { mock: true }),
      payee: await m.processor.resolvePayee(tx, s.seller, 'stripe', { mock: true }),
    }))
    expect(r.payer.ok && r.payer.ref).toEqual({ processor: 'stripe', customerRef: m.processor.adoptedCustomerRef(s.buyer), methodRef: `pm_adopt_${s.buyer}` })
    expect(r.payee.ok && r.payee.ref).toEqual({ processor: 'stripe', accountRef: m.processor.adoptedAccountRef(s.seller) })
    expect(r.payee.ok && r.payee.payoutsEnabled).toBe(true)
    const parties = await db.migrator<{ tenant_id: string; origin: string; customer_ref: string | null; account_ref: string | null }[]>`
      SELECT tenant_id::text, origin, customer_ref, account_ref FROM market.processor_party WHERE tenant_id IN (${s.buyer}, ${s.seller}) ORDER BY customer_ref NULLS LAST`
    expect(parties.map((p) => p.origin)).toEqual(['adopted', 'adopted'])
    // Asked again: the same party, nothing new.
    await m.withSession.withSession(staff(), (tx) => m.processor.resolvePayer(tx, s.buyer, 'stripe', { mock: true }))
    const [n] = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM market.processor_party WHERE tenant_id = ${s.buyer}`
    expect(n.n).toBe(1)
  })

  it('a real processor never adopts: a tenant it has not onboarded is refused by name', async () => {
    const s = await slice()
    await db.migrator`INSERT INTO market.buyer_payment_method (tenant_id, processor_ref, brand, last4, verified_at, active)
                      VALUES (${s.buyer}, ${`pm_real_${s.buyer}`}, 'visa', '4242', '2026-09-01T00:00:00Z', true)`
    await db.migrator`INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction, added_at, verified_at)
                      VALUES (${s.seller}, ${`ba_real_${s.seller}`}, 'Seller', 'US', '2026-09-01T00:00:00Z', '2026-09-01T00:00:00Z')`
    const r = await m.withSession.withSession(staff(), async (tx) => ({
      payer: await m.processor.resolvePayer(tx, s.buyer, 'stripe', { mock: false }),
      payee: await m.processor.resolvePayee(tx, s.seller, 'stripe', { mock: false }),
    }))
    expect(r.payer).toEqual({ ok: false, code: 'payer_payment_method_missing' })
    expect(r.payee).toEqual({ ok: false, code: 'payee_account_missing' })
    const [n] = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM market.processor_party WHERE tenant_id IN (${s.buyer}, ${s.seller})`
    expect(n.n).toBe(0)
  })

  it('an onboarded party is used as the processor knows it', async () => {
    const s = await slice()
    await db.migrator`INSERT INTO market.buyer_payment_method (tenant_id, processor_ref, brand, last4, verified_at, active)
                      VALUES (${s.buyer}, ${`pm_on_${s.buyer}`}, 'visa', '4242', '2026-09-01T00:00:00Z', true)`
    await db.migrator`INSERT INTO market.processor_party (tenant_id, processor, customer_ref) VALUES (${s.buyer}, 'iyzico', 'cus_onboarded')`
    const r = await m.withSession.withSession(staff(), (tx) => m.processor.resolvePayer(tx, s.buyer, 'iyzico', { mock: false }))
    expect(r.ok && r.ref).toEqual({ processor: 'iyzico', customerRef: 'cus_onboarded', methodRef: `pm_on_${s.buyer}` })
  })
})

describe('callOperation — the processor is asked once per answer', () => {
  it('a collect is asked, answered and recorded; asking again asks nothing', async () => {
    const s = await slice()
    await db.migrator`INSERT INTO market.buyer_payment_method (tenant_id, processor_ref, brand, last4, verified_at, active)
                      VALUES (${s.buyer}, ${`pm_call_${s.buyer}`}, 'visa', '4242', '2026-09-01T00:00:00Z', true)`
    await db.migrator`INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction, added_at, verified_at)
                      VALUES (${s.seller}, ${`ba_call_${s.seller}`}, 'Seller', 'US', '2026-09-01T00:00:00Z', '2026-09-01T00:00:00Z')`
    const op = await m.withSession.withSession(staff(), async (tx) => {
      const payer = await m.processor.resolvePayer(tx, s.buyer, 'stripe', { mock: true })
      const payee = await m.processor.resolvePayee(tx, s.seller, 'stripe', { mock: true })
      if (!payer.ok || !payee.ok) throw new Error('unresolved')
      return m.processor.writeIntent(tx, {
        kind: 'collect', processor: 'stripe', sliceId: s.id, payerTenantId: s.buyer, payeeTenantId: s.seller, amount: '75', currency: 'USD',
        request: { payer: payer.ref, payee: payee.ref, ref: `slice:${s.id}`, adopt: [payer.adopt!, payee.adopt!] }, createdBy: null,
      })
    })
    const first = await m.processor.callOperation(op.id, { force: true })
    expect(first.state).toBe('succeeded')
    expect(first.op.processorRef).toBeTruthy()
    expect(first.op.attempts).toBe(1)
    const second = await m.processor.callOperation(op.id, { force: true })
    expect(second.state).toBe('answered')
    const payments = await db.migrator`SELECT 1 FROM mock.payment WHERE ref = ${`slice:${s.id}`}`
    expect(payments.length).toBe(1)
    // The mock processor now knows the adopted parties by the app's own references.
    const method = await db.migrator<{ customer_ref: string; state: string }[]>`SELECT customer_ref, state FROM mock.payment_method WHERE method_ref = ${`pm_call_${s.buyer}`}`
    expect(method[0]).toEqual({ customer_ref: m.processor.adoptedCustomerRef(s.buyer), state: 'verified' })
  })

  it('an intent the reconciler is not yet due to take is left alone (the grace for the request that wrote it)', async () => {
    const s = await slice()
    const op = await m.withSession.withSession(staff(), (tx) =>
      m.processor.writeIntent(tx, { kind: 'refund', processor: 'mock', sliceId: s.id, payerTenantId: s.buyer, payeeTenantId: s.seller, amount: '1', currency: 'USD', request: { paymentId: 'nope', reason: 'expired' }, createdBy: null }),
    )
    const r = await m.processor.callOperation(op.id)
    expect(r.state).toBe('answered')
    const [row] = await db.migrator<{ attempts: number; state: string }[]>`SELECT attempts, state FROM market.processor_operation WHERE id = ${op.id}`
    expect(row).toEqual({ attempts: 0, state: 'intent' })
  })
})

describe('grants (0610 §5, 0613 §3)', () => {
  it('app_staff writes, the regulator reads, a tenant session reads nothing', async () => {
    const t = await makeTenant(db)
    for (const table of ['market.processor_operation', 'market.processor_party', 'ops.processor_balance_tx', 'ops.vendor_cursor']) {
      await expect(db.as('app_tenant', { tenantId: t.id }, (tx) => tx.unsafe(`SELECT count(*) FROM ${table}`)), table).rejects.toThrow(/permission denied/)
      await expect(db.as('app_regulator', {}, (tx) => tx.unsafe(`SELECT count(*) FROM ${table}`)), table).resolves.toBeTruthy()
      await expect(db.as('app_regulator', {}, (tx) => tx.unsafe(`DELETE FROM ${table}`)), table).rejects.toThrow(/permission denied/)
    }
    await expect(db.as('app_staff', {}, (tx) => tx`INSERT INTO ops.vendor_cursor (vendor, stream) VALUES ('payments', 'grant-test')`)).resolves.toBeTruthy()
  })
})
