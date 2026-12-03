/* The Market's data contract (plan v4.1 §1.1, 22 Sep 2026; Wave 2 "Market by role",
   BUILD-SPEC §3.3, 25 Sep 2026).

   One file of types, written BEFORE the queries and the components that meet here, so the
   query layer (lib/queries/market-buyer/instruments.ts, lib/queries/market/{workspace,blotter}.ts)
   and the rendering layer (app/[locale]/(customer)/market/page.tsx, its `_regions` and `_views`)
   are built against one shape instead of guessing at each other's.

   Rules every type here keeps, because they cross the server → client boundary or reach a
   <Figure>:
     · money and quantities are DECIMAL STRINGS (a Decimal arrives on the client as `{}`,
       CLAUDE.md rule 3); counts are plain integers, which is what `countObs` takes;
     · instants are ISO-8601 Z strings; civil dates are `YYYY-MM-DD`;
     · nothing here is a translated string — enum codes travel as codes and the page
       glosses them (rule 10);
     · nothing is invented: a value the database cannot give is `null`, and the page renders
       the em dash (rule 2).

   No imports from the database or next-intl: this module is safe to import anywhere,
   including client components, lib/nav/tabs.ts and e2e fixtures. */
import type { InstrumentKind, PriceMode, ProviderKind } from '@/domain/enums'

/* ── the URL (W2, BUILD-SPEC §3.3 "URL model") ─────────────────────────────────────────── */

/** "Your transfers"' three views, first = default (written as no `view` at all). */
export const MARKET_VIEWS = ['open', 'history', 'money'] as const
/** Every sheet over /market — the same list as `MARKET_SHEET_KINDS`
 *  (app/[locale]/(customer)/market/_sheets/types.ts; a unit test holds the two equal). */
export const MARKET_SHEETS = ['transfer', 'request', 'buy', 'ask', 'activity', 'follow'] as const
/** The sheets that open ONE record and need `id`. */
export const RECORD_SHEETS = ['transfer', 'request', 'buy'] as const
/** Buy's and Ask's steps (W2-L5). */
export const MARKET_STEPS = ['pay', 'pledge', 'nda'] as const
/** The activity sheet's ranges, first = default. */
export const WORKSPACE_RANGES = ['12w', '26w', '52w'] as const

export type MarketView = (typeof MARKET_VIEWS)[number]
export type MarketSheet = (typeof MARKET_SHEETS)[number]
export type MarketStep = (typeof MARKET_STEPS)[number]
export type WorkspaceRange = (typeof WORKSPACE_RANGES)[number]

/** The parsed, validated query state. `id` is the record id AS THE URL CARRIED IT, bounded and
 *  from a closed alphabet — a sheet answers a malformed one with its own "does not exist"
 *  sentence, and every resolver refuses a non-uuid before `::uuid` (plan §2.3). */
export type MarketQuery = {
  i: InstrumentKind | null
  view: MarketView
  page: number
  sheet: MarketSheet | null
  id: string | null
  step: MarketStep | null
  range: WorkspaceRange
}

/* ── the CSV export's shapes (market/export/route.ts; the "⋯" menu's files) ─────────────
   The export route predates Wave 2 and keeps its query, `?tab=&view=`: a file a script saved
   the address of must keep answering. These are its closed lists, not the page's. */
export const WORKSPACE_TABS = ['transfers', 'requests', 'documents', 'money'] as const
export const WORKSPACE_VIEWS = { transfers: ['open', 'history'], money: ['settlements', 'invoices', 'journal'], requests: ['mine', 'quote'] } as const
export type WorkspaceTab = (typeof WORKSPACE_TABS)[number]

/* ── the capacity region (lib/queries/market-buyer/instruments.ts) ───────────────────── */

/** One instrument rule in force. `postedOpen` is the count the book already exposes to every
 *  eligible buyer (listBrowse's own predicate), aggregated — it discloses nothing new. */
export type InstrumentCard = {
  instrument: InstrumentKind
  provider: ProviderKind
  region: string
  dataClass: string
  unit: string
  priceMode: PriceMode
  consentStatus: 'standing' | 'obtainable' | 'unknown'
  /** `refused_in_writing` rules are returned by the read; the Market never offers them. */
  status: 'open' | 'refused_in_writing'
  postedOpen: number
  /** Soonest `transfer_by` over the posted-open listings, `YYYY-MM-DD`, or null. */
  soonestTransferBy: string | null
  /** The instant the counts were read (clock().iso() at query time). */
  observedAt: string
}

/** The reader's own activity on one instrument (both sides) — what the instrument the Market
 *  opens on is resolved from. Units are decimal strings in the instrument's own unit. */
