/* domain/indicators — the Technical chart's calculated indicators (charts spec §3.3.6, §3.4.2).

   Pure: decimal.js through domain/decimal, no clock, no I/O, no JavaScript number on a value
   path. A value enters as the decimal string the payload delivered and leaves as a decimal
   string; the chart turns it into a pixel only at the edge, through `plotY` (lib/fmt/plot.ts).

   WHAT IS HERE: the vocabulary every other lane codes against — the six kinds, their
   parameters, defaults and bounds, `clampParams`, `warmUp` and `labelOf` (lane K0) — and the
   six maths bodies (lane C), pinned to the golden vectors of spec Appendix B at 10 dp
   (`tests/golden/indicators/indicators.test.ts`, mirrored in vitest by
   tests/unit/charts/indicators-golden.test.ts; the reference is
   tests/golden/indicators/reference.py, Python `decimal` at precision 40).

   THE RULES THE BODIES MUST KEEP (spec §3.3.6 "Rules", Research 3 R18):
     · `null` in the OUTPUT = not defined yet (warm-up) or undefined (flat RSI, a ROC over a base ≤ 0).
     · `null` in the INPUT = a reset: a methodology change or a suspended/de-listed span. Every
       indicator restarts after it, exactly as at index 0 (Appendix B: SMA(3) with a null at 5
       restarts with its first value at 8).
     · Bollinger uses the POPULATION standard deviation; EMA is seeded with SMA(n), α = 2/(n+1);
       RSI is Wilder's, first value at index n, avgGain = avgLoss = 0 → null.
     · A label is generated from the SAME params object the maths receives (`labelOf`), so a
       legend reading "200" over a line computed with 45 cannot be built. */
import { dec, Decimal } from '@/domain/decimal'

// ── vocabulary ────────────────────────────────────────────────────────────────────────────

/** The six of v1 (spec §3.3.6) and the seven of C-M3 ("all on closes only"): weighted MA,
 *  Donchian channel on closes, standard deviation, volatility of changes, linear-regression
 *  channel, correlation with a compared series, drawdown from peak. */
export const INDICATOR_KINDS = ['sma', 'ema', 'bb', 'rsi', 'macd', 'roc', 'wma', 'donchian', 'stdev', 'hv', 'linreg', 'corr', 'drawdown'] as const
export type IndicatorKind = (typeof INDICATOR_KINDS)[number]

/** The displayed interval an indicator is computed on. Nothing below Day: one value is
 *  published per series per day. */
export const INTERVALS = ['day', 'week', 'month'] as const
export type Interval = (typeof INTERVALS)[number]

/** Parameters per kind. Lengths are whole bars of the displayed interval; the Bollinger width
 *  is a decimal STRING (it multiplies a decimal σ) in steps of 0.5. */
export type ParamsOf = {
  sma: { length: number }
  ema: { length: number }
  bb: { length: number; width: string }
  rsi: { length: number }
  macd: { fast: number; slow: number; signal: number }
  roc: { length: number }
  wma: { length: number }
  donchian: { length: number }
  stdev: { length: number }
  hv: { length: number }
  linreg: { length: number; width: string }
  corr: { length: number }
  /** No parameter: the peak is the highest close since the last reset. */
  drawdown: Record<string, never>
}
export type IndicatorParams = ParamsOf[IndicatorKind]

/** A kind with its own parameters: the unit the URL (`ind=`), a saved set and a layout carry. */
export type IndicatorRef = { [K in IndicatorKind]: { kind: K; params: ParamsOf[K] } }[IndicatorKind]

/** Where a kind draws: on the price pane (counts toward the 3 price additions) or in its own
 *  pane (counts toward the 3 extra panes). Spec §3.3.4. */
export type IndicatorPane = 'price' | 'own'

