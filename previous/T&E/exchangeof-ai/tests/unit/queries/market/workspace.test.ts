/* lib/queries/market/workspace.ts — the Market by role (W2, BUILD-SPEC §3.3; DECISIONS-SPEC §3.3).

   The pure halves are pinned row by row against the spec's tables: the URL's closed lists, the
   pre-Wave-2 URLs and where each one lands (per seat), the instrument resolution order (never a
   rule refused in writing), and the seat table — what `marketPlan` draws for every customer
   role, the three grant stubs, a one-person company and a personal account.

   `marketData` runs against stubbed wrappers and stubbed reads: the session budget is counted at
   runtime, per seat (buyer ≤ 2, seller 1, reader 1; a seat holding both is the buyer's plus the
   seller's), and every read that takes a transaction must run inside a wrapper. page.tsx is read
   as source for its order of work. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { SellerStanding } from '@/lib/actions/market-seller/rules'
import type { AuthorityGrant } from '@/lib/auth/roles'
import type { BrowseRow } from '@/lib/queries/market-buyer/browse'
import type { MarketGates } from '@/lib/queries/market/workspace'
import type { InstrumentCard, MyActivity } from '@/lib/queries/market/workspace-types'

/* ── the stubbed session wrappers and reads ──────────────────────────────────────────── */

const trace = vi.hoisted(() => ({
  wrappers: [] as string[],
  depth: 0,
  /** Every stubbed read, with whether a wrapper was open when it ran. */
  reads: [] as { name: string; inWrapper: boolean }[],
}))

const TX = vi.hoisted(() => ({ tx: 'stub' }))

async function wrapped<T>(name: string, fn: () => Promise<T>): Promise<T> {
  trace.wrappers.push(name)
  trace.depth++
  try {
    return await fn()
  } finally {
    trace.depth--
  }
}

const fx = vi.hoisted(() => ({
  board: [] as unknown[],
  mine: [] as unknown[],
  browse: [] as unknown[],
  own: [] as string[],
  rate: null as unknown,
  desk: null as string | null,
  standing: null as unknown,
  holders: { sign: [] as { userId: string; name: string }[], buy: [] as { userId: string; name: string }[] },
  linkable: false,
  published: [] as unknown[],
  chartable: new Set<string>(),
}))

function read(name: string) {
  trace.reads.push({ name, inWrapper: trace.depth > 0 })
}
function stub<T>(name: string, value: () => T) {
  return async () => {
    read(name)
    return value()
  }
}

vi.mock('@/lib/queries/market-buyer/sql', () => ({
  asMarketReader: (fn: (tx: unknown) => Promise<unknown>) => wrapped('asMarketReader', () => fn(TX)),
  raw: (strings: TemplateStringsArray) => strings.join('?'),
  rows: async () => {
    read('ownListedIdsIn')
    return fx.own.map((id) => ({ id }))
  },
}))
vi.mock('@/lib/queries/market-seller/sql', () => ({
  asSeller: (_ctx: unknown, fn: (tx: unknown) => Promise<unknown>) => wrapped('asSeller', () => fn(TX)),
}))
vi.mock('@/lib/queries/market-seller/standing', () => ({
  // Its own tenant session (asSeller), by signature.
  sellerStanding: () => wrapped('asSeller', async () => {
    read('sellerStanding')
    return fx.standing
  }),
}))
vi.mock('@/lib/queries/auth/authority', () => ({
  // Its own staff-shaped read, the tenant filter first.
  authorityHoldersOf: () => wrapped('asStaff', async () => {
    read('authorityHoldersOf')
    return fx.holders
  }),
}))
vi.mock('@/lib/queries/market-buyer/instruments', () => ({
  instrumentBoard: stub('instrumentBoard', () => fx.board),
  myActivityByInstrument: stub('myActivityByInstrument', () => fx.mine),
}))
/* listBrowse's arguments are kept: the book is redacted for the READER (Wave 0 G2), so the
   reader's organisation must reach it — from the session, never from the URL. */
const browseCalls = vi.hoisted(() => [] as unknown[][])
vi.mock('@/lib/queries/market-buyer/browse', () => ({
  listBrowse: async (...args: unknown[]) => {
    browseCalls.push(args)
    read('listBrowse')
    return fx.browse
  },
}))
vi.mock('@/lib/queries/market-seller/reference', () => ({ listRateFor: stub('listRateFor', () => fx.rate) }))
vi.mock('@/lib/queries/market/desk-contact', () => ({ deskContactIn: stub('deskContactIn', () => fx.desk) }))
vi.mock('@/lib/charts/entitlement', () => ({
  viewerOf: stub('viewerOf', () => ({ kind: 'tenant' })),
  chartLinkable: () => fx.linkable,
}))
vi.mock('@/lib/queries/index/public', () => ({ publishedSeries: stub('publishedSeries', () => fx.published) }))
vi.mock('@/lib/queries/charts/index', () => ({ chartableSeriesIn: stub('chartableSeriesIn', () => fx.chartable) }))

