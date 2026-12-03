/* lib/charts/url.ts — the chart's shareable state lives in the URL (charts spec §4.2, C9).

     ?chart=simple|technical          absent → cookie te-chart → 'simple'; forced 'simple' without Technical
     &range=1m|3m|6m|ytd|1y|5y|all    absent → defaultRange(); a range with < 6 days → the default
     &iv=d|w|m                        absent → d
     &type=line|markers|step|candles|bars     candles/bars with iv=d → iv=w + notice
     &scale=auto|pct|indexed|log      log dropped when any loaded value ≤ 0
     &ind=sma.20,ema.50,bb.20.2,rsi.14,macd.12.26.9,roc.10   ≤ 6 entries, params clamped
     &cmp=CODE,CODE,CODE              ≤ 3; each re-checked against comparableFor() on the server
     &cmpMode=overlay|spread|ratio    spread/ratio dropped when units differ

   Two steps, both pure and client-safe:
     · `parseChartView` is SYNTAX: a bad value is dropped, a number is clamped, a list is capped.
       It never throws and needs no data. `parse(serialize(v)) ≡ v` for every view it returns.
     · `reconcileChartView` is SEMANTICS: the rules that need the data (which ranges hold 6 days,
       whether log is possible, which codes the viewer may compare, whether units agree) and the
       type/interval invariant, each with the notice the reader is shown.
   Nothing about the viewer and no drawing is ever in the URL. `seriesChartHref` is locale-less,
   for `Link` from @/i18n/navigation; every other writer passes it through `getPathname`. */
import { INDICATORS, PARAM_ORDER, clampParams, isIndicatorKind, type IndicatorKind, type IndicatorRef } from '@/domain/indicators'
import type { Currency, Unit } from '@/lib/fmt/fmt-v0'
import { BUCKET_TYPES, CHART_LIMITS, CHART_MODES, COMPARE_MODES, RANGES, SCALES, type ChartMode, type ChartType, type ChartView, type Interval, type Range } from './types'

export type { ChartView } from './types'
/** Declared in ./types (a constants-only module) so the client cookie writer can import it without
 *  the parser; re-exported here, where the spec names it. */
export { CHART_COOKIE } from './types'

/** The canonical parameter order (spec §4.2). */
export const CHART_PARAMS = ['chart', 'range', 'iv', 'type', 'scale', 'ind', 'cmp', 'cmpMode'] as const

export const DEFAULT_VIEW: Readonly<ChartView> = {
  chart: null,
  range: null,
  interval: 'day',
  type: 'line',
  scale: 'auto',
  indicators: [],
  compare: [],
  compareMode: 'overlay',
}

// Maps, not object literals: `?iv=constructor` must not find Object.prototype.
const IV = new Map<string, Interval>([['d', 'day'], ['w', 'week'], ['m', 'month']])
const IV_OUT: Record<Interval, string> = { day: 'd', week: 'w', month: 'm' }
const TYPE = new Map<string, ChartType>([['line', 'line'], ['markers', 'lineMarkers'], ['step', 'step'], ['hlc', 'hlcArea'], ['candles', 'candles'], ['bars', 'bars']])
const TYPE_OUT: Record<ChartType, string> = { line: 'line', lineMarkers: 'markers', step: 'step', hlcArea: 'hlc', candles: 'candles', bars: 'bars' }

/** A series code as the index stores them (`TE.openai_gc.us-east.D2.6-12`). No comma, no space. */
const CODE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/

const oneOf = <T extends string>(set: readonly T[], v: string | null): T | null => (v !== null && (set as readonly string[]).includes(v) ? (v as T) : null)

// ── indicators in the URL ─────────────────────────────────────────────────────────────────

/** `sma.20` · `bb.20.2.5` · `macd.12.26.9` · `drawdown` → a clamped IndicatorRef, or null. A missing
 *  parameter takes its default (`rsi` = `rsi.14`); a width keeps its own dot (`2.5`). */
export function parseIndicatorToken(token: string): IndicatorRef | null {
  const [kind, ...rest] = token.split('.')
  if (!isIndicatorKind(kind)) return null
  const names = PARAM_ORDER[kind] as readonly string[]
  // A decimal width (Bollinger, linear regression) keeps its own dot: `bb.20.2.5`.
  const width = kind === 'bb' || kind === 'linreg'
  if (rest.length > names.length + (width ? 1 : 0)) return null
  const raw: Record<string, string> = {}
  if (width) {
    if (rest[0] !== undefined) raw.length = rest[0]
    if (rest.length > 1) raw.width = rest.slice(1).join('.')
  } else {
    names.forEach((n, i) => {
      if (rest[i] !== undefined) raw[n] = rest[i]!
    })
  }
  if (Object.values(raw).some((v) => v === '')) return null
  const params = clampParams(kind, raw)
  return params === null ? null : ({ kind, params } as IndicatorRef)
}

