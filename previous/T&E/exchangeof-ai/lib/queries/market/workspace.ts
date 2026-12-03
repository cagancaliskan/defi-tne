/* THE MARKET BY ROLE — the URL model, the seat, the plan and the one composed read
   (Wave 2, BUILD-SPEC §3.3 and DECISIONS-SPEC §3.3; 25 Sep 2026).

   The Market used to draw every seat the same five regions — instrument cards, a strip, a
   board, a ticket, a blotter — and let each one find the part meant for it. Now the seat
   decides what is drawn, and nothing else is:

     seat                        header                      capacity region      "Your transfers"
     buys  (quote.accept /       —                           picker, one line,    retry payment · accept a
            rfq.create)                                      then Offers / Ask    price · else the name
     sells (listing.create)      Sell capacity, or ONE       —                    send a price · sign ·
                                 sentence saying why not                          continue · explain · name
     neither (owner without a    —                           —; one line naming   names only
            grant, admin, finops)                            who can act

   Two halves, kept apart on purpose:

     · PURE functions — the URL parser, the legacy-URL map, the instrument resolution order,
       the seat and the plan. No database, no clock, no next-intl:
       tests/unit/queries/market/workspace.test.ts pins every row of the spec's tables.
     · `marketData` — the ONE read the page makes above "Your transfers". Its session budget
       is per seat (the same test counts it at runtime):
         buyer   asMarketReader (the board, my activity, the posted book, my listed offers, the
                 list rate, the desk contact — staff-shaped, the tenant passed and filtered
                 first) + asSeller (which published series this TENANT session could chart)
                 only when a chart link may be drawn                                  ≤ 2
         seller  sellerStanding — its own tenant session                              1
         reader  authorityHoldersOf — its own staff-shaped read, the tenant first     1
       A seat holding both grants is the buyer's plus the seller's. Reads that open their own
       session by signature (publishedSeries, viewerOf's licence read) are named in the test.
       "Your transfers" reads inside its own keyed <Suspense> (lib/queries/market/blotter.ts
       `readMarketRows`), and every sheet reads its own.

   Nothing here is a translated string; money and quantities stay decimal strings; a value
   the database cannot give is null (CLAUDE.md rules 2, 3, 10). */
import { INSTRUMENT_KIND, type InstrumentKind, type KybTier, type PriceMode } from '@/domain/enums'
import { sellerRefusal, type SellerStanding } from '@/lib/actions/market-seller/rules'
import { can } from '@/lib/auth/access'
import { personalTextsSignable } from '@/lib/auth/personal-texts'
import { permits, type Permission } from '@/lib/auth/roles'
import type { AppSession, TenantContext } from '@/lib/auth/session'
import { chartLinkable, viewerOf } from '@/lib/charts/entitlement'
import { isUuid } from '@/lib/ids'
import { log } from '@/lib/log'
import { readMarketCookie } from '@/lib/market-cookie'
import { authorityHoldersOf, type AuthorityHolders } from '@/lib/queries/auth/authority'
import { chartableSeriesIn } from '@/lib/queries/charts/index'
import { candidatesOf, chartSeriesFor } from '@/lib/queries/charts/pick-series'
import { publishedSeries, type PublicPoint } from '@/lib/queries/index/public'
import { listBrowse, type BrowseRow } from '@/lib/queries/market-buyer/browse'
import { instrumentBoard, myActivityByInstrument } from '@/lib/queries/market-buyer/instruments'
import { asMarketReader, raw, rows, type Tx } from '@/lib/queries/market-buyer/sql'
import { deskContactIn } from '@/lib/queries/market/desk-contact'
import { listRateFor } from '@/lib/queries/market-seller/reference'
import { sellerStanding } from '@/lib/queries/market-seller/standing'
import { asSeller } from '@/lib/queries/market-seller/sql'
import { routes, withQuery } from '@/lib/routes'
import { settingsHref } from '@/lib/settings/sections'
import { accountKindOf, variant } from '@/lib/ui/audience'
import {
  MARKET_SHEETS,
  MARKET_STEPS,
  MARKET_VIEWS,
  RECORD_SHEETS,
  WORKSPACE_RANGES,
  type InstrumentCard,
  type InstrumentReference,
  type MarketQuery,
  type MarketSheet,
  type MyActivity,
  type WorkspaceRange,
} from './workspace-types'
import { RANGE_WEEKS, fillWeeks, isoWeekStart } from './activity-weeks'

