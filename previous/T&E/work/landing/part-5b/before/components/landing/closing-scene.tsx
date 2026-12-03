'use client'

/* <ClosingScene> — the closing, the landing's set piece (the landing rebuild, part 5, 17 Oct 2026, lane L5-CLOSE). The
   founder, the same day, asked what stays below the readers: "only the closing with visual show. it must be visually best
   thing the users see in the landing page of ours with trade message of "trade unused AI capacity" bla bla thing we
   have." So the closing carries the house message — `landing.lede`, "Transfer the AI commitment you won't use." — beside
   the page's one visual EVENT after the hero: THE MARKET BECOMES THE MARK. A tape of 144 sticks, the hero chart's
   vocabulary, stands in a field and, as the reader scrolls, flies stick by stick into the Open mark (the three bars the
   founder reads as a graph), white and still at the end of the track; scrolled back, the mark comes apart. The canvas is
   components/landing/closing-mark.tsx, its geometry lib/landing/mark-geometry.ts.

   The words are the server's (components/landing/closing.tsx renders them — the lit h2, the outline door, the waitlist
   line, the weekly prices form — and the no-script drawing of the mark, and hands both over), as the hero's tiles are;
   this file lays them out and runs the motion.

     · THE THIRD AND LAST DARK ISLAND: `data-theme="dark"`, the hero's and the how section's ground and ink (GROUND, the
       same object as how-scene.tsx's; hero-scene.tsx's GROUND with the stage's ink). It follows the who section with
       the page's own ground above it (`mt-24 md:mt-32`).
     · THE SCROLL TREE (from `md`, motion allowed, a window at least 640 px tall): the section is a TRACK `h-[220svh]`
       holding ONE sticky stage (`sticky top-0 h-svh`, never `fixed`; no ancestor sets overflow, transform or filter —
       components/landing/landing-frame.tsx). components/landing/use-track-progress.ts writes `--p` (the share of the
       track scrolled, no curve) and `data-landing-closing-phase` field · forming · mark (lib/landing/mark-geometry.ts
       closingPhase: under 0.30, to 0.85, beyond) on the section, and hands p to the canvas. The stage is the page's
       grammar: a grid, `max-w-7xl px-6`, `1fr` / `1.2fr`, centred on the row — the WORDS LEFT, THE MARK RIGHT (the
       canvas `min(56svh, 520px)` tall, its column's width).
     · THE STATIC TREE (below `md`, under reduced motion at any width, and in a window under 640 px tall, where the
       pinned stage could not hold the words): no track, nothing sticky, no `--p`; the phase is `mark`. The words, then
       the mark FINISHED at once — the same canvas, `still`, white, no loop — in the flow (`h-[40svh] min-h-[220px]` on
       a phone, the scroll tree's height from `md`), stacked `gap-10` with `py-20` on a phone and side by side from
       `md`. A still canvas rather than the three no-script bars: it draws the mark made of its sticks, the same object
       the scroll tree ends on.
     · WITHOUT JAVASCRIPT the scroll tree is served and a <noscript> rule lays it out the static way (no track height,
       the stage in the flow, the letters and the rising parts solid, the empty canvas hidden); the no-script drawing in
       the mark column (three fills, closing.tsx) shows the mark.
     · THE ENTRANCE: the words block is a <LitOnView> (closing.tsx); when it reaches 35 % of the viewport the h2's letters
       light (the hero's signature) and the door and the form rise in (app/globals.css `.landing-rise`, the closing's
       rules beside the who section's). Under reduced motion everything is simply there.

   House code under components/landing/** never imports `motion`. */
import { useRef, useState, type CSSProperties, type ReactNode } from 'react'

import { ClosingMark } from '@/components/landing/closing-mark'
import { progressStore, useTrackProgress, type ProgressStore } from '@/components/landing/use-track-progress'
import { useMediaQuery } from '@/components/ui/marquee-utils/use-media-query'
import { closingPhase } from '@/lib/landing/mark-geometry'

