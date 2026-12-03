'use client'

/* <ClosingScene> — the closing, the landing's set piece (the landing rebuild, part 5, 17 Oct 2026, lane L5-CLOSE;
   REDRAWN in part 5b the same day, lane L5B-CLOSE; RECOMPOSED in part 5d, lane L5D-CLOSE; its figure REPLACED in part
   5e, lane L5E-CLOSE; RECOMPOSED AGAIN and its figure REBUILT in part 5f, lane L5F-CLOSE — docs/ui-rules.md §5).

   THE FOUNDER (17 Oct 2026), shown part 5e: "the animation is great but the location and placement of assets is
   terrible … Instead of making the animation responsive to our mouse, make it automatically repeating animation which
   represents the trading graphs but writing exchangeof.ai with themselves. Also that placement of the title and button
   and call to action must be remaked, cuz its looking too amateurish now". And of the prices row: "remove that". So:
   the hero's grammar, mirrored — the words at one edge, the figure full-bleed along the foot — and the figure is the
   house matrix (components/landing/closing-matrix.tsx): a live dot-matrix chart that, on its own clock, writes the
   lockup with its own cells, holds it, and goes back to being a chart, forever while it is on screen. No pointer.

   The words and the no-script lockup are the server's (components/landing/closing.tsx renders them and hands them over,
   as the hero's tiles are); this file lays out the section and holds the band.

     · THE THIRD AND LAST DARK ISLAND: `data-theme="dark"`, the hero's and the how section's ground and ink (GROUND).
       It follows the who section with the page's own ground above it (`mt-24 md:mt-32`). IN THE FLOW: no track,
       nothing sticky, nothing reads the scroll; the footer follows.
     · THE STAGE (`data-landing-closing-stage`), `relative flex min-h-svh w-full flex-col` — at least one screen — holds:
         – THE WORDS, `relative z-10`, LEFT at the content edge from the top (closing.tsx: the h2, then ONE row — the
           door and the waitlist line side by side), lit by their own <LitOnView> when they are reached;
         – THE BAND, the stage's backdrop at its foot exactly as the hero's BandFigure is: `absolute inset-x-0 bottom-0
           z-0` (`data-landing-closing-figure`), full-bleed, `max(300px, 52svh)` tall (`max(340px, 56svh)` from `md`:
           the loop is the show, so taller than part 5e's), its top softened by the hero's `.landing-band-fade` on the
           matrix's wrapper;
         – RESERVE, the stage's padding under the words: the band's height less RESERVE_LIFT (64 px). The band is
           absolute and the padding is part of the stage's box, so the words never run more than 64 px into the band —
           its faded top — and the stage grows past one screen only when they could not otherwise keep to that.
     · THE ARITHMETIC (the words: pt max(3rem, 12svh) + the h2's lines at 1.04 + mt-8 + the 44 px row):
         1440 × 900 — words 108 + 2 × 68.2 + 32 + 44 = 320 px; the band 504 px from y 396 (76 px clear of the words);
                      the lockup 1440 × 176 px centred in it from y 560: 239 px under the words, its first glyph 257.
         1000 × 540 — words 64.8 + 2 × 49.9 + 32 + 44 = 241 px; the band 340 px from y 200 (the words run 41 px into
                      its faded top, at most 40 % of its ink there); the lockup 1000 × 122.5 px from y 309: 68 px under
                      the words, its first glyph 81.
          390 × 844 — words 101 + 3 × 37.4 + 32 + 100 (the row wraps: the door, then the line) = 346 px; the band 439 px
                      from y 405 (59.5 px clear); the lockup 390 × 48 px from y 601.
     · PHONES (< md) are the same tree: the words at the edge, the band at the foot, the matrix across it.
     · WITHOUT JAVASCRIPT nothing writes `data-lit`: a <noscript> rule shows the letters and the rising parts solid, and
       the band's <noscript> holds the lockup itself, an <img> contained in the band's box (closing.tsx) — never
       rendered with JavaScript, so the page with scripts holds no picture.

   The weekly prices email left the landing on 17 Oct 2026 (the founder, shown the row: "remove that"); the subscribe and
   unsubscribe pages, the action and the job stay (CONNECT LIST row 34); a later entry point is open.

   House code under components/landing/** never imports `motion`. */
import type { CSSProperties, ReactNode } from 'react'

import { ClosingMatrix } from '@/components/landing/closing-matrix'
import { useMediaQuery } from '@/components/ui/marquee-utils/use-media-query'
import { cn } from '@/lib/utils'

export type ClosingSceneProps = {
  /** The words, rendered on the server: the lit h2, then the row — the door and the waitlist line. */
  words: ReactNode
  /** The lockup without JavaScript: a <noscript> holding the lockup's <img> (closing.tsx). */
  fallback: ReactNode
}

const REDUCE = '(prefers-reduced-motion: reduce)'

/** The dark island, as the how section's: the stage ground and ink on a `data-theme="dark"` section. */
const GROUND: CSSProperties = { backgroundColor: 'var(--landing-stage-0)', color: 'var(--landing-stage-1)' }

/** The band's height: the stage's backdrop, at its foot (a phone, then from `md`). */
export const BAND = 'h-[max(300px,52svh)] md:h-[max(340px,56svh)]'
/** How far the words may run into the band: its faded top (px). */
export const RESERVE_LIFT = 64
/** The stage's padding under the words: the band's height less RESERVE_LIFT (written out whole, so Tailwind finds the
 *  class; tests/unit/landing/closing.test.ts holds the two together). */
export const RESERVE = 'pb-[calc(max(300px,52svh)_-_64px)] md:pb-[calc(max(340px,56svh)_-_64px)]'
/** The stage: at least one screen, the words in its flow, the band at its foot. */
export const STAGE = `relative flex min-h-svh w-full flex-col ${RESERVE}`

/** Without JavaScript nothing writes `data-lit`: the letters and the rising parts solid. No quotes in the selector: the
 *  text is a <style> child. */
const NO_SCRIPT = '[data-landing-section=closing] :is(.landing-rise,.landing-lit>span>span){opacity:1!important;animation:none!important}'

/** The band (named apart from the chart library's band component, as the hero's BandFigure is): the matrix, with the
 *  hero's top fade on its wrapper, and the no-script lockup outside the faded layer. */
function ClosingBand({ still, fallback }: { still: boolean; fallback: ReactNode }) {
  return (
    <div className={cn('absolute inset-x-0 bottom-0 z-0', BAND)} data-landing-closing-figure="">
      <ClosingMatrix still={still} />
      {fallback}
    </div>
  )
}

export function ClosingScene({ words, fallback }: ClosingSceneProps) {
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
    </section>
  )
}
