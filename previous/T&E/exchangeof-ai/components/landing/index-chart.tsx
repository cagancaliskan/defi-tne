'use client'

/* <IndexChart> — the hero's figure: the price index as a full-bleed candlestick chart, drawn stick by stick (the
   landing rebuild, part 1e, 16 Oct 2026). The founder, the same day: "the sell / buy thing must be understood via our
   hero. So something like a cryptocurrency graph may be better for our hero", and "the animation of the new graph must
   be stick by stick from left to right and vertical, not horizontal". It replaces part 1d's rows of bars grown from the
   Open mark (a horizontal sweep) with candles, still on ONE <canvas>.

     · THE GEOMETRY is lib/landing/chart-geometry.ts (pure, unit-tested): candles of the frozen sample's daily index —
       two days a candle on a band from 768 px (60 candles), four below it (30) — each in its own slot column, body
       60 % of the slot, a centred wick, the series' low..high at 86 % of the band up to its plot top (22 % on a wide,
       tall band; 42 % on a phone or under a 700 px stage — plotTop(width, height), the audit of 17 Oct 2026), a 5 px end
       dot at the latest close in the band's right inset, and a small triangle under each marked candle. This file only
       measures, colours and paints: a fillRect a wick, a fillRect a body, one path a triangle, one arc for the dot.
     · THE BAND is the wrapper, sized by its caller (components/landing/hero-scene.tsx; since part 1g the stage's
       backdrop, the words centred over it). A ResizeObserver reads its layout box (not its transformed box: the first
       scroll moves the band with a transform and never redraws it); the canvas is that box at the device-pixel ratio,
       capped at 1.5. Nothing listens to the scroll.
     · THE MOTION, "stick by stick, vertical". From 1.6 s after mount (the title's letters start at 1.2 s,
       components/landing/lit-letters.tsx) candle i starts 24 ms · i later and grows for 160 ms, eased out: its wick
       grows from the open price out to its high and low, its body from the open toward the close — so each stick rises
       or falls into place, left to right. One requestAnimationFrame loop repaints only the columns in motion and stops
       when the last candle settles; the last frame adds the end dot. Then the canvas is STILL: no ambient loop, nothing
       redrawn until the band's size changes. `data-reveal` on the wrapper says seed · running · done (the journeys).
     · REDUCED MOTION (the `still` prop, which the scene passes from the same media query): every candle at once, no
       timer, no frame loop.
     · THE COLOURS (CHART_INKS) are read once at mount from the wrapper's computed style and turned into rgba by
       lib/ui/oklch.ts (a production build may ship a token as lab()). No hex here. A rise is `--up` (ADR-0008: the sign
       of close − open). NO RED on this chart: the founder, 17 Oct 2026, "the red candles can be understood as
       negative effect by our users, so avoid using red candles in our graph" — so a fall is the stage's muted ink
       (`--landing-stage-4`) and a doji its faint neutral (`--landing-stage-3`), never `--down`; a wick takes its
       body's colour; the end dot and the triangles are the stage's ink (`--landing-stage-1`). The direction still
       reads from the candle itself: a body grows up from its open or down from it.
     · THE MARKS, the sell / buy story: `marks` are dated events of the sample (app/[locale]/(landing)/page.tsx reads them), each
       a triangle under its candle on the canvas and its WORD in the DOM ("Bought", "Approved" — never canvas text),
       placed by chartGeometry's placeLabels() and positioned by the CSS variables --x and --y; the words fade in once
       the chart is done.
     · THE ONE CHART. The wrapper is `role="img"` named by `landing.hero.figureLabel`, with `data-chart` and
       `data-landing-figure` (tests/perimeter/boxes-and-charts.test.ts CHART_FILES, e2e/budgets.ts CHART_ROUTES
       'home'). No digit is drawn: the caption (the index tile's, since part 1f) is DOM, the page's.

   Hand-written after a catalog search (docs/ui-rules.md §5, the part 1e records): nothing in the catalog is a
   full-bleed canvas candlestick chart drawn stick by stick without a dependency. House code never imports `motion`
   (tests/perimeter/landing-truth.test.ts (c)). */
