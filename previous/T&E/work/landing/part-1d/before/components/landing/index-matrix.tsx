'use client'

/* <IndexMatrix> — the hero's figure: the price index drawn as an LED dot matrix (the landing
   rebuild, part 1c, 16 Oct 2026; openhome's pixel-field figure, with our own subject). A thin client
   wrapper over the catalog's `unlumen/matrix` #24868 (components/ui/matrix.tsx, written verbatim —
   docs/ui-rules.md §5): the catalog draws, this file sizes it and feeds it frames.

     · THE DATA is the series the page hands over (app/[locale]/page.tsx: the OpenAI GC index of the
       frozen sample, lib/landing/sample.json — an estimate, never a published price), as numbers:
       the brightness of a pixel is not money and nothing here prints it. lib/landing/matrix-frames.ts
       turns it into frames: one column a day, lit from the bottom, the top pixel brightest (the
       catalog glows only a pixel above 0.5, so only each column's cap glows).
     · THE FIELD is 24 rows; its columns are as many as the box fits. From `md` a pixel is 10 px with
       a 3 px gap (309 px tall; 92 columns in the 1200 px box at 1440), below it 6 px with 2 px (190 px;
       45 columns at 390). The box is measured with a ResizeObserver, and its height is set by the
       same breakpoint in CSS, so nothing moves when the matrix arrives after hydration.
     · THE MOTION. The field draws in column by column over two seconds (48 frames at 24 fps) and
       holds (`loop={false}`). It waits until 1.6 s after the navigation started — the title's letters
       begin at 1.2 s (components/landing/lit-letters.tsx), and openhome's figure follows its h1 by
       about 0.4 s. Until then the catalog shows frame 0, the empty field.
     · REDUCED MOTION draws the last frame as a still (`pattern`), and the catalog's own transitions
       are collapsed by the reduced-motion block of app/globals.css.
     · THE PALETTE. Lit pixels are the brand's light tint (`--landing-stage-2`), off pixels a faint
       neutral (`--landing-stage-3`). The catalog paints an off pixel from `--muted-foreground` at its
       own 20 % (10 % on a dark page) and never reads `palette.off`, so this wrapper also points
       `--muted-foreground` at the stage's neutral on its own element — a theme variable on our
       element, the D2 precedent (`--font-serif`); the catalog file is untouched.
     · THE ONE CHART. The wrapper carries `data-chart` (tests/perimeter/boxes-and-charts.test.ts
       CHART_FILES, e2e/budgets.ts CHART_ROUTES 'home'); the catalog's root is `role="img"` named by
       `landing.hero.figureLabel`, so the budget harness counts one chart (it keeps the outermost).
       No digit is drawn.

   House code never imports `motion` (tests/perimeter/landing-truth.test.ts (c)); this file imports
   the catalog file and the marquee's media-query hook, like every landing piece. */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'

import { useMediaQuery } from '@/components/ui/marquee-utils/use-media-query'
import { Matrix } from '@/components/ui/matrix'
import { matrixFrames } from '@/lib/landing/matrix-frames'

export const MATRIX_ROWS = 24
export const MATRIX_FPS = 24
/** Two seconds at 24 fps. */
export const MATRIX_DRAW_IN = 48
/** When the field starts to draw, in ms after the navigation began. */
export const MATRIX_START_MS = 1600
/** The pixel and the gap from `md` (768 px) up, and below it. */
export const MATRIX_WIDE = { size: 10, gap: 3 } as const
export const MATRIX_NARROW = { size: 6, gap: 2 } as const

const REDUCE = '(prefers-reduced-motion: reduce)'
const MD = '(min-width: 768px)'

const PALETTE = { on: 'var(--landing-stage-2)', off: 'var(--landing-stage-3)' }
/** Off pixels: the catalog reads `--muted-foreground` (see the header). */
const OFF_PIXELS = { '--muted-foreground': 'var(--landing-stage-3)' } as CSSProperties

/** How many columns of `size` px with `gap` px between them fit in `width` px. */
export function colsFor(width: number, size: number, gap: number): number {
  if (width <= 0) return 0
  return Math.max(0, Math.floor((width + gap) / (size + gap)))
}

export function IndexMatrix({ values, label }: { values: readonly number[]; label: string }) {
  const reduced = useMediaQuery(REDUCE)
  const wide = useMediaQuery(MD, { defaultValue: true })
  const { size, gap } = wide ? MATRIX_WIDE : MATRIX_NARROW

  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [started, setStarted] = useState(false)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const read = () => setWidth(Math.floor(el.getBoundingClientRect().width))
    read()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(read)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    // Counted from mount, as the letters' CSS animation-delay is counted from their first paint.
    const timer = window.setTimeout(() => setStarted(true), MATRIX_START_MS)
    return () => window.clearTimeout(timer)
  }, [])

  const cols = colsFor(width, size, gap)
  const { frames, final } = useMemo(() => matrixFrames({ values, rows: MATRIX_ROWS, cols, drawInFrames: MATRIX_DRAW_IN }), [values, cols])

  return (
    <div ref={box} className="flex h-[190px] w-full max-w-[1200px] shrink-0 justify-center md:h-[309px]" style={OFF_PIXELS} data-chart="" data-landing-figure="">
      {cols === 0 ? null : reduced ? (
        <Matrix rows={MATRIX_ROWS} cols={cols} pattern={final} size={size} gap={gap} palette={PALETTE} ariaLabel={label} />
      ) : (
        <Matrix
          rows={MATRIX_ROWS}
          cols={cols}
          frames={frames}
          fps={MATRIX_FPS}
          loop={false}
          autoplay={started}
          size={size}
          gap={gap}
          palette={PALETTE}
          ariaLabel={label}
        />
      )}
    </div>
  )
}
