/* lib/queries/market/blotter.ts — the blotter's builders, and the session shape of every read
   (plan v4.1 §1.1 "Blotter" / "Export", 22 Sep 2026).

   Pure TypeScript, no database: the two session wrappers are replaced by recorders that hand
   the query a fake transaction tagged `tenant` or `staff`, and the query modules by stubs that
   note which transaction they were given. The point of the session tests is the plan's table
   — `rfqsForSeller` under a staff session reads every request in the market, and
   `listMyRfqs` under the buyer's own counts zero quotes forever — so each read is pinned to
   the wrapper it must use, and the tenant filter of each private query is read off its SQL. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { InboxRow } from '@/lib/queries/market-seller/documents'
import type { ListingSummary } from '@/lib/queries/market-seller/listings'
import type { RfqForSeller } from '@/lib/queries/market-seller/quotes'
import type { MatchRow } from '@/lib/queries/market-buyer/matches'
import type { RfqBoardRow } from '@/lib/queries/market-buyer/rfq'
import type { OrgJournalLine, OrgSettlementRow } from '@/lib/queries/transfers/org'
import { DONE_SLICE_STATES, OPEN_LISTING_STATES, isOpenOffer, isOpenSlice } from '@/lib/queries/market/workspace-types'
import type { InboxItem, InboxSources } from '@/lib/queries/inbox'
import type { OrgInvoiceRow, OrgWaiverRow } from '@/lib/queries/transfers/org'
import { LISTING_STATE, SLICE_STATE } from '@/domain/enums'

type FakeTx = { kind: 'tenant' | 'staff'; sql: { sql: string; params: unknown[] }[]; next: unknown[] }
const h = vi.hoisted(() => ({
  wrappers: [] as string[],
  calls: [] as [string, string][],
  txs: [] as FakeTx[],
  fixtures: {} as Record<string, unknown>,
}))

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => ({}),
  authSql: () => ({}),
  migratorSql: () => ({}),
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))

function fakeTx(kind: FakeTx['kind']): FakeTx {
  const tx: FakeTx = { kind, sql: [], next: [...((h.fixtures[`${kind}:sql`] as unknown[][] | undefined) ?? [])] }
  h.txs.push(tx)
  return tx
}
const dialect = new PgDialect()

vi.mock('@/lib/queries/market-buyer/sql', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/queries/market-buyer/sql')>()
  return {
    ...real,
    asMarketReader: async (fn: (tx: unknown) => Promise<unknown>) => {
      h.wrappers.push('asMarketReader')
      return fn(fakeTx('staff'))
    },
    // weeklyActivity's own tenant session — read through vi.importActual below, for its SQL.
    asBuyerTenant: async (_ctx: unknown, fn: (tx: unknown) => Promise<unknown>) => {
      h.wrappers.push('asBuyerTenant')
      return fn(fakeTx('tenant'))
    },
    rows: async (tx: FakeTx, q: Parameters<PgDialect['sqlToQuery']>[0]) => {
      tx.sql.push(dialect.sqlToQuery(q))
      return (tx.next.shift() as unknown[] | undefined) ?? []
    },
  }
})
vi.mock('@/lib/queries/market-seller/sql', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/queries/market-seller/sql')>()
  return {
    ...real,
    asSeller: async (_ctx: unknown, fn: (tx: unknown) => Promise<unknown>) => {
      h.wrappers.push('asSeller')
      return fn(fakeTx('tenant'))
    },
  }
})
const stub = (name: string) => async (tx: FakeTx) => {
  h.calls.push([name, tx.kind])
  return h.fixtures[name] ?? []
}
vi.mock('@/lib/queries/market-seller/listings', () => ({ listingSummaries: stub('listingSummaries') }))
vi.mock('@/lib/queries/market-seller/quotes', () => ({ rfqsForSeller: stub('rfqsForSeller') }))
vi.mock('@/lib/queries/market-buyer/matches', () => ({ listMyMatches: stub('listMyMatches') }))
vi.mock('@/lib/queries/market-buyer/rfq', () => ({ listMyRfqs: stub('listMyRfqs') }))
vi.mock('@/lib/queries/market-buyer/instruments', () => ({ instrumentBoard: stub('instrumentBoard') }))
vi.mock('@/lib/queries/market-seller/documents', () => ({
  inboxOf: async () => {
    h.calls.push(['inboxOf', 'own'])
    return h.fixtures.inboxOf ?? []
  },
}))
vi.mock('@/lib/queries/transfers/slice', () => ({ readerOf: (s: { orgType: string } | null) => (s && s.orgType === 'customer' ? { tenantId: 't-1', orgType: 'customer' } : null) }))
vi.mock('@/lib/queries/transfers/org', () => ({
  orgSettlements: async () => {
    h.calls.push(['orgSettlements', 'own'])
    return h.fixtures.orgSettlements ?? null
  },
  orgFeeInvoices: async () => {
    h.calls.push(['orgFeeInvoices', 'own'])
    return h.fixtures.orgFeeInvoices ?? null
  },
}))

/* The inbox's market sources (readMarketRows): the real composer, a scripted read. */
vi.mock('@/lib/queries/inbox', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/queries/inbox')>()
  return {
    ...real,
    fetchInboxSources: async (_ctx: unknown, scope: { only?: string; market: boolean }) => {
      h.calls.push(['fetchInboxSources', `${scope.only ?? 'all'}:${scope.market}`])
      return (h.fixtures.inboxSources as InboxSources | undefined) ?? real.NO_SOURCES
    },
  }
})

// For `entryText` only: the journal table's module imports next-intl's router-bound Link,
// which cannot load outside Next. Nothing here renders it.
vi.mock('@/i18n/navigation', () => ({ Link: () => null, useLinkStatus: () => ({ pending: false }) }))

/* THE SESSION `readTransfers` ASKS (Wave 0 round 4, verdict3-1 #9). `yourMove` is `can()` on
   this request's session — lib/auth/access.ts runs for real; only the session is scripted. The
   tenant below is this session's own seat, as `activeTenant` makes it. */
const sess = vi.hoisted(() => ({
  current: {
    sessionId: 's-1', userId: 'u-1', name: 'n', email: 'e@example.com', status: 'active', locale: 'en',
    organizationId: '11111111-1111-4111-8111-111111111111', organizationName: 'Org', role: 'signing_officer',
    orgType: 'customer', kybTier: 'T2', memberships: [], impersonatedBy: null, ip: null,
  } as Record<string, unknown> | null,
}))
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
const SEAT = { ...(sess.current as Record<string, unknown>) }
const seated = (over: Record<string, unknown> = {}) => {
  sess.current = { ...SEAT, ...over }
}

const B = await import('@/lib/queries/market/blotter')

const TENANT = { tenantId: '11111111-1111-4111-8111-111111111111', orgType: 'customer', dbRole: 'app_tenant', role: 'signing_officer', kybTier: 'T2', userId: 'u-1' } as never
const NOW = '2026-09-14T09:00:00.000Z'

function listing(p: Partial<ListingSummary> & { id: string }): ListingSummary {
  return {
    state: 'listed', instrument: 'azure_ptu', provider: 'azure_foundry', commitmentLabel: 'Azure PTU west', units: '100.000000', unitsAvailable: '100.000000',
    unit: 'PTU-month', expiresOn: '2026-12-31', transferBy: '2026-10-08', corridorStatus: 'open', consentStatus: 'standing', attestationStrength: 'strong',
    priceMode: 'desk', settlementCurrency: 'USD', screenBand: 'green', exitReason: null, enteredStateAt: '2026-09-01T09:00:00.000Z', intakeAt: '2026-08-20T09:00:00.000Z', sliceState: null,
    ...p,
  } as ListingSummary
}
function slice(p: Partial<MatchRow> & { id: string }): MatchRow {
  return {
    side: 'seller', instrument: 'azure_ptu', provider: 'azure_foundry', units: '40.000000', unit: 'PTU-month', state: 'matched', priceCurrency: 'USD',
    matchedAt: '2026-09-02T09:00:00.000Z', consentedAt: null, executedAt: null, settledAt: null, printedAt: null, exitedAt: null, exitReason: null, fundingPending: false,
    confirmation: null,
    ...p,
  } as MatchRow
}