type IntBound = { readonly min: number; readonly max: number }
type WidthBound = { readonly min: string; readonly max: string; readonly step: string }
type Bounds = {
  sma: { length: IntBound }
  ema: { length: IntBound }
  bb: { length: IntBound; width: { readonly min: string; readonly max: string; readonly step: string } }
  rsi: { length: IntBound }
  macd: { fast: IntBound; slow: IntBound; signal: IntBound }
  roc: { length: IntBound }
  wma: { length: IntBound }
  donchian: { length: IntBound }
  stdev: { length: IntBound }
  hv: { length: IntBound }
  linreg: { length: IntBound; width: WidthBound }
  corr: { length: IntBound }
  drawdown: Record<string, never>
}

/** Spec §3.3.6's table as data: pane, defaults and bounds. MACD's bounds are not in the spec's
 *  table; they reuse the moving averages' [2…200], with `fast < slow` enforced by `clampParams`. */
export const INDICATORS: { readonly [K in IndicatorKind]: { readonly pane: IndicatorPane; readonly defaults: Readonly<ParamsOf[K]>; readonly bounds: Bounds[K] } } = {
  sma: { pane: 'price', defaults: { length: 20 }, bounds: { length: { min: 2, max: 200 } } },
  ema: { pane: 'price', defaults: { length: 20 }, bounds: { length: { min: 2, max: 200 } } },
  bb: { pane: 'price', defaults: { length: 20, width: '2' }, bounds: { length: { min: 2, max: 200 }, width: { min: '0.5', max: '4', step: '0.5' } } },
  rsi: { pane: 'own', defaults: { length: 14 }, bounds: { length: { min: 2, max: 100 } } },
  macd: { pane: 'own', defaults: { fast: 12, slow: 26, signal: 9 }, bounds: { fast: { min: 2, max: 200 }, slow: { min: 2, max: 200 }, signal: { min: 2, max: 200 } } },
  roc: { pane: 'own', defaults: { length: 10 }, bounds: { length: { min: 1, max: 200 } } },
  wma: { pane: 'price', defaults: { length: 20 }, bounds: { length: { min: 2, max: 200 } } },
  donchian: { pane: 'price', defaults: { length: 20 }, bounds: { length: { min: 2, max: 200 } } },
  stdev: { pane: 'own', defaults: { length: 20 }, bounds: { length: { min: 2, max: 200 } } },
  hv: { pane: 'own', defaults: { length: 20 }, bounds: { length: { min: 2, max: 200 } } },
  linreg: { pane: 'price', defaults: { length: 50, width: '2' }, bounds: { length: { min: 2, max: 200 }, width: { min: '0.5', max: '4', step: '0.5' } } },
  corr: { pane: 'own', defaults: { length: 20 }, bounds: { length: { min: 3, max: 200 } } },
  drawdown: { pane: 'own', defaults: {}, bounds: {} },
}

/** The short code an end label and the URL use ("MA 20"). A code, like a ticker: never
 *  translated (CLAUDE.md rule 10). */
export const INDICATOR_CODES: { readonly [K in IndicatorKind]: string } = { sma: 'MA', ema: 'EMA', bb: 'BB', rsi: 'RSI', macd: 'MACD', roc: 'ROC', wma: 'WMA', donchian: 'DC', stdev: 'SD', hv: 'HV', linreg: 'LR', corr: 'CORR', drawdown: 'DD' }

/** The parameter names of each kind, in the order the URL writes them (`macd.12.26.9`). */
export const PARAM_ORDER: { readonly [K in IndicatorKind]: readonly (keyof ParamsOf[K])[] } = {
  sma: ['length'],
  ema: ['length'],
  bb: ['length', 'width'],
  rsi: ['length'],
  macd: ['fast', 'slow', 'signal'],
  roc: ['length'],
  wma: ['length'],
  donchian: ['length'],
  stdev: ['length'],
  hv: ['length'],
  linreg: ['length', 'width'],
  corr: ['length'],
  drawdown: [],
}

