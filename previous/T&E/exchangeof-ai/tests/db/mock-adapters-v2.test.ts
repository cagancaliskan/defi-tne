/* Payments v2 and identity v2 on the mock vendors, against a real Postgres (Round 4 · Part 3 · Stage A, lane L1;
   migrations 1204 and 1205; adapters/mock/payments-v2.ts, kyb.ts, identity.ts, sanctions.ts).

   The claim is the same as tests/db/mock-adapters.test.ts's: DB-backed state machines with input-keyed outcomes — now
   in the shape a real processor and a real identity vendor answer: hosted pages, asynchronous cases, a payee whose
   payouts wait for its onboarding, a payment that waits for 3-D Secure. Plus the production guard: on a database where
   1201 already dropped the mock schema, 1204 and 1205 apply with `app.env = production` and leave no mock schema.

   Run through work/round4/dbtest.sh (one test:db at a time on this machine). */
import 'dotenv/config'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'

import { PaymentRequestRefusedError, PayoutRefusedError, UnknownCaseError } from '@/adapters/errors'
import { setMockSql } from '@/adapters/mock/db'
import { completeHosted } from '@/adapters/mock/hosted'
import { createMockLiveness } from '@/adapters/mock/identity'
import { createMockKyb } from '@/adapters/mock/kyb'
import { createMockPaymentsV2 } from '@/adapters/mock/payments-v2'
import { createMockSanctions } from '@/adapters/mock/sanctions'
import type { PayeeRef, PayerRef } from '@/adapters/types'
import { dec } from '@/domain/decimal'
import { FixedClock, setClockProvider } from '@/lib/clock'
import { testDatabase, type Sql } from '../helpers/db'

const EPOCH = '2026-09-14T09:00:00.000Z'
const P = 'l1v2test'
const TENANT = '00000000-0000-4000-8000-0000000a1b01'
const BUYER = '00000000-0000-4000-8000-0000000a1b02'

const db = testDatabase('mock-adapters-v2')
let sql: Sql

beforeAll(() => {
  sql = db.login
  setMockSql(sql as never)
  setClockProvider(() => new FixedClock(EPOCH))
})

describe('payments v2 — the payee', () => {
  const pay = createMockPaymentsV2()

  it('onboards on the processor\'s hosted page; payouts wait until the person finishes it', async () => {
    const r = await pay.onboardPayee({ tenantId: TENANT, processor: 'mock', country: 'us', returnUrl: 'http://localhost:3100/tr/back/payout-account', refreshUrl: 'http://localhost:3100/tr/go/payout-account', idempotencyKey: `${P}-payee-1` })
    expect(r.accountRef).toMatch(/^acct_/)
    expect(r.hostedUrl).toMatch(/^http:\/\/localhost:3100\/tr\/dev\/mock-hosted\/payout-account\?ref=acct_/)
    expect(r.expiresAt).toBe('2026-09-15T09:00:00.000Z')
    const again = await pay.onboardPayee({ tenantId: TENANT, processor: 'mock', country: 'US', returnUrl: '/en/back/payout-account', refreshUrl: '/en/go/payout-account', idempotencyKey: `${P}-payee-1` })
    expect(again.accountRef).toBe(r.accountRef)

    expect(await pay.payeeStatus(r.accountRef)).toEqual({ payoutsEnabled: false, requirementsDue: ['external_account', 'representative'], externalAccount: null })
    await completeHosted('payout-account', r.accountRef, { outcome: 'complete', holderName: 'Northwind Systems Inc', last4: '6789', country: 'US', bankName: 'Mock Bank' })
    const s = await pay.payeeStatus(r.accountRef)
    expect(s.payoutsEnabled).toBe(true)
    expect(s.requirementsDue).toEqual([])
    expect(s.externalAccount).toMatchObject({ last4: '6789', holderName: 'Northwind Systems Inc', country: 'US', bankName: 'Mock Bank' })
    // Finished: no hosted page is due any more.
    expect((await pay.onboardPayee({ tenantId: TENANT, processor: 'mock', country: 'US', returnUrl: '/en/back/payout-account', refreshUrl: '/en/go/payout-account', idempotencyKey: `${P}-payee-1` })).hostedUrl).toBeNull()
  })

  it('an unknown payee is refused by name', async () => {
    await expect(pay.payeeStatus('acct_nobody')).rejects.toBeInstanceOf(PaymentRequestRefusedError)
  })
})

