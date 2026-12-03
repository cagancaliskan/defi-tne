/* Round 3 · Stage 5 (plan 3d; ADR-0015) · after delivery nothing to sign — against a real database,
   through the real doors: Buy (`bidLift`) → the provider's consent → the delivery → the
   `settlement_run` job → the `evidence_assembly` job.

   What is held here:
     · a posted offer's payout names no signer and opens no envelope: the settled price is an
       UNSIGNED record (`signers: []`, `price_mode: 'posted'`), and signing it is `not_a_signer`;
     · with no standing broker statement in force the job seals nothing (and refuses nothing);
       Desk › Today's facts say a statement is due and count the proof that waits;
     · the desk lead signs the statement (ninety days, Esign-signed, under the desk's organisation)
       and the next run seals the pack with no press: complete, attested by the desk lead who
       signed the statement at the instant they signed it, and its manifest cites the signed offer
       (with its ask), the buyer order (also the buyer schedule), the consent letter and record,
       the delivery confirmation, the settlement, the unsigned settled price, `commitment_verified`
       and the standing statement; the index administrator can then print it (`venue_print`);
     · a signed offer whose ask is not the trade price is `posted_price_unproven`: the pack stays
       open, the refusal is on the slice's chain, and Today shows the desk a `proof` row for it;
     · a desk deal is never the job's: it keeps its signatures and the desk lead's press.

   The application modules read DATABASE_URL at import, so the clone's URLs are installed in the
   environment BEFORE they are imported (dynamic imports in beforeAll). */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { canonicalJson } from '@/domain/audit'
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

const LABEL = 'evidence_assembly'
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
  transferJobs: typeof import('@/lib/jobs/transfers')
  assembly: typeof import('@/lib/jobs/evidence-assembly')
  statement: typeof import('@/lib/actions/desk/standing-statement')
  statementAction: typeof import('@/lib/actions/desk/standing-statement-action')
  deskFacts: typeof import('@/lib/queries/desk/transfer')
  client: typeof import('@/lib/db/client')
  adapters: typeof import('@/adapters')
  buyerBrowse: typeof import('@/lib/actions/market-buyer/browse')
  withSession: typeof import('@/lib/db/withSession')
  actor: typeof import('@/lib/actions/transfers/actor')
  indexRead: typeof import('@/lib/queries/index/read')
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
    transferJobs: await import('@/lib/jobs/transfers'),
    assembly: await import('@/lib/jobs/evidence-assembly'),
    statement: await import('@/lib/actions/desk/standing-statement'),
    statementAction: await import('@/lib/actions/desk/standing-statement-action'),
    deskFacts: await import('@/lib/queries/desk/transfer'),
    client: await import('@/lib/db/client'),
    adapters: await import('@/adapters'),
    buyerBrowse: await import('@/lib/actions/market-buyer/browse'),
    withSession: await import('@/lib/db/withSession'),
    actor: await import('@/lib/actions/transfers/actor'),
    indexRead: await import('@/lib/queries/index/read'),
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
  await db.migrator`UPDATE market.consent_authority SET active = false WHERE active`
})

let seq = 0
const key = (s: string) => `test-${s}-${++seq}-${Math.random().toString(36).slice(2, 8)}`
const IDLE = { status: 'idle' } as const

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.set(k, v)
  return f
}

type Instrument = 'azure_ptu' | 'vertex_gsu' | 'neocloud_top' | 'anthropic_pt'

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
  staffOrg: string
  listing: string
  offer: { id: string; sha256: string }
  instrument: Instrument
}

/** A posted offer at an ask of 50 USD; its signed offer carries `offerAsk` (50 unless a test
 *  breaks the agreement between the offer and the trade). One verified authority for the
 *  instrument, so the buyer's press asks the provider at once. */
