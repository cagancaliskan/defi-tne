/* "Your transfers" — the reads behind the Market's own rows and the pure builders that shape
   them (plan v4.1 §1.1 "Blotter" and "Export", 22 Sep 2026; Wave 2 "Market by role",
   BUILD-SPEC §3.3, 25 Sep 2026).

   One module for the rows (app/[locale]/(customer)/market/_views/*.tsx) AND the CSV export
   (market/export/route.ts), so a row and its export can never read two different things: the
   route calls the same `read*` helper the view rendered from, and the CSV builders below take
   the same rows.

   WAVE 2. The four tabs (Transfers · Requests · Documents · Money) became three views of one
   list — Open · History · Money — and a row is no longer a record of one table but a thing this
   organisation is doing: a transfer either side, a request it made, a request it may price, a
   document waiting for this person. `buildMarketRows` merges them, and each row carries AT MOST
   ONE control: the action `workActionFor` (lib/queries/work-actions.ts) gives its inbox item —
   the same button Home and the bell show for it (R3) — or, when the row needs nobody here, its
   name, which opens the record.

   SESSION SHAPES — each read says which wrapper it opens and why; tests/unit/queries/market/
   blotter.test.ts pins them.

     readTransfers(tenant)         listingSummaries under the TENANT session (asSeller: RLS
                                   returns this organisation's own listings) ∥ listMyMatches
                                   + sliceListings STAFF-SHAPED (asMarketReader) with the
                                   tenant passed — a slice's buyer cannot read the seller's
                                   listing row, so the tenant session would lose buyer-side
                                   rows at the first join (matches.ts header).
     readRequestsMine(tenant)      listMyRfqs + rfqTransferBy STAFF-SHAPED, tenant passed: a
                                   quote row is the SELLER's, so the buyer's own session would
                                   count zero quotes against its own request.
     readRequestsQuote(tenant)     rfqsForSeller + ownRfqIds under the TENANT session: its
                                   lateral join reads `core.current_tenant()`, which is NULL
                                   under a staff session, and `staff_r` would return every
                                   request in the market.
     readDocuments(tenant)         inboxOf — opens its own tenant sessions.
     readMarketRows(…)             the four above and the inbox's market sources
                                   (fetchInboxSources, `only: 'market'`), each in its own shape.
     readSettlements / readInvoices(session)   orgSettlements / orgFeeInvoices — staff-shaped,
                                   filtered by the reader's tenant as a party (transfers/org.ts).
     readJournal(session)          readSettlements — the journal is the same read's `journal`.
     readMoney(session)            readSettlements ∥ readInvoices: the Money view's one table.

   Every builder is pure: no clock read (the caller passes `now`), no translation (codes stay
   codes — CLAUDE.md rule 10), money and quantities as decimal strings end to end (rule 3). */
import { dec } from '@/domain/decimal'
import { INSTRUMENT_KIND, type InstrumentKind, type ProviderKind } from '@/domain/enums'
import { can } from '@/lib/auth/access'
import { permits, type Permission } from '@/lib/auth/roles'
import { getSession, type AppSession, type TenantContext } from '@/lib/auth/session'
import type { Viewer } from '@/lib/entity'
import { CSV_COLUMNS, csvEscape, toCsvRow, type Currency, type FigureLike } from '@/lib/fmt/fmt-v0'
import type { LedgerEntryKind } from '@/lib/ledger/rules'
import { composeInbox, fetchInboxSources, INBOX_ORDER, type InboxItem, type InboxKind } from '@/lib/queries/inbox'
import { asMarketReader, raw, rows, toIsoDate, type Tx } from '@/lib/queries/market-buyer/sql'
import { listMyMatches, type MatchRow } from '@/lib/queries/market-buyer/matches'
import { listMyRfqs, type RfqBoardRow } from '@/lib/queries/market-buyer/rfq'
import { inboxOf, type InboxRow } from '@/lib/queries/market-seller/documents'
import { listingSummaries, type ListingSummary } from '@/lib/queries/market-seller/listings'
import { quantityDecimals, quantityUnit } from '@/lib/queries/market-seller/observations'
import { rfqsForSeller, type RfqForSeller } from '@/lib/queries/market-seller/quotes'
import { asSeller } from '@/lib/queries/market-seller/sql'
import {
  orgFeeInvoices,
  orgSettlements,
  type OrgInvoiceRow,
  type OrgInvoices,
  type OrgJournalLine,
  type OrgReconStatus,
  type OrgSettlementRow,
  type OrgSettlements,
  type OrgWaiverRow,
} from '@/lib/queries/transfers/org'
import { readerOf } from '@/lib/queries/transfers/slice'
import { workActionFor, type WorkAction } from '@/lib/queries/work-actions'
import { routes, withQuery } from '@/lib/routes'
import { WORKSPACE_VIEWS, isOpenOffer, isOpenSlice, type InstrumentCard, type TransferRow, type WorkspaceTab } from './workspace-types'

/** Rows per blotter page (plan §1.1: "10 rows/page ≤6 cols"). */
export const BLOTTER_PAGE_SIZE = 10

/* ── hrefs ────────────────────────────────────────────────────────────────────────────── */

/** The CSV route for one tab and view, locale-prefixed (a download is a document request, not
 *  a client navigation — it goes through a plain `<a download>`, as the register's exports do). */
export function exportHref(locale: string, tab: WorkspaceTab, view: string | null): string {
  return withQuery(`/${locale}${routes.market.export}`, { tab, view })
}

/* ── views ────────────────────────────────────────────────────────────────────────────── */

export type TransfersView = (typeof WORKSPACE_VIEWS.transfers)[number]
export type RequestsView = (typeof WORKSPACE_VIEWS.requests)[number]
export type MoneyView = (typeof WORKSPACE_VIEWS.money)[number]

/** `view` for the Transfers tab: what is in flight (`open`, the default — the tab label's
 *  number) or what is done and gone (`history`). */
export function transfersView(view: string | null): TransfersView {
  return (WORKSPACE_VIEWS.transfers as readonly string[]).includes(view ?? '') ? (view as TransfersView) : 'open'
}

/** `view` for the Requests tab. A value outside the closed list falls back silently; the
 *  default follows the seat: a seat that can quote and cannot request lands on `quote`, every
 *  other seat on `mine` (the list's first). */
