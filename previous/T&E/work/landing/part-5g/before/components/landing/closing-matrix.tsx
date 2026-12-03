'use client'

/* <ClosingMatrix> — the closing's figure: the chart that writes the name (the landing rebuild, part 5f, 17 Oct 2026,
   lane L5F-CLOSE). It replaces part 5e's catalog field (21st.dev #30145 "Pixel Flow Field", retired the same evening):
   the founder kept its dot-matrix lockup ("the animation is great") and asked for no pointer response and "automatically
   repeating animation which represents the trading graphs but writing exchangeof.ai with themselves". Everything that
   can be pure is lib/landing/closing-matrix.ts — the grid, the lockup's fit and mask, the walk, the timeline, the
   cell-by-cell morph — and this file measures, rasterises, reads the tokens and paints.

     · THE WRAPPER is `data-landing-closing-canvas` (`relative h-full w-full landing-band-fade`: the hero's top fade, so
       the bars' tops soften into the ground under the words). In the server's markup (useInBrowser: a
       useSyncExternalStore whose server snapshot is false) and until the band is reached it is EMPTY:
       the canvas mounts when the band's top passes LIT_LINE (the how and who sections' 65 %, lit-on-view.tsx
       `reached()`, once), so the first cycle starts in CHART the moment the band is reached and not before; under
       reduced motion it mounts at once. The canvas sits in an `aria-hidden` box with no role and no name: a decoration
       (the landing's one chart is the hero's `[data-chart]`). `data-loop` on the wrapper says chart · write · hold ·
       dissolve, or `still` (the journeys read it).
     · ONE CANVAS, the wrapper's box at the device-pixel ratio capped at DPR_CAP (1.5), redrawn whole when something
       changed: a tape tick in CHART (11 a second), every frame in WRITE and DISSOLVE, once on entering HOLD. Every cell
       is a fillRect snapped to device pixels, batched by ink: the rising bar's `--up`, the grey bar's body
       `--landing-stage-4` and cap `--landing-stage-3`, the lockup's `--landing-stage-1`, and in WRITE and DISSOLVE the
       in-between shades — a bar ink to white in MIX_LEVELS steps, a cheap RGB lerp of the three inks read once
       (`oklchToRgba` on the resolved tokens, as the hero chart reads its own). No dim background grid: the band is the
       stage's dark ground.
     · THE LOCKUP is rasterised ONCE per grid size into an offscreen canvas of cols × rows pixels (fitLockup: contained,
       centred) and read back (getImageData → coverageFromRgba → maskFromCoverage). The file is same origin, so the
       canvas is never tainted. Until it has decoded the loop waits at the end of CHART with the tape still running; if
       it never decodes, the chart simply keeps running.
     · ONE requestAnimationFrame LOOP, and it runs only while the band is on screen (an IntersectionObserver) and the tab
       is visible (`visibilitychange`); its clock is the frames' own timestamps, each step capped at MAX_FRAME_MS, so it
       PAUSES off screen and resumes where it was. Nothing listens to the pointer and nothing reads the scroll.
     · A ResizeObserver rebuilds the grid; a grid of another size gets a fresh tape (the same seeded walk) and a fresh
       mask.
     · REDUCED MOTION: the lockup standing, white, still — one paint, no loop (`data-loop="still"`). WITHOUT JAVASCRIPT
       the band's <noscript> holds the lockup's picture (closing.tsx).

   Hand-written after a catalog search (docs/ui-rules.md §5, the part 5f records): nothing in the catalog is a live
   dot-matrix chart whose cells travel into a given logo and back on a loop. House code never imports `motion`
   (tests/perimeter/landing-truth.test.ts (c)). */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

