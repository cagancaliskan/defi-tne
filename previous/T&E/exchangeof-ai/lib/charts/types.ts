/* lib/charts/types.ts — the one data contract both chart renderers read (charts spec §2.3).

   Simple (a server SVG) and Technical (the lightweight-charts island) draw the same
   `ChartPayload`, built on the server from stored series only. Nothing in a payload is computed
   for display: a point is a published row, a candle is computed from points in lib/charts/shape.ts
   (never delivered), and an indicator is computed in the browser from the delivered decimal
   strings (domain/indicators.ts). A field that reaches a client component is published in the
   flight payload, so each point type is an EXACT key set (`*_KEYS` below), and every reader maps
   its rows through `pickExact` (lib/charts/pick.ts) — tests/unit/charts/payload-keys.test.ts
   (lane A) pins the sets with an over-wide stub row.

   Shared, pure, type-only apart from the key and vocabulary constants: safe in a client module. */
import type { IsoDate, IsoZ } from '@/domain/clock/types'
import type { InstrumentKind, ProviderKind } from '@/domain/enums'
import type { IndicatorRef, Interval } from '@/domain/indicators'
import type { Currency, Unit } from '@/lib/fmt/fmt-v0'

export type { IsoDate, IsoZ } from '@/domain/clock/types'
export { INTERVALS, type Interval, type IndicatorKind, type IndicatorRef } from '@/domain/indicators'

// ── vocabulary ────────────────────────────────────────────────────────────────────────────

/** The five series v1 builds (spec §2.1; the catalogue's later rows are not ids yet). */
export const SERIES_IDS = ['index.fixing', 'index.point.staff', 'index.sample.staff', 'market.activity.count', 'ref.list_rate'] as const
export type SeriesId = (typeof SERIES_IDS)[number]

/** Who a payload was built for — decided per request by `audienceFor` (lane A, spec §2.4).
 *  `customer` (founder answer 1, 25 Sep 2026): a verified customer without a history licence —
 *  the same days and the same workspace as a licensee, without the stamped image (C14). */
export const AUDIENCES = ['licensee', 'customer', 'index', 'regulator', 'market', 'tenant'] as const
export type Audience = (typeof AUDIENCES)[number]

/** The grain of the points a payload carries. Candles are computed, so there is no candle grain. */
export type Grain = 'day' | 'week' | 'month' | 'step'

export const CHART_MODES = ['simple', 'technical'] as const
export type ChartMode = (typeof CHART_MODES)[number]

/** The first-party cookie that remembers the mode (`te-chart=simple|technical`). Written ONLY
 *  when the reader clicks the mode link (components/charts/chart-mode-memory.tsx), never from a
 *  URL they landed on (C9). Read by `resolveChartMode` (lib/charts/url.ts). */
export const CHART_COOKIE = 'te-chart'

/** Every range the URL may carry (spec §4.2) and the three Simple draws as chips (§3.2.6). */
export const RANGES = ['1m', '3m', '6m', 'ytd', '1y', '5y', 'all'] as const
export type Range = (typeof RANGES)[number]
export const SIMPLE_RANGES = ['3m', '1y', 'all'] as const satisfies readonly Range[]
export type SimpleRange = (typeof SIMPLE_RANGES)[number]

/** Technical's chart types (spec §3.3.5). Area (filled to the pane's floor), Baseline, Heikin
 *  Ashi, Renko and Kagi are deliberately absent: each draws a value that was never published or a
 *  move bigger than it was. The range area (C-M3, the bundled HLC-area plugin) fills only between
 *  a week's or month's highest and lowest published day, under the line of its closes. */
export const CHART_TYPES = ['line', 'lineMarkers', 'step', 'hlcArea', 'candles', 'bars'] as const
export type ChartType = (typeof CHART_TYPES)[number]
/** The types drawn from a Week or Month bucket's first, highest, lowest and last day (spec C4). */
export const BUCKET_TYPES = ['hlcArea', 'candles', 'bars'] as const satisfies readonly ChartType[]

