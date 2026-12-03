'use client'

/* <ClosingScene> — the closing, the landing's set piece (the landing rebuild, part 5, 17 Oct 2026, lane L5-CLOSE;
   REDRAWN in part 5b the same day, lane L5B-CLOSE; RECOMPOSED in part 5d, lane L5D-CLOSE; its figure REPLACED in part
   5e, lane L5E-CLOSE). Part 5d made it THE SIGN-OFF — one composed screen on one centred axis, message → door → logo —
   and part 5e keeps that composition and its words and changes only the band's figure. The founder, 17 Oct 2026, shown
   the catalog's candidates for the closing: "pixel flow field may be good". So the hero's chart no longer gathers into
   the mark on a clock: the band is 21st.dev #30145 "Pixel Flow Field" (educalvolpz; components/ui/pixel-flow-field.tsx,
   installed byte for byte) shaped from OUR LOCKUP — the Open mark and "exchangeof.ai" assemble from pixels at the
   stage's foot, once, by themselves, then drift quietly and part around the pointer.

   The words, the prices form and the no-script lockup are the server's (components/landing/closing.tsx renders them and
   hands them over, as the hero's tiles are); this file lays out the section and holds the band.

     · THE THIRD AND LAST DARK ISLAND: `data-theme="dark"`, the hero's and the how section's ground and ink (GROUND, the
       same object as how-scene.tsx's). It follows the who section with the page's own ground above it (`mt-24 md:mt-32`).
       IN THE FLOW: no track, nothing sticky, nothing reads the scroll — the page below (the prices row, the footer)
       follows as any section's does.
     · THE STAGE (`data-landing-closing-stage`), `relative flex min-h-svh w-full flex-col` — at least one screen — holds:
         – THE WORDS, `relative z-10`, a centred column from the top (closing.tsx: the h2, Request access, the waitlist
           line), lit by their own <LitOnView> when they are reached;
         – THE BAND, the stage's backdrop at its foot exactly as the hero's BandFigure is: `absolute inset-x-0 bottom-0
           z-0` (`data-landing-closing-figure`), full-bleed, `max(240px, 46svh)` tall (`max(260px, 50svh)` from `md`),
           its top softened by the hero's own `.landing-band-fade` mask on the field's wrapper (the words stand over the
           band's top; the field's own dim cells already sit at a quarter of their ink, and the fade keeps that edge soft
           rather than a line of dots under the waitlist line);
         – RESERVE, the stage's padding under the words: the band's height less RESERVE_LIFT (64 px). The band is
           absolute and the padding is part of the stage's box, so the words never run more than 64 px into the band —
           its faded top — and the stage grows past one screen only when they could not otherwise keep to that (a phone
           held sideways). The lockup is centred in the band, so its nearest letters under the words column stand lower
           still (the arithmetic is work/landing/part-5e/LANE.md's: 39 px of air at 1000 × 540).
     · THE FIELD (ClosingField below): the catalog component through `next/dynamic` with `ssr: false` — a decorative
       canvas below the fold, so neither the server's markup nor the hero's bundle carries it — in the
       `data-landing-closing-canvas` wrapper. It MOUNTS when the band is reached (its top past LIT_LINE, the how and who
       sections' 65 %, lit-on-view.tsx `reached()`), because the component starts its one re-form on its first frame
       and its own observer would otherwise start it at load, below the fold. Mounted on screen, the lockup's cells fly
       in from a scatter and re-form over REFORM_MS (1.75 s), once; then the slow flow, the pointer's wake, and a pause
       whenever it is off screen or the tab is hidden — the component's own gating. Under reduced motion it mounts at
       once and draws ONE resolved still frame (the component's `useReducedMotion`), with no loop and no pointer.
     · ITS PROPS: `src` the header's white lockup with a 40-unit margin each side, same origin (public/brand/lockup-open-field.svg: 400 × 49 with a
       viewBox, so an <img> of it has an intrinsic size and is sampled; white on transparent reads as full coverage);
       `text=""` so the component's default word is never drawn (before the image decodes, or if it fails: then only
       the dim field); `colors` three of OUR neutral tokens, dim to bright, never the component's pink default —
       `--landing-stage-4` the uncovered cells (drawn at 0.24 alpha by the component), `--landing-stage-3` the
       accent, `--landing-stage-1` the ink, white; `shape="square"`; `speed` 0.6, `pointerRadius` 140, `pointerStrength`
       0.8; no `children` (the words are the band's siblings, over it). The cell step follows the band's width
       (lib/landing/closing-field.ts fieldStep, where the arithmetic is): the lockup always spans the band, so
       LOCKUP_COLUMNS (135) cells across it give its x-height (21.28 of its 320 units) nine cells — the letters read —
       capped at STEP_MAX (9 px: the brief's 6 + 3, at 1440) and floored at STEP_MIN (4 px, a phone).
     · THE PRICES ROW (`data-landing-closing-prices`, closing.tsx) is the stage's sibling, after it and still inside the
       section: the weekly prices form as a quiet row at the content edge, the last thing before the footer.
     · PHONES (< md) are the same tree: one composition, the words centred, the band at the foot, the lockup across it,
       the prices row under.
     · WITHOUT JAVASCRIPT nothing writes `data-lit`: a <noscript> rule shows the letters and the rising parts solid, and
       the band's <noscript> holds the lockup itself, an <img> contained in the band's box as the field fits it
       (closing.tsx) — never rendered with JavaScript, so the page with scripts holds no picture.

   House code under components/landing/** never imports `motion`; the catalog file does, and it lives in components/ui. */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import dynamic from 'next/dynamic'