/* The week helpers live in ./activity-weeks.ts (pure, shared with the activity sheet);
   re-exported so every caller of this module keeps its import. */
export { RANGE_WEEKS, fillWeeks, isoWeekStart }

/* ── the URL ──────────────────────────────────────────────────────────────────────────── */

/** `searchParams` as Next hands it over: a repeated key arrives as an array. */
export type RawSearch = Record<string, string | string[] | undefined>

const DEFAULT_RANGE: WorkspaceRange = '12w'

/** A record id as a URL may carry it: bounded, from a closed alphabet. A uuid is lower-cased
 *  (row ids leave postgres lower-case); anything else reaches its sheet, which answers "does not
 *  exist" without a query — never a 500 and never `::uuid` on garbage. */
const RECORD_ID = /^[0-9A-Za-z_-]{1,64}$/

/** One scalar parameter: an array (`?i=a&i=b`) is not a value the reader chose, it is null. */
function one(sp: RawSearch, key: string): string | null {
  const v = sp[key]
  return typeof v === 'string' && v !== '' ? v : null
}

function member<T extends string>(list: readonly T[], v: string | null): T | null {
  return v !== null && (list as readonly string[]).includes(v) ? (v as T) : null
}

function uuidParam(sp: RawSearch, key: string): string | null {
  const v = one(sp, key)
  return isUuid(v) ? v.toLowerCase() : null
}

/** A 1-based page: a positive integer written in digits, else 1. */
function pageParam(v: string | null): number {
  if (v === null || !/^[1-9]\d{0,5}$/.test(v)) return 1
  return parseInt(v, 10)
}

/** The validated query state. Every value is checked against its closed list; anything else —
 *  an unknown code, an array, a record sheet without its id — falls back silently to "absent"
 *  (Nielsen 5: a typo never 404s). `step` belongs to Buy and Ask only; `id` to a record sheet
 *  only (transfer, request, buy). */
export function parseMarketQuery(sp: RawSearch): MarketQuery {
  const i = member(INSTRUMENT_KIND, one(sp, 'i'))
  const rawId = one(sp, 'id')
  const id = rawId !== null && RECORD_ID.test(rawId) ? (isUuid(rawId) ? rawId.toLowerCase() : rawId) : null
  const kind = member(MARKET_SHEETS, one(sp, 'sheet'))
  const record = kind !== null && (RECORD_SHEETS as readonly string[]).includes(kind)
  const sheet: MarketSheet | null = kind === null ? null : record && id === null ? null : kind
  return {
    i,
    view: member(MARKET_VIEWS, one(sp, 'view')) ?? 'open',
    page: pageParam(one(sp, 'page')),
    sheet,
    id: sheet !== null && record ? id : null,
    step: sheet === 'buy' || sheet === 'ask' ? member(MARKET_STEPS, one(sp, 'step')) : null,
    range: member(WORKSPACE_RANGES, one(sp, 'range')) ?? DEFAULT_RANGE,
  }
}

/** The canonical order of the Market's parameters, so two links to one state are one string. */
const ORDER = ['i', 'view', 'page', 'sheet', 'id', 'step', 'range'] as const
type Param = (typeof ORDER)[number]
export type MarketState = Partial<Record<Param, string | number | null>>

/** `/market?…` for a state. Defaults are dropped (`view=open`, `page=1`, `range=12w`), so the
 *  URL carries only what differs from them. `marketHref` replaces `workspaceHref`. */
