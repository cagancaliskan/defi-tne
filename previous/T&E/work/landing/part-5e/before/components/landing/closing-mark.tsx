'use client'

/* <ClosingMark> — the closing's set piece: THE CHART YOU MET FIRST BECOMES THE MARK (the landing rebuild, part 5, 17 Oct
   2026, lane L5-CLOSE; REDRAWN in part 5b the same day, lane L5B-CLOSE; made ONE TIME-DRIVEN EVENT in part 5d, lane
   L5D-CLOSE). The founder, of part 5b/5c's scrubbed track: "that morph into the T&E logo from candle graph is requiring
   too much scroll, it can be a one time only animation which happens automatically maybe". So nothing here reads the
   scroll: when the stage is reached, ONE clock starts and drives the whole closing — the words light and rise, the
   hero's candlestick chart of the same closes grows stick by stick along the band at the stage's foot, holds, and
   gathers candle by candle into the Open mark standing CENTRED under the words; then the mark is still, forever. The
   geometry is lib/landing/mark-geometry.ts and the timeline lib/landing/closing-clock.ts (both pure, unit-tested; the
   candles are lib/landing/chart-geometry.ts's, the hero's); this file only watches, measures, resolves the inks and
   paints — a fillRect a wick, a fillRect a body.

     · ONE <canvas aria-hidden="true">, a decoration: no role, no chart attribute, no figure attribute, even though it
       draws candles (the landing's one chart is the hero's, which names the series; this one repeats it as a picture;
       e2e/fixtures/measure.ts counts `[role="img"]` and the chart attribute, never a bare canvas). Its wrapper is sized
       by the caller and carries `data-landing-closing-canvas`, `data-drawn` = the phase of the last frame painted
       (field · forming · mark) and `data-reveal` = seed · running · done (the hero chart's word), for the journeys;
       each is written only when it changes.
     · REACHED: an IntersectionObserver on the stage (`[data-landing-closing-stage]`) cut at REACH_LINE — the stage's
       top has passed the middle of the screen, i.e. half of a one-screen stage is on screen — or the stage lies wholly
       above the screen (a reload further down). Once; then the observer is gone.
     · t = 0 is the first animation frame after that (closing-clock.ts): the words block (`[data-landing-closing-words]`)
       and its <LitLetters> get `data-lit` — the h2's letters light from 0, the door rises at 600 ms and the waitlist
       line at 750 ms (app/globals.css, the closing's `.landing-rise` rules) — and ONE requestAnimationFrame loop paints
       phaseAt(elapsed, n): the reveal from 300 ms, the hold, the flight; it writes `--p` (four places, when it changes)
       and `data-landing-closing-phase` field · forming · mark on the section, and ENDS when the mark stands (4.2 s for
       sixty candles). `--p` is the clock's and only the clock's: the band's fade lifts on it (app/globals.css, the
       closing's `.landing-band-fade` rule, unchanged — on a tall band the mark's top bar lands inside the fade's height).
     · THE CLOCK is the frames' own time (the hero chart's idiom, index-chart.tsx: the first frame is t = 0), summed a
       frame at a time and never more than MAX_STEP_MS a frame. A hidden tab runs no frames, so a stage reached while
       hidden starts when the tab is shown, and an event under way when the tab is hidden goes on from where it was —
       never over unseen.
     · ONE TIME ONLY: the clock lives in a ref, so the effect running again (React's strict mode, a media query
       flipping) never replays it — mid-event it goes on, after it the mark is drawn at once. Leaving the closing and
       coming back keeps the mark; nothing reacts to the scroll.
     · `still` (reduced motion): the finished mark at once (p = 1, the reveal done), the words solid, no loop.
     · THE INKS are the hero chart's tokens (index-chart.tsx CHART_INKS: a rise `--up`, a fall `--landing-stage-4`, a doji
       `--landing-stage-3`, never `--down`; the end ink `--landing-stage-1`), read from the section's CSS variables once
       a measure (lib/ui/oklch.ts turns a token into rgba(); a production build may ship it as lab()) and mixed in RGB
       per candle in flight: once a run, never once a rect.
     · RESIZE: a ResizeObserver reads the wrapper's box; the canvas is that box at the device-pixel ratio, capped at 1.5
       (MARK_DPR_CAP, the hero chart's DPR_CAP), the field is computed again (the candle count follows the width, as the
       hero's does) and the current frame is painted at once. The clock keeps the candle count it started with, so a
       resize never moves the timeline back.

   Hand-written after a catalog search (docs/ui-rules.md §5, the part 5 and 5b records): the catalog's candlestick charts
   carry axes, grids and tooltips and none becomes our mark; the pieces are the house's own hero chart and its reveal.
   House code never imports `motion` (tests/perimeter/landing-truth.test.ts (c)). */