export type ClosingSceneProps = {
  /** The words block, rendered on the server: the lit h2, the door, the waitlist line, the prices form. */
  words: ReactNode
  /** The mark without JavaScript: a <noscript> holding three fills (closing.tsx). */
  fallback: ReactNode
}

const REDUCE = '(prefers-reduced-motion: reduce)'
const MD = '(min-width: 768px)'
/** The pinned stage must hold the words (the h2, the door, the waitlist line and the form: about 600 px) on one screen. */
export const CLOSING_TALL = '(min-height: 640px)'
/** The attribute the phase is written to (without `data-`). */
export const CLOSING_PHASE_ATTR = 'landing-closing-phase'

/** The dark island, as the how section's: the stage ground and ink on a `data-theme="dark"` section. */
const GROUND: CSSProperties = { backgroundColor: 'var(--landing-stage-0)', color: 'var(--landing-stage-1)' }

/** The canvas's box: the scroll tree's, and the static tree's on a phone then from `md`. */
export const MARK_BOX = { pinned: 'h-[min(56svh,520px)]', still: 'h-[40svh] min-h-[220px] md:h-[min(56svh,520px)]' } as const

/** The stage's grid: one column on a phone (no script), words left and the mark right from `md`. */
const GRID = 'mx-auto grid w-full max-w-7xl grid-cols-1 items-center gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] md:gap-12'

/** Without JavaScript nothing writes `--p` or `data-lit`: lay the track out the static way, everything solid, the empty
 *  canvas out of the way (the no-script fills draw the mark). No quotes in the selectors: the text is a <style> child. */
const NO_SCRIPT =
  '.landing-closing{height:auto!important}.landing-closing [data-landing-closing-stage]{position:relative!important;height:auto!important}' +
  '.landing-closing [data-landing-closing-canvas]{display:none!important}' +
  '[data-landing-section=closing] :is(.landing-rise,.landing-lit>span>span){opacity:1!important;animation:none!important}'

/** The mark's column: the canvas, and the no-script drawing. */
function MarkColumn({ still, store, fallback }: { still: boolean; store: ProgressStore | null; fallback: ReactNode }) {
  return (
    <div className="min-w-0" data-landing-closing-mark="">
      <ClosingMark still={still} store={store} className={still ? MARK_BOX.still : MARK_BOX.pinned} />
      {fallback}
    </div>
  )
}

export function ClosingScene({ words, fallback }: ClosingSceneProps) {
  const reduced = useMediaQuery(REDUCE)
  const wide = useMediaQuery(MD, { defaultValue: true })
  const tall = useMediaQuery(CLOSING_TALL, { defaultValue: true })
  const pinned = !reduced && wide && tall
  const section = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const [store] = useState(progressStore)
  useTrackProgress(pinned, { section, stage }, { attr: CLOSING_PHASE_ATTR, phaseOf: closingPhase, store })

  if (!pinned) {
    return (
      <section
        id="closing"
        data-landing-section="closing"
        data-theme="dark"
        data-landing-closing="static"
        data-landing-closing-phase="mark"
        aria-labelledby="landing-closing"
        className="mt-24 w-full px-4 py-20 md:mt-32 md:px-6"
        style={GROUND}
      >
        <div className={GRID}>
          {words}
          <MarkColumn still store={null} fallback={fallback} />
        </div>
      </section>
    )
  }

  return (
    <section
      ref={section}
      id="closing"
      data-landing-section="closing"
      data-theme="dark"
      data-landing-closing="scroll"
      data-landing-closing-phase="field"
      aria-labelledby="landing-closing"
      className="landing-closing relative mt-24 h-[220svh] w-full md:mt-32"
      style={GROUND}
    >
      <noscript>
        <style>{NO_SCRIPT}</style>
      </noscript>
      <div ref={stage} className="sticky top-0 flex h-svh w-full items-center px-6 py-16" data-landing-closing-stage="">
        <div className={GRID}>
          {words}
          <MarkColumn still={false} store={store} fallback={fallback} />
        </div>
      </div>
    </section>
  )
}
