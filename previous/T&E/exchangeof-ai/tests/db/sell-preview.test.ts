/* The reads Sell's three screens add (W2-L4; BUILD-SPEC §3.4), against a clone of the migrated
   template: what the page draws must read what it says it reads, in the seller's own session.

     · sellPreview on a commitment — the checklist rows, how it is paid (the VERIFIED commitment's
       term, SEC-024: `register.commitment.economic_structure`, else its kind), an unfinished
       draft to resume, and the provider's cap (the mock knows nothing here: not confirmed);
     · sellPreview on a commitment saved with the basics only (walk loop 2, Z5) — no committed
       rate, so the provider cannot count its units yet: the cap waits for the rate the form asks
       and no ownership row blocks; a real nothing-left (rate present, remaining 0) still does;
     · cheapestOfferNow (walk loop 2, S4) — the cheapest posted offer's buyer price on the same
       instrument and settlement currency, as the Market shows it to this reader;
     · sellPreview on a draft — the draft, its facts, its declaration and hold;
     · finalityAcknowledgement — when the finality acknowledgement was signed;
     · freshOkPoll — a draft with no poll has no fresh answer;
     · namesWhoCan — the names of the people whose seat carries a verb, of ONE organisation.

   The application modules read DATABASE_URL at import, so the clone's URLs are installed before
   they are imported (dynamic imports in beforeAll), as in tests/db/c0-reads. */
import { beforeAll, describe, expect, it } from 'vitest'

import { dec } from '@/domain/decimal'
import type { TenantContext } from '@/lib/auth/session'
import { fixed } from '@/lib/queries/market-seller/fixed'
import { testDatabase } from '../helpers/db'
import { addMember, makeCommitment, makeInstrumentRule, makeListing, makeTenant, makeUser } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

const LABEL = 'sell_preview'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

type Mod = {
  sell: typeof import('@/lib/queries/market-seller/sell')
  listings: typeof import('@/lib/queries/market-seller/listings')
  sql: typeof import('@/lib/queries/market-seller/sql')
  reference: typeof import('@/lib/queries/market-seller/reference')
  browse: typeof import('@/lib/queries/market-buyer/browse')
  buyerSql: typeof import('@/lib/queries/market-buyer/sql')
}
let m: Mod

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  m = {
    sell: await import('@/lib/queries/market-seller/sell'),
    listings: await import('@/lib/queries/market-seller/listings'),
    sql: await import('@/lib/queries/market-seller/sql'),
    reference: await import('@/lib/queries/market-seller/reference'),
    browse: await import('@/lib/queries/market-buyer/browse'),
    buyerSql: await import('@/lib/queries/market-buyer/sql'),
  }
})

const ctxFor = (tenantId: string, userId: string): TenantContext => ({
  tenantId, orgType: 'customer', dbRole: 'app_tenant', role: 'signing_officer', kybTier: 'T2', userId, grants: [], accountKind: 'company', activeMembers: 2,
})

const TODAY = '2026-09-25'

describe('sellPreview — a commitment, before any draft', () => {
  it('reads the checklist rows, how it is paid from the commitment, and a draft to resume', async () => {
    const t = await makeTenant(db, { kybTier: 'T2', name: 'Preview Ltd' })
    const signer = await makeUser(db, { name: 'Sena Signer' })
    await addMember(db, t.id, signer, 'signing_officer')
    const c = await makeCommitment(db, t.id)
    const ctx = ctxFor(t.id, signer)

    const first = await m.sql.asSeller(ctx, (tx) => m.sell.sellPreview(tx, { commitmentId: c, today: TODAY }))
    expect(first.commitment?.id).toBe(c)
    // A reserved-throughput commitment whose structure the intake left unknown keeps billing
    // the holder: take-or-pay (the kind decides only where the term is unknown).
    expect(first.commitment?.economicStructure).toBeNull()
    expect(first.structure).toBe('take_or_pay')
    // 0402 / plan 3a (9 Oct 2026): no Order Form row, and no verified row unless a sell term is pending.
    expect(first.checks.map((r) => r.row).slice(0, 3)).toEqual(['not_promotional', 'instrument', 'term_left'])
    // Nobody armed an attestation for this commitment, and the mock provider answers from its
    // own record of it (round 3, Part 4c; 1203): 1,000,000 at 120 per PTU-month is 8,333 whole
    // units, so the cap is confirmed and the provider check is met.
    expect(first.cap).toBe('8333.000000')
    expect(first.checks.find((r) => r.row === 'ownership')).toMatchObject({ met: true })
    expect(first.resume).toBeNull()
    expect(first.draft).toBeNull()

    // SEC-024: the verified term wins over the kind.
    await db.migrator`UPDATE register.commitment SET economic_structure = 'prepaid' WHERE id = ${c}`
    const rule = await makeInstrumentRule(db)
    const draft = await makeListing(db, t.id, c, rule, { state: 'intake' })
    const again = await m.sql.asSeller(ctx, (tx) => m.sell.sellPreview(tx, { commitmentId: c, today: TODAY }))
    expect(again.structure).toBe('prepaid')
    expect(again.resume?.listingId).toBe(draft)
    expect(again.resume?.startedAt).toMatch(/Z$/)
  })
})