export const SCALES = ['auto', 'pct', 'indexed', 'log'] as const
export type Scale = (typeof SCALES)[number]

export const COMPARE_MODES = ['overlay', 'spread', 'ratio'] as const
export type CompareMode = (typeof COMPARE_MODES)[number]

/** The right panel's tabs (spec §3.3.2). Data window is desktop only. */
export const PANEL_TABS = ['details', 'data', 'objects', 'table', 'series'] as const
export type PanelTab = (typeof PANEL_TABS)[number]

/** Spec §3.3.4: the price pane holds at most 3 additions (compared series and price-pane
 *  indicators together, Bollinger counting as one); at most 3 extra panes; at most 3 compared
 *  series; at most 6 indicators in all. */
export const CHART_LIMITS = { priceAdditions: 3, extraPanes: 3, compare: 3, indicators: 6 } as const

/** The engine's right margin in bars (spec §1.3 `rightOffset`); a drawing anchor's `dx` is ≤ it. */
export const RIGHT_OFFSET = 4

// ── points ────────────────────────────────────────────────────────────────────────────────

/** `index.fixing`: one PUBLISHED day. Every point satisfies `v !== null && n > 0` (A5): an
 *  unpublished day is ABSENT — never null, never '0'. */
export type FixingPoint = {
  /** as_of */
  t: IsoDate
  /** Decimal string at the column's stored precision. */
  v: string
  /** n_tx (rule 1: n beside a published price). */
  n: number
  /** counterparty_count — the {m} of `index.shared.basedOn`. */
  cp: number
  /** n_pairs — the popover's "{pairs} pairs". */
  pairs: number
  /** true = an assessment (trade thresholds not met). */
  flagged: boolean
  /** The observation's observedAt, exactly as the page headline uses it (A6). */
  publishedAt: IsoZ
  revisedAt: IsoZ | null
  /** methodology_version */
  mv: string
}

/** `index.point.staff`: index and regulator ONLY. A draft has `publishedAt` null. `lo`/`hi` are
 *  the p10/p90 of the window — behind the barrier, never in a customer payload. */
export type StaffPoint = Omit<FixingPoint, 'publishedAt'> & {
  publishedAt: IsoZ | null
  createdAt: IsoZ
  lo: string | null
  hi: string | null
}

/** `index.sample.staff` (prints in window) and `market.activity.count` (transfers per week). */
export type CountPoint = { t: IsoDate; c: number; open: boolean }

/** `ref.list_rate`: a step, never interpolated. `to` is EXCLUSIVE (the stored
 *  `tstzrange(effective_from, effective_to)` is `[)`); null = still in force. */
export type StepPoint = {
  from: IsoDate
  to: IsoDate | null
  v: string
  kind: 'posted' | 'derived' | 'estimate'
  basis: 'list' | 'derived'
  /** observed_at */
  at: IsoZ
}

/** The exact key set of each point type — the allowlist a reader's `pickExact` uses and the
 *  payload-keys test compares `Object.keys(point)` to. Order is the spec's. */
export const FIXING_POINT_KEYS = ['t', 'v', 'n', 'cp', 'pairs', 'flagged', 'publishedAt', 'revisedAt', 'mv'] as const
export const STAFF_POINT_KEYS = ['t', 'v', 'n', 'cp', 'pairs', 'flagged', 'publishedAt', 'revisedAt', 'mv', 'createdAt', 'lo', 'hi'] as const
export const COUNT_POINT_KEYS = ['t', 'c', 'open'] as const
export const STEP_POINT_KEYS = ['from', 'to', 'v', 'kind', 'basis', 'at'] as const

// Each key list is exactly its type's keys: a compile error when the two drift.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
const exact: [
  Same<(typeof FIXING_POINT_KEYS)[number], keyof FixingPoint>,
  Same<(typeof STAFF_POINT_KEYS)[number], keyof StaffPoint>,
  Same<(typeof COUNT_POINT_KEYS)[number], keyof CountPoint>,
  Same<(typeof STEP_POINT_KEYS)[number], keyof StepPoint>,
] = [true, true, true, true]
void exact