export function requestsView(view: string | null, may: { request: boolean; quote: boolean }): RequestsView {
  const listed = (WORKSPACE_VIEWS.requests as readonly string[]).includes(view ?? '')
  if (listed) return view as RequestsView
  return may.quote && !may.request ? 'quote' : 'mine'
}

/** `view` for the Money tab: `settlements` (the default), `invoices` (the fee, with the launch
 *  waivers under it) or `journal` (this organisation's ledger lines) — the three parts of the
 *  retired /market/settlements and /market/invoices pages. Anything else falls back silently. */
export function moneyView(view: string | null): MoneyView {
  return (WORKSPACE_VIEWS.money as readonly string[]).includes(view ?? '') ? (view as MoneyView) : 'settlements'
}

/* ── pages ────────────────────────────────────────────────────────────────────────────── */

export type Paged<T> = { rows: T[]; page: number; pages: number; total: number }

/** One page of `all`. A page past the end clamps to the last one (a stale bookmark after the
 *  book shrank shows rows, not an empty table); below 1, or not an integer, clamps to 1. */
export function pageOf<T>(all: readonly T[], page: number, size: number = BLOTTER_PAGE_SIZE): Paged<T> {
  const pages = Math.max(1, Math.ceil(all.length / size))
  const at = Number.isInteger(page) ? Math.min(Math.max(page, 1), pages) : 1
  return { rows: all.slice((at - 1) * size, at * size), page: at, pages, total: all.length }
}

/* ── Transfers: offers and slices under one noun ──────────────────────────────────────── */

/** A code from the database as an instrument, or null — so an IdentityMark is drawn only for
 *  an instrument it has a hue for, and a stray code renders its name without a mark. */
export function instrumentKindOf(code: string): InstrumentKind | null {
  return (INSTRUMENT_KIND as readonly string[]).includes(code) ? (code as InstrumentKind) : null
}

/** The latest of a slice's stamps — the one date a slice row carries (TransferRow.deadline).
 *  Every stamp is an ISO-8601 Z string from `toIso`, so they compare as strings. */
export function latestStamp(s: Pick<MatchRow, 'matchedAt' | 'consentedAt' | 'executedAt' | 'settledAt' | 'printedAt' | 'exitedAt'>): string {
  let latest = s.matchedAt
  for (const at of [s.consentedAt, s.executedAt, s.settledAt, s.printedAt, s.exitedAt]) if (at !== null && at > latest) latest = at
  return latest
}

export type TransferBook = {
  /** Every row, the open ones first (each view keeps this order — `transferRowsOf`). */
  rows: TransferRow[]
  /** The Open view's size — what blotterCounts counts, and the tab label's number. */
  open: number
  /** The History view's size. */
  history: number
  /** Open rows waiting on the reader (`TransferRow.yourMove`). */
  yourMove: number
  /** `key` → open, the view split. */
  live: ReadonlySet<string>
}

/** The verbs that act on a "your move" row. Everything is permitted when no seat is given —
 *  the pure builder's default, so a test or an export sees the facts. */
type May = (p: Permission) => boolean
const ANY: May = () => true

/** The Transfers tab: every slice this organisation is either side of, plus every listing of
 *  its own with NO live slice (a listing with one is represented by its slice), under one
 *  noun — the reader asked "what am I trading", not "which table is this in".

    `sliceListing` maps the organisation's SELL-side slice ids to their listing ids; it is what
    makes "no live slice" exact for a divisible listing (listingSummaries only carries the
    latest slice's state) and what gives a sell-side slice its commitment label. A buy-side
    slice carries no label: the buyer cannot read the seller's listing, and the seller is
    never named.

    OPEN or HISTORY by the one predicate (workspace-types.ts `isOpenOffer` / `isOpenSlice`) —
    the same one blotterCounts and myActivityByInstrument write in SQL. `yourMove` (plan v4.2
    §9.2) is the inbox's two facts on an open row, for a seat holding the verb: a buy-side
    funding retry (`quote.accept`) and a draft at intake (`listing.create`).

    Order: open rows first; among them what waits on the reader first, then any other funding
    retry (the seller watching its buyer's collection) — so a funding retry that is the
    reader's own leads a draft, the inbox's order (money first) — then the latest
    movement — a slice's latest stamp, an offer's entry into its current state. History rows
    by the latest movement. Ties break on the key, so the order is total. */
export function buildTransfers(listings: readonly ListingSummary[], slices: readonly MatchRow[], sliceListing: ReadonlyMap<string, string>, may: May = ANY): TransferBook {
  const liveListings = new Set<string>()
  for (const s of slices) {
    const listingId = sliceListing.get(s.id)
    if (listingId && s.exitedAt === null) liveListings.add(listingId)
  }
  const labelOf = new Map(listings.map((l) => [l.id, l.commitmentLabel]))
  const live = new Set<string>()
  const activity = new Map<string, string>()
  const out: TransferRow[] = []
  const mayResume = may('listing.create')
  const mayRetry = may('quote.accept')

  for (const l of listings) {
    if (liveListings.has(l.id)) continue
    const key = `offer:${l.id}`
    const open = isOpenOffer(l.state)
    if (open) live.add(key)
    activity.set(key, l.enteredStateAt)
    out.push({
      key,
      kind: 'offer',
      sheetId: l.id,
      side: 'offer',
      instrument: l.instrument,
      provider: l.provider,
      label: l.commitmentLabel,
      units: l.unitsAvailable,
      unit: l.unit,
      state: l.state,
      deadline: l.transferBy,
      since: l.enteredStateAt,
      fundingPending: false,
      // A draft at intake is the seller's to finish: the wizard resumes where it stopped.
      yourMove: open && l.state === 'intake' && mayResume,
      priceMode: l.priceMode,
      expiresOn: l.expiresOn || null,
      confirmation: null,
    })
  }
  for (const s of slices) {
    const key = `slice:${s.id}`
    const at = latestStamp(s)
    const open = isOpenSlice(s)
    if (open) live.add(key)
    activity.set(key, at)
    const listingId = s.side === 'seller' ? sliceListing.get(s.id) : undefined
    out.push({
      key,
      kind: 'slice',
      sheetId: s.id,
      side: s.side === 'buyer' ? 'buying' : 'selling',
      instrument: s.instrument as InstrumentKind,
      provider: s.provider as ProviderKind,
      label: (listingId && labelOf.get(listingId)) || '',
      units: s.units,
      unit: s.unit,
      state: s.state,
      deadline: at,
      since: s.matchedAt,
      fundingPending: s.fundingPending,
      // The buyer's collection failed and only the buyer can retry it (inbox `funding`).
      yourMove: open && s.side === 'buyer' && s.fundingPending && mayRetry,
      priceMode: null,
      expiresOn: null,
      // D4 (W2-L8 fills it): the confirmation while it is open — decided ones are history.
      confirmation: open && s.confirmation && s.confirmation.state === 'pending' ? { state: s.confirmation.state, dueAt: s.confirmation.dueAt } : null,
    })
  }

  out.sort((a, b) => {
    const la = live.has(a.key) ? 0 : 1
    const lb = live.has(b.key) ? 0 : 1
    if (la !== lb) return la - lb
    if (a.yourMove !== b.yourMove) return a.yourMove ? -1 : 1
    if (la === 0 && a.fundingPending !== b.fundingPending) return a.fundingPending ? -1 : 1
    const aa = activity.get(a.key) ?? ''
    const ab = activity.get(b.key) ?? ''
    if (aa !== ab) return aa < ab ? 1 : -1
    return a.key < b.key ? -1 : a.key > b.key ? 1 : 0
  })
  return { rows: out, open: live.size, history: out.length - live.size, yourMove: out.filter((r) => r.yourMove).length, live }
}