describe('sellPreview — what the price means (the transfer walk Z9, 10 Oct 2026)', () => {
  it('says how it is paid and where that comes from, and what a buyer pays on top of the price', async () => {
    const t = await makeTenant(db, { kybTier: 'T2', name: 'Price Ltd', jurisdiction: 'US', taxResidency: 'US' })
    const signer = await makeUser(db)
    await addMember(db, t.id, signer, 'signing_officer')
    await makeInstrumentRule(db)
    await db.migrator`INSERT INTO register.instrument_list_rate (instrument, region, unit, rate, currency, rate_basis, source_uri, observed_at, effective_from)
                      VALUES ('azure_ptu', 'global', 'PTU-month', 150, 'USD', 'list', 'test://list', '2026-09-01T00:00:00Z', '2026-01-01T00:00:00Z')`
    // Reserved throughput at a committed 120, its structure not entered: take-or-pay from its kind.
    const c = await makeCommitment(db, t.id)
    const ctx = ctxFor(t.id, signer)

    const p = await m.sql.asSeller(ctx, (tx) => m.sell.sellPreview(tx, { commitmentId: c, today: TODAY }))
    expect(p.structure).toBe('take_or_pay')
    expect(p.structureFrom).toBe('kind')
    expect(p.corridor?.kind).toBe('open')
    // The buyer takes over the 120 bill: list 150 − billing 120 − the buyer fee is the ceiling.
    expect(p.buyer).not.toBeNull()
    expect(p.buyer!.billing).toBe('120.0000000000')
    expect(p.buyer!.listRate).toBe('150.0000000000')
    expect(p.corridor!.kind !== 'reference_missing' && fixed(p.corridor!.view.ceiling, 10)).toBe(p.buyer!.ceiling)
    expect(fixed(dec('150').minus('120').minus(p.buyer!.fee), 10)).toBe(p.buyer!.ceiling)

    // The same corridor `sellAction` holds a new offer to before its draft (one body).
    const offered = await m.sql.asSeller(ctx, async (tx) => {
      const row = await m.listings.commitmentById(tx, c)
      const rule = await m.reference.instrumentRuleFor(tx, row!.instrument!)
      return m.sell.offerCorridor(tx, row!, rule!, 'US', false)
    })
    expect(offered.kind === 'open' && fixed(offered.view.ceiling, 10)).toBe(p.buyer!.ceiling)

    // An entered structure is the commitment's own word: prepaid bills the buyer nothing.
    await db.migrator`UPDATE register.commitment SET economic_structure = 'prepaid' WHERE id = ${c}`
    const q = await m.sql.asSeller(ctx, (tx) => m.sell.sellPreview(tx, { commitmentId: c, today: TODAY }))
    expect(q.structureFrom).toBe('entered')
    expect(q.buyer!.billing).toBe('0.0000000000')
    expect(fixed(dec('150').minus(q.buyer!.fee), 10)).toBe(q.buyer!.ceiling)
  })
})

