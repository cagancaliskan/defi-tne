/* Round 4 · Part 3 · Stage A (lane L10) — the provider's execution statement and the obligation leg of the
   reconciliation, against a real clone, through the real operations (plan "PART 3", "Connectors, attestation, third
   leg"; migration 0612; CONNECT LIST row 33).

   What is promised here:
     · STATEMENT  the execution form's amount and units are written in the execution's own transaction as
                  `market.provider_billing_observation` — the provider's figure, never a copy of the transfer amount
                  (the tautology is gone: nothing is written to mock.provider_billing_obs); a half statement is refused
                  before anything is written; no statement → no row and nothing invented;
     · PERIMETER  the broker writes it once; a tenant neither reads nor writes it; app_staff cannot rewrite the
                  statement, only the recon's reading; the regulator reads;
     · OBLIGATION the recon judges a statement once its period has closed and been ingested — against the BUYER'S
                  OWN connector rows on the account the execution names: ≤ 0.5 % pass, ≤ 2 % warn (Sev-3 note, no block),
                  > 2 % break (Sev-2 `ledger_provider_billing` run blocking both parties) — ONE-SIDED while connector rows
                  do not carry the commitment ref: only a connector BELOW the statement can warn or break; above it the
                  extra is unattributed usage and is a pass; nothing on the buyer's side =
                  unobserved (Sev-3 note, asked again next run); inside the period it is only observing. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { testDatabase } from '../helpers/db'
import { addMember, makeCommitment, makeInstrumentRule, makeListing, makeTenant, makeUser, singletonTenant } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

vi.mock('next/cache', () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }))

const LABEL = 'provider_billing_obs'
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
  recon: typeof import('@/lib/jobs/recon')
  client: typeof import('@/lib/db/client')
  adapters: typeof import('@/adapters')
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
  delete process.env.ADAPTER_PAYMENTS
  m = {
    match: await import('@/lib/actions/transfers/core/match'),
    consent: await import('@/lib/actions/transfers/core/consent'),
    execution: await import('@/lib/actions/transfers/core/execution'),
    recon: await import('@/lib/jobs/recon'),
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
})

let seq = 0
const key = (s: string) => `pbo-${s}-${++seq}-${Math.random().toString(36).slice(2, 8)}`

interface World {
  seller: string
  buyer: string
  buyerRef: string
  provider: string
  authorityUser: string
  engineer: string
  desk: string
  staffOrg: string
  authority: string
  listing: string
}

async function world(): Promise<World> {
  const seller = await makeTenant(db, { kybTier: 'T2', jurisdiction: 'US', taxResidency: 'US' })
  const buyer = await makeTenant(db, { kybTier: 'T1', jurisdiction: 'GB', taxResidency: 'GB' })
  const provider = await makeTenant(db, { orgType: 'provider' })
  const staff = await singletonTenant(db, 'te_staff')
  const [sellerSigner, buyerOfficer, authorityUser, engineer, desk] = [await makeUser(db), await makeUser(db), await makeUser(db), await makeUser(db), await makeUser(db)]
  await addMember(db, seller.id, sellerSigner, 'signing_officer')
  await addMember(db, buyer.id, buyerOfficer, 'buyer_officer')
  await addMember(db, provider.id, authorityUser, 'account_owner')
  await addMember(db, provider.id, engineer, 'provider_engineer')
  await addMember(db, staff.id, desk, 'desk')
  await db.migrator`INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction, added_at, verified_at)
                    VALUES (${seller.id}, ${`ba_${seller.slug}`}, 'Seller', 'US', '2026-09-01T00:00:00Z', '2026-09-01T00:00:00Z')`
  await db.migrator`INSERT INTO market.buyer_payment_method (tenant_id, processor_ref, brand, last4, verified_at, active)
                    VALUES (${buyer.id}, ${`pm_${buyer.slug}`}, 'visa', '4242', '2026-09-01T00:00:00Z', true)`
  await db.migrator`INSERT INTO core.acknowledgement (tenant_id, kind, version, signed_by) VALUES (${buyer.id}, 'mirror_intermediation_ban', 'v1', ${buyerOfficer})`
  const buyerRef = `sub-${buyer.slug}`
  await db.migrator`INSERT INTO register.provider_account (tenant_id, provider, external_account_id, display_name, adapter)
                    VALUES (${buyer.id}, 'azure_foundry', ${buyerRef}, 'Buyer Azure', 'azure_cm_export')`
  const commitment = await makeCommitment(db, seller.id)
  const rule = await makeInstrumentRule(db)
  const listing = await makeListing(db, seller.id, commitment, rule, { state: 'listed', jurisdictionPair: 'US-GB' })
  const [authority] = await db.migrator<{ id: string }[]>`
    INSERT INTO market.consent_authority (provider, instrument, provider_tenant_id, person_name, email, channel_established_independently, verified_at, provider_user_id, active)
    VALUES ('azure_foundry', 'azure_ptu', ${provider.id}, 'Authority', 'authority@example.com', true, '2026-01-01T00:00:00Z', ${authorityUser}, true)
    RETURNING id`
  const a = await m.adapters.adapters()
  await a.attestation.arm({ commitmentRef: commitment, instrument: 'azure_ptu', remaining: '1000.000000', remainingUnit: 'PTU-month' })
  return { seller: seller.id, buyer: buyer.id, buyerRef, provider: provider.id, authorityUser, engineer, desk, staffOrg: staff.id, authority: authority.id, listing }
}

const deskActor = (w: World) => ({ userId: w.desk, role: 'desk' as const, tenantId: w.staffOrg, orgType: 'te_staff' as const, idempotencyKey: key('desk') })
const authorityActor = (w: World) => ({ userId: w.authorityUser, role: 'account_owner' as const, tenantId: w.provider, orgType: 'provider' as const, idempotencyKey: key('auth') })
const engineerActor = (w: World) => ({ userId: w.engineer, role: 'provider_engineer' as const, tenantId: w.provider, orgType: 'provider' as const, idempotencyKey: key('eng') })

function expectOk(s: { status: string; code?: string }): asserts s is { status: 'ok'; code: string } {
  if (s.status !== 'ok') throw new Error(`expected ok, got ${JSON.stringify(s)}`)
}
const dataOf = (s: unknown) => (s as { data: Record<string, unknown> }).data

async function consented(w: World): Promise<string> {
  const r = await m.match.createMatch({ listingId: w.listing, buyerTenantId: w.buyer, pricePerUnit: '60.0000000000', priceMode: 'desk' }, deskActor(w))
  expectOk(r)
  const slice = dataOf(r).sliceId as string
  expectOk(await m.consent.sendConsentRequest({ sliceId: slice, authorityId: w.authority }, deskActor(w)))
  expectOk(await m.consent.recordProviderResponse({ sliceId: slice, outcome: 'consented' }, authorityActor(w)))
  return slice
}

async function executed(w: World, statement?: { amount?: string; units?: string }): Promise<string> {
  const slice = await consented(w)
  await advanceDays(1)
  expectOk(await m.execution.recordExecution(
    { sliceId: slice, opProvisioned: true, opBillingReattributed: true, opObligationNetted: true, buyerProviderTenantRef: w.buyerRef, statementAmount: statement?.amount ?? null, statementUnits: statement?.units ?? null },
    engineerActor(w),
  ))
  return slice
}

const observationOf = async (slice: string) =>
  (await db.migrator<{ statement_amount: string; statement_currency: string; statement_units: string; statement_unit: string; provider: string; buyer_provider_ref: string; period_start: string; period_end: string; stated_by: string | null; verdict: string | null; connector_amount: string | null; connector_rows: number | null; delta_pct: string | null; seller: string; buyer: string; execution_confirmation_id: string }[]>`
    SELECT statement_amount::text, statement_currency, statement_units::text, statement_unit, provider::text, buyer_provider_ref,
           period_start::text, period_end::text, stated_by::text, verdict, connector_amount::text, connector_rows, delta_pct::text,
           seller_tenant_id::text AS seller, buyer_tenant_id::text AS buyer, execution_confirmation_id::text
      FROM market.provider_billing_observation WHERE slice_id = ${slice}`)[0]

/** The buyer's own connector rows on its account (Layer 0), as the ingest would have written them. */
async function buyerBilled(w: World, rows: { day: string; cost: string; currency?: string; account?: string }[]) {
  for (const [i, r] of rows.entries()) {
    await db.migrator`INSERT INTO register.usage_line (tenant_id, source_id, source_line_id, occurred_on, provider, account_ref, quantity, unit, cost, currency)
                      VALUES (${w.buyer}, 'contract', ${`${w.buyer}:${r.day}:${i}:${Math.random()}`}, ${r.day}, 'azure_foundry', ${r.account ?? w.buyerRef}, 1, 'usd', ${r.cost}, ${r.currency ?? 'USD'})`
  }
}