export function marketHref(state: MarketState): string {
  const q: Record<string, string | number | null | undefined> = {}
  for (const k of ORDER) {
    const v = state[k]
    if (v === null || v === undefined || v === '') continue
    if (k === 'view' && v === 'open') continue
    if (k === 'page' && (v === 1 || v === '1')) continue
    if (k === 'range' && v === DEFAULT_RANGE) continue
    q[k] = v
  }
  return withQuery(routes.market.root, q)
}

/** The state on screen with the resolved instrument written in — the base every link on the
 *  page patches. An open sheet is never carried: a link opens one or leaves one. */
export function stateOf(q: MarketQuery, i: InstrumentKind | null): MarketState {
  return { i, view: q.view, page: q.page, sheet: null, id: null, step: null, range: q.range }
}

/** A sheet's close target: the URL on screen without `sheet`, `id` and `step`. */
export function closeSheetHref(q: MarketQuery, i: InstrumentKind | null): string {
  return marketHref(stateOf(q, i))
}

/* ── the URLs Wave 2 retired: one 308 each (BUILD-SPEC §3.3 "Legacy → 308") ─────────────

   `/market?tab=…&side=…&sel=…&ticket=…&commitment=…&region=…` was the workspace's state before
   the Market went by role. A bookmark, a mail or an audit row may still carry one, so each
   old shape answers 308 to what it meant — computed here, pure, AFTER `marketGate` (a refused
   seat's pasted URL is never interpreted: tests/perimeter/area-gates.test.ts). */

const LEGACY_KEYS = ['tab', 'side', 'sel', 'ticket', 'commitment', 'region'] as const

/** The URL carries a pre-Wave-2 parameter. */
export function isLegacyMarketQuery(sp: RawSearch): boolean {
  return LEGACY_KEYS.some((k) => sp[k] !== undefined)
}

/** Only `?ticket=request` needs to know an instrument's price mode (asking is for rfq-priced
 *  instruments), so only it makes the page read the board before redirecting. */
export function legacyNeedsBoard(sp: RawSearch): boolean {
  return one(sp, 'ticket') === 'request'
}

/** Where a pre-Wave-2 URL lands, or null when it is not one. `requestable(i)`: the instrument
 *  takes requests for prices (rfq-priced and open) — passed only when `legacyNeedsBoard`.
 *
 *     ?ticket=list, ?commitment=<c>            → Sell (transferNew, the commitment carried)
 *     ?sel=<rfq>&ticket=quote                  → ?sheet=request&id=<rfq>
 *     ?sel=<id>[&ticket=lift]                  → ?sheet=buy&id=<id> for a buyer seat, else /market
 *     ?ticket=request[&i=X]                    → ?i=X&sheet=ask when X takes requests and the
 *                                                seat asks, else ?i=X
 *     ?tab=transfers[&view=open|history]       → ?view=… (open omitted)
 *     ?tab=requests[&view=mine|quote], ?side=  → /market
 *     ?tab=documents                           → Settings › Agreements (W4, B1-R)
 *     ?tab=money[&view=…]                      → ?view=money
 *     ?region=…                                → the same URL without it
 *
 *  The instrument (`i`) is kept wherever the target still reads it; a tab's page number is
 *  not (it counted rows of a tab that no longer exists). */