describe('sellPreview — a commitment saved with the basics only (walk loop 2, Z5)', () => {
  it('draws the form: the cap waits for the committed rate instead of "nothing left"', async () => {
    const t = await makeTenant(db, { kybTier: 'T2', name: 'Basics Ltd' })
    const signer = await makeUser(db)
    await addMember(db, t.id, signer, 'signing_officer')
    await makeInstrumentRule(db)
    const c = await makeCommitment(db, t.id, { verified: false })
    // The basics only: no committed rate, both sell terms still to enter.
    await db.migrator`UPDATE register.commitment SET committed_rate = NULL, committed_rate_unit = NULL, committed_rate_currency = NULL,
                      terms_pending = ARRAY['committed_rate', 'model_locked']::text[] WHERE id = ${c}`
    const ctx = ctxFor(t.id, signer)

    const p = await m.sql.asSeller(ctx, (tx) => m.sell.sellPreview(tx, { commitmentId: c, today: TODAY }))
    expect(p.rateEntry).toBe(true)
    expect(p.modelEntry).toBe(true)
    expect(p.capAwaitsRate).toBe(true)
    expect(p.cap).toBeNull()
    // No ownership row at all: it never reads "Nothing is left to sell on this commitment".
    expect(p.checks.find((r) => r.row === 'ownership')).toBeUndefined()
    // Unmet: the two rows the form's own fields answer (the screen hides them) — and not ownership.
    expect(p.checks.filter((r) => !r.met).map((r) => r.row)).toEqual(expect.arrayContaining(['committed_rate', 'verified']))
    // The buyer side waits for no rate: the list rate, the fee fraction and how it is paid are
    // here, so the form can say what a buyer pays as the rate is typed (re-walk: the $120 detour).
    expect(p.buyer).toBeNull()
    expect(p.byRate).not.toBeNull()
    expect(p.byRate!.factor).toBe('1.0000000000')
    expect(dec(p.byRate!.listRate).gt(0)).toBe(true)
    expect(dec(p.byRate!.buyerRate).gte(0)).toBe(true)

    // Once the rate is on file the provider counts the units: 1,000,000 at 120 is 8,333.
    await db.migrator`UPDATE register.commitment SET committed_rate = 120, committed_rate_unit = 'per_ptu_month', committed_rate_currency = 'USD',
                      terms_pending = ARRAY['model_locked']::text[] WHERE id = ${c}`
    const q = await m.sql.asSeller(ctx, (tx) => m.sell.sellPreview(tx, { commitmentId: c, today: TODAY }))
    expect(q.capAwaitsRate).toBe(false)
    expect(q.cap).toBe('8333.000000')
    expect(q.checks.find((r) => r.row === 'ownership')).toEqual({ row: 'ownership', met: true })
    // With the rate on file the corridor answers and the by-rate parts are not needed.
    expect(q.byRate).toBeNull()
  })

  it('a real nothing-left — the rate on file, nothing remaining — keeps the refusal', async () => {
    const t = await makeTenant(db, { kybTier: 'T2', name: 'Empty Ltd' })
    const signer = await makeUser(db)
    await addMember(db, t.id, signer, 'signing_officer')
    await makeInstrumentRule(db)
    // 100 dollars at 120 per PTU-month: not one whole unit left.
    const c = await makeCommitment(db, t.id, { amount: '100.000000' })
    const p = await m.sql.asSeller(ctxFor(t.id, signer), (tx) => m.sell.sellPreview(tx, { commitmentId: c, today: TODAY }))
    expect(p.rateEntry).toBe(false)
    expect(p.capAwaitsRate).toBe(false)
    expect(p.cap).toBe('0.000000')
    expect(p.checks.find((r) => r.row === 'ownership')).toEqual({ row: 'ownership', met: false, detail: 'none' })
  })
})

describe('cheapestOfferNow — what a seller competes with (walk loop 2, S4)', () => {
  it('is the lowest buyer price on the same instrument and settlement currency, as the Market shows it to this reader', async () => {
    const reader = await makeTenant(db, { kybTier: 'T2', name: 'Competing Ltd' })
    const other = await makeTenant(db, { kybTier: 'T2', name: 'Offers Ltd' })
    const ptu = await makeInstrumentRule(db, { priceMode: 'posted' })
    const gsu = await makeInstrumentRule(db, { priceMode: 'posted', instrument: 'vertex_gsu' })
    const listed = (rule: string, over: Parameters<typeof makeListing>[4] = {}) =>
      makeCommitment(db, other.id).then((c) => makeListing(db, other.id, c, rule, { state: 'listed', priceMode: 'posted', ...over }))
    const at95 = await listed(ptu)
    const at40 = await listed(ptu)
    const otherInstrument = await listed(gsu)
    const takeOrPay = await listed(ptu)
    await db.admin.begin(async (tx) => {
      await tx.unsafe('SET LOCAL session_replication_role = replica')
      await tx`UPDATE market.listing SET ask = 95, ask_currency = 'USD' WHERE id = ${at95}::uuid`
      await tx`UPDATE market.listing SET ask = 40, ask_currency = 'USD' WHERE id = ${at40}::uuid`
      await tx`UPDATE market.listing SET ask = 1, ask_currency = 'USD' WHERE id = ${otherInstrument}::uuid`
      // A take-or-pay row the reader has no confidentiality agreement for: the Market shows it no
      // total, so it is not counted (its all-in would be 0 + 20 + the fee, under 40).
      await tx`UPDATE market.listing SET economic_structure = 'take_or_pay', committed_rate = 20, ask = 0, ask_currency = 'USD' WHERE id = ${takeOrPay}::uuid`
    })

    const book = await m.buyerSql.asMarketReader((tx) => m.browse.listBrowse(tx, '2026-09-25T09:00:00.000Z', { tenantId: reader.id }))
    const row = (id: string) => book.find((r) => r.id === id)!
    expect(row(takeOrPay).effectiveAllInPerUnit).toBeNull()
    expect(dec(row(at40).effectiveAllInPerUnit!).lt(dec(row(at95).effectiveAllInPerUnit!))).toBe(true)

    const cheapest = await m.sell.cheapestOfferNow({ tenantId: reader.id }, { instrument: 'azure_ptu', settlementCurrency: 'USD' }, '2026-09-25T09:00:00.000Z')
    expect(cheapest).toBe(fixed(row(at40).effectiveAllInPerUnit!, 10))
    // None in another settlement currency; none on an instrument nobody offers.
    expect(await m.sell.cheapestOfferNow({ tenantId: reader.id }, { instrument: 'azure_ptu', settlementCurrency: 'TRY' }, '2026-09-25T09:00:00.000Z')).toBeNull()
    expect(await m.sell.cheapestOfferNow({ tenantId: reader.id }, { instrument: 'bedrock_pt', settlementCurrency: 'USD' }, '2026-09-25T09:00:00.000Z')).toBeNull()
  })
})