export function isIndicatorKind(v: unknown): v is IndicatorKind {
  return typeof v === 'string' && (INDICATOR_KINDS as readonly string[]).includes(v)
}

// ── clamping ──────────────────────────────────────────────────────────────────────────────

const WHOLE = /^\d{1,6}$/
const DECIMAL = /^\d{1,6}(?:\.\d{1,6})?$/

/** A whole number from the URL (`'20'`) or a number input (`20`); null when it is not one. */
function whole(v: number | string): number | null {
  if (typeof v === 'number') return Number.isInteger(v) ? v : null
  return WHOLE.test(v) ? parseInt(v, 10) : null
}

function clampInt(v: number, b: IntBound): number {
  return Math.min(Math.max(v, b.min), b.max)
}

/**
 * Parameters for `kind` from untrusted input: the URL's `ind=` tokens (strings) or the settings
 * popover (numbers). A missing parameter takes its default; a present one that is not a number of
 * the right shape makes the whole entry invalid (null); a number out of bounds is clamped to them
 * (spec §4.2 "params clamped"); the Bollinger width snaps to its 0.5 step. MACD with fast ≥ slow
 * after clamping is invalid, never silently swapped.
 */
export function clampParams<K extends IndicatorKind>(kind: K, raw: Readonly<Partial<Record<string, number | string>>>): ParamsOf[K] | null {
  const def = INDICATORS[kind].defaults as Record<string, number | string>
  const bounds = INDICATORS[kind].bounds as Record<string, IntBound | { min: string; max: string; step: string }>
  const out: Record<string, number | string> = {}
  for (const name of PARAM_ORDER[kind] as readonly string[]) {
    const given = raw[name]
    const b = bounds[name]!
    if ('step' in b) {
      const src = given === undefined ? String(def[name]) : given
      if (typeof src === 'string' && !DECIMAL.test(src)) return null
      if (typeof src === 'number' && !Number.isFinite(src)) return null
      const d = Decimal.min(Decimal.max(dec(src), dec(b.min)), dec(b.max))
      out[name] = d.toNearest(dec(b.step), Decimal.ROUND_HALF_UP).toString()
    } else {
      const n = given === undefined ? (def[name] as number) : whole(given)
      if (n === null) return null
      out[name] = clampInt(n, b)
    }
  }
  if (kind === 'macd' && !((out.fast as number) < (out.slow as number))) return null
  return out as ParamsOf[K]
}

/** True when `params` is exactly in bounds (what a stored layout must already be). */
export function paramsInBounds<K extends IndicatorKind>(kind: K, params: ParamsOf[K]): boolean {
  const again = clampParams(kind, params as unknown as Record<string, number | string>)
  if (again === null) return false
  return (PARAM_ORDER[kind] as readonly string[]).every((k) => (again as Record<string, unknown>)[k] === (params as Record<string, unknown>)[k])
}

// ── warm-up and labels ────────────────────────────────────────────────────────────────────

/**
 * Bars of the displayed interval an indicator needs before its first value (spec §3.3.6 table;
 * Appendix B at the defaults: SMA(20) 20, EMA(20) 20, BB(20,2) 20, RSI(14) 15, MACD(12,26,9) 34,
 * ROC(10) 11). The first defined output sits at index `warmUp − 1`.
 */
export function warmUp<K extends IndicatorKind>(kind: K, params: ParamsOf[K]): number {
  const r = { kind, params } as IndicatorRef
  switch (r.kind) {
    case 'sma':
    case 'ema':
    case 'bb':
    case 'wma':
    case 'donchian':
    case 'stdev':
    case 'linreg':
    case 'corr':
      return r.params.length
    case 'rsi':
    case 'roc':
    case 'hv':
      return r.params.length + 1
    case 'macd':
      return r.params.slow + r.params.signal - 1
    case 'drawdown':
      return 1
  }
}