/* THE SESSION. `marketData` asks `permits` for the seat's SHAPE and `can()` on this request's
   session for its CONTROLS. lib/auth/access.ts runs for real; the session is scripted, and
   `SEAT()` below seats it, because the tenant a page passes is always its session's own. */
const sess = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }))
vi.mock('@/lib/auth/session', () => {
  class NotSignedIn extends Error {}
  class NotPermitted extends Error {
    readonly code: string
    constructor(code: string) {
      super(code)
      this.code = code
    }
  }
  return { NotSignedIn, NotPermitted, getSession: async () => sess.current, requireSession: async () => sess.current }
})
// lib/auth/access.ts reaches the query layer, whose client opens a pool at import.
vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => {
    throw new Error('no database in this suite')
  },
  authSql: () => {
    throw new Error('no database in this suite')
  },
  migratorSql: () => {
    throw new Error('no database in this suite')
  },
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))

const W = await import('@/lib/queries/market/workspace')
const { MARKET_SHEETS, MARKET_VIEWS } = await import('@/lib/queries/market/workspace-types')
const { permits } = await import('@/lib/auth/roles')

/* ── fixtures ────────────────────────────────────────────────────────────────────────── */

const NOW = '2026-09-14T09:00:00.000Z'
const TODAY = '2026-09-14'
const UUID_A = '0f8fad5b-d9cb-469f-a165-70867728950e'
const UUID_B = '7c9e6679-7425-40de-944b-e07fc1f90ae7'

function card(instrument: InstrumentCard['instrument'], priceMode: InstrumentCard['priceMode'], extra: Partial<InstrumentCard> = {}): InstrumentCard {
  return {
    instrument, provider: 'azure_foundry', region: 'westeurope', dataClass: 'D2', unit: 'PTU-month', priceMode, consentStatus: 'obtainable',
    status: 'open', postedOpen: 0, soonestTransferBy: null, observedAt: NOW, ...extra,
  }
}

const BOARD: InstrumentCard[] = [
  card('anthropic_pt', 'desk'),
  card('azure_ptu', 'posted'),
  card('bedrock_pt', 'rfq', { status: 'refused_in_writing' }),
  card('neocloud_top', 'desk'),
  card('openai_gc', 'rfq'),
  card('vertex_gsu', 'desk'),
]

function activity(instrument: MyActivity['instrument'], openListings: number, openTransfers = 0, openRfqs = 0): MyActivity {
  return { instrument, openListings, openTransfers, openRfqs, buyingUnits: '0', sellingUnits: '0' }
}

function browseRow(id: string, extra: Partial<BrowseRow> = {}): BrowseRow {
  return {
    id, instrument: 'azure_ptu', provider: 'azure_foundry', region: 'westeurope', dataClass: 'D2', unit: 'PTU-month', priceModeAtListing: 'posted',
    unitsAvailable: '100', minLot: null, divisible: true, remainingTermDays: 200, expiresOn: '2027-06-01', transferBy: '2026-12-01', ask: '140',
    askCurrency: 'USD', settlementCurrency: 'USD', billsBuyer: false, ndaRedacted: false, providerBillingToBuyer: '0',
    economicStructure: 'prepaid', corridorCeiling: '150', corridorFloor: '100', corridorStatus: 'open', sellerKybTier: 'T2',
    attestationStrength: 'strong', attestationPolledAt: NOW, buyerGuarantee: false, effectiveAllInPerUnit: '141.5', buyerFeePerUnit: '1.5',
    observedAt: NOW, ...extra,
  }
}

const GOOD: SellerStanding = { tier: 'T2', finalitySigned: true, payoutTrusted: true, suspended: false }

type Role = 'owner' | 'admin' | 'finops' | 'signing_officer' | 'buyer_officer'

/** A seat's permission predicate, as `permits` answers it (the grant model of W2 F1). */
const shape = (role: Role, grants: AuthorityGrant[] = []) => (p: Parameters<typeof permits>[1]) => permits({ role, orgType: 'customer', grants }, p)
const seatOf = (role: Role, grants: AuthorityGrant[] = []) => W.marketSeat(shape(role, grants))

const GATES: Omit<MarketGates, 'act'> = {
  standing: GOOD,
  tier: 'T2',
  personal: false,
  textsPending: true,
  fix: { org: false, finality: false, payout: false, members: false },
  holders: null,
}

/* ── the URL ─────────────────────────────────────────────────────────────────────────── */