beforeEach(() => {
  h.wrappers.length = 0
  h.calls.length = 0
  h.txs.length = 0
  for (const k of Object.keys(h.fixtures)) delete h.fixtures[k]
})

/* ── Transfers ─────────────────────────────────────────────────────────────────────── */

describe('buildTransfers — offers and slices under one noun', () => {
  it('a listing with a live slice is represented by its slice, not twice', () => {
    const book = B.buildTransfers([listing({ id: 'L1' })], [slice({ id: 'S1' })], new Map([['S1', 'L1']]))
    expect(book.rows.map((r) => r.key)).toEqual(['slice:S1'])
    expect(book.rows[0]).toMatchObject({ kind: 'slice', sheetId: 'S1', side: 'selling', label: 'Azure PTU west', units: '40.000000' })
  })

  it('a listing whose every slice exited is an offer again, beside its exited slice', () => {
    const book = B.buildTransfers([listing({ id: 'L1' })], [slice({ id: 'S1', state: 'withdrawn', exitedAt: '2026-09-05T09:00:00.000Z' })], new Map([['S1', 'L1']]))
    expect(book.rows.map((r) => r.key)).toEqual(['offer:L1', 'slice:S1'])
    expect(book.open).toBe(1)
    expect(book.rows[0]).toMatchObject({ kind: 'offer', side: 'offer', sheetId: 'L1', deadline: '2026-10-08', units: '100.000000', fundingPending: false })
  })

  it('"no live slice" is exact for a divisible listing — one live slice among exited ones keeps the offer out', () => {
    const slices = [slice({ id: 'S1', state: 'refused', exitedAt: '2026-09-05T09:00:00.000Z' }), slice({ id: 'S2' })]
    const book = B.buildTransfers([listing({ id: 'L1', sliceState: 'refused' })], slices, new Map([['S1', 'L1'], ['S2', 'L1']]))
    expect(book.rows.some((r) => r.kind === 'offer')).toBe(false)
  })

  it('counts open exactly as the SQL predicate: open listing states plus slices in flight (not exited, not done)', () => {
    const listings = [listing({ id: 'L1', state: 'intake' }), listing({ id: 'L2', state: 'withdrawn' }), listing({ id: 'L3', state: 'expired' })]
    const slices = [
      slice({ id: 'S1', side: 'buyer', state: 'printed', printedAt: '2026-09-10T09:00:00.000Z' }),
      slice({ id: 'S2', side: 'buyer', state: 'refunded', exitedAt: '2026-09-11T09:00:00.000Z' }),
      slice({ id: 'S3', side: 'buyer', state: 'executed', executedAt: '2026-09-12T09:00:00.000Z' }),
    ]
    const book = B.buildTransfers(listings, slices, new Map())
    // The intake offer and the executed slice (its money is still moving). A printed slice
    // carries no exit stamp but is DONE (DONE_SLICE_STATES) — until 22 Sep 2026 it counted as
    // open forever; a refunded one has exited.
    expect(book.open).toBe(2)
    expect([...book.live].sort()).toEqual(['offer:L1', 'slice:S3'])
  })

  it('a buy-side slice carries no label — the buyer never reads the seller or its listing', () => {
    const book = B.buildTransfers([], [slice({ id: 'S9', side: 'buyer' })], new Map())
    expect(book.rows[0]).toMatchObject({ side: 'buying', label: '' })
  })

  it("a slice's one date is its latest stamp; an offer's is its transfer-by date", () => {
    const s = slice({ id: 'S1', consentedAt: '2026-09-03T10:00:00.000Z', executedAt: '2026-09-04T11:00:00.000Z' })
    expect(B.latestStamp(s)).toBe('2026-09-04T11:00:00.000Z')
    const book = B.buildTransfers([listing({ id: 'L2', transferBy: null })], [s], new Map())
    expect(book.rows.find((r) => r.kind === 'slice')?.deadline).toBe('2026-09-04T11:00:00.000Z')
    expect(book.rows.find((r) => r.kind === 'offer')?.deadline).toBeNull()
  })

  it('orders live first, a funding retry first among them, then the latest movement; closed rows last', () => {
    const listings = [
      listing({ id: 'Lold', enteredStateAt: '2026-08-01T00:00:00.000Z' }),
      listing({ id: 'Lnew', enteredStateAt: '2026-09-12T00:00:00.000Z' }),
      listing({ id: 'Ldead', state: 'withdrawn', enteredStateAt: '2026-09-13T00:00:00.000Z' }),
    ]
    const slices = [
      slice({ id: 'Sfund', side: 'buyer', matchedAt: '2026-07-01T00:00:00.000Z', fundingPending: true }),
      slice({ id: 'Smid', side: 'buyer', matchedAt: '2026-09-05T00:00:00.000Z' }),
    ]
    const book = B.buildTransfers(listings, slices, new Map())
    expect(book.rows.map((r) => r.key)).toEqual(['slice:Sfund', 'offer:Lnew', 'slice:Smid', 'offer:Lold', 'offer:Ldead'])
  })

  it('an empty book is empty', () => {
    expect(B.buildTransfers([], [], new Map())).toMatchObject({ rows: [], open: 0, history: 0, yourMove: 0 })
  })
})

/* ── Open | History and "your move" (plan v4.2 §9.2) ─────────────────────────────── */

describe('transfersView and transferRowsOf — the two views split the book by the one predicate', () => {
  it('transfersView: a listed value wins; anything else is Open', () => {
    expect(B.transfersView('history')).toBe('history')
    expect(B.transfersView('open')).toBe('open')
    expect(B.transfersView(null)).toBe('open')
    expect(B.transfersView('closed')).toBe('open')
    expect(B.transfersView('mine')).toBe('open')
  })

  it('Open holds exactly the live rows and History the rest, each in the book order, the two adding up', () => {
    const listings = [listing({ id: 'L1', state: 'intake' }), listing({ id: 'L2', state: 'withdrawn' }), listing({ id: 'L3' })]
    const slices = [
      slice({ id: 'S1', side: 'buyer', state: 'settled', settledAt: '2026-09-10T09:00:00.000Z' }),
      slice({ id: 'S2', side: 'buyer', state: 'executed', executedAt: '2026-09-12T09:00:00.000Z' }),
      slice({ id: 'S3', side: 'buyer', state: 'expired', exitedAt: '2026-09-11T09:00:00.000Z' }),
    ]
    const book = B.buildTransfers(listings, slices, new Map())
    const open = B.transferRowsOf(book, 'open')
    const history = B.transferRowsOf(book, 'history')
    expect(open.map((r) => r.key).sort()).toEqual(['offer:L1', 'offer:L3', 'slice:S2'])
    expect(history.map((r) => r.key).sort()).toEqual(['offer:L2', 'slice:S1', 'slice:S3'])
    expect([...open, ...history].map((r) => r.key)).toEqual(book.rows.map((r) => r.key))
    expect(book.open).toBe(open.length)
    expect(book.history).toBe(history.length)
    expect(book.open + book.history).toBe(book.rows.length)
  })

  it('History is ordered by the latest movement, newest first', () => {
    const slices = [
      slice({ id: 'Sold', side: 'buyer', state: 'printed', matchedAt: '2026-07-01T09:00:00.000Z', printedAt: '2026-08-01T09:00:00.000Z' }),
      slice({ id: 'Snew', side: 'buyer', state: 'refused', exitedAt: '2026-09-12T09:00:00.000Z' }),
    ]
    const book = B.buildTransfers([listing({ id: 'Lgone', state: 'expired', enteredStateAt: '2026-09-01T00:00:00.000Z' })], slices, new Map())
    expect(B.transferRowsOf(book, 'history').map((r) => r.key)).toEqual(['slice:Snew', 'offer:Lgone', 'slice:Sold'])
  })
})