/** Message keys, relative to the `charts` namespace (messages/{en,tr}/charts.json). */
export type PeriodKey = `ind.period.${'days' | 'daysOne' | 'weeks' | 'weeksOne' | 'months' | 'monthsOne'}`
export type UnitKey = `ind.unit.${'days' | 'weeks' | 'months'}`
export type IndicatorNameKey = `ind.${IndicatorKind}`
/** A count of bars with the key that names its unit: "20 published days", "1 week". */
export type Period = { key: PeriodKey; n: number }

type LabelCommon = {
  kind: IndicatorKind
  /** `ind.sma` … — the indicator's name. */
  name: IndicatorNameKey
  /** The end-label code ("MA"), never translated. */
  code: string
  /** Bars needed before the first value, and its words (`ind.needs`: "… · needs {period}"). */
  warmUp: number
  needs: Period
}

/** The legend's words and period, as message keys and raw values; the component formats the
 *  values through fmt-v0 (`count()`, `num()`) and composes them (lib/charts/labels.ts). */
export type LabelParts =
  | (LabelCommon & { template: 'ind.label'; period: Period })
  | (LabelCommon & { template: 'ind.labelBb'; period: Period; k: string })
  | (LabelCommon & { template: 'ind.labelMacd'; fast: number; slow: number; signal: number; unit: UnitKey })
  /** An indicator with no period (drawdown from peak): its name alone. */
  | (LabelCommon & { template: 'ind.labelPlain' })

const PLURAL: { readonly [I in Interval]: 'days' | 'weeks' | 'months' } = { day: 'days', week: 'weeks', month: 'months' }

/** "{n} published days" / "{n} published day" / "{n} weeks" … — the singular is its own key,
 *  because an ICU plural cannot select on a pre-formatted string (spec Appendix A). */
export function periodOf(interval: Interval, n: number): Period {
  const unit = PLURAL[interval]
  return { key: `ind.period.${n === 1 ? (`${unit}One` as const) : unit}` as PeriodKey, n }
}

/** The legend label of an indicator, generated from the same params the maths receives, with
 *  the period's unit always named ("20 published days", "20 weeks"; never a bare "20"). */
export function labelOf<K extends IndicatorKind>(kind: K, params: ParamsOf[K], interval: Interval): LabelParts {
  const r = { kind, params } as IndicatorRef
  const w = warmUp(kind, params)
  const common: LabelCommon = { kind, name: `ind.${kind}`, code: INDICATOR_CODES[kind], warmUp: w, needs: periodOf(interval, w) }
  switch (r.kind) {
    case 'bb':
    case 'linreg':
      return { ...common, template: 'ind.labelBb', period: periodOf(interval, r.params.length), k: r.params.width }
    case 'drawdown':
      return { ...common, template: 'ind.labelPlain' }
    case 'macd':
      return { ...common, template: 'ind.labelMacd', fast: r.params.fast, slow: r.params.slow, signal: r.params.signal, unit: `ind.unit.${PLURAL[interval]}` }
    default:
      return { ...common, template: 'ind.label', period: periodOf(interval, r.params.length) }
  }
}

// ── the maths (lane C) ────────────────────────────────────────────────────────────────

/** A null in the INPUT is a reset point (a methodology change, a suspended or de-listed span). */
export type Series = readonly (string | null)[]

/** A machine-precision decimal string (never exponent notation). The chart turns it into a
 *  pixel through `plotY` and into text through fmt-v0; it is never displayed as it stands. */
function str(d: Decimal): string {
  // lint-fmt-allow: machine-precision decimal string for the maths; display is fmt-v0's
  return d.toFixed()
}

function assertPeriod(name: string, n: number): void {
  if (!Number.isInteger(n) || n < 1) throw new RangeError(`domain/indicators: ${name} needs a whole period ≥ 1, got ${String(n)}`)
}