export type MyActivity = {
  instrument: InstrumentKind
  /** Non-terminal listings this organisation is selling on the instrument. */
  openListings: number
  /** Non-exited slices this organisation is party to, either side. */
  openTransfers: number
  /** Open RFQs this organisation raised on the instrument. */
  openRfqs: number
  buyingUnits: string
  sellingUnits: string
}

/** The list rate beside the capacity region, and the published headline a chart link names.
 *  Never called a "last price" — none exists (plan §0.2.1). */
export type InstrumentReference = {
  /** The list rate the corridor is built on (lib/queries/market-seller/reference.ts listRateFor). */
  listRate: { rate: string; currency: string; unit: string; rateBasis: 'list' | 'derived'; observedAt: string } | null
  /** The free-tier published index headline for this instrument + region, when one exists. */
  headline: { value: string; currency: string; unit: string; nTx: number; asOf: string; seriesCode: string; seriesId: string } | null
}

/* ── the activity chart (market.v_weekly_activity, migration 0042) ────────────────────── */

/** `slicesExecuted` is NULL for a week whose count the view withholds (SECURITY-R1 SEC-021,
 *  0045). A withheld week is drawn as a gap and said in words — never as zero. */
export type WeeklyActivityPoint = { weekStart: string; slicesExecuted: number | null }

export type WeeklyActivity = {
  provider: ProviderKind
  points: WeeklyActivityPoint[]
  /** When the nightly refresh last wrote the matview, or null on a fresh seed. */
  refreshedAt: string | null
}

/* ── Your transfers ───────────────────────────────────────────────────────────────────── */

/** One transfer of this organisation: an offer (a listing with no live slice) or a slice,
 *  under one noun. `sheetId` is what `?sheet=transfer&id=` receives — the slice id when a slice
 *  exists, else the listing id. */
export type TransferRow = {
  key: string
  kind: 'offer' | 'slice'
  sheetId: string
  side: 'offer' | 'buying' | 'selling'
  instrument: InstrumentKind
  provider: ProviderKind
  label: string
  units: string
  unit: string
  /** Listing state for an offer, slice state for a slice — the page glosses by `kind`. */
  state: string
  /** One date per row: `transfer_by` for an offer, the latest stamp for a slice. */
  deadline: string | null
  since: string
  fundingPending: boolean
  /** The reader must act on this row, and this seat holds the verb that acts — the inbox's
   *  `funding` and `draft` facts. Only ever on an open row. Kept for the CSV (`your_move`). */
  yourMove: boolean
  /** An offer's price mode at listing (desk-brokered offers wait for the desk); null on a slice. */
  priceMode: PriceMode | null
  /** An offer's expiry, `YYYY-MM-DD` ("On offer until …"); null on a slice. */
  expiresOn: string | null
  /** D4: the buyer's confirmation of a Mode 1 match, while it is open; null otherwise (and
   *  always null until W2-L8 fills `MatchRow.confirmation`). */
  confirmation: { state: string; dueAt: string } | null
}

/* ── the one predicate for "open" (plan v4.2 §9.2) ──────────────────────────────────────

   OPEN is in flight; everything else is HISTORY. One definition, read by every place that
   splits: myActivityByInstrument (the instrument the Market opens on), buildTransfers and
   buildMarketRows (the Open | History views) and the CSV export of either view.
   tests/unit/queries/market/blotter.test.ts pins the TypeScript side against these lists;
   tests/db/market-instruments.test.ts proves on the seed that the SQL agrees.

     an OFFER (a listing of ours with no live slice) is open while the listing can still move:
       `OPEN_LISTING_STATES`; `rejected` / `withdrawn` / `expired` are its exits (ADR-01).
     a SLICE is open while it has not exited (`exited_at is null`) AND is not DONE — settled
       or printed, the money moved. */

/** Listing states from which a listing can still move (ADR-01); the rest are exits. */
export const OPEN_LISTING_STATES = ['intake', 'attested', 'kyb_cleared', 'consent_precheck', 'listed'] as const

/** A slice in these states is DONE, not open, though it carries no exit stamp. */
export const DONE_SLICE_STATES = ['settled', 'printed'] as const

/** An offer row (a listing with no live slice) is open. */
export function isOpenOffer(listingState: string): boolean {
  return (OPEN_LISTING_STATES as readonly string[]).includes(listingState)
}

/** A slice is open: not exited, not done. */
export function isOpenSlice(s: { state: string; exitedAt: string | null }): boolean {
  return s.exitedAt === null && !(DONE_SLICE_STATES as readonly string[]).includes(s.state)
}
