/* The closing (Round 3 · Stage 10, lane A; landing plan §3 row 7. REBUILT in Round 4 · landing part 5, lane L5-CLOSE,
   17 Oct 2026, as the page's set piece; REDRAWN in part 5b the same day, lane L5B-CLOSE; RECOMPOSED in part 5d, lane
   L5D-CLOSE — docs/ui-rules.md §5 "Round 4 · landing part 5 records").

   The founder, 17 Oct 2026, asked what stays below the readers: "only the closing with visual show. it must be visually
   best thing the users see in the landing page of ours with trade message of "trade unused AI capacity" bla bla thing we
   have." Then, of part 5's tape: the figure must belong to the stage and be the hero's "candle graph" (part 5b). Then,
   of part 5b/5c: "now it appears but the design can be better. it looks like you randomly places assets here, and also
   that morph into the T&E logo from candle graph is requiring too much scroll, it can be a one time only animation
   which happens automatically maybe. redesign please". So the closing is THE SIGN-OFF: one composed screen on one
   centred axis — the message, the door, then the logo the hero's chart gathers into, once, by itself — and the prices
   form a quiet row under it. The layout is the client <ClosingScene> (components/landing/closing-scene.tsx), the canvas
   and its clock components/landing/closing-mark.tsx (the geometry lib/landing/mark-geometry.ts, the timeline
   lib/landing/closing-clock.ts). THIS FILE renders the words, the prices row and the no-script drawing on the server
   and hands them over, with the closes (`values`, the page's — the same series the hero draws):

     · THE WORDS are one centred column (`[data-landing-closing-words]`, WORDS): `max-w-3xl px-6`, items and text
       centred, from max(2rem, 7svh) — the h2, under it (`mt-8`) the door, under it (`mt-4`) the waitlist line. One
       vertical axis with the mark under them; nothing in a corner.
     · THE H2 is the house message, `landing.lede` ("Transfer the AI commitment you won't use."; Turkish "Kullanmayacağınız
       yapay zekâ taahhüdünü devredin.") — no new key: the founder's "trade unused AI capacity" is that sentence, said
       with the house verb (transfer). It is the hero's signature, <LitLetters as="h2" trigger="view"> (one no-wrap
       group a word), its letters lighting when the clock starts (closing-mark.tsx gives the words `data-lit`), at
       `closingTitleSize` — the how and who sections' display line, the same formula as who-for.tsx `whoTitleSize` (a
       unit test holds the two equal) — `max-w-[20ch]`, its lines balanced (`text-balance`: a centred heading never ends
       on one short word). `closing.title` ("Bring the commitment you won't use.") has no reader and is left in place.
     · THE DOOR, kept: Request access as the stock `outline` Button over the locale Link (the page's one filled button is
       the hero's), 44 px, the control radius, `data-landing-cta="request-access-outline"` — one of the page's two.
     · THE WAITLIST LINE, kept: the front door's line for a person not ready for an account — "Not ready for an account?
       Join the waitlist" → `/contact?about=waitlist`, <JoinWaitlistLine>'s markup and words (components/auth/
       auth-card.tsx, `landing.notReady` / `landing.joinWaitlist`, `data-join-waitlist`), drawn here so its link carries
       the page contract's `data-landing-link="waitlist"`.
     · THE ENTRANCE, on the clock's t = 0 (the hero's load choreography, hero-scene.tsx ENTER): the letters light from 0,
       the door rises at 600 ms and the waitlist line at 750 ms (`.landing-rise`, `--enter-delay`; app/globals.css, the
       closing's two rules under `[data-landing-closing-words][data-lit]`), while the chart grows from 300 ms.
     · THE WEEKLY PRICES EMAIL (Round 4 · Part 2, L-PRICES; founder, 11 Oct 2026), kept, LEFT THE STAGE (part 5d): its own
       row under it (`[data-landing-closing-prices]`, `max-w-7xl px-6 py-10 md:py-12`, at the content edge, left) —
       <PricesSubscribe> (components/landing/prices-subscribe.tsx): one sentence, one address field, the outline "Email
       me the prices weekly", the note — a double opt-in, so the answer is always "Check your inbox". No digit, and
       nothing asked of another origin (tests/perimeter/landing-truth.test.ts). Its labels object is as it was, key for
       key. It holds itself at `max-w-sm` (24rem), inside the brief's 28rem; it does not rise — the quiet last thing
       before the footer.
     · THE MARK WITHOUT JAVASCRIPT: a <noscript> in the band holding THREE FILLS with the bars' proportions
       (mark-open.svg: 9, 16 and 11 of 16 wide, 3.4 of 14 tall, 1.9 apart), in the canvas's own CENTRED box
       (lib/landing/mark-geometry.ts markLayout, in CSS: 60 % of the band's width from `md` and the content column's
       width below it, never over 560 px nor taller than the band less 108 px, centred, 12 px above the band's foot) —
       fills only, no picture (no image, no SVG illustration), the stage's ink.

   The section's prose (landing.spec (f), English): "Not ready for an account?" and the form's sentence, label and note —
   the heading, the links and the controls are not prose. */
