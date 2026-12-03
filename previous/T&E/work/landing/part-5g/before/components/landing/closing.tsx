/* The closing (Round 3 · Stage 10, lane A; landing plan §3 row 7. REBUILT in Round 4 · landing part 5, lane L5-CLOSE,
   17 Oct 2026, as the page's set piece; REDRAWN in part 5b the same day, lane L5B-CLOSE; RECOMPOSED in part 5d, lane
   L5D-CLOSE; its figure REPLACED in part 5e, lane L5E-CLOSE; RECOMPOSED AGAIN in part 5f, lane L5F-CLOSE —
   docs/ui-rules.md §5 "Round 4 · landing part 5 records").

   The founder, 17 Oct 2026, asked what stays below the readers: "only the closing with visual show. it must be visually
   best thing the users see in the landing page of ours with trade message of "trade unused AI capacity" bla bla thing we
   have." Then, of part 5e's centred column over the pixel field: "the location and placement of assets is terrible …
   that placement of the title and button and call to action must be remaked, cuz its looking too amateurish now" —
   so part 5f mirrors the hero's grammar: the words at ONE EDGE, the figure full-bleed along the foot. The layout and the
   figure are the client <ClosingScene> (components/landing/closing-scene.tsx; the matrix components/landing/
   closing-matrix.tsx). THIS FILE renders the words and the no-script lockup on the server and hands them over:

     · THE WORDS are one block LEFT at the content edge (`[data-landing-closing-words]`, WORDS): the page's content column
       (`mx-auto w-full max-w-7xl px-6`, the edge the how and who sections keep), from max(3rem, 12svh) — the h2, then
       (`mt-8`) ONE ROW (ROW): the door and, beside it on the same line, the waitlist line; on a phone the row wraps and
       the line sits under the door. Nothing else above the band. The block is a <LitOnView> (the how and who sections'
       idiom, components/landing/lit-on-view.tsx): when its top passes LIT_LINE (65 % of the screen) it gets `data-lit`,
       once, and so does the h2's <LitLetters>.
     · THE H2 is the house message, `landing.lede` ("Transfer the AI commitment you won't use."; Turkish "Kullanmayacağınız
       yapay zekâ taahhüdünü devredin.") — no new key: the founder's "trade unused AI capacity" is that sentence, said
       with the house verb (transfer). It is the hero's signature, <LitLetters as="h2" trigger="view"> (one no-wrap
       group a word), its letters lighting when the block is reached, at `closingTitleSize` — the how and who sections'
       display line, the same formula as who-for.tsx `whoTitleSize` (a unit test holds the two equal) — `max-w-[24ch]`
       (two lines at 1440, three on a phone), its lines balanced (`text-balance`: never one short word alone).
       `closing.title` ("Bring the commitment you won't use.") has no reader and is left in place.
     · THE DOOR: Request access as the stock `outline` Button over the locale Link (the page's one filled button is the
       hero's), 44 px, the control radius, `data-landing-cta="request-access-outline"` — one of the page's two.
     · THE WAITLIST LINE: the front door's line for a person not ready for an account — "Not ready for an account? Join
       the waitlist" → `/contact?about=waitlist`, <JoinWaitlistLine>'s markup and words (components/auth/auth-card.tsx,
       `landing.notReady` / `landing.joinWaitlist`, `data-join-waitlist`), drawn here so its link carries the page
       contract's `data-landing-link="waitlist"`; 44 px tall (its link is), so it centres on the door's line.
     · THE ENTRANCE, from the block's `data-lit` (the hero's load choreography, hero-scene.tsx ENTER): the letters light
       from 0, the door rises at 600 ms and the waitlist line at 750 ms (`.landing-rise`, `--enter-delay`;
       app/globals.css, the closing's two rules under `[data-landing-closing-words][data-lit]`). The band's matrix starts
       its loop on its own reach, a little later in the scroll (closing-matrix.tsx).
     · THE LOCKUP WITHOUT JAVASCRIPT: a <noscript> in the band holding the lockup itself — the matrix's own source, the
       header's white lockup with side margins (public/brand/lockup-open-field.svg, derived), as an <img> with its
       intrinsic width and height, filling the band's box and contained in it (LOCKUP, `object-contain`: the matrix's
       own fit, the smaller of the two scales, centred). Inside <noscript> only: with JavaScript it is text, never an
       element, so the page with scripts holds no picture.

   The weekly prices email left the landing on 17 Oct 2026 (the founder, shown the row: "remove that"); the subscribe and
   unsubscribe pages, the action and the job stay (CONNECT LIST row 34); a later entry point is open.

   The section's prose (landing.spec (f), English): "Not ready for an account?" — five words; the heading, the links and
   the door are not prose. */