/** The maximal runs of defined inputs, as [start, end) index pairs. Every indicator is computed
 *  on each run on its own: a null is a reset, and the run after it starts exactly as index 0. */
function runsOf(xs: Series): [number, number][] {
  const out: [number, number][] = []
  let start = -1
  for (let i = 0; i <= xs.length; i++) {
    const defined = i < xs.length && xs[i] !== null
    if (defined && start < 0) start = i
    else if (!defined && start >= 0) {
      out.push([start, i])
      start = -1
    }
  }
  return out
}

/** Every input of a run as a Decimal, validated once (a malformed string throws, never plots). */
function decimals(xs: Series, [a, b]: [number, number]): Decimal[] {
  const out: Decimal[] = []
  for (let i = a; i < b; i++) out.push(dec(xs[i]!))
  return out
}

/** Simple moving average of the last n defined inputs; null until n are in since the last reset. */
export function sma(xs: Series, n: number): (string | null)[] {
  assertPeriod('sma', n)
  const out: (string | null)[] = new Array<string | null>(xs.length).fill(null)
  for (const run of runsOf(xs)) {
    const v = decimals(xs, run)
    let sum = new Decimal(0)
    for (let j = 0; j < v.length; j++) {
      sum = sum.plus(v[j]!)
      if (j >= n) sum = sum.minus(v[j - n]!)
      if (j >= n - 1) out[run[0] + j] = str(sum.div(n))
    }
  }
  return out
}

/** EMA over one run's decimals: seeded with SMA(n) at index n − 1, then α·x + (1 − α)·prev with
 *  α = 2/(n+1). Null (undefined) before the seed. */
function emaRun(v: readonly Decimal[], n: number): (Decimal | null)[] {
  const out: (Decimal | null)[] = new Array<Decimal | null>(v.length).fill(null)
  if (v.length < n) return out
  const alpha = new Decimal(2).div(n + 1)
  const keep = new Decimal(1).minus(alpha)
  let seed = new Decimal(0)
  for (let j = 0; j < n; j++) seed = seed.plus(v[j]!)
  let prev = seed.div(n)
  out[n - 1] = prev
  for (let j = n; j < v.length; j++) {
    prev = alpha.times(v[j]!).plus(keep.times(prev))
    out[j] = prev
  }
  return out
}

/** Exponential moving average, seeded with SMA(n), α = 2/(n+1). */
export function ema(xs: Series, n: number): (string | null)[] {
  assertPeriod('ema', n)
  const out: (string | null)[] = new Array<string | null>(xs.length).fill(null)
  for (const run of runsOf(xs)) {
    emaRun(decimals(xs, run), n).forEach((d, j) => {
      if (d !== null) out[run[0] + j] = str(d)
    })
  }
  return out
}

/** Bollinger bands: SMA(n) ± k·σ, σ the POPULATION standard deviation of the same n inputs. */
export function bollinger(xs: Series, n: number, k: string): { upper: string | null; mid: string | null; lower: string | null }[] {
  assertPeriod('bollinger', n)
  const width = dec(k)
  if (width.isNegative()) throw new RangeError(`domain/indicators: bollinger width must be ≥ 0, got ${k}`)
  const out = Array.from({ length: xs.length }, () => ({ upper: null as string | null, mid: null as string | null, lower: null as string | null }))
  for (const run of runsOf(xs)) {
    const v = decimals(xs, run)
    for (let j = n - 1; j < v.length; j++) {
      let sum = new Decimal(0)
      for (let q = j - n + 1; q <= j; q++) sum = sum.plus(v[q]!)
      const mid = sum.div(n)
      let sq = new Decimal(0)
      for (let q = j - n + 1; q <= j; q++) sq = sq.plus(v[q]!.minus(mid).pow(2))
      const band = width.times(sq.div(n).sqrt())
      out[run[0] + j] = { upper: str(mid.plus(band)), mid: str(mid), lower: str(mid.minus(band)) }
    }
  }
  return out
}

