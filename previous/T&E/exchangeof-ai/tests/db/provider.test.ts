/* P5-G · the provider portal against a real database, through its own queries and actions.

   Wave 2's pages were written against RLS that never admitted them: every inbox was empty,
   the consent and execution pages said "No rows", and the briefing summed a TRY forecast as
   USD so it never cleared k-anonymity. These tests call the SAME functions the pages call
   (`lib/queries/provider/*`, `lib/actions/provider/carve-outs.ts`) with a mocked request
   session, on a template clone:

     · P5-G#1 / DE1 / DE2 — provider A's authority reads its request in the inbox, on the
       consent page (as the named authority) and on the execution page; provider B reads
       none of it; the engineer seat is not the authority;
     · P5-G#2 / DE3 — a TRY forecast is converted through the dated fx_rate before it is
       summed, so a curve that the raw sum would refuse (one tenant > 30%) renders; a
       forecast with no dated rate is excluded and counted, not summed; a month carried by
       too few tenants is withheld even when the whole curve clears;
     · the record shows a failed execution that exited without a breach row (the Nebius
       exhibit shape);
     · P5-G#4 — propose and sign replay for 24h on the same idempotency key: one row, one
       signature document, the first response returned again.

   The application modules read DATABASE_URL at import, so the clone's URLs are installed
   before they are imported (dynamic imports in beforeAll), as tests/db/transfers.test.ts. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { testDatabase } from '../helpers/db'
import { addMember, makeCommitment, makeInstrumentRule, makeListing, makeSlice, makeTenant, makeUser, type TenantRow } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

const sessionState = vi.hoisted(() => ({ current: null as null | Record<string, unknown> }))
vi.mock('@/lib/auth/session', () => {
  class NotSignedIn extends Error {
    constructor() {
      super('not_signed_in')
      this.name = 'NotSignedIn'
    }
  }
  return {
    NotSignedIn,
    getSession: async () => sessionState.current,
    requireSession: async () => {
      if (!sessionState.current) throw new NotSignedIn()
      return sessionState.current
    },
  }
})
vi.mock('next/cache', () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }))

const LABEL = 'provider'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`
const EPOCH = '2026-09-14T09:00:00.000Z'

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

type Mod = {
  client: typeof import('@/lib/db/client')
  adapters: typeof import('@/adapters')
  inbox: typeof import('@/lib/queries/provider/inbox')
  consents: typeof import('@/lib/queries/provider/consents')
  executions: typeof import('@/lib/queries/provider/executions')
  briefing: typeof import('@/lib/queries/provider/briefing')
  record: typeof import('@/lib/queries/provider/record')
  carveOuts: typeof import('@/lib/actions/provider/carve-outs')
}
let m: Mod

type Session = { userId: string; organizationId: string; orgType: 'provider'; role: string; ip: null; kybTier: 'T0' }
const sessionOf = (tenantId: string, userId: string, role: string): Session => ({ userId, organizationId: tenantId, orgType: 'provider', role, ip: null, kybTier: 'T0' })

let seller: TenantRow
let buyer: TenantRow
let providerA: TenantRow
let providerB: TenantRow
let authorityA: string
let engineerA: string
let authorityB: string
let requestId: string
let sliceId: string
let failedSliceId: string

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  process.env.MOCK_CLOCK = '1'
  process.env.APP_ENV = 'dev'
  m = {
    client: await import('@/lib/db/client'),
    adapters: await import('@/adapters'),
    inbox: await import('@/lib/queries/provider/inbox'),
    consents: await import('@/lib/queries/provider/consents'),
    executions: await import('@/lib/queries/provider/executions'),
    briefing: await import('@/lib/queries/provider/briefing'),
    record: await import('@/lib/queries/provider/record'),
    carveOuts: await import('@/lib/actions/provider/carve-outs'),
  }
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${EPOCH}, now())
             ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
  })
  await m.client.loadClockOverride()
  await m.adapters.adapters()

  seller = await makeTenant(db, { kybTier: 'T2' })
  buyer = await makeTenant(db, { kybTier: 'T1' })
  providerA = await makeTenant(db, { orgType: 'provider' })
  providerB = await makeTenant(db, { orgType: 'provider' })
  authorityA = await makeUser(db)
  engineerA = await makeUser(db)
  authorityB = await makeUser(db)
  await addMember(db, providerA.id, authorityA, 'account_owner')
  await addMember(db, providerA.id, engineerA, 'provider_engineer')
  await addMember(db, providerB.id, authorityB, 'account_owner')

  const [a] = await db.migrator<{ id: string }[]>`
    INSERT INTO market.consent_authority (provider, instrument, provider_tenant_id, person_name, channel_established_independently, verified_at, provider_user_id)
    VALUES ('azure_foundry', 'azure_ptu', ${providerA.id}, 'A. Authority', true, ${EPOCH}, ${authorityA}) RETURNING id`
  await db.migrator`
    INSERT INTO market.consent_authority (provider, instrument, provider_tenant_id, person_name, channel_established_independently, verified_at, provider_user_id)
    VALUES ('openai', 'openai_gc', ${providerB.id}, 'B. Authority', true, ${EPOCH}, ${authorityB})`

  const c = await makeCommitment(db, seller.id)
  const rule = await makeInstrumentRule(db)
  const listing = await makeListing(db, seller.id, c, rule, { state: 'listed' })
  sliceId = await makeSlice(db, listing, seller.id, buyer.id, { state: 'consent_requested', units: '40.000000' })
  const [cr] = await db.migrator<{ id: string }[]>`
    INSERT INTO market.consent_request (tenant_id, listing_id, slice_id, authority_id, channel, sent_at)
    VALUES (${seller.id}, ${listing}, ${sliceId}, ${a.id}, 'email', '2026-09-08T09:00:00Z') RETURNING id`
  requestId = cr.id

  // A slice that failed execution and was refunded straight through `failExecution` — no
  // `execution_reported_failed` breach row, the shape db/seed/transfers.ts leaves.
  const failedListing = await makeListing(db, seller.id, await makeCommitment(db, seller.id), rule, { state: 'listed' })
  const [failed] = await db.migrator<{ id: string }[]>`
    INSERT INTO market.slice (tenant_id, buyer_tenant_id, listing_id, state, units, exited_at, exit_reason)
    VALUES (${seller.id}, ${buyer.id}, ${failedListing}, 'refunded', '10.000000', '2026-09-10T09:00:00Z', 'failed_execution') RETURNING id`
  failedSliceId = failed.id
  await db.migrator`
    INSERT INTO market.consent_request (tenant_id, listing_id, slice_id, authority_id, channel, sent_at, state, responded_at)
    VALUES (${seller.id}, ${failedListing}, ${failedSliceId}, ${a.id}, 'email', '2026-08-20T09:00:00Z', 'consented', '2026-08-22T09:00:00Z')`
}, 120_000)

afterAll(async () => {
  await m?.client.closeDb()
})

beforeEach(() => {
  sessionState.current = null
})

describe('P5-G#1 · the provider read path — inbox, consent, execution', () => {
  it("provider A's inbox carries its request with both parties as KYB tiers, unanswered first", async () => {
    const rows = await m.inbox.inbox(sessionOf(providerA.id, authorityA, 'account_owner') as never)
    expect(rows.map((r) => r.consentRequestId)[0]).toBe(requestId)
    const row = rows.find((r) => r.consentRequestId === requestId)!
    expect(row).toMatchObject({ sliceId, instrument: 'azure_ptu', sellerKybTier: 'T2', buyerKybTier: 'T1', state: 'sent', unit: 'PTU-month', transferBy: '2027-03-31' })
    expect(row.daysSinceSent).toBe(6)
    expect(rows).toHaveLength(2)
  })

  it('provider B reads none of it', async () => {
    expect(await m.inbox.inbox(sessionOf(providerB.id, authorityB, 'account_owner') as never)).toEqual([])
    expect(await m.consents.consentDetail(sessionOf(providerB.id, authorityB, 'account_owner') as never, requestId)).toBeNull()
    expect(await m.executions.executionDetail(sessionOf(providerB.id, authorityB, 'account_owner') as never, sliceId)).toBeNull()
  })

  it('the consent page finds the request, and only the named authority gets the forms', async () => {
    const asAuthority = await m.consents.consentDetail(sessionOf(providerA.id, authorityA, 'account_owner') as never, requestId)
    expect(asAuthority).toMatchObject({ consentRequestId: requestId, sliceId, state: 'sent', sessionIsAuthority: true })
    expect(asAuthority?.slice.state).toBe('consent_requested')
    const asEngineer = await m.consents.consentDetail(sessionOf(providerA.id, engineerA, 'provider_engineer') as never, requestId)
    expect(asEngineer?.sessionIsAuthority).toBe(false)
  })

  it('the execution page finds the slice for the provider engineer', async () => {
    const e = await m.executions.executionDetail(sessionOf(providerA.id, engineerA, 'provider_engineer') as never, sliceId)
    expect(e).toMatchObject({ sliceId, instrument: 'azure_ptu', state: 'consent_requested', confirmation: null })
  })

  it('the record logs the failed execution against this provider even without a breach row', async () => {
    const r = await m.record.providerRecord(sessionOf(providerA.id, authorityA, 'account_owner') as never)
    expect(r.failedExecutions.map((f) => f.sliceId)).toEqual([failedSliceId])
    expect(r.failedExecutions[0]!.breachedAt).toBe('2026-09-10T09:00:00.000Z')
    const other = await m.record.providerRecord(sessionOf(providerB.id, authorityB, 'account_owner') as never)
    expect(other.failedExecutions).toEqual([])
  })
})

/** A customer tenant with one reservation and a latest forecast. */
async function forecastTenant(o: { provider: string; instrument: string; endsOn: string; stranded: string; currency: string }): Promise<string> {
  const t = await makeTenant(db, { kybTier: 'T1' })
  const [c] = await db.migrator<{ id: string }[]>`
    INSERT INTO register.commitment (tenant_id, provider, kind, label, amount, currency, starts_on, ends_on, data_quality, instrument)
    VALUES (${t.id}, ${o.provider}::register.provider_kind, 'reserved_throughput', 'Reservation', '100000.000000', ${o.currency},
            '2026-01-01', ${o.endsOn}, 'unverified', ${o.instrument}::market.instrument_kind) RETURNING id`
  await db.migrator`
    INSERT INTO register.stranding_forecast (tenant_id, commitment_id, as_of, horizon_days, stranded_p50, currency, quality, model_version)
    VALUES (${t.id}, ${c.id}, '2026-09-14', 120, ${o.stranded}, ${o.currency}, 'medium', 'strand-v0.1')`
  return t.id
}