async function postedWorld(instrument: Instrument, offerAsk = '50.0000000000'): Promise<World> {
  const seller = await makeTenant(db, { kybTier: 'T2', jurisdiction: 'US', taxResidency: 'US' })
  const buyer = await makeTenant(db, { kybTier: 'T1', jurisdiction: 'GB', taxResidency: 'GB' })
  const provider = await makeTenant(db, { orgType: 'provider' })
  const staff = await singletonTenant(db, 'te_staff')
  const sellerSigner = await makeUser(db)
  const buyerOfficer = await makeUser(db, { name: 'Buyer Person', email: `buyer-${seq}-${Math.random().toString(36).slice(2, 6)}@example.com` })
  const authorityUser = await makeUser(db)
  const engineer = await makeUser(db)
  const desk = await makeUser(db)
  const deskLead = await makeUser(db, { name: 'Desk Lead', email: `lead-${seq}-${Math.random().toString(36).slice(2, 6)}@example.com` })
  await addMember(db, seller.id, sellerSigner, 'signing_officer')
  await addMember(db, buyer.id, buyerOfficer, 'buyer_officer')
  await addMember(db, provider.id, authorityUser, 'account_owner')
  await addMember(db, provider.id, engineer, 'provider_engineer')
  await addMember(db, staff.id, desk, 'desk')
  await addMember(db, staff.id, deskLead, 'desk_lead')

  await db.migrator`INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction, added_at, verified_at)
                    VALUES (${seller.id}, ${`acct_${seller.slug}`}, 'Seller', 'US', '2026-09-01T00:00:00Z', '2026-09-01T00:00:00Z')`
  await db.migrator`INSERT INTO market.buyer_payment_method (tenant_id, processor_ref, brand, last4, verified_at, active)
                    VALUES (${buyer.id}, ${`pm_${buyer.slug}`}, 'visa', '4242', '2026-09-01T00:00:00Z', true)`
  await db.migrator`INSERT INTO core.acknowledgement (tenant_id, kind, version, signed_by) VALUES (${buyer.id}, 'mirror_intermediation_ban', 'v1', ${buyerOfficer})`
  await db.migrator`INSERT INTO register.provider_account (tenant_id, provider, external_account_id, display_name, adapter)
                    VALUES (${buyer.id}, 'azure_foundry', ${`sub-${buyer.slug}`}, 'Buyer Azure', 'azure_cm_export')`

  const commitment = await makeCommitment(db, seller.id)
  const rule = await makeInstrumentRule(db, { priceMode: 'posted', instrument })
  const listing = await makeListing(db, seller.id, commitment, rule, { state: 'listed', divisible: true, priceMode: 'posted', units: '1000.000000', jurisdictionPair: 'US-GB' })
  await db.migrator`UPDATE market.listing SET ask = 50.0000000000, ask_currency = 'USD' WHERE id = ${listing}`

  const offerBody = { document: 'seller_slice_schedule', listing_id: listing, price_mode: 'posted', ask: offerAsk, ask_currency: 'USD', signed_by: sellerSigner }
  const a = await m.adapters.adapters()
  const put = await a.blobs.put(`listing/${listing}/seller-schedule`, new TextEncoder().encode(canonicalJson(offerBody as never)), 'application/json')
  const [offer] = await db.migrator<{ id: string }[]>`
    INSERT INTO core.document (tenant_id, kind, storage_key, sha256, byte_size, mime, uploaded_by, uploaded_at)
    VALUES (${seller.id}, 'seller_slice_schedule', ${put.storageKey}, ${put.sha256}, ${put.byteSize}, 'application/json', ${sellerSigner}, '2026-09-10T00:00:00Z')
    RETURNING id::text AS id`
  await a.attestation.arm({ commitmentRef: commitment, instrument, remaining: '1000.000000', remainingUnit: 'PTU-month' })
  await db.migrator`
    INSERT INTO market.consent_authority (provider, instrument, provider_tenant_id, person_name, email, channel_established_independently, verified_at, provider_user_id, active)
    VALUES ('azure_foundry', ${instrument}::market.instrument_kind, ${provider.id}, 'Authority', ${`authority-${instrument}-${seq}@example.com`}, true, '2026-01-01T00:00:00Z', ${authorityUser}, true)`

  return {
    seller: seller.id, buyer: buyer.id, provider: provider.id, sellerSigner, buyerOfficer, authorityUser, engineer, desk, deskLead,
    staffOrg: staff.id, listing, offer: { id: offer.id, sha256: put.sha256 }, instrument,
  }
}