describe("yourMove — the inbox's two facts, for a seat that holds the verb", () => {
  const only =
    (...held: string[]) =>
    (p: string) =>
      held.includes(p)

  it("a buy-side funding retry is the buyer officer's move (quote.accept)", () => {
    const book = B.buildTransfers([], [slice({ id: 'S1', side: 'buyer', state: 'consented', fundingPending: true })], new Map(), only('quote.accept'))
    expect(book.rows[0]).toMatchObject({ key: 'slice:S1', yourMove: true, fundingPending: true })
    expect(book.yourMove).toBe(1)
  })

  it("…and nobody else's: not a seat without the verb, not the seller watching its buyer, not an exited slice", () => {
    const slices = [
      slice({ id: 'Sbuy', side: 'buyer', fundingPending: true }),
      slice({ id: 'Ssell', side: 'seller', fundingPending: true }),
      slice({ id: 'Sgone', side: 'buyer', fundingPending: true, state: 'refunded', exitedAt: '2026-09-05T09:00:00.000Z' }),
    ]
    expect(B.buildTransfers([], slices, new Map(), only('listing.create')).rows.every((r) => !r.yourMove)).toBe(true)
    const buyer = B.buildTransfers([], slices, new Map(), only('quote.accept'))
    expect(buyer.rows.filter((r) => r.yourMove).map((r) => r.key)).toEqual(['slice:Sbuy'])
    // The funding fact is still carried where it is not the reader's move — the tab says it in words.
    expect(buyer.rows.find((r) => r.key === 'slice:Ssell')).toMatchObject({ fundingPending: true, yourMove: false })
  })

  it("a draft at intake is the signing officer's move (listing.create); a listed or withdrawn offer is not", () => {
    const listings = [listing({ id: 'Ldraft', state: 'intake' }), listing({ id: 'Llisted', state: 'listed' }), listing({ id: 'Lgone', state: 'withdrawn' })]
    const seller = B.buildTransfers(listings, [], new Map(), only('listing.create'))
    expect(seller.rows.filter((r) => r.yourMove).map((r) => r.key)).toEqual(['offer:Ldraft'])
    expect(B.buildTransfers(listings, [], new Map(), only('quote.accept')).yourMove).toBe(0)
  })

  it("is only ever on an open row, and leads the Open view — a funding retry before a draft, the inbox's own order", () => {
    const listings = [listing({ id: 'Lnew', enteredStateAt: '2026-09-13T00:00:00.000Z' }), listing({ id: 'Ldraft', state: 'intake', enteredStateAt: '2026-08-01T00:00:00.000Z' })]
    const slices = [slice({ id: 'Sfund', side: 'buyer', fundingPending: true, matchedAt: '2026-07-01T00:00:00.000Z' }), slice({ id: 'Smid', side: 'buyer', matchedAt: '2026-09-05T00:00:00.000Z' })]
    const book = B.buildTransfers(listings, slices, new Map())
    expect(B.transferRowsOf(book, 'open').map((r) => r.key)).toEqual(['slice:Sfund', 'offer:Ldraft', 'offer:Lnew', 'slice:Smid'])
    for (const r of book.rows) if (r.yourMove) expect(book.live.has(r.key)).toBe(true)
  })

  it("readTransfers reads the reader's own role: a signing officer's draft is its move, a buyer officer's retry is its", async () => {
    h.fixtures.listingSummaries = [listing({ id: 'Ldraft', state: 'intake' })]
    h.fixtures.listMyMatches = [slice({ id: 'Sfund', side: 'buyer', fundingPending: true })]
    seated()
    const seller = await B.readTransfers(TENANT)
    expect(seller.rows.filter((r) => r.yourMove).map((r) => r.key)).toEqual(['offer:Ldraft'])
    seated({ role: 'buyer_officer' })
    const buyer = await B.readTransfers({ ...(TENANT as object), role: 'buyer_officer' } as never)
    expect(buyer.rows.filter((r) => r.yourMove).map((r) => r.key)).toEqual(['slice:Sfund'])
    seated()
  })

  /* verdict3-1 #9: the predicate was `hasPermission(tenant.role, …)`, so an administrator
     acting as the signing officer was told the draft was its move and offered the resume that
     `assert()` then refuses. The rows are the same rows; only "your move" goes. */
  it('an impersonated session reads every row and is told none is its move', async () => {
    h.fixtures.listingSummaries = [listing({ id: 'Ldraft', state: 'intake' })]
    h.fixtures.listMyMatches = [slice({ id: 'Sfund', side: 'buyer', fundingPending: true })]
    seated({ impersonatedBy: '99999999-9999-4999-8999-999999999999' })
    const seller = await B.readTransfers(TENANT)
    expect(seller.rows.map((r) => r.key).sort()).toEqual(['offer:Ldraft', 'slice:Sfund'])
    expect(seller.rows.filter((r) => r.yourMove)).toEqual([])
    expect(seller.yourMove).toBe(0)
    seated({ role: 'buyer_officer', impersonatedBy: '99999999-9999-4999-8999-999999999999' })
    const buyer = await B.readTransfers({ ...(TENANT as object), role: 'buyer_officer' } as never)
    expect(buyer.rows.find((r) => r.key === 'slice:Sfund')).toMatchObject({ fundingPending: true, yourMove: false })
    seated()
  })

  it('a seat whose role does not fit its organisation (0100), or a session that is not this seat, has no move', async () => {
    h.fixtures.listingSummaries = [listing({ id: 'Ldraft', state: 'intake' })]
    h.fixtures.listMyMatches = []
    seated({ orgType: 'te_staff' })
    expect((await B.readTransfers(TENANT)).rows.filter((r) => r.yourMove)).toEqual([])
    seated({ organizationId: '22222222-2222-4222-8222-222222222222' })
    expect((await B.readTransfers(TENANT)).rows.filter((r) => r.yourMove)).toEqual([])
    seated({ userId: 'someone-else' })
    expect((await B.readTransfers(TENANT)).rows.filter((r) => r.yourMove)).toEqual([])
    sess.current = null
    expect((await B.readTransfers(TENANT)).rows.filter((r) => r.yourMove)).toEqual([])
    seated()
    expect((await B.readTransfers(TENANT)).rows.filter((r) => r.yourMove).map((r) => r.key)).toEqual(['offer:Ldraft'])
  })
})

/* ── the one predicate for "open" — every counter agrees (plan v4.2 §9.2) ──────────── */

const I = await vi.importActual<typeof import('@/lib/queries/market-buyer/instruments')>('@/lib/queries/market-buyer/instruments')

describe('one predicate: buildTransfers, buildMarketRows and myActivityByInstrument agree on "open"', () => {
  it('every listing state and every slice state, exited or not: buildTransfers opens exactly what the predicate opens', () => {
    for (const state of LISTING_STATE) {
      const book = B.buildTransfers([listing({ id: 'L', state })], [], new Map())
      expect(book.live.has('offer:L'), state).toBe(isOpenOffer(state))
      expect(isOpenOffer(state), state).toBe((OPEN_LISTING_STATES as readonly string[]).includes(state))
    }
    for (const state of SLICE_STATE) {
      for (const exitedAt of [null, '2026-09-05T09:00:00.000Z']) {
        const book = B.buildTransfers([], [slice({ id: 'S', state, exitedAt })], new Map())
        expect(book.live.has('slice:S'), `${state} exited=${exitedAt !== null}`).toBe(isOpenSlice({ state, exitedAt }))
        expect(isOpenSlice({ state, exitedAt }), state).toBe(exitedAt === null && !(DONE_SLICE_STATES as readonly string[]).includes(state))
      }
    }
  })

  it('the lists themselves: five listing states can still move; settled and printed are the only done slice states', () => {
    expect([...OPEN_LISTING_STATES]).toEqual(['intake', 'attested', 'kyb_cleared', 'consent_precheck', 'listed'])
    expect([...DONE_SLICE_STATES]).toEqual(['settled', 'printed'])
  })

  /* The SQL side, read off the statements themselves: each counter carries the same two lists
     as bound parameters and the same exit, live-slice and deadline clauses. */
  const statesParam = OPEN_LISTING_STATES.join(',')
  const doneParam = DONE_SLICE_STATES.join(',')
  const squash = (q: string) => q.replace(/\s+/g, ' ')

  it('myActivityByInstrument: open-state offers with no unexited slice, slices neither exited nor done, requests before their deadline', async () => {
    const tx = fakeTx('staff')
    await I.myActivityByInstrument(tx as never, (TENANT as { tenantId: string }).tenantId)
    const q = tx.sql[0]
    const text = squash(q.sql)
    expect(q.params).toContain(statesParam)
    expect(q.params).toContain(doneParam)
    expect(text).toMatch(/l\.state::text = any\(string_to_array\(\$\d+, ','\)\)/)
    expect(text).toMatch(/not exists \(select 1 from market\.slice x where x\.listing_id = l\.id and x\.exited_at is null\)/)
    expect(text).toMatch(/s\.exited_at is null and not \(s\.state::text = any\(string_to_array\(\$\d+, ','\)\)\)/)
    expect(text).toMatch(/r\.state = 'open' and r\.deadline_at > ops\.now\(\)/)
  })

  it('an offer is hidden by any unexited slice — the SQL "not exists" — and a done slice stays in History', () => {
    const book = B.buildTransfers([listing({ id: 'L1' })], [slice({ id: 'S1', state: 'settled', settledAt: '2026-09-10T09:00:00.000Z' })], new Map([['S1', 'L1']]))
    expect(book.rows.map((r) => r.key)).toEqual(['slice:S1'])
    expect(book).toMatchObject({ open: 0, history: 1 })
  })

  it('a request is open while open AND before its deadline — the SQL clause — so at the deadline instant it is history', () => {
    const board = [rfqRow({ id: 'R1', deadlineAt: NOW }), rfqRow({ id: 'R2', deadlineAt: '2026-09-14T09:00:00.001Z' })]
    expect(B.buildMyRequests(board, new Map(), NOW).rows.filter((r) => r.open).map((r) => r.id)).toEqual(['R2'])
  })
})

