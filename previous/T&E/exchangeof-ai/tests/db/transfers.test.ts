/* P5-E · the transfer lifecycle against a real database, through the real operations.

   These tests do not insert a slice at `settled` and assert a CHECK — P1's tests already do
   that. They drive `createMatch → sendConsentRequest → recordProviderResponse (fundOnConsent)
   → recordExecution → settle → signSettledPrice → completeEvidencePack → enterPrint` and
   every exit through the same code the pages call, with the business clock moved the way
   `pnpm clock advance` moves it, and assert what the corpus promises:

     · 28 days (03 §5; Invariant 2): a payout attempted on day 29 is REFUSED, by name;
     · never netted (Invariant 2): payout_amount = |transfer_amount|, the fee is a separate
       invoice, a waived fee writes a waiver row with the would-have-been;
     · halts and reconciliation breaks block the payout (08 §11; Invariant 22);
     · `market.print()` refuses before the pack is complete (ADR-03) and accepts a negative
       print (20 §5);
     · exits: refused with no fee, failed_execution refunded and logged against the provider,
       expiry refunds, withdraw free at listed and costed after a match, no exit after
       executed; funding_pending and its retry (ADR-04); a double collect collects once.

   The application modules read DATABASE_URL at import, so the clone's URLs are installed in
   the environment BEFORE they are imported (dynamic imports in beforeAll). */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { testDatabase } from '../helpers/db'
import { addMember, makeCommitment, makeInstrumentRule, makeListing, makeTenant, makeUser, singletonTenant } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'
import { SystemClock } from '@/lib/clock'

/* The other areas' Server Actions (desk, buyer) are driven for real below: the only things
   faked are the request-scoped session (Better Auth reads request headers) and Next's
   cache revalidation, which has no request store outside a render. */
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

const LABEL = 'transfers'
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
  evidence: typeof import('@/lib/actions/transfers/core/evidence')
  exits: typeof import('@/lib/actions/transfers/core/exits')
  jobs: typeof import('@/lib/jobs/transfers')
  client: typeof import('@/lib/db/client')
  adapters: typeof import('@/adapters')
  mockDb: typeof import('@/adapters/mock/db')
  deskMatching: typeof import('@/lib/actions/desk/matching')
  deskConsents: typeof import('@/lib/actions/desk/consents')
  deskExecutions: typeof import('@/lib/actions/desk/executions')
  buyerRfq: typeof import('@/lib/actions/market-buyer/rfq')
  buyerBrowse: typeof import('@/lib/actions/market-buyer/browse')
  rfqJobs: typeof import('@/lib/jobs/rfq')
  reference: typeof import('@/lib/index/reference')
  deskMatchingQueries: typeof import('@/lib/queries/desk/matching')
  withSession: typeof import('@/lib/db/withSession')
  org: typeof import('@/lib/queries/transfers/org')
  slices: typeof import('@/lib/queries/transfers/slice')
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
    mockDb: await import('@/adapters/mock/db'),
    deskMatching: await import('@/lib/actions/desk/matching'),
    deskConsents: await import('@/lib/actions/desk/consents'),
    deskExecutions: await import('@/lib/actions/desk/executions'),
    buyerRfq: await import('@/lib/actions/market-buyer/rfq'),
    buyerBrowse: await import('@/lib/actions/market-buyer/browse'),
    rfqJobs: await import('@/lib/jobs/rfq'),
    reference: await import('@/lib/index/reference'),
    deskMatchingQueries: await import('@/lib/queries/desk/matching'),
    withSession: await import('@/lib/db/withSession'),
    org: await import('@/lib/queries/transfers/org'),
    slices: await import('@/lib/queries/transfers/slice'),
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

interface World {
  seller: string
  buyer: string
  provider: string
  sellerSigner: string
  buyerOfficer: string
  authorityUser: string
  engineer: string
  desk: string
  deskLead: string
  indexAdmin: string
  indexOrg: string
  staffOrg: string
  authority: string
  listing: string
  commitment: string
}

async function world(over: { floor?: string; ceiling?: string; pair?: 'US-US' | 'TR-TR'; transferBy?: string; buyerPayment?: boolean } = {}): Promise<World> {
  const tr = over.pair === 'TR-TR'
  const seller = await makeTenant(db, { kybTier: 'T2', jurisdiction: tr ? 'TR' : 'US', taxResidency: tr ? 'TR' : 'US' })
  const buyer = await makeTenant(db, { kybTier: 'T1', jurisdiction: tr ? 'TR' : 'GB', taxResidency: tr ? 'TR' : 'GB' })
  const provider = await makeTenant(db, { orgType: 'provider' })
  const staff = await singletonTenant(db, 'te_staff')
  const index = await singletonTenant(db, 'benchmark_admin')

  const sellerSigner = await makeUser(db)
  const buyerOfficer = await makeUser(db)
  const authorityUser = await makeUser(db)
  const engineer = await makeUser(db)
  const desk = await makeUser(db)
  const deskLead = await makeUser(db)
  const indexAdmin = await makeUser(db)
  await addMember(db, seller.id, sellerSigner, 'signing_officer')
  await addMember(db, buyer.id, buyerOfficer, 'buyer_officer')
  await addMember(db, provider.id, authorityUser, 'account_owner')
  await addMember(db, provider.id, engineer, 'provider_engineer')
  await addMember(db, staff.id, desk, 'desk')
  await addMember(db, staff.id, deskLead, 'desk_lead')
  await addMember(db, index.id, indexAdmin, 'index_admin')

  await db.migrator`INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction, added_at, verified_at)
                    VALUES (${seller.id}, ${`acct_${seller.slug}`}, 'Seller', ${tr ? 'TR' : 'US'}, '2026-09-01T00:00:00Z', '2026-09-01T00:00:00Z')`
  await db.migrator`INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction, added_at, verified_at)
                    VALUES (${buyer.id}, ${`acct_${buyer.slug}`}, 'Buyer', ${tr ? 'TR' : 'GB'}, '2026-09-01T00:00:00Z', '2026-09-01T00:00:00Z')`
  if (over.buyerPayment !== false) {
    await db.migrator`INSERT INTO market.buyer_payment_method (tenant_id, processor_ref, brand, last4, verified_at, active)
                      VALUES (${buyer.id}, ${`pm_${buyer.slug}`}, 'visa', '4242', '2026-09-01T00:00:00Z', true)`
  }
  await db.migrator`INSERT INTO core.acknowledgement (tenant_id, kind, version, signed_by) VALUES (${buyer.id}, 'mirror_intermediation_ban', 'v1', ${buyerOfficer})`
  await db.migrator`INSERT INTO register.provider_account (tenant_id, provider, external_account_id, display_name, adapter)
                    VALUES (${buyer.id}, 'azure_foundry', ${`sub-${buyer.slug}`}, 'Buyer Azure', 'azure_cm_export')`

  const commitment = await makeCommitment(db, seller.id)
  const rule = await makeInstrumentRule(db)
  const listing = await makeListing(db, seller.id, commitment, rule, {
    state: 'listed',
    corridorFloor: over.floor ?? '10.0000000000',
    corridorCeiling: over.ceiling ?? '120.0000000000',
    settlementCurrency: tr ? 'TRY' : 'USD',
    jurisdictionPair: tr ? 'TR-TR' : 'US-GB',
    book: tr ? 'try_domestic' : 'usd_cross_border',
    transferBy: over.transferBy ?? '2027-03-31',
  })
  const [authority] = await db.migrator<{ id: string }[]>`
    INSERT INTO market.consent_authority (provider, instrument, provider_tenant_id, person_name, email, channel_established_independently, verified_at, provider_user_id, active)
    VALUES ('azure_foundry', 'azure_ptu', ${provider.id}, 'Authority', 'authority@example.com', true, '2026-01-01T00:00:00Z', ${authorityUser}, true)
    RETURNING id`
  const a = await m.adapters.adapters()
  await a.attestation.arm({ commitmentRef: commitment, instrument: 'azure_ptu', remaining: '1000.000000', remainingUnit: 'PTU-month' })

  return {
    seller: seller.id, buyer: buyer.id, provider: provider.id, sellerSigner, buyerOfficer, authorityUser, engineer, desk, deskLead,
    indexAdmin, indexOrg: index.id, staffOrg: staff.id, authority: authority.id, listing, commitment,
  }
}