/** Wilder's RSI; first value at index n; avgGain = avgLoss = 0 → null (undefined, not 50). */
export function rsi(xs: Series, n: number): (string | null)[] {
  assertPeriod('rsi', n)
  const out: (string | null)[] = new Array<string | null>(xs.length).fill(null)
  const hundred = new Decimal(100)
  const value = (g: Decimal, l: Decimal): string | null => {
    if (l.isZero()) return g.isZero() ? null : str(hundred)
    return str(hundred.minus(hundred.div(g.div(l).plus(1))))
  }
  for (const run of runsOf(xs)) {
    const v = decimals(xs, run)
    if (v.length <= n) continue
    let gain = new Decimal(0)
    let loss = new Decimal(0)
    for (let j = 1; j <= n; j++) {
      const c = v[j]!.minus(v[j - 1]!)
      if (c.isPositive()) gain = gain.plus(c)
      else loss = loss.plus(c.negated())
    }
    gain = gain.div(n)
    loss = loss.div(n)
    out[run[0] + n] = value(gain, loss)
    for (let j = n + 1; j < v.length; j++) {
      const c = v[j]!.minus(v[j - 1]!)
      const up = c.isPositive() ? c : new Decimal(0)
      const down = c.isNegative() ? c.negated() : new Decimal(0)
      gain = gain.times(n - 1).plus(up).div(n)
      loss = loss.times(n - 1).plus(down).div(n)
      out[run[0] + j] = value(gain, loss)
    }
  }
  return out
}

/** MACD line = EMA(fast) − EMA(slow); signal = EMA(signal) of the line; histogram = line − signal. */
export function macd(xs: Series, fast: number, slow: number, signal: number): { macd: string | null; signal: string | null; hist: string | null }[] {
  assertPeriod('macd fast', fast)
  assertPeriod('macd slow', slow)
  assertPeriod('macd signal', signal)
  const out = Array.from({ length: xs.length }, () => ({ macd: null as string | null, signal: null as string | null, hist: null as string | null }))
  for (const run of runsOf(xs)) {
    const v = decimals(xs, run)
    const f = emaRun(v, fast)
    const s = emaRun(v, slow)
    const line = v.map((_, j) => (f[j] !== null && s[j] !== null ? f[j]!.minus(s[j]!) : null))
    // The signal is an EMA of the line from its first defined value; the line's own warm-up
    // is not a reset, so the EMA runs over the defined tail.
    const first = line.findIndex((d) => d !== null)
    const sig: (Decimal | null)[] = new Array<Decimal | null>(v.length).fill(null)
    if (first >= 0) emaRun(line.slice(first) as Decimal[], signal).forEach((d, q) => (sig[first + q] = d))
    for (let j = 0; j < v.length; j++) {
      const m = line[j] ?? null
      const g = sig[j] ?? null
      out[run[0] + j] = { macd: m === null ? null : str(m), signal: g === null ? null : str(g), hist: m !== null && g !== null ? str(m.minus(g)) : null }
    }
  }
  return out
}

/** Rate of change: (x_t / x_{t−n} − 1) × 100; null when x_{t−n} ≤ 0 — a % of a non-positive
 *  base does not exist (a rise from −2 to −1 would print −50 %), the rule every other percentage
 *  here follows (spec §2.6). */
export function roc(xs: Series, n: number): (string | null)[] {
  assertPeriod('roc', n)
  const out: (string | null)[] = new Array<string | null>(xs.length).fill(null)
  for (const run of runsOf(xs)) {
    const v = decimals(xs, run)
    for (let j = n; j < v.length; j++) {
      const was = v[j - n]!
      if (was.gt(0)) out[run[0] + j] = str(v[j]!.div(was).minus(1).times(100))
    }
  }
  return out
}

// ── C-M3: more on closes ──────────────────────────────────────────────────────────────────