import { useEffect, useRef } from 'react'

import { CHART_INKS } from '@/components/landing/index-chart'
import { reached } from '@/components/landing/lit-on-view'
import { revealProgress, type Direction, type Rect } from '@/lib/landing/chart-geometry'
import { phaseAt, type ClockFrame } from '@/lib/landing/closing-clock'
import { closingField, flyerAt, MARK_DPR_CAP, mixInk, parseRgba, type ClosingField, type Rgba } from '@/lib/landing/mark-geometry'
import { oklchToRgba } from '@/lib/ui/oklch'
import { cn } from '@/lib/utils'

/** The stage is reached when its top passes this share of the screen from the top. */
export const REACH_LINE = 0.5
/** The observer's root margin: the screen with its bottom half cut off, so "intersecting" means "above the line". */
export const REACH_ROOT_MARGIN = `0px 0px -${Math.round((1 - REACH_LINE) * 100)}% 0px`
/** The attribute the phase is written to on the section (without `data-`). */
export const CLOSING_PHASE_ATTR = 'landing-closing-phase'

type Ink = { css: string; rgba: Rgba | null }
type Inks = { start: Record<Direction, Ink>; end: Ink }
type Reveal = 'seed' | 'running' | 'done'
/** The most the clock moves in one frame (ms): a longer gap — a hidden tab, a stalled main thread — is a pause. */
export const MAX_STEP_MS = 250

/** The clock, kept across the effect's runs: `reached` once the stage is; `elapsed` ms since t = 0 (−1 until the
 *  first frame); `last` the previous frame's time; `n` the candle count it runs for; `ended` once the mark stands. */
type Clock = { reached: boolean; elapsed: number; last: number; n: number; ended: boolean }

/** The hero chart's tokens on `el`, as paint. */
function resolveInks(el: Element): Inks {
  const css = getComputedStyle(el)
  const read = (name: string): Ink => {
    const value = oklchToRgba(css.getPropertyValue(name))
    return { css: value, rgba: parseRgba(value) }
  }
  return { start: { up: read(CHART_INKS.up), down: read(CHART_INKS.down), flat: read(CHART_INKS.flat) }, end: read(CHART_INKS.ink) }
}

/** A candle's paint at `mix` (0 … 1) from its own ink to the end ink. */
function paintOf(from: Ink, to: Ink, mix: number): string {
  if (mix <= 0) return from.css
  if (mix >= 1) return to.css
  // A colour the parser cannot read is not mixed: it turns half way.
  return from.rgba && to.rgba ? mixInk(from.rgba, to.rgba, mix) : mix < 0.5 ? from.css : to.css
}

/** A rect, its edges rounded to device pixels (never under one). */
function fill(ctx: CanvasRenderingContext2D, r: Rect) {
  const x0 = Math.round(r.x)
  const y0 = Math.round(r.y)
  ctx.fillRect(x0, y0, Math.max(1, Math.round(r.x + r.w) - x0), Math.max(1, Math.round(r.y + r.h) - y0))
}

/** The whole canvas at the clock's frame. */
function paint(ctx: CanvasRenderingContext2D, field: ClosingField, at: ClockFrame, inks: Inks) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  for (const f of field.flyers) {
    const shape = flyerAt(f, at.p, revealProgress(f.index, at.reveal), field.geo.dojiHeight)
    if (!shape.body) continue
    ctx.fillStyle = paintOf(inks.start[f.candle.direction], inks.end, shape.mix)
    if (shape.wick) fill(ctx, shape.wick)
    fill(ctx, shape.body)
  }
}