import { LIT_ROOT_MARGIN, reached } from '@/components/landing/lit-on-view'
import {
  barInk,
  barRows,
  cellAt,
  columnMorph,
  coverageFromRgba,
  createWalk,
  cycleMs,
  DPR_CAP,
  fitLockup,
  LOCKUP_SRC,
  maskFromCoverage,
  MATRIX_INKS,
  matrixGrid,
  phaseAt,
  TICK_MS,
  type LockupMask,
  type LoopPhase,
  type MatrixGrid,
  type MorphCell,
  type WalkPoint,
} from '@/lib/landing/closing-matrix'
import { oklchToRgba } from '@/lib/ui/oklch'

/** One frame never moves the loop on by more than this (a stalled tab does not jump ahead). */
export const MAX_FRAME_MS = 100
/** The shades between a bar's ink and the lockup's white, in WRITE and DISSOLVE. */
export const MIX_LEVELS = 12

type Rgb = readonly [number, number, number]
/** The bar inks in palette order; the white bucket comes after their shades. */
const SOURCES = ['up', 'body', 'cap'] as const
const SHADES = MIX_LEVELS + 1
const WHITE = SOURCES.length * SHADES
const BUCKETS = WHITE + 1

/** `rgba(r,g,b,a)` / `rgb(r g b)` → its three channels (black when unreadable). */
function channels(colour: string): Rgb {
  const n = colour.match(/[\d.]+/g)?.map(Number) ?? []
  return [n[0] ?? 0, n[1] ?? 0, n[2] ?? 0]
}

/** The palette: each bar ink's MIX_LEVELS + 1 shades toward white, then white itself. */
function palette(el: HTMLElement): string[] {
  const css = getComputedStyle(el)
  const read = (token: string) => channels(oklchToRgba(css.getPropertyValue(token)))
  const white = read(MATRIX_INKS.ink)
  const out: string[] = []
  for (const source of SOURCES) {
    const from = read(MATRIX_INKS[source])
    for (let k = 0; k < SHADES; k++) {
      const f = k / MIX_LEVELS
      const mix = from.map((v, i) => Math.round(v + (white[i]! - v) * f))
      out.push(`rgb(${mix[0]},${mix[1]},${mix[2]})`)
    }
  }
  out.push(`rgb(${white[0]},${white[1]},${white[2]})`)
  return out
}

/** The live chart: one bar a column, the newest at the right. */
type Tape = { heights: Int16Array; ups: Uint8Array; next: () => WalkPoint }

function tapeFor(cols: number, rows: number): Tape {
  const next = createWalk(rows)
  const heights = new Int16Array(cols)
  const ups = new Uint8Array(cols)
  for (let c = 0; c < cols; c++) {
    const p = next()
    heights[c] = p.height
    ups[c] = p.up ? 1 : 0
  }
  return { heights, ups, next }
}

/** One tick: the oldest column leaves at the left, a new value enters at the right. */
function advance(tape: Tape) {
  const last = tape.heights.length - 1
  tape.heights.copyWithin(0, 1)
  tape.ups.copyWithin(0, 1)
  const p = tape.next()
  tape.heights[last] = p.height
  tape.ups[last] = p.up ? 1 : 0
}

const subscribeNothing = () => () => {}

/** True in the browser once hydrated, false in the server's markup: the canvas is the browser's only, so the server
 *  (and a reader without JavaScript) gets the empty wrapper whatever the media queries say. */
function useInBrowser(): boolean {
  return useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  )
}

