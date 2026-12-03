'use client'

/* <IndexChart> — the hero's figure: the price index as a full-bleed price chart grown from the Open mark (the
   landing rebuild, part 1d, 16 Oct 2026). The founder, the same day: "hero is too heavy so it's lagging … the graph
   should be fitting the width of the screen … better suiting price graph and earning themes", and "that is our logo
   looking like a graph … maybe you can make some design with turning that to a graph and animate it". It replaces
   the LED matrix (unlumen/matrix #24868: 2,220 SVG elements and 92 blur filters in the hero, re-rendered 24 times a
   second while it drew in) with ONE <canvas> and two DOM nodes.

     · THE GEOMETRY is lib/landing/chart-geometry.ts (pure, unit-tested): rows of bars in the brand tint with the
       mark's thickness : gap, stacked from the band's bottom edge up to a monotone curve through the series, the
       index line on top in the stage's ink, a soft end dot at the latest value. This file only measures, colours and
       paints: a fillRect a bar, one stroked path for the line, two arcs for the dot.
     · THE BAND is the wrapper, sized by its caller (components/landing/hero-scene.tsx: the full width of the screen,
       touching the stage's bottom edge). A ResizeObserver reads its layout box (not its transformed box, so the first
       scroll's scaling never redraws it); the canvas is that box at the device-pixel ratio, capped at 1.5.
     · THE MOTION, "the logo turning into a graph". Until the reveal the band holds only the Open mark: the band's
       bottom three rows, left-aligned at its left edge, as long as the mark's bars. From 1.6 s after mount (the title's
       letters start at 1.2 s, components/landing/lit-letters.tsx) a sweep crosses the band in 1.8 s, eased out: the
       mark's three bars run on to the right, every other row grows in from the left edge, and the line draws with the
       same sweep. A frame paints only what the sweep added since the last one (sliceRects); the last frame repaints
       the whole chart once, with the end dot. Then the canvas is STILL: no loop, nothing redrawn until the band's size
       changes. `data-reveal` on the wrapper says seed · running · done (for the journeys).
     · REDUCED MOTION (the `still` prop, which the scene passes from the same media query): the finished chart at once,
       no timer, no frame loop.
     · THE COLOURS are read once at mount from the stage palette (app/globals.css `--landing-stage-1`, the ink, and
       `--landing-stage-2`, the brand's light tint) and turned into rgba by the technical canvas's own converter
       (components/charts/technical/engine/theme.ts — the production CSS may ship a token as lab()). No hex here.
     · THE ONE CHART. The wrapper is `role="img"` named by `landing.hero.figureLabel`, with `data-chart` and
       `data-landing-figure` (tests/perimeter/boxes-and-charts.test.ts CHART_FILES, e2e/budgets.ts CHART_ROUTES
       'home'). No digit and no word is drawn on the canvas: the caption beside the band is DOM, the scene's.

   Hand-written after a catalog search (docs/ui-rules.md §5, the part 1d records): nothing in the catalog is a
   full-bleed canvas chart that grows out of a brand mark. House code never imports `motion`
   (tests/perimeter/landing-truth.test.ts (c)). */
import { useEffect, useRef } from 'react'

import { oklchToRgba } from '@/components/charts/technical/engine/theme'
import { chartGeometry, linePoints, revealClip, revealedRects, sliceRects, type ChartGeometry, type Rect } from '@/lib/landing/chart-geometry'
import { cn } from '@/lib/utils'

/** When the sweep starts, in ms after mount, and how long it runs. */
export const CHART_START_MS = 1600
export const CHART_REVEAL_MS = 1800
/** The canvas is never drawn at more device pixels than this a CSS pixel. */
export const DPR_CAP = 1.5

type Paint = { tint: string; ink: string }
/** The end dot's soft halo: the ink at this alpha, twice the dot's radius. */
const HALO_ALPHA = 0.22

