/* lib/charts/catalogue.ts — spec §2.1 as data: the five series v1 builds, who may see each, how
   it is drawn and which method it points at.

   This file decides nothing about a viewer; `audienceFor` (lib/charts/entitlement.ts, lane A,
   server-only) does, and its truth table is pinned row by row. The `audiences` here are the
   catalogue's promise that the table can only ever hand out — a unit test holds the two together.
   Pure and client-safe. */
import type { MethodAnchor } from '@/lib/report/method-anchors'
import { SERIES_IDS, type Audience, type Grain, type SeriesId } from './types'

/** How a series may be drawn (spec §2.1 "Forms"). */
export type SeriesForm = 'line' | 'lineMarkers' | 'step' | 'candles' | 'bars' | 'band' | 'markers' | 'histogram' | 'countBars' | 'stepAfter'

/** Where a series appears: S = the series page, IX = Index › Series (staff). */
export type SeriesSurface = 'S' | 'IX'

/** The source kind rule, named rather than coded: the observation builders apply it. */
export type SourceKindRule =
  | 'published: unflagged → transacted, flagged → assessment'
  | 'as index.fixing; a draft → derived'
  | 'derived'
  | 'list → posted, derived → derived, [EST] → estimate'

export type CatalogueEntry = {
  id: SeriesId
  /** The stored source the reader selects from (never `select *`). */
  source: string
  /** The unit resolver the reader applies (lib/index/observations.ts), or the count unit. */
  unit: 'seriesUnit' | 'instrumentRateUnit' | 'count'
  /** Column precision: `decimalsFor(unit)`, or 0 for a count. */
  decimals: 'decimalsFor' | 0
  sourceKind: SourceKindRule
  method: `#${MethodAnchor}`
  /** Every audience `audienceFor` may ever return for this id; anyone else is refused. */
  audiences: readonly Audience[]
  grain: Grain
  forms: readonly SeriesForm[]
  surfaces: readonly SeriesSurface[]
  /** Fewer points than this and the series is not drawn. A primary needs 6 published days (C11);
   *  an overlay (prints, activity, list rate) rides on a primary that already cleared that bar. */
  min: number
}

export const SERIES: { readonly [K in SeriesId]: CatalogueEntry & { id: K } } = {
  'index.fixing': {
    id: 'index.fixing',
    source: 'index.v_series_history',
    unit: 'seriesUnit',
    decimals: 'decimalsFor',
    sourceKind: 'published: unflagged → transacted, flagged → assessment',
    method: '#ref-v0',
    audiences: ['licensee', 'customer', 'index', 'regulator'],
    grain: 'day',
    forms: ['line', 'lineMarkers', 'step', 'candles', 'bars'],
    surfaces: ['S', 'IX'],
    min: 6,
  },
  'index.point.staff': {
    id: 'index.point.staff',
    source: 'index.series_point',
    unit: 'seriesUnit',
    decimals: 'decimalsFor',
    sourceKind: 'as index.fixing; a draft → derived',
    method: '#ref-v0',
    audiences: ['index', 'regulator'],
    grain: 'day',
    forms: ['line', 'band', 'markers'],
    surfaces: ['IX'],
    min: 6,
  },
  'index.sample.staff': {
    id: 'index.sample.staff',
    source: 'index.series_point.n_tx',
    unit: 'count',
    decimals: 0,
    sourceKind: 'derived',
    method: '#ref-v0',
    audiences: ['index', 'regulator'],
    grain: 'day',
    forms: ['histogram'],
    surfaces: ['IX'],
    min: 1,
  },
  'market.activity.count': {
    id: 'market.activity.count',
    source: 'market.v_weekly_activity',
    unit: 'count',
    decimals: 0,
    sourceKind: 'derived',
    method: '#market-activity-v0',
    audiences: ['market'],
    grain: 'week',
    forms: ['countBars'],
    surfaces: ['S'],
    min: 1,
  },
  'ref.list_rate': {
    id: 'ref.list_rate',
    source: 'register.instrument_list_rate',
    unit: 'instrumentRateUnit',
    decimals: 'decimalsFor',
    sourceKind: 'list → posted, derived → derived, [EST] → estimate',
    method: '#corridor',
    audiences: ['tenant'],
    grain: 'step',
    forms: ['stepAfter'],
    surfaces: ['S'],
    min: 1,
  },
}

/** The catalogue in id order. */
export const CATALOGUE: readonly CatalogueEntry[] = SERIES_IDS.map((id) => SERIES[id])

export function seriesEntry(id: SeriesId): CatalogueEntry {
  return SERIES[id]
}