export function ClosingMark({ values, still, className }: { values: readonly number[]; still: boolean; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const clock = useRef<Clock>({ reached: false, elapsed: -1, last: 0, n: 0, ended: false })

  useEffect(() => {
    const el = box.current
    const cv = canvas.current
    if (!el || !cv) return
    const ctx = cv.getContext('2d')
    const c = clock.current
    const section = el.closest('section')
    const stage = el.closest<HTMLElement>('[data-landing-closing-stage]')
    const ground = section ?? el

    let field: ClosingField | null = null
    let size = ''
    let inks: Inks | null = null
    let frame = 0
    const shown: { p: number | null; phase: string; drawn: string; reveal: string } = { p: null, phase: '', drawn: '', reveal: '' }

    if (still) c.ended = true

    /** The clock's frame: before t = 0 nothing; once ended (or under reduced motion) the mark. */
    const current = (): ClockFrame => phaseAt(c.ended ? Number.POSITIVE_INFINITY : c.elapsed, c.n)

    /** Each attribute written only when it changes; `--p` only once the clock has started (never at render). */
    const write = (at: ClockFrame) => {
      const reveal: Reveal = at.reveal === Number.POSITIVE_INFINITY ? 'done' : c.elapsed >= 0 ? 'running' : 'seed'
      if (shown.reveal !== reveal) {
        shown.reveal = reveal
        el.dataset.reveal = reveal
      }
      if (shown.drawn !== at.phase) {
        shown.drawn = at.phase
        el.dataset.drawn = at.phase
        section?.setAttribute(`data-${CLOSING_PHASE_ATTR}`, at.phase)
      }
      const p = Math.round(at.p * 10000) / 10000
      if ((c.elapsed >= 0 || c.ended) && shown.p !== p) {
        shown.p = p
        section?.style.setProperty('--p', String(p))
      }
    }

    const draw = (): ClockFrame => {
      const at = current()
      if (field && ctx) {
        inks ??= resolveInks(ground)
        paint(ctx, field, at, inks)
      }
      write(at)
      return at
    }

    /** The words light (the letters and the rises wait on `data-lit`, app/globals.css). */
    const light = () => {
      const words = stage?.querySelector('[data-landing-closing-words]')
      if (!words) return
      for (const w of [words, ...Array.from(words.querySelectorAll('.landing-lit'))]) if (!w.hasAttribute('data-lit')) w.setAttribute('data-lit', '')
    }

    /** The clock's one loop: the first frame is t = 0 (the words light with it); a frame a display frame until the mark
     *  stands, then it ends. */
    const tick = (now: number) => {
      frame = 0
      if (c.elapsed < 0) {
        light()
        c.elapsed = 0
        c.n = field?.flyers.length ?? 0
      } else {
        c.elapsed += Math.min(MAX_STEP_MS, Math.max(0, now - c.last))
      }
      c.last = now
      if (draw().p >= 1) {
        c.ended = true
        return
      }
      frame = window.requestAnimationFrame(tick)
    }
    const run = () => {
      if (!frame && c.reached && !c.ended) frame = window.requestAnimationFrame(tick)
    }
    /** The stage is reached: the event plays, once. */
    const begin = () => {
      c.reached = true
      run()
    }

    const measure = () => {
      const w = el.clientWidth
      const h = el.clientHeight
      const s = Math.min(MARK_DPR_CAP, window.devicePixelRatio || 1)
      // The observer's first call repeats the mount's measure; a box that did not change is not redrawn.
      if (`${w}x${h}@${s}` === size) return
      size = `${w}x${h}@${s}`
      field = closingField({ values, width: w, height: h, scale: s })
      const cw = Math.max(1, field.geo.width)
      const ch = Math.max(1, field.geo.height)
      if (cv.width !== cw) cv.width = cw
      if (cv.height !== ch) cv.height = ch
      // The inks are read again; a resize clears the canvas, so the current frame is painted at once.
      inks = null
      draw()
    }

    measure()
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    resize?.observe(el)

    let reach: IntersectionObserver | null = null
    if (c.ended) {
      // The mark already stands (reduced motion, or the event has played): the words are lit, nothing waits.
      light()
    } else if (c.reached) {
      // The effect ran again mid-event: the clock goes on from where it is.
      run()
    } else if (!stage || typeof IntersectionObserver === 'undefined') {
      begin()
    } else {
      reach = new IntersectionObserver(
        (entries, observer) => {
          if (!entries.some(reached)) return
          observer.disconnect()
          begin()
        },
        { rootMargin: REACH_ROOT_MARGIN, threshold: 0 },
      )
      reach.observe(stage)
    }

    return () => {
      reach?.disconnect()
      resize?.disconnect()
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [values, still])

  return (
    <div ref={box} className={cn('relative w-full', className)} data-landing-closing-canvas="">
      <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 block size-full" />
    </div>
  )
}