import { useEffect, useRef } from 'react'

import { oklchToRgba } from '@/lib/ui/oklch'
import {
  candleAt,
  chartGeometry,
  placeLabels,
  revealDuration,
  revealProgress,
  trianglePoints,
  type CandleShape,
  type ChartGeometry,
  type ChartMark,
  type Direction,
} from '@/lib/landing/chart-geometry'
import { cn } from '@/lib/utils'

/** When the first candle starts, in ms after mount. */
export const CHART_START_MS = 900
/** The canvas is never drawn at more device pixels than this a CSS pixel. */
export const DPR_CAP = 1.5

/** A mark with its word, as the page hands it over: `day` is an index into `values`. */
export type IndexChartMark = ChartMark & { word: string }

type Paint = Record<Direction, string> & { ink: string }

/** The token each mark is painted with: a rise green, a fall the muted ink, a doji the faint neutral, the end dot and
 *  the triangles the stage's ink. No `--down`: the founder bans red on this chart (part 1g). */
export const CHART_INKS: Readonly<Record<keyof Paint, string>> = {
  up: '--up',
  down: '--landing-stage-4',
  flat: '--landing-stage-3',
  ink: '--landing-stage-1',
}

function paintCandle(ctx: CanvasRenderingContext2D, geo: ChartGeometry, c: CandleShape, p: number, paint: Paint) {
  ctx.clearRect(c.x0, 0, c.x1 - c.x0, geo.height)
  const { wick, body } = candleAt(c, p, geo.dojiHeight)
  ctx.fillStyle = paint[c.direction]
  if (wick) ctx.fillRect(wick.x, wick.y, wick.w, wick.h)
  ctx.fillRect(body.x, body.y, body.w, body.h)
  if (p < 1 || c.marks.length === 0) return
  ctx.fillStyle = paint.ink
  for (const k of c.marks) {
    const m = geo.marks[k]
    if (!m) continue
    const [a, b, d] = trianglePoints(m)
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
    ctx.lineTo(d.x, d.y)
    ctx.closePath()
    ctx.fill()
  }
}

function endDot(ctx: CanvasRenderingContext2D, geo: ChartGeometry, paint: Paint) {
  ctx.fillStyle = paint.ink
  ctx.beginPath()
  ctx.arc(geo.end.x, geo.end.y, geo.end.r, 0, Math.PI * 2)
  ctx.fill()
}

/** The whole chart as it stands `elapsed` ms into the reveal (Infinity: finished). */
function paintAll(ctx: CanvasRenderingContext2D, geo: ChartGeometry, elapsed: number, paint: Paint) {
  ctx.clearRect(0, 0, geo.width, geo.height)
  for (const c of geo.candles) {
    const p = revealProgress(c.index, elapsed)
    if (p === null) break
    paintCandle(ctx, geo, c, p, paint)
  }
  if (geo.candles.length > 0 && elapsed >= revealDuration(geo.candles.length)) endDot(ctx, geo, paint)
}

const NO_MARKS: readonly IndexChartMark[] = []