/** One view's rows, in the book's order. */
export function transferRowsOf(book: Pick<TransferBook, 'rows' | 'live'>, view: TransfersView): TransferRow[] {
  return book.rows.filter((r) => book.live.has(r.key) === (view === 'open'))
}

/* ── Requests ─────────────────────────────────────────────────────────────────────────── */

/** One row of the Requests tab, in either view. A price never appears here before reveal:
 *  the buyer's view carries the quote COUNT only (domain/rfq.revealQuotes runs in quotesFor,
 *  never here), and the seller's view carries its OWN quote and nothing of anyone else's. */
export type RequestRow = {
  id: string
  instrument: string
  units: string
  unit: string
  /** The quote window closes — an instant. */
  deadlineAt: string
  /** The capacity must be transferred by — a civil date, or null when the request set none. */
  transferBy: string | null
  state: 'open' | 'closed' | 'cancelled'
  /** Open AND before its deadline: the only rows that still take a quote. */
  open: boolean
  /** `mine`: the sealed count. `quote`: null (a seller never sees another seller's quote). */
  quoteCount: number | null
  /** `quote`: this seller's own quote, if any. */
  myQuote: { state: NonNullable<RfqForSeller['quote']>['state']; price: string; currency: string; validUntil: string } | null
  /** `quote`: this seller holds a listed slice on the instrument, so a quote can be backed. */
  backed: boolean
}

/** `open`: rows still taking quotes (listed first); the rest are the tab's history, listed
 *  after them and muted — `open` is the tab label's number in the buyer's `mine` view. */
export type RequestBook = { rows: RequestRow[]; open: number }

function sortRequests(rows: RequestRow[], openedAt: ReadonlyMap<string, string>): RequestRow[] {
  /* Open first, the soonest deadline first (which closes next is the question an open request
     asks); then the closed ones, most recently opened first. */
  return rows.sort((a, b) => {
    if (a.open !== b.open) return a.open ? -1 : 1
    if (a.open) return a.deadlineAt < b.deadlineAt ? -1 : a.deadlineAt > b.deadlineAt ? 1 : a.id < b.id ? -1 : 1
    const oa = openedAt.get(a.id) ?? ''
    const ob = openedAt.get(b.id) ?? ''
    if (oa !== ob) return oa < ob ? 1 : -1
    return a.id < b.id ? -1 : 1
  })
}

/** `view=mine`: the buyer's own requests, with the transfer-by date listMyRfqs does not carry. */
export function buildMyRequests(board: readonly RfqBoardRow[], transferBy: ReadonlyMap<string, string | null>, nowIso: string): RequestBook {
  const rows: RequestRow[] = board.map((r) => ({
    id: r.id,
    instrument: r.instrument,
    units: r.units,
    unit: r.unit,
    deadlineAt: r.deadlineAt,
    transferBy: transferBy.get(r.id) ?? null,
    state: r.state as RequestRow['state'],
    open: r.state === 'open' && nowIso < r.deadlineAt,
    quoteCount: r.quoteCount,
    myQuote: null,
    backed: false,
  }))
  const sorted = sortRequests(rows, new Map(board.map((r) => [r.id, r.openedAt])))
  return { rows: sorted, open: sorted.filter((r) => r.open).length }
}

/** `view=quote`: the requests this seller may quote (RLS decides which), minus the
 *  organisation's OWN requests — an organisation holding both trading seats sees its buyer's
 *  request through `tenant_rw`, and quoting yourself is not a market. */
export function buildQuoteRequests(found: readonly RfqForSeller[], own: ReadonlySet<string>, nowIso: string): RequestBook {
  const rows: RequestRow[] = found
    .filter((r) => !own.has(r.id))
    .map((r) => ({
      id: r.id,
      instrument: r.instrument,
      units: r.units,
      unit: r.unit,
      deadlineAt: r.deadlineAt,
      transferBy: r.transferBy,
      state: r.state,
      open: r.state === 'open' && nowIso < r.deadlineAt,
      quoteCount: null,
      myQuote: r.quote ? { state: r.quote.state, price: r.quote.price, currency: r.quote.currency, validUntil: r.quote.validUntil } : null,
      backed: r.slice !== null,
    }))
  const sorted = sortRequests(rows, new Map(found.map((r) => [r.id, r.openedAt])))
  return { rows: sorted, open: sorted.filter((r) => r.open).length }
}

/** Where "New request" should point. A request on a desk-brokered instrument is refused by
 *  the ticket (`instrument_not_rfq`), so an empty state must not send the reader there: the
 *  current instrument when it takes requests, else the first one that does, else nowhere. */
export function pickRequestable(cards: readonly Pick<InstrumentCard, 'instrument' | 'priceMode' | 'status'>[], current: InstrumentKind | null): InstrumentKind | null {
  const takes = cards.filter((c) => c.priceMode === 'rfq' && c.status === 'open')
  return takes.find((c) => c.instrument === current)?.instrument ?? takes[0]?.instrument ?? null
}

/* ── Documents ────────────────────────────────────────────────────────────────────────── */