describe('parseMarketQuery — closed lists, silent fallback', () => {
  it('reads every parameter it knows', () => {
    expect(W.parseMarketQuery({ i: 'openai_gc', view: 'history', page: '3', sheet: 'transfer', id: UUID_A.toUpperCase(), range: '52w' })).toEqual({
      i: 'openai_gc', view: 'history', page: 3, sheet: 'transfer', id: UUID_A, step: null, range: '52w',
    })
    expect(W.parseMarketQuery({ i: 'azure_ptu', sheet: 'buy', id: UUID_B, step: 'pledge' })).toMatchObject({ sheet: 'buy', id: UUID_B, step: 'pledge' })
  })

  it('defaults an empty URL: the Open view, page 1, range 12w, no sheet', () => {
    expect(W.parseMarketQuery({})).toEqual({ i: null, view: 'open', page: 1, sheet: null, id: null, step: null, range: '12w' })
  })

  it.each([
    ['an unknown instrument', { i: 'not_one' }, 'i', null],
    ['a view outside its list', { view: 'invoices' }, 'view', 'open'],
    ['a sheet outside its list', { sheet: 'ticket' }, 'sheet', null],
    ['a record sheet without its id', { sheet: 'transfer' }, 'sheet', null],
    ['a buy sheet without its id', { sheet: 'buy' }, 'sheet', null],
    ['an id without a sheet', { id: UUID_A }, 'id', null],
    ['an id beside an id-less sheet', { sheet: 'activity', id: UUID_A }, 'id', null],
    // W4 (B1-R): the documents sheet is retired — the Market page answers it with a 308.
    ['the retired documents sheet', { sheet: 'documents' }, 'sheet', null],
    ['an id outside the alphabet', { sheet: 'transfer', id: '<script>' }, 'sheet', null],
    ['an id too long', { sheet: 'request', id: 'x'.repeat(65) }, 'sheet', null],
    ['a step on a sheet that has none', { sheet: 'transfer', id: UUID_A, step: 'pay' }, 'step', null],
    ['a step outside its list', { sheet: 'ask', step: 'confirm' }, 'step', null],
    ['a range outside its list', { range: '7d' }, 'range', '12w'],
    ['a page that is not a positive integer', { page: '-2' }, 'page', 1],
    ['a repeated parameter', { view: ['history', 'money'] }, 'view', 'open'],
  ] as const)('%s falls back silently', (_what, sp, key, expected) => {
    expect(W.parseMarketQuery(sp as never)[key]).toEqual(expected)
  })

  it('a malformed record id still opens its sheet, which answers "does not exist" without a query', () => {
    expect(W.parseMarketQuery({ sheet: 'transfer', id: 'bad-id' })).toMatchObject({ sheet: 'transfer', id: 'bad-id' })
  })

  it('the sheet list is the dispatcher\'s own (`MARKET_SHEET_KINDS`)', async () => {
    const { MARKET_SHEET_KINDS } = await import('@/app/[locale]/(customer)/market/_sheets/types')
    expect([...MARKET_SHEETS].sort()).toEqual([...MARKET_SHEET_KINDS].sort())
    expect([...MARKET_VIEWS]).toEqual(['open', 'history', 'money'])
  })
})

describe('marketHref — one canonical string per state', () => {
  it('orders i, view, page, sheet, id, step, range and drops the defaults', () => {
    expect(W.marketHref({ range: '26w', step: 'pay', id: UUID_A, sheet: 'buy', page: 2, view: 'history', i: 'azure_ptu' })).toBe(
      `/market?i=azure_ptu&view=history&page=2&sheet=buy&id=${UUID_A}&step=pay&range=26w`,
    )
    expect(W.marketHref({ i: null, view: 'open', page: 1, range: '12w' })).toBe('/market')
  })

  it('stateOf never carries an open sheet; closeSheetHref is the URL on screen without it', () => {
    const q = W.parseMarketQuery({ i: 'openai_gc', view: 'money', sheet: 'transfer', id: UUID_A, page: '2' })
    expect(W.stateOf(q, 'openai_gc')).toMatchObject({ sheet: null, id: null, step: null })
    expect(W.closeSheetHref(q, 'openai_gc')).toBe('/market?i=openai_gc&view=money&page=2')
  })
})

/* ── the URLs Wave 2 retired ──────────────────────────────────────────────────────────── */