const deskActor = (w: World) => ({ userId: w.desk, role: 'desk' as const, tenantId: w.staffOrg, orgType: 'te_staff' as const, idempotencyKey: key('desk') })
const leadActor = (w: World) => ({ userId: w.deskLead, role: 'desk_lead' as const, tenantId: w.staffOrg, orgType: 'te_staff' as const, idempotencyKey: key('lead') })
const authorityActor = (w: World, k = key('auth')) => ({ userId: w.authorityUser, role: 'account_owner' as const, tenantId: w.provider, orgType: 'provider' as const, idempotencyKey: k })
const engineerActor = (w: World) => ({ userId: w.engineer, role: 'provider_engineer' as const, tenantId: w.provider, orgType: 'provider' as const, idempotencyKey: key('eng') })
const indexActor = (w: World) => ({ userId: w.indexAdmin, role: 'index_admin' as const, tenantId: w.indexOrg, orgType: 'benchmark_admin' as const, idempotencyKey: key('idx') })

function expectOk<T>(s: { status: string; code?: string; detail?: string }): asserts s is { status: 'ok'; code: string; data: T } {
  if (s.status !== 'ok') throw new Error(`expected ok, got ${JSON.stringify(s)}`)
}

async function matched(w: World, price = '60.0000000000') {
  const r = await m.match.createMatch({ listingId: w.listing, buyerTenantId: w.buyer, pricePerUnit: price, priceMode: 'desk' }, deskActor(w))
  expectOk<{ sliceId: string }>(r)
  return (r.data as { sliceId: string }).sliceId
}

async function consented(w: World, price?: string) {
  const slice = await matched(w, price)
  expectOk(await m.consent.sendConsentRequest({ sliceId: slice, authorityId: w.authority }, deskActor(w)))
  expectOk(await m.consent.recordProviderResponse({ sliceId: slice, outcome: 'consented' }, authorityActor(w)))
  return slice
}

async function executed(w: World, price?: string) {
  const slice = await consented(w, price)
  // Invariant 3 is strict (consented_at < executed_at): the provider acts on a later day.
  await advanceDays(1)
  expectOk(
    await m.execution.recordExecution(
      { sliceId: slice, opProvisioned: true, opBillingReattributed: true, opObligationNetted: true, buyerProviderTenantRef: 'azure/sub-buyer' },
      engineerActor(w),
    ),
  )
  return slice
}

const stateOf = async (slice: string) => (await db.migrator<{ state: string }[]>`SELECT state::text AS state FROM market.slice WHERE id = ${slice}`)[0].state

describe('the happy path, match to print', () => {
  it('collects on consent, pays out whole after +27 days, invoices the fee separately, packs, prints', async () => {
    const w = await world()
    const slice = await consented(w)
    expect(await stateOf(slice)).toBe('consented')
    const [st] = await db.migrator<{ transfer_amount: string; funds_collected_at: Date; payer: string }[]>`
      SELECT transfer_amount::text, funds_collected_at, payer_tenant_id AS payer FROM market.settlement WHERE slice_id = ${slice}`
    expect(st.transfer_amount).toBe('6000.000000')
    expect(st.payer).toBe(w.buyer)

    await advanceDays(4)
    expectOk(
      await m.execution.recordExecution(
        { sliceId: slice, opProvisioned: true, opBillingReattributed: true, opObligationNetted: true, buyerProviderTenantRef: 'azure/sub-buyer' },
        engineerActor(w),
      ),
    )
    await advanceDays(23) // day 27 after collection
    const settled = await m.settlement.settle({ sliceId: slice }, deskActor(w))
    expectOk(settled)
    const [paid] = await db.migrator<{ payout_amount: string; transfer_amount: string }[]>`
      SELECT payout_amount::text, transfer_amount::text FROM market.settlement WHERE slice_id = ${slice}`
    expect(paid.payout_amount).toBe('6000.000000')

    const balances = await db.migrator<{ type: string; net: string }[]>`
      SELECT a.account_type::text AS type, (sum(l.debit) - sum(l.credit))::text AS net
        FROM ledger.journal_line l JOIN ledger.account a ON a.id = l.account_id
        JOIN ledger.journal_entry e ON e.id = l.entry_id WHERE e.external_ref = ${slice} GROUP BY 1`
    for (const b of balances) expect(b.net).toBe('0.000000')

    expectOk(await m.evidence.signSettledPrice({ sliceId: slice }, { userId: w.sellerSigner, role: 'signing_officer', tenantId: w.seller, orgType: 'customer', idempotencyKey: key('s') }))
    expectOk(await m.evidence.signSettledPrice({ sliceId: slice }, { userId: w.buyerOfficer, role: 'buyer_officer', tenantId: w.buyer, orgType: 'customer', idempotencyKey: key('b') }))
    const pack = await m.evidence.completeEvidencePack({ sliceId: slice }, leadActor(w))
    expectOk(pack)

    const printed = await m.evidence.enterPrint({ sliceId: slice }, indexActor(w))
    expectOk(printed)
    expect(await stateOf(slice)).toBe('printed')
    const [ref] = await db.migrator<{ basis: string; is_print: boolean; rate: string }[]>`
      SELECT basis::text, is_print, rate::text FROM index.market_reference WHERE slice_id = ${slice}`
    expect(ref.basis).toBe('desk_brokered')
    expect(ref.is_print).toBe(true)
  })

  it('a double collect collects once (Invariant 23)', async () => {
    const w = await world()
    const slice = await matched(w)
    expectOk(await m.consent.sendConsentRequest({ sliceId: slice, authorityId: w.authority }, deskActor(w)))
    const k = key('double')
    const first = await m.consent.recordProviderResponse({ sliceId: slice, outcome: 'consented' }, authorityActor(w, k))
    const second = await m.consent.recordProviderResponse({ sliceId: slice, outcome: 'consented' }, authorityActor(w, k))
    expect(second.status).toBe('ok')
    expect(second.status === 'ok' && second.data).toEqual(first.status === 'ok' && first.data)
    const events = await db.migrator`SELECT 1 FROM market.payment_event pe JOIN market.settlement st ON st.id = pe.settlement_id WHERE st.slice_id = ${slice} AND pe.kind = 'collect'`
    expect(events.length).toBe(1)
    const payments = await db.migrator`SELECT 1 FROM mock.payment WHERE ref = ${`slice:${slice}`}`
    expect(payments.length).toBe(1)
  })
})

