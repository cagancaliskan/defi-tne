/* The golden checks for domain/indicators.ts, written once and run by two runners: node:test
   (tests/golden/indicators/indicators.test.ts, the `pnpm test:golden` family, EN and TR) and
   vitest (tests/unit/charts/indicators-golden.test.ts). Each check returns its findings as
   strings; an empty list is a pass, so either runner asserts `toEqual([])` / `deepEqual([])`.

   What is pinned (spec §8.1): Appendix B exactly at 10 dp ROUND_HALF_EVEN; warm-up `null`;
   a `null` input resets every indicator (each restarting at its exact index); a flat RSI is
   `null`; a ROC over a zero or negative base is `null`; the warm-ups at the defaults; the label
   is generated from the params the maths receives, with the period's unit named. Not a *.test.ts file. */
import { Decimal, dec } from '@/domain/decimal'
import { INDICATORS, bollinger, correlation, donchian, drawdown, ema, hv, labelOf, linreg, macd, roc, rsi, sma, stdev, warmUp, wma } from '@/domain/indicators'
import * as V from './vectors'

/** A computed value at 10 dp, ROUND_HALF_EVEN, as Appendix B prints it (null stays null). */
function at10(v: string | null): string | null {
  // lint-fmt-allow: the golden comparison is at a fixed 10 dp, the vectors' own spelling
  return v === null ? null : dec(v).toDecimalPlaces(10, Decimal.ROUND_HALF_EVEN).toFixed(10)
}

function compare(name: string, got: readonly (string | null)[], want: readonly (string | null)[]): string[] {
  const out: string[] = []
  if (got.length !== want.length) return [`${name}: length ${got.length} ≠ ${want.length}`]
  got.forEach((g, i) => {
    const a = at10(g)
    if (a !== want[i]) out.push(`${name}[${i}]: ${String(a)} ≠ ${String(want[i])}`)
  })
  return out
}

export function appendixB(): string[] {
  const x = V.X
  const bb = bollinger(x, 3, '2')
  const m = macd(x, 2, 4, 2)
  return [
    ...compare('SMA(3)', sma(x, 3), V.SMA3),
    ...compare('EMA(3)', ema(x, 3), V.EMA3),
    ...compare('BB(3,2) upper', bb.map((b) => b.upper), V.BB3_UPPER),
    ...compare('BB(3,2) mid', bb.map((b) => b.mid), V.BB3_MID),
    ...compare('BB(3,2) lower', bb.map((b) => b.lower), V.BB3_LOWER),
    ...compare('RSI(3)', rsi(x, 3), V.RSI3),
    ...compare('MACD(2,4,2) line', m.map((r) => r.macd), V.MACD242_LINE),
    ...compare('MACD(2,4,2) signal', m.map((r) => r.signal), V.MACD242_SIGNAL),
    ...compare('MACD(2,4,2) hist', m.map((r) => r.hist), V.MACD242_HIST),
    ...compare('ROC(2)', roc(x, 2), V.ROC2),
  ]
}

