'use client'

/* <ClosingMark> — the closing's set piece: the market becomes the mark (the landing rebuild, part 5, 17 Oct 2026, lane
   L5-CLOSE). The founder, the same day: "only the closing with visual show. it must be visually best thing the users
   see in the landing page of ours". 144 sticks — the hero chart's vocabulary, VERTICAL, greens and greys and never red —
   stand as a market tape and, as the reader scrolls the closing's track, fly stick by stick into the Open mark, which
   ends white and still: the three bars the founder reads as a graph. The geometry is lib/landing/mark-geometry.ts
   (pure, unit-tested); this file only measures, resolves the inks and paints — one fillRect a stick.

     · ONE <canvas aria-hidden="true">, a decoration: no role, no chart attribute, no figure attribute (the landing's
       one chart is the hero's; e2e/fixtures/measure.ts counts `[role="img"]` and the chart attribute, never a bare
       canvas). Its wrapper is sized by the caller (components/landing/closing-scene.tsx) and carries
       `data-landing-closing-canvas` and `data-drawn` = the phase of the last frame painted (field · forming · mark), for
       the journeys; it is written only when it changes.
     · THE PROGRESS comes from the scene's store (components/landing/use-track-progress.ts): p, the share of the track
       scrolled. `still` paints the finished mark (p = 1) once and never again until the box changes size — the static
       tree's drawing (phones, reduced motion).
     · THE LOOP (the hero chart's idiom: the loop ENDS). Nothing is painted while the canvas is off screen (an
       IntersectionObserver). On screen, a frame is painted when p moves — inside the scroll's own frame, the store
       calls the painter — and one requestAnimationFrame loop runs only while the field breathes (p under 0.30, where
       the clock moves the heights; it fades out by 0.30). Otherwise nothing runs: in the forming phase a frame is
       painted per scroll step and none in between; in the mark the canvas is still. Each paint repaints the whole
       canvas (144 rects: cheap).
     · THE INKS are read from the section's CSS variables at the start of each run — when the canvas is measured or comes
       back on screen — (lib/ui/oklch.ts turns a token into rgba(); a production build may ship it as lab()) and mixed
       in RGB per stick: once a run, never once a rect.
     · RESIZE: a ResizeObserver reads the wrapper's box; the canvas is that box at the device-pixel ratio, capped at 1.5
       (MARK_DPR_CAP, the hero chart's DPR_CAP), and the sticks' slots are computed again.

   Hand-written after a catalog search (docs/ui-rules.md §5, the part 5 records): nothing in the catalog assembles a mark
   from fills on the scroll. House code never imports `motion` (tests/perimeter/landing-truth.test.ts (c)). */
import { useEffect, useRef } from 'react'

import type { ProgressStore } from '@/components/landing/use-track-progress'
import {
  breathLife,
  CLOSING_INKS,
  closingPhase,
  END_INK,
  MARK_DPR_CAP,
  markLayout,
  markSticks,
  mixInk,
  parseRgba,
  stickAt,
  type ClosingPhase,
  type InkName,
  type Rgba,
  type Stick,
} from '@/lib/landing/mark-geometry'
import { oklchToRgba } from '@/lib/ui/oklch'
import { cn } from '@/lib/utils'

type Ink = { css: string; rgba: Rgba | null }
type Inks = { start: Record<InkName, Ink>; end: Ink }

/** The tokens on `el`, as paint. */
function resolveInks(el: Element): Inks {
  const css = getComputedStyle(el)
  const read = (name: string): Ink => {
    const value = oklchToRgba(css.getPropertyValue(name))
    return { css: value, rgba: parseRgba(value) }
  }
  return { start: { muted: read(CLOSING_INKS.muted), faint: read(CLOSING_INKS.faint), up: read(CLOSING_INKS.up) }, end: read(END_INK) }
}

/** A stick's paint at `mix` (0 … 1) from its start ink to the end ink. */
function paintOf(from: Ink, to: Ink, mix: number): string {
  if (mix <= 0) return from.css
  if (mix >= 1) return to.css
  // A colour the parser cannot read is not mixed: it turns half way.
  return from.rgba && to.rgba ? mixInk(from.rgba, to.rgba, mix) : mix < 0.5 ? from.css : to.css
}

