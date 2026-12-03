'use client'

/* <ClosingMark> — the closing's set piece: THE CHART YOU MET FIRST BECOMES THE MARK (the landing rebuild, part 5, 17 Oct
   2026, lane L5-CLOSE; REDRAWN in part 5b the same day, lane L5B-CLOSE). The founder, of part 5's tape of sticks: "the
   graph you created looks independent from the part it belongs, so that makes it look weird, also in the hero section
   we made this graph thing a "candle graph" I think it will be better like that. enhance the design of that". So the
   canvas is the closing stage's BACKDROP (the band at its foot, full-bleed, under the words — closing-scene.tsx), and
   what it draws is the hero's candlestick chart of the same closes, which, as the reader scrolls the track, gathers
   candle by candle into the Open mark at the band's bottom right: white, solid and still. The geometry is
   lib/landing/mark-geometry.ts (pure, unit-tested; the candles are lib/landing/chart-geometry.ts's, the hero's); this
   file only measures, resolves the inks and paints — a fillRect a wick, a fillRect a body.

     · ONE <canvas aria-hidden="true">, a decoration: no role, no chart attribute, no figure attribute, even though it
       draws candles (the landing's one chart is the hero's, which names the series; this one repeats it as a picture;
       e2e/fixtures/measure.ts counts `[role="img"]` and the chart attribute, never a bare canvas). Its wrapper is sized
       by the caller and carries `data-landing-closing-canvas`, `data-drawn` = the phase of the last frame painted
       (field · forming · mark) and `data-reveal` = seed · running · done (the hero chart's word), for the journeys;
       each is written only when it changes.
     · THE PROGRESS comes from the scene's store (components/landing/use-track-progress.ts): p, the share of the track
       scrolled. `still` paints the finished mark (p = 1) once and never again until the box changes size — the static
       tree's drawing (phones, reduced motion, short windows).
     · THE REVEAL, the hero's ("stick by stick from left to right and vertical"): nothing is drawn in the field until the
       band is REACHED — nine tenths of it on screen (REVEAL_SHARE; the band is the stage's lower half, so the section's
       own 65 % line would grow the candles below the screen) — then, once, candle i starts 24 ms · i later and grows for
       160 ms from its open (chart-geometry.ts revealProgress / candleAt), one requestAnimationFrame loop running only
       until the last candle has grown. Reached at the mark (a reload at the end of the track), there is nothing to reveal.
     · THEN THE CHART IS STILL. Part 5's breathing loop is gone: a chart does not breathe. A scroll step paints ONE frame
       — inside the scroll's own frame, the store calls the painter — and nothing runs between steps; nothing is painted
       while the canvas is off screen (an IntersectionObserver), and the canvas is painted again when it comes back.
       Each paint repaints the whole canvas (sixty candles, two rects each: cheap).
     · THE INKS are the hero chart's tokens (index-chart.tsx CHART_INKS: a rise `--up`, a fall `--landing-stage-4`, a doji
       `--landing-stage-3`, never `--down`; the end ink `--landing-stage-1`), read from the section's CSS variables once a
       run — when the canvas is measured or comes back on screen — (lib/ui/oklch.ts turns a token into rgba(); a
       production build may ship it as lab()) and mixed in RGB per candle in flight: once a run, never once a rect.
     · RESIZE: a ResizeObserver reads the wrapper's box; the canvas is that box at the device-pixel ratio, capped at 1.5
       (MARK_DPR_CAP, the hero chart's DPR_CAP), and the field is computed again (the candle count follows the width,
       as the hero's does).

   Hand-written after a catalog search (docs/ui-rules.md §5, the part 5 and 5b records): the catalog's candlestick charts
   carry axes, grids and tooltips and none becomes our mark; the pieces are the house's own hero chart and track. House
   code never imports `motion` (tests/perimeter/landing-truth.test.ts (c)). */
import { useEffect, useRef } from 'react'

import { CHART_INKS } from '@/components/landing/index-chart'
import type { ProgressStore } from '@/components/landing/use-track-progress'
import { revealDuration, revealProgress, type Direction, type Rect } from '@/lib/landing/chart-geometry'
import {
  closingField,
  closingPhase,
  flyerAt,
  FORM_TO,
  MARK_DPR_CAP,
  mixInk,
  parseRgba,
  type ClosingField,
  type ClosingPhase,
  type Rgba,
} from '@/lib/landing/mark-geometry'
import { oklchToRgba } from '@/lib/ui/oklch'
import { cn } from '@/lib/utils'

/** The band is reached when this share of it is on screen (or it lies wholly above the screen). */
export const REVEAL_SHARE = 0.9

type Ink = { css: string; rgba: Rgba | null }
type Inks = { start: Record<Direction, Ink>; end: Ink }
type Reveal = 'seed' | 'running' | 'done'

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

