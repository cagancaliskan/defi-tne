/* The closing's clock (lib/landing/closing-clock.ts; the landing rebuild, part 5d, 17 Oct 2026, lane L5D-CLOSE). The
   founder, of the 220svh track that scrubbed the chart into the mark: "that morph into the T&E logo from candle graph is
   requiring too much scroll, it can be a one time only animation which happens automatically maybe". So the event is a
   pure function of the time since the stage was reached. Pinned here:
     · before REVEAL_START (300 ms) nothing is drawn; the hero's reveal (24 ms apart, 160 ms each) runs from there and is
       done at REVEAL_START + revealDuration(n);
     · the chart holds HOLD_MS (700 ms), then the flight: p = 0.30 at flightStart(n), 0.85 at its end (FLIGHT_MS,
       1 600 ms later), the phase `mark` after it (p = 1);
     · monotone in time; the whole event under 5 s for sixty candles; not begun (negative, NaN) is the empty field;
       Infinity (reduced motion) is the finished mark;
     · fed to mark-geometry.ts flyerAt, a frame of the clock is a frame of part 5b's choreography: every candle a
       column of the mark once the phase is `mark`, none moved while it is `field`. */
import { describe, expect, it } from 'vitest'

import { HERO_SERIES_CODE, sampleSeries } from '@/components/landing/hero-tiles/sample-data'
import { dec } from '@/domain/decimal'
import { candleAt, GROW_MS, revealDuration, revealProgress, STAGGER_MS } from '@/lib/landing/chart-geometry'
import { clockEnd, FLIGHT_MS, flightStart, HOLD_MS, phaseAt, REVEAL_START } from '@/lib/landing/closing-clock'
import { closingField, flyerAt, FORM_FROM, FORM_TO } from '@/lib/landing/mark-geometry'

const VALUES = sampleSeries(HERO_SERIES_CODE).history.map((p) => dec(p.value).toNumber())

describe('the closing\'s clock: reveal, hold, flight, mark — once', () => {
  it('the constants: the reveal at 300 ms, a 700 ms hold, a 1.6 s flight; the hero\'s reveal steps', () => {
    expect([REVEAL_START, HOLD_MS, FLIGHT_MS]).toEqual([300, 700, 1600])
    expect([STAGGER_MS, GROW_MS]).toEqual([24, 160])
    expect(revealDuration(60)).toBe(59 * 24 + 160)
    expect(flightStart(60)).toBe(300 + 1576 + 700)
    expect(clockEnd(60)).toBe(2576 + 1600)
    expect(flightStart(30)).toBe(300 + 856 + 700)
  })

  it('not begun is the empty field: no reveal, p 0', () => {
    for (const t of [-1, -1000, Number.NaN]) expect(phaseAt(t, 60)).toEqual({ reveal: -1, p: 0, phase: 'field' })
  })

  it('before REVEAL_START nothing is drawn; then the hero\'s reveal, candle by candle; done at REVEAL_START + revealDuration(n)', () => {
    for (const t of [0, 100, 299, 300]) {
      const at = phaseAt(t, 60)
      expect(at.phase).toBe('field')
      expect(at.p).toBe(0)
      for (let i = 0; i < 60; i++) expect(revealProgress(i, at.reveal), `${t} ms, candle ${i}`).toBeNull()
    }
    const mid = phaseAt(REVEAL_START + 24 * 10 + 80, 60)
    expect(mid.reveal).toBe(24 * 10 + 80)
    expect(revealProgress(0, mid.reveal)).toBe(1)
    expect(revealProgress(10, mid.reveal)).toBeGreaterThan(0)
    expect(revealProgress(10, mid.reveal)).toBeLessThan(1)
    expect(revealProgress(20, mid.reveal), 'the right part not yet').toBeNull()
    const done = REVEAL_START + revealDuration(60)
    expect(phaseAt(done - 1, 60).reveal).toBe(done - 1 - REVEAL_START)
    expect(phaseAt(done, 60).reveal).toBe(Number.POSITIVE_INFINITY)
    for (let i = 0; i < 60; i++) expect(revealProgress(i, phaseAt(done, 60).reveal)).toBe(1)
  })

  it('the hold: the chart stands, p 0, until flightStart', () => {
    const from = flightStart(60)
    for (const t of [REVEAL_START + revealDuration(60), from - 350, from - 1]) expect(phaseAt(t, 60)).toEqual({ reveal: Number.POSITIVE_INFINITY, p: 0, phase: 'field' })
  })

  it('the flight: p = 0.30 at flightStart, 0.85 at its end, linear between; the mark after, p 1', () => {
    const from = flightStart(60)
    expect(phaseAt(from, 60)).toEqual({ reveal: Number.POSITIVE_INFINITY, p: FORM_FROM, phase: 'forming' })
    expect(phaseAt(from + FLIGHT_MS / 2, 60).p).toBeCloseTo((FORM_FROM + FORM_TO) / 2, 12)
    expect(phaseAt(from + FLIGHT_MS, 60).p).toBeCloseTo(FORM_TO, 12)
    expect(phaseAt(from + FLIGHT_MS + 1, 60)).toEqual({ reveal: Number.POSITIVE_INFINITY, p: 1, phase: 'mark' })
    expect(phaseAt(Number.POSITIVE_INFINITY, 60), 'reduced motion: the finished mark at once').toEqual({ reveal: Number.POSITIVE_INFINITY, p: 1, phase: 'mark' })
  })

  it('monotone in time, phases in order, the whole event under 5 s for sixty candles', () => {
    for (const n of [60, 30]) {
      let p = -1
      let rank = -1
      const ranks = { field: 0, forming: 1, mark: 2 }
      for (let t = -100; t <= 6000; t += 5) {
        const at = phaseAt(t, n)
        expect(at.p, `${n}: ${t} ms`).toBeGreaterThanOrEqual(p)
        expect(ranks[at.phase], `${n}: ${t} ms`).toBeGreaterThanOrEqual(rank)
        p = at.p
        rank = ranks[at.phase]
      }
    }
    expect(clockEnd(60)).toBeLessThan(5000)
    expect(phaseAt(5000, 60).phase).toBe('mark')
  })

  it('fed to flyerAt: the field never moves before the flight; every candle is its column once the phase is mark', () => {
    const f = closingField({ values: VALUES, width: 1440, height: 450 })
    const n = f.flyers.length
    const doji = f.geo.dojiHeight
    const hold = phaseAt(flightStart(n) - 1, n)
    for (const x of f.flyers) expect(flyerAt(x, hold.p, revealProgress(x.index, hold.reveal), doji).body, 'held: the hero\'s finished candle').toEqual(candleAt(x.candle, 1, doji).body)
    const end = phaseAt(clockEnd(n) + 1, n)
    for (const x of f.flyers) expect(flyerAt(x, end.p, revealProgress(x.index, end.reveal), doji)).toEqual({ wick: null, body: x.end, mix: 1 })
    const landed = phaseAt(clockEnd(n), n)
    for (const x of f.flyers) expect(flyerAt(x, landed.p, revealProgress(x.index, landed.reveal), doji).mix, 'every candle has landed by p 0.85').toBe(1)
  })
})