/** Weighted moving average: the last n inputs weighted 1…n (the latest heaviest), over Σw. */
export function wma(xs: Series, n: number): (string | null)[] {
  assertPeriod('wma', n)
  const out: (string | null)[] = new Array<string | null>(xs.length).fill(null)
  const total = new Decimal(n * (n + 1)).div(2)
  for (const run of runsOf(xs)) {
    const v = decimals(xs, run)
    for (let j = n - 1; j < v.length; j++) {
      let sum = new Decimal(0)
      for (let q = 0; q < n; q++) sum = sum.plus(v[j - n + 1 + q]!.times(q + 1))
      out[run[0] + j] = str(sum.div(total))
    }
  }
  return out
}

/** Donchian channel ON CLOSES: the highest and lowest of the last n inputs and their midpoint.
 *  (The classic channel uses intraday highs and lows; one value is published per day, so the
 *  channel is of the published values themselves.) */
export function donchian(xs: Series, n: number): { upper: string | null; mid: string | null; lower: string | null }[] {
  assertPeriod('donchian', n)
  const out = Array.from({ length: xs.length }, () => ({ upper: null as string | null, mid: null as string | null, lower: null as string | null }))
  for (const run of runsOf(xs)) {
    const v = decimals(xs, run)
    for (let j = n - 1; j < v.length; j++) {
      let hi = v[j - n + 1]!
      let lo = hi
      for (let q = j - n + 2; q <= j; q++) {
        if (v[q]!.gt(hi)) hi = v[q]!
        if (v[q]!.lt(lo)) lo = v[q]!
      }
      out[run[0] + j] = { upper: str(hi), mid: str(hi.plus(lo).div(2)), lower: str(lo) }
    }
  }
  return out
}

/** The POPULATION standard deviation of a window (Bollinger's σ). */
function sigma(w: readonly Decimal[]): Decimal {
  let sum = new Decimal(0)
  for (const x of w) sum = sum.plus(x)
  const mean = sum.div(w.length)
  let sq = new Decimal(0)
  for (const x of w) sq = sq.plus(x.minus(mean).pow(2))
  return sq.div(w.length).sqrt()
}

/** Standard deviation of the last n inputs (population σ, as Bollinger's), in their unit. */
export function stdev(xs: Series, n: number): (string | null)[] {
  assertPeriod('stdev', n)
  const out: (string | null)[] = new Array<string | null>(xs.length).fill(null)
  for (const run of runsOf(xs)) {
    const v = decimals(xs, run)
    for (let j = n - 1; j < v.length; j++) out[run[0] + j] = str(sigma(v.slice(j - n + 1, j + 1)))
  }
  return out
}

/** Volatility of changes: the population σ of the last n bar-to-bar changes in % —
 *  (x_t / x_{t−1} − 1) × 100 — NOT annualised (a year of published days is not a fixed count).
 *  A change from a value ≤ 0 does not exist, and resets the window after it. */
export function hv(xs: Series, n: number): (string | null)[] {
  assertPeriod('hv', n)
  const out: (string | null)[] = new Array<string | null>(xs.length).fill(null)
  for (const run of runsOf(xs)) {
    const v = decimals(xs, run)
    let changes: Decimal[] = []
    for (let j = 1; j < v.length; j++) {
      if (!v[j - 1]!.gt(0)) {
        changes = []
        continue
      }
      changes.push(v[j]!.div(v[j - 1]!).minus(1).times(100))
      if (changes.length > n) changes.shift()
      if (changes.length === n) out[run[0] + j] = str(sigma(changes))
    }
  }
  return out
}

/** Linear-regression channel: the least-squares line through the last n inputs (x = 0…n−1),
 *  valued at the latest (the "regression curve"), ± k × the population σ of the residuals. */