/** blotterCounts' "documents waiting for this person's signature" — the same predicate. */
export function awaitsMe(r: Pick<InboxRow, 'myRole' | 'iHaveSigned' | 'envelopeState'>): boolean {
  return r.myRole !== null && !r.iHaveSigned && r.envelopeState !== 'declined'
}

export type DocumentRow = InboxRow & { key: string; awaiting: boolean }

/** What waits for the reader first, then the newest; an envelope row with no upload stamp
 *  last. `key` is stable across renders of the same inbox. */
export function buildDocuments(inbox: readonly InboxRow[]): { rows: DocumentRow[]; awaiting: number } {
  const rows = inbox.map((r, i) => ({ ...r, awaiting: awaitsMe(r), key: `${r.documentId ?? '-'}:${r.envelopeId ?? '-'}:${r.rawKind}:${r.acknowledgement?.version ?? ''}:${i}` }))
  rows.sort((a, b) => {
    if (a.awaiting !== b.awaiting) return a.awaiting ? -1 : 1
    if (a.uploadedAt !== b.uploadedAt) return a.uploadedAt < b.uploadedAt ? 1 : -1
    return a.key < b.key ? -1 : 1
  })
  return { rows, awaiting: rows.filter((r) => r.awaiting).length }
}

/* ── Money ────────────────────────────────────────────────────────────────────────────── */

/** `usdRef`: beside a total in another currency, the sum of its settlements' USD references —
 *  or null when any one of them is missing, rendered as "USD reference not available" and never
 *  as a partial sum or a 1:1 figure (03 §4). Null for a USD total. */
export type PayoutTotal = { currency: string; total: string; n: number; usdRef: string | null }

/** Money on its way to the reader: settlements where the reader RECEIVES, not yet paid out
 *  and not refunded — summed per currency, never across (a TRY amount and a USD amount do
 *  not add). The sum is Decimal arithmetic over decimal strings; the result is a string at
 *  full precision. USD first, then the other codes alphabetically. */
export function awaitingPayout(settlements: readonly Pick<OrgSettlementRow, 'direction' | 'payoutAt' | 'refundedAt' | 'transferAmount' | 'currency' | 'usdRef'>[]): PayoutTotal[] {
  const by = new Map<string, { total: ReturnType<typeof dec>; n: number; ref: ReturnType<typeof dec> | null }>()
  for (const s of settlements) {
    if (s.direction !== 'payee' || s.payoutAt !== null || s.refundedAt !== null) continue
    const c = s.currency.trim()
    const at = by.get(c) ?? { total: dec('0'), n: 0, ref: dec('0') }
    by.set(c, { total: at.total.plus(dec(s.transferAmount)), n: at.n + 1, ref: at.ref && s.usdRef ? at.ref.plus(dec(s.usdRef)) : null })
  }
  return [...by.entries()]
    .sort(([a], [b]) => (a === b ? 0 : a === 'USD' ? -1 : b === 'USD' ? 1 : a < b ? -1 : 1))
    // `toString`, not toFixed (lint:fmt): a numeric(20,6) sum stays far inside decimal.js'
    // exponent thresholds (1e21, 1e-7), so the string is plain positional notation.
    .map(([currency, v]) => ({ currency, total: v.total.toString(), n: v.n, usdRef: currency === 'USD' || v.ref === null ? null : v.ref.toString() }))
}

/** One of this organisation's journal lines, with the instrument of the transfer it belongs to.

    A journal line carries its slice (`external_ref`, lib/ledger/rules.ts) but not what was
    traded; the settlements of the SAME read (orgSettlements, one call) do, so the instrument
    is joined here by slice id rather than by a second query. `null` when the line has no slice
    or its slice is not among the settlements that read returned (it caps at 200, the journal
    at 400): the row then names its transfer without an instrument — never a guessed one. */
export type JournalRow = OrgJournalLine & { instrument: string | null }

export function journalRowsOf(read: Pick<OrgSettlements, 'journal' | 'settlements'>): JournalRow[] {
  const instrumentOf = new Map(read.settlements.map((s) => [s.sliceId, s.instrument]))
  return read.journal.map((j) => ({ ...j, instrument: j.sliceId ? (instrumentOf.get(j.sliceId) ?? null) : null }))
}

/** fmt-v0 knows two currencies; anything else in a currency column is a bug, and reading it
 *  as USD would print a `$` over a number that is not dollars. */
export function currencyOf(c: string): Currency | null {
  const t = c.trim()
  return t === 'USD' || t === 'TRY' ? t : null
}

/* ── reads (session shapes: see the header) ───────────────────────────────────────────── */

/** SELL-side slice → its listing, for this organisation. Staff-shaped, tenant filtered. */
async function sliceListings(tx: Tx, tenantId: string): Promise<Map<string, string>> {
  const found = await rows<{ slice_id: string; listing_id: string }>(
    tx,
    raw`select s.id::text as slice_id, s.listing_id::text as listing_id from market.slice s where s.tenant_id = ${tenantId}::uuid`,
  )
  return new Map(found.map((r) => [r.slice_id, r.listing_id]))
}

/** transfer_by for the buyer's own requests — listMyRfqs does not select it. Staff-shaped,
 *  filtered on the owner exactly as listMyRfqs is. */
async function rfqTransferBy(tx: Tx, tenantId: string): Promise<Map<string, string | null>> {
  const found = await rows<{ id: string; transfer_by: Date | string | null }>(tx, raw`select r.id::text, r.transfer_by from market.rfq r where r.tenant_id = ${tenantId}::uuid`)
  return new Map(found.map((r) => [r.id, toIsoDate(r.transfer_by)]))
}

/** The organisation's own request ids, under its own tenant session. */
async function ownRfqIds(tx: Tx): Promise<Set<string>> {
  const found = await rows<{ id: string }>(tx, raw`select r.id::text from market.rfq r where r.tenant_id = core.current_tenant()`)
  return new Set(found.map((r) => r.id))
}

/** `yourMove` is read against THIS person's session: a row waits on the reader only when the
 *  session may use the verb that acts on it — `can()` (lib/auth/access.ts), so the role fits
 *  the organisation (0100) and an impersonated session, which only reads, is never told a row
 *  is its move nor offered the resume or retry it would be refused (Wave 0 round 4,
 *  verdict3-1 #9; this asked `hasPermission(tenant.role, …)` alone). The rows themselves are
 *  the organisation's, whoever reads them. */