import type { CSSProperties } from 'react'
import { getLocale, getTranslations } from 'next-intl/server'

import { InlineLink } from '@/components/app/inline-link'
import { ClosingScene } from '@/components/landing/closing-scene'
import { LETTER_EM, LitLetters } from '@/components/landing/lit-letters'
import { PricesSubscribe } from '@/components/landing/prices-subscribe'
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import { MARK_BARS, MARK_HEIGHT, MARK_WIDTH, type Rect } from '@/lib/landing/mark-geometry'
import { routes } from '@/lib/routes'

/** The h2's size: the how and who sections' display line — 36 px on a phone to 72 px wide, capped so the longest word
 *  fits a phone's line (who-for.tsx `whoTitleSize`, the same formula; a unit test holds the two equal). */
export function closingTitleSize(text: string): string {
  const longest = Math.max(1, ...text.split(' ').map((w) => Array.from(w).length))
  return `min(clamp(2.25rem, 0.5rem + 4vw, 4.5rem), calc((100vw - 2rem) / ${longest * LETTER_EM}))`
}

/** The entrance delays from the clock's t = 0 (the `--enter-delay` idiom): the door, then the waitlist line. */
export const RISE = {
  door: { '--enter-delay': '600ms' } as CSSProperties,
  line: { '--enter-delay': '750ms' } as CSSProperties,
}

/** The words: one centred column from the top of the stage, over the band. */
export const WORDS = 'relative z-10 mx-auto flex w-full max-w-3xl flex-col items-center px-6 text-center pt-[max(2rem,7svh)]'

/** The prices row: the page's content column, under the stage, the form at its left edge. */
export const PRICES_ROW = 'relative z-10 mx-auto w-full max-w-7xl px-6 py-10 md:py-12'

/** The no-script drawing's box, in the band: the canvas's own centred box (mark-geometry.ts markLayout) in CSS — 12 px
 *  above the band's foot, centred, 16 by 14, as wide as 60 % of the band from `md` (the content column below it),
 *  never over 560 px and never taller than the band less 108 px (MARK_ROOM). */
export const BARS_BOX =
  'absolute inset-x-0 bottom-3 mx-auto aspect-[16/14] ' +
  'w-[min(calc(100%_-_48px),560px,calc((max(240px,46svh)_-_108px)*16/14))] md:w-[min(60%,560px,calc((max(260px,50svh)_-_108px)*16/14))]'

/** A bar of the mark as a share of the mark's box. */
function barPlace(b: Rect): CSSProperties {
  return {
    left: `${(b.x / MARK_WIDTH) * 100}%`,
    top: `${(b.y / MARK_HEIGHT) * 100}%`,
    width: `${(b.w / MARK_WIDTH) * 100}%`,
    height: `${(b.h / MARK_HEIGHT) * 100}%`,
  }
}

export async function Closing({ values }: { values: readonly number[] }) {
  const l = await getTranslations('landing')
  const a = await getTranslations('auth')
  const c = await getTranslations('common')
  const locale = (await getLocale()) === 'tr' ? 'tr' : 'en'
  const title = l('lede')

  const words = (
    <div className={WORDS} data-landing-closing-words="">
      <LitLetters as="h2" id="landing-closing" text={title} trigger="view" size={closingTitleSize(title)} className="m-0 max-w-[20ch] text-balance" />
      <Button asChild variant="outline" size="lg" className="landing-rise mt-8 h-11 rounded-lg px-4" style={RISE.door}>
        <Link href={routes.auth.signup} data-landing-cta="request-access-outline">
          {l('requestAccess')}
        </Link>
      </Button>
      <p className="landing-rise m-0 mt-4 text-footnote/5 text-muted-foreground" style={RISE.line} data-join-waitlist="">
        {l('notReady')}{' '}
        <InlineLink href={routes.joinWaitlist()} className="inline-flex min-h-11 items-center text-footnote" data-landing-link="waitlist">
          {l('joinWaitlist')}
        </InlineLink>
      </p>
    </div>
  )

  const prices = (
    <div className={PRICES_ROW} data-landing-closing-prices="">
      <PricesSubscribe
        locale={locale}
        labels={{
          sentence: l('closing.prices.sentence'),
          emailLabel: l('closing.prices.emailLabel'),
          submit: l('closing.prices.submit'),
          working: l('closing.prices.working'),
          invalid: l('closing.prices.invalid'),
          checkInbox: l('closing.prices.checkInbox'),
          checkInboxBody: l('closing.prices.checkInboxBody'),
          note: l('closing.prices.note'),
          fallback: a('shared.genericError'),
          refusal: { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') },
        }}
      />
    </div>
  )

  const fallback = (
    <noscript>
      <div className={BARS_BOX} data-landing-closing-bars="">
        {MARK_BARS.map((b) => (
          <div key={b.y} className="absolute bg-(--landing-stage-1)" style={barPlace(b)} />
        ))}
      </div>
    </noscript>
  )

  return <ClosingScene words={words} prices={prices} fallback={fallback} values={values} />
}
