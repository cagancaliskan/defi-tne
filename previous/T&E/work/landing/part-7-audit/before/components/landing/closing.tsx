/* The closing (Round 3 · Stage 10, lane A; landing plan §3 row 7. REBUILT in Round 4 · landing part 5, lane L5-CLOSE,
   17 Oct 2026, as the page's set piece; REDRAWN in part 5b the same day; RECOMPOSED in part 5d; its figure REPLACED in
   part 5e; RECOMPOSED AGAIN in part 5f; MADE STILL in part 5g, lane L5G-CLOSE — docs/ui-rules.md §5 "Round 4 ·
   landing part 5 records").

   THE FOUNDER, 17 Oct 2026, shown part 5f's loop (a dot-matrix chart that wrote the lockup with its own cells): "remove
   the animations from that part. just put that exchangeof.ai logo on top and place the "transfer the AI commitment
   you wont use" and other things below it in a good design manner, no animation". So the closing is a STILL sign-off:
   ONE centred column on the third dark island, nothing in it moves, and nothing waits to be reached.

     · THE SECTION: `data-theme="dark"` with the hero's and the how section's ground and ink (GROUND), the page's own
       ground above it (`mt-24 md:mt-32`); at least 80 % of the screen tall (`min-h-[80svh]`), the column centred in it
       both ways; `py-24` at every width, so on a low window the column sets the height and fits it (THE ARITHMETIC).
       IN THE FLOW: no track, nothing sticky, nothing reads the scroll; the footer follows.
     · THE COLUMN (`[data-landing-closing-words]`, COLUMN): `max-w-4xl`, centred, its lines centred.
         1. THE LOCKUP ON TOP: the header's white Open lockup (public/brand/lockup-open-white.svg, 320 × 49 intrinsic —
            the same file the header draws at 32 px tall), an <img> with its width and height, `alt=""` (the h2 below
            is the section's name, the header's link names the brand), no role and no `data-chart`; 640 px wide on a
            wide screen (98 px tall), the column's width on a phone (342 px → 52 px tall at 390).
         2. THE MESSAGE: the h2, `landing.lede` ("Transfer the AI commitment you won't use."; Turkish "Kullanmayacağınız
            yapay zekâ taahhüdünü devredin.") — no new key — as PLAIN TEXT with the lit h2s' look (lit-letters.tsx: Geist
            light, `tracking-tight`, a 1.04 leading, the foreground ink) at `closingTitleSize`, the how and who sections'
            display line (who-for.tsx `whoTitleSize`, the same formula; a unit test holds the two equal); `max-w-[22ch]`,
            balanced (`text-balance`: never one short word alone); 56 px under the lockup. Two lines at 1440 and at
            1000, three on a phone.
         3. THE ROW (`[data-landing-closing-row]`, ROW), 40 px under the h2, centred: the door and the waitlist line on
            one line from md; on a phone it wraps — the door, then the line under it.
               – THE DOOR: Request access as the stock `secondary` Button — a fill, no border (the founder, 17 Oct 2026: "unnecessary background borders"; the outline's hairline and translucent box are gone; the page's one filled button is still the hero's) over the locale Link (the page's one filled
                 button is the hero's), 44 px, the control radius, `data-landing-cta="request-access-outline"` — one of
                 the page's two.
               – THE WAITLIST LINE: the front door's line for a person not ready for an account — "Not ready for an
                 account? Join the waitlist" → `/contact?about=waitlist`, <JoinWaitlistLine>'s markup and words
                 (components/auth/auth-card.tsx, `landing.notReady` / `landing.joinWaitlist`, `data-join-waitlist`),
                 drawn here so its link carries the page contract's `data-landing-link="waitlist"`; 44 px tall (its
                 link is), so it centres on the door's line.
     · NO ANIMATION, of any kind: no <LitLetters>, no <LitOnView>, no `data-lit`, no `.landing-rise`, no
       `--enter-delay`, no canvas and no <noscript>; the only transition is the stock Button's and the link's on hover.
       The server's markup is the page, with or without JavaScript.

   THE ARITHMETIC (py 96 + the lockup + 56 + the h2's lines at 1.04 + 40 + the row + 96):
     1440 × 900 — the lockup 640 × 98; the h2 at 65.6 px, 2 × 68.2; the row 44: the column 374.4 px, the section 720
                  (80svh), the column 172.8 px from its top and its foot.
     1000 × 540 — the lockup 640 × 98; the h2 at 48 px, 2 × 49.9; the row 44: the column 337.8 px; the section
                  96 + 337.8 + 96 = 529.8 px, taller than 80svh (432): it fits the 540 px window, 10 px to spare.
      390 × 844 — the lockup 342 × 52.4; the h2 at 36 px, 3 × 37.4; the row wraps, 44 + 12 + 44: the column 360.7 px,
                  the section 675.2 (80svh).
   Measured with Geist Light's advances (no kerning, -0.025 em): the English lede is 1217 px long at 65.6 px — on two
   balanced lines "Transfer the AI" (420) and "commitment you won't use." (782). The column is `max-w-4xl` (896 px)
   rather than `max-w-3xl`, because 768 px would set it on three lines at 1440. At 1000 the h2's 22ch (695 px) holds it
   on two (308 / 572); the Turkish lede also takes two lines at 1440 (720 / 770) and at 1000 (526 / 564).

   The weekly prices email left the landing on 17 Oct 2026 (the founder, shown the row: "remove that"); the subscribe and
   unsubscribe pages, the action and the job stay (CONNECT LIST row 34); a later entry point is open.

   The section's prose (landing.spec (f), English): "Not ready for an account?" — five words; the heading, the links and
   the door are not prose. */