describe('legacyMarketHref — every pre-Wave-2 shape, per seat', () => {
  const BUYER = seatOf('buyer_officer')
  const SELLER = seatOf('signing_officer')
  const READER = seatOf('owner')
  const rfq = (i: string) => i === 'openai_gc'

  it('a URL without a retired parameter is not legacy', () => {
    expect(W.isLegacyMarketQuery({ i: 'azure_ptu', view: 'history', sheet: 'ask' })).toBe(false)
    expect(W.legacyMarketHref({ view: 'money' }, BUYER)).toBeNull()
  })

  it.each([
    [{ tab: 'transfers' }, '/market'],
    [{ tab: 'transfers', view: 'open' }, '/market'],
    [{ tab: 'transfers', view: 'history', page: '3' }, '/market?view=history'],
    [{ tab: 'requests' }, '/market'],
    [{ tab: 'requests', view: 'quote' }, '/market'],
    [{ side: 'requests' }, '/market'],
    [{ tab: 'documents' }, '/settings?section=agreements'],
    [{ tab: 'money' }, '/market?view=money'],
    [{ tab: 'money', view: 'invoices' }, '/market?view=money'],
    [{ tab: 'money', view: 'journal', i: 'azure_ptu' }, '/market?i=azure_ptu&view=money'],
    [{ region: 'board', i: 'vertex_gsu', view: 'history' }, '/market?i=vertex_gsu&view=history'],
    [{ ticket: 'list' }, '/market/transfers/new'],
    [{ commitment: UUID_A }, `/market/transfers/new?commitment=${UUID_A}`],
    [{ ticket: 'list', commitment: UUID_A, i: 'azure_ptu' }, `/market/transfers/new?commitment=${UUID_A}`],
    [{ sel: UUID_B, ticket: 'quote', i: 'openai_gc' }, `/market?i=openai_gc&sheet=request&id=${UUID_B}`],
  ] as const)('%j → %s for every seat', (sp, to) => {
    for (const seat of [BUYER, SELLER, READER]) expect(W.legacyMarketHref(sp as never, seat, rfq)).toBe(to)
  })

  it('?sel=<id>[&ticket=lift] opens Buy for a buyer seat and the Market for anyone else', () => {
    expect(W.legacyMarketHref({ sel: UUID_A, ticket: 'lift', i: 'azure_ptu' }, BUYER)).toBe(`/market?i=azure_ptu&sheet=buy&id=${UUID_A}`)
    expect(W.legacyMarketHref({ sel: UUID_A }, BUYER)).toBe(`/market?sheet=buy&id=${UUID_A}`)
    expect(W.legacyMarketHref({ sel: UUID_A, i: 'azure_ptu' }, SELLER)).toBe('/market?i=azure_ptu')
    expect(W.legacyMarketHref({ sel: UUID_A }, READER)).toBe('/market')
    // A malformed selection is dropped, never carried into a sheet.
    expect(W.legacyMarketHref({ sel: 'not-a-uuid', ticket: 'lift' }, BUYER)).toBe('/market')
  })

  it('?ticket=request asks for prices only on an instrument that takes requests, and only for a seat that asks', () => {
    expect(W.legacyMarketHref({ ticket: 'request', i: 'openai_gc' }, BUYER, rfq)).toBe('/market?i=openai_gc&sheet=ask')
    expect(W.legacyMarketHref({ ticket: 'request', i: 'azure_ptu' }, BUYER, rfq)).toBe('/market?i=azure_ptu')
    expect(W.legacyMarketHref({ ticket: 'request', i: 'openai_gc' }, SELLER, rfq)).toBe('/market?i=openai_gc')
    expect(W.legacyMarketHref({ ticket: 'request' }, BUYER, rfq)).toBe('/market')
    expect(W.legacyNeedsBoard({ ticket: 'request' })).toBe(true)
    expect(W.legacyNeedsBoard({ tab: 'money' })).toBe(false)
  })

  it('never answers a URL that is itself legacy (no redirect loop)', () => {
    const shapes = [{ tab: 'transfers' }, { tab: 'documents' }, { sel: UUID_A }, { ticket: 'request', i: 'openai_gc' }, { region: 'mine' }, { side: 'offers' }]
    for (const sp of shapes) {
      for (const seat of [BUYER, SELLER, READER]) {
        const to = W.legacyMarketHref(sp as never, seat, rfq)!
        const query = Object.fromEntries(new URLSearchParams(to.split('?')[1] ?? ''))
        expect(W.isLegacyMarketQuery(query), `${JSON.stringify(sp)} → ${to}`).toBe(false)
      }
    }
  })
})

/* ── the instrument ──────────────────────────────────────────────────────────────────── */