function fillRects(ctx: CanvasRenderingContext2D, rects: readonly Rect[], colour: string) {
  if (rects.length === 0) return
  ctx.fillStyle = colour
  for (const r of rects) ctx.fillRect(r.x, r.y, r.w, r.h)
}

function strokeLine(ctx: CanvasRenderingContext2D, geo: ChartGeometry, from: number, to: number, colour: string) {
  const pts = linePoints(geo, from, to)
  if (pts.length < 2) return
  ctx.strokeStyle = colour
  ctx.lineWidth = geo.lineWidth
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(pts[0]!.x, pts[0]!.y)
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i]!.x, pts[i]!.y)
  ctx.stroke()
}

function endDot(ctx: CanvasRenderingContext2D, geo: ChartGeometry, paint: Paint) {
  const { x, y } = geo.end
  ctx.fillStyle = paint.ink
  ctx.globalAlpha = HALO_ALPHA
  ctx.beginPath()
  ctx.arc(x, y, geo.dotRadius * 2, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = 1
  ctx.beginPath()
  ctx.arc(x, y, geo.dotRadius, 0, Math.PI * 2)
  ctx.fill()
}

/** The whole chart as it stands at sweep `x` (canvas px); the end dot once the sweep has crossed the band. */
function paintAll(ctx: CanvasRenderingContext2D, geo: ChartGeometry, x: number, paint: Paint) {
  ctx.clearRect(0, 0, geo.width, geo.height)
  fillRects(ctx, revealedRects(geo, x), paint.tint)
  if (x > 0) strokeLine(ctx, geo, 0, x, paint.ink)
  if (x >= geo.width) endDot(ctx, geo, paint)
}

export function IndexChart({ values, label, still, className }: { values: readonly number[]; label: string; still: boolean; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const el = box.current
    const cv = canvas.current
    const ctx = cv?.getContext('2d')
    if (!el || !cv || !ctx) return

    const css = getComputedStyle(el)
    const paint: Paint = { ink: oklchToRgba(css.getPropertyValue('--landing-stage-1')), tint: oklchToRgba(css.getPropertyValue('--landing-stage-2')) }

    let geo: ChartGeometry | null = null
    /** How far the sweep has travelled, 0 … 1. */
    let swept = still ? 1 : 0
    let frame = 0
    let timer = 0
    let begun = -1
    let size = ''
    const mark = (state: 'seed' | 'running' | 'done') => {
      el.dataset.reveal = state
    }

    const measure = () => {
      const w = el.clientWidth
      const h = el.clientHeight
      const scale = Math.min(DPR_CAP, window.devicePixelRatio || 1)
      // The observer's first call repeats the mount's measure; a box that did not change is not redrawn.
      if (`${w}x${h}@${scale}` === size) return
      size = `${w}x${h}@${scale}`
      geo = chartGeometry({ values, width: w, height: h, scale })
      if (cv.width !== geo.width) cv.width = geo.width
      if (cv.height !== geo.height) cv.height = geo.height
      paintAll(ctx, geo, swept * geo.width, paint)
    }

    const tick = (now: number) => {
      if (begun < 0) begun = now
      const next = revealClip((now - begun) / CHART_REVEAL_MS)
      if (geo) {
        if (next >= 1) paintAll(ctx, geo, geo.width, paint)
        else {
          const from = swept * geo.width
          const to = next * geo.width
          fillRects(ctx, sliceRects(geo, from, to), paint.tint)
          strokeLine(ctx, geo, from - 1, to, paint.ink)
        }
      }
      swept = next
      if (next < 1) frame = window.requestAnimationFrame(tick)
      else {
        frame = 0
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
    return () => {
      observer?.disconnect()
      if (timer) window.clearTimeout(timer)
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [values, still])

  return (
    <div ref={box} role="img" aria-label={label} className={cn('relative w-full', className)} data-chart="" data-landing-figure="">
      <canvas ref={canvas} className="absolute inset-0 block size-full" />
    </div>
  )
}