describe('cheapestOfferNow and listBrowse — own offers and books (walk loop 2 re-walk)', () => {
  it('leaves the reader\'s own offers out of "cheapest offer now"', async () => {
    const reader = await makeTenant(db, { kybTier: 'T2', name: 'Self Ltd' })
    const other = await makeTenant(db, { kybTier: 'T2', name: 'Rival Ltd' })
    const rule = await makeInstrumentRule(db, { priceMode: 'posted', instrument: 'bedrock_pt' })
    const mine = await makeCommitment(db, reader.id).then((c) => makeListing(db, reader.id, c, rule, { state: 'listed', priceMode: 'posted' }))
    const theirs = await makeCommitment(db, other.id).then((c) => makeListing(db, other.id, c, rule, { state: 'listed', priceMode: 'posted' }))
    await db.admin.begin(async (tx) => {
      await tx.unsafe('SET LOCAL session_replication_role = replica')
      await tx`UPDATE market.listing SET ask = 0, ask_currency = 'USD' WHERE id = ${mine}::uuid`
      await tx`UPDATE market.listing SET ask = 95, ask_currency = 'USD' WHERE id = ${theirs}::uuid`
    })
    const at = '2026-09-25T09:00:00.000Z'
    const book = await m.buyerSql.asMarketReader((tx) => m.browse.listBrowse(tx, at, { tenantId: reader.id }))
    const rival = book.find((r) => r.id === theirs)!
    expect(await m.sell.cheapestOfferNow({ tenantId: reader.id }, { instrument: 'bedrock_pt', settlementCurrency: 'USD' }, at)).toBe(fixed(rival.effectiveAllInPerUnit!, 10))
  })

  it('shows a reader only the offers whose book it can trade, and its own', async () => {
    const trSeller = await makeTenant(db, { kybTier: 'T2', name: 'Istanbul Seller', jurisdiction: 'TR', taxResidency: 'TR' })
    const trBuyer = await makeTenant(db, { kybTier: 'T2', name: 'Ankara Buyer', jurisdiction: 'TR', taxResidency: 'TR' })
    const usBuyer = await makeTenant(db, { kybTier: 'T2', name: 'Denver Buyer' })
    const rule = await makeInstrumentRule(db, { priceMode: 'posted', instrument: 'vertex_gsu' })
    const list = (over: Parameters<typeof makeListing>[4]) => makeCommitment(db, trSeller.id).then((c) => makeListing(db, trSeller.id, c, rule, { state: 'listed', priceMode: 'posted', ...over }))
    const usd = await list({ settlementCurrency: 'USD', jurisdictionPair: 'TR-XX', book: 'usd_cross_border' })
    const lira = await list({ settlementCurrency: 'TRY', jurisdictionPair: 'TR-TR', book: 'try_domestic' })
    const ids = async (tenantId: string, anyBook?: boolean) =>
      (await m.buyerSql.asMarketReader((tx) => m.browse.listBrowse(tx, '2026-09-25T09:00:00.000Z', { tenantId, anyBook }))).map((r) => r.id)

    // A Turkish buyer clears a Turkish seller in TRY: the USD offer is not one it can ever buy.
    const tr = await ids(trBuyer.id)
    expect(tr).toContain(lira)
    expect(tr).not.toContain(usd)
    // A buyer elsewhere clears in USD: the lira offer is not its book.
    const us = await ids(usBuyer.id)
    expect(us).toContain(usd)
    expect(us).not.toContain(lira)
    // The seller's own offers stay in its view, and `anyBook` keeps the whole book.
    expect(await ids(trSeller.id)).toEqual(expect.arrayContaining([usd, lira]))
    expect(await ids(trBuyer.id, true)).toEqual(expect.arrayContaining([usd, lira]))
  })
})