describe('P5-G#2 · the briefing is one currency, k-anonymous as a curve and per month', () => {
  const RATE = '43.0000000000' // TRY per 1 USD, dated before the forecasts' as_of

  beforeAll(async () => {
    await db.migrator`
      INSERT INTO register.fx_rate (base, quote, rate_date, rate, source)
      VALUES ('USD', 'TRY', '2026-09-13', ${RATE}, 'test')
      ON CONFLICT (base, quote, rate_date) DO UPDATE SET rate = EXCLUDED.rate`
    // azure_ptu: four USD tenants and one TRY tenant, all expiring in January 2027.
    for (const v of ['40000', '42000', '44000', '46000']) {
      await forecastTenant({ provider: 'azure_foundry', instrument: 'azure_ptu', endsOn: '2027-01-20', stranded: v, currency: 'USD' })
    }
    // TRY 1,806,000 = USD 42,000 at 43.0 — summed raw it would be ~91% of the "total".
    await forecastTenant({ provider: 'azure_foundry', instrument: 'azure_ptu', endsOn: '2027-01-25', stranded: '1806000', currency: 'TRY' })
    // …and one tenant alone in March 2027: part of the curve, but its month is withheld.
    await forecastTenant({ provider: 'azure_foundry', instrument: 'azure_ptu', endsOn: '2027-03-10', stranded: '30000', currency: 'USD' })
    // A MACC with no instrument on record is not counted as a PTU reservation.
    await forecastTenant({ provider: 'azure_foundry', instrument: null as never, endsOn: '2027-01-20', stranded: '900000', currency: 'USD' })
  })

  it('the raw sum the wave-2 query did would have refused this curve', async () => {
    const raw = [40000, 42000, 44000, 46000, 1806000, 30000]
    const share = 1806000 / raw.reduce((s, v) => s + v, 0)
    expect(share).toBeGreaterThan(0.3)
  })

  it('converts the TRY forecast through the dated fx_rate and renders the curve', async () => {
    const b = await m.briefing.briefing(sessionOf(providerA.id, authorityA, 'account_owner') as never)
    expect(b.ok).toBe(true)
    if (!b.ok) return
    expect(b.instrument).toBe('azure_ptu')
    expect(b.tenantCount).toBe(6)
    expect(b.fxRateDate).toBe('2026-09-13')
    expect(b.excludedNoFx).toBe(0)
    // January: 40k + 42k + 44k + 46k + (1,806,000 ÷ 43 = 42k) = 214k USD, five tenants —
    // published rounded to ten thousand (SECURITY-R1 SEC-022): 210k.
    expect(b.byMonth).toEqual([{ month: '2027-01', strandedP50Usd: '210000', tenantCount: 5 }])
    expect(b.withheldMonths).toBe(1)
    // SEC-022: the largest share is not handed to the page at all (share × total named that
    // customer's value); a cleared curve has none above the cap, by the rule.
    expect(b).not.toHaveProperty('maxTenantShare')
  })

  it('never hands a per-tenant figure to the page', async () => {
    const b = await m.briefing.briefing(sessionOf(providerA.id, authorityA, 'account_owner') as never)
    const text = JSON.stringify(b)
    for (const v of ['40000', '1806000', '30000', '900000']) expect(text).not.toContain(`"${v}`)
  })

  it('a forecast with no dated rate is excluded and counted — and the curve then refuses', async () => {
    // openai_gc for provider B: four USD tenants and one EUR tenant with no EUR rate on record.
    for (const v of ['20000', '21000', '22000', '23000']) {
      await forecastTenant({ provider: 'openai', instrument: 'openai_gc', endsOn: '2027-02-15', stranded: v, currency: 'USD' })
    }
    await forecastTenant({ provider: 'openai', instrument: 'openai_gc', endsOn: '2027-02-15', stranded: '21500', currency: 'EUR' })
    const b = await m.briefing.briefing(sessionOf(providerB.id, authorityB, 'account_owner') as never)
    expect(b).toMatchObject({ ok: false, instrument: 'openai_gc', excludedNoFx: 1 })
    if (b.ok) return
    expect(b.reasons).toContain('fewer_than_min_contributors')
  })
})

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.set(k, v)
  return f
}