export async function readTransfers(tenant: TenantContext, given?: AppSession | null): Promise<TransferBook> {
  // Callers inside a request pass the session they gated with; `getSession()` reads request
  // headers, so it is only a fallback (a DB test passes `null`: no session, no move).
  const [listings, parties, session] = await Promise.all([
    asSeller(tenant, (tx) => listingSummaries(tx)),
    asMarketReader(async (tx) => ({ slices: await listMyMatches(tx, tenant.tenantId), links: await sliceListings(tx, tenant.tenantId) })),
    given === undefined ? getSession() : Promise.resolve(given),
  ])
  const may = (p: Permission) => session !== null && session.userId === tenant.userId && session.organizationId === tenant.tenantId && can(session, p)
  return buildTransfers(listings, parties.slices, parties.links, may)
}

export async function readRequestsMine(tenant: TenantContext, nowIso: string): Promise<RequestBook> {
  const { board, dates } = await asMarketReader(async (tx) => ({ board: await listMyRfqs(tx, tenant.tenantId), dates: await rfqTransferBy(tx, tenant.tenantId) }))
  return buildMyRequests(board, dates, nowIso)
}

export async function readRequestsQuote(tenant: TenantContext, nowIso: string): Promise<RequestBook> {
  const { found, own } = await asSeller(tenant, async (tx) => ({ found: await rfqsForSeller(tx), own: await ownRfqIds(tx) }))
  return buildQuoteRequests(found, own, nowIso)
}

export async function readDocuments(tenant: TenantContext): Promise<{ rows: DocumentRow[]; awaiting: number }> {
  return buildDocuments(await inboxOf(tenant))
}

/** Null when the session is not a customer seat — orgSettlements' own refusal. */
export async function readSettlements(session: AppSession): Promise<OrgSettlements | null> {
  const reader = readerOf(session)
  return reader ? orgSettlements(reader) : null
}

export async function readInvoices(session: AppSession): Promise<OrgInvoices | null> {
  const reader = readerOf(session)
  return reader ? orgFeeInvoices(reader) : null
}

/** The journal view's rows: the SAME read as the settlements view (orgSettlements returns the
 *  journal beside the settlements), each line given its transfer's instrument. Null exactly
 *  when readSettlements is. */
export async function readJournal(session: AppSession): Promise<{ rows: JournalRow[]; observedAt: string } | null> {
  const read = await readSettlements(session)
  return read ? { rows: journalRowsOf(read), observedAt: read.observedAt } : null
}

/* ── Your transfers: one list, three views (W2, BUILD-SPEC §3.3) ──────────────────────────

   A row is one thing this organisation is doing, whichever table it lives in:
     · a TRANSFER — an offer of ours or a slice either side (buildTransfers), named
       "{instrument} · selling" / "· buying";
     · MY REQUEST — a request for prices this organisation made (a seat that asks);
     · A PRICE REQUEST — another organisation's request this seller may price (a seat that
       prices quotes);
     · A DOCUMENT waiting for this person's signature (a seat that signs).
   OPEN is in flight — an open transfer, a request still taking prices or holding prices to
   accept, a document waiting for me; HISTORY is the rest (`isOpenOffer` / `isOpenSlice`, the
   one predicate). No count is drawn anywhere.

   ONE CONTROL PER ROW. When the inbox holds an item for the row (lib/queries/inbox.ts — so the
   seat holds the verb acting on it), the row's control is that item's action (`workActionFor`:
   retry a payment, accept a price, send a price, sign, continue, explain a low price, confirm a
   price): Home, the bell and this row say the same words and go to the same place (R3). Every
   other row's control is its name, which opens the record; its Next cell is one muted sentence
   (`rows.next.*`), never a button.

   ORDER. Open: rows with an action first, in the inbox's own order (money and deadlines first),
   then the soonest due date, undated rows last. History: the latest movement first. Ties break
   on the key, so the order is total. */

export type MarketRowKind = 'transfer' | 'myRequest' | 'priceRequest' | 'document'

/** The one muted sentence in a row's Next cell (`market-common.rows.next.<key>`), with the
 *  instant it names when it names one. */
export type NextSentence =
  | { key: 'until'; at: string }
  | { key: 'closes'; at: string }
  | { key: 'sealedUntil'; at: string }
  | { key: 'review'; at: string }
  | { key: 'ended'; at: string }
  | { key: 'awaitingBuyer'; at: string }
  | { key: 'awaitingYourCompany'; at: string }
  | { key: 'desk' | 'checks' | 'consentAsk' | 'provider' | 'delivery' | 'payout' | 'proof' }

/** Where a row's name leads: a sheet over /market, or a document's own page. */
export type RowRecord = { sheet: 'transfer' | 'request'; id: string } | { document: string } | null

export type MarketRow = {
  key: string
  kind: MarketRowKind
  instrument: string | null
  /** A transfer's side; null for the other kinds. An offer is selling. */
  side: 'selling' | 'buying' | null
  /** A document's kind (glossed by `market-common.documentKind.*`) and its title. */
  documentKind: string | null
  title: string | null
  units: string | null
  unit: string | null
  /** The row's one state chip: its code, and which enum it belongs to. */
  state: { code: string; of: 'listing' | 'slice' | 'rfq' | 'envelope' }
  open: boolean
  record: RowRecord
  /** The row's action — its only control when present. */
  action: WorkAction | null
  inboxKind: InboxKind | null
  next: NextSentence | null
  /** The open view's sort date (ascending, blanks last). */
  due: string | null
  /** The history view's sort date (descending). */
  movedAt: string
}

export type MarketRowSources = {
  transfers: Pick<TransferBook, 'rows' | 'live'>
  myRequests: readonly RequestRow[]
  priceRequests: readonly RequestRow[]
  /** Documents this person was asked to sign (the `awaiting` ones become rows). */
  documents: readonly DocumentRow[]
}

export type MarketRowBook = { open: MarketRow[]; history: MarketRow[] }

/** The document id the inbox keys a document item by — the same fallback chain. */
function documentKey(d: Pick<InboxRow, 'documentId' | 'envelopeId' | 'sha256' | 'rawKind'>): string {
  return d.documentId ?? d.envelopeId ?? d.sha256 ?? d.rawKind
}