describe('payments v2 — the payer, collect, release, refund, the ledger', () => {
  const pay = createMockPaymentsV2()
  let payee: PayeeRef
  let disabledPayee: PayeeRef

  async function method(last4: string, key: string): Promise<PayerRef> {
    const s = await pay.addPaymentMethod({ tenantId: BUYER, processor: 'mock', methods: ['card'], returnUrl: '/en/back/payment-method', cancelUrl: '/en/back/payment-method?outcome=cancel', idempotencyKey: key })
    expect(s.hostedUrl).toMatch(/^\/en\/dev\/mock-hosted\/payment-method\?ref=ss_/)
    expect((await pay.setupSessionStatus(s.sessionRef)).state).toBe('open')
    await completeHosted('payment-method', s.sessionRef, { outcome: 'complete', last4, kind: 'card' })
    const st = await pay.setupSessionStatus(s.sessionRef)
    expect(st.state).toBe('complete')
    return { processor: 'mock', customerRef: st.customerRef, methodRef: st.methodRef as string }
  }

  beforeAll(async () => {
    const a = await pay.onboardPayee({ tenantId: TENANT, processor: 'mock', country: 'US', returnUrl: '/en/back/payout-account', refreshUrl: '/en/go/payout-account', idempotencyKey: `${P}-payee-2` })
    await completeHosted('payout-account', a.accountRef, { outcome: 'complete' })
    payee = { processor: 'mock', accountRef: a.accountRef }
    const b = await pay.onboardPayee({ tenantId: TENANT, processor: 'mock', country: 'US', returnUrl: '/en/back/payout-account', refreshUrl: '/en/go/payout-account', idempotencyKey: `${P}-payee-3` })
    disabledPayee = { processor: 'mock', accountRef: b.accountRef }
  })

  it('a method added on the hosted page verifies unless it ends 0000 (round 3\'s rule, now the processor\'s answer)', async () => {
    const ok = await method('4242', `${P}-pm-ok`)
    expect(await pay.paymentMethodStatus(ok.methodRef)).toEqual({ state: 'verified', kind: 'card', brand: 'visa', last4: '4242' })
    const bad = await method('0000', `${P}-pm-bad`)
    expect((await pay.paymentMethodStatus(bad.methodRef)).state).toBe('failed')
    await expect(pay.collect({ idempotencyKey: `${P}-c-bad`, payer: bad, payee, amount: dec('10'), currency: 'USD', ref: `${P}:bad`, offSession: true })).rejects.toMatchObject({ code: 'method_not_verified' })
  })

  it('collects off-session, once per key', async () => {
    const payer = await method('4242', `${P}-pm-c`)
    const r = await pay.collect({ idempotencyKey: `${P}-c-1`, payer, payee, amount: dec('1250.50'), currency: 'USD', ref: `${P}:slice-1`, offSession: true })
    expect(r).toMatchObject({ state: 'collected', collectedAt: EPOCH })
    const again = await pay.collect({ idempotencyKey: `${P}-c-1`, payer, payee, amount: dec('1250.50'), currency: 'USD', ref: `${P}:slice-1`, offSession: true })
    expect(again).toEqual(r)
    const [row] = await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM mock.balance_tx WHERE ref = ${`${P}:slice-1`} AND kind = 'collect'`
    expect(row!.n).toBe(1)
  })

  it('3155 waits for 3-D Secure: pending → the payer\'s page → collected; failing it fails the payment', async () => {
    const payer = await method('3155', `${P}-pm-3ds`)
    const r = await pay.collect({ idempotencyKey: `${P}-c-3ds`, payer, payee, amount: dec('100'), currency: 'USD', ref: `${P}:3ds`, offSession: true })
    expect(r).toMatchObject({ state: 'pending', why: 'requires_action' })
    const paymentId = (r as { paymentId: string }).paymentId
    await expect(pay.release({ idempotencyKey: `${P}-rel-3ds`, paymentId, payee, amount: dec('100'), currency: 'USD', deadline: '2026-10-12T09:00:00Z' })).rejects.toMatchObject({ code: 'not_collected' })
    const link = await pay.actionLink({ paymentId, returnUrl: '/tr/back/payment-action' })
    expect(link.url).toMatch(/^\/tr\/dev\/mock-hosted\/payment-action\?ref=/)
    await completeHosted('payment-action', paymentId, { outcome: 'complete' })
    expect(await pay.paymentStatus(paymentId)).toMatchObject({ state: 'collected' })

    const r2 = await pay.collect({ idempotencyKey: `${P}-c-3ds-2`, payer, payee, amount: dec('100'), currency: 'USD', ref: `${P}:3ds-2`, offSession: true })
    await completeHosted('payment-action', (r2 as { paymentId: string }).paymentId, { outcome: 'fail' })
    expect(await pay.paymentStatus((r2 as { paymentId: string }).paymentId)).toEqual({ state: 'failed', code: 'authentication_required' })
  })

  it('9995 is insufficient funds, 0002 a decline — answered, not thrown', async () => {
    expect(await pay.collect({ idempotencyKey: `${P}-c-nsf`, payer: await method('9995', `${P}-pm-nsf`), payee, amount: dec('5'), currency: 'USD', ref: `${P}:nsf`, offSession: true })).toEqual({ state: 'failed', code: 'insufficient_funds' })
    expect(await pay.collect({ idempotencyKey: `${P}-c-dec`, payer: await method('0002', `${P}-pm-dec`), payee, amount: dec('5'), currency: 'USD', ref: `${P}:dec`, offSession: true })).toEqual({ state: 'failed', code: 'card_declined' })
  })

  it('release refuses a payee whose payouts are disabled and a passed deadline, releases once, and refunds within the payment', async () => {
    const payer = await method('4242', `${P}-pm-rel`)
    const r = await pay.collect({ idempotencyKey: `${P}-c-rel`, payer, payee, amount: dec('300'), currency: 'USD', ref: `${P}:rel`, offSession: true })
    const paymentId = (r as { paymentId: string }).paymentId
    await expect(pay.release({ idempotencyKey: `${P}-rel-x`, paymentId, payee: disabledPayee, amount: dec('300'), currency: 'USD', deadline: '2026-10-12T09:00:00Z' })).rejects.toMatchObject({ code: 'payee_payouts_disabled' })
    await expect(pay.release({ idempotencyKey: `${P}-rel-late`, paymentId, payee, amount: dec('300'), currency: 'USD', deadline: '2026-09-13T09:00:00Z' })).rejects.toBeInstanceOf(PayoutRefusedError)
    const rel = await pay.release({ idempotencyKey: `${P}-rel-1`, paymentId, payee, amount: dec('300'), currency: 'USD', deadline: '2026-10-12T09:00:00Z' })
    expect(rel).toMatchObject({ state: 'released', at: EPOCH })
    expect(await pay.release({ idempotencyKey: `${P}-rel-1`, paymentId, payee, amount: dec('300'), currency: 'USD', deadline: '2026-10-12T09:00:00Z' })).toEqual(rel)

    const other = await pay.collect({ idempotencyKey: `${P}-c-ref`, payer, payee, amount: dec('80'), currency: 'USD', ref: `${P}:ref`, offSession: true })
    const otherId = (other as { paymentId: string }).paymentId
    await expect(pay.refund({ idempotencyKey: `${P}-ref-big`, paymentId: otherId, amount: dec('81'), reason: 'refused' })).rejects.toMatchObject({ code: 'refund_exceeds_payment' })
    expect(await pay.refund({ idempotencyKey: `${P}-ref-1`, paymentId: otherId, amount: dec('30'), reason: 'refused' })).toMatchObject({ state: 'refunded' })
    await expect(pay.release({ idempotencyKey: `${P}-rel-ref`, paymentId: otherId, payee, amount: dec('80'), currency: 'USD', deadline: '2026-10-12T09:00:00Z' })).rejects.toMatchObject({ code: 'refunded' })
  })

  it('pages the ledger with a cursor and filters by the connected account', async () => {
    const from = '2026-09-01T00:00:00Z'
    const to = '2026-09-30T00:00:00Z'
    const all = await pay.balanceTransactions({ from, to, accountRef: payee.accountRef })
    expect(all.txns.length).toBeGreaterThanOrEqual(5)
    expect(all.txns.every((t) => t.accountRef === payee.accountRef)).toBe(true)
    expect(all.nextCursor).toBeNull()
    expect((await pay.balanceTransactions({ from, to, accountRef: 'acct_nobody' })).txns).toEqual([])
  })
})

describe('identity v2 — asynchronous when hosted, immediate otherwise', () => {
  const kyb = createMockKyb()
  const liveness = createMockLiveness()

  const entity = (name: string) => ({ legalName: name, registrationNumber: `${P}-${name}`, jurisdiction: 'US', registeredAddress: {}, officers: [{ name: 'Ada Officer', role: 'director' }] })

  it('a case opened without `hosted` is decided at once, as every journey expects', async () => {
    const { caseId, status } = await kyb.startCase(entity(`${P} Immediate Inc`), 'T1')
    expect(status).toBe('pending')
    expect((await kyb.poll(caseId)).status).toBe('cleared')
  })

  it('a hosted case waits for the person to finish the vendor\'s page, then carries the verdict decided at start', async () => {
    const ok = await kyb.startCase(entity(`${P} Hosted Inc`), 'T1', { hosted: true, externalRef: `${P}-check-1` })
    const bad = await kyb.startCase(entity(`${P} FAIL-KYB Hosted Inc`), 'T1', { hosted: true })
    expect((await kyb.poll(ok.caseId)).status).toBe('pending')
    const link = await kyb.hostedLink(ok.caseId, { locale: 'tr', ttlSec: 3600 })
    expect(link.url).toMatch(/^\/tr\/dev\/mock-hosted\/verify\?ref=.*&return=%2Ftr%2Fback%2Fverify/)
    expect(link.expiresAt).toBe('2026-09-14T10:00:00.000Z')
    await completeHosted('verify', ok.caseId, { outcome: 'cancel' })
    expect((await kyb.poll(ok.caseId)).status).toBe('pending')
    await completeHosted('verify', ok.caseId, { outcome: 'complete' })
    await completeHosted('verify', bad.caseId, { outcome: 'complete' })
    expect((await kyb.poll(ok.caseId)).status).toBe('cleared')
    expect((await kyb.poll(bad.caseId)).status).toBe('failed')
    const [row] = await sql<{ external_ref: string | null }[]>`SELECT external_ref FROM mock.kyb_case WHERE id = ${ok.caseId}`
    expect(row!.external_ref).toBe(`${P}-check-1`)
    await expect(kyb.hostedLink('00000000-0000-4000-8000-00000000dead', { locale: 'en', ttlSec: 60 })).rejects.toBeInstanceOf(UnknownCaseError)
  })

  it('a hosted video check is pending until finished; an immediate one is decided at once', async () => {
    const now = await liveness.start({ userId: `${P}-u1`, name: 'Dilek Yıldız', referenceCaseId: `${P}-c1` })
    expect(now.hostedUrl).toMatch(/\/dev\/mock-hosted\/liveness\?ref=/)
    expect((await liveness.result(now.sessionId)).status).toBe('passed')
    const later = await liveness.start({ userId: `${P}-u2`, name: 'FAIL-LIVENESS Tester', referenceCaseId: `${P}-c2` }, { hosted: true, locale: 'tr' })
    expect(later.hostedUrl).toMatch(/^\/tr\/dev\/mock-hosted\/liveness/)
    expect((await liveness.result(later.sessionId)).status).toBe('pending')
    await completeHosted('liveness', later.sessionId, { outcome: 'complete' })
    expect((await liveness.result(later.sessionId)).status).toBe('failed')
  })

  it('a screen answers pending for SCREEN-PENDING, and the next result completes it — hits included', async () => {
    const s = createMockSanctions()
    const subjects = [{ name: `SCREEN-PENDING ${P}`, country: 'TR' }, { name: 'SANCTIONED HOLDINGS LLC', country: 'RU' }]
    const first = await s.screen(subjects, { reason: 'onboarding' })
    expect(first.status).toBe('pending')
    const caseRef = (first as { caseRef: string }).caseRef
    expect(await s.screen(subjects)).toEqual(first)
    const done = await s.result(caseRef)
    expect(done.status).toBe('complete')
    const hits = (done as { hits: { result: string; matchScore: { toString(): string } }[] }).hits
    expect(hits.map((h) => h.result)).toEqual(['hit'])
    expect(hits[0]!.matchScore.toString()).toBe('1')
    expect(await s.result(caseRef)).toEqual(done)
    expect((await s.screen([{ name: 'Lakeshore Analytics Ltd', country: 'GB' }])).status).toBe('complete')
  })
})

describe('the production guard of 1204 and 1205', () => {
  const prod = testDatabase('mock-v2-production')
  const file = (n: string) => readFileSync(join(process.cwd(), 'db', 'migrations', n), 'utf8')

  it('applied with app.env = production after 1201 dropped the schema, both succeed and leave no mock schema', async () => {
    await prod.admin.unsafe('DROP SCHEMA IF EXISTS mock CASCADE')
    await prod.admin.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.env', 'production', true)")
      await tx.unsafe(file('1204_mock_payments_v2.sql'))
      await tx.unsafe(file('1205_mock_identity_async.sql'))
    })
    const [row] = await prod.admin<{ n: number }[]>`SELECT count(*)::int AS n FROM pg_namespace WHERE nspname = 'mock'`
    expect(row!.n).toBe(0)
  })

  it('applied again in dev, both are no-ops (idempotent)', async () => {
    await db.admin.unsafe(file('1204_mock_payments_v2.sql'))
    await db.admin.unsafe(file('1205_mock_identity_async.sql'))
    const [row] = await db.admin<{ n: number }[]>`SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'mock' AND table_name IN ('payee_account', 'payment_method', 'setup_session', 'sanctions_case')`
    expect(row!.n).toBe(4)
  })
})