describe('P5-G#4 · carve-out propose and sign replay on the idempotency key', () => {
  const IDLE = { status: 'idle' } as never

  it('a double submit of Propose writes one proposal and returns the first response', async () => {
    sessionState.current = sessionOf(providerA.id, authorityA, 'account_owner')
    const f = { idempotencyKey: 'provider-test-propose-0001', class: 'replay_class', capPerQuarter: '500000', capCurrency: 'USD', evidencePackAsConsentRecord: 'on' }
    const first = await m.carveOuts.proposeCarveOutAction(IDLE, form(f))
    const second = await m.carveOuts.proposeCarveOutAction(IDLE, form(f))
    expect(first.status).toBe('ok')
    // The replay is the stored response (the audit ref is minted once, on the first call).
    expect(second).toEqual({ status: 'ok', code: 'proposed', data: (first as { data: unknown }).data })
    const [n] = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM market.carve_out_proposal WHERE class = 'replay_class'`
    expect(n.n).toBe(1)

    // A new key is a new intent.
    const third = await m.carveOuts.proposeCarveOutAction(IDLE, form({ ...f, idempotencyKey: 'provider-test-propose-0002' }))
    expect(third.status).toBe('ok')
    const [n2] = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM market.carve_out_proposal WHERE class = 'replay_class'`
    expect(n2.n).toBe(2)
  })

  it('a double submit of Sign records one signature document; a fresh key is refused as already signed', async () => {
    sessionState.current = sessionOf(providerA.id, authorityA, 'account_owner')
    const proposed = await m.carveOuts.proposeCarveOutAction(IDLE, form({ idempotencyKey: 'provider-test-propose-sign', class: 'sign_class', evidencePackAsConsentRecord: 'on' }))
    expect(proposed.status).toBe('ok')
    const proposalId = (proposed as unknown as { data: { proposalId: string } }).data.proposalId

    // SECURITY-R1 SEC-031 (0803): a SECOND verified consent authority of the provider signs —
    // never the proposer. Registered here, not in the file's setup, so no other case sees it.
    const secondAuthority = await makeUser(db)
    await addMember(db, providerA.id, secondAuthority, 'account_owner')
    await db.migrator`
      INSERT INTO market.consent_authority (provider, instrument, provider_tenant_id, person_name, channel_established_independently, verified_at, provider_user_id)
      VALUES ('azure_foundry', 'azure_ptu', ${providerA.id}, 'A. Second Authority', true, ${EPOCH}, ${secondAuthority})`
    sessionState.current = sessionOf(providerA.id, secondAuthority, 'account_owner')

    const sign = { idempotencyKey: 'provider-test-sign-0001', proposalId }
    const first = await m.carveOuts.signCarveOutAction(IDLE, form(sign))
    const second = await m.carveOuts.signCarveOutAction(IDLE, form(sign))
    expect(first.status).toBe('ok')
    expect(second).toEqual({ status: 'ok', code: 'signed', data: { proposalId } })
    const [docs] = await db.migrator<{ n: number }[]>`
      SELECT count(*)::int AS n FROM core.document WHERE tenant_id = ${providerA.id} AND kind = 'carve_out_signature'`
    expect(docs.n).toBe(1)

    const again = await m.carveOuts.signCarveOutAction(IDLE, form({ ...sign, idempotencyKey: 'provider-test-sign-0002' }))
    expect(again).toMatchObject({ status: 'refused', code: 'proposal_not_signable' })
  })

  it('the engineer seat cannot propose', async () => {
    sessionState.current = sessionOf(providerA.id, engineerA, 'provider_engineer')
    const r = await m.carveOuts.proposeCarveOutAction(IDLE, form({ idempotencyKey: 'provider-test-propose-eng', class: 'eng_class', evidencePackAsConsentRecord: 'on' }))
    expect(r).toMatchObject({ status: 'refused', code: 'permission_denied' })
  })
})