export function alsoPinned(): string[] {
  const out: string[] = []
  // A flat series has no gain and no loss: RSI is undefined, not 50 and not 100.
  if (rsi(['5', '5', '5', '5', '5'], 3).some((v) => v !== null)) out.push('flat RSI(3) must be all null')
  // A null at index 5 resets everything: SMA(3) restarts with its first value at index 8.
  const reset: (string | null)[] = [...V.X]
  reset[5] = null
  const s = sma(reset, 3)
  const want = [null, null, '11.0000000000', '12.0000000000', '12.3333333333', null, null, null, '13.6666666667', '14.3333333333']
  out.push(...compare('SMA(3) with a reset at 5', s, want))
  // Each restarts exactly where its warm-up ends inside the fresh run (6…9): nothing is defined
  // from the reset to the restart, and something is defined AT it — so a regression that restarts
  // early (carrying the old run) or late (a warm-up off by one) fails here.
  for (const [name, row, restart] of [
    ['EMA(3)', ema(reset, 3), 8],
    ['BB(3,2)', bollinger(reset, 3, '2').map((b) => b.mid), 8],
    ['ROC(2)', roc(reset, 2), 8],
    ['RSI(3)', rsi(reset, 3), 9],
    ['MACD(2,4,2) line', macd(reset, 2, 4, 2).map((r) => r.macd), 9],
  ] as const) {
    for (let i = 5; i < restart; i++) if (row[i] !== null) out.push(`${name}: defined at ${i}, between the reset at 5 and the restart at ${restart}`)
    if (row[restart] === null) out.push(`${name}: not defined at ${restart}, where the fresh run's warm-up ends`)
  }
  // A zero or negative base gives no rate of change (spec §2.6: a % of a non-positive base does
  // not exist; −2 → −1 is a rise, and −50 % would say the opposite).
  const z = roc(['0', '1', '2'], 1)
  if (z[1] !== null) out.push('ROC over a zero base must be null')
  if (at10(z[2] ?? null) !== '100.0000000000') out.push('ROC(1) of 1 → 2 must be 100')
  const neg = roc(['-2', '-1', '2', '3'], 1)
  if (neg[1] !== null) out.push(`ROC(1) of −2 → −1 must be null, not ${String(neg[1])}`)
  if (neg[2] !== null) out.push(`ROC(1) of −1 → 2 must be null, not ${String(neg[2])}`)
  if (at10(neg[3] ?? null) !== '50.0000000000') out.push('ROC(1) of 2 → 3 must be 50')
  // Warm-ups at the defaults (bars of the displayed interval).
  const w = Object.fromEntries((['sma', 'ema', 'bb', 'rsi', 'macd', 'roc'] as const).map((k) => [k, warmUp(k, INDICATORS[k].defaults as never)]))
  const expected = { sma: 20, ema: 20, bb: 20, rsi: 15, macd: 34, roc: 11 }
  for (const [k, v] of Object.entries(expected)) if (w[k] !== v) out.push(`warmUp(${k}) = ${String(w[k])}, not ${v}`)
  // The first defined output sits at warm-up − 1, for every kind, on a long enough run.
  const long = Array.from({ length: 60 }, (_, i) => String(100 + (i % 7)))
  const firstDefined = (row: readonly (string | null)[]) => row.findIndex((v) => v !== null)
  const checks: [string, number, number][] = [
    ['sma', firstDefined(sma(long, 20)), warmUp('sma', { length: 20 })],
    ['ema', firstDefined(ema(long, 20)), warmUp('ema', { length: 20 })],
    ['bb', firstDefined(bollinger(long, 20, '2').map((b) => b.mid)), warmUp('bb', { length: 20, width: '2' })],
    ['rsi', firstDefined(rsi(long, 14)), warmUp('rsi', { length: 14 })],
    ['macd', firstDefined(macd(long, 12, 26, 9).map((r) => r.signal)), warmUp('macd', { fast: 12, slow: 26, signal: 9 })],
    ['roc', firstDefined(roc(long, 10)), warmUp('roc', { length: 10 })],
  ]
  for (const [k, first, wu] of checks) if (first !== wu - 1) out.push(`${k}: first value at ${first}, warm-up says ${wu - 1}`)
  // The label is built from the same params and names the unit of the period.
  const l = labelOf('sma', { length: 20 }, 'week')
  if (l.template !== 'ind.label' || l.period.key !== 'ind.period.weeks' || l.period.n !== 20) out.push('labelOf(sma 20, week) must name 20 weeks')
  return out
}

export function chartSchool(): string[] {
  const got = rsi(V.CHARTSCHOOL_RSI14_CLOSES, 14)
  const out: string[] = []
  // lint-fmt-allow: the published column is printed at 2 dp
  const at2 = (v: string | null) => (v === null ? null : dec(v).toDecimalPlaces(2, Decimal.ROUND_HALF_EVEN).toFixed(2))
  if (got.slice(0, 14).some((v) => v !== null)) out.push('ChartSchool RSI(14): defined before the 15th close')
  got.slice(14).forEach((v, i) => {
    if (at2(v) !== V.CHARTSCHOOL_RSI14[i]) out.push(`ChartSchool RSI(14)[${i + 14}]: ${String(at2(v))} ≠ ${V.CHARTSCHOOL_RSI14[i]}`)
  })
  return out
}