// ── events, spans, payload ────────────────────────────────────────────────────────────────

export type ChartEvent =
  | { t: IsoDate; kind: 'methodology_change'; version: string }
  /** index.published_revision (public by rule: a benchmark that silently restates is not one). */
  | { t: IsoDate; kind: 'revision'; reason: string | null }

/** A stored period with no publication by rule. `to` is null while it lasts. */
export type ChartSpan = { from: IsoDate; to: IsoDate | null; kind: 'suspended' | 'delisted' }

export type ChartPayload<P> = {
  id: SeriesId
  code: string
  /** display_name */
  name: string
  /** The instrument kind: keys the compared line's identity hue (`--identity-<instrument>`). */
  instrument: InstrumentKind
  region: string
  /** register.provider_kind — keys the activity pane's "All {provider} transfers per week". */
  provider: ProviderKind
  audience: Audience
  unit: Unit
  decimals: number
  currency: Currency | null
  method: `#${string}`
  /** `methodologyParams(mv).windowDays` for each methodology version in range (C8). */
  windowDaysByVersion: Record<string, number>
  observedAt: IsoZ
  grain: Grain
  /** Ascending by t (by `from` for steps); nothing outside the entitlement. */
  points: P[]
  events: ChartEvent[]
  spans: ChartSpan[]
  /** Older points exist than were sent (the 1,830-day cap, spec §2.5). */
  truncated: boolean
}

/** Why no chart. No chart is refused for want of a licence any more (founder answer 1, 25 Sep
 *  2026): a licence sells the history API, the stamped image and redistribution, never the
 *  screen. `customers_only` — the reader is not a customer seat (signed out, staff, a provider,
 *  a held staff or index seat); `verification_required` — a customer below T1;
 *  `two_step_required` — a verified customer's session held for two-step enrolment (SEC-011);
 *  `acting` — an impersonated session (the eyes are te_staff's). lib/charts/entitlement.ts
 *  `accessLine` turns each into the one sentence the page prints. */
export type ChartRefusal = 'customers_only' | 'verification_required' | 'two_step_required' | 'acting' | 'not_found' | 'barrier' | 'area'
export type ChartResult<P> = { ok: true; payload: ChartPayload<P> } | { ok: false; refused: ChartRefusal }

/** A series the viewer may put beside the primary (`comparableFor`, server-filtered, §7.3).
 *  `instrument` is added to the spec's shape: the compared line's hue is the instrument's
 *  identity hue (C13, `components/app/identity.tsx`), and a ProviderKind cannot key it. */
export type ComparableSeries = {
  code: string
  name: string
  instrument: InstrumentKind
  provider: ProviderKind
  unit: Unit
  currency: Currency | null
  last: FixingPoint
  prev: FixingPoint | null
}

/** What a snapshot's footer needs from the server: only the reader's own organisation. The code,
 *  methodology version and published stamp come from the payload's last visible point. */
export type SnapshotStamp = { licensedTo: string }

export type ChartCapabilities = {
  technical: boolean
  /** Save/Copy image: licensees only — never a verified customer without a licence (Q-F7) —
   *  and never with `staff` or `sample` present (C14). */
  snapshot: boolean
  stamp: SnapshotStamp | null
  /** The server's HMAC of the user id (lib/charts/viewer-key.ts, lane A); null when signed out. */
  viewerKey: string | null
  /** The p10–p90 band layer (Index page only). */
  band: boolean
}

/** Technical's URL-shared state, parsed by lib/charts/url.ts. Defaults are filled in, so a
 *  missing parameter and its default are the same view; `chart` and `range` stay null when
 *  absent, because their defaults depend on a cookie and on the data. */
export type ChartView = {
  chart: ChartMode | null
  range: Range | null
  interval: Interval
  type: ChartType
  scale: Scale
  indicators: IndicatorRef[]
  compare: string[]
  compareMode: CompareMode
}