export function legacyMarketHref(sp: RawSearch, seat: MarketSeat, requestable: (i: InstrumentKind) => boolean = () => false): string | null {
  if (!isLegacyMarketQuery(sp)) return null
  const q = parseMarketQuery(sp)
  const tab = one(sp, 'tab')
  const ticket = one(sp, 'ticket')
  const sel = uuidParam(sp, 'sel')
  const commitment = uuidParam(sp, 'commitment')

  if (ticket === 'list' || commitment !== null) return withQuery(routes.market.transferNew, { commitment })
  if (ticket === 'quote' && sel !== null) return marketHref({ i: q.i, sheet: 'request', id: sel })
  if (sel !== null) return seat.buy ? marketHref({ i: q.i, sheet: 'buy', id: sel }) : marketHref({ i: q.i })
  if (ticket === 'request') return marketHref({ i: q.i, sheet: q.i !== null && seat.ask && requestable(q.i) ? 'ask' : null })

  const kept: MarketState = { i: q.i, sheet: q.sheet, id: q.id, step: q.step, range: q.range }
  switch (tab) {
    case 'transfers':
      return marketHref({ ...kept, view: one(sp, 'view') === 'history' ? 'history' : null })
    case 'money':
      return marketHref({ ...kept, view: 'money' })
    case 'documents':
      return settingsHref('agreements')
    case 'requests':
      return marketHref(kept)
    default:
      // `side`, `region`, a lone `ticket` or an unknown tab: the same URL without them.
      return marketHref({ ...kept, view: q.view, page: tab === null ? q.page : null })
  }
}

/* ── the instrument ───────────────────────────────────────────────────────────────────── */

/** Which instrument the capacity region shows: the URL's own → the remembered `te-market`
 *  cookie → the instrument with the most of MY open items → the first open rule. Every
 *  candidate must be an OPEN rule on the board — a rule refused in writing (Bedrock) is never
 *  offered, never remembered and never landed on. */
export function resolveInstrument(p: { param: InstrumentKind | null; cookie: string | undefined; mine: readonly MyActivity[]; board: readonly InstrumentCard[] }): InstrumentKind | null {
  const open = p.board.filter((c) => c.status === 'open')
  const known = open.map((c) => c.instrument)
  if (p.param && known.includes(p.param)) return p.param
  const remembered = readMarketCookie(p.cookie, known)
  if (remembered) return remembered
  let best: { i: InstrumentKind; n: number; at: number } | null = null
  for (const m of p.mine) {
    const at = known.indexOf(m.instrument)
    if (at === -1) continue
    const n = m.openListings + m.openTransfers + m.openRfqs
    // Ties go to the board's own order, so the choice is stable across renders.
    if (n > 0 && (!best || n > best.n || (n === best.n && at < best.at))) best = { i: m.instrument, n, at }
  }
  if (best) return best.i
  return open[0]?.instrument ?? null
}

/** A row the Buy sheet can take: listed under posted pricing, with an ask. */
export function isLiftable(row: Pick<BrowseRow, 'priceModeAtListing' | 'ask'>): boolean {
  return row.priceModeAtListing === 'posted' && row.ask !== null
}

/* ── the seat and the plan ────────────────────────────────────────────────────────────── */

/** What a seat can do in the Market, from `can`/`permits` — never from the role's name, so an
 *  owner holding the `buy` or `sign` grant (W2 F1) is the buyer or the seller it was granted. */
export type MarketSeat = {
  /** Buys: the capacity region. */
  buy: boolean
  /** `quote.accept` — Buy an offer, accept a price, retry a payment. */
  lift: boolean
  /** `rfq.create` — ask sellers for prices; the organisation's own requests are its rows. */
  ask: boolean
  /** `listing.create` — Sell capacity. */
  sell: boolean
  /** `quote.submit` — the requests this seller may price are its rows. */
  quote: boolean
  /** `signature.sign` — documents waiting for this person are its rows. */
  sign: boolean
}

export function marketSeat(may: (p: Permission) => boolean): MarketSeat {
  const lift = may('quote.accept')
  const ask = may('rfq.create')
  return { buy: lift || ask, lift, ask, sell: may('listing.create'), quote: may('quote.submit'), sign: may('signature.sign') }
}

export type SeatKind = 'buyer' | 'seller' | 'both' | 'reader'

export function seatKindOf(seat: Pick<MarketSeat, 'buy' | 'sell'>): SeatKind {
  return seat.buy && seat.sell ? 'both' : seat.buy ? 'buyer' : seat.sell ? 'seller' : 'reader'
}