export function ClosingMatrix({ still }: { still: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [isReached, setReached] = useState(false)
  const browser = useInBrowser()
  const live = browser && (isReached || still)

  // The reach: the band's top past LIT_LINE, once (the how and who sections' idiom).
  useEffect(() => {
    const el = box.current
    if (!el || isReached || still) return
    const reach = () => setReached(true)
    // Without IntersectionObserver (an old engine) the band counts as reached on the next frame.
    if (typeof IntersectionObserver === 'undefined') {
      const frame = window.requestAnimationFrame(reach)
      return () => window.cancelAnimationFrame(frame)
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some(reached)) return
        observer.disconnect()
        reach()
      },
      { rootMargin: LIT_ROOT_MARGIN, threshold: 0 },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [isReached, still])

  // The matrix: measure, mask, paint, and (with motion) the loop.
  useEffect(() => {
    const el = box.current
    const cv = canvas.current
    const ctx = cv?.getContext('2d')
    if (!live || !el || !cv || !ctx) return

    const inks = palette(el)
    const lists: number[][] = Array.from({ length: BUCKETS }, () => [])
    const scratch: MorphCell = { row: 0, scale: 0, white: 0, from: 'pair' }

    let grid: MatrixGrid | null = null
    let tape: Tape | null = null
    let bars: number[][] | null = null
    let mask: LockupMask | null = null
    let image: HTMLImageElement | null = null
    let width = 0
    let height = 0
    let dpr = 1
    let size = ''

    /** The loop's clock (ms into the cycle), the tape's (ms toward the next tick), the phase on the wrapper. */
    let elapsed = 0
    let tapeClock = 0
    let shown: LoopPhase | 'still' | null = null
    let onScreen = typeof IntersectionObserver === 'undefined'
    let frame = 0
    let last = -1

    const show = (state: LoopPhase | 'still') => {
      if (state === shown) return
      shown = state
      el.dataset.loop = state
    }

    /** A cell at column `col`, row `row` (fractional while it travels), `scale` of its full size, into `bucket`. */
    const cell = (bucket: number, col: number, row: number, scale: number) => {
      if (!grid) return
      const s = grid.cell * scale
      if (s < 0.05) return
      const cx = (width - grid.cols * grid.step) / 2 + (col + 0.5) * grid.step
      const cy = height - grid.rows * grid.step + (row + 0.5) * grid.step
      const x0 = Math.round((cx - s / 2) * dpr)
      const y0 = Math.round((cy - s / 2) * dpr)
      const w = Math.round((cx + s / 2) * dpr) - x0
      const h = Math.round((cy + s / 2) * dpr) - y0
      if (w > 0 && h > 0) lists[bucket]!.push(x0, y0, w, h)
    }

    const sourceOf = (up: boolean, index: number, h: number) => SOURCES.indexOf(barInk(up, index, h))

    const paint = () => {
      ctx.clearRect(0, 0, cv.width, cv.height)
      if (!grid || !tape) return
      for (const list of lists) list.length = 0
      const { cols, rows } = grid
      const { phase, t } = phaseAt(elapsed)

      if (still || phase === 'hold') {
        // The lockup standing, white.
        if (mask) for (let c = 0; c < cols; c++) for (const r of mask.columns[c]!) cell(WHITE, c, r, 1)
      } else if (phase === 'chart' || !mask) {
        for (let c = 0; c < cols; c++) {
          const h = tape.heights[c]!
          const up = tape.ups[c] === 1
          for (let i = 0; i < h; i++) cell(sourceOf(up, i, h) * SHADES, c, rows - 1 - i, 1)
        }
      } else {
        bars ??= Array.from(tape.heights, (h) => barRows(h, rows))
        for (let c = 0; c < cols; c++) {
          const a = bars[c]!
          const b = mask.columns[c]!
          const local = columnMorph(phase, t, c, cols)
          const up = tape.ups[c] === 1
          for (let i = 0, n = Math.max(a.length, b.length); i < n; i++) {
            const m = cellAt(i, a, b, local, scratch)
            if (!m) continue
            const level = Math.round(m.white * MIX_LEVELS)
            const bucket = m.from === 'mask' || level === MIX_LEVELS ? WHITE : sourceOf(up, i, a.length) * SHADES + level
            cell(bucket, c, m.row, m.scale)
          }
        }
      }

      for (let b = 0; b < BUCKETS; b++) {
        const list = lists[b]!
        if (list.length === 0) continue
        ctx.fillStyle = inks[b]!
        for (let k = 0; k < list.length; k += 4) ctx.fillRect(list[k]!, list[k + 1]!, list[k + 2]!, list[k + 3]!)
      }
    }

    /** The lockup's cells on this grid: drawn once into a cols × rows canvas and read back. */
    const buildMask = () => {
      mask = null
      if (!image || !grid) return
      const off = document.createElement('canvas')
      off.width = grid.cols
      off.height = grid.rows
      const octx = off.getContext('2d', { willReadFrequently: true })
      if (!octx) return
      const fit = fitLockup(grid.cols, grid.rows)
      octx.imageSmoothingEnabled = true
      octx.imageSmoothingQuality = 'high'
      octx.drawImage(image, fit.x, fit.y, fit.width, fit.height)
      try {
        const data = octx.getImageData(0, 0, grid.cols, grid.rows).data
        mask = maskFromCoverage(coverageFromRgba(data, grid.cols, grid.rows), grid.cols, grid.rows)
      } catch {
        mask = null
      }
    }

    const measure = () => {
      const w = el.clientWidth
      const h = el.clientHeight
      const scale = Math.min(DPR_CAP, window.devicePixelRatio || 1)
      // The observer's first call repeats the mount's measure; a box that did not change is not redrawn.
      if (`${w}x${h}@${scale}` === size) return
      size = `${w}x${h}@${scale}`
      width = w
      height = h
      dpr = scale
      cv.width = Math.max(1, Math.round(w * scale))
      cv.height = Math.max(1, Math.round(h * scale))
      const next = matrixGrid(w, h)
      const same = grid !== null && grid.cols === next.cols && grid.rows === next.rows
      grid = next
      if (!same) {
        tape = tapeFor(next.cols, next.rows)
        bars = null
        buildMask()
      }
      paint()
    }

    /** One frame of the loop, `dt` ms after the last. */
    const step = (dt: number) => {
      let at = elapsed + dt
      // Until the letters are read, wait at the end of CHART (the tape keeps running).
      if (!mask && phaseAt(at).phase !== 'chart') at = elapsed
      elapsed = at % cycleMs
      const { phase } = phaseAt(elapsed)
      let dirty = phase === 'write' || phase === 'dissolve'
      if (phase === 'chart' && tape) {
        tapeClock += dt
        while (tapeClock >= TICK_MS) {
          tapeClock -= TICK_MS
          advance(tape)
          bars = null
          dirty = true
        }
      }
      if (phase !== shown) {
        show(phase)
        dirty = true
      }
      if (dirty) paint()
    }

    const running = () => !still && onScreen && document.visibilityState === 'visible'
    const tick = (now: number) => {
      frame = 0
      if (!running()) return
      const dt = last < 0 ? 0 : Math.min(MAX_FRAME_MS, Math.max(0, now - last))
      last = now
      step(dt)
      frame = window.requestAnimationFrame(tick)
    }
    const start = () => {
      if (frame || !running()) return
      last = -1
      frame = window.requestAnimationFrame(tick)
    }
    const stop = () => {
      if (frame) window.cancelAnimationFrame(frame)
      frame = 0
    }

    show(still ? 'still' : 'chart')
    measure()

    let alive = true
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => {
      if (!alive) return
      image = img
      buildMask()
      paint()
    }
    img.src = LOCKUP_SRC

    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    resize?.observe(el)
    const screen =
      still || typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver(
            (entries) => {
              onScreen = entries.some((e) => e.isIntersecting)
              if (onScreen) start()
              else stop()
            },
            { threshold: 0 },
          )
    screen?.observe(el)
    const visibility = () => (document.visibilityState === 'visible' ? start() : stop())
    if (!still) document.addEventListener('visibilitychange', visibility)
    start()

    return () => {
      alive = false
      img.onload = null
      stop()
      resize?.disconnect()
      screen?.disconnect()
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [live, still])

  return (
    <div ref={box} className="relative h-full w-full landing-band-fade" data-landing-closing-canvas="">
      {live ? (
        <div className="absolute inset-0" aria-hidden="true">
          <canvas ref={canvas} className="block size-full" />
        </div>
      ) : null}
    </div>
  )
}
