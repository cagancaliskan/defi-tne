/* SELL IN ONE SCREEN, end to end against a clone (Round 3 · Stage 4, plan 3b): `sellAction`
   runs the existing steps in order — the draft, the declaration from ONE question, the poll, the
   corridor, the screen, the precheck, the signed offer, the move to the market — and every
   outcome lands where the plan says.

     · "No" fills the declaration (nothing unusual, the channel given, acquired when the
       commitment started) and the offer goes on the market; the listing carries
       commitment_check 'verified' (0402, derived by the database); every step wrote its own
       audit row `{ via: 'listing.sell' }`;
     · an UNVERIFIED commitment sells (founder, 9 Oct 2026) — its committed rate inside the
       sanity band — and the offer says 'auto'; "Yes" with a note goes to compliance, and the
       offer is made and WAITS (0402's provenance_review_pending; 0913 widened manual_review);
     · a committed rate far from the list rate is refused before any draft exists
       (`committed_rate_out_of_range`);
     · a credit broker chip ends the offer on the declaration (0009's trigger);
     · a red price ends it, and the signed declaration stays (R1);
     · a weak instrument with no probe receipt is HELD FOR THE DESK: signed, parked at intake;
     · a commitment with no committed rate: Sell saves the rate first through the term flow;
     · a second press on a desk-held offer answers the same hold and signs nothing twice.

   The application modules read DATABASE_URL at import, so the clone's URLs are installed before
   they are imported (dynamic imports in beforeAll), as in tests/db/seller-floor. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { testDatabase } from '../helpers/db'
import { addMember, makeCommitment, makeInstrumentRule, makeTenant, makeUser, singletonTenant } from '../helpers/factories'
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
        ? { tenantId: s.organizationId, orgType: s.orgType, dbRole: DB_ROLE[s.orgType], role: s.role, kybTier: s.kybTier, userId: s.userId, accountKind: 'company', grants: [], activeMembers: 2 }
        : null,
    dbRoleFor: (orgType: string) => DB_ROLE[orgType],
  }
})
vi.mock('next/cache', () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }))

const LABEL = 'provenance_sell'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`
const EPOCH = '2026-09-14T09:00:00.000Z' // a Monday

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

type Mod = {
  client: typeof import('@/lib/db/client')
  adapters: typeof import('@/adapters')
  wizard: typeof import('@/lib/actions/market-seller/wizard')
  sell: typeof import('@/lib/queries/market-seller/sell')
  sql: typeof import('@/lib/queries/market-seller/sql')
  provenance: typeof import('@/lib/actions/compliance/provenance')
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
    client: await import('@/lib/db/client'),
    adapters: await import('@/adapters'),
    wizard: await import('@/lib/actions/market-seller/wizard'),
    sell: await import('@/lib/queries/market-seller/sell'),
    sql: await import('@/lib/queries/market-seller/sql'),
    provenance: await import('@/lib/actions/compliance/provenance'),
  }
  await setClock(EPOCH)
  await m.adapters.adapters()
  // The list rates the corridor and the committed-rate check read (one per instrument).
  await db.migrator`INSERT INTO register.instrument_list_rate (instrument, region, unit, rate, currency, rate_basis, source_uri, observed_at, effective_from)
                    VALUES ('azure_ptu', 'global', 'PTU-month', 150, 'USD', 'list', 'test://list', '2026-09-01T00:00:00Z', '2026-01-01T00:00:00Z'),
                           ('openai_gc', 'global', 'USD', 1, 'USD', 'list', 'test://list', '2026-09-01T00:00:00Z', '2026-01-01T00:00:00Z')`
}, 60_000)

afterAll(async () => {
  await m?.client.closeDb()
})

beforeEach(async () => {
  await setClock(EPOCH)
  sessionState.current = null
})

let seq = 0
const key = (s: string) => `sell-${s}-${++seq}-${Math.random().toString(36).slice(2, 8)}`
const IDLE = { status: 'idle' } as const

function form(fields: Record<string, string | undefined>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) if (v !== undefined) f.set(k, v)
  return f
}

type World = { seller: string; signer: string; commitment: string }

const rules: { azure?: string; openai?: string } = {}

/** A US seller at T2, its finality and payout, a person who can consent for the provider, and a
 *  commitment the mock provider confirms 1,000 units of. */