function expectOk(s: { status: string }): void {
  if (s.status !== 'ok') throw new Error(`expected ok, got ${JSON.stringify(s)}`)
}

/** Buy → the provider consents → delivered → the settlement run pays: a settled posted trade. */
async function settledPosted(w: World): Promise<string> {
  sessionState.current = {
    sessionId: 's-buyer', userId: w.buyerOfficer, name: 'Buyer Person', email: 'buyer@example.com', status: 'active', locale: 'en',
    organizationId: w.buyer, organizationName: 'Buyer', role: 'buyer_officer', orgType: 'customer', kybTier: 'T1', memberships: [], impersonatedBy: null, ip: null,
  }
  const r = await m.buyerBrowse.bidLift(IDLE, form({ idempotencyKey: key('lift'), listingId: w.listing, units: '10', expectedAsk: '50' }))
  expect(r, JSON.stringify(r)).toMatchObject({ status: 'ok' })
  sessionState.current = null
  const [slice] = await db.migrator<{ id: string; state: string }[]>`SELECT id::text AS id, state::text AS state FROM market.slice WHERE listing_id = ${w.listing}`
  expect(slice.state).toBe('consent_requested')
  expectOk(await m.consent.recordProviderResponse({ sliceId: slice.id, outcome: 'consented' }, { userId: w.authorityUser, role: 'account_owner', tenantId: w.provider, orgType: 'provider', idempotencyKey: key('auth') }))
  await advanceDays(1)
  expectOk(
    await m.execution.recordExecution(
      { sliceId: slice.id, opProvisioned: true, opBillingReattributed: true, opObligationNetted: true, buyerProviderTenantRef: 'azure/sub-buyer' },
      { userId: w.engineer, role: 'provider_engineer', tenantId: w.provider, orgType: 'provider', idempotencyKey: key('eng') },
    ),
  )
  await advanceDays(2) // past the first-payout hold
  await m.transferJobs.settlementRun()
  const [after] = await db.migrator<{ state: string }[]>`SELECT state::text AS state FROM market.slice WHERE id = ${slice.id}`
  expect(after.state).toBe('settled')
  return slice.id
}

const packOf = async (slice: string) =>
  (await db.migrator<{ complete: boolean; completed_at: Date | null; manifest: Record<string, unknown> | null; attested_by: string | null; attested_at: Date | null; buyer_schedule: string | null; settled_price: string | null }[]>`
    SELECT complete, completed_at, manifest, broker_not_principal_attested_by::text AS attested_by, broker_not_principal_attested_at AS attested_at,
           buyer_schedule_document_id::text AS buyer_schedule, settled_price_document_id::text AS settled_price
      FROM market.evidence_pack WHERE slice_id = ${slice}`)[0]

function deskSession(w: World, lead = false) {
  return {
    sessionId: lead ? 's-lead' : 's-desk', userId: lead ? w.deskLead : w.desk, name: lead ? 'Desk Lead' : 'Desk', email: 'staff@example.com', status: 'active', locale: 'en',
    organizationId: w.staffOrg, organizationName: 'T&E', role: lead ? 'desk_lead' : 'desk', orgType: 'te_staff', kybTier: 'T0', memberships: [], impersonatedBy: null, ip: null,
    grants: [], stepUpAt: null,
  }
}