/** The whole canvas at p, `elapsed` ms into the reveal (−1: not begun; Infinity: over). */
function paint(ctx: CanvasRenderingContext2D, field: ClosingField, p: number, elapsed: number, inks: Inks) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  for (const f of field.flyers) {
    const at = flyerAt(f, p, revealProgress(f.index, elapsed), field.geo.dojiHeight)
    if (!at.body) continue
    ctx.fillStyle = paintOf(inks.start[f.candle.direction], inks.end, at.mix)
    if (at.wick) fill(ctx, at.wick)
    fill(ctx, at.body)
  }
}

export function ClosingMark({ values, still, store, className }: { values: readonly number[]; still: boolean; store: ProgressStore | null; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const el = box.current
    const cv = canvas.current
    const ctx = cv?.getContext('2d')
    if (!el || !cv || !ctx) return

    const ground = el.closest('section') ?? el
    let field: ClosingField | null = null
    let size = ''
    let inks: Inks | null = null
    let frame = 0
    /** How far the reveal has run, in ms: −1 until the band is reached, Infinity once over (and in the still tree). */
    let elapsed = still ? Number.POSITIVE_INFINITY : -1
    let begun = -1
    /** On screen? Without an IntersectionObserver, always. A still mark needs no observer. */
    let seen = still || typeof IntersectionObserver === 'undefined'
    let drawn: ClosingPhase | null = null

    const progress = () => (still || !store ? 1 : store.value)
    const mark = (state: Reveal) => {
      if (el.dataset.reveal !== state) el.dataset.reveal = state
    }
    const running = () => elapsed >= 0 && elapsed !== Number.POSITIVE_INFINITY

    const draw = () => {
      if (!field) return
      const p = progress()
      inks ??= resolveInks(ground)
      paint(ctx, field, p, elapsed, inks)
      const phase = closingPhase(p)
      if (phase !== drawn) {
        drawn = phase
        el.dataset.drawn = phase
      }
    }

    /** The reveal's frame loop: it ENDS when the last candle has grown, or stops while the canvas is off screen (the
     *  clock keeps running, so a reveal that ended off screen is simply over when the canvas comes back). */
    const tick = (now: number) => {
      frame = 0
      if (begun < 0) begun = now
      elapsed = now - begun
      if (elapsed >= revealDuration(field?.flyers.length ?? 0)) {
        elapsed = Number.POSITIVE_INFINITY
        mark('done')
      }
      draw()
      if (running() && seen) frame = window.requestAnimationFrame(tick)
    }
    const wake = () => {
      if (!frame && seen && running()) frame = window.requestAnimationFrame(tick)
    }
    /** The band is reached: the reveal runs, once. */
    const begin = () => {
      if (elapsed !== -1) return
      if (progress() > FORM_TO) {
        // Reached at the mark: every candle is a column already; the chart is simply there when scrolled back.
        elapsed = Number.POSITIVE_INFINITY
        mark('done')
        draw()
        return
      }
      elapsed = 0
      mark('running')
      wake()
    }
    /** The scroll moved p (the store calls this inside the scroll's own frame): paint it in that frame. A running reveal
     *  paints the new p itself. */
    const onProgress = () => {
      if (seen && !frame) draw()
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
      // A run starts: the inks are read again. A resize clears the canvas, so paint at once.
      inks = null
      draw()
    }

    mark(still ? 'done' : 'seed')
    measure()
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    resize?.observe(el)
    const hasObserver = typeof IntersectionObserver !== 'undefined'
    const view =
      still || !hasObserver
        ? null
        : new IntersectionObserver((entries) => {
            seen = entries[entries.length - 1]!.isIntersecting
            if (seen) {
              // Back on screen: a run starts, the inks are read again, and the frame for the current p is painted.
              inks = null
              draw()
              wake()
            } else if (frame) {
              window.cancelAnimationFrame(frame)
              frame = 0
            }
          })
    view?.observe(el)
    const reach =
      still || !hasObserver
        ? null
        : new IntersectionObserver(
            (entries, observer) => {
              // Nine tenths on screen, or wholly above it (a reload further down the page).
              if (entries.some((e) => e.intersectionRatio >= REVEAL_SHARE - 0.001 || (!e.isIntersecting && e.boundingClientRect.bottom <= (e.rootBounds?.top ?? 0)))) {
                observer.disconnect()
                begin()
              }
            },
            { threshold: [0, REVEAL_SHARE] },
          )
    reach?.observe(el)
    if (!still && !hasObserver) begin()
    const off = still ? null : (store?.subscribe(onProgress) ?? null)
    return () => {
      off?.()
      reach?.disconnect()
      view?.disconnect()
      resize?.disconnect()
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [values, still, store])

  return (
    <div ref={box} className={cn('relative w-full', className)} data-landing-closing-canvas="">
      <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 block size-full" />
    </div>
  )
}