/* ── Requests ──────────────────────────────────────────────────────────────────────── */

const rfqRow = (p: Partial<RfqBoardRow> & { id: string }): RfqBoardRow =>
  ({ instrument: 'openai_gc', provider: 'openai', units: '5000.00', unit: 'USD', region: 'us-east', deadlineAt: '2026-09-20T09:00:00.000Z', state: 'open', quoteCount: 2, openedAt: '2026-09-10T09:00:00.000Z', ...p }) as RfqBoardRow

describe('buildMyRequests / buildQuoteRequests', () => {
  it('mine: the transfer-by date joined on, the sealed count kept, open = open AND before the deadline', () => {
    const board = [rfqRow({ id: 'R1' }), rfqRow({ id: 'R2', deadlineAt: '2026-09-13T09:00:00.000Z' }), rfqRow({ id: 'R3', state: 'cancelled' })]
    const book = B.buildMyRequests(board, new Map([['R1', '2026-10-01']]), NOW)
    expect(book.open).toBe(1)
    expect(book.rows[0]).toMatchObject({ id: 'R1', open: true, transferBy: '2026-10-01', quoteCount: 2, myQuote: null })
    expect(book.rows.find((r) => r.id === 'R2')).toMatchObject({ open: false, transferBy: null })
  })

  it('mine: open rows by the soonest deadline, then the rest by the latest opened', () => {
    const board = [
      rfqRow({ id: 'late', deadlineAt: '2026-09-30T09:00:00.000Z' }),
      rfqRow({ id: 'soon', deadlineAt: '2026-09-15T09:00:00.000Z' }),
      rfqRow({ id: 'closedOld', state: 'closed', openedAt: '2026-08-01T09:00:00.000Z' }),
      rfqRow({ id: 'closedNew', state: 'closed', openedAt: '2026-09-01T09:00:00.000Z' }),
    ]
    expect(B.buildMyRequests(board, new Map(), NOW).rows.map((r) => r.id)).toEqual(['soon', 'late', 'closedNew', 'closedOld'])
  })

  it("quote: the organisation's own requests are dropped, and only its own quote is carried", () => {
    const found = [
      { id: 'R1', instrument: 'openai_gc', units: '10.00', unit: 'USD', region: null, dataClass: null, transferBy: '2026-10-01', deadlineAt: '2026-09-20T09:00:00.000Z', state: 'open', openedAt: NOW, closedAt: null, slice: { listingId: 'L1', unitsAvailable: '50.00', unit: 'USD', state: 'listed', settlementCurrency: 'USD' }, quote: { id: 'Q1', price: '0.9', currency: 'USD', units: '10.00', submittedAt: NOW, validUntil: '2026-09-22T09:00:00.000Z', revealedAt: null, state: 'sealed' } },
      { id: 'OWN', instrument: 'openai_gc', units: '1.00', unit: 'USD', region: null, dataClass: null, transferBy: null, deadlineAt: '2026-09-20T09:00:00.000Z', state: 'open', openedAt: NOW, closedAt: null, slice: null, quote: null },
    ] as RfqForSeller[]
    const book = B.buildQuoteRequests(found, new Set(['OWN']), NOW)
    expect(book.rows.map((r) => r.id)).toEqual(['R1'])
    expect(book.rows[0]).toMatchObject({ backed: true, quoteCount: null, myQuote: { state: 'sealed', price: '0.9', currency: 'USD' } })
  })
})

describe('views, pages and hrefs', () => {
  it('requestsView: a listed value wins; otherwise the seat decides', () => {
    expect(B.requestsView('quote', { request: true, quote: false })).toBe('quote')
    expect(B.requestsView(null, { request: false, quote: true })).toBe('quote')
    expect(B.requestsView(null, { request: true, quote: true })).toBe('mine')
    expect(B.requestsView('nonsense', { request: false, quote: false })).toBe('mine')
  })

  it('moneyView: settlements, invoices and journal are views; anything else falls back to settlements', () => {
    expect(B.moneyView('invoices')).toBe('invoices')
    expect(B.moneyView('journal')).toBe('journal')
    expect(B.moneyView('invoces')).toBe('settlements')
    expect(B.moneyView('Journal')).toBe('settlements')
    expect(B.moneyView('history')).toBe('settlements')
    expect(B.moneyView('')).toBe('settlements')
    expect(B.moneyView(null)).toBe('settlements')
  })

  it('pageOf: ten a page, clamped at both ends', () => {
    const all = Array.from({ length: 23 }, (_, i) => i)
    expect(B.pageOf(all, 1)).toMatchObject({ rows: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], page: 1, pages: 3, total: 23 })
    expect(B.pageOf(all, 3).rows).toEqual([20, 21, 22])
    expect(B.pageOf(all, 99).page).toBe(3)
    expect(B.pageOf(all, 0).page).toBe(1)
    expect(B.pageOf(all, 1.5).page).toBe(1)
    expect(B.pageOf([], 4)).toMatchObject({ rows: [], page: 1, pages: 1, total: 0 })
  })

  it('exportHref is the locale-prefixed route with the tab and view', () => {
    expect(B.exportHref('tr', 'money', 'invoices')).toBe('/tr/market/export?tab=money&view=invoices')
    expect(B.exportHref('en', 'money', 'journal')).toBe('/en/market/export?tab=money&view=journal')
    expect(B.exportHref('en', 'transfers', null)).toBe('/en/market/export?tab=transfers')
    expect(B.exportHref('en', 'transfers', 'history')).toBe('/en/market/export?tab=transfers&view=history')
  })

  it('pickRequestable never points a request at a desk-brokered or refused instrument', () => {
    const cards = [
      { instrument: 'azure_ptu', priceMode: 'desk', status: 'open' },
      { instrument: 'bedrock_pt', priceMode: 'rfq', status: 'refused_in_writing' },
      { instrument: 'openai_gc', priceMode: 'rfq', status: 'open' },
    ] as never[]
    expect(B.pickRequestable(cards, 'azure_ptu')).toBe('openai_gc')
    expect(B.pickRequestable(cards, 'openai_gc')).toBe('openai_gc')
    expect(B.pickRequestable(cards.slice(0, 2), 'azure_ptu')).toBeNull()
  })
})

/* ── Documents and Money ───────────────────────────────────────────────────────────── */

const doc = (p: Partial<InboxRow>): InboxRow =>
  ({ documentId: 'D', kind: 'seller_slice_schedule', rawKind: 'slice_schedule', title: null, sha256: 'ab', uploadedAt: '2026-09-01T09:00:00.000Z', envelopeId: 'E', envelopeState: 'sent', myRole: null, iHaveSigned: false, countersignatureRef: null, acknowledgement: null, ...p }) as InboxRow