/** The whole canvas at p and `now`: every stick, rounded to device pixels. */
function paint(ctx: CanvasRenderingContext2D, sticks: readonly Stick[], p: number, now: number, inks: Inks, scale: number) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  for (const s of sticks) {
    const { rect, mix } = stickAt(s, p, now)
    const x0 = Math.round(rect.x * scale)
    const y0 = Math.round(rect.y * scale)
    const x1 = Math.round((rect.x + rect.w) * scale)
    const y1 = Math.round((rect.y + rect.h) * scale)
    ctx.fillStyle = paintOf(inks.start[s.ink], inks.end, mix)
    ctx.fillRect(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0))
  }
}

export function ClosingMark({ still, store, className }: { still: boolean; store: ProgressStore | null; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const el = box.current
    const cv = canvas.current
    const ctx = cv?.getContext('2d')
    if (!el || !cv || !ctx) return

    const ground = el.closest('section') ?? el
    let sticks: Stick[] = []
    let size = ''
    let scale = 1
    let inks: Inks | null = null
    let frame = 0
    /** The last frame's clock (ms): a paint outside the loop (a resize) uses it, so the field does not jump. */
    let clock = 0
    /** On screen? Without an IntersectionObserver, always. A still mark needs no observer. */
    let seen = still || typeof IntersectionObserver === 'undefined'
    let drawn: ClosingPhase | null = null

    const progress = () => (still || !store ? 1 : store.value)

    const draw = (now: number): number => {
      const p = progress()
      inks ??= resolveInks(ground)
      paint(ctx, sticks, p, now, inks, scale)
      const phase = closingPhase(p)
      if (phase !== drawn) {
        drawn = phase
        el.dataset.drawn = phase
      }
      return p
    }

    const tick = (now: number) => {
      frame = 0
      clock = now
      const p = draw(now)
      if (!still && seen && breathLife(p) > 0) frame = window.requestAnimationFrame(tick)
    }
    /** Start the loop, unless it runs already or the canvas is off screen. */
    const wake = () => {
      if (!frame && seen) frame = window.requestAnimationFrame(tick)
    }
    /** The scroll moved p (the store calls this inside the scroll's own frame): paint it in that frame, then let the
     *  loop go on only while the field breathes. A running loop paints the new p itself. */
    const onProgress = () => {
      if (!seen || frame) return
      const p = draw(clock)
      if (breathLife(p) > 0) wake()
    }

    const measure = () => {
      const w = el.clientWidth
      const h = el.clientHeight
      const s = Math.min(MARK_DPR_CAP, window.devicePixelRatio || 1)
      // The observer's first call repeats the mount's measure; a box that did not change is not redrawn.
      if (`${w}x${h}@${s}` === size) return
      size = `${w}x${h}@${s}`
      scale = s
      const cw = Math.max(1, Math.round(w * s))
      const ch = Math.max(1, Math.round(h * s))
      if (cv.width !== cw) cv.width = cw
      if (cv.height !== ch) cv.height = ch
      sticks = markSticks(markLayout(w, h))
      // A run starts: the inks are read again. A resize clears the canvas, so paint at once; the field goes on breathing.
      inks = null
      const p = draw(clock)
      if (!still && breathLife(p) > 0) wake()
    }

    measure()
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    resize?.observe(el)
    const view =
      seen || typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver((entries) => {
            seen = entries[entries.length - 1]!.isIntersecting
            if (seen) {
              // Back on screen: a run starts, the inks are read again.
              inks = null
              wake()
            } else if (frame) {
              window.cancelAnimationFrame(frame)
              frame = 0
            }
          })
    view?.observe(el)
    const off = still ? null : (store?.subscribe(onProgress) ?? null)
    return () => {
      off?.()
      view?.disconnect()
      resize?.disconnect()
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [still, store])

  return (
    <div ref={box} className={cn('relative w-full', className)} data-landing-closing-canvas="">
      <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 block size-full" />
    </div>
  )
}