import type { CSSProperties } from 'react'
import { getTranslations } from 'next-intl/server'

import { InlineLink } from '@/components/app/inline-link'
import { LETTER_EM } from '@/components/landing/lit-letters'
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import { routes } from '@/lib/routes'

/** The h2's size: the how and who sections' display line — 36 px on a phone to 72 px wide, capped so the longest word
 *  fits a phone's line (who-for.tsx `whoTitleSize`, the same formula; a unit test holds the two equal). */
export function closingTitleSize(text: string): string {
  const longest = Math.max(1, ...text.split(' ').map((w) => Array.from(w).length))
  return `min(clamp(2.25rem, 0.5rem + 4vw, 4.5rem), calc((100vw - 2rem) / ${longest * LETTER_EM}))`
}

/** The lockup on top: the header's white Open lockup, same origin, and its intrinsic size (the SVG's own width and
 *  height; a unit test reads them from the file). */
export const LOCKUP_SRC = '/brand/lockup-open-white.svg'
export const LOCKUP_SIZE = { width: 320, height: 49 } as const

/** The dark island, as the hero's and the how section's: the stage ground and ink on a `data-theme="dark"` section. */
const GROUND: CSSProperties = { backgroundColor: 'var(--landing-stage-0)', color: 'var(--landing-stage-1)' }

/** The section: at least 80 % of the screen, the column centred in it both ways; the page's ground above it. */
export const SECTION = 'mt-24 flex min-h-[80svh] w-full flex-col items-center justify-center px-6 py-24 md:mt-32'
/** The one column: the lockup, the message, the row — centred. */
export const COLUMN = 'flex w-full max-w-4xl flex-col items-center text-center'
/** The lockup: 640 px wide at most, the column's width on a phone; its height from its width and height attributes. */
export const LOCKUP = 'h-auto w-[min(100%,640px)]'
/** The message: the lit h2s' look as plain text, 56 px under the lockup. */
export const TITLE = 'm-0 mt-14 max-w-[22ch] text-balance font-light tracking-tight text-foreground'
/** The row under the h2: the door and the waitlist line on one line, centred (wrapping on a phone). */
export const ROW = 'mt-10 flex flex-wrap items-center justify-center gap-x-8 gap-y-3'

export async function Closing() {
  const l = await getTranslations('landing')
  const title = l('lede')

  return (
    <section id="closing" data-landing-section="closing" data-theme="dark" aria-labelledby="landing-closing" className={SECTION} style={GROUND}>
      <div className={COLUMN} data-landing-closing-words="">
        {/* eslint-disable-next-line @next/next/no-img-element -- a same-origin SVG at its own size; next/image would only proxy it */}
        <img src={LOCKUP_SRC} alt="" width={LOCKUP_SIZE.width} height={LOCKUP_SIZE.height} className={LOCKUP} data-landing-closing-lockup="" />
        <h2 id="landing-closing" className={TITLE} style={{ fontSize: closingTitleSize(title), lineHeight: 1.04 }}>
          {title}
        </h2>
        <div className={ROW} data-landing-closing-row="">
          <Button asChild variant="secondary" size="lg" className="h-11 rounded-lg px-4">
            <Link href={routes.auth.signup} data-landing-cta="request-access-outline">
              {l('requestAccess')}
            </Link>
          </Button>
          <p className="m-0 text-footnote/5 text-muted-foreground" data-join-waitlist="">
            {l('notReady')}{' '}
            <InlineLink href={routes.joinWaitlist()} className="inline-flex min-h-11 items-center text-footnote" data-landing-link="waitlist">
              {l('joinWaitlist')}
            </InlineLink>
          </p>
        </div>
      </div>
    </section>
  )
}