/** The inverse of `parseIndicatorToken`, always with every parameter written out. */
export function indicatorToken(ref: IndicatorRef): string {
  const params = ref.params as Record<string, number | string>
  return [ref.kind, ...(PARAM_ORDER[ref.kind] as readonly string[]).map((n) => String(params[n]))].join('.')
}

const paneOf = (kind: IndicatorKind) => INDICATORS[kind].pane

/** Keeps the first entries that fit: no duplicate, ≤ `priceRoom` on the price pane, ≤ `paneRoom`
 *  in own panes, ≤ 6 in all. Says which limit dropped something. */
function capIndicators(refs: readonly IndicatorRef[], priceRoom: number = CHART_LIMITS.priceAdditions, paneRoom: number = CHART_LIMITS.extraPanes): { kept: IndicatorRef[]; overPrice: boolean; overPanes: boolean } {
  const kept: IndicatorRef[] = []
  const seen = new Set<string>()
  let price = 0
  let own = 0
  let overPrice = false
  let overPanes = false
  for (const r of refs) {
    const tok = indicatorToken(r)
    if (seen.has(tok)) continue
    const isPrice = paneOf(r.kind) === 'price'
    if (isPrice ? price >= priceRoom : own >= paneRoom) {
      if (isPrice) overPrice = true
      else overPanes = true
      continue
    }
    if (kept.length >= CHART_LIMITS.indicators) continue
    seen.add(tok)
    kept.push(r)
    if (isPrice) price++
    else own++
  }
  return { kept, overPrice, overPanes }
}

// ── parse and serialise ───────────────────────────────────────────────────────────────────

export type SearchParamsLike = URLSearchParams | Readonly<Record<string, string | readonly string[] | undefined>>

function param(sp: SearchParamsLike, key: string): string | null {
  if (sp instanceof URLSearchParams) return sp.get(key)
  const v = sp[key]
  if (v === undefined) return null
  return typeof v === 'string' ? v : (v[0] ?? null)
}

/** The URL → a view. Never throws: a bad parameter is dropped (its default applies), a number is
 *  clamped, a list is deduplicated and capped. Syntax only — see `reconcileChartView`. */