describe('0801 · market.carve_out_proposal carries RLS on its proposing tenant', () => {
  let proposalId: string

  beforeAll(async () => {
    const [row] = await db.migrator<{ id: string }[]>`
      INSERT INTO market.carve_out_proposal (provider, instrument, class, proposed_by_tenant_id, proposed_by_user_id)
      VALUES ('azure_foundry', 'azure_ptu', 'rls_class', ${providerA.id}, ${authorityA}) RETURNING id`
    proposalId = row.id
  })

  const visible = (tenantId: string | null) =>
    db.as('app_tenant', { tenantId }, async (tx) => (await tx<{ n: number }[]>`SELECT count(*)::int AS n FROM market.carve_out_proposal WHERE id = ${proposalId}`)[0].n)

  it('the proposing provider reads its row; another provider, a customer and no tenant read nothing', async () => {
    expect(await visible(providerA.id)).toBe(1)
    expect(await visible(providerB.id)).toBe(0)
    expect(await visible(seller.id)).toBe(0)
    expect(await visible(null)).toBe(0)
  })

  it("another provider cannot sign or rewrite the row", async () => {
    const touched = await db.as('app_tenant', { tenantId: providerB.id }, async (tx) => (await tx`UPDATE market.carve_out_proposal SET note = 'x' WHERE id = ${proposalId}`).count)
    expect(touched).toBe(0)
  })

  it('a customer tenant cannot insert a proposal naming itself', async () => {
    const err = await db
      .as('app_tenant', { tenantId: seller.id }, (tx) => tx`INSERT INTO market.carve_out_proposal (provider, class, proposed_by_tenant_id) VALUES ('azure_foundry', 'x', ${seller.id})`)
      .then(() => null, (e: { code?: string }) => e)
    expect(err?.code).toBe('42501')
  })

  it('staff read and apply; the regulator reads', async () => {
    expect(await db.as('app_staff', {}, async (tx) => (await tx<{ n: number }[]>`SELECT count(*)::int AS n FROM market.carve_out_proposal WHERE id = ${proposalId}`)[0].n)).toBe(1)
    expect(await db.as('app_regulator', {}, async (tx) => (await tx<{ n: number }[]>`SELECT count(*)::int AS n FROM market.carve_out_proposal WHERE id = ${proposalId}`)[0].n)).toBe(1)
    // SECURITY-R1 SEC-031 (0803): staff UPDATE is the applied_* columns only — the desk cannot
    // rewrite a provider's proposal, not even its note.
    const note = await db.as('app_staff', {}, (tx) => tx`UPDATE market.carve_out_proposal SET note = 'desk saw it' WHERE id = ${proposalId}`).then(() => null, (e: { code?: string }) => e.code)
    expect(note).toBe('42501')
    // …but it reaches applied_at, where 0800's CHECK still refuses applying an unsigned row.
    const applyUnsigned = await db.as('app_staff', {}, (tx) => tx`UPDATE market.carve_out_proposal SET applied_at = ops.now() WHERE id = ${proposalId}`).then(() => null, (e: { code?: string }) => e.code)
    expect(applyUnsigned).toBe('23514')
  })
})

