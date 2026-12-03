'use client'

/* <ClosingScene> — the closing, the landing's set piece (the landing rebuild, part 5, 17 Oct 2026, lane L5-CLOSE;
   REDRAWN in part 5b the same day, lane L5B-CLOSE). Part 5's founder line: "only the closing with visual show. it must
   be visually best thing the users see in the landing page of ours". Part 5b's, of the tape of sticks that stood in the
   right column: "the graph you created looks independent from the part it belongs, so that makes it look weird, also in
   the hero section we made this graph thing a "candle graph" I think it will be better like that. enhance the design of
   that". So THE CHART YOU MET FIRST BECOMES THE MARK: the hero's candlestick chart of the same closes is the stage's
   BACKDROP, along its foot, under the words — the hero's BandFigure idiom (components/landing/hero-scene.tsx) — and as
   the reader scrolls it gathers, candle by candle, into the Open mark standing at the band's bottom right. The canvas is
   components/landing/closing-mark.tsx, its geometry lib/landing/mark-geometry.ts.

   The words are the server's (components/landing/closing.tsx renders them — the lit h2, the outline door and the
   waitlist line at the left, the weekly prices form at the right — and the no-script drawing of the mark, and hands both
   over), as the hero's tiles are; this file lays out the stage and runs the motion.

     · THE THIRD AND LAST DARK ISLAND: `data-theme="dark"`, the hero's and the how section's ground and ink (GROUND, the
       same object as how-scene.tsx's). It follows the who section with the page's own ground above it (`mt-24 md:mt-32`).
     · THE SCROLL TREE (from `md`, motion allowed, a window at least 640 px tall): the section is a TRACK `h-[220svh]`
       holding ONE sticky stage (`sticky top-0 h-svh`, never `fixed`; no ancestor sets overflow, transform or filter —
       components/landing/landing-frame.tsx). components/landing/use-track-progress.ts writes `--p` (the share of the
       track scrolled, no curve) and `data-landing-closing-phase` field · forming · mark (closingPhase: under 0.30, to
       0.85, beyond) on the section, and hands p to the canvas. On the stage, two layers:
         – THE WORDS, `relative z-10`, top-anchored (`pt-[14svh]`, not centred, so nothing of theirs sits on the mark): the
           page's `max-w-7xl px-6` grid, two equal columns from `md` — the h2, the door and the waitlist line at the
           left; the prices form at the right, its sentence near the h2's first line.
         – THE BAND, `absolute inset-x-0 bottom-0 z-0` (`data-landing-closing-figure`): full-bleed, no gutter,
           `max(340px, 50svh)` tall from `md` (`max(300px, 46svh)` below), its top faded by the hero's own
           `.landing-band-fade` mask on the canvas's wrapper — the layer that moves — and the fade LIFTS as the mark
           forms (app/globals.css, the closing's rule: gone by p 0.70, when the first column lands at the mark's top,
           inside the fade's height). At the top of the track the band is the hero's chart, revealed stick by stick when
           reached and then still; through the track it becomes the mark, white and still at its end, under the right
           column's air; scrolled back, it comes apart.
     · THE STATIC TREE (below `md`, under reduced motion at any width, and in a window under 640 px tall, where the
       pinned stage could not hold the words over the band): no track, nothing sticky, no `--p`; the phase is `mark`. A
       `min-h-[80svh]` column: the words (`pt-20`, `md:pt-[14svh]`; on a phone the h2, the door, then the form), then
       the SAME band in the flow at the section's foot (`mt-auto`; `max(260px, 40svh)` on a phone, the scroll tree's
       height from `md`) drawing the FINISHED MARK at once — `still`, white, no loop, no fade (no chart is drawn there to
       soften, and a fade would dim the top bar). The band follows the words rather than lying under them, so on a
       short window the form can never sit on the mark.
     · WITHOUT JAVASCRIPT the scroll tree is served and a <noscript> rule lays it out the static way (no track height,
       the stage and the band in the flow, the letters and the rising parts solid, the empty canvas hidden); the
       no-script drawing in the band (three fills, closing.tsx) shows the mark at the same bottom-right box.
     · THE ENTRANCE: the words are a <LitOnView> (closing.tsx); when they reach 35 % of the viewport the h2's letters
       light (the hero's signature) and the door and the form rise in (app/globals.css `.landing-rise`, the closing's
       rules beside the who section's). Under reduced motion everything is simply there.

   House code under components/landing/** never imports `motion`. */