export function linreg(xs: Series, n: number, k: string): { upper: string | null; mid: string | null; lower: string | null }[] {
  assertPeriod('linreg', n)
  const width = dec(k)
  if (width.isNegative()) throw new RangeError(`domain/indicators: linreg width must be ≥ 0, got ${k}`)
  const out = Array.from({ length: xs.length }, () => ({ upper: null as string | null, mid: null as string | null, lower: null as string | null }))
  if (n < 2) return out
  const xbar = new Decimal(n - 1).div(2)
  let sxx = new Decimal(0)
  for (let q = 0; q < n; q++) sxx = sxx.plus(new Decimal(q).minus(xbar).pow(2))
  for (const run of runsOf(xs)) {
    const v = decimals(xs, run)
    for (let j = n - 1; j < v.length; j++) {
      const w = v.slice(j - n + 1, j + 1)
      let sum = new Decimal(0)
      for (const y of w) sum = sum.plus(y)
      const ybar = sum.div(n)
      let sxy = new Decimal(0)
      w.forEach((y, q) => (sxy = sxy.plus(new Decimal(q).minus(xbar).times(y.minus(ybar)))))
      const slope = sxy.div(sxx)
      const icpt = ybar.minus(slope.times(xbar))
      let rss = new Decimal(0)
      w.forEach((y, q) => (rss = rss.plus(y.minus(icpt.plus(slope.times(q))).pow(2))))
      const mid = icpt.plus(slope.times(n - 1))
      const band = width.times(rss.div(n).sqrt())
      out[run[0] + j] = { upper: str(mid.plus(band)), mid: str(mid), lower: str(mid.minus(band)) }
    }
  }
  return out
}

/** Pearson correlation of the last n PAIRS (x_t, y_t): the caller aligns the two series on the
 *  days (or buckets) both published, and a null in either is a reset. Null when either side is
 *  flat in the window (the coefficient does not exist). */
export function correlation(xs: Series, ys: Series, n: number): (string | null)[] {
  assertPeriod('correlation', n)
  if (xs.length !== ys.length) throw new RangeError('domain/indicators: correlation needs aligned series')
  const both: (string | null)[] = xs.map((x, i) => (x === null || ys[i] === null ? null : x))
  const out: (string | null)[] = new Array<string | null>(xs.length).fill(null)
  for (const [a, b] of runsOf(both)) {
    const vx = decimals(xs, [a, b])
    const vy = decimals(ys, [a, b])
    for (let j = n - 1; j < vx.length; j++) {
      let sx = new Decimal(0)
      let sy = new Decimal(0)
      for (let q = j - n + 1; q <= j; q++) {
        sx = sx.plus(vx[q]!)
        sy = sy.plus(vy[q]!)
      }
      const mx = sx.div(n)
      const my = sy.div(n)
      let cxy = new Decimal(0)
      let cxx = new Decimal(0)
      let cyy = new Decimal(0)
      for (let q = j - n + 1; q <= j; q++) {
        const dx = vx[q]!.minus(mx)
        const dy = vy[q]!.minus(my)
        cxy = cxy.plus(dx.times(dy))
        cxx = cxx.plus(dx.pow(2))
        cyy = cyy.plus(dy.pow(2))
      }
      if (cxx.isZero() || cyy.isZero()) continue
      out[a + j] = str(cxy.div(cxx.times(cyy).sqrt()))
    }
  }
  return out
}

/** Drawdown from peak: (x / the highest input since the last reset − 1) × 100, ≤ 0. Null while
 *  the peak is ≤ 0 (a % of a non-positive peak does not exist). */
export function drawdown(xs: Series): (string | null)[] {
  const out: (string | null)[] = new Array<string | null>(xs.length).fill(null)
  for (const run of runsOf(xs)) {
    const v = decimals(xs, run)
    let peak = v[0]!
    v.forEach((x, j) => {
      if (x.gt(peak)) peak = x
      if (peak.gt(0)) out[run[0] + j] = str(x.div(peak).minus(1).times(100))
    })
  }
  return out
}