describe('resolveInstrument — URL, cookie, most of mine, first open; never a rule refused in writing', () => {
  it('the URL wins when it names an open rule', () => {
    expect(W.resolveInstrument({ param: 'openai_gc', cookie: 'i:vertex_gsu', mine: [], board: BOARD })).toBe('openai_gc')
  })

  it('Bedrock is never resolved: not from the URL, the cookie or my activity', () => {
    expect(W.resolveInstrument({ param: 'bedrock_pt', cookie: undefined, mine: [], board: BOARD })).toBe('anthropic_pt')
    expect(W.resolveInstrument({ param: null, cookie: 'i:bedrock_pt', mine: [], board: BOARD })).toBe('anthropic_pt')
    expect(W.resolveInstrument({ param: null, cookie: undefined, mine: [activity('bedrock_pt', 9)], board: BOARD })).toBe('anthropic_pt')
    const bedrockFirst = [card('bedrock_pt', 'rfq', { status: 'refused_in_writing' }), card('openai_gc', 'rfq')]
    expect(W.resolveInstrument({ param: null, cookie: undefined, mine: [], board: bedrockFirst })).toBe('openai_gc')
  })

  it('the cookie, then the instrument with most of my open items, ties to the board order', () => {
    expect(W.resolveInstrument({ param: null, cookie: 'i:vertex_gsu', mine: [], board: BOARD })).toBe('vertex_gsu')
    expect(W.resolveInstrument({ param: null, cookie: undefined, mine: [activity('vertex_gsu', 1), activity('openai_gc', 0, 1, 2)], board: BOARD })).toBe('openai_gc')
    expect(W.resolveInstrument({ param: null, cookie: undefined, mine: [activity('vertex_gsu', 1), activity('azure_ptu', 1)], board: BOARD })).toBe('azure_ptu')
  })

  it('an empty board resolves to nothing', () => {
    expect(W.resolveInstrument({ param: 'openai_gc', cookie: undefined, mine: [], board: [] })).toBeNull()
  })
})

/* ── the seat and the plan ────────────────────────────────────────────────────────────── */