export function IndexChart({
  values,
  label,
  still,
  marks = NO_MARKS,
  className,
}: {
  values: readonly number[]
  label: string
  still: boolean
  /** Dated events of the sample, drawn under their candles with their words (none by default). */
  marks?: readonly IndexChartMark[]
  className?: string
}) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const el = box.current
    const cv = canvas.current
    const ctx = cv?.getContext('2d')
    if (!el || !cv || !ctx) return

    const css = getComputedStyle(el)
    const read = (name: string) => oklchToRgba(css.getPropertyValue(name))
    const paint: Paint = { up: read(CHART_INKS.up), down: read(CHART_INKS.down), flat: read(CHART_INKS.flat), ink: read(CHART_INKS.ink) }
    const words = Array.from(el.querySelectorAll<HTMLElement>('[data-chart-mark]'))

    let geo: ChartGeometry | null = null
    /** How far the reveal has run, in ms (Infinity once finished, or from the start under reduced motion). */
    let elapsed = still ? Number.POSITIVE_INFINITY : 0
    /** The first candle that has not settled yet: the frame loop starts its work here. */
    let next = 0
    let frame = 0
    let timer = 0
    let begun = -1
    let size = ''
    const mark = (state: 'seed' | 'running' | 'done') => {
      el.dataset.reveal = state
    }

    /** The words: measured (they are DOM), placed under their candles, positioned by --x / --y. */
    const placeWords = () => {
      if (!geo || words.length === 0) return
      const places = placeLabels(
        geo,
        words.map((w) => ({ width: w.offsetWidth, height: w.offsetHeight })),
      )
      words.forEach((w, i) => {
        const at = places[i]
        w.hidden = !at
        if (!at) return
        w.style.setProperty('--x', `${at.left}px`)
        w.style.setProperty('--y', `${at.top}px`)
      })
    }

    const measure = () => {
      const w = el.clientWidth
      const h = el.clientHeight
      const scale = Math.min(DPR_CAP, window.devicePixelRatio || 1)
      // The observer's first call repeats the mount's measure; a box that did not change is not redrawn.
      if (`${w}x${h}@${scale}` === size) return
      size = `${w}x${h}@${scale}`
      geo = chartGeometry({ values, width: w, height: h, scale, marks })
      if (cv.width !== geo.width) cv.width = geo.width
      if (cv.height !== geo.height) cv.height = geo.height
      paintAll(ctx, geo, elapsed, paint)
      next = geo.candles.findIndex((c) => revealProgress(c.index, elapsed) !== 1)
      if (next < 0) next = geo.candles.length
      placeWords()
    }

    const tick = (now: number) => {
      if (begun < 0) begun = now
      elapsed = now - begun
      if (geo) {
        for (let i = next; i < geo.candles.length; i++) {
          const c = geo.candles[i]!
          const p = revealProgress(c.index, elapsed)
          if (p === null) break
          paintCandle(ctx, geo, c, p, paint)
          if (p === 1 && i === next) next = i + 1
        }
      }
      const n = geo?.candles.length ?? 0
      if (elapsed < revealDuration(n)) frame = window.requestAnimationFrame(tick)
      else {
        frame = 0
        elapsed = Number.POSITIVE_INFINITY
        if (geo && n > 0) endDot(ctx, geo, paint)
        mark('done')
      }
    }

    measure()
    mark(still ? 'done' : 'seed')
    if (!still) {
      timer = window.setTimeout(() => {
        timer = 0
        mark('running')
        frame = window.requestAnimationFrame(tick)
      }, CHART_START_MS)
    }

    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    observer?.observe(el)
    // The words are measured in the page's font; once a late font arrives, measure them again.
    let live = true
    void document.fonts?.ready.then(() => {
      if (live) placeWords()
    })
    return () => {
      live = false
      observer?.disconnect()
      if (timer) window.clearTimeout(timer)
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [values, still, marks])

  return (
    <div ref={box} role="img" aria-label={label} className={cn('group relative w-full', className)} data-chart="" data-landing-figure="">
      <canvas ref={canvas} className="absolute inset-0 block size-full" />
      {marks.map((m) => (
        <span
          key={`${m.kind}:${m.day}`}
          data-chart-mark={m.kind}
          className="pointer-events-none absolute left-(--x) top-(--y) whitespace-nowrap text-caption text-muted-foreground opacity-0 transition-opacity duration-300 group-data-[reveal=done]:opacity-100"
        >
          {m.word}
        </span>
      ))}
    </div>
  )
}