/** Everything the plan decides from beyond the seat. */
export type MarketGates = {
  /** What THIS SESSION may do (`can`): an impersonated session reads the seat's shape and is
   *  offered none of its controls. */
  act: MarketSeat
  /** The seller's standing — read only for a seat that sells. */
  standing: SellerStanding | null
  tier: KybTier
  /** A personal account (0048): its sentences never say "company". */
  personal: boolean
  /** A personal account whose binding texts are not in force yet (D11): it neither buys nor sells. */
  textsPending: boolean
  /** Which refusals this viewer can fix themselves — the link, and the `…Self` wording. */
  fix: { org: boolean; finality: boolean; payout: boolean; members: boolean }
  /** Who can sell and buy — read only for a seat that does neither. */
  holders: { sign: number; buy: number } | null
}

export type WhoActsKey = 'both' | 'sellOnly' | 'buyOnly' | 'none'
export type HeaderFix = 'tier' | 'finality' | 'payout'

export type MarketPlan = {
  seat: SeatKind
  /** `sell`: the filled "Sell capacity"; `refused`: one sentence under the title, with a link
   *  only for a viewer who can fix it. Keys are relative to `market-common`. */
  header: { kind: 'sell' } | { kind: 'refused'; code: string; key: string; fix: HeaderFix | null } | null
  /** The capacity region (buyer seats). `mode` null: no instrument is open to buy. */
  capacity: {
    mode: PriceMode | null
    /** Below Buy verification the book is not read: one sentence instead of the offers. */
    bookClosed: { key: string; fix: boolean } | null
    /** The region's one filled button: Ask for prices (rfq-priced, the seat asks). */
    ask: boolean
    /** Offers carry a Buy button (posted, the seat buys). */
    buy: boolean
  } | null
  /** The one line naming who can act, for a seat that does neither. */
  whoActs: { key: WhoActsKey; choose: boolean } | null
  /** A personal account while its texts are pending: one sentence, nothing to act on. */
  personalPending: boolean
}

const TIER_ORDER: Record<KybTier, number> = { T0: 0, T1: 1, T2: 2, T3: 3 }

function whoActsKey(h: { sign: number; buy: number }): WhoActsKey {
  return h.sign > 0 && h.buy > 0 ? 'both' : h.sign > 0 ? 'sellOnly' : h.buy > 0 ? 'buyOnly' : 'none'
}

/** What the Market draws for this seat (the seat table in the header). Pure. */
export function marketPlan(seat: MarketSeat, card: Pick<InstrumentCard, 'priceMode'> | null, g: MarketGates): MarketPlan {
  const kind = seatKindOf(seat)
  if (g.personal && g.textsPending) return { seat: kind, header: null, capacity: null, whoActs: null, personalPending: true }
  const ns = 'market-common'

  let header: MarketPlan['header'] = null
  if (seat.sell && g.act.sell) {
    const refused = g.standing ? sellerRefusal(g.standing) : null
    if (!refused) header = { kind: 'sell' }
    else if (refused.code === 'tier_required') header = { kind: 'refused', code: refused.code, key: variant('header.sellTier', { personal: g.personal, canFix: g.fix.org, ns }), fix: g.fix.org ? 'tier' : null }
    else if (refused.code === 'finality_ack_missing') header = { kind: 'refused', code: refused.code, key: 'header.sellFinality', fix: g.fix.finality ? 'finality' : null }
    else if (refused.code === 'no_trusted_payout_account') header = { kind: 'refused', code: refused.code, key: variant('header.sellPayout', { personal: g.personal, canFix: g.fix.payout, ns }), fix: g.fix.payout ? 'payout' : null }
    else header = { kind: 'refused', code: refused.code, key: 'header.sellSuspended', fix: null }
  }

  let capacity: MarketPlan['capacity'] = null
  if (seat.buy) {
    const closed = TIER_ORDER[g.tier] < TIER_ORDER.T1
    const mode = card?.priceMode ?? null
    capacity = {
      mode,
      bookClosed: closed ? { key: variant('capacity.bookClosed', { personal: g.personal, canFix: g.fix.org, ns }), fix: g.fix.org } : null,
      ask: !closed && mode === 'rfq' && g.act.ask,
      buy: !closed && mode === 'posted' && g.act.lift,
    }
  }

  const whoActs = !seat.buy && !seat.sell && g.holders ? { key: whoActsKey(g.holders), choose: g.fix.members } : null
  return { seat: kind, header, capacity, whoActs, personalPending: false }
}