const openRuns = (tenant: string) =>
  db.migrator<{ kind: string; sev: number }[]>`SELECT kind::text AS kind, sev FROM ops.reconciliation_run WHERE status = 'breaks_open' AND blocks_counterparty_tenant_id = ${tenant}`
const alerts = (code: string, slice: string) => db.migrator`SELECT 1 FROM ops.internal_alert WHERE title = ${code} AND subject_ref = ${`slice:${slice}`}`

describe('the statement on the execution record (0612)', () => {
  it('is written in the execution\'s own transaction: the provider\'s amount and units, the listing\'s currency and unit, the period from the execution day', async () => {
    const w = await world()
    const slice = await executed(w, { amount: '9000', units: '100' })
    const o = await observationOf(slice)
    expect(o).toMatchObject({
      statement_amount: '9000.000000', statement_currency: 'USD', statement_units: '100.000000', statement_unit: 'PTU-month',
      provider: 'azure_foundry', buyer_provider_ref: w.buyerRef, period_start: '2026-09-15', period_end: '2026-10-15',
      stated_by: w.engineer, verdict: null, seller: w.seller, buyer: w.buyer,
    })
    const [ec] = await db.migrator<{ id: string }[]>`SELECT id::text FROM market.execution_confirmation WHERE slice_id = ${slice}`
    expect(o.execution_confirmation_id).toBe(ec.id)
    // The tautology is gone: no copy of the transfer amount anywhere — the mock table itself is dropped (1207).
    const [gone] = await db.migrator<{ t: string | null }[]>`SELECT to_regclass('mock.provider_billing_obs')::text AS t`
    expect(gone.t).toBeNull()
  })

  it('a half statement is refused before anything is written', async () => {
    const w = await world()
    const slice = await consented(w)
    const r = await m.execution.recordExecution(
      { sliceId: slice, opProvisioned: true, opBillingReattributed: true, opObligationNetted: true, buyerProviderTenantRef: w.buyerRef, statementAmount: '9000', statementUnits: '' },
      engineerActor(w),
    )
    expect(r).toMatchObject({ status: 'refused', code: 'execution_statement_incomplete' })
    expect((await db.migrator`SELECT 1 FROM market.execution_confirmation WHERE slice_id = ${slice}`).length).toBe(0)
    const units0 = await m.execution.recordExecution(
      { sliceId: slice, opProvisioned: true, opBillingReattributed: true, opObligationNetted: true, buyerProviderTenantRef: w.buyerRef, statementAmount: '1', statementUnits: '0' },
      engineerActor(w),
    )
    // Two numbers that are not usable are not "incomplete": the refusal names the numbers, not a missing field.
    expect(units0).toMatchObject({ status: 'refused', code: 'execution_statement_invalid' })
    const malformed = await m.execution.recordExecution(
      { sliceId: slice, opProvisioned: true, opBillingReattributed: true, opObligationNetted: true, buyerProviderTenantRef: w.buyerRef, statementAmount: '9,000', statementUnits: '100' },
      engineerActor(w),
    )
    expect(malformed).toMatchObject({ status: 'refused', code: 'execution_statement_invalid' })
    expect((await db.migrator`SELECT 1 FROM market.execution_confirmation WHERE slice_id = ${slice}`).length).toBe(0)
  })

  it('without a statement nothing is invented: no row, the recon counts it unstated, no break', async () => {
    const w = await world()
    const slice = await executed(w)
    expect(await observationOf(slice)).toBeUndefined()
    const r = await m.recon.runRecon()
    expect(r.obligation.unstated).toBeGreaterThanOrEqual(1)
    expect(await openRuns(w.buyer)).toEqual([])
  })
})