describe('marketSeat and marketPlan — what each seat is drawn', () => {
  const plan = (role: Role, grants: AuthorityGrant[] = [], over: Partial<typeof GATES> & { act?: ReturnType<typeof seatOf> } = {}, mode: 'posted' | 'rfq' | 'desk' = 'posted') => {
    const seat = seatOf(role, grants)
    return W.marketPlan(seat, { priceMode: mode }, { ...GATES, act: seat, holders: { sign: 1, buy: 0 }, ...over })
  }

  it('a signing officer sells: "Sell capacity" in the header, no capacity region', () => {
    const p = plan('signing_officer')
    expect(p).toMatchObject({ seat: 'seller', header: { kind: 'sell' }, capacity: null, whoActs: null, personalPending: false })
  })

  it('a buyer officer buys: the capacity region, no header button, Buy on posted and Ask on requests', () => {
    expect(plan('buyer_officer')).toMatchObject({ seat: 'buyer', header: null, capacity: { mode: 'posted', buy: true, ask: false, bookClosed: null } })
    expect(plan('buyer_officer', [], {}, 'rfq').capacity).toMatchObject({ mode: 'rfq', buy: false, ask: true })
    expect(plan('buyer_officer', [], {}, 'desk').capacity).toMatchObject({ mode: 'desk', buy: false, ask: false })
  })

  it.each(['owner', 'admin', 'finops'] as const)('%s without a grant does neither: one line naming who acts, nothing to press', (role) => {
    const p = plan(role, [], { holders: { sign: 1, buy: 0 } })
    expect(p).toMatchObject({ seat: 'reader', header: null, capacity: null, whoActs: { key: 'sellOnly', choose: false } })
  })

  it('the three grant stubs: owner+sign sells, owner+buy buys, owner+both does both', () => {
    expect(plan('owner', ['sign'])).toMatchObject({ seat: 'seller', header: { kind: 'sell' }, capacity: null, whoActs: null })
    expect(plan('owner', ['buy'])).toMatchObject({ seat: 'buyer', header: null, capacity: { buy: true } })
    expect(plan('owner', ['sign', 'buy'])).toMatchObject({ seat: 'both', header: { kind: 'sell' }, capacity: { buy: true }, whoActs: null })
  })

  it('whoActs names both, one side or nobody; "Choose who" only for a viewer who manages members', () => {
    const key = (sign: number, buy: number) => plan('owner', [], { holders: { sign, buy } }).whoActs?.key
    expect([key(2, 1), key(1, 0), key(0, 1), key(0, 0)]).toEqual(['both', 'sellOnly', 'buyOnly', 'none'])
    expect(plan('admin', [], { fix: { ...GATES.fix, members: true } }).whoActs?.choose).toBe(true)
  })

  it('the header says why not yet, in order — tier, finality, payout, suspension — with a link only for a viewer who can fix it', () => {
    const header = (standing: SellerStanding, fix = GATES.fix, personal = false) => plan('signing_officer', [], { standing, fix, personal, textsPending: false }).header
    expect(header({ ...GOOD, tier: 'T1', finalitySigned: false })).toEqual({ kind: 'refused', code: 'tier_required', key: 'header.sellTier', fix: null })
    expect(header({ ...GOOD, tier: 'T1' }, { ...GATES.fix, org: true })).toEqual({ kind: 'refused', code: 'tier_required', key: 'header.sellTierSelf', fix: 'tier' })
    expect(header({ ...GOOD, finalitySigned: false }, { ...GATES.fix, finality: true })).toEqual({ kind: 'refused', code: 'finality_ack_missing', key: 'header.sellFinality', fix: 'finality' })
    expect(header({ ...GOOD, payoutTrusted: false })).toEqual({ kind: 'refused', code: 'no_trusted_payout_account', key: 'header.sellPayout', fix: null })
    expect(header({ ...GOOD, suspended: true }, { org: true, finality: true, payout: true, members: true })).toEqual({ kind: 'refused', code: 'seller_suspended', key: 'header.sellSuspended', fix: null })
  })

  it('below Buy verification the book is closed: one sentence, no Buy, no Ask — "Apply for it first" for a viewer who can', () => {
    const closed = (fix: typeof GATES.fix, personal = false) => plan('buyer_officer', [], { tier: 'T0', fix, personal, textsPending: false }, 'rfq').capacity
    expect(closed(GATES.fix)).toMatchObject({ bookClosed: { key: 'capacity.bookClosed', fix: false }, ask: false, buy: false })
    expect(closed({ ...GATES.fix, org: true })?.bookClosed).toEqual({ key: 'capacity.bookClosedSelf', fix: true })
  })

  it('an impersonated session reads the seat and is offered none of its controls', () => {
    const none = W.marketSeat(() => false)
    expect(plan('signing_officer', [], { act: none }).header).toBeNull()
    expect(plan('buyer_officer', [], { act: none }).capacity).toMatchObject({ buy: false, ask: false })
    expect(plan('buyer_officer', [], { act: none }, 'rfq').capacity).toMatchObject({ buy: false, ask: false })
  })

  it('a one-person company (both grants) sees both tools and no "who acts" line — it would name the viewer', () => {
    const p = plan('owner', ['sign', 'buy'], { holders: { sign: 1, buy: 1 }, fix: { org: true, finality: true, payout: true, members: true } })
    expect(p).toMatchObject({ seat: 'both', header: { kind: 'sell' }, whoActs: null })
    // Its refusals say "you": the …Self wording, with the link.
    expect(plan('owner', ['sign', 'buy'], { standing: { ...GOOD, tier: 'T0' }, tier: 'T0', fix: { org: true, finality: true, payout: true, members: true } })).toMatchObject({
      header: { key: 'header.sellTierSelf', fix: 'tier' },
      capacity: { bookClosed: { key: 'capacity.bookClosedSelf', fix: true } },
    })
  })

  it('a personal account never reads "company": its refusals take the …Personal wording', () => {
    const fix = { org: true, finality: true, payout: true, members: true }
    const p = plan('owner', ['sign', 'buy'], { standing: { ...GOOD, tier: 'T0' }, tier: 'T0', personal: true, textsPending: false, fix })
    expect(p.header).toMatchObject({ key: 'header.sellTierPersonal' })
    expect(p.capacity?.bookClosed?.key).toBe('capacity.bookClosedPersonal')
    expect(plan('owner', ['sign'], { standing: { ...GOOD, payoutTrusted: false }, personal: true, textsPending: false, fix }).header).toMatchObject({ key: 'header.sellPayoutPersonal', fix: 'payout' })
  })

  it('a personal account while its texts are pending: no header button, no capacity region, one sentence', () => {
    const p = plan('owner', ['sign', 'buy'], { personal: true, textsPending: true })
    expect(p).toEqual({ seat: 'both', header: null, capacity: null, whoActs: null, personalPending: true })
  })
})

/* ── the composition and its budget ──────────────────────────────────────────────────── */

/** The seat, and the session it is the seat of: a person's own session unless `impersonatedBy`. */
function SEAT(role: Role, grants: AuthorityGrant[] = [], over: Record<string, unknown> = {}) {
  const t = {
    tenantId: '11111111-1111-4111-8111-111111111111', orgType: 'customer', dbRole: 'app_tenant', grants, accountKind: 'company', activeMembers: 2,
    role, kybTier: 'T2', userId: 'u', ...over,
  } as never as Parameters<typeof W.marketData>[1]
  sess.current = {
    sessionId: 's', userId: 'u', name: 'n', email: 'e@example.com', status: 'active', locale: 'en', organizationId: '11111111-1111-4111-8111-111111111111',
    organizationName: 'Northwind', role, orgType: 'customer', kybTier: 'T2', memberships: [], impersonatedBy: null, ip: null, grants, accountKind: 'company', activeMembers: 2,
    ...over,
  }
  return { tenant: t, session: sess.current as never as Parameters<typeof W.marketData>[0] }
}

/** The reads that open their own sessions by signature. */
const EXEMPT = new Set(['publishedSeries', 'viewerOf'])