/* ── the composition ─────────────────────────────────────────────────────────────────── */

export type MarketData = {
  q: MarketQuery
  /** The seat's shape (`permits`): which regions are drawn and which rows are read. */
  seat: MarketSeat
  /** What this session may do (`can`). */
  act: MarketSeat
  plan: MarketPlan
  /** The instrument resolved from `q.i` → cookie → activity → the first open rule; null when
   *  the page has no capacity region and no sheet that needs one. */
  i: InstrumentKind | null
  card: InstrumentCard | null
  /** The OPEN instruments, in the board's order — the picker's options. */
  board: InstrumentCard[]
  reference: InstrumentReference | null
  /** The posted book on `i` (posted mode, at Buy verification); `ownIds` are this
   *  organisation's own offers on it, shown as "yours" and never bought. */
  offers: { rows: BrowseRow[]; ownIds: string[] } | null
  /** Desk-brokered: the name of the desk person on this organisation's newest open lead or deal. */
  deskContact: string | null
  /** Who can sell and buy — for a seat that does neither. */
  holders: AuthorityHolders | null
  /** "Price chart →" (D1, J18): the series this seat may chart for the capacity on screen. */
  chartHref: string | null
  now: string
  today: string
}

/** This organisation's listed offers, staff-shaped, the tenant filter first. */
async function ownListedIdsIn(tx: Tx, tenantId: string): Promise<Set<string>> {
  const found = await rows<{ id: string }>(tx, raw`select l.id::text from market.listing l where l.tenant_id = ${tenantId}::uuid and l.state = 'listed'`)
  return new Set(found.map((r) => r.id))
}

function seatOfSession(session: AppSession, tenant: TenantContext): { reads: (p: Permission) => boolean; may: (p: Permission) => boolean } {
  /* WHAT THE SEAT READS, AND WHAT THIS SESSION MAY DO. `reads` is the seat's shape — its role
     and, for a customer owner, its grants (`permits`) — which does not change when support
     impersonates the customer to see what they see. `may` is `can()` on this session (the role
     fits the organisation, 0100; a write verb is refused under impersonation), and it never
     exceeds `reads`. */
  const reads = (p: Permission) => permits(tenant, p)
  const may = (p: Permission) => reads(p) && session.userId === tenant.userId && session.organizationId === tenant.tenantId && can(session, p)
  return { reads, may }
}