describe('after delivery, nothing to sign (ADR-0015)', () => {
  let w: World
  let slice: string

  it('the payout names no signer: the settled price is an unsigned record, and nobody may sign it', async () => {
    w = await postedWorld('azure_ptu')
    slice = await settledPosted(w)
    const pack = await packOf(slice)
    expect(pack.settled_price).toBeTruthy()
    expect(pack.completed_at).toBeNull()
    const [doc] = await db.migrator<{ storage_key: string; sha256: string }[]>`SELECT storage_key, trim(sha256) AS sha256 FROM core.document WHERE id = ${pack.settled_price}`
    const a = await m.adapters.adapters()
    const body = JSON.parse(new TextDecoder().decode((await a.blobs.get(doc.storage_key)) as Uint8Array)) as Record<string, unknown>
    expect(body).toMatchObject({ slice_id: slice, price_mode: 'posted', signers: [] })
    expect((await db.migrator`SELECT 1 FROM core.esign_envelope WHERE document_sha256 = ${doc.sha256}`).length).toBe(0)
    const sign = await m.evidence.signSettledPrice({ sliceId: slice }, { userId: w.sellerSigner, role: 'signing_officer', tenantId: w.seller, orgType: 'customer', idempotencyKey: key('s') })
    expect(sign).toMatchObject({ status: 'refused', code: 'not_a_signer' })
  })

  it('with no standing statement in force the job seals nothing, refuses nothing, and Today says one is due', async () => {
    const before = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.audit_event WHERE action = 'evidence.complete' AND resource_id = ${slice}`
    const run = await m.assembly.evidenceAssembly()
    expect(run.detail.statementInForce).toBe(false)
    expect(run.detail.waiting.broker_attestation_missing).toBeGreaterThanOrEqual(1)
    expect(run.changed).toBe(0)
    expect((await packOf(slice)).completed_at).toBeNull()
    const after = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.audit_event WHERE action = 'evidence.complete' AND resource_id = ${slice}`
    expect(after[0].n).toBe(before[0].n)

    const facts = await m.deskFacts.deskTodayFacts(deskSession(w) as never)
    expect(facts.statement.validUntil).toBeNull()
    expect(facts.statement.waiting).toBeGreaterThanOrEqual(1)
    const row = facts.slices.find((s) => s.id === slice)
    expect(row).toMatchObject({ state: 'settled', priceMode: 'posted', assemblyRefused: false })
  })

  it('a desk seat may not sign the statement; the desk lead does, for ninety days', async () => {
    sessionState.current = deskSession(w)
    const refused = await m.statementAction.signBrokerStatementAction({ status: 'idle' }, form({ idempotencyKey: key('stmt') }))
    expect(refused.status).toBe('refused')
    sessionState.current = deskSession(w, true)
    const signed = await m.statementAction.signBrokerStatementAction({ status: 'idle' }, form({ idempotencyKey: key('stmt') }))
    expect(signed, JSON.stringify(signed)).toMatchObject({ status: 'ok' })
    sessionState.current = null

    const st = await m.withSession.withSession(m.actor.systemCtx(m.actor.jobActor('test')), (tx) => m.statement.brokerStatementInForce(tx))
    expect(st).toMatchObject({ signedBy: w.deskLead, signedByName: 'Desk Lead' })
    expect(Date.parse(st!.validUntil) - Date.parse(st!.signedAt)).toBe(90 * 86_400_000)
    const [doc] = await db.migrator<{ tenant_id: string; kind: string; uploaded_by: string }[]>`
      SELECT tenant_id::text AS tenant_id, kind, uploaded_by::text AS uploaded_by FROM core.document WHERE id = ${st!.id}`
    expect(doc).toEqual({ tenant_id: w.staffOrg, kind: 'broker_statement', uploaded_by: w.deskLead })
    const [env] = await db.migrator<{ id: string }[]>`SELECT id FROM core.esign_envelope WHERE document_sha256 = ${st!.sha256}`
    const a = await m.adapters.adapters()
    expect((await a.esign.status(env.id)).signatures).toEqual([{ userId: w.deskLead, role: 'signer' }])
    const [audit] = await db.migrator<{ n: number }[]>`
      SELECT count(*)::int AS n FROM ops.audit_event WHERE action = 'desk.broker_statement.signed' AND actor_user_id = ${w.deskLead}`
    expect(audit.n).toBeGreaterThanOrEqual(1)
  })

  it('the next run seals the pack with no press, citing everything — and the index can print it', async () => {
    const run = await m.assembly.evidenceAssembly()
    expect(run.detail.statementInForce).toBe(true)
    expect(run.changed).toBeGreaterThanOrEqual(1)
    const pack = await packOf(slice)
    expect(pack.complete).toBe(true)
    expect(pack.attested_by).toBe(w.deskLead)
    const st = await m.withSession.withSession(m.actor.systemCtx(m.actor.jobActor('test')), (tx) => m.statement.brokerStatementInForce(tx))
    expect(pack.attested_at!.toISOString()).toBe(st!.signedAt)

    const [order] = await db.migrator<{ id: string; sha256: string }[]>`
      SELECT id::text AS id, trim(sha256) AS sha256 FROM core.document WHERE kind = 'buyer_order' AND storage_key LIKE ${`slice/${slice}/buyer-order/%`}`
    expect(pack.buyer_schedule).toBe(order.id)
    const man = pack.manifest as Record<string, Record<string, unknown> | string | boolean>
    expect(man.price_basis).toBe('posted_offer')
    expect(man.offer_document).toEqual({ id: w.offer.id, sha256: w.offer.sha256, ask: '50.0000000000' })
    expect(man.buyer_order).toEqual({ id: order.id, sha256: order.sha256 })
    expect(man.buyer_schedule).toEqual({ id: order.id, sha256: order.sha256 })
    expect(man.settled_price).toMatchObject({ id: pack.settled_price, signed: false })
    expect(man.commitment_verified).toBe(true)
    expect(man.standing_statement).toMatchObject({ id: st!.id, sha256: st!.sha256, signed_by: w.deskLead })
    for (const k of ['consent_letter', 'consent_instrument', 'execution_confirmation', 'seller_schedule']) expect((man[k] as { id: string }).id, k).toBeTruthy()
    expect(man.settlement).toBeTruthy()
    expect(man.broker_not_principal_attested_by).toBe(w.deskLead)

    // A second run finds nothing to do for this slice (sealed is sealed).
    const again = await m.evidence.completeEvidencePack({ sliceId: slice }, { ...m.actor.jobActor('evidence_assembly'), idempotencyKey: key('again') })
    expect(again).toMatchObject({ status: 'ok', code: 'evidence_pack_complete' })

    // The print follows as before: a venue print of a posted offer (after the settlement — every
    // test starts the clock at EPOCH again).
    await setClock('2026-09-18T09:00:00.000Z')
    const index = await singletonTenant(db, 'benchmark_admin')
    const indexAdmin = await makeUser(db)
    await addMember(db, index.id, indexAdmin, 'index_admin')
    /* The shape the intake reads (lib/queries/index/read.ts `intakeQueue`): pack COLUMNS, never
       manifest keys. A job-sealed posted pack fills every one the intake's `complete` needs — the
       buyer schedule being the buyer order, the settled price the unsigned record — and the
       attestation instant is the statement's. */
    const row = await m.withSession.withSession({ tenantId: null, userId: indexAdmin, orgType: 'benchmark_admin', role: 'index_admin' }, (tx) => m.indexRead.intakeRow(tx, slice))
    expect(row).toMatchObject({
      state: 'settled', complete: true, packSha256: expect.stringMatching(/^[0-9a-f]{64}$/),
      sellerSchedule: true, buyerSchedule: true, consentInstrument: true, executionConfirmation: true, settlement: true, settledPriceDocument: true,
      brokerAttestedAt: st!.signedAt, deskPrincipal: false, referenceId: null, decision: null,
    })
    const printed = await m.evidence.enterPrint({ sliceId: slice }, { userId: indexAdmin, role: 'index_admin', tenantId: index.id, orgType: 'benchmark_admin', idempotencyKey: key('idx') })
    expect(printed, JSON.stringify(printed)).toMatchObject({ status: 'ok' })
    const [ref] = await db.migrator<{ basis: string }[]>`SELECT basis::text AS basis FROM index.market_reference WHERE slice_id = ${slice}`
    expect(ref.basis).toBe('venue_print')
  })
})