describe('buildDocuments', () => {
  it('what waits for me first — the awaitsMe predicate — then the newest, envelope-only rows last', () => {
    const inbox = [
      doc({ documentId: 'old', uploadedAt: '2026-08-01T09:00:00.000Z' }),
      doc({ documentId: 'mine', myRole: 'countersigner', uploadedAt: '2026-07-01T09:00:00.000Z' }),
      doc({ documentId: 'signed', myRole: 'signer', iHaveSigned: true, uploadedAt: '2026-09-10T09:00:00.000Z' }),
      doc({ documentId: 'declined', myRole: 'signer', envelopeState: 'declined', uploadedAt: '2026-09-11T09:00:00.000Z' }),
      doc({ documentId: null, rawKind: 'envelope', myRole: 'countersigner', iHaveSigned: true, uploadedAt: '' }),
    ]
    const out = B.buildDocuments(inbox)
    expect(out.awaiting).toBe(1)
    expect(out.rows.map((r) => r.documentId)).toEqual(['mine', 'declined', 'signed', 'old', null])
    expect(new Set(out.rows.map((r) => r.key)).size).toBe(5)
  })
})

const settlement = (p: Partial<OrgSettlementRow>): OrgSettlementRow =>
  ({ settlementId: 'X', sliceId: 'S', instrument: 'azure_ptu', provider: 'azure_foundry', side: 'seller', direction: 'payee', transferAmount: '0', currency: 'USD', usdRef: null, fundsCollectedAt: NOW, payoutDeadline: '2026-09-16T09:00:00.000Z', holdUntil: null, payoutAt: null, payoutAmount: null, refundedAt: null, state: 'held', sliceState: 'consented', evidencePackId: null, events: [], ...p }) as OrgSettlementRow

describe('awaitingPayout', () => {
  it('sums, per currency and never across, what the reader receives that is neither paid out nor refunded — as decimal strings', () => {
    const rows = [
      settlement({ transferAmount: '15000.100000' }),
      settlement({ transferAmount: '0.200000' }),
      settlement({ transferAmount: '1250000.000000', currency: 'TRY' }),
      settlement({ transferAmount: '999.000000', payoutAt: NOW }),
      settlement({ transferAmount: '777.000000', refundedAt: NOW }),
      settlement({ transferAmount: '555.000000', direction: 'payer' }),
    ]
    expect(B.awaitingPayout(rows)).toEqual([
      { currency: 'USD', total: '15000.3', n: 2, usdRef: null },
      { currency: 'TRY', total: '1250000', n: 1, usdRef: null },
    ])
  })

  it('0.1 + 0.2 is 0.3 — Decimal, never a float', () => {
    expect(B.awaitingPayout([settlement({ transferAmount: '0.1' }), settlement({ transferAmount: '0.2' })])[0].total).toBe('0.3')
  })

  it('nothing awaiting is an empty list, not a zero', () => {
    expect(B.awaitingPayout([settlement({ payoutAt: NOW })])).toEqual([])
  })

  it('a TRY total carries the sum of its USD references — or none when any one is missing, never a partial sum', () => {
    const full = [settlement({ transferAmount: '100', currency: 'TRY', usdRef: '3.1' }), settlement({ transferAmount: '200', currency: 'TRY', usdRef: '6.2' })]
    expect(B.awaitingPayout(full)).toEqual([{ currency: 'TRY', total: '300', n: 2, usdRef: '9.3' }])
    const gap = [...full, settlement({ transferAmount: '50', currency: 'TRY', usdRef: null })]
    expect(B.awaitingPayout(gap)).toEqual([{ currency: 'TRY', total: '350', n: 3, usdRef: null }])
    // A USD total needs no reference.
    expect(B.awaitingPayout([settlement({ transferAmount: '1', usdRef: '1' })])[0].usdRef).toBeNull()
  })
})

const line = (p: Partial<OrgJournalLine>): OrgJournalLine =>
  ({ lineId: 'J', postedAt: NOW, entryDescription: 'payout for slice S — the whole amount, never netted (Invariant 2)', sliceId: 'S', accountType: 'seller_payable', debit: '0.000000', credit: '0.000000', currency: 'USD', reversal: false, entryKind: 'payout', refundReason: null, ...p }) as OrgJournalLine

describe('journalRowsOf — each ledger line named by its transfer, from the same read', () => {
  it("joins the instrument by slice id and keeps the journal's own order", () => {
    const read = {
      settlements: [settlement({ sliceId: 'S1', instrument: 'openai_gc' }), settlement({ sliceId: 'S2', instrument: 'azure_ptu' })],
      journal: [line({ lineId: 'J3', sliceId: 'S2' }), line({ lineId: 'J1', sliceId: 'S1' }), line({ lineId: 'J2', sliceId: 'S1', reversal: true })],
    }
    const rows = B.journalRowsOf(read)
    expect(rows.map((r) => [r.lineId, r.instrument, r.reversal])).toEqual([
      ['J3', 'azure_ptu', false],
      ['J1', 'openai_gc', false],
      ['J2', 'openai_gc', true],
    ])
  })

  it('a line with no slice, or a slice the read did not return, names no instrument — never a guessed one', () => {
    const rows = B.journalRowsOf({ settlements: [settlement({ sliceId: 'S1', instrument: 'openai_gc' })], journal: [line({ lineId: 'J1', sliceId: null }), line({ lineId: 'J2', sliceId: 'S9' })] })
    expect(rows.map((r) => r.instrument)).toEqual([null, null])
    expect(rows[1].sliceId).toBe('S9')
  })

  it('no journal is no rows', () => {
    expect(B.journalRowsOf({ settlements: [settlement({})], journal: [] })).toEqual([])
  })

  it("the tab shows an entry's description without the slice uuid in it (ui-rules §3); the export keeps it whole", async () => {
    const { entryText } = await import('@/components/transfers/settlements-table')
    const uuid = '3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b'
    expect(entryText(`payout for slice ${uuid} — the whole amount, never netted (Invariant 2)`)).toBe('payout for slice — the whole amount, never netted (Invariant 2)')
    expect(entryText(`funds collected on consent for slice ${uuid.toUpperCase()} (ADR-04)`)).toBe('funds collected on consent for slice (ADR-04)')
    expect(entryText('no id here')).toBe('no id here')
    const [, row] = B.journalCsv(B.journalRowsOf({ settlements: [], journal: [line({ credit: '1.000000', entryDescription: `payout for slice ${uuid}` })] }), NOW).split('\n')
    expect(row).toContain(`payout for slice ${uuid}`)
  })

  it('the tab names an entry by its kind in the reader\'s words, a refund with its reason; the codes one hover away (debt #39)', async () => {
    const { entryLabel, entryTitle } = await import('@/components/transfers/settlements-table')
    const G = { kind: { collect: 'Tahsilat', payout: 'Ödeme', refund: 'İade' }, reason: { expired: 'süresi doldu' }, refundBecause: 'İade · {reason}' }
    const uuid = '3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b'
    expect(entryLabel(line({ entryKind: 'collect' }), G)).toBe('Tahsilat')
    expect(entryLabel(line({ entryKind: 'refund', refundReason: 'expired' }), G)).toBe('İade · süresi doldu')
    expect(entryLabel(line({ entryKind: 'refund', refundReason: null }), G)).toBe('İade')
    // A reason the gloss map does not carry is never printed as a code: the kind alone.
    expect(entryLabel(line({ entryKind: 'refund', refundReason: 'withdrawn' }), G)).toBe('İade')
    // A kind this build cannot read falls back to the description without its ids — never a guessed kind.
    expect(entryLabel(line({ entryKind: null, entryDescription: `fx for slice ${uuid} (FX out)` }), G)).toBe('fx for slice (FX out)')
    // No glosses (a caller that passes none): the same fallback.
    expect(entryLabel(line({ entryKind: 'payout', entryDescription: `payout for slice ${uuid} — the whole amount, never netted (Invariant 2)` }))).toBe(
      'payout for slice — the whole amount, never netted (Invariant 2)',
    )
    expect(entryTitle(line({ entryKind: 'refund', refundReason: 'expired' }))).toBe('refund · expired')
    expect(entryTitle(line({ entryKind: 'collect' }))).toBe('collect')
    expect(entryTitle(line({ entryKind: null, entryDescription: `fx for slice ${uuid} (FX out)` }))).toBe(`fx for slice ${uuid} (FX out)`)
  })
})

/* ── CSV ───────────────────────────────────────────────────────────────────────────── */