/* The assertion e2e/journeys/provider.spec.ts makes after the engineer confirms, at the
   query layer. The journey used to `page.reload()` in the same tick as the click, which
   cancelled the server action's POST in flight (gate round 2's trace: status -1, no
   timings), so the page it reloaded was reading a database that had never been written —
   the failure looked like a read-path defect and was not one. The write itself is
   E-transfers' `recordExecution` (proved end to end by tests/db/transfers.test.ts); what
   this package owns, and what the journey reads, is the other half: once
   `market.execution_confirmation` carries the row, /provider/executions/[sliceId] must drop
   the confirm form (`detail.confirmation` is no longer null) and <ExecutionChecklist> must
   drop its "waiting for the provider" line for the buyer's provider tenant reference. */
describe('the execution page mirrors market.execution_confirmation (19 §2; 20 §3)', () => {
  let confirmedSlice: string

  let listingId: string
  let authorityId: string

  beforeAll(async () => {
    listingId = await makeListing(db, seller.id, await makeCommitment(db, seller.id), await makeInstrumentRule(db), { state: 'listed' })
    confirmedSlice = await makeSlice(db, listingId, seller.id, buyer.id, { state: 'consented', units: '25.000000' })
    // `consented_at` is written by the transition, not by the insert: the page counts the
    // ten-business-day window off it, so the fixture carries the same stamp the real
    // `recordProviderResponse` would have left.
    await db.migrator`UPDATE market.slice SET consented_at = '2026-09-10T09:00:00Z' WHERE id = ${confirmedSlice}`
    const [ca] = await db.migrator<{ id: string }[]>`SELECT id FROM market.consent_authority WHERE provider_user_id = ${authorityA}`
    authorityId = ca.id
    await db.migrator`
      INSERT INTO market.consent_request (tenant_id, listing_id, slice_id, authority_id, channel, sent_at, state, responded_at)
      VALUES (${seller.id}, ${listingId}, ${confirmedSlice}, ${authorityId}, 'email', '2026-09-08T09:00:00Z', 'consented', '2026-09-10T09:00:00Z')`
  })

  const asEngineer = () => m.executions.executionDetail(sessionOf(providerA.id, engineerA, 'provider_engineer') as never, confirmedSlice)

  it('while nothing is confirmed the page keeps the checklist open and the form on screen', async () => {
    const before = await asEngineer()
    expect(before).toMatchObject({ sliceId: confirmedSlice, state: 'consented', confirmation: null })
    // The ten-business-day window the page counts down (20 §3), off the consent, not "now".
    expect(before?.windowDeadline).toBe('2026-09-24') // consent on Thu 10 Sep + 10 US business days
  })

  it('the confirmation row is what takes the form away and fills the buyer reference', async () => {
    const [doc] = await db.migrator<{ id: string }[]>`
      INSERT INTO core.document (tenant_id, kind, storage_key, sha256, uploaded_by)
      VALUES (${seller.id}, 'execution_confirmation', 'mock://provider-test/execution', repeat('a', 64), ${engineerA}) RETURNING id`
    // `confirmed_by_authority_id` is not decoration: `provider_r` on the table (0013) keys
    // the provider's whole read on it, so a confirmation written without it is invisible to
    // the provider that performed it. `recordExecution` sets it from the slice's parties.
    await db.migrator`
      INSERT INTO market.execution_confirmation (tenant_id, listing_id, slice_id, confirmed_at, confirmed_by_authority_id, op_provisioned,
                                                 op_billing_reattributed, op_obligation_netted, buyer_provider_tenant_ref, document_id)
      VALUES (${seller.id}, ${listingId}, ${confirmedSlice}, '2026-09-12T09:00:00Z', ${authorityId}, true, true, true, 'buyer-04-azure-tenant', ${doc.id})`

    const after = await asEngineer()
    expect(after?.confirmation).toMatchObject({
      opProvisioned: true,
      opBillingReattributed: true,
      opObligationNetted: true,
      buyerProviderTenantRef: 'buyer-04-azure-tenant',
      confirmedAt: '2026-09-12T09:00:00.000Z',
    })
  })

  it('a second provider still reads none of it', async () => {
    expect(await m.executions.executionDetail(sessionOf(providerB.id, authorityB, 'account_owner') as never, confirmedSlice)).toBeNull()
  })
})