/** The row an inbox item belongs to, by row key; null for a kind no market row carries. */
function rowKeyOf(item: InboxItem): string | null {
  switch (item.kind) {
    case 'funding':
    case 'buyer_confirm':
      return `slice:${item.sliceId}`
    case 'quotes':
      return `request:${item.rfqId}`
    case 'quote_request':
      return `price:${item.rfqId}`
    case 'document':
      return `document:${item.key.slice('document:'.length)}`
    case 'amber_hold':
    case 'draft':
      return `offer:${item.listingId}`
    default:
      return null
  }
}

const SLICE_NEXT: Record<string, NextSentence['key']> = {
  matched: 'consentAsk',
  consent_requested: 'provider',
  consented: 'delivery',
  executed: 'payout',
  settled: 'proof',
}

function transferNext(r: TransferRow, open: boolean, held: Extract<InboxItem, { kind: 'amber_hold' }> | null): NextSentence | null {
  if (r.kind === 'offer') {
    if (!open) return { key: 'ended', at: r.since }
    if (held && held.distressSigned && held.at) return { key: 'review', at: held.at }
    if (r.state !== 'listed') return { key: 'checks' }
    if (r.priceMode === 'desk') return { key: 'desk' }
    return r.expiresOn ? { key: 'until', at: r.expiresOn } : null
  }
  if (r.confirmation) return r.side === 'selling' ? { key: 'awaitingBuyer', at: r.confirmation.dueAt } : { key: 'awaitingYourCompany', at: r.confirmation.dueAt }
  const step = SLICE_NEXT[r.state]
  if (step && (open || r.state === 'settled')) return { key: step } as NextSentence
  return { key: 'ended', at: r.deadline ?? r.since }
}

function requestNext(r: RequestRow, mine: boolean): NextSentence {
  if (r.open) return mine ? { key: 'sealedUntil', at: r.deadlineAt } : { key: 'closes', at: r.deadlineAt }
  return { key: 'ended', at: r.deadlineAt }
}

/** Every row this seat reads, split Open | History, each row with at most one control. Pure.
 *
 *  `inbox`: `composeInbox`'s items for this session — each exists only when the session holds
 *  the verb acting on it. `reads`: the seat's shape — a request row only for a seat that can
 *  open it, a document row only for a seat that signs. `viewer`: `hrefFor`'s reader, so an
 *  action never points at a page this seat is refused. */
export function buildMarketRows(sources: MarketRowSources, inbox: readonly InboxItem[], reads: (p: Permission) => boolean, now: string, viewer: Viewer): MarketRowBook {
  void now
  const items = new Map<string, InboxItem>()
  for (const item of inbox) {
    const key = rowKeyOf(item)
    // The inbox is in its own order already: the first item a row meets is its action.
    if (key !== null && !items.has(key)) items.set(key, item)
  }
  const amber = new Map<string, Extract<InboxItem, { kind: 'amber_hold' }>>()
  for (const item of inbox) if (item.kind === 'amber_hold') amber.set(`offer:${item.listingId}`, item)
  const actionOf = (key: string): { action: WorkAction | null; inboxKind: InboxKind | null } => {
    const item = items.get(key)
    const action = item ? workActionFor(item, viewer) : null
    return { action, inboxKind: action && item ? item.kind : null }
  }

  const out: MarketRow[] = []
  for (const r of sources.transfers.rows) {
    const open = sources.transfers.live.has(r.key)
    const { action, inboxKind } = open ? actionOf(r.key) : { action: null, inboxKind: null }
    out.push({
      key: r.key,
      kind: 'transfer',
      instrument: r.instrument,
      side: r.side === 'buying' ? 'buying' : 'selling',
      documentKind: null,
      title: null,
      units: r.units,
      unit: r.unit,
      state: { code: r.state, of: r.kind === 'offer' ? 'listing' : 'slice' },
      open,
      record: { sheet: 'transfer', id: r.sheetId },
      action,
      inboxKind,
      next: action ? null : transferNext(r, open, amber.get(r.key) ?? null),
      due: r.kind === 'offer' ? (open && r.state === 'listed' ? r.expiresOn : null) : (r.confirmation?.dueAt ?? null),
      movedAt: r.kind === 'offer' ? r.since : (r.deadline ?? r.since),
    })
  }
  const requests = (list: readonly RequestRow[], mine: boolean) => {
    for (const r of list) {
      const key = `${mine ? 'request' : 'price'}:${r.id}`
      const { action, inboxKind } = actionOf(key)
      out.push({
        key,
        kind: mine ? 'myRequest' : 'priceRequest',
        instrument: r.instrument,
        side: null,
        documentKind: null,
        title: null,
        units: r.units,
        unit: r.unit,
        state: { code: r.state, of: 'rfq' },
        // Revealed prices to accept keep a request open after its deadline: there is work in it.
        open: r.open || action !== null,
        record: { sheet: 'request', id: r.id },
        action,
        inboxKind,
        next: action ? null : requestNext(r, mine),
        due: r.deadlineAt,
        movedAt: r.deadlineAt,
      })
    }
  }
  if (reads('rfq.create')) requests(sources.myRequests, true)
  if (reads('quote.submit')) requests(sources.priceRequests, false)
  if (reads('signature.sign')) {
    for (const d of sources.documents) {
      if (!d.awaiting) continue
      const key = `document:${documentKey(d)}`
      const { action, inboxKind } = actionOf(key)
      out.push({
        key,
        kind: 'document',
        instrument: null,
        side: null,
        // The RAW kind when the inbox normalised it away (`settled_price`, `buyer_order`, `execution_confirmation`
        // all read as `other` to the inbox): `market-common.documentKind.*` glosses the raw kinds too, and an
        // unknown one comes back as its words — never the word "document" for a settled price (Round 4 · Part 1, P17).
        documentKind: d.kind === 'other' ? d.rawKind : d.kind,
        title: d.title,
        units: null,
        unit: null,
        state: { code: d.envelopeState ?? 'sent', of: 'envelope' },
        open: true,
        record: d.documentId ? { document: d.documentId } : null,
        action,
        inboxKind,
        next: null,
        due: null,
        movedAt: d.uploadedAt,
      })
    }
  }

  const rank = (r: MarketRow) => (r.inboxKind === null ? INBOX_ORDER.length : INBOX_ORDER.indexOf(r.inboxKind))
  const byKey = (a: MarketRow, b: MarketRow) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)
  const open = out.filter((r) => r.open).sort((a, b) => {
    const ra = rank(a)
    const rb = rank(b)
    if (ra !== rb) return ra - rb
    if (a.due !== b.due) {
      if (a.due === null) return 1
      if (b.due === null) return -1
      return a.due < b.due ? -1 : 1
    }
    return byKey(a, b)
  })
  const history = out.filter((r) => !r.open).sort((a, b) => (a.movedAt !== b.movedAt ? (a.movedAt < b.movedAt ? 1 : -1) : byKey(a, b)))
  return { open, history }
}