async function world(over: { provider?: 'azure_foundry' | 'openai'; verified?: boolean } = {}): Promise<World> {
  const provider = over.provider ?? 'azure_foundry'
  const instrument = provider === 'openai' ? 'openai_gc' : 'azure_ptu'
  const seller = await makeTenant(db, { kybTier: 'T2', jurisdiction: 'US', taxResidency: 'US' })
  const signer = await makeUser(db)
  await addMember(db, seller.id, signer, 'signing_officer')
  await db.migrator`INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction, added_at, verified_at)
                    VALUES (${seller.id}, ${`acct_${seller.slug}`}, 'Seller', 'US', '2026-09-01T00:00:00Z', '2026-09-01T00:00:00Z')`
  await db.migrator`INSERT INTO core.acknowledgement (tenant_id, kind, version, signed_by) VALUES (${seller.id}, 'finality', 'v1', ${signer})`

  if (!rules.azure) {
    rules.azure = await makeInstrumentRule(db)
    rules.openai = await makeInstrumentRule(db, { instrument: 'openai_gc', priceMode: 'rfq' })
    await db.migrator`UPDATE market.instrument_rule SET provider = 'openai', unit = 'USD' WHERE id = ${rules.openai}`
    const authority = await makeTenant(db, { orgType: 'provider' })
    const person = await makeUser(db)
    await addMember(db, authority.id, person, 'account_owner')
    for (const [p, i] of [['azure_foundry', 'azure_ptu'], ['openai', 'openai_gc']]) {
      await db.migrator`
        INSERT INTO market.consent_authority (provider, instrument, provider_tenant_id, person_name, email, channel_established_independently, verified_at, provider_user_id, active)
        VALUES (${p}::register.provider_kind, ${i}::market.instrument_kind, ${authority.id}, 'Authority', ${`authority-${p}@example.com`}, true, '2026-01-01T00:00:00Z', ${person}, true)`
    }
  }

  const commitment = await makeCommitment(db, seller.id, { provider, verified: over.verified })
  if (provider === 'openai') {
    await db.migrator`UPDATE register.commitment SET kind = 'prepaid_credit', committed_rate = 1, committed_rate_unit = 'per_usd' WHERE id = ${commitment}`
  }
  const a = await m.adapters.adapters()
  await a.attestation.arm({ commitmentRef: commitment, instrument, remaining: '1000.000000', remainingUnit: instrument === 'openai_gc' ? 'USD' : 'PTU-month' })
  return { seller: seller.id, signer, commitment }
}

function sellerSession(w: World) {
  return {
    sessionId: 's-seller', userId: w.signer, name: 'Sena Seller', email: 'seller@example.com', status: 'active', locale: 'en',
    organizationId: w.seller, organizationName: 'Seller', role: 'signing_officer', orgType: 'customer', kybTier: 'T2', memberships: [], impersonatedBy: null, ip: null,
  }
}
const ctxOf = (w: World) =>
  ({ tenantId: w.seller, userId: w.signer, orgType: 'customer', dbRole: 'app_tenant', role: 'signing_officer', kybTier: 'T2', grants: [], accountKind: 'company', activeMembers: 2 }) as never

/** A price in the middle of the corridor the Sell screen previews for this commitment. */
async function midCorridor(w: World): Promise<string> {
  const p = await m.sql.asSeller(ctxOf(w), (tx) => m.sell.sellPreview(tx, { commitmentId: w.commitment, today: '2026-09-14' }))
  if (!p.corridor || p.corridor.kind !== 'open') throw new Error(`no open corridor: ${JSON.stringify(p.corridor)}`)
  return p.corridor.view.floor.plus(p.corridor.view.ceiling).div(2).toDecimalPlaces(4).toString()
}

type AnyState = { status: string; code?: string; detail?: string; next?: string; fields?: Record<string, string> }
const sell = async (w: World, fields: Record<string, string | undefined>) => {
  sessionState.current = sellerSession(w)
  return (await m.wizard.sellAction(IDLE, form({ idempotencyKey: key('sell'), confirm: 'on', ...fields }))) as AnyState
}

async function newest(w: World): Promise<{ id: string; state: string; exit_reason: string | null; commitment_check: string } | undefined> {
  const [r] = await db.migrator<{ id: string; state: string; exit_reason: string | null; commitment_check: string }[]>`
    SELECT id::text, state::text, exit_reason, commitment_check FROM market.listing WHERE commitment_id = ${w.commitment} ORDER BY intake_at DESC, id LIMIT 1`
  return r
}

