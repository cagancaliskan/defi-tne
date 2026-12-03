/* The closing (Round 3 · Stage 10, lane A; landing plan §3 row 7. REBUILT in Round 4 · landing part 5, lane L5-CLOSE,
   17 Oct 2026, as the page's set piece — docs/ui-rules.md §5 "Round 4 · landing part 5 records").

   The founder, 17 Oct 2026, asked what stays below the readers: "only the closing with visual show. it must be visually
   best thing the users see in the landing page of ours with trade message of "trade unused AI capacity" bla bla thing we
   have." So the closing says the house message and shows the page's one visual event after the hero: THE MARKET BECOMES
   THE MARK — a tape of sticks flies, as the reader scrolls, into the Open mark. The motion and the layout are the client
   <ClosingScene> (components/landing/closing-scene.tsx; the canvas components/landing/closing-mark.tsx, its geometry
   lib/landing/mark-geometry.ts). THIS FILE renders the words on the server and hands them over, as the page does the
   hero's tiles:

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
       another origin (tests/perimeter/landing-truth.test.ts). Its labels object is as it was, key for key.
     · THE ENTRANCE: the door with the line, and the form, are `.landing-rise` parts (app/globals.css: they wait at
       nothing until the block gets `data-lit`, then rise 0.6 s at 350 ms and 500 ms, while the letters light).
     · THE MARK WITHOUT JAVASCRIPT: a <noscript> in the mark's column holding THREE FILLS with the bars' proportions
       (mark-open.svg: 9, 16 and 11 of 16 wide, 3.4 of 14 tall, 1.9 apart), in a box at most 720 px wide and never
       taller than the canvas would be — fills only, no picture (no image, no SVG illustration), the stage's ink.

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

/** The no-script drawing's box: the mark's 16 × 14, at most 720 px wide and never taller than the canvas's
 *  `min(56svh, 520px)`. */
const BARS_BOX = 'relative mx-auto aspect-[16/14] w-[min(100%,720px,calc(min(56svh,520px)*16/14))]'

/** A bar of the mark as a share of the mark's box. */
function barPlace(b: Rect): CSSProperties {
  return {
    left: `${(b.x / MARK_WIDTH) * 100}%`,
    top: `${(b.y / MARK_HEIGHT) * 100}%`,
    width: `${(b.w / MARK_WIDTH) * 100}%`,
    height: `${(b.h / MARK_HEIGHT) * 100}%`,
  }
}

export async function Closing() {
  const l = await getTranslations('landing')
  const a = await getTranslations('auth')
  const c = await getTranslations('common')
  const locale = (await getLocale()) === 'tr' ? 'tr' : 'en'
  const title = l('lede')

  const words = (
    <LitOnView className="flex min-w-0 flex-col items-start" data-landing-closing-words="">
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
      <div className="landing-rise mt-10 w-full" style={RISE.form}>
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

  return <ClosingScene words={words} fallback={fallback} />
}