describe('the price must be proven', () => {
  it('a signed offer whose ask is not the trade price is refused, stays open, and is the desk’s proof row', async () => {
    const w = await postedWorld('vertex_gsu', '55.0000000000')
    const slice = await settledPosted(w)
    const run = await m.assembly.evidenceAssembly()
    expect(run.detail.waiting.posted_price_unproven).toBeGreaterThanOrEqual(1)
    expect((await packOf(slice)).completed_at).toBeNull()
    const [audit] = await db.migrator<{ code: string }[]>`
      SELECT detail->>'code' AS code FROM ops.audit_event
       WHERE action = 'evidence.complete' AND resource_id = ${slice} AND detail->>'outcome' = 'refused' ORDER BY id DESC LIMIT 1`
    expect(audit.code).toBe('posted_price_unproven')
    const facts = await m.deskFacts.deskTodayFacts(deskSession(w) as never)
    expect(facts.slices.find((s) => s.id === slice)).toMatchObject({ priceMode: 'posted', assemblyRefused: true })
  })

  it('postedPriceProof names each way the documents can disagree', () => {
    const order = (over: Record<string, unknown> = {}) => ({
      body: { offer_document: { id: 'o', sha256: 'abc', ask: '50' }, price_per_unit: '50.0000000000', units: '10.000000', currency: 'USD', ...over } as never,
    })
    const offer = { id: 'o', sha256: 'abc', ask: '50.0000000000', askCurrency: 'USD' }
    const trade = { price: '50.0000000000', units: '10.000000', currency: 'USD' }
    const proof = m.evidence.postedPriceProof
    expect(proof({ trade, order: order(), offer })).toBeNull()
    expect(proof({ trade, order: null, offer })).toMatch(/no buyer order/)
    expect(proof({ trade, order: order({ offer_document: { id: null, sha256: null, ask: null } }), offer })).toMatch(/names no signed offer/)
    expect(proof({ trade, order: order(), offer: null })).toMatch(/missing or its bytes/)
    expect(proof({ trade, order: order(), offer: { ...offer, sha256: 'def' } })).toMatch(/another version/)
    expect(proof({ trade, order: order(), offer: { ...offer, ask: null } })).toMatch(/no ask/)
    expect(proof({ trade, order: order(), offer: { ...offer, ask: '51' } })).toMatch(/not the trade price/)
    expect(proof({ trade, order: order(), offer: { ...offer, askCurrency: 'TRY' } })).toMatch(/currency/)
    expect(proof({ trade, order: order({ units: '11.000000' }), offer })).toMatch(/does not name the trade price and units/)
  })
})