import type { CSSProperties } from 'react'
import { getTranslations } from 'next-intl/server'

import { InlineLink } from '@/components/app/inline-link'
import { ClosingScene } from '@/components/landing/closing-scene'
import { LETTER_EM, LitLetters } from '@/components/landing/lit-letters'
import { LitOnView } from '@/components/landing/lit-on-view'
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import { LOCKUP_SIZE, LOCKUP_SRC } from '@/lib/landing/closing-matrix'
import { routes } from '@/lib/routes'

/** The h2's size: the how and who sections' display line — 36 px on a phone to 72 px wide, capped so the longest word
 *  fits a phone's line (who-for.tsx `whoTitleSize`, the same formula; a unit test holds the two equal). */
export function closingTitleSize(text: string): string {
  const longest = Math.max(1, ...text.split(' ').map((w) => Array.from(w).length))
  return `min(clamp(2.25rem, 0.5rem + 4vw, 4.5rem), calc((100vw - 2rem) / ${longest * LETTER_EM}))`
}

/** The entrance delays from the block's `data-lit` (the `--enter-delay` idiom): the door, then the waitlist line. */
export const RISE = {
  door: { '--enter-delay': '600ms' } as CSSProperties,
  line: { '--enter-delay': '750ms' } as CSSProperties,
}

/** The words: one block at the content edge, from the top of the stage, over the band. */
export const WORDS = 'relative z-10 mx-auto w-full max-w-7xl px-6 pt-[max(3rem,12svh)]'

/** The row under the h2: the door and the waitlist line on one line (wrapping on a phone). */
export const ROW = 'mt-8 flex flex-wrap items-center gap-x-8 gap-y-3'

/** The no-script lockup, in the band: the band's box, the picture contained and centred in it — the matrix's own fit. */
export const LOCKUP = 'absolute inset-0 size-full object-contain'

export async function Closing() {
  const l = await getTranslations('landing')
  const title = l('lede')

  const words = (
    <LitOnView className={WORDS} data-landing-closing-words="">
      <LitLetters as="h2" id="landing-closing" text={title} trigger="view" size={closingTitleSize(title)} className="m-0 max-w-[24ch] text-balance" />
      <div className={ROW} data-landing-closing-row="">
        <Button asChild variant="outline" size="lg" className="landing-rise h-11 rounded-lg px-4" style={RISE.door}>
          <Link href={routes.auth.signup} data-landing-cta="request-access-outline">
            {l('requestAccess')}
          </Link>
        </Button>
        <p className="landing-rise m-0 text-footnote/5 text-muted-foreground" style={RISE.line} data-join-waitlist="">
          {l('notReady')}{' '}
          <InlineLink href={routes.joinWaitlist()} className="inline-flex min-h-11 items-center text-footnote" data-landing-link="waitlist">
            {l('joinWaitlist')}
          </InlineLink>
        </p>
      </div>
    </LitOnView>
  )

  const fallback = (
    <noscript>
      {/* eslint-disable-next-line @next/next/no-img-element -- a same-origin SVG for a reader without JavaScript; next/image would only proxy it */}
      <img src={LOCKUP_SRC} alt="" width={LOCKUP_SIZE.width} height={LOCKUP_SIZE.height} className={LOCKUP} data-landing-closing-lockup="" />
    </noscript>
  )

  return <ClosingScene words={words} fallback={fallback} />
}
