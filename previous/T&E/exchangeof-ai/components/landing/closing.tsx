/* The closing (Round 3 · Stage 10, lane A; landing plan §3 row 7. REBUILT in Round 4 · landing part 5, lane L5-CLOSE,
   17 Oct 2026, as the page's set piece; REDRAWN in part 5b the same day; RECOMPOSED in part 5d; its figure REPLACED in
   part 5e; RECOMPOSED AGAIN in part 5f; MADE STILL in part 5g, lane L5G-CLOSE — docs/ui-rules.md §5 "Round 4 ·
   landing part 5 records"; the shared door and the fees line added in part 7, lane C, 17 Oct 2026 — the landing
   audit's ranks 1, 5 and 9).

   THE FOUNDER, 17 Oct 2026, shown part 5f's loop (a dot-matrix chart that wrote the lockup with its own cells): "remove
   the animations from that part. just put that exchangeof.ai logo on top and place the "transfer the AI commitment
   you wont use" and other things below it in a good design manner, no animation". So the closing is a STILL sign-off:
   ONE centred column on the third dark island, nothing in it moves, and nothing waits to be reached.

     · THE SECTION: `data-theme="dark"` with the hero's and the how section's ground and ink (GROUND), the page's own
       ground above it (`mt-24 md:mt-32`); at least 80 % of the screen tall (`min-h-[80svh]`), the column centred in it
       both ways; `py-18` at every width (72 px: part 7 took the fees line's 42 px out of part 5g's `py-24`, 24 px a
       side, so the column still fits a 540 px window), so on a low window the column sets the height and fits it (THE
       ARITHMETIC).
       IN THE FLOW: no track, nothing sticky, nothing reads the scroll; the footer follows.
     · THE COLUMN (`[data-landing-closing-words]`, COLUMN): `max-w-4xl`, centred, its lines centred; four children.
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
               – THE DOOR: Request access through the landing's shared <Door> (components/landing/door.tsx, part 7:
                 the stock `secondary` Button with the landing's own fill, `.landing-door` — a fill, never a border;
                 the page's one filled button is still the hero's) over the locale Link, 44 px, the control radius,
                 `data-landing-cta="request-access-outline"` — one of the page's two.
               – THE WAITLIST LINE: the front door's line for a person not ready for an account — "Not ready to
                 apply? Join the waitlist" → `/contact?about=waitlist` (part 7, the audit's rank 9: "Not ready for an
                 account?" read as the same ask as the door; "apply" names the heavy path with the product's own word),
                 <JoinWaitlistLine>'s markup and words (components/auth/auth-card.tsx, `landing.notReady` /
                 `landing.joinWaitlist`, `data-join-waitlist`), drawn here so its link carries the page contract's
                 `data-landing-link="waitlist"`; 44 px tall (its link is), so it centres on the door's line. At the
                 landing's LINE step since part 9 (`landing-t-line`: 17.1 px at 1000, 18.6 at 1440, 19.6 at 1728, 16
                 on a phone; `text-footnote/5` before), the link inheriting it.
         4. THE FEES LINE (`[data-landing-closing-fees]`, FEES; part 7, the audit's rank 5: nothing on the page said what
            the service costs, right where the finance lead's doubt peaks), 24 px under the row: ONE still line —
            "Sellers pay a share only when a transfer completes." (`landing.closing.fees`) and a plain <InlineLink> "Fees"
            (`landing.closing.feesLink`, weight and arrow, no line) to `/method#fees`, `data-landing-link="fees"`;
            the landing's LABEL step since part 9 (`landing-t-label`, muted, a 1.4 leading: 14.8 px at 1000, 15.7 at
            1440, 16.3 at 1728, 14 on a phone; `text-footnote`, 13/18, before). One line from md (399 px in English at
            1000, 412 in Turkish, in the 896 px column); two on a phone (377 and 390 px at 14 px in a 342 px column).
     · NO ANIMATION, of any kind: no <LitLetters>, no <LitOnView>, no `data-lit`, no `.landing-rise`, no
       `--enter-delay`, no canvas and no <noscript>; the only transition is the stock Button's and the link's on hover.
       The server's markup is the page, with or without JavaScript.

   THE ARITHMETIC (py 72 + the lockup + 56 + the h2's lines at 1.04 + 40 + the row + 24 + the fees line's lines at the
   label step's 1.4 leading + 72; part 9 — the waitlist line's larger step leaves the row at 44, its link's box):
     1728 × 975 — the lockup 640 × 98; the h2 at 72 px, 2 × 74.9; the row 44; the fees line 24 + 22.8: the column
                  434.5 px, the section 780 (80svh), the column 172.7 px from its top and its foot.
     1440 × 900 — the lockup 640 × 98; the h2 at 65.6 px, 2 × 68.2; the row 44; the fees line 24 + 22.0: the column
                  420.4 px (416.4 before), the section 720 (80svh), the column 149.8 px from its top and its foot.
     1000 × 540 — the lockup 640 × 98; the h2 at 48 px, 2 × 49.9; the row 44; the fees line 24 + 20.7: the column
                  382.6 px (379.8 before); the section 72 + 382.6 + 72 = 526.6 px, taller than 80svh (432): it fits the
                  540 px window, 13.4 px to spare (part 7's 523.8, 16.2; part 5g's 529.8, 10.2).
      390 × 844 — the lockup 342 × 52.4; the h2 at 36 px, 3 × 37.4; the row wraps, 44 + 12 + 44 (in Turkish the
                  waitlist line takes two lines at 16 px, as it did at 13: 44 + 12 + 23.2 + 44); the fees line on two
                  lines, 24 + 2 × 19.6: the column 423.9 px (420.7 before), the section 675.2 (80svh), the column 125.7
                  px from its top and its foot.
   Measured with Geist Light's advances (no kerning, -0.025 em): the English lede is 1217 px long at 65.6 px — on two
   balanced lines "Transfer the AI" (420) and "commitment you won't use." (782). The column is `max-w-4xl` (896 px)
   rather than `max-w-3xl`, because 768 px would set it on three lines at 1440. At 1000 the h2's 22ch (695 px) holds it
   on two (308 / 572); the Turkish lede also takes two lines at 1440 (720 / 770) and at 1000 (526 / 564).

   The weekly prices email left the landing on 17 Oct 2026 (the founder, shown the row: "remove that"); the subscribe and
   unsubscribe pages, the action and the job stay (CONNECT LIST row 34); a later entry point is open.

   The section's prose (landing.spec (f), English): "Not ready to apply?" and "Sellers pay a share only when a transfer
   completes." — four and nine words, thirteen in all, under the section's thirty; the heading, the links and the door
   are not prose.

   Catalog searched for the fees line (17 Oct 2026, part 7: "footnote fine print line with inline link under CTA"):
   #19261, #26016 and #34934 draw an underline (banned), #19343 and #18653 move (the closing is still); the house
   <InlineLink> is the answer, as it was in part 5. */
