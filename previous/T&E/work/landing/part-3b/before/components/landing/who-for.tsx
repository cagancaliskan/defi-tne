/* "Who it is for" (Round 3 · Stage 10, lane A; landing plan §1, §3 row 4, §4; ADR-0013. REBUILT in Round 4 · landing
   part 3, lane L3-WHO, 17 Oct 2026 — docs/ui-rules.md §5 "Round 4 · landing part 3 records").

   ITS ONE JOB is to let each visitor find themselves — in the order the founder put them: people and one-person
   companies first (ADR-0013: no procurement, no officer words), then finance and platform teams, then AI providers.
   Each reader is ONE ROW: a name, the one sentence that answers that reader's doubt, ONE <InlineLink> — and, beside
   them, the product screen that reader meets first, rebuilt in HTML (components/landing/who-frames/*):

     people     Join as yourself        → sign-up (`routes.auth.signup`)        the sign-up's first question
     teams      How a transfer works →  → the steps above (`#how`, native)       a transfer in "Your transfers"
     providers  Enrol as a provider     → /contact?about=provider (D4)          a consent request in the inbox

   PART 3. The first LIGHT section after the dark island (hero + how): it opens the page into the visitor's own theme —
   light by default, dark when the operating system asks — so it uses theme tokens only, never a fixed colour and never
   `data-theme`. ONE GRAMMAR with the how section, the founder's approved part 2: WORDS LEFT, THE PRODUCT RIGHT, on the
   same columns (`minmax(0,1fr) minmax(0,1.15fr)` from `md`, the frame 600–720 px from `xl`) — the same side every
   row, never alternating (alternating sides read as a SaaS feature page). Below `md` the words come first, then the
   screen.
     · THE H2 is the how section's display line (`whoTitleSize`, the same clamp and cap as how-scene.tsx
       `howTitleSize`, which lives in a client module and so cannot be called from this server component — a unit test
       holds the two equal), light weight and tight as the how h2. It does NOT light letter by letter: that keyframe
       inks to the dark stage's `--landing-stage-1`, unreadable on a light page; it simply rises in.
     · THE NAME (h3) is at `WHO_NAME_SIZE`, an inline clamp in the FOCAL_SIZE idiom (how-frames/parts.tsx), 28 px on a
       phone to 40 px wide, weight 500 — a named deviation of the type roles (docs/ui-rules.md §5 part 3 records): the
       house's largest role, `text-display` (24/30), is too small beside a 720 px screen. A hyphenated word is kept
       whole (<Unbroken>), so "one-person" never breaks at its hyphen. The LINE is `text-headline` muted (the founder
       said "too small" of the old `text-callout` once), the three lines the section's only prose (26 words in English
       by landing.spec (f)'s count, under its 30). The DOOR keeps the old 44 px target on the anchor itself.
     · THE SCREEN is a light product panel: `rounded-xl bg-muted` — ONE fill, no border, ring or shadow (on the dark
       stage the how frames are `bg-card`; on the page `bg-muted` reads as a surface in light and in dark) —
       `aria-hidden` and `inert`, nothing to press inside (a "button" there is a span without `data-slot`). A top bar
       names the screen in the product's own words (`auth.signup.title`, `market-common.views.label`,
       `provider.inbox.title`) and carries the one "Sample" word at the right (`landing.tiles.sample`, the how frame's
       bar). The panel has the how frame's minimum-height idiom (a capped minimum, never a clip) and its body takes the
       rest of the height (the panel is two grid rows, the bar and `1fr`), so a screen's press docks at its foot.
     · THE ENTRANCE: each row is a <LitOnView> (components/landing/lit-on-view.tsx); when its top reaches 65 % of the
       viewport it gets `data-lit`, and its words and then its screen rise in (app/globals.css, `.landing-rise`: the
       hero's `landing-enter`, 0.6 s, the screen 150 ms after the words). The h2 has its own. Under reduced motion no
       rule applies and everything is simply there; WITHOUT JAVASCRIPT the <noscript> rule shows everything at once.

   Server component: the screens are async server components rendered here; the client <LitOnView> only sets an
   attribute. Catalog searched (17 Oct 2026); nothing fits unmodified — the record is docs/ui-rules.md §5 part 3. */
import { Fragment, type CSSProperties, type ReactNode } from 'react'
import { getTranslations } from 'next-intl/server'

import { InlineLink } from '@/components/app/inline-link'
import { WHO_FRAMES, type WhoFrameKey } from '@/components/landing/how-frames/parts'
import { LETTER_EM } from '@/components/landing/lit-letters'
import { LitOnView } from '@/components/landing/lit-on-view'
import { PeopleFrame } from '@/components/landing/who-frames/people'
import { ProvidersFrame } from '@/components/landing/who-frames/providers'
import { TeamsFrame } from '@/components/landing/who-frames/teams'
import type { Locale } from '@/i18n/routing'
import { routes } from '@/lib/routes'
import { cn } from '@/lib/utils'

/** The h3's size — the landing's second inline clamp after FOCAL_SIZE (a named deviation of the type roles): 28 px on a
 *  phone, 40 px from about 1300 px wide. */
export const WHO_NAME_SIZE = 'clamp(1.75rem, 1.15rem + 1.9vw, 2.5rem)'

/** The h2's size: the how section's display line — 36 px on a phone to 72 px wide, capped so the longest word fits a
 *  phone's line (how-scene.tsx `howTitleSize`, the same formula; see the header for why it is not imported). */