async function declaration(listing: string) {
  const [r] = await db.migrator<{ manual_review: boolean; note: string | null; channel: string | null; acquisition_date: string | null; no_dispute: boolean; from_credit_broker: boolean }[]>`
    SELECT manual_review, note, channel, acquisition_date::text AS acquisition_date, no_dispute, from_credit_broker
      FROM compliance.provenance_declaration WHERE listing_id = ${listing}`
  return r
}

describe('sellAction — "No", and the offer goes on the market', () => {
  it('fills the declaration, lists the offer, opens the transfer sheet, and writes every step\'s row', async () => {
    const w = await world()
    const price = await midCorridor(w)
    const out = await sell(w, { commitmentId: w.commitment, units: '10', price, unusual: 'no', channel: 'direct_provider' })
    expect(out, JSON.stringify(out)).toMatchObject({ status: 'ok', code: 'listed' })
    expect(out.next).toMatch(/sheet=transfer/)

    const l = await newest(w)
    expect(l).toMatchObject({ state: 'listed', commitment_check: 'verified' })
    expect(await declaration(l!.id)).toMatchObject({ manual_review: false, note: null, channel: 'direct_provider', acquisition_date: '2026-01-01', no_dispute: true, from_credit_broker: false })

    const rows = await db.migrator<{ action: string; via: string | null }[]>`
      SELECT action, detail->>'via' AS via FROM ops.audit_event
       WHERE resource_type = 'listing' AND resource_id = ${l!.id} ORDER BY id`
    const via = rows.filter((r) => r.via === 'listing.sell').map((r) => r.action)
    for (const a of ['listing.create', 'listing.provenance.declare', 'attestation.poll', 'spread.compute', 'screen.run', 'listing.wizard.precheck', 'listing.schedule.sign']) {
      expect(via, `${a} in ${via.join(', ')}`).toContain(a)
    }
    expect(rows.map((r) => r.action)).toContain('listing.sell')

    // The offer document carries the ask (null on a desk offer) and what stood behind it.
    const [doc] = await db.migrator<{ storage_key: string }[]>`
      SELECT storage_key FROM core.document WHERE tenant_id = ${w.seller} AND kind = 'seller_slice_schedule' ORDER BY uploaded_at DESC LIMIT 1`
    const bytes = await (await m.adapters.adapters()).blobs.get(doc.storage_key)
    const schedule = JSON.parse(new TextDecoder().decode(bytes as Uint8Array)) as Record<string, unknown>
    expect(schedule).toMatchObject({ document: 'seller_slice_schedule', listing_id: l!.id, commitment_check: 'verified' })
    expect('ask' in schedule).toBe(true)
  })

  it('no default: the answer is required, and so is the channel when no provider account is linked', async () => {
    const w = await world()
    const price = await midCorridor(w)
    expect(await sell(w, { commitmentId: w.commitment, units: '10', price })).toMatchObject({ status: 'invalid' })
    const noChannel = await sell(w, { commitmentId: w.commitment, units: '10', price, unusual: 'no' })
    expect(noChannel).toMatchObject({ status: 'invalid' })
    expect(noChannel.fields).toHaveProperty('channel')
  })

  it('the seat must hold the listing verb too: a finops seat is refused before anything is written', async () => {
    const w = await world()
    sessionState.current = { ...sellerSession(w), role: 'finops' }
    const out = (await m.wizard.sellAction(IDLE, form({ idempotencyKey: key('perm'), confirm: 'on', commitmentId: w.commitment, units: '1', price: '100', unusual: 'no', channel: 'direct_provider' }))) as AnyState
    expect(out.status).toBe('refused')
    expect(await newest(w)).toBeUndefined()
  })
})