describe('CSV — codes untranslated, decimals at full precision, CSV_COLUMNS shape', () => {
  it("transfers: one view, named on every row, with the reader's own your_move", () => {
    const book = B.buildTransfers([listing({ id: 'L1', commitmentLabel: 'West, "reserved"' }), listing({ id: 'L2', state: 'intake' })], [], new Map())
    const lines = B.transfersCsv(B.transferRowsOf(book, 'open'), 'open', NOW).trimEnd().split('\n')
    expect(lines[0]).toBe('kind,id,view,side,instrument,provider,label,state,deadline,since,funding_pending,your_move,instrument_unit,value,value_high,unit,currency,observed_at,data_quality,completeness_pct,n,suppressed_reason')
    expect(lines).toHaveLength(3)
    expect(lines).toContain(`offer,L1,open,offer,azure_ptu,azure_foundry,"West, ""reserved""",listed,2026-10-08,2026-09-01T09:00:00.000Z,false,false,PTU-month,100.000000,,count,,${NOW},measured,,,`)
    expect(lines.some((l) => l.startsWith('offer,L2,open,offer,') && l.includes(',intake,') && l.includes(',false,true,PTU-month,'))).toBe(true)
    const gone = B.buildTransfers([listing({ id: 'L3', state: 'expired' })], [], new Map())
    expect(B.transfersCsv(B.transferRowsOf(gone, 'history'), 'history', NOW).split('\n')[1].startsWith('offer,L3,history,offer,')).toBe(true)
  })

  it('settlements carry the currency as the unit and an unknown currency as a reason, never as dollars', () => {
    const csv = B.settlementsCsv([settlement({ settlementId: 'X1', transferAmount: '1250000.000000', currency: 'TRY', usdRef: '37000.000000' }), settlement({ settlementId: 'X2', transferAmount: '5.000000', currency: 'EUR' })], NOW)
    const [, try_, eur] = csv.trimEnd().split('\n')
    expect(try_.endsWith(`1250000.000000,,TRY,TRY,${NOW},measured,,,`)).toBe(true)
    expect(eur.endsWith(`,,,count,,${NOW},unmeasurable,,,currency_unknown:EUR`)).toBe(true)
  })

  it('documents carry identity and observed_at, no invented figure', () => {
    const csv = B.documentsCsv(B.buildDocuments([doc({ documentId: 'D1', myRole: 'signer' })]).rows, NOW)
    expect(csv.split('\n')[0]).toBe('document_id,kind,raw_kind,title,sha256,uploaded_at,envelope_id,envelope_state,my_role,i_have_signed,awaiting_me,observed_at')
    expect(csv.split('\n')[1]).toBe(`D1,seller_slice_schedule,slice_schedule,,ab,2026-09-01T09:00:00.000Z,E,sent,signer,false,true,${NOW}`)
  })

  it('journal: one line a row, its side a code and the amount on that side the figure, at full precision', () => {
    const rows = B.journalRowsOf({
      settlements: [settlement({ sliceId: 'S1', instrument: 'openai_gc' })],
      journal: [
        line({ lineId: 'J1', sliceId: 'S1', credit: '1250000.000000', currency: 'TRY', entryKind: 'collect', entryDescription: 'funds collected on consent for slice S1 (ADR-04)' }),
        line({ lineId: 'J2', sliceId: 'S1', debit: '0.100000', reversal: true, entryKind: 'refund', refundReason: 'expired', entryDescription: 'refund in full for slice S1 — "late", reason (20 §3)' }),
        line({ lineId: 'J3', sliceId: null, debit: '5.000000', currency: 'EUR', entryKind: null }),
      ],
    })
    const [head, collect, refund, eur] = B.journalCsv(rows, NOW).trimEnd().split('\n')
    expect(head).toBe(
      'line_id,posted_at,slice_id,instrument,account_type,side,reversal,entry_kind,refund_reason,entry_description,value,value_high,unit,currency,observed_at,data_quality,completeness_pct,n,suppressed_reason',
    )
    // The kind and a refund's reason as codes (debt #39); the description still word for word.
    expect(collect).toBe(`J1,${NOW},S1,openai_gc,seller_payable,credit,false,collect,,funds collected on consent for slice S1 (ADR-04),1250000.000000,,TRY,TRY,${NOW},measured,,,`)
    expect(refund).toBe(`J2,${NOW},S1,openai_gc,seller_payable,debit,true,refund,expired,"refund in full for slice S1 — ""late"", reason (20 §3)",0.100000,,USD,USD,${NOW},measured,,,`)
    // An unknown currency is a reason, never dollars; an unnamed instrument or kind is empty, not guessed.
    expect(eur.startsWith(`J3,${NOW},,,seller_payable,debit,false,,,`)).toBe(true)
    expect(eur.endsWith(`,,,count,,${NOW},unmeasurable,,,currency_unknown:EUR`)).toBe(true)
  })

  it('journal: no lines is a header and nothing else', () => {
    expect(B.journalCsv([], NOW)).toBe(`${B.JOURNAL_CSV_COLUMNS.join(',')}\n`)
  })

  it('requests name their view on every row', () => {
    const book = B.buildMyRequests([rfqRow({ id: 'R1' })], new Map(), NOW)
    expect(B.requestsCsv(book.rows, 'mine', NOW).split('\n')[1].startsWith('R1,mine,openai_gc,open,2026-09-20T09:00:00.000Z,,2,')).toBe(true)
  })
})

/* ── session shapes ────────────────────────────────────────────────────────────────── */

describe('the session shape of every read (plan §1.1 table)', () => {
  it('readTransfers: listings under the TENANT session; slices and their listings staff-shaped, filtered by the tenant', async () => {
    h.fixtures.listingSummaries = [listing({ id: 'L1' })]
    h.fixtures.listMyMatches = [slice({ id: 'S1' })]
    h.fixtures['staff:sql'] = [[{ slice_id: 'S1', listing_id: 'L1' }]]
    const book = await B.readTransfers(TENANT)
    expect(h.calls).toContainEqual(['listingSummaries', 'tenant'])
    expect(h.calls).toContainEqual(['listMyMatches', 'staff'])
    const staff = h.txs.find((t) => t.kind === 'staff')!
    expect(staff.sql[0].sql).toMatch(/from market\.slice s where s\.tenant_id = \$1::uuid/)
    expect(staff.sql[0].params).toEqual([(TENANT as { tenantId: string }).tenantId])
    expect(book.rows.map((r) => r.key)).toEqual(['slice:S1'])
  })

  it('readRequestsMine: staff-shaped with the tenant passed (a quote row is the seller\'s)', async () => {
    h.fixtures.listMyRfqs = [rfqRow({ id: 'R1' })]
    h.fixtures['staff:sql'] = [[{ id: 'R1', transfer_by: '2026-10-01' }]]
    const book = await B.readRequestsMine(TENANT, NOW)
    expect(h.wrappers).toEqual(['asMarketReader'])
    expect(h.calls).toEqual([['listMyRfqs', 'staff']])
    expect(h.txs[0].sql[0].sql).toMatch(/where r\.tenant_id = \$1::uuid/)
    expect(book.rows[0].transferBy).toBe('2026-10-01')
  })

  it('readRequestsQuote: the TENANT session — under a staff one rfqsForSeller reads every request', async () => {
    h.fixtures.rfqsForSeller = []
    h.fixtures['tenant:sql'] = [[{ id: 'OWN' }]]
    await B.readRequestsQuote(TENANT, NOW)
    expect(h.wrappers).toEqual(['asSeller'])
    expect(h.calls).toEqual([['rfqsForSeller', 'tenant']])
    expect(h.txs[0].sql[0].sql).toMatch(/where r\.tenant_id = core\.current_tenant\(\)/)
  })

  it('readDocuments and the money reads open their own sessions; money needs a customer reader', async () => {
    h.fixtures.inboxOf = [doc({})]
    expect((await B.readDocuments(TENANT)).rows).toHaveLength(1)
    expect(await B.readSettlements({ orgType: 'te_staff' } as never)).toBeNull()
    expect(h.calls).not.toContainEqual(['orgSettlements', 'own'])
    h.fixtures.orgFeeInvoices = { invoices: [], waivers: [], observedAt: NOW }
    expect(await B.readInvoices({ orgType: 'customer' } as never)).toMatchObject({ invoices: [] })
    expect(h.wrappers).toEqual([])
  })

  it('readJournal is the settlements read — orgSettlements, once — and needs a customer reader', async () => {
    expect(await B.readJournal({ orgType: 'te_staff' } as never)).toBeNull()
    expect(h.calls).toEqual([])
    h.fixtures.orgSettlements = { settlements: [settlement({ sliceId: 'S1', instrument: 'vertex_pt' })], journal: [line({ lineId: 'J1', sliceId: 'S1' })], recon: { blocked: false }, observedAt: NOW }
    const read = await B.readJournal({ orgType: 'customer' } as never)
    expect(h.calls).toEqual([['orgSettlements', 'own']])
    expect(read).toEqual({ rows: [expect.objectContaining({ lineId: 'J1', instrument: 'vertex_pt' })], observedAt: NOW })
    expect(h.wrappers).toEqual([])
  })

})