describe('the perimeter', () => {
  it('a tenant neither reads nor writes it; staff cannot rewrite the statement, only the reading; the regulator reads', async () => {
    const w = await world()
    const slice = await executed(w, { amount: '10', units: '1' })
    await expect(db.as('app_tenant', { tenantId: w.buyer, userId: null, roleSlug: 'buyer_officer' }, (tx) => tx`SELECT count(*) FROM market.provider_billing_observation`)).rejects.toThrow(/permission denied/)
    await expect(db.as('app_staff', { tenantId: null, userId: null, roleSlug: 'desk' }, (tx) => tx`UPDATE market.provider_billing_observation SET statement_amount = 11 WHERE slice_id = ${slice}`)).rejects.toThrow(/permission denied/)
    await db.as('app_staff', { tenantId: null, userId: null, roleSlug: 'desk' }, (tx) => tx`UPDATE market.provider_billing_observation SET verdict = 'pass', checked_at = now() WHERE slice_id = ${slice}`)
    expect((await observationOf(slice)).verdict).toBe('pass')
    const seen = await db.as('app_regulator', { tenantId: null, userId: null, roleSlug: 'regulator' }, (tx) => tx`SELECT count(*)::int AS n FROM market.provider_billing_observation WHERE slice_id = ${slice}`)
    expect((seen as unknown as { n: number }[])[0]!.n).toBe(1)
  })
})