import type { CSSProperties } from 'react'
import { getTranslations } from 'next-intl/server'

import { InlineLink } from '@/components/app/inline-link'
import { Door } from '@/components/landing/door'
import { LETTER_EM } from '@/components/landing/lit-letters'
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
export const SECTION = 'mt-24 flex min-h-[80svh] w-full flex-col items-center justify-center px-6 py-18 md:mt-32'
/** The one column: the lockup, the message, the row, the fees line — centred. */
export const COLUMN = 'flex w-full max-w-4xl flex-col items-center text-center'
/** The lockup: 640 px wide at most, the column's width on a phone; its height from its width and height attributes. */
export const LOCKUP = 'h-auto w-[min(100%,640px)]'
/** The message: the lit h2s' look as plain text, 56 px under the lockup. */
export const TITLE = 'm-0 mt-14 max-w-[22ch] text-balance font-light tracking-tight text-foreground'
/** The row under the h2: the door and the waitlist line on one line, centred (wrapping on a phone). */
export const ROW = 'mt-10 flex flex-wrap items-center justify-center gap-x-8 gap-y-3'
/** The fees line under the row: one still line at the landing's label step, muted, 24 px under it. */
export const FEES = 'm-0 mt-6 landing-t-label text-muted-foreground'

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
          <Door>
            <Link href={routes.auth.signup} data-landing-cta="request-access-outline">
              {l('requestAccess')}
            </Link>
          </Door>
          <p className="m-0 landing-t-line text-muted-foreground" data-join-waitlist="">
            {l('notReady')}{' '}
            <InlineLink href={routes.joinWaitlist()} className="inline-flex min-h-11 items-center" data-landing-link="waitlist">
              {l('joinWaitlist')}
            </InlineLink>
          </p>
        </div>
        <p className={FEES} data-landing-closing-fees="">
          {l('closing.fees')}{' '}
          <InlineLink href={`${routes.method}#fees`} data-landing-link="fees">
            {l('closing.feesLink')}
          </InlineLink>
        </p>
      </div>
    </section>
  )
}