/* ── Your transfers: one list, three views (W2, BUILD-SPEC §3.3) ─────────────────────── */

const VIEWER = { areas: ['market', 'register'] as const, mayOpen: () => true } as never
const ALL: (p: string) => boolean = () => true
const req = (p: Partial<Parameters<typeof B.buildMyRequests>[0][number]> & { id: string }) => rfqRow(p)
const docRow = (p: Partial<InboxRow>) => B.buildDocuments([doc(p)]).rows[0]
const item = (p: Partial<InboxItem> & { kind: InboxItem['kind'] }): InboxItem => ({ key: `${p.kind}:x`, permission: 'quote.accept', at: null, ...p }) as InboxItem

describe('buildMarketRows — every row one control, Open | History by the one predicate', () => {
  it('a funding item gives its slice row "Retry payment"; its name is then text, never a second control', () => {
    const book = B.buildTransfers([], [slice({ id: 'S1', side: 'buyer', fundingPending: true })], new Map())
    const rows = B.buildMarketRows({ transfers: book, myRequests: [], priceRequests: [], documents: [] }, [item({ kind: 'funding', key: 'funding:S1', sliceId: 'S1', instrument: 'azure_ptu' })], ALL, NOW, VIEWER)
    expect(rows.open).toHaveLength(1)
    expect(rows.open[0]).toMatchObject({ key: 'slice:S1', inboxKind: 'funding', next: null, action: { labelKey: 'common.work.action.retryPayment' } })
    expect(rows.open[0].action?.href).toContain('sheet=transfer')
  })

  it('a row the inbox holds nothing for carries one muted sentence and opens its record by its name', () => {
    const book = B.buildTransfers([], [slice({ id: 'S2', state: 'consent_requested' })], new Map())
    const [row] = B.buildMarketRows({ transfers: book, myRequests: [], priceRequests: [], documents: [] }, [], ALL, NOW, VIEWER).open
    expect(row).toMatchObject({ action: null, next: { key: 'provider' }, record: { sheet: 'transfer', id: 'S2' }, state: { code: 'consent_requested', of: 'slice' } })
  })

  it('offers: checks while being checked, the desk for a desk-listed one, "on offer until" otherwise; an amber review waits with its date', () => {
    const listings = [listing({ id: 'Lchk', state: 'attested' }), listing({ id: 'Ldesk' }), listing({ id: 'Lpost', priceMode: 'posted', expiresOn: '2027-02-11' }), listing({ id: 'Lamb', state: 'consent_precheck' })]
    const book = B.buildTransfers(listings, [], new Map())
    const amber = item({ kind: 'amber_hold', key: 'amber_hold:Lamb', permission: 'listing.create', at: '2026-09-16T09:00:00.000Z', listingId: 'Lamb', instrument: 'azure_ptu', distressSigned: true })
    const rows = B.buildMarketRows({ transfers: book, myRequests: [], priceRequests: [], documents: [] }, [amber], ALL, NOW, VIEWER).open
    const next = Object.fromEntries(rows.map((r) => [r.key, r.next]))
    expect(next['offer:Lchk']).toEqual({ key: 'checks' })
    expect(next['offer:Ldesk']).toEqual({ key: 'desk' })
    expect(next['offer:Lpost']).toEqual({ key: 'until', at: '2027-02-11' })
    // A signed statement waits on compliance: no button, the review's date instead.
    expect(next['offer:Lamb']).toEqual({ key: 'review', at: '2026-09-16T09:00:00.000Z' })
    expect(rows.find((r) => r.key === 'offer:Lamb')?.action).toBeNull()
  })

  it("a draft continues in Sell; an unsigned amber hold asks for the statement — the inbox's first item wins, one action a row", () => {
    const book = B.buildTransfers([listing({ id: 'L1', state: 'intake' })], [], new Map())
    const items = [
      item({ kind: 'amber_hold', key: 'amber_hold:L1', permission: 'listing.create', listingId: 'L1', instrument: 'azure_ptu', distressSigned: false }),
      item({ kind: 'draft', key: 'draft:L1', permission: 'listing.create', listingId: 'L1', instrument: 'azure_ptu', label: 'x', step: 'units' as never }),
    ]
    const [row] = B.buildMarketRows({ transfers: book, myRequests: [], priceRequests: [], documents: [] }, items, ALL, NOW, VIEWER).open
    expect(row.action?.labelKey).toBe('common.work.action.explainPrice')
    expect(row.inboxKind).toBe('amber_hold')
  })

  it('the buyer confirmation (D4): a buy holder confirms; another buyer seat waits for its company; the seller waits for the buyer', () => {
    const due = '2026-09-16T15:00:00.000Z'
    const pending = { state: 'pending' as never, dueAt: due }
    const book = B.buildTransfers([], [slice({ id: 'Sb', side: 'buyer', confirmation: pending }), slice({ id: 'Ss', side: 'seller', confirmation: pending })], new Map())
    const holder = B.buildMarketRows({ transfers: book, myRequests: [], priceRequests: [], documents: [] }, [item({ kind: 'buyer_confirm', key: 'buyer_confirm:Sb', sliceId: 'Sb', instrument: 'azure_ptu', dueAt: due })], ALL, NOW, VIEWER).open
    expect(holder.find((r) => r.key === 'slice:Sb')?.action?.labelKey).toBe('common.work.action.confirmTerms')
    expect(holder.find((r) => r.key === 'slice:Ss')?.next).toEqual({ key: 'awaitingBuyer', at: due })
    const other = B.buildMarketRows({ transfers: book, myRequests: [], priceRequests: [], documents: [] }, [], ALL, NOW, VIEWER).open
    expect(other.find((r) => r.key === 'slice:Sb')).toMatchObject({ action: null, next: { key: 'awaitingYourCompany', at: due } })
    // No new chip or column: the state is still the slice's own.
    expect(other.find((r) => r.key === 'slice:Sb')?.state).toEqual({ code: 'matched', of: 'slice' })
  })

  it('request rows only for a seat that can open them, document rows only for a seat that signs', () => {
    const src = {
      transfers: B.buildTransfers([], [], new Map()),
      myRequests: B.buildMyRequests([req({ id: 'R1' })], new Map(), NOW).rows,
      priceRequests: B.buildQuoteRequests([], new Set(), NOW).rows.concat(B.buildMyRequests([req({ id: 'R2' })], new Map(), NOW).rows),
      documents: [docRow({ documentId: 'D1', myRole: 'signer' })],
    }
    const keys = (may: (p: string) => boolean) => B.buildMarketRows(src, [], may as never, NOW, VIEWER).open.map((r) => r.key).sort()
    expect(keys(() => true)).toEqual(['document:D1', 'price:R2', 'request:R1'])
    expect(keys((p) => p === 'rfq.create')).toEqual(['request:R1'])
    expect(keys((p) => p === 'quote.submit')).toEqual(['price:R2'])
    expect(keys((p) => p === 'signature.sign')).toEqual(['document:D1'])
    expect(keys(() => false)).toEqual([])
  })

  it('a document waiting for me opens its own page and signs through its action; one I signed is not a row', () => {
    const src = { transfers: B.buildTransfers([], [], new Map()), myRequests: [], priceRequests: [], documents: [docRow({ documentId: 'D1', myRole: 'signer', kind: 'slice_schedule' as never }), docRow({ documentId: 'D2', myRole: 'signer', iHaveSigned: true })] }
    const sign = item({ kind: 'document', key: 'document:D1', permission: 'signature.sign', documentId: 'D1', documentKind: 'slice_schedule', title: null })
    const rows = B.buildMarketRows(src, [sign], ALL, NOW, VIEWER)
    expect(rows.open.map((r) => r.key)).toEqual(['document:D1'])
    expect(rows.open[0]).toMatchObject({ record: { document: 'D1' }, action: { labelKey: 'common.work.action.signTerms' } })
    expect(rows.history).toEqual([])
  })

  it('my request: prices sealed until the deadline; with prices to accept it stays Open past the deadline and says "Accept a price"', () => {
    const src = {
      transfers: B.buildTransfers([], [], new Map()),
      myRequests: B.buildMyRequests([req({ id: 'R1' }), req({ id: 'R2', deadlineAt: '2026-09-13T09:00:00.000Z' }), req({ id: 'R3', deadlineAt: '2026-09-12T09:00:00.000Z' })], new Map(), NOW).rows,
      priceRequests: [],
      documents: [],
    }
    const quotes = item({ kind: 'quotes', key: 'quotes:R2', rfqId: 'R2', instrument: 'openai_gc', quotes: 2 })
    const rows = B.buildMarketRows(src, [quotes], ALL, NOW, VIEWER)
    expect(rows.open.map((r) => r.key)).toEqual(['request:R2', 'request:R1'])
    expect(rows.open[0].action?.labelKey).toBe('common.work.action.acceptPrice')
    expect(rows.open[1].next).toEqual({ key: 'sealedUntil', at: '2026-09-20T09:00:00.000Z' })
    expect(rows.history.map((r) => r.key)).toEqual(['request:R3'])
    expect(rows.history[0].next).toEqual({ key: 'ended', at: '2026-09-12T09:00:00.000Z' })
  })

  it('order: action rows first in the inbox order, then the soonest due date, undated last; History newest first', () => {
    const listings = [listing({ id: 'Lfar', priceMode: 'posted', expiresOn: '2027-06-01' }), listing({ id: 'Lnear', priceMode: 'posted', expiresOn: '2026-10-01' }), listing({ id: 'Lgone', state: 'withdrawn', enteredStateAt: '2026-09-01T00:00:00.000Z' }), listing({ id: 'Lgone2', state: 'expired', enteredStateAt: '2026-09-10T00:00:00.000Z' })]
    const slices = [slice({ id: 'Sq', state: 'consented' }), slice({ id: 'Sf', side: 'buyer', fundingPending: true })]
    const book = B.buildTransfers(listings, slices, new Map())
    const src = { transfers: book, myRequests: B.buildMyRequests([req({ id: 'R1', deadlineAt: '2026-09-15T00:00:00.000Z' })], new Map(), NOW).rows, priceRequests: [], documents: [] }
    const items = [item({ kind: 'funding', key: 'funding:Sf', sliceId: 'Sf', instrument: 'azure_ptu' }), item({ kind: 'quotes', key: 'quotes:R1', rfqId: 'R1', instrument: 'openai_gc', quotes: 1 })]
    const rows = B.buildMarketRows(src, items, ALL, NOW, VIEWER)
    expect(rows.open.map((r) => r.key)).toEqual(['slice:Sf', 'request:R1', 'offer:Lnear', 'offer:Lfar', 'slice:Sq'])
    expect(rows.history.map((r) => r.key)).toEqual(['offer:Lgone2', 'offer:Lgone'])
    for (const r of [...rows.open, ...rows.history]) expect(r.action === null || r.next === null, `${r.key} carries at most one control`).toBe(true)
  })

  it('History rows never carry an action, whatever the inbox holds', () => {
    const book = B.buildTransfers([], [slice({ id: 'Sx', side: 'buyer', fundingPending: true, state: 'refunded', exitedAt: NOW })], new Map())
    const rows = B.buildMarketRows({ transfers: book, myRequests: [], priceRequests: [], documents: [] }, [item({ kind: 'funding', key: 'funding:Sx', sliceId: 'Sx', instrument: 'azure_ptu' })], ALL, NOW, VIEWER)
    expect(rows.open).toEqual([])
    expect(rows.history[0]).toMatchObject({ action: null, next: { key: 'ended' } })
  })
})