/** Everything the page renders above "Your transfers", for one seat and one URL. */
export async function marketData(session: AppSession, tenant: TenantContext, sp: RawSearch, cookie: string | undefined, now: string, today: string): Promise<MarketData> {
  const q = parseMarketQuery(sp)
  const { reads, may } = seatOfSession(session, tenant)
  const seat = marketSeat(reads)
  const act = marketSeat(may)
  const personal = accountKindOf(tenant) === 'personal'
  const textsPending = !personalTextsSignable(tenant)
  const pending = personal && textsPending
  const capacitySeat = seat.buy && !pending
  const sheetNeedsI = q.sheet === 'activity' || q.sheet === 'buy' || q.sheet === 'ask'
  const bookClosed = TIER_ORDER[tenant.kybTier] < TIER_ORDER.T1

  /* The seller's standing and the "who acts" names open their own sessions; the market-wide
     reads share one staff-shaped wrapper, the tenant passed and filtered first. */
  const [standing, holders, market] = await Promise.all([
    seat.sell && !pending ? sellerStanding(tenant) : Promise.resolve(null),
    !seat.buy && !seat.sell && !pending ? authorityHoldersOf(tenant.tenantId) : Promise.resolve(null),
    capacitySeat || sheetNeedsI
      ? asMarketReader(async (tx) => {
          const [board, mine] = await Promise.all([instrumentBoard(tx, now), myActivityByInstrument(tx, tenant.tenantId)])
          const i = resolveInstrument({ param: q.i, cookie, mine, board })
          const card = board.find((c) => c.instrument === i) ?? null
          if (!capacitySeat || !card) return { board, i, card, rate: null, book: null, own: new Set<string>(), desk: null }
          const posted = card.priceMode === 'posted' && !bookClosed
          const [rate, book, own, desk] = await Promise.all([
            listRateFor(tx, card.instrument, card.region),
            // The reader's organisation goes in: the book redacts a billing row's billing,
            // all-in, fee and corridor for a reader without the confidentiality agreement.
            posted ? listBrowse(tx, now, { tenantId: tenant.tenantId }) : Promise.resolve([] as BrowseRow[]),
            posted ? ownListedIdsIn(tx, tenant.tenantId) : Promise.resolve(new Set<string>()),
            card.priceMode === 'desk' ? deskContactIn(tx, tenant.tenantId) : Promise.resolve(null),
          ])
          return { board, i, card, rate, book, own, desk }
        })
      : Promise.resolve(null),
  ])

  const card = market?.card ?? null
  const i = market?.i ?? null

  /* "Price chart →" (charts-audience §7.2): drawn only for a seat `chartLinkable` admits, and
     only for a series its OWN tenant session could chart — decided in that session, so the
     database answers twice. */
  let chartHref: string | null = null
  if (capacitySeat && card) {
    const viewer = await viewerOf(session)
    if (chartLinkable(viewer)) {
      /* DOCUMENTED DEGRADE (debt 37, Round 4 · Part 2): the index's published series is a nicety here.
         When it cannot be read the sheet still opens, without the "Price chart →" link — an absent
         link says nothing false — and the failure is logged, never swallowed silently. */
      const published: PublicPoint[] = await publishedSeries().catch((e: unknown) => {
        log.warn('market.workspace.chart_link_unread', { error: e })
        return []
      })
      const chartCard = { instrument: card.instrument, region: card.region, dataClass: card.dataClass }
      const candidates = candidatesOf(chartCard, published)
      if (candidates.length > 0) {
        const chartable = await asSeller(tenant, (tx) => chartableSeriesIn(tx, candidates))
        const code = chartSeriesFor(chartCard, published, chartable)
        chartHref = code ? routes.series(code) : null
      }
    }
  }

  const plan = marketPlan(seat, card, {
    act,
    standing,
    tier: tenant.kybTier,
    personal,
    textsPending,
    fix: {
      org: may('settings.org.write'),
      finality: may('acknowledgement.sign'),
      payout: may('settings.payout.write'),
      members: may('settings.members.write'),
    },
    holders: holders ? { sign: holders.sign.length, buy: holders.buy.length } : null,
  })

  const rate = market?.rate ?? null
  const book = market?.book ?? null
  return {
    q,
    seat,
    act,
    plan,
    i,
    card,
    board: (market?.board ?? []).filter((c) => c.status === 'open'),
    reference: capacitySeat && card
      ? { listRate: rate ? { rate: rate.rate, currency: rate.currency.trim(), unit: rate.unit, rateBasis: rate.rateBasis, observedAt: rate.observedAt } : null, headline: null }
      : null,
    offers: book && card ? { rows: book.filter((r) => r.instrument === card.instrument), ownIds: [...(market?.own ?? [])] } : null,
    deskContact: market?.desk ?? null,
    holders,
    chartHref,
    now,
    today,
  }
}