import { useRef, useState, type CSSProperties, type ReactNode } from 'react'

import { ClosingMark } from '@/components/landing/closing-mark'
import { progressStore, useTrackProgress, type ProgressStore } from '@/components/landing/use-track-progress'
import { useMediaQuery } from '@/components/ui/marquee-utils/use-media-query'
import { closingPhase } from '@/lib/landing/mark-geometry'
import { cn } from '@/lib/utils'

export type ClosingSceneProps = {
  /** The words, rendered on the server: the lit h2, the door and the waitlist line, the prices form. */
  words: ReactNode
  /** The mark without JavaScript: a <noscript> holding three fills (closing.tsx). */
  fallback: ReactNode
  /** The closes the hero's chart draws (app/[locale]/page.tsx), oldest first: the band's candles. */
  values: readonly number[]
}

const REDUCE = '(prefers-reduced-motion: reduce)'
const MD = '(min-width: 768px)'
/** The pinned stage must hold the words over the band (the h2, the door and the waitlist line; the form) on one screen. */
export const CLOSING_TALL = '(min-height: 640px)'
/** The attribute the phase is written to (without `data-`). */
export const CLOSING_PHASE_ATTR = 'landing-closing-phase'

/** The dark island, as the how section's: the stage ground and ink on a `data-theme="dark"` section. */
const GROUND: CSSProperties = { backgroundColor: 'var(--landing-stage-0)', color: 'var(--landing-stage-1)' }

/** The band's height: the scroll tree's backdrop, and the static tree's band in the flow (a phone, then from `md`). */
export const BAND = { pinned: 'h-[max(300px,46svh)] md:h-[max(340px,50svh)]', still: 'h-[max(260px,40svh)] md:h-[max(340px,50svh)]' } as const

/** Without JavaScript nothing writes `--p` or `data-lit`: lay the track out the static way — the stage and the band in
 *  the flow, everything solid, the empty canvas out of the way (the no-script fills draw the mark). No quotes in the
 *  selectors: the text is a <style> child. */
const NO_SCRIPT =
  '.landing-closing{height:auto!important}.landing-closing [data-landing-closing-stage]{position:relative!important;height:auto!important}' +
  '.landing-closing [data-landing-closing-layer]{padding-bottom:3rem}.landing-closing [data-landing-closing-figure]{position:relative!important}' +
  '.landing-closing [data-landing-closing-canvas]{display:none!important}' +
  '[data-landing-section=closing] :is(.landing-rise,.landing-lit>span>span){opacity:1!important;animation:none!important}'

/** The band (named apart from the chart library's band component, as the hero's BandFigure is): the canvas (with the
 *  top fade in the scroll tree), and the no-script drawing. */
function ClosingBand({ values, still, store, fallback, className }: { values: readonly number[]; still: boolean; store: ProgressStore | null; fallback: ReactNode; className: string }) {
  return (
    <div className={className} data-landing-closing-figure="">
      <ClosingMark values={values} still={still} store={store} className={cn('h-full', !still && 'landing-band-fade')} />
      {fallback}
    </div>
  )
}

export function ClosingScene({ words, fallback, values }: ClosingSceneProps) {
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
        className="mt-24 flex min-h-[80svh] w-full flex-col md:mt-32"
        style={GROUND}
      >
        <div className="relative z-10 w-full pb-12 pt-20 md:pt-[14svh]" data-landing-closing-layer="">
          {words}
        </div>
        <ClosingBand values={values} still store={null} fallback={fallback} className={cn('relative mt-auto w-full', BAND.still)} />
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
      <div ref={stage} className="sticky top-0 h-svh w-full" data-landing-closing-stage="">
        <div className="relative z-10 w-full pt-[14svh]" data-landing-closing-layer="">
          {words}
        </div>
        <ClosingBand values={values} still={false} store={store} fallback={fallback} className={cn('absolute inset-x-0 bottom-0 z-0', BAND.pinned)} />
      </div>
    </section>
  )
}