export function whoTitleSize(text: string): string {
  const longest = Math.max(1, ...text.split(' ').map((w) => Array.from(w).length))
  return `min(clamp(2.25rem, 0.5rem + 4vw, 4.5rem), calc((100vw - 2rem) / ${longest * LETTER_EM}))`
}

/** The anchor's own 44 px tap target (a wrapper's height is not the link's). */
const TARGET = 'inline-flex min-h-11 items-center'

/** A reader's row: the how section's columns from `md`, words left and the screen right; stacked below `md`. */
const ROW = 'grid grid-cols-1 items-center gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] md:gap-12 xl:grid-cols-[minmax(0,1fr)_minmax(600px,720px)]'
/** The light product panel: one fill, two rows (the bar, then the body taking the rest), the how frame's capped minimum. */
const PANEL = 'grid min-w-0 grid-rows-[auto_1fr] overflow-hidden rounded-xl bg-muted text-foreground md:min-h-[min(26rem,calc(70svh_-_6rem))]'
/** The panel's top bar, as the how frame's: the screen's name at the left, "Sample" at the right. */
const BAR = 'flex items-baseline justify-between gap-4 px-5 pt-4 text-footnote text-muted-foreground md:px-6 lg:px-8'

/** The screen rises a beat after the words (the hero's `--enter-delay` idiom). */
const SCREEN_ENTER = { '--enter-delay': '150ms' } as CSSProperties

/** Without JavaScript nothing writes `data-lit`: show the words and the screens at once. (No quotes in the selector:
 *  the text is a <style> child.) */
const NO_SCRIPT = '[data-landing-section=who] .landing-rise{opacity:1!important;animation:none!important}'

type Reader = { link: ReactNode; screen: string; frame: ReactNode }

/** A name's words, a hyphenated one kept whole: "one-person" never breaks at its hyphen at a display size (the
 *  h1's "one no-wrap group a word" idiom, for the words that need it). The text is the message's, unchanged. */
function Unbroken({ text }: { text: string }) {
  return text.split(' ').map((w, i) => (
    <Fragment key={i}>
      {i > 0 ? ' ' : null}
      {w.includes('-') ? <span className="whitespace-nowrap">{w}</span> : w}
    </Fragment>
  ))
}

/** The panel: the bar, then the rebuilt screen. A picture of the product: aria-hidden, inert, nothing to press. */
function WhoScreen({ reader, name, sample, children }: { reader: WhoFrameKey; name: string; sample: string; children: ReactNode }) {
  return (
    <div className={cn(PANEL, 'landing-rise')} style={SCREEN_ENTER} aria-hidden="true" inert data-landing-who-screen={reader}>
      <div className={BAR} data-landing-who-screen-bar="">
        <span className="min-w-0">{name}</span>
        <span data-landing-sample="" className="shrink-0">
          {sample}
        </span>
      </div>
      <div className="grid min-w-0">{children}</div>
    </div>
  )
}

export async function WhoFor({ locale }: { locale: Locale }) {
  const [l, auth, market, provider] = await Promise.all([
    getTranslations({ locale, namespace: 'landing' }),
    getTranslations({ locale, namespace: 'auth' }),
    getTranslations({ locale, namespace: 'market-common' }),
    getTranslations({ locale, namespace: 'provider' }),
  ])
  const readers: Record<WhoFrameKey, Reader> = {
    people: {
      link: (
        <InlineLink href={routes.auth.signup} className={TARGET} data-landing-link="signup">
          {l('who.people.link')}
        </InlineLink>
      ),
      screen: auth('signup.title'),
      frame: <PeopleFrame locale={locale} />,
    },
    teams: {
      link: (
        <InlineLink href="#how" native className={TARGET} data-landing-link="how">
          {l('who.teams.link')}
        </InlineLink>
      ),
      screen: market('views.label'),
      frame: <TeamsFrame locale={locale} />,
    },
    providers: {
      link: (
        <InlineLink href={routes.forProviders()} className={TARGET} data-landing-link="provider">
          {l('who.providers.link')}
        </InlineLink>
      ),
      screen: provider('inbox.title'),
      frame: <ProvidersFrame locale={locale} />,
    },
  }
  const title = l('who.title')

  return (
    <section id="who" data-landing-section="who" aria-labelledby="landing-who" className="w-full px-6 pt-24 pb-8 md:pt-32">
      <noscript>
        <style>{NO_SCRIPT}</style>
      </noscript>
      <div className="mx-auto w-full max-w-7xl">
        <LitOnView data-landing-who-title="">
          <h2 id="landing-who" className="landing-rise m-0 mb-12 font-light tracking-tight text-foreground md:mb-16" style={{ fontSize: whoTitleSize(title), lineHeight: 1.04 }}>
            {title}
          </h2>
        </LitOnView>
        <ul role="list" className="m-0 flex list-none flex-col gap-16 p-0 md:gap-24">
          {WHO_FRAMES.map((key) => {
            const r = readers[key]
            return (
              <li key={key}>
                <LitOnView data-landing-reader={key} className={ROW}>
                  <div className="landing-rise flex min-w-0 flex-col gap-5" data-landing-who-words="">
                    <h3 className="m-0 max-w-[18ch] leading-[1.1] font-medium text-foreground" style={{ fontSize: WHO_NAME_SIZE }}>
                      <Unbroken text={l(`who.${key}.name`)} />
                    </h3>
                    <p className="m-0 max-w-[36ch] text-headline text-muted-foreground">{l(`who.${key}.line`)}</p>
                    <div className="text-callout">{r.link}</div>
                  </div>
                  <WhoScreen reader={key} name={r.screen} sample={l('tiles.sample')}>
                    {r.frame}
                  </WhoScreen>
                </LitOnView>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