const NO_REQUESTS: RequestBook = { rows: [], open: 0 }

/** "Your transfers" for this session: its transfers, requests and documents, and the inbox's
 *  market items that give rows their action — each read in its own session shape (the header).
 *  Read inside the view's own keyed <Suspense>, never as part of the page's composed read. */
export async function readMarketRows(session: AppSession, tenant: TenantContext, now: string, viewer: Viewer): Promise<MarketRowBook> {
  const reads = (p: Permission) => permits(tenant, p)
  const may = (p: Permission) => reads(p) && session.userId === tenant.userId && session.organizationId === tenant.tenantId && can(session, p)
  const [book, mine, priced, sources] = await Promise.all([
    readTransfers(tenant, session),
    reads('rfq.create') ? readRequestsMine(tenant, now) : Promise.resolve(NO_REQUESTS),
    reads('quote.submit') ? readRequestsQuote(tenant, now) : Promise.resolve(NO_REQUESTS),
    fetchInboxSources(tenant, { may, market: true, only: 'market' }),
  ])
  // The documents are the inbox's own read (it runs only for a seat that may sign).
  const documents = sources.documents ? buildDocuments(sources.documents).rows : []
  return buildMarketRows({ transfers: book, myRequests: mine.rows, priceRequests: priced.rows, documents }, composeInbox(sources, may), reads, now, viewer)
}

/* ── Money: one ledger table with a Kind column (R20) ──────────────────────────────────────

   What the retired Money tab showed in three views — settlements, fee invoices, ledger lines —
   is one table: this organisation's ledger lines, its fee lines and its fee waivers, newest
   first. Payment status per transfer lives in the transfer sheet's Money fold and the
   Payments CSV (founder confirms at Stop 1). */

export type MoneyRow = {
  key: string
  kind: 'line' | 'fee' | 'waiver'
  sliceId: string | null
  instrument: string | null
  /** A ledger line's kind (collect | payout | refund; null when its key names none). */
  entryKind: LedgerEntryKind | null
  reversal: boolean
  /** A fee line's invoice number. */
  number: string | null
  /** A ledger line's account type (glossed by `transfers.accountType.*`). */
  accountType: string | null
  /** A ledger line is a debit XOR a credit (0010 `journal_line_debit_xor_credit`). */
  side: 'debit' | 'credit' | null
  amount: string
  currency: string
  /** A fee line's USD reference (required beside a non-USD fee, 03 §4). */
  usdRef: string | null
  at: string
}