export function parseChartView(sp: SearchParamsLike): ChartView {
  const list = (key: string) => (param(sp, key) ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  const indicators = capIndicators(list('ind').map(parseIndicatorToken).filter((r): r is IndicatorRef => r !== null)).kept
  const compare: string[] = []
  for (const c of list('cmp')) if (CODE.test(c) && !compare.includes(c) && compare.length < CHART_LIMITS.compare) compare.push(c)
  return {
    chart: oneOf(CHART_MODES, param(sp, 'chart')),
    range: oneOf(RANGES, param(sp, 'range')),
    interval: IV.get(param(sp, 'iv') ?? '') ?? DEFAULT_VIEW.interval,
    type: TYPE.get(param(sp, 'type') ?? '') ?? DEFAULT_VIEW.type,
    scale: oneOf(SCALES, param(sp, 'scale')) ?? DEFAULT_VIEW.scale,
    indicators,
    compare,
    compareMode: oneOf(COMPARE_MODES, param(sp, 'cmpMode')) ?? DEFAULT_VIEW.compareMode,
  }
}

/** The view → its query string in the canonical order, defaults omitted ('' for the default view).
 *  `chart` is written whenever it is set, `simple` included: the mode link must carry it, or a
 *  remembered `te-chart=technical` would win on the bare URL. Commas are written bare. */
export function chartViewQuery(view: ChartView): string {
  const out: string[] = []
  const put = (k: (typeof CHART_PARAMS)[number], v: string) => out.push(`${k}=${v}`)
  if (view.chart !== null) put('chart', view.chart)
  if (view.range !== null) put('range', view.range)
  if (view.interval !== DEFAULT_VIEW.interval) put('iv', IV_OUT[view.interval])
  if (view.type !== DEFAULT_VIEW.type) put('type', TYPE_OUT[view.type])
  if (view.scale !== DEFAULT_VIEW.scale) put('scale', view.scale)
  if (view.indicators.length) put('ind', view.indicators.map(indicatorToken).join(','))
  if (view.compare.length) put('cmp', view.compare.map(encodeURIComponent).join(','))
  if (view.compareMode !== DEFAULT_VIEW.compareMode) put('cmpMode', view.compareMode)
  return out.join('&')
}

/** `base` (routes.series(code) or routes.index.series(id), locale-less) with the view's query. */
export function seriesChartHref(base: string, view: ChartView): string {
  const q = chartViewQuery(view)
  return q ? `${base}?${q}` : base
}

/** param > cookie > 'simple' (C15); always 'simple' when Technical is not available here. There is
 *  no seat input: the default is Simple for every reader. */
export function resolveChartMode(input: { param: ChartMode | string | null; cookie: string | null; technicalAvailable: boolean }): ChartMode {
  if (!input.technicalAvailable) return 'simple'
  return oneOf(CHART_MODES, input.param) ?? oneOf(CHART_MODES, input.cookie) ?? 'simple'
}

// ── reconcile against the data ────────────────────────────────────────────────────────────

/** A notice the workspace shows once, in its polite live region (keys in the `charts` namespace;
 *  the component fills `{date}` and `{n}`). */
export type ChartNotice = 'type.candlesNeedWeek' | 'type.areaNeedsWeek' | 'scale.pctNotice' | 'compare.needsSameUnit' | 'indicators.limit' | 'indicators.panesLimit'

export type ViewFacts = {
  /** The primary series' code: it can never be compared with itself. */
  primaryCode: string
  primaryUnit: Unit
  primaryCurrency: Currency | null
  /** `availableRanges(points, today)` of the primary. */
  ranges: readonly Range[]
  /** `allPositive` over every loaded point of the primary and the compared series. */
  logAllowed: boolean
  /** `comparableFor(viewer, primary)`: the only codes `cmp` may keep. */
  comparable: readonly { code: string; unit: Unit; currency: Currency | null }[]
}

/**
 * The spec's data rules, applied to a parsed view (§4.2, §3.3.4):
 *   · a range with fewer than 6 published days → null (the default)
 *   · candles or bars at Day → Week, notice `type.candlesNeedWeek`
 *   · log when a loaded value is ≤ 0 → auto (the option is not drawn, so no notice)
 *   · cmp → only comparable codes, never the primary itself, ≤ 3
 *   · a compared series in another unit or currency → the % scale (Auto and Log only; Indexed is
 *     already unit-free), notice `scale.pctNotice`
 *   · spread or ratio without a first compared series in the same unit and currency → overlay,
 *     notice `compare.needsSameUnit` when a compared series exists
 *   · the price pane holds ≤ 3 additions (compared series first), the extra panes ≤ 3 (a spread or
 *     ratio pane counts), notices `indicators.limit` / `indicators.panesLimit`
 */
export function reconcileChartView(view: ChartView, facts: ViewFacts): { view: ChartView; notices: ChartNotice[] } {
  const notices: ChartNotice[] = []
  const v: ChartView = { ...view, indicators: [...view.indicators], compare: [...view.compare] }

  if (v.range !== null && !facts.ranges.includes(v.range)) v.range = null

  if ((BUCKET_TYPES as readonly ChartType[]).includes(v.type) && v.interval === 'day') {
    v.interval = 'week'
    notices.push(v.type === 'hlcArea' ? 'type.areaNeedsWeek' : 'type.candlesNeedWeek')
  }

  const byCode = new Map(facts.comparable.map((c) => [c.code, c]))
  v.compare = v.compare.filter((c) => c !== facts.primaryCode && byCode.has(c)).slice(0, CHART_LIMITS.compare)
  const same = (c: string) => byCode.get(c)!.unit === facts.primaryUnit && byCode.get(c)!.currency === facts.primaryCurrency

  if (v.scale === 'log' && !facts.logAllowed) v.scale = 'auto'
  if (v.compare.some((c) => !same(c)) && (v.scale === 'auto' || v.scale === 'log')) {
    v.scale = 'pct'
    notices.push('scale.pctNotice')
  }

  if (v.compareMode !== 'overlay' && !(v.compare.length > 0 && same(v.compare[0]!))) {
    if (v.compare.length > 0) notices.push('compare.needsSameUnit')
    v.compareMode = 'overlay'
  }

  const panesTaken = v.compareMode === 'overlay' ? 0 : 1
  const capped = capIndicators(v.indicators, CHART_LIMITS.priceAdditions - v.compare.length, CHART_LIMITS.extraPanes - panesTaken)
  if (capped.overPrice) notices.push('indicators.limit')
  if (capped.overPanes) notices.push('indicators.panesLimit')
  v.indicators = capped.kept

  return { view: v, notices }
}
