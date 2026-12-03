/* The closing (Round 3 · Stage 10, lane A; landing plan §3 row 7. REBUILT in Round 4 · landing part 5, lane L5-CLOSE,
   17 Oct 2026, as the page's set piece; REDRAWN in part 5b the same day, lane L5B-CLOSE — docs/ui-rules.md §5 "Round 4 ·
   landing part 5 records").

   The founder, 17 Oct 2026, asked what stays below the readers: "only the closing with visual show. it must be visually
   best thing the users see in the landing page of ours with trade message of "trade unused AI capacity" bla bla thing we
   have." Then, of part 5's tape of sticks beside the words: "the graph you created looks independent from the part it
   belongs, so that makes it look weird, also in the hero section we made this graph thing a "candle graph" I think it
   will be better like that. enhance the design of that". So the closing says the house message over the page's one
   visual event after the hero: THE CHART YOU MET FIRST BECOMES THE MARK — the hero's candlestick chart of the same
   closes is the stage's backdrop, and as the reader scrolls it gathers into the Open mark. The motion and the layout
   are the client <ClosingScene> (components/landing/closing-scene.tsx; the canvas components/landing/closing-mark.tsx,
   its geometry lib/landing/mark-geometry.ts). THIS FILE renders the words on the server and hands them over, with the
   closes (`values`, the page's — the same series the hero draws), as the page does the hero's tiles:

     · THE WORDS ARE ONE GRID, the page's `max-w-7xl px-6` column, two equal columns from `md`, top-aligned
       (<LitOnView data-landing-closing-words>): the LEFT column is a clean message and a door — the h2, the outline
       Request access and the waitlist line; the RIGHT column's top holds the prices form (its bottom, the band under
       it, receives the mark). On a phone, one column: the h2, the door, then the form.
     · THE H2 is the house message, `landing.lede` ("Transfer the AI commitment you won't use."; Turkish "Kullanmayacağınız
       yapay zekâ taahhüdünü devredin.") — no new key: the founder's "trade unused AI capacity" is that sentence, said
       with the house verb (transfer). It is the hero's signature, <LitLetters as="h2" trigger="view">, its letters
       lighting when the block is reached (<LitOnView>), at `closingTitleSize` — the how and who sections' display line,
       the same formula as who-for.tsx `whoTitleSize` (a unit test holds the two equal). `closing.title` ("Bring the
       commitment you won't use.") has no reader now and is left in place, as the questions' keys were.
     · THE DOOR, kept: Request access as the stock `outline` Button over the locale Link (the page's one filled button is
       the hero's), 44 px, the control radius, `data-landing-cta="request-access-outline"` — one of the page's two.
     · THE WAITLIST LINE, kept: the front door's line for a person not ready for an account — "Not ready for an account?
       Join the waitlist" → `/contact?about=waitlist`, <JoinWaitlistLine>'s markup and words (components/auth/
       auth-card.tsx, `landing.notReady` / `landing.joinWaitlist`, `data-join-waitlist`), drawn here so its link carries
       the page contract's `data-landing-link="waitlist"`.
     · THE WEEKLY PRICES EMAIL, kept (Round 4 · Part 2, L-PRICES; founder, 11 Oct 2026): <PricesSubscribe>
       (components/landing/prices-subscribe.tsx) — one sentence, one address field, the outline "Email me the prices
       weekly", the note — a double opt-in, so the answer is always "Check your inbox". No digit, and nothing asked of
       another origin (tests/perimeter/landing-truth.test.ts). Its labels object is as it was, key for key. From `md` it
       stands at the right column's top (`md:max-w-[26rem] md:justify-self-end`, its form flush with the column's right
       edge — the mark's right edge — and `md:pt-2`, so its sentence sits near the h2's first line).
     · THE ENTRANCE: the door with the line, and the form, are `.landing-rise` parts (app/globals.css: they wait at
       nothing until the words get `data-lit`, then rise 0.6 s at 350 ms and 500 ms, while the letters light).
     · THE MARK WITHOUT JAVASCRIPT: a <noscript> in the band holding THREE FILLS with the bars' proportions
       (mark-open.svg: 9, 16 and 11 of 16 wide, 3.4 of 14 tall, 1.9 apart), in the canvas's own bottom-right box
       (lib/landing/mark-geometry.ts markLayout, in CSS: 44 % of the band's width from `md` and the content column's
       width below it, never over 520 px nor taller than the band less 24 px, right-aligned to the content column, 12 px
       above the band's foot) — fills only, no picture (no image, no SVG illustration), the stage's ink.

   The section's prose (landing.spec (f), English): "Not ready for an account?" and the form's sentence and note — the
   heading, the links, the label and the controls are not prose. */
import type { CSSProperties } from 'react'
import { getLocale, getTranslations } from 'next-intl/server'

import { InlineLink } from '@/components/app/inline-link'
import { ClosingScene } from '@/components/landing/closing-scene'
import { LETTER_EM, LitLetters } from '@/components/landing/lit-letters'
import { LitOnView } from '@/components/landing/lit-on-view'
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

/** The entrance delays (the `--enter-delay` idiom): the door with the line, then the form, while the letters light. */
const RISE = {
  door: { '--enter-delay': '350ms' } as CSSProperties,
  form: { '--enter-delay': '500ms' } as CSSProperties,
}

/** The no-script drawing's box, in the band: the canvas's own bottom-right box (mark-geometry.ts markLayout) in CSS —
 *  12 px above the band's foot, its right edge the content column's (`max-w-7xl px-6`), 16 by 14, as wide as 44 % of
 *  the band from `md` (the content column below it), never over 520 px and never taller than the band less 24 px. */
const BARS_BOX =
  'absolute bottom-3 right-[calc((100%_-_min(100%,1280px))/2_+_24px)] aspect-[16/14] ' +
  'w-[min(calc(100%_-_48px),520px,calc((max(240px,46svh)_-_24px)*16/14))] md:w-[min(44%,520px,calc((max(260px,50svh)_-_24px)*16/14))]'

/** The words: the page's content column as a grid, one column on a phone, two equal ones from `md`, top-aligned. */
export const WORDS_GRID = 'mx-auto grid w-full max-w-7xl grid-cols-1 items-start gap-12 px-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]'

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
    <LitOnView className={WORDS_GRID} data-landing-closing-words="">
      <div className="flex min-w-0 flex-col items-start" data-landing-closing-message="">
        <LitLetters as="h2" id="landing-closing" text={title} trigger="view" size={closingTitleSize(title)} className="m-0" />
        <div className="landing-rise mt-8 flex flex-col items-start gap-3" style={RISE.door}>
          <Button asChild variant="outline" size="lg" className="h-11 rounded-lg px-4">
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
      <div className="landing-rise flex w-full min-w-0 md:max-w-[26rem] md:justify-self-end md:justify-end md:pt-2" style={RISE.form} data-landing-closing-form="">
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
    </LitOnView>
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

  return <ClosingScene words={words} fallback={fallback} values={values} />
}