describe('buildMoneyRows — one ledger table: lines, fees, waivers, newest first', () => {
  const fee = (p: Partial<OrgInvoiceRow>): OrgInvoiceRow =>
    ({ invoiceId: 'I1', number: 'TE-1', side: 'seller', amount: '590.000000', currency: 'USD', usdRef: null, issuedAt: '2026-09-12T09:00:00.000Z', sliceId: 'S1', instrument: 'azure_ptu', transferAmount: null, transferCurrency: null, payoutAmount: null, ...p }) as OrgInvoiceRow
  const waiver = (p: Partial<OrgWaiverRow>): OrgWaiverRow => ({ sliceId: 'S2', instrument: 'openai_gc', wouldHaveBeen: '120.000000', currency: 'USD', at: '2026-09-11T09:00:00.000Z', ...p })

  it('a ledger line is a debit XOR a credit: its side and the amount on that side; a fee keeps its number and USD reference', () => {
    const journal = B.journalRowsOf({ settlements: [settlement({ sliceId: 'S1' })], journal: [line({ lineId: 'J1', sliceId: 'S1', debit: '11800.000000', entryKind: 'collect', postedAt: '2026-09-13T09:00:00.000Z' }), line({ lineId: 'J2', credit: '11210.000000', entryKind: 'payout', reversal: true, postedAt: '2026-09-10T09:00:00.000Z' })] })
    const rows = B.buildMoneyRows(journal, [fee({ currency: 'TRY', usdRef: '18.000000' })], [waiver({})])
    expect(rows.map((r) => r.key)).toEqual(['line:J1', 'fee:I1', 'waiver:S2', 'line:J2'])
    expect(rows[0]).toMatchObject({ kind: 'line', side: 'debit', amount: '11800.000000', entryKind: 'collect', instrument: 'azure_ptu', accountType: 'seller_payable' })
    expect(rows[1]).toMatchObject({ kind: 'fee', number: 'TE-1', amount: '590.000000', currency: 'TRY', usdRef: '18.000000', side: null })
    expect(rows[2]).toMatchObject({ kind: 'waiver', amount: '120.000000', sliceId: 'S2' })
    expect(rows[3]).toMatchObject({ side: 'credit', amount: '11210.000000', reversal: true })
  })

  it('nothing moved is no rows', () => {
    expect(B.buildMoneyRows([], [], [])).toEqual([])
  })
})

describe('readMarketRows and readMoney — each part in its own session shape', () => {
  it('readMarketRows: transfers as readTransfers reads them, the requests the seat reads, and the inbox market-only', async () => {
    seated({ role: 'buyer_officer' })
    const tenant = { ...(TENANT as object), role: 'buyer_officer' } as never
    await B.readMarketRows(sess.current as never, tenant, NOW, VIEWER)
    expect(h.calls).toEqual(expect.arrayContaining([['listingSummaries', 'tenant'], ['listMyMatches', 'staff'], ['listMyRfqs', 'staff'], ['fetchInboxSources', 'market:true']]))
    // A buyer officer prices nothing: the seller's request read is never opened.
    expect(h.calls.some(([n]) => n === 'rfqsForSeller')).toBe(false)
    seated()
  })

  it('readMoney: the settlements read and the fee read, once each; null for a seat that is not a customer', async () => {
    h.fixtures.orgSettlements = { settlements: [settlement({ transferAmount: '10' })], journal: [line({ lineId: 'J1', credit: '1.000000' })], recon: { blocked: false, runId: null, maxBreakAbs: null, currency: null, ranAt: null }, observedAt: NOW }
    h.fixtures.orgFeeInvoices = { invoices: [], waivers: [], observedAt: NOW }
    const book = await B.readMoney({ orgType: 'customer' } as never)
    expect(h.calls).toEqual([['orgSettlements', 'own'], ['orgFeeInvoices', 'own']])
    expect(book).toMatchObject({ onItsWay: [{ currency: 'USD', total: '10' }], recon: null, rows: [expect.objectContaining({ key: 'line:J1' })] })
    expect(await B.readMoney({ orgType: 'te_staff' } as never)).toBeNull()
  })
})