/** C-M3 (lane C): weighted MA, Donchian on closes, standard deviation, volatility of changes,
 *  linear regression, correlation and drawdown against reference.py's second block; each resets
 *  at a null exactly as the six do; the warm-ups at the defaults. */
export function cm3(): string[] {
  const x = V.X
  const dc = donchian(x, 3)
  const lr = linreg(x, 4, '2')
  const out = [
    ...compare('WMA(3)', wma(x, 3), V.WMA3),
    ...compare('Donchian(3) upper', dc.map((r) => r.upper), V.DC3_UPPER),
    ...compare('Donchian(3) mid', dc.map((r) => r.mid), V.DC3_MID),
    ...compare('Donchian(3) lower', dc.map((r) => r.lower), V.DC3_LOWER),
    ...compare('SD(3)', stdev(x, 3), V.SD3),
    ...compare('HV(3)', hv(x, 3), V.HV3),
    ...compare('LR(4,2) upper', lr.map((r) => r.upper), V.LR4_UPPER),
    ...compare('LR(4,2) mid', lr.map((r) => r.mid), V.LR4_MID),
    ...compare('LR(4,2) lower', lr.map((r) => r.lower), V.LR4_LOWER),
    ...compare('CORR(4)', correlation(x, V.Y, 4), V.CORR4),
    ...compare('Drawdown', drawdown(x), V.DD),
  ]
  // A null at index 5 resets each: the first value after it comes n − 1 inputs later.
  const reset = [...x.slice(0, 5), null, ...x.slice(6)] as (string | null)[]
  const firstAfter = (row: readonly (string | null)[]) => row.findIndex((v, i) => i > 5 && v !== null)
  if (firstAfter(wma(reset, 3)) !== 8) out.push('WMA(3) reset: first value after the null is not at 8')
  if (firstAfter(stdev(reset, 3)) !== 8) out.push('SD(3) reset: first value after the null is not at 8')
  if (firstAfter(hv(reset, 3)) !== 9) out.push('HV(3) reset: first value after the null is not at 9')
  if (firstAfter(drawdown(reset)) !== 6) out.push('Drawdown reset: the peak does not restart after the null')
  if (drawdown(reset)[6] !== '0') out.push(`Drawdown reset: index 6 is ${String(drawdown(reset)[6])}, not 0`)
  // Flat: no correlation exists; a change from 0 does not exist.
  if (correlation(['1', '1', '1'], ['1', '2', '3'], 3).some((v) => v !== null)) out.push('CORR of a flat side is not null')
  if (hv(['1', '0', '2', '3'], 2).some((v) => v !== null)) out.push('HV across a 0 is not null')
  const w = Object.fromEntries((['wma', 'donchian', 'stdev', 'hv', 'linreg', 'corr', 'drawdown'] as const).map((k) => [k, warmUp(k, INDICATORS[k].defaults as never)]))
  const want = { wma: 20, donchian: 20, stdev: 20, hv: 21, linreg: 50, corr: 20, drawdown: 1 }
  if (JSON.stringify(w) !== JSON.stringify(want)) out.push(`C-M3 warm-ups ${JSON.stringify(w)} ≠ ${JSON.stringify(want)}`)
  const plainLabel = labelOf('drawdown', {}, 'week')
  if (plainLabel.template !== 'ind.labelPlain') out.push('Drawdown label is not the plain template')
  const lrLabel = labelOf('linreg', { length: 50, width: '2' }, 'week')
  if (lrLabel.template !== 'ind.labelBb' || lrLabel.k !== '2' || lrLabel.period.key !== 'ind.period.weeks') out.push('Linear regression label is not name · 50 weeks · width 2')
  return out
}