describe('sellPreview — a draft', () => {
  it('reads the draft, its facts, no declaration, no hold, and no fresh poll', async () => {
    const t = await makeTenant(db, { kybTier: 'T2', name: 'Draft Ltd' })
    const signer = await makeUser(db)
    await addMember(db, t.id, signer, 'signing_officer')
    const c = await makeCommitment(db, t.id)
    const rule = await makeInstrumentRule(db)
    const draft = await makeListing(db, t.id, c, rule, { state: 'intake' })
    const ctx = ctxFor(t.id, signer)

    const p = await m.sql.asSeller(ctx, (tx) => m.sell.sellPreview(tx, { listingId: draft, today: TODAY }))
    expect(p.draft?.id).toBe(draft)
    expect(p.facts).toMatchObject({ state: 'intake', declared: false, attestation: 'none' })
    expect(p.declaration).toBeNull()
    expect(p.hold).toMatchObject({ reviewId: null, distressSignedAt: null })
    expect(p.receipts).toBe(0)
    expect(p.structure).toBe('prepaid')
    expect(p.checkedPrice).toBeNull()
    expect(await m.sql.asSeller(ctx, (tx) => m.listings.freshOkPoll(tx, draft))).toBe(false)

    // Another organisation's draft is no draft here (RLS).
    const other = await makeTenant(db, { kybTier: 'T2' })
    const stranger = await makeUser(db)
    await addMember(db, other.id, stranger, 'signing_officer')
    const theirs = await m.sql.asSeller(ctxFor(other.id, stranger), (tx) => m.sell.sellPreview(tx, { listingId: draft, today: TODAY }))
    expect(theirs.draft).toBeNull()
  })
})

describe('finalityAcknowledgement — when it was signed', () => {
  it('is null until signed, then the earliest signature in ISO Z', async () => {
    const t = await makeTenant(db, { kybTier: 'T2' })
    const signer = await makeUser(db)
    await addMember(db, t.id, signer, 'signing_officer')
    const ctx = ctxFor(t.id, signer)
    expect(await m.sql.asSeller(ctx, (tx) => m.listings.finalityAcknowledgement(tx))).toBeNull()
    await db.migrator`INSERT INTO core.acknowledgement (tenant_id, kind, version, signed_by) VALUES (${t.id}, 'finality', 'v1', ${signer})`
    expect((await m.sql.asSeller(ctx, (tx) => m.listings.finalityAcknowledgement(tx)))?.signedAt).toMatch(/Z$/)
  })
})

describe('namesWhoCan — who can fix a checklist row, by name, in ONE organisation', () => {
  it('names the active people whose seat carries the verb, and nobody else', async () => {
    const t = await makeTenant(db, { name: 'Names Ltd' })
    const other = await makeTenant(db, { name: 'Other Ltd' })
    await addMember(db, t.id, await makeUser(db, { name: 'Owen Owner' }), 'owner')
    await addMember(db, t.id, await makeUser(db, { name: 'Ada Admin' }), 'admin')
    await addMember(db, t.id, await makeUser(db, { name: 'Sena Signer' }), 'signing_officer')
    await addMember(db, t.id, await makeUser(db, { name: 'Sid Suspended', status: 'suspended' }), 'owner')
    await addMember(db, other.id, await makeUser(db, { name: 'Else Owner' }), 'owner')

    expect((await m.sell.namesWhoCan(t.id, 'settings.org.write')).sort()).toEqual(['Ada Admin', 'Owen Owner'])
    expect(await m.sell.namesWhoCan(t.id, 'settings.payout.write')).toEqual(['Owen Owner'])
    expect(await m.sell.namesWhoCan(t.id, 'register.commitment.verify')).toEqual(['Sena Signer'])
  })
})