import { LIT_ROOT_MARGIN, reached } from '@/components/landing/lit-on-view'
import { useMediaQuery } from '@/components/ui/marquee-utils/use-media-query'
import { FIELD_INKS, FIELD_MOTION, fieldCells, fieldStep, LOCKUP_SRC } from '@/lib/landing/closing-field'
import { cn } from '@/lib/utils'

/** The catalog field, loaded in the browser only and only when the band is reached (its own chunk). */
const PixelFlowField = dynamic(() => import('@/components/ui/pixel-flow-field'), { ssr: false })

export type ClosingSceneProps = {
  /** The words, rendered on the server: the lit h2, the door and the waitlist line. */
  words: ReactNode
  /** The weekly prices form's row, rendered on the server. */
  prices: ReactNode
  /** The lockup without JavaScript: a <noscript> holding the lockup's <img> (closing.tsx). */
  fallback: ReactNode
}

const REDUCE = '(prefers-reduced-motion: reduce)'

/** The dark island, as the how section's: the stage ground and ink on a `data-theme="dark"` section. */
const GROUND: CSSProperties = { backgroundColor: 'var(--landing-stage-0)', color: 'var(--landing-stage-1)' }

/** The band's height: the stage's backdrop, at its foot (a phone, then from `md`). */
export const BAND = 'h-[max(240px,46svh)] md:h-[max(260px,50svh)]'
/** How far the words may run into the band: its faded top (px). */
export const RESERVE_LIFT = 64
/** The stage's padding under the words: the band's height less RESERVE_LIFT (written out whole, so Tailwind finds the
 *  class; tests/unit/landing/closing.test.ts holds the two together). */
export const RESERVE = 'pb-[calc(max(240px,46svh)_-_64px)] md:pb-[calc(max(260px,50svh)_-_64px)]'
/** The stage: at least one screen, the words in its flow, the band at its foot. */
export const STAGE = `relative flex min-h-svh w-full flex-col ${RESERVE}`

/** Without JavaScript nothing writes `data-lit`: the letters and the rising parts solid. No quotes in the selector: the
 *  text is a <style> child. */
const NO_SCRIPT = '[data-landing-section=closing] :is(.landing-rise,.landing-lit>span>span){opacity:1!important;animation:none!important}'

/** The field in its wrapper: the band's width read by a ResizeObserver (the cell step follows it), the reach by an
 *  IntersectionObserver (once), and the catalog component mounted when both are known — at once under reduced motion. */
function ClosingField({ still }: { still: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [isReached, setReached] = useState(false)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const read = () => setWidth(el.clientWidth)
    // A ResizeObserver reports once when it starts; an engine without one reads the width on the next frame.
    if (typeof ResizeObserver === 'undefined') {
      const frame = window.requestAnimationFrame(read)
      return () => window.cancelAnimationFrame(frame)
    }
    const observer = new ResizeObserver(read)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const el = box.current
    if (!el || isReached) return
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
  }, [isReached])

  const cells = fieldCells(fieldStep(width))
  return (
    <div ref={box} className="relative h-full w-full landing-band-fade" data-landing-closing-canvas="">
      {(isReached || still) && width > 0 ? (
        <PixelFlowField
          className="h-full w-full"
          src={LOCKUP_SRC}
          text=""
          colors={FIELD_INKS}
          cellSize={cells.cellSize}
          gap={cells.gap}
          shape="square"
          speed={FIELD_MOTION.speed}
          pointerRadius={FIELD_MOTION.pointerRadius}
          pointerStrength={FIELD_MOTION.pointerStrength}
        />
      ) : null}
    </div>
  )
}

/** The band (named apart from the chart library's band component, as the hero's BandFigure is): the field, with the
 *  hero's top fade, and the no-script lockup outside the faded layer. */
function ClosingBand({ still, fallback }: { still: boolean; fallback: ReactNode }) {
  return (
    <div className={cn('absolute inset-x-0 bottom-0 z-0', BAND)} data-landing-closing-figure="">
      <ClosingField still={still} />
      {fallback}
    </div>
  )
}

export function ClosingScene({ words, prices, fallback }: ClosingSceneProps) {
  const still = useMediaQuery(REDUCE)
  return (
    <section
      id="closing"
      data-landing-section="closing"
      data-theme="dark"
      aria-labelledby="landing-closing"
      className="relative mt-24 flex w-full flex-col md:mt-32"
      style={GROUND}
    >
      <noscript>
        <style>{NO_SCRIPT}</style>
      </noscript>
      <div className={STAGE} data-landing-closing-stage="">
        {words}
        <ClosingBand still={still} fallback={fallback} />
      </div>
      {prices}
    </section>
  )
}