describe('the obligation leg: the statement against the buyer\'s own connector', () => {
  it('inside its period (and the ingest lag) it is only observed: nothing written, nobody paged', async () => {
    const w = await world()
    const slice = await executed(w, { amount: '9000', units: '100' })
    await advanceDays(20)
    const r = await m.recon.runRecon()
    expect(r.obligation.observing).toBeGreaterThanOrEqual(1)
    expect((await observationOf(slice)).verdict).toBeNull()
  })

  it('within 0.5 %: pass — the connector total is written back, no block', async () => {
    const w = await world()
    const slice = await executed(w, { amount: '9000', units: '100' })
    await buyerBilled(w, [{ day: '2026-09-20', cost: '4500' }, { day: '2026-10-05', cost: '4520' }, { day: '2026-10-20', cost: '999' }, { day: '2026-09-20', cost: '777', account: 'another-account' }])
    await advanceDays(34)
    await m.recon.runRecon()
    expect(await observationOf(slice)).toMatchObject({ verdict: 'pass', connector_amount: '9020.000000', connector_rows: 2, delta_pct: '0.2222' })
    expect(await openRuns(w.buyer)).toEqual([])
  })

  it('below the statement by more than 0.5 % and at most 2 %: warn — a Sev-3 note, no block', async () => {
    const w = await world()
    const slice = await executed(w, { amount: '9000', units: '100' })
    await buyerBilled(w, [{ day: '2026-09-25', cost: '8900' }])
    await advanceDays(34)
    await m.recon.runRecon()
    expect((await observationOf(slice)).verdict).toBe('warn')
    expect((await alerts('recon.obligation_warn', slice)).length).toBe(1)
    expect(await openRuns(w.buyer)).toEqual([])
  })

  it('above the statement by any amount: pass — the buyer\'s other usage on the account is unattributed, never a block', async () => {
    const w = await world()
    const slice = await executed(w, { amount: '9000', units: '100' })
    await buyerBilled(w, [{ day: '2026-09-25', cost: '9500' }, { day: '2026-10-02', cost: '30000' }])
    await advanceDays(34)
    const r = await m.recon.runRecon()
    expect((await observationOf(slice)).verdict).toBe('pass')
    expect(r.blocked).not.toEqual(expect.arrayContaining([w.buyer]))
    expect(await openRuns(w.buyer)).toEqual([])
  })

  it('below the statement by more than 2 %: break — a Sev-2 ledger_provider_billing run blocks both parties, and the pager says so', async () => {
    const w = await world()
    const slice = await executed(w, { amount: '9000', units: '100' })
    await buyerBilled(w, [{ day: '2026-09-25', cost: '8500' }])
    await advanceDays(34)
    const r = await m.recon.runRecon()
    expect((await observationOf(slice)).verdict).toBe('break')
    expect(r.blocked).toEqual(expect.arrayContaining([w.buyer, w.seller]))
    expect(await openRuns(w.buyer)).toEqual([{ kind: 'ledger_provider_billing', sev: 2 }])
    expect(await openRuns(w.seller)).toEqual([{ kind: 'ledger_provider_billing', sev: 2 }])
    expect((await db.migrator`SELECT 1 FROM ops.internal_alert WHERE title = 'recon.break' AND subject_ref = ${`tenant:${w.buyer}`}`).length).toBe(1)
  })

  it('nothing on the buyer\'s side: unobserved — a Sev-3 note, asked again on the next run', async () => {
    const w = await world()
    const slice = await executed(w, { amount: '9000', units: '100' })
    await advanceDays(34)
    await m.recon.runRecon()
    expect((await observationOf(slice)).verdict).toBe('unobserved')
    expect((await alerts('recon.obligation_unobserved', slice)).length).toBe(1)
    expect(await openRuns(w.buyer)).toEqual([])
    // the connector catches up; the next run judges it
    await buyerBilled(w, [{ day: '2026-10-01', cost: '9000' }])
    await m.recon.runRecon()
    expect((await observationOf(slice)).verdict).toBe('pass')
  })

  it('another currency on the buyer\'s side is not converted: currency_mismatch, a Sev-3 note', async () => {
    const w = await world()
    const slice = await executed(w, { amount: '9000', units: '100' })
    await buyerBilled(w, [{ day: '2026-09-25', cost: '8300', currency: 'EUR' }])
    await advanceDays(34)
    await m.recon.runRecon()
    expect((await observationOf(slice)).verdict).toBe('currency_mismatch')
    expect((await alerts('recon.obligation_currency_mismatch', slice)).length).toBe(1)
  })
})
