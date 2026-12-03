'use client'

/* <ClosingScene> — the closing, the landing's set piece (the landing rebuild, part 5, 17 Oct 2026, lane L5-CLOSE;
   REDRAWN in part 5b the same day, lane L5B-CLOSE; RECOMPOSED in part 5d, lane L5D-CLOSE). Part 5's founder line: "only
   the closing with visual show. it must be visually best thing the users see in the landing page of ours". Part 5b's:
   the figure must belong to the stage and be the hero's "candle graph". Part 5d's, of the words top-left, the form
   top-right and the mark bottom-right of a 220svh track: "now it appears but the design can be better. it looks like you
   randomly places assets here, and also that morph into the T&E logo from candle graph is requiring too much scroll, it
   can be a one time only animation which happens automatically maybe. redesign please". So: THE SIGN-OFF — ONE
   composed screen on ONE centred axis, message → door → logo, and the chart-to-mark event plays once, by itself, when
   the stage is reached (components/landing/closing-mark.tsx, its clock lib/landing/closing-clock.ts).

   The words, the prices form and the no-script drawing are the server's (components/landing/closing.tsx renders them and
   hands them over, as the hero's tiles are); this file lays out the section.

     · THE THIRD AND LAST DARK ISLAND: `data-theme="dark"`, the hero's and the how section's ground and ink (GROUND, the
       same object as how-scene.tsx's). It follows the who section with the page's own ground above it (`mt-24 md:mt-32`).
       IN THE FLOW: no track, nothing sticky, nothing reads the scroll — the page below (the prices row, the footer)
       follows as any section's does. `data-landing-closing-phase` is `field` at render; the clock writes field ·
       forming · mark and `--p` (never at render).
     · THE STAGE (`data-landing-closing-stage`), `relative flex min-h-svh w-full flex-col` — at least one screen — holds:
         – THE WORDS, `relative z-10`, a centred column from the top (closing.tsx: the h2, Request access, the waitlist
           line);
         – THE BAND, the stage's backdrop at its foot exactly as the hero's BandFigure is: `absolute inset-x-0 bottom-0
           z-0` (`data-landing-closing-figure`), full-bleed, `max(240px, 46svh)` tall (`max(260px, 50svh)` from `md`),
           its top faded by the hero's own `.landing-band-fade` mask on the canvas's wrapper, which LIFTS as the mark
           forms (app/globals.css, the closing's rule on `--p`). The chart runs along it; the mark forms in its MIDDLE,
           under the words (lib/landing/mark-geometry.ts markLayout);
         – RESERVE, the stage's padding under the words: the band's height less RESERVE_LIFT (64 px). The band is
           absolute and the padding is part of the stage's box, so the stage grows past one screen only when the words
           and the mark could not otherwise keep WORDS_GAP (32 px) between them (a phone held sideways); on an ordinary
           window — 1000 × 540 included — the padding binds nowhere (mark-geometry.ts, the arithmetic).
     · THE PRICES ROW (`data-landing-closing-prices`, closing.tsx) is the stage's sibling, after it and still inside the
       section: the weekly prices form as a quiet row at the content edge, the last thing before the footer.
     · PHONES (< md) are the same tree: one composition, the words centred, the band at the foot, the mark centred at
       the content width, the prices row under. REDUCED MOTION: the same tree, the mark drawn at once (`still`), the
       words solid (the CSS moves nothing under reduced motion).
     · WITHOUT JAVASCRIPT nothing writes `data-lit`: a <noscript> rule shows the letters and the rising parts solid; the
       empty canvas is transparent, and the no-script drawing (three fills, closing.tsx) stands in the mark's centred box
       outside the faded layer.

   House code under components/landing/** never imports `motion`. */
import type { CSSProperties, ReactNode } from 'react'

import { ClosingMark } from '@/components/landing/closing-mark'
import { useMediaQuery } from '@/components/ui/marquee-utils/use-media-query'
import { cn } from '@/lib/utils'

export type ClosingSceneProps = {
  /** The words, rendered on the server: the lit h2, the door and the waitlist line. */
  words: ReactNode
  /** The weekly prices form's row, rendered on the server. */
  prices: ReactNode
  /** The mark without JavaScript: a <noscript> holding three fills (closing.tsx). */
  fallback: ReactNode
  /** The closes the hero's chart draws (app/[locale]/page.tsx), oldest first: the band's candles. */
  values: readonly number[]
}

const REDUCE = '(prefers-reduced-motion: reduce)'

/** The dark island, as the how section's: the stage ground and ink on a `data-theme="dark"` section. */
const GROUND: CSSProperties = { backgroundColor: 'var(--landing-stage-0)', color: 'var(--landing-stage-1)' }

/** The band's height: the stage's backdrop, at its foot (a phone, then from `md`). */
export const BAND = 'h-[max(240px,46svh)] md:h-[max(260px,50svh)]'
/** The stage's padding under the words: the band's height less RESERVE_LIFT (64 px = MARK_AIR − WORDS_GAP,
 *  lib/landing/mark-geometry.ts), so the mark's top never comes within WORDS_GAP of the words. */
export const RESERVE = 'pb-[calc(max(240px,46svh)_-_64px)] md:pb-[calc(max(260px,50svh)_-_64px)]'
/** The stage: at least one screen, the words in its flow, the band at its foot. */
export const STAGE = `relative flex min-h-svh w-full flex-col ${RESERVE}`

/** Without JavaScript nothing writes `data-lit`: the letters and the rising parts solid. No quotes in the selector: the
 *  text is a <style> child. */
const NO_SCRIPT = '[data-landing-section=closing] :is(.landing-rise,.landing-lit>span>span){opacity:1!important;animation:none!important}'

/** The band (named apart from the chart library's band component, as the hero's BandFigure is): the canvas, with the
 *  hero's top fade, and the no-script drawing outside the faded layer. */
function ClosingBand({ values, still, fallback }: { values: readonly number[]; still: boolean; fallback: ReactNode }) {
  return (
    <div className={cn('absolute inset-x-0 bottom-0 z-0', BAND)} data-landing-closing-figure="">
      <ClosingMark values={values} still={still} className="h-full landing-band-fade" />
      {fallback}
    </div>
  )
}

export function ClosingScene({ words, prices, fallback, values }: ClosingSceneProps) {
  const still = useMediaQuery(REDUCE)
  return (
    <section
      id="closing"
      data-landing-section="closing"
      data-theme="dark"
      data-landing-closing-phase="field"
      aria-labelledby="landing-closing"
      className="relative mt-24 flex w-full flex-col md:mt-32"
      style={GROUND}
    >
      <noscript>
        <style>{NO_SCRIPT}</style>
      </noscript>
      <div className={STAGE} data-landing-closing-stage="">
        {words}
        <ClosingBand values={values} still={still} fallback={fallback} />
      </div>
      {prices}
    </section>
  )
}