function budget(expected: string[]) {
  expect(trace.wrappers, 'the wrappers this seat opens').toEqual(expected)
  const outside = trace.reads.filter((r) => !r.inWrapper).map((r) => r.name)
  for (const name of outside) expect(EXEMPT.has(name), `${name} ran outside a wrapper and is not exempt`).toBe(true)
}

describe('marketData — a session budget per seat, every transaction read inside a wrapper', () => {
  beforeEach(() => {
    trace.wrappers.length = 0
    trace.reads.length = 0
    trace.depth = 0
    browseCalls.length = 0
    fx.board = BOARD
    fx.mine = [activity('azure_ptu', 2, 1)]
    fx.browse = [browseRow(UUID_A), browseRow(UUID_B, { instrument: 'vertex_gsu' })]
    fx.own = []
    fx.rate = { rate: '150', currency: 'USD', unit: 'PTU-month', rateBasis: 'list', observedAt: NOW }
    fx.desk = null
    fx.standing = GOOD
    fx.holders = { sign: [{ userId: 'a', name: 'Helen Vasquez' }], buy: [] }
    fx.linkable = false
    fx.published = []
    fx.chartable = new Set()
  })

  it('a buyer: ONE staff-shaped wrapper without a chart link; the book read for THIS reader, never the URL\'s', async () => {
    const { session, tenant } = SEAT('buyer_officer')
    const d = await W.marketData(session, tenant, { i: 'azure_ptu', tenantId: 'someone-else' }, undefined, NOW, TODAY)
    budget(['asMarketReader'])
    expect(browseCalls).toEqual([[TX, NOW, { tenantId: '11111111-1111-4111-8111-111111111111' }]])
    expect(d.i).toBe('azure_ptu')
    expect(d.offers?.rows.map((r) => r.id)).toEqual([UUID_A])
    expect(d.reference?.listRate).toMatchObject({ rate: '150', rateBasis: 'list' })
    expect(d.board.map((c) => c.instrument)).not.toContain('bedrock_pt')
    expect(d.plan).toMatchObject({ seat: 'buyer', capacity: { mode: 'posted', buy: true } })
    expect(trace.reads.map((r) => r.name)).not.toContain('sellerStanding')
    expect(trace.reads.map((r) => r.name)).not.toContain('authorityHoldersOf')
  })

  it('a buyer who may see a price chart: the second wrapper is its OWN tenant session, and the link names the first chartable series', async () => {
    fx.linkable = true
    fx.published = [
      { code: 'TE.azure_ptu.westeurope.D3.12m', instrument: 'azure_ptu', region: 'westeurope', dataClass: 'D3' },
      { code: 'TE.azure_ptu.westeurope.D2.12m', instrument: 'azure_ptu', region: 'westeurope', dataClass: 'D2' },
    ]
    fx.chartable = new Set(['TE.azure_ptu.westeurope.D2.12m', 'TE.azure_ptu.westeurope.D3.12m'])
    const { session, tenant } = SEAT('buyer_officer')
    const d = await W.marketData(session, tenant, { i: 'azure_ptu' }, undefined, NOW, TODAY)
    budget(['asMarketReader', 'asSeller'])
    expect(d.chartHref).toBe('/series/TE.azure_ptu.westeurope.D2.12m')
  })

  it('no chart link for a seat the entitlement does not admit — and nothing is read for it', async () => {
    fx.published = [{ code: 'TE.x', instrument: 'azure_ptu', region: 'westeurope', dataClass: 'D2' }]
    const { session, tenant } = SEAT('buyer_officer')
    const d = await W.marketData(session, tenant, {}, undefined, NOW, TODAY)
    expect(d.chartHref).toBeNull()
    expect(trace.reads.map((r) => r.name)).not.toContain('chartableSeriesIn')
    expect(trace.reads.map((r) => r.name)).not.toContain('publishedSeries')
  })

  it('below KYB T1 the posted book is never read: the plan says so, the budget holds', async () => {
    const { session, tenant } = SEAT('buyer_officer', [], { kybTier: 'T0' })
    const d = await W.marketData(session, tenant, { i: 'azure_ptu' }, undefined, NOW, TODAY)
    budget(['asMarketReader'])
    expect(trace.reads.map((r) => r.name)).not.toContain('listBrowse')
    expect(d.plan.capacity?.bookClosed).not.toBeNull()
    expect(d.offers).toEqual({ rows: [], ownIds: [] })
  })

  it("the desk contact is read only for a desk-brokered instrument, inside the reader's wrapper", async () => {
    fx.desk = 'Ruth Adeyemi'
    const { session, tenant } = SEAT('buyer_officer')
    const posted = await W.marketData(session, tenant, { i: 'azure_ptu' }, undefined, NOW, TODAY)
    expect(posted.deskContact).toBeNull()
    trace.reads.length = 0
    const desk = await W.marketData(session, tenant, { i: 'vertex_gsu' }, undefined, NOW, TODAY)
    expect(desk.deskContact).toBe('Ruth Adeyemi')
    expect(trace.reads.find((r) => r.name === 'deskContactIn')?.inWrapper).toBe(true)
    expect(trace.reads.map((r) => r.name)).not.toContain('listBrowse')
  })

  it('this organisation\'s own offers on the book are marked, read staff-shaped inside the wrapper', async () => {
    fx.own = [UUID_A]
    const { session, tenant } = SEAT('buyer_officer')
    const d = await W.marketData(session, tenant, { i: 'azure_ptu' }, undefined, NOW, TODAY)
    expect(d.offers?.ownIds).toEqual([UUID_A])
    expect(trace.reads.find((r) => r.name === 'ownListedIdsIn')?.inWrapper).toBe(true)
  })

  it('a seller: ONE session — its standing — and no board, no book', async () => {
    const { session, tenant } = SEAT('signing_officer')
    const d = await W.marketData(session, tenant, { i: 'azure_ptu' }, undefined, NOW, TODAY)
    budget(['asSeller'])
    expect(d.plan).toMatchObject({ seat: 'seller', header: { kind: 'sell' }, capacity: null })
    expect(d.i).toBeNull()
  })

  it('a seller opening the activity, Buy or Ask sheet has the instrument resolved: the board is read then, and only then', async () => {
    const { session, tenant } = SEAT('signing_officer')
    const d = await W.marketData(session, tenant, { sheet: 'activity' }, undefined, NOW, TODAY)
    expect(trace.wrappers.sort()).toEqual(['asMarketReader', 'asSeller'])
    expect(d.i).toBe('azure_ptu')
    expect(trace.reads.map((r) => r.name)).not.toContain('listBrowse')
  })

  it('a reader (owner without a grant): ONE read — who can act — and nothing of the market', async () => {
    const { session, tenant } = SEAT('owner')
    const d = await W.marketData(session, tenant, {}, undefined, NOW, TODAY)
    budget(['asStaff'])
    expect(d.plan.whoActs).toEqual({ key: 'sellOnly', choose: true })
    expect(d.holders?.sign.map((h) => h.name)).toEqual(['Helen Vasquez'])
  })

  it('an owner holding both grants: the buyer\'s budget plus the seller\'s one', async () => {
    const { session, tenant } = SEAT('owner', ['sign', 'buy'])
    const d = await W.marketData(session, tenant, {}, undefined, NOW, TODAY)
    expect(trace.wrappers.sort()).toEqual(['asMarketReader', 'asSeller'])
    expect(d.plan).toMatchObject({ seat: 'both', header: { kind: 'sell' }, capacity: { buy: true }, whoActs: null })
  })

  it('an impersonated session is drawn the seat and none of its controls', async () => {
    const { session, tenant } = SEAT('buyer_officer', [], { impersonatedBy: '99999999-9999-4999-8999-999999999999' })
    const d = await W.marketData(session, tenant, { i: 'openai_gc' }, undefined, NOW, TODAY)
    expect(d.plan.capacity).toMatchObject({ mode: 'rfq', ask: false, buy: false })
  })

  it('a personal account while its texts are pending reads nothing but "Your transfers"', async () => {
    const { session, tenant } = SEAT('owner', ['sign', 'buy'], { accountKind: 'personal', activeMembers: 1 })
    const d = await W.marketData(session, tenant, {}, undefined, NOW, TODAY)
    budget([])
    expect(d.plan.personalPending).toBe(true)
  })
})

/* ── page.tsx, as source ──────────────────────────────────────────────────────────────── */

describe('market/page.tsx — the order of work', () => {
  const src = readFileSync(join(process.cwd(), 'app/[locale]/(customer)/market/page.tsx'), 'utf8')
  const body = src.slice(src.indexOf('export default async function'))

  it('gates first; the URL, the legacy 308 and the composed read only after the gate', () => {
    const gate = body.indexOf('marketGate(')
    expect(gate).toBeGreaterThan(-1)
    for (const later of ['await searchParams', 'legacyMarketHref(', 'marketData(', 'asMarketReader(']) {
      expect(body.indexOf(later), `${later} after the gate`).toBeGreaterThan(gate)
    }
  })

  it('reads the board itself only on the legacy path, and never edits a sheet', () => {
    const legacy = body.indexOf('if (isLegacyMarketQuery(sp))')
    const reader = body.indexOf('asMarketReader(')
    expect(reader).toBeGreaterThan(legacy)
    expect(reader).toBeLessThan(body.indexOf('const jar = await cookies()'))
    expect(src).not.toMatch(/from '\.\/_sheets\/(?!index)/)
  })
})