describe('the 28-day promise and what blocks a payout', () => {
  it('refuses a payout on day 29, by name', async () => {
    const w = await world()
    const slice = await executed(w)
    await advanceDays(29)
    const r = await m.settlement.settle({ sliceId: slice }, deskActor(w))
    expect(r.status).toBe('refused')
    expect(r.status === 'refused' && r.code).toBe('payout_past_deadline')
    expect(await stateOf(slice)).toBe('executed')
  })

  it('refuses while a settlement-run halt is open', async () => {
    const w = await world()
    const slice = await executed(w)
    await db.migrator`INSERT INTO ops.halt (scope, halted_by, trigger) VALUES ('settlement_run', ${w.desk}, 'test')`
    try {
      const r = await m.settlement.settle({ sliceId: slice }, deskActor(w))
      expect(r.status === 'refused' && r.code).toBe('halt_open')
    } finally {
      await db.migrator`DELETE FROM ops.halt WHERE trigger = 'test'`
    }
  })

  it('refuses while an unresolved reconciliation break blocks the buyer', async () => {
    const w = await world()
    const slice = await executed(w)
    await db.migrator`INSERT INTO ops.reconciliation_run (kind, status, blocks_counterparty_tenant_id, break_count, max_break_abs, sev)
                      VALUES ('ledger_processor', 'breaks_open', ${w.buyer}, 1, 5, 2)`
    const r = await m.settlement.settle({ sliceId: slice }, deskActor(w))
    expect(r.status === 'refused' && r.code).toBe('recon_break_open')
  })

  it('pays the whole transfer amount even when a fee is due — never netted', async () => {
    // Use up the three launch waivers first, so this trade carries a real fee.
    const w0 = await world()
    await db.migrator`
      INSERT INTO market.fee_waiver (fee_assessment_id, reason, would_have_been, currency, approved_by)
      SELECT fa.id, 'launch_first_three', 1, 'USD', ${w0.deskLead}
        FROM market.fee_assessment fa
       WHERE NOT EXISTS (SELECT 1 FROM market.fee_waiver fw WHERE fw.fee_assessment_id = fa.id)
       LIMIT greatest(0, 3 - (SELECT count(*) FROM market.fee_waiver))`
    const slice = await executed(w0)
    await advanceDays(3)
    expectOk(await m.settlement.settle({ sliceId: slice }, deskActor(w0)))
    const [row] = await db.migrator<{ payout_amount: string; transfer_amount: string; seller_fee: string; waived: boolean }[]>`
      SELECT st.payout_amount::text, st.transfer_amount::text, fa.seller_fee::text, fa.waived
        FROM market.settlement st JOIN market.fee_assessment fa ON fa.slice_id = st.slice_id WHERE st.slice_id = ${slice}`
    expect(row.waived).toBe(false)
    expect(row.seller_fee).toBe('1200.000000') // 10% × 100 units × 120 committed rate [EST fee]
    expect(row.payout_amount).toBe(row.transfer_amount)
    const invoices = await db.migrator<{ side: string; amount: string }[]>`
      SELECT fi.side, fi.amount::text FROM market.fee_invoice fi JOIN market.fee_assessment fa ON fa.id = fi.fee_assessment_id WHERE fa.slice_id = ${slice}`
    expect(invoices).toEqual([{ side: 'seller', amount: '1200.000000' }])
    const waivers = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM market.fee_waiver`
    expect(waivers[0].n).toBe(3)
  })
})

describe('the print (ADR-03)', () => {
  it('refuses before the evidence pack is complete', async () => {
    const w = await world()
    const slice = await executed(w)
    await advanceDays(2)
    expectOk(await m.settlement.settle({ sliceId: slice }, deskActor(w)))
    const r = await m.evidence.enterPrint({ sliceId: slice }, indexActor(w))
    expect(r.status === 'refused' && r.code).toBe('evidence_pack_incomplete')
    expect(await stateOf(slice)).toBe('settled')
  })

  it('accepts a negative print — the seller paying to exit is a real price (20 §5)', async () => {
    const w = await world({ floor: '-50.0000000000', ceiling: '120.0000000000' })
    // Round 4 · Part 3 (lane L3a): a negative price is paid by the SELLER, from its own payment method — refused at the
    // match without one (tests/db/transfers-money.test.ts).
    await db.migrator`INSERT INTO market.buyer_payment_method (tenant_id, processor_ref, brand, last4, verified_at, active)
                      VALUES (${w.seller}, ${`pm_seller_${w.seller.slice(0, 8)}`}, 'visa', '4242', '2026-09-01T00:00:00Z', true)`
    const slice = await executed(w, '-5.0000000000')
    const [st] = await db.migrator<{ payer: string; transfer_amount: string }[]>`SELECT payer_tenant_id AS payer, transfer_amount::text FROM market.settlement WHERE slice_id = ${slice}`
    expect(st.payer).toBe(w.seller)
    expect(st.transfer_amount).toBe('-500.000000')
    await advanceDays(2)
    expectOk(await m.settlement.settle({ sliceId: slice }, deskActor(w)))
    expectOk(await m.evidence.signSettledPrice({ sliceId: slice }, { userId: w.sellerSigner, role: 'signing_officer', tenantId: w.seller, orgType: 'customer', idempotencyKey: key('s') }))
    expectOk(await m.evidence.signSettledPrice({ sliceId: slice }, { userId: w.buyerOfficer, role: 'buyer_officer', tenantId: w.buyer, orgType: 'customer', idempotencyKey: key('b') }))
    expectOk(await m.evidence.completeEvidencePack({ sliceId: slice }, leadActor(w)))
    expectOk(await m.evidence.enterPrint({ sliceId: slice }, indexActor(w)))
    const [ref] = await db.migrator<{ rate: string }[]>`SELECT rate::text FROM index.market_reference WHERE slice_id = ${slice}`
    expect(ref.rate.startsWith('-')).toBe(true)
  })
})

describe('exits (20 §3)', () => {
  it('a written refusal ends the slice with no fee and nothing collected', async () => {
    const w = await world()
    const slice = await matched(w)
    expectOk(await m.consent.sendConsentRequest({ sliceId: slice, authorityId: w.authority }, deskActor(w)))
    expectOk(await m.consent.recordProviderResponse({ sliceId: slice, outcome: 'refused', reason: 'class not transferable' }, authorityActor(w)))
    expect(await stateOf(slice)).toBe('refused')
    const [fa] = await db.migrator<{ status: string }[]>`SELECT status FROM market.fee_assessment WHERE slice_id = ${slice}`
    expect(fa.status).toBe('void_refused')
    expect((await db.migrator`SELECT 1 FROM market.settlement WHERE slice_id = ${slice}`).length).toBe(0)
  })

  it('failed_execution after ten business days is refunded in full and logged against the provider', async () => {
    const w = await world()
    const slice = await consented(w)
    await advanceDays(16)
    const job = await m.jobs.executionWindow()
    expect(job.changed).toBeGreaterThanOrEqual(1)
    expect(await stateOf(slice)).toBe('refunded')
    const [st] = await db.migrator<{ state: string; refunded_at: Date | null }[]>`SELECT state::text, refunded_at FROM market.settlement WHERE slice_id = ${slice}`
    expect(st.state).toBe('refunded')
    const breach = await db.migrator`SELECT 1 FROM market.sla_breach b JOIN market.consent_request cr ON cr.id = b.subject_ref WHERE cr.slice_id = ${slice} AND b.sla = 'execution_10bd'`
    expect(breach.length).toBe(1)
    const reversal = await db.migrator`SELECT 1 FROM ledger.journal_entry WHERE external_ref = ${slice} AND reverses_entry_id IS NOT NULL`
    expect(reversal.length).toBe(1)
    // Debt #39: the org read names the refund's kind and reason, from its own payment event.
    const seller = await m.org.orgSettlements({ tenantId: w.seller, userId: w.sellerSigner, orgType: 'customer', role: 'signing_officer' })
    const lines = seller!.journal.filter((j) => j.sliceId === slice)
    expect(lines.map((j) => j.entryKind).sort()).toEqual(['collect', 'refund'])
    expect(lines.find((j) => j.entryKind === 'refund')).toMatchObject({ reversal: true, refundReason: 'failed_execution' })
    expect(lines.find((j) => j.entryKind === 'collect')).toMatchObject({ reversal: false, refundReason: null })
  })

  it('expiry past transfer_by refunds what was collected', async () => {
    const w = await world({ transferBy: '2026-09-20' })
    const slice = await consented(w)
    await advanceDays(8)
    await m.jobs.transferByExpiry()
    expect(await stateOf(slice)).toBe('expired')
    const [st] = await db.migrator<{ state: string }[]>`SELECT state::text FROM market.settlement WHERE slice_id = ${slice}`
    expect(st.state).toBe('refunded')
    // Debt #39: the collection and its reversing refund, each named by its kind; the refund's
    // reason is its payment event's, and the collection carries none.
    const seller = await m.org.orgSettlements({ tenantId: w.seller, userId: w.sellerSigner, orgType: 'customer', role: 'signing_officer' })
    const lines = seller!.journal.filter((j) => j.sliceId === slice)
    expect(lines.map((j) => j.entryKind).sort()).toEqual(['collect', 'refund'])
    expect(lines.find((j) => j.entryKind === 'refund')).toMatchObject({ reversal: true, refundReason: 'expired' })
    expect(lines.find((j) => j.entryKind === 'collect')).toMatchObject({ refundReason: null })
  })

  it('withdrawing a listed listing is free; withdrawing after a match costs the buyer’s documented costs', async () => {
    const w1 = await world()
    expectOk(await m.exits.withdrawListing({ listingId: w1.listing }, deskActor(w1)))

    const w2 = await world()
    const slice = await matched(w2)
    const r = await m.exits.withdrawSlice({ sliceId: slice }, deskActor(w2))
    expectOk(r)
    expect(await stateOf(slice)).toBe('withdrawn')
    const [mm] = await db.migrator<{ costs: string }[]>`SELECT buyer_documented_costs::text AS costs FROM market.match WHERE slice_id = ${slice}`
    expect(mm.costs).toBe('500.000000')
  })

  it('there is no exit after executed', async () => {
    const w = await world()
    const slice = await executed(w)
    const r = await m.exits.withdrawSlice({ sliceId: slice }, deskActor(w))
    expect(r.status === 'refused' && r.code).toBe('no_exit_after_executed')
  })

  it('a failed collection leaves funding_pending, and the retry completes the consent (ADR-04)', async () => {
    const w = await world({ buyerPayment: false })
    // eligibility needs a verified method at match; deactivate it before consent
    await db.migrator`INSERT INTO market.buyer_payment_method (tenant_id, processor_ref, verified_at, active) VALUES (${w.buyer}, 'pm_later', '2026-09-01T00:00:00Z', true)`
    const slice = await matched(w)
    expectOk(await m.consent.sendConsentRequest({ sliceId: slice, authorityId: w.authority }, deskActor(w)))
    await db.migrator`UPDATE market.buyer_payment_method SET active = false WHERE tenant_id = ${w.buyer}`
    const r = await m.consent.recordProviderResponse({ sliceId: slice, outcome: 'consented' }, authorityActor(w))
    expect(r.status === 'ok' && r.code).toBe('funding_pending')
    expect(await stateOf(slice)).toBe('consent_requested')
    await db.migrator`UPDATE market.buyer_payment_method SET active = true WHERE tenant_id = ${w.buyer}`
    const retry = await m.consent.retryFunding({ sliceId: slice }, { userId: w.buyerOfficer, role: 'buyer_officer', tenantId: w.buyer, orgType: 'customer', idempotencyKey: key('retry') })
    expectOk(retry)
    expect(await stateOf(slice)).toBe('consented')
  })
})

describe('guards and refusals', () => {
  it('a match outside the corridor is refused with its reason', async () => {
    const w = await world()
    const r = await m.match.createMatch({ listingId: w.listing, buyerTenantId: w.buyer, pricePerUnit: '500', priceMode: 'desk' }, deskActor(w))
    expect(r.status === 'refused' && r.code).toBe('price_outside_corridor')
  })

  it('only the authority on the register consents', async () => {
    const w = await world()
    const slice = await matched(w)
    expectOk(await m.consent.sendConsentRequest({ sliceId: slice, authorityId: w.authority }, deskActor(w)))
    const r = await m.consent.recordProviderResponse({ sliceId: slice, outcome: 'consented' }, { ...engineerActor(w), role: 'account_owner' })
    expect(r.status === 'refused' && r.code).toBe('actor_not_authority')
  })

  it('a provider share on a consented instrument is refused by the fee trigger (19 §4 rung 5)', async () => {
    const w = await world()
    const slice = await matched(w)
    await expect(db.migrator`UPDATE market.fee_assessment SET seller_fee = 100, provider_share = 10 WHERE slice_id = ${slice}`).rejects.toThrow(/provider_share_not_native/)
  })

  // Round 4 · Part 3 (lane L10): the third leg is no longer a copy of the transfer amount to tamper with; a money break
  // is the processor cache disagreeing with the ledger (the obligation leg is tests/db/provider-billing-observation.test.ts).
  async function tamperCache(slice: string) {
    await m.jobs.recon() // brings the processor cache up to date first
    await db.migrator`INSERT INTO ops.processor_balance_tx (processor, txn_ref, kind, amount, currency, at, ref, slice_id)
                      VALUES ('mock', ${`tamper-${slice}`}, 'collect', 1, 'USD', now(), ${`slice:${slice}`}, ${slice})`
  }

  it('the reconciliation opens a Sev-2 break and blocks the counterparty', async () => {
    const w = await world()
    const slice = await executed(w)
    await tamperCache(slice)
    await m.jobs.recon()
    const runs = await db.migrator<{ sev: number }[]>`SELECT sev FROM ops.reconciliation_run WHERE status = 'breaks_open' AND blocks_counterparty_tenant_id = ${w.buyer}`
    expect(runs.length).toBe(1)
    expect(runs[0].sev).toBe(2)
    const alert = await db.migrator`SELECT 1 FROM ops.internal_alert WHERE subject_ref = ${`tenant:${w.buyer}`}`
    expect(alert.length).toBe(1)
  })

  /* `/desk/reconciliation` read `ops.reconciliation_run` through whatever session arrived.
     The table is granted to app_staff and app_regulator only (0012_grants.sql) and REVOKEd
     from app_tenant (0020_tenant_read_perimeter.sql §(c)), so a customer walking onto the
     page — the en smoke sweep did — got Postgres 42501 and the page 500'd instead of
     refusing. The grant is unchanged; the query now asks the reader first. */
  it('a customer reading the reconciliation runs gets nothing, not a permission error (42501)', async () => {
    const w = await world()
    const slice = await executed(w)
    await tamperCache(slice)
    await m.jobs.recon()

    const staff = await m.slices.reconciliationRuns({ tenantId: null, userId: w.desk, orgType: 'te_staff', role: 'desk' })
    expect(staff.some((r) => r.status === 'breaks_open' && r.counterparty === w.buyer)).toBe(true)

    for (const ctx of [
      { tenantId: w.buyer, userId: w.buyerOfficer, orgType: 'customer' as const, role: 'buyer_officer' },
      { tenantId: w.provider, userId: w.engineer, orgType: 'provider' as const, role: 'account_owner' },
      { tenantId: w.indexOrg, userId: w.indexAdmin, orgType: 'benchmark_admin' as const, role: 'index_admin' },
    ]) {
      await expect(m.slices.reconciliationRuns(ctx)).resolves.toEqual([])
    }

    // …and the grant that makes this necessary is still in force (0020 §(c)).
    await expect(
      db.as('app_tenant', { tenantId: w.buyer, userId: w.buyerOfficer, roleSlug: 'buyer_officer' }, (tx) =>
        tx`SELECT count(*) FROM ops.reconciliation_run`),
    ).rejects.toThrow(/permission denied/)
  })

  it('evidence documents are real core.document rows with a sha256', async () => {
    const w = await world()
    const slice = await consented(w)
    const [doc] = await db.migrator<{ sha256: string }[]>`
      SELECT d.sha256 FROM market.consent_instrument ci JOIN core.document d ON d.id = ci.document_id WHERE ci.slice_id = ${slice}`
    expect(doc.sha256).toMatch(/^[0-9a-f]{64}$/)
  })
})

/* ── WAVE3-FIX: every other area's match / consent / execution goes through the core ─────── */

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.set(k, v)
  return f
}

function staffSession(w: World, role: 'desk' | 'desk_lead' = 'desk') {
  return {
    sessionId: `s-${role}`, userId: role === 'desk' ? w.desk : w.deskLead, name: role, email: `${role}@example.com`, status: 'active', locale: 'en',
    organizationId: w.staffOrg, organizationName: 'T&E', role, orgType: 'te_staff', kybTier: 'T0', memberships: [], impersonatedBy: null, ip: null,
    // SECURITY-R2 SEC2-025 (L6): the desk's consent, execution and deal acts ask for a step-up
    // confirmed in the last ten minutes, read on the wall clock (lib/auth/step-up.ts `wallClock`).
    stepUpAt: new SystemClock().now().toISOString(),
  }
}

function buyerSession(w: World, kybTier = 'T1') {
  return {
    sessionId: 's-buyer', userId: w.buyerOfficer, name: 'buyer', email: 'buyer@example.com', status: 'active', locale: 'en',
    organizationId: w.buyer, organizationName: 'Buyer', role: 'buyer_officer', orgType: 'customer', kybTier, memberships: [], impersonatedBy: null, ip: null,
  }
}

const IDLE = { status: 'idle' } as const

describe('desk doors (P5-B#1–#4, P5-B-DE1, P5-E#4, P5-E-DE3)', () => {
  it('a slice matched from /desk/matching is assessed, consented and funded from /desk/consents, executed from /desk/executions, settled and printed', async () => {
    const w = await world()
    sessionState.current = staffSession(w)
    // The client posts a spoofed `uboOverlap` and decimal strings; the door strips the one
    // and passes the others to createMatch untouched.
    const matched = await m.deskMatching.createMatchAction(IDLE, form({
      idempotencyKey: key('desk-match'), listingId: w.listing, buyerTenantId: w.buyer, units: '100', pricePerUnit: '60.0000000000', uboOverlap: 'true',
    }))
    expect(matched.status).toBe('ok')
    const slice = (matched as { ref: string }).ref
    expect(await stateOf(slice)).toBe('matched')
    const [mm] = await db.migrator<{ ubo_overlap: boolean; price: string }[]>`SELECT ubo_overlap, price_per_unit::text AS price FROM market.match WHERE slice_id = ${slice}`
    expect(mm.ubo_overlap).toBe(false) // recomputed, not the posted 'true'
    expect(mm.price).toBe('60.0000000000')
    const fa = await db.migrator`SELECT 1 FROM market.fee_assessment WHERE slice_id = ${slice}`
    expect(fa.length).toBe(1) // the row g_settled needs (P5-B#1)

    const sent = await m.deskConsents.sendConsentRequestAction(IDLE, form({ idempotencyKey: key('desk-send'), sliceId: slice, listingId: w.listing, authorityId: w.authority, channel: 'email' }))
    expect(sent.status).toBe('ok')
    expect(await stateOf(slice)).toBe('consent_requested')
    const [cr] = await db.migrator<{ id: string; letter: string | null; schedule: string | null }[]>`
      SELECT id, letter_document_id AS letter, slice_schedule_document_id AS schedule FROM market.consent_request WHERE slice_id = ${slice}`
    expect(cr.letter).not.toBeNull()
    expect(cr.schedule).not.toBeNull()

    // SECURITY-R1 SEC-006: the consent the desk records carries the provider's written
    // document, and it is recorded by a second person — never the one who sent the request.
    const answer = (fields: Record<string, string>, withDocument: boolean) => {
      const f = form(fields)
      if (withDocument) f.set('providerDocument', new File([new TextEncoder().encode('%PDF-1.4 provider consent, letter ref 42')], 'consent.pdf', { type: 'application/pdf' }))
      return m.deskConsents.recordConsentResponseAction(IDLE, f)
    }
    const fields = { consentRequestId: cr.id, outcome: 'accepted', responseText: 'Consent granted in writing, letter ref 42.' }
    const sender = await answer({ idempotencyKey: key('desk-answer-self'), ...fields }, true)
    expect(sender).toMatchObject({ status: 'refused', code: 'second_person_required' })
    sessionState.current = staffSession(w, 'desk_lead')
    const undocumented = await answer({ idempotencyKey: key('desk-answer-bare'), ...fields }, false)
    expect(undocumented).toMatchObject({ status: 'refused', code: 'consent_needs_document' })
    const answered = await answer({ idempotencyKey: key('desk-answer'), ...fields }, true)
    expect(answered).toMatchObject({ status: 'ok', code: 'consented' })
    expect(await stateOf(slice)).toBe('consented')
    const [st] = await db.migrator<{ transfer_amount: string; funds_collected_at: Date | null }[]>`SELECT transfer_amount::text, funds_collected_at FROM market.settlement WHERE slice_id = ${slice}`
    expect(st.transfer_amount).toBe('6000.000000')
    expect(st.funds_collected_at).not.toBeNull()
    const [pe] = await db.migrator<{ raw: { triggered_by: string } }[]>`SELECT pe.raw FROM market.payment_event pe JOIN market.settlement s ON s.id = pe.settlement_id WHERE s.slice_id = ${slice} AND pe.kind = 'collect'`
    expect(pe.raw.triggered_by).toBe(`user:${w.deskLead}`)

    // The execution is confirmed by someone other than the consent's recorder.
    sessionState.current = staffSession(w)
    await advanceDays(2)
    const incomplete = await m.deskExecutions.recordExecutionAction(IDLE, form({ idempotencyKey: key('desk-exec-1'), sliceId: slice, opProvisioned: 'true', buyerProviderTenantRef: 'azure/sub-buyer' }))
    expect(incomplete).toMatchObject({ status: 'refused', code: 'execution_three_operations' })
    const executed = await m.deskExecutions.recordExecutionAction(IDLE, form({
      idempotencyKey: key('desk-exec-2'), sliceId: slice, opProvisioned: 'true', opBillingReattributed: 'true', opObligationNetted: 'true', buyerProviderTenantRef: 'azure/sub-buyer',
      // The provider's statement, entered by the desk on its behalf (lane L10, 0612).
      statementAmount: '12000', statementUnits: '100',
    }))
    expect(executed.status).toBe('ok')
    expect(await stateOf(slice)).toBe('executed')
    const obs = await db.migrator<{ amount: string; units: string }[]>`SELECT statement_amount::text AS amount, statement_units::text AS units FROM market.provider_billing_observation WHERE slice_id = ${slice}`
    expect(obs).toEqual([{ amount: '12000.000000', units: '100.000000' }])

    await advanceDays(3)
    expectOk(await m.settlement.settle({ sliceId: slice }, deskActor(w)))
    expect(await stateOf(slice)).toBe('settled')
    expectOk(await m.evidence.signSettledPrice({ sliceId: slice }, { userId: w.sellerSigner, role: 'signing_officer', tenantId: w.seller, orgType: 'customer', idempotencyKey: key('s') }))
    expectOk(await m.evidence.signSettledPrice({ sliceId: slice }, { userId: w.buyerOfficer, role: 'buyer_officer', tenantId: w.buyer, orgType: 'customer', idempotencyKey: key('b') }))
    expectOk(await m.evidence.completeEvidencePack({ sliceId: slice }, leadActor(w)))
    expectOk(await m.evidence.enterPrint({ sliceId: slice }, indexActor(w)))
    expect(await stateOf(slice)).toBe('printed')
  })

  it('refuses an ineligible buyer server-side, whatever the page showed (ADR-04)', async () => {
    const w = await world({ buyerPayment: false })
    sessionState.current = staffSession(w)
    const r = await m.deskMatching.createMatchAction(IDLE, form({ idempotencyKey: key('desk-inelig'), listingId: w.listing, buyerTenantId: w.buyer, pricePerUnit: '60' }))
    expect(r).toMatchObject({ status: 'refused', code: 'buyer_payment_method_missing' })
    expect((await db.migrator`SELECT 1 FROM market.slice WHERE listing_id = ${w.listing}`).length).toBe(0)
  })

  it('recomputes the UBO overlap from shared corporate domains: an intra-group match is never a print (20 §8 A6)', async () => {
    const w = await world()
    await db.migrator`UPDATE core.tenant SET corporate_domain = 'enerji.holding.example' WHERE id = ${w.seller}`
    await db.migrator`UPDATE core.tenant SET corporate_domain = 'perakende.holding.example' WHERE id = ${w.buyer}`
    sessionState.current = staffSession(w)
    const r = await m.deskMatching.createMatchAction(IDLE, form({ idempotencyKey: key('desk-ubo'), listingId: w.listing, buyerTenantId: w.buyer, pricePerUnit: '60', uboOverlap: 'false' }))
    expect(r.status).toBe('ok')
    const [mm] = await db.migrator<{ ubo_overlap: boolean; is_print: boolean }[]>`SELECT ubo_overlap, is_print FROM market.match WHERE listing_id = ${w.listing}`
    expect(mm).toEqual({ ubo_overlap: true, is_print: false })
  })

  it('takes money as decimal strings: a float-shaped or exponent price is refused at the boundary (P5-B#4)', async () => {
    const w = await world()
    sessionState.current = staffSession(w)
    for (const bad of ['6e1', '60.00000000001', 'sixty', '']) {
      const r = await m.deskMatching.createMatchAction(IDLE, form({ idempotencyKey: key('desk-bad'), listingId: w.listing, buyerTenantId: w.buyer, pricePerUnit: bad }))
      expect(r.status).toBe('invalid')
    }
  })

  it('a written refusal recorded at /desk/consents ends the slice with the fee voided', async () => {
    const w = await world()
    const slice = await matched(w)
    sessionState.current = staffSession(w)
    expect((await m.deskConsents.sendConsentRequestAction(IDLE, form({ idempotencyKey: key('d-s'), sliceId: slice, authorityId: w.authority, channel: 'portal' }))).status).toBe('ok')
    const [cr] = await db.migrator<{ id: string }[]>`SELECT id FROM market.consent_request WHERE slice_id = ${slice}`
    // Fix round (verifier 2 #6): the desk records a refusal only with the provider's own written
    // answer, and never the person who sent the request.
    const bare = await m.deskConsents.recordConsentResponseAction(IDLE, form({ idempotencyKey: key('d-r0'), consentRequestId: cr.id, outcome: 'refused', responseText: 'This class is not transferable.' }))
    expect(bare).toMatchObject({ status: 'refused', code: 'refusal_needs_document' })
    const withFile = () => {
      const f = form({ idempotencyKey: key('d-r'), consentRequestId: cr.id, outcome: 'refused', responseText: 'This class is not transferable.' })
      f.set('providerDocument', new File([new TextEncoder().encode('%PDF-1.4 provider refusal, letter ref 42')], 'refusal.pdf', { type: 'application/pdf' }))
      return f
    }
    const self = await m.deskConsents.recordConsentResponseAction(IDLE, withFile())
    expect(self).toMatchObject({ status: 'refused', code: 'second_person_required' })
    expect(await stateOf(slice)).toBe('consent_requested')
    sessionState.current = staffSession(w, 'desk_lead')
    const r = await m.deskConsents.recordConsentResponseAction(IDLE, withFile())
    expect(r).toMatchObject({ status: 'ok', code: 'refused' })
    expect(await stateOf(slice)).toBe('refused')
    const [fa] = await db.migrator<{ status: string }[]>`SELECT status FROM market.fee_assessment WHERE slice_id = ${slice}`
    expect(fa.status).toBe('void_refused')
  })

  it('the matching page’s USD reference is FX-converted, never the TRY number relabelled (P5-B#6)', async () => {
    await db.migrator`INSERT INTO register.fx_rate (base, quote, rate_date, rate, source) VALUES ('USD', 'TRY', '2026-09-11', 40.0000000000, 'test') ON CONFLICT DO NOTHING`
    const ref = await m.withSession.withStaff({ userId: null, role: null }, (tx) =>
      m.deskMatchingQueries.corridorUsdReference(tx, 'TRY', '4000.0000000000', '6000.0000000000', '2026-09-14'),
    )
    const [rate] = await db.migrator<{ rate: string }[]>`SELECT rate::text FROM register.fx_rate WHERE base = 'USD' AND quote = 'TRY' AND rate_date <= '2026-09-14' ORDER BY rate_date DESC LIMIT 1`
    const { dec } = await import('@/domain/decimal')
    expect(ref.floor).toBe(dec('4000').div(rate.rate).toDP(10).toString())
    expect(ref.floor).not.toBe('4000.0000000000')
    expect(ref.fxRateId).not.toBeNull()
    const none = await m.withSession.withStaff({ userId: null, role: null }, (tx) =>
      m.deskMatchingQueries.corridorUsdReference(tx, 'XXX', '1', '2', '2026-09-14'),
    )
    expect(none).toEqual({ floor: null, ceiling: null, fxRateId: null, rateDate: null })
  })
})

describe('buyer doors (P5-D#1)', () => {
  async function postedWorld() {
    const w = await world()
    const rule = await makeInstrumentRule(db, { priceMode: 'posted' })
    const commitment = await makeCommitment(db, w.seller)
    const listing = await makeListing(db, w.seller, commitment, rule, { state: 'listed', divisible: true, priceMode: 'posted', units: '1000.000000' })
    await db.migrator`UPDATE market.listing SET ask = 50.0000000000, ask_currency = 'USD' WHERE id = ${listing}`
    const a = await m.adapters.adapters()
    await a.attestation.arm({ commitmentRef: commitment, instrument: 'azure_ptu', remaining: '1000.000000', remainingUnit: 'PTU-month' })
    return { ...w, posted: listing, postedRule: rule }
  }

  it('a Mode 3 lift goes through createMatch: fee assessed, slice reserved, nothing inserted by the buyer file', async () => {
    const w = await postedWorld()
    sessionState.current = buyerSession(w)
    const r = await m.buyerBrowse.bidLift(IDLE, form({ idempotencyKey: key('lift'), listingId: w.posted, units: '10', expectedAsk: '50' }))
    expect(r.status).toBe('ok')
    const [row] = await db.migrator<{ units: string; price: string; mode: string; fee: string | null }[]>`
      SELECT s.units::text AS units, m.price_per_unit::text AS price, m.price_mode::text AS mode, fa.seller_fee::text AS fee
        FROM market.slice s JOIN market.match m ON m.slice_id = s.id LEFT JOIN market.fee_assessment fa ON fa.slice_id = s.id
       WHERE s.listing_id = ${w.posted}`
    expect(row).toMatchObject({ units: '10.000000', price: '50.0000000000', mode: 'posted' })
    expect(row.fee).not.toBeNull()
    const [l] = await db.migrator<{ available: string }[]>`SELECT units_available::text AS available FROM market.listing WHERE id = ${w.posted}`
    expect(l.available).toBe('990.000000') // reserved once, by the trigger — not decremented twice
  })

  it('a lift that would take a buyer past 20% of the instrument’s quarter is refused (08 §2.1)', async () => {
    const w = await postedWorld()
    // Four other buyers already hold slices of the same instrument this quarter.
    const otherCommitment = await makeCommitment(db, w.seller)
    const other = await makeListing(db, w.seller, otherCommitment, w.postedRule, { state: 'listed', divisible: true, priceMode: 'posted', units: '1000.000000' })
    for (let i = 0; i < 4; i++) {
      const b = await makeTenant(db, { kybTier: 'T1' })
      await db.migrator`INSERT INTO market.slice (tenant_id, buyer_tenant_id, listing_id, state, units, reserved_at, matched_at)
                        VALUES (${w.seller}, ${b.id}, ${other}, 'matched', '10.000000', ${EPOCH}, ${EPOCH})`
    }
    sessionState.current = buyerSession(w)
    const r = await m.buyerBrowse.bidLift(IDLE, form({ idempotencyKey: key('lift-cap'), listingId: w.posted, units: '100', expectedAsk: '50' }))
    expect(r).toMatchObject({ status: 'refused', code: 'buyer_concentration' })
    expect((await db.migrator`SELECT 1 FROM market.slice WHERE listing_id = ${w.posted}`).length).toBe(0)
  })

  it('fix round (verifier 2 #12): the cap reads the instrument across a mode change — a successor rule row does not reset the buyer\'s quarter', async () => {
    const w = await postedWorld()
    // The four other buyers' slices sit on an offer listed under the ORIGINAL rule row…
    const otherCommitment = await makeCommitment(db, w.seller)
    const other = await makeListing(db, w.seller, otherCommitment, w.postedRule, { state: 'listed', divisible: true, priceMode: 'posted', units: '1000.000000' })
    for (let i = 0; i < 4; i++) {
      const b = await makeTenant(db, { kybTier: 'T1' })
      await db.migrator`INSERT INTO market.slice (tenant_id, buyer_tenant_id, listing_id, state, units, reserved_at, matched_at)
                        VALUES (${w.seller}, ${b.id}, ${other}, 'matched', '10.000000', ${EPOCH}, ${EPOCH})`
    }
    // …then the rule changes (SEC-041: the row is closed and a successor opened, same key).
    await db.migrator`UPDATE market.instrument_rule SET effective_to = '2026-06-01T00:00:00Z' WHERE id = ${w.postedRule}`
    const [successor] = await db.migrator<{ id: string }[]>`
      INSERT INTO market.instrument_rule (provider, instrument, region, data_class, price_mode, integration_depth, consent_status, refused_in_writing, unit, buyer_guarantee, effective_from)
      SELECT provider, instrument, region, data_class, price_mode, integration_depth, consent_status, refused_in_writing, unit, buyer_guarantee, '2026-06-01T00:00:00Z'
        FROM market.instrument_rule WHERE id = ${w.postedRule} RETURNING id`
    const newCommitment = await makeCommitment(db, w.seller)
    const fresh = await makeListing(db, w.seller, newCommitment, successor.id, { state: 'listed', divisible: true, priceMode: 'posted', units: '1000.000000' })
    await db.migrator`UPDATE market.listing SET ask = 50.0000000000, ask_currency = 'USD' WHERE id = ${fresh}`
    const a = await m.adapters.adapters()
    await a.attestation.arm({ commitmentRef: newCommitment, instrument: 'azure_ptu', remaining: '1000.000000', remainingUnit: 'PTU-month' })
    sessionState.current = buyerSession(w)
    const r = await m.buyerBrowse.bidLift(IDLE, form({ idempotencyKey: key('lift-cap-successor'), listingId: fresh, units: '100', expectedAsk: '50' }))
    expect(r).toMatchObject({ status: 'refused', code: 'buyer_concentration' })
  })

  it('accepting a revealed quote matches through the core and closes the request', async () => {
    const w = await world()
    const rule = await makeInstrumentRule(db, { priceMode: 'rfq' })
    const commitment = await makeCommitment(db, w.seller)
    const listing = await makeListing(db, w.seller, commitment, rule, { state: 'listed', divisible: true, priceMode: 'rfq', units: '500.000000' })
    const a = await m.adapters.adapters()
    await a.attestation.arm({ commitmentRef: commitment, instrument: 'azure_ptu', remaining: '1000.000000', remainingUnit: 'PTU-month' })
    const [rfq] = await db.migrator<{ id: string }[]>`
      INSERT INTO market.rfq (tenant_id, instrument_rule_id, units, unit, deadline_at, state, opened_at)
      VALUES (${w.buyer}, ${rule}, '50.000000', 'PTU-month', '2026-09-14T08:00:00Z', 'open', '2026-09-12T08:00:00Z') RETURNING id`
    const [quote] = await db.migrator<{ id: string }[]>`
      INSERT INTO market.quote (tenant_id, rfq_id, listing_id, price_per_unit, currency, units, submitted_at, valid_until)
      VALUES (${w.seller}, ${rfq.id}, ${listing}, 55.0000000000, 'USD', '50.000000', '2026-09-13T08:00:00Z', '2026-09-16T08:00:00Z') RETURNING id`
    sessionState.current = buyerSession(w)
    const r = await m.buyerRfq.acceptQuote(IDLE, form({ idempotencyKey: key('accept'), quoteId: quote.id }))
    expect(r.status).toBe('ok')
    const [row] = await db.migrator<{ quote_state: string; rfq_state: string; mode: string; fee: string | null }[]>`
      SELECT q.state::text AS quote_state, r.state::text AS rfq_state, m.price_mode::text AS mode, fa.id::text AS fee
        FROM market.quote q JOIN market.rfq r ON r.id = q.rfq_id
        JOIN market.match m ON m.quote_id = q.id LEFT JOIN market.fee_assessment fa ON fa.slice_id = m.slice_id
       WHERE q.id = ${quote.id}`
    expect(row).toMatchObject({ quote_state: 'accepted', rfq_state: 'closed', mode: 'rfq' })
    expect(row.fee).not.toBeNull()
  })
})

describe('the NDA has one representation (ADR-04; 20 §2)', () => {
  it('createMatch reads market.buyer_nda_acceptance at the current version, and nothing else', async () => {
    const { NDA_VERSION } = await import('@/lib/actions/market-buyer/constants')
    const w = await world()
    // Take-or-pay keeps billing, so the buyer pays the provider's billing and needs the NDA.
    await db.migrator`UPDATE market.listing SET economic_structure = 'take_or_pay' WHERE id = ${w.listing}`
    const first = await m.match.createMatch({ listingId: w.listing, buyerTenantId: w.buyer, pricePerUnit: '60', priceMode: 'desk' }, deskActor(w))
    expect(first.status === 'refused' && first.code).toBe('buyer_nda_missing')

    // Neither the per-listing column nor a stray document counts.
    await db.migrator`UPDATE market.listing SET buyer_nda_accepted_at = ${EPOCH} WHERE id = ${w.listing}`
    await db.migrator`INSERT INTO core.document (tenant_id, kind, storage_key, sha256) VALUES (${w.buyer}, 'buyer_nda', 'x', ${'a'.repeat(64)})`
    await db.migrator`INSERT INTO market.buyer_nda_acceptance (tenant_id, version, accepted_by) VALUES (${w.buyer}, 'nda-v0', ${w.buyerOfficer})`
    const second = await m.match.createMatch({ listingId: w.listing, buyerTenantId: w.buyer, pricePerUnit: '60', priceMode: 'desk' }, deskActor(w))
    expect(second.status === 'refused' && second.code).toBe('buyer_nda_missing')

    await db.migrator`INSERT INTO market.buyer_nda_acceptance (tenant_id, version, accepted_by) VALUES (${w.buyer}, ${NDA_VERSION}, ${w.buyerOfficer})`
    expectOk(await m.match.createMatch({ listingId: w.listing, buyerTenantId: w.buyer, pricePerUnit: '60', priceMode: 'desk' }, deskActor(w)))
  })
})

describe('quote expiry writes venue_quote through the index door (P5-F follow-up)', () => {
  it('an expired quote becomes one index.market_reference row via insertMarketReference, idempotently', async () => {
    const w = await world()
    const rule = await makeInstrumentRule(db, { priceMode: 'rfq' })
    const [rfq] = await db.migrator<{ id: string }[]>`
      INSERT INTO market.rfq (tenant_id, instrument_rule_id, units, unit, deadline_at, state, opened_at)
      VALUES (${w.buyer}, ${rule}, '50.000000', 'PTU-month', '2026-09-10T08:00:00Z', 'open', '2026-09-08T08:00:00Z') RETURNING id`
    const [quote] = await db.migrator<{ id: string }[]>`
      INSERT INTO market.quote (tenant_id, rfq_id, price_per_unit, currency, units, submitted_at, valid_until)
      VALUES (${w.seller}, ${rfq.id}, 57.0000000000, 'USD', '50.000000', '2026-09-09T08:00:00Z', '2026-09-12T08:00:00Z') RETURNING id`
    const r1 = await m.rfqJobs.runQuoteExpiryJob()
    expect(r1.deferredToIndex).toBe(0)
    const refId = m.reference.referenceIdFor('venue_quote', `quote:${quote.id}`)
    const rows1 = await db.migrator<{ basis: string; rate: string }[]>`SELECT basis::text, rate::text FROM index.market_reference WHERE id = ${refId}`
    expect(rows1).toEqual([{ basis: 'venue_quote', rate: '57.0000000000' }])
    const [q] = await db.migrator<{ state: string }[]>`SELECT state::text FROM market.quote WHERE id = ${quote.id}`
    expect(q.state).toBe('expired')
    await m.rfqJobs.runQuoteExpiryJob()
    expect((await db.migrator`SELECT 1 FROM index.market_reference WHERE id = ${refId}`).length).toBe(1)
  })
})

describe('the org read models behind /market/settlements and /market/invoices (P5-E#1)', () => {
  it('a party reads its own settlement, payment events and ledger lines; the other party’s ledger is not in it', async () => {
    const w = await world()
    const slice = await executed(w)
    await advanceDays(3)
    expectOk(await m.settlement.settle({ sliceId: slice }, deskActor(w)))
    const seller = await m.org.orgSettlements({ tenantId: w.seller, userId: w.sellerSigner, orgType: 'customer', role: 'signing_officer' })
    const mine = seller?.settlements.find((s) => s.sliceId === slice)
    expect(mine).toMatchObject({ side: 'seller', direction: 'payee', transferAmount: '6000.000000', payoutAmount: '6000.000000' })
    expect(mine?.events.map((e) => e.kind)).toEqual(expect.arrayContaining(['collect', 'payout']))
    expect(seller?.journal.length).toBeGreaterThan(0)
    // Debt #39: each of the payee's lines names its kind. Two lines in, two lines out: the
    // payment_event join does not multiply lines, because payment_event.idempotency_key is
    // UNIQUE (0007_market.sql) and so matches at most one event per entry. That is ALL the
    // count proves — it would still be two with the join's `pe.kind = 'refund'` removed, since
    // the payout's event shares its entry's key 1:1 and carries no reason. That the reason is
    // refund-only is proved at the end of this test, with a reason planted where it must not
    // reach; that a refund's reason does reach its line is proved by the two refund tests above.
    const lines = seller!.journal.filter((j) => j.sliceId === slice)
    expect(lines).toHaveLength(2)
    expect(lines.find((j) => j.entryKind === 'collect')).toMatchObject({ credit: '6000.000000', reversal: false, refundReason: null })
    expect(lines.find((j) => j.entryKind === 'payout')).toMatchObject({ debit: '6000.000000', reversal: false, refundReason: null })
    const buyer = await m.org.orgSettlements({ tenantId: w.buyer, userId: w.buyerOfficer, orgType: 'customer', role: 'buyer_officer' })
    expect(buyer?.settlements.find((s) => s.sliceId === slice)).toMatchObject({ side: 'buyer', direction: 'payer' })
    // The payable account is the payee's; the buyer's view carries none of the seller's lines.
    expect(buyer?.journal.filter((j) => j.sliceId === slice).length).toBe(0)
    const stranger = await makeTenant(db, { kybTier: 'T1' })
    const none = await m.org.orgSettlements({ tenantId: stranger.id, userId: w.buyerOfficer, orgType: 'customer', role: 'buyer_officer' })
    expect(none?.settlements.length).toBe(0)

    // The reason is a REFUND's only. Plant a valid slice-state reason on the payout's own
    // payment event — the one event that shares its entry's key — and the payout line must
    // still carry none. Two layers stand between that raw and the line, the join's
    // `pe.kind = 'refund'` and org.ts's `entryKind === 'refund'` guard; this fails only when
    // both are gone, which is the property a reader relies on. Last in the test, so nothing
    // above reads the planted row.
    const planted = await db.migrator<{ id: string }[]>`
      UPDATE market.payment_event SET raw = raw || '{"reason":"expired"}'::jsonb
       WHERE settlement_id = ${mine!.settlementId} AND kind = 'payout' RETURNING id`
    expect(planted).toHaveLength(1)
    const again = await m.org.orgSettlements({ tenantId: w.seller, userId: w.sellerSigner, orgType: 'customer', role: 'signing_officer' })
    const after = again!.journal.filter((j) => j.sliceId === slice)
    expect(after).toHaveLength(2)
    expect(after.find((j) => j.entryKind === 'payout')).toMatchObject({ refundReason: null })
  })

  it('the widgets tell the buyer the truth: party reads the consent and the money, a provider only its consent, a stranger nothing (P5-E#3)', async () => {
    const w = await world()
    const slice = await executed(w)
    await advanceDays(3)
    expectOk(await m.settlement.settle({ sliceId: slice }, deskActor(w)))
    const buyer = { tenantId: w.buyer, userId: w.buyerOfficer, orgType: 'customer' as const, role: 'buyer_officer' }
    const consent = await m.slices.consentView(buyer, slice)
    expect(consent).toMatchObject({ sliceState: 'settled', requestState: 'consented', authorityName: 'Authority' })
    const money = await m.slices.settlementView(buyer, slice)
    expect(money?.transferAmount).toBe('6000.000000')
    expect(money?.readerSide).toBe('buyer')
    // The seller's fee invoice is the seller's; the buyer's view does not carry it.
    expect(money?.invoices.filter((i) => i.side === 'seller')).toEqual([])
    const sellerInvoices = await db.migrator`SELECT 1 FROM market.fee_invoice fi JOIN market.fee_assessment fa ON fa.id = fi.fee_assessment_id WHERE fa.slice_id = ${slice} AND fi.side = 'seller'`
    const sellerView = await m.slices.settlementView({ tenantId: w.seller, userId: w.sellerSigner, orgType: 'customer', role: 'signing_officer' }, slice)
    expect(sellerView?.readerSide).toBe('seller')
    expect(sellerView?.invoices.length).toBe(sellerInvoices.length)
    const provider = { tenantId: w.provider, userId: w.authorityUser, orgType: 'provider' as const, role: 'account_owner' }
    expect((await m.slices.consentView(provider, slice))?.requestState).toBe('consented')
    expect(await m.slices.settlementView(provider, slice)).toBeNull()
    const stranger = await makeTenant(db, { kybTier: 'T1' })
    const other = { tenantId: stranger.id, userId: w.buyerOfficer, orgType: 'customer' as const, role: 'buyer_officer' }
    expect(await m.slices.consentView(other, slice)).toBeNull()
    expect(await m.slices.settlementView(other, slice)).toBeNull()
  })

  it('a TR party’s fee invoice is TRY with a USD reference, separate from a whole payout (20 §6; 03 §4)', async () => {
    await db.migrator`INSERT INTO register.fx_rate (base, quote, rate_date, rate, source) VALUES ('USD', 'TRY', '2026-09-01', 40.0000000000, 'test') ON CONFLICT DO NOTHING`
    const w0 = await world()
    await db.migrator`
      INSERT INTO market.fee_waiver (fee_assessment_id, reason, would_have_been, currency, approved_by)
      SELECT fa.id, 'launch_first_three', 1, 'USD', ${w0.deskLead}
        FROM market.fee_assessment fa
       WHERE NOT EXISTS (SELECT 1 FROM market.fee_waiver fw WHERE fw.fee_assessment_id = fa.id)
       LIMIT greatest(0, 3 - (SELECT count(*) FROM market.fee_waiver))`
    const w = await world({ pair: 'TR-TR', floor: '1000.0000000000', ceiling: '5000.0000000000' })
    // Round 4 · Part 3 (lane L9, 0114/0611): a TR party's invoice is issued once its tax details are on file —
    // otherwise it waits `tax_identity_missing` (tests/db/invoice-tax.test.ts) and is not an invoice yet.
    await db.migrator`INSERT INTO core.tenant_tax_identity (tenant_id, tax_id_kind, tax_id, tax_office)
                      VALUES (${w.seller}, 'vkn', '1234567890', 'Kadıköy'), (${w.buyer}, 'vkn', '1234567891', 'Kadıköy') ON CONFLICT DO NOTHING`
    const slice = await executed(w, '4000.0000000000')
    await advanceDays(3)
    expectOk(await m.settlement.settle({ sliceId: slice }, deskActor(w)))
    const inv = await m.org.orgFeeInvoices({ tenantId: w.seller, userId: w.sellerSigner, orgType: 'customer', role: 'signing_officer' })
    const row = inv?.invoices.find((i) => i.sliceId === slice)
    expect(row?.currency).toBe('TRY')
    expect(row?.usdRef).not.toBeNull()
    expect(row?.payoutAmount).toBe(row?.transferAmount?.replace('-', ''))
  })
})
