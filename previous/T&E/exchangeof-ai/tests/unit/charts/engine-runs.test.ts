/* The engine's line plumbing that a browser check found wanting (spec §3.3.6, C13):

   · runWants — an indicator line or the list rate is one series per defined run (the engine
     joins across a whitespace point, so a single series would draw a line across a reset or a
     warm-up), plus an invisible CARRIER over the same defined values that holds the end label
     and the RSI's 30/70. A run with no point on screen loses its price lines and its fixed range
     in the engine; the carrier is on screen whenever any run is. It adds no value the runs do
     not hold, and it is never drawn.
   · stackYs — end labels in one pane keep 14 px apart in their natural order and inside the
     pane, so "MA 20" and "BB 20" never print on each other. */
import { describe, expect, it } from 'vitest'
import type { Time } from 'lightweight-charts'
import { breakWants, runWants, runs } from '@/components/charts/technical/engine/engine'
import { GAP, stackYs } from '@/components/charts/technical/engine/primitives/end-label'

const time = (i: number) => `2026-09-${String(i + 1).padStart(2, '0')}` as Time
const opts = { color: 'rgba(10,10,10,1)', lineWidth: 1 }

describe('runWants', () => {
  const values = [null, '1', '2', null, null, '5', '6', '7', null]

  it('splits the defined values into runs, one series each, joined across nothing', () => {
    const w = runWants('ind:sma1:value', values, 0, opts, time)
    expect(w.map((x) => x.key)).toEqual(['ind:sma1:value#0', 'ind:sma1:value#1'])
    expect(w[0]!.data).toEqual([
      { time: time(1), value: 1 },
      { time: time(2), value: 2 },
    ])
    expect(w[1]!.data).toHaveLength(3)
    // Nothing to follow the pan: no carrier.
    expect(w.every((x) => !x.endLabel && !x.thresholds)).toBe(true)
  })

  it('puts the end label and the thresholds on one invisible carrier over the same values', () => {
    const w = runWants('ind:rsi1:value', values, 1, opts, time, { text: 'RSI 14', color: opts.color }, [30, 70])
    const runs = w.filter((x) => !x.key.endsWith('~carrier'))
    const carrier = w.find((x) => x.key.endsWith('~carrier'))!
    expect(runs.every((x) => x.endLabel === undefined && x.thresholds === undefined)).toBe(true)
    expect(carrier.options).toMatchObject({ lineVisible: false, crosshairMarkerVisible: false, pointMarkersVisible: false, color: opts.color })
    expect(carrier.endLabel).toEqual({ text: 'RSI 14', color: opts.color })
    expect(carrier.thresholds).toEqual([30, 70])
    expect(carrier.pane).toBe(1)
    // Exactly the runs' points, in order: no value is added, carried or interpolated.
    expect(carrier.data).toEqual(runs.flatMap((r) => r.data))
  })

  it('draws nothing for a line still warming up', () => {
    expect(runWants('ind:sma1:value', [null, null], 0, opts, time, { text: 'MA 20', color: opts.color })).toEqual([])
  })
})

describe('a run also ends at a break, defined or not (C13)', () => {
  // Drawdown restarts at 0 on the first bar after a methodology change: no empty value falls
  // between its two runs, so only the bar's `brk` can stop the engine joining them.
  const dd = ['0', '-1', '-2', '0', '0', '-3', '-1', '0']
  const brk = [false, false, false, false, true, false, false, false]

  it('runs() splits at the break even where both sides are defined', () => {
    expect(runs(dd)).toEqual([[0, 8]])
    expect(runs(dd, brk)).toEqual([
      [0, 4],
      [4, 8],
    ])
    // A break on an empty bar still ends the run before it; the next run starts where values do.
    expect(runs(['1', '2', null, '4'], [false, false, true, false])).toEqual([
      [0, 2],
      [3, 4],
    ])
  })

  it('an indicator line is two series across a break, never one line over it', () => {
    const w = runWants('ind:dd1:value', dd, 1, opts, time, undefined, undefined, brk)
    expect(w.map((x) => x.key)).toEqual(['ind:dd1:value#0', 'ind:dd1:value#1'])
    expect(w[0]!.data).toHaveLength(4)
    expect(w[1]!.data).toHaveLength(4)
  })
})

describe('stackYs', () => {
  const p = (pane: number, y: number) => ({ pane, y })

  it('keeps labels GAP apart in their natural order', () => {
    const got = stackYs(
      [
        { l: 'ma', p: p(0, 100) },
        { l: 'bb', p: p(0, 104) },
        { l: 'ema', p: p(0, 40) },
      ],
      300,
    )
    expect(got.get('ema')).toBe(40)
    expect(got.get('ma')).toBe(100)
    expect(got.get('bb')).toBe(100 + GAP)
  })

  it('keeps them inside the pane at the bottom edge', () => {
    const got = stackYs(
      [
        { l: 'a', p: p(0, 196) },
        { l: 'b', p: p(0, 199) },
      ],
      200,
    )
    expect(got.get('b')).toBe(192)
    expect(got.get('a')).toBe(192 - GAP)
  })

  it('leaves labels that do not collide where their lines end', () => {
    const got = stackYs(
      [
        { l: 'a', p: p(0, 50) },
        { l: 'b', p: p(0, 120) },
      ],
      300,
    )
    expect([got.get('a'), got.get('b')]).toEqual([50, 120])
  })
})

describe('breakWants (a compared line, Spread, Ratio)', () => {
  it('joins across a day one series did not publish, and breaks only where a stored fact says so', () => {
    const values = ['1', null, '3', '4', null, '6']
    const brk = [false, false, false, true, false, false]
    const w = breakWants('cmp:B', values, brk, 0, opts, time)
    expect(w.map((x) => x.key)).toEqual(['cmp:B#0', 'cmp:B#1'])
    expect(w[0]!.data).toEqual([
      { time: time(0), value: 1 },
      { time: time(2), value: 3 },
    ])
    expect(w[1]!.data).toEqual([
      { time: time(3), value: 4 },
      { time: time(5), value: 6 },
    ])
  })

  it('an end label rides a carrier over the same values; nothing to draw, nothing added', () => {
    const w = breakWants('cmp:B', ['1', '2'], [false, false], 0, opts, time, { text: 'B', color: opts.color })
    expect(w.at(-1)).toMatchObject({ key: 'cmp:B~carrier', endLabel: { text: 'B' }, options: { lineVisible: false } })
    expect(breakWants('cmp:B', [null, null], [false, false], 0, opts, time, { text: 'B', color: opts.color })).toEqual([])
  })
})