describe('sellAction — an unverified commitment, and a declaration compliance must read', () => {
  it('sells without the second person; "Yes" with a note makes the offer and it waits; the offer says auto', async () => {
    const w = await world({ verified: false })
    const price = await midCorridor(w)
    const out = await sell(w, { commitmentId: w.commitment, units: '10', price, unusual: 'yes', note: 'Bought through a reseller in March.', channel: 'provider_reseller' })
    expect(out, JSON.stringify(out)).toMatchObject({ status: 'ok', code: 'offer_waiting' })
    const l = await newest(w)
    expect(l).toMatchObject({ state: 'consent_precheck', commitment_check: 'auto' })
    expect(await declaration(l!.id)).toMatchObject({ manual_review: true, note: 'Bought through a reseller in March.', channel: 'provider_reseller' })
    const p = await m.sql.asSeller(ctxOf(w), (tx) => m.sell.sellPreview(tx, { listingId: l!.id, today: '2026-09-14' }))
    expect(p.sourceReviewOpen).toBe(true)
    expect(p.offerSignedAt).toMatch(/Z$/)

    // Compliance decides on the answers AND the note: its audit row names what sent it there,
    // and a cleared declaration lifts the hold (the offer is advanced by the listing_advance job).
    const staff = await singletonTenant(db, 'te_staff')
    const analyst = await makeUser(db)
    await addMember(db, staff.id, analyst, 'compliance')
    const [d] = await db.migrator<{ id: string }[]>`SELECT id::text FROM compliance.provenance_declaration WHERE listing_id = ${l!.id}`
    sessionState.current = {
      sessionId: 's-compliance', userId: analyst, name: 'Ana Analyst', email: 'analyst@example.com', status: 'active', locale: 'en',
      organizationId: staff.id, organizationName: 'T&E', role: 'compliance', orgType: 'te_staff', kybTier: 'T3', memberships: [], impersonatedBy: null, ip: null,
    }
    expect(await m.provenance.decideProvenanceAction({ status: 'idle' } as never, form({ idempotencyKey: key('decide'), declarationId: d.id, decision: 'cleared' }))).toMatchObject({ status: 'ok' })
    const [row] = await db.migrator<{ detail: Record<string, unknown> }[]>`
      SELECT detail FROM ops.audit_event WHERE action = 'compliance.provenance.decide' AND resource_id = ${d.id} ORDER BY id DESC LIMIT 1`
    expect(row?.detail).toMatchObject({ decision: 'cleared', reasons: 'note' })
    const after = await m.sql.asSeller(ctxOf(w), (tx) => m.sell.sellPreview(tx, { listingId: l!.id, today: '2026-09-14' }))
    expect(after.sourceReviewOpen).toBe(false)
  })

  it('a chip for a dispute holds the offer the same way', async () => {
    const w = await world()
    const out = await sell(w, { commitmentId: w.commitment, units: '5', price: await midCorridor(w), unusual: 'yes', dispute: 'on', channel: 'direct_provider' })
    expect(out).toMatchObject({ status: 'ok', code: 'offer_waiting' })
    expect(await declaration((await newest(w))!.id)).toMatchObject({ manual_review: true, no_dispute: false })
  })

  it('a committed rate far from the list rate is refused before any draft exists', async () => {
    const w = await world({ verified: false })
    await db.migrator`UPDATE register.commitment SET committed_rate = 10 WHERE id = ${w.commitment}`
    const out = await sell(w, { commitmentId: w.commitment, units: '10', price: '100', unusual: 'no', channel: 'direct_provider' })
    expect(out).toMatchObject({ status: 'refused', code: 'committed_rate_out_of_range', detail: 'floor' })
    expect(await newest(w)).toBeUndefined()
  })
})

describe('sellAction — the offers that end', () => {
  it('a credit broker ends the offer on the declaration', async () => {
    const w = await world()
    const out = await sell(w, { commitmentId: w.commitment, units: '5', price: await midCorridor(w), unusual: 'yes', creditBroker: 'on', channel: 'other' })
    expect(out).toMatchObject({ status: 'refused', code: 'credit_broker' })
    expect(await newest(w)).toMatchObject({ state: 'rejected', exit_reason: 'credit_broker' })
  })

  it('a red price ends the offer, and its signed declaration stays (R1)', async () => {
    const w = await world()
    // All-in = price + the provider bill (take-or-pay: the committed rate, 120) against a list of
    // 150: a price of −110 screens an all-in of 10, far below any floor.
    const out = await sell(w, { commitmentId: w.commitment, units: '5', price: '-110', unusual: 'no', channel: 'direct_provider' })
    expect(out).toMatchObject({ status: 'refused', code: 'stolen_inventory_red' })
    const l = await newest(w)
    expect(l).toMatchObject({ state: 'rejected', exit_reason: 'stolen_inventory_red' })
    expect(await declaration(l!.id)).toMatchObject({ manual_review: false })
  })
})