export function buildMoneyRows(journal: readonly JournalRow[], invoices: readonly OrgInvoiceRow[], waivers: readonly OrgWaiverRow[]): MoneyRow[] {
  const out: MoneyRow[] = []
  for (const j of journal) {
    const debit = dec(j.debit).gt(0)
    out.push({
      key: `line:${j.lineId}`, kind: 'line', sliceId: j.sliceId, instrument: j.instrument, entryKind: j.entryKind, reversal: j.reversal, number: null,
      accountType: j.accountType, side: debit ? 'debit' : 'credit', amount: debit ? j.debit : j.credit, currency: j.currency.trim(), usdRef: null, at: j.postedAt,
    })
  }
  for (const f of invoices) {
    out.push({
      key: `fee:${f.invoiceId}`, kind: 'fee', sliceId: f.sliceId, instrument: f.instrument, entryKind: null, reversal: false, number: f.number,
      accountType: null, side: null, amount: f.amount, currency: f.currency.trim(), usdRef: f.usdRef, at: f.issuedAt,
    })
  }
  for (const w of waivers) {
    out.push({
      key: `waiver:${w.sliceId}`, kind: 'waiver', sliceId: w.sliceId, instrument: w.instrument, entryKind: null, reversal: false, number: null,
      accountType: null, side: null, amount: w.wouldHaveBeen, currency: w.currency.trim(), usdRef: null, at: w.at,
    })
  }
  return out.sort((a, b) => (a.at !== b.at ? (a.at < b.at ? 1 : -1) : a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
}

export type MoneyBook = { rows: MoneyRow[]; onItsWay: PayoutTotal[]; recon: OrgReconStatus | null; observedAt: string }

/** The Money view: the settlements read (its journal and its reconciliation status) and the fee
 *  read, side by side. Null when the session is not a customer seat — both reads' own refusal. */
export async function readMoney(session: AppSession): Promise<MoneyBook | null> {
  const [settlements, invoices] = await Promise.all([readSettlements(session), readInvoices(session)])
  if (!settlements || !invoices) return null
  return {
    rows: buildMoneyRows(journalRowsOf(settlements), invoices.invoices, invoices.waivers),
    onItsWay: awaitingPayout(settlements.settlements),
    recon: settlements.recon.blocked ? settlements.recon : null,
    observedAt: settlements.observedAt,
  }
}

/* ── CSV (plan §1.1 "Export") ─────────────────────────────────────────────────────────────

   One row per record: the record's identity columns (snake_case, enum CODES untranslated —
   rule 10 — ids included, because an export is where an id belongs, ui-rules §3), then the
   record's one figure in the `CSV_COLUMNS` shape at machine precision (fmt-v0 `toCsvRow`:
   never rounded, the unit in its own column, data_quality beside it). `observed_at` is the
   instant of the export (`clock().iso()`, passed in). The Documents tab has no figure, so it
   carries its identity columns and `observed_at` alone rather than a row of invented blanks. */

function csv(header: readonly string[], lines: string[][]): string {
  return [header.join(','), ...lines.map((l) => l.join(','))].join('\n') + '\n'
}

const cell = (v: string | number | boolean | null | undefined): string => csvEscape(v === null || v === undefined ? null : String(v))

function quantity(value: string, unit: string, observedAt: string): FigureLike {
  return { value, unit: quantityUnit(unit), decimals: quantityDecimals(unit), observedAt, quality: 'measured' }
}

function amount(value: string, currency: string, observedAt: string): FigureLike {
  const c = currencyOf(currency)
  // An unknown currency is carried as the reason, never relabelled as dollars.
  return c
    ? { value, unit: c, currency: c, decimals: 2, observedAt, quality: 'measured' }
    : { value: null, unit: 'count', decimals: 0, observedAt, quality: 'unmeasurable', suppressed: { reason: `currency_unknown:${currency.trim()}` } }
}

/** One view's rows (`transferRowsOf`), the view named on every row as the Requests export
 *  does; `your_move` is the reader's own, like the Documents export's `awaiting_me`. */
export const TRANSFERS_CSV_COLUMNS = ['kind', 'id', 'view', 'side', 'instrument', 'provider', 'label', 'state', 'deadline', 'since', 'funding_pending', 'your_move', 'instrument_unit', ...CSV_COLUMNS] as const

export function transfersCsv(rows: readonly TransferRow[], view: TransfersView, observedAt: string): string {
  return csv(
    TRANSFERS_CSV_COLUMNS,
    rows.map((r) => [
      cell(r.kind), cell(r.sheetId), cell(view), cell(r.side), cell(r.instrument), cell(r.provider), cell(r.label || null), cell(r.state), cell(r.deadline), cell(r.since),
      cell(r.fundingPending), cell(r.yourMove), cell(r.unit),
      ...toCsvRow(quantity(r.units, r.unit, observedAt)),
    ]),
  )
}

export const REQUESTS_CSV_COLUMNS = ['rfq_id', 'view', 'instrument', 'state', 'deadline_at', 'transfer_by', 'quote_count', 'my_quote_state', 'my_quote_price', 'my_quote_currency', 'my_quote_valid_until', 'instrument_unit', ...CSV_COLUMNS] as const

export function requestsCsv(rows: readonly RequestRow[], view: RequestsView, observedAt: string): string {
  return csv(
    REQUESTS_CSV_COLUMNS,
    rows.map((r) => [
      cell(r.id), cell(view), cell(r.instrument), cell(r.state), cell(r.deadlineAt), cell(r.transferBy), cell(r.quoteCount),
      cell(r.myQuote?.state), cell(r.myQuote?.price), cell(r.myQuote?.currency), cell(r.myQuote?.validUntil), cell(r.unit),
      ...toCsvRow(quantity(r.units, r.unit, observedAt)),
    ]),
  )
}

export const DOCUMENTS_CSV_COLUMNS = ['document_id', 'kind', 'raw_kind', 'title', 'sha256', 'uploaded_at', 'envelope_id', 'envelope_state', 'my_role', 'i_have_signed', 'awaiting_me', 'observed_at'] as const

export function documentsCsv(rows: readonly DocumentRow[], observedAt: string): string {
  return csv(
    DOCUMENTS_CSV_COLUMNS,
    rows.map((r) => [cell(r.documentId), cell(r.kind), cell(r.rawKind), cell(r.title), cell(r.sha256), cell(r.uploadedAt || null), cell(r.envelopeId), cell(r.envelopeState), cell(r.myRole), cell(r.iHaveSigned), cell(r.awaiting), cell(observedAt)]),
  )
}

export const SETTLEMENTS_CSV_COLUMNS = ['settlement_id', 'slice_id', 'instrument', 'provider', 'side', 'direction', 'state', 'slice_state', 'usd_ref', 'funds_collected_at', 'payout_deadline', 'payout_at', 'payout_amount', 'refunded_at', 'evidence_pack_id', ...CSV_COLUMNS] as const

export function settlementsCsv(rows: readonly OrgSettlementRow[], observedAt: string): string {
  return csv(
    SETTLEMENTS_CSV_COLUMNS,
    rows.map((r) => [
      cell(r.settlementId), cell(r.sliceId), cell(r.instrument), cell(r.provider), cell(r.side), cell(r.direction), cell(r.state), cell(r.sliceState),
      cell(r.usdRef), cell(r.fundsCollectedAt), cell(r.payoutDeadline), cell(r.payoutAt), cell(r.payoutAmount), cell(r.refundedAt), cell(r.evidencePackId),
      ...toCsvRow(amount(r.transferAmount, r.currency, observedAt)),
    ]),
  )
}

export const INVOICES_CSV_COLUMNS = ['invoice_id', 'number', 'side', 'slice_id', 'instrument', 'usd_ref', 'issued_at', 'transfer_amount', 'transfer_currency', 'payout_amount', ...CSV_COLUMNS] as const

export function invoicesCsv(rows: readonly OrgInvoiceRow[], observedAt: string): string {
  return csv(
    INVOICES_CSV_COLUMNS,
    rows.map((r) => [
      cell(r.invoiceId), cell(r.number), cell(r.side), cell(r.sliceId), cell(r.instrument), cell(r.usdRef), cell(r.issuedAt),
      cell(r.transferAmount), cell(r.transferCurrency), cell(r.payoutAmount),
      ...toCsvRow(amount(r.amount, r.currency, observedAt)),
    ]),
  )
}

/** One row per journal line. A line is a debit OR a credit, never both and never neither
 *  (db/migrations/0010_ledger.sql `journal_line_debit_xor_credit`), so its one figure is the
 *  amount on its side and `side` names which — the ledger's own two words, as codes.
 *  `entry_kind` (collect | payout | refund; empty when the entry's key names none) and
 *  `refund_reason` (a slice-state code, refunds only) are the codes the tab glosses (debt
 *  #39), so a script filters without parsing prose. The entry's description is carried word
 *  for word (rule 10; the tab shows the kind's gloss instead, and an export is where an id
 *  belongs, ui-rules §3). `instrument` is empty when journalRowsOf could not name it. */
export const JOURNAL_CSV_COLUMNS = ['line_id', 'posted_at', 'slice_id', 'instrument', 'account_type', 'side', 'reversal', 'entry_kind', 'refund_reason', 'entry_description', ...CSV_COLUMNS] as const

export function journalCsv(rows: readonly JournalRow[], observedAt: string): string {
  return csv(
    JOURNAL_CSV_COLUMNS,
    rows.map((r) => {
      const side = dec(r.debit).gt(0) ? 'debit' : 'credit'
      return [
        cell(r.lineId), cell(r.postedAt), cell(r.sliceId), cell(r.instrument), cell(r.accountType), cell(side), cell(r.reversal),
        cell(r.entryKind), cell(r.refundReason), cell(r.entryDescription),
        ...toCsvRow(amount(side === 'debit' ? r.debit : r.credit, r.currency, observedAt)),
      ]
    }),
  )
}