describe('a desk deal is never the job’s', () => {
  it('the job is refused a desk-mode slice by name, whatever its state; its proof stays the desk lead’s press', async () => {
    const w = await postedWorld('neocloud_top')
    const commitment = await makeCommitment(db, w.seller)
    const rule = await makeInstrumentRule(db, { priceMode: 'desk', instrument: 'anthropic_pt' })
    const listing = await makeListing(db, w.seller, commitment, rule, { state: 'listed', priceMode: 'desk', units: '100.000000', jurisdictionPair: 'US-GB' })
    await (await m.adapters.adapters()).attestation.arm({ commitmentRef: commitment, instrument: 'anthropic_pt', remaining: '1000.000000', remainingUnit: 'PTU-month' })
    const made = await m.match.createMatch(
      { listingId: listing, buyerTenantId: w.buyer, pricePerUnit: '60.0000000000', priceMode: 'desk' },
      { userId: w.desk, role: 'desk', tenantId: w.staffOrg, orgType: 'te_staff', idempotencyKey: key('desk') },
    )
    expect(made.status, JSON.stringify(made)).toBe('ok')
    const deskSlice = (made as { data: { sliceId: string } }).data.sliceId
    const r = await m.evidence.completeEvidencePack({ sliceId: deskSlice }, { ...m.actor.jobActor('evidence_assembly'), idempotencyKey: key('job') })
    expect(r).toMatchObject({ status: 'refused', code: 'permission_denied' })
  })
})