describe('sellAction — a weak instrument with no probe receipt is held for the desk', () => {
  it('runs every check, signs the offer, and parks it at intake for the desk\'s ownership check', async () => {
    const w = await world({ provider: 'openai' })
    const price = await midCorridor(w)
    const out = await sell(w, { commitmentId: w.commitment, units: '100', price, unusual: 'no', channel: 'direct_provider' })
    expect(out, JSON.stringify(out)).toMatchObject({ status: 'ok', code: 'held_for_desk' })
    const l = await newest(w)
    expect(l?.state).toBe('intake')
    const [r] = await db.migrator<{ corridor: string | null; band: string | null; transfer_by: string | null }[]>`
      SELECT corridor_status::text AS corridor, screen_band::text AS band, transfer_by::text AS transfer_by FROM market.listing WHERE id = ${l!.id}`
    expect(r.corridor).toBe('open')
    expect(r.band).not.toBeNull()
    expect(r.transfer_by).not.toBeNull()
    const p = await m.sql.asSeller(ctxOf(w), (tx) => m.sell.sellPreview(tx, { listingId: l!.id, today: '2026-09-14' }))
    expect(p.facts?.attestation).toBe('needs_probe_receipt')
    expect(p.offerSignedAt).toMatch(/Z$/)

    // Nothing here moves a desk-held offer on: a second press answers the same hold, the offer
    // stays at intake until the desk's attest, and the schedule it signed is not signed again.
    const schedules = () => db.migrator`SELECT 1 FROM core.document WHERE tenant_id = ${w.seller} AND kind = 'seller_slice_schedule' AND storage_key LIKE ${`listing/${l!.id}/seller-schedule/%`}`
    expect((await schedules()).length).toBe(1)
    const again = await sell(w, { listingId: l!.id })
    expect(again, JSON.stringify(again)).toMatchObject({ status: 'ok', code: 'held_for_desk' })
    expect((await newest(w))?.state).toBe('intake')
    expect((await schedules()).length).toBe(1)
  })
})

describe('sellAction — the committed rate, when the commitment has none', () => {
  const unrated = async () => {
    const w = await world()
    await db.migrator`UPDATE register.commitment SET committed_rate = NULL, committed_rate_unit = NULL, committed_rate_currency = NULL, terms_pending = ARRAY['committed_rate'] WHERE id = ${w.commitment}`
    return w
  }

  it('a seat that does not edit commitments is refused, and nothing is saved or started', async () => {
    const w = await unrated()
    const out = await sell(w, { commitmentId: w.commitment, units: '5', price: '140', committedRate: '120', unusual: 'no', channel: 'direct_provider' })
    expect(out).toMatchObject({ status: 'refused', code: 'committed_rate_missing' })
    expect(await newest(w)).toBeUndefined()
  })

  it('is saved first through the term flow by a seat that may, then the offer goes on', async () => {
    const w = await unrated()
    // An owner holding the sign authority: both verbs (lib/auth/roles.ts authorityFor).
    sessionState.current = { ...sellerSession(w), role: 'owner', grants: ['sign'] }
    // The price sits under the ceiling the typed rate gives (list 150 − committed 120 − buyer fee):
    // above it Sell refuses `price_outside_corridor` (20 §5; the transfer walk, Z9).
    const out = (await m.wizard.sellAction(IDLE, form({ idempotencyKey: key('rate'), confirm: 'on', commitmentId: w.commitment, units: '5', price: '20', committedRate: '120', unusual: 'no', channel: 'direct_provider' }))) as AnyState
    expect(out, JSON.stringify(out)).toMatchObject({ status: 'ok', code: 'listed' })
    const [c] = await db.migrator<{ rate: string | null; pending: string[] }[]>`SELECT committed_rate::text AS rate, terms_pending AS pending FROM register.commitment WHERE id = ${w.commitment}`
    expect(c.rate).toBe('120.0000000000')
    expect(c.pending).not.toContain('committed_rate')
    const [row] = await db.migrator<{ detail: Record<string, unknown> }[]>`
      SELECT detail FROM ops.audit_event WHERE action = 'register.commitment.save' AND resource_type = 'commitment' AND resource_id = ${w.commitment}`
    expect(row?.detail).toMatchObject({ via: 'listing.sell', outcome: 'ok' })
  })
})
