/* "Who it is for" (Round 3 · Stage 10, lane A; landing plan §1, §3 row 4, §4; ADR-0013. REBUILT in Round 4 · landing
   part 3, lane L3-WHO, 17 Oct 2026; REDESIGNED in part 3b, lane L3B-WHO, 17 Oct 2026 — docs/ui-rules.md §5 "Round 4 ·
   landing part 3b records").

   ITS ONE JOB is to let each visitor find themselves — in the order the founder put them: people and one-person
   companies first (ADR-0013: no procurement, no officer words), then finance and platform teams, then AI providers.

   PART 3B. The founder, on part 3 (17 Oct 2026, verbatim): "good but different kind of users cannot be easily visibly
   seperated, they must be, maybe with another animation or sth else. also "call to action" buttons are hard to notice.
   this part needs to be improvised visually, and it must be easier to understand and not repeating itself on each
   part". Part 3 drew three alike rows (words left, a grey panel right — the how section's composition again) with a
   quiet text link each. Now every reader has ITS OWN SHAPE, ITS OWN COMPOSITION and ITS OWN ANIMATION, and a DOOR:

     reader     shape (who-frames/*)                 composition (from `md`)                 animation      door
     people     a portrait PHONE, the sign-up's       words left, the phone centred right     "choose"       → sign-up
                first question                         (`1fr` / `1.15fr`, items-center)                       (`routes.auth.signup`)
     teams      a wide DESK, the Market's board and   the words a band ABOVE (name and line   "path"         → `#how`
                "Your transfers"                       left, the door at the band's right),                   (the steps above, native)
                                                       the desk the container's full width
     providers  a LETTER, the consent letter the      mirrored: the letter left, words right  "sign"         → /contact?about=provider
                letter the provider signs              (`1.15fr` / `1fr`, items-center)

   Below `md` every row stacks the words first, then its shape (`gap-6`); the phone stays centred, the desk's two
   blocks stack, the sheet takes the width. Rows are `gap-20 md:gap-28` apart — three different compositions need air
   BETWEEN them; inside a shape there is none to spare.

     · THE DOORS: each reader's door is the landing's OUTLINE BUTTON, drawn exactly as how-scene.tsx's `Door` (the
       stock `<Button asChild variant="secondary" size="lg" className="h-11 w-fit rounded-lg px-4">` over the anchor, no
       arrow) — the founder found the text links "hard to notice". The labels, hrefs and `data-landing-link` values are
       part 3's (`who.<key>.link`; signup · how · provider). They do NOT carry `data-landing-cta="request-access-outline"`
       (that count stays two: how step four and the closing). landing.spec (f) allows three buttons in this section
       (`BUTTONS.who`, the founder's line of 17 Oct 2026), one a reader. The teams door is a plain `<a href="#how">`: an
       in-page anchor, never through the locale Link, which would prefix the hash with a path.
     · THE WORDS (unchanged): the name (h3) at `WHO_NAME_SIZE`, weight 500, `max-w-[18ch]`; the line at `text-headline`
       muted, `max-w-[36ch]`; then the door on its own line (`mt-2`) — or, for teams, at the band's right end. The three
       lines are the section's only prose (26 words in English by landing.spec (f)'s count, under its 30).
     · THE H2 is the how section's display line (`whoTitleSize`, the same clamp and cap as how-scene.tsx `howTitleSize`,
       which lives in a client module and so cannot be called from this server component — a unit test holds the two
       equal), light weight and tight. It does NOT light letter by letter (that keyframe inks to the dark stage's
       `--landing-stage-1`, unreadable on a light page); it rises in.
     · THE SHAPES are pictures of the product: each root is `data-landing-who-screen=<reader>` with
       `data-landing-who-shape=phone|desk|letter`, `aria-hidden` and `inert`, nothing to press inside (a "button" there
       is a span without `data-slot`), one "Sample" word in its bar (`landing.tiles.sample`, `data-landing-sample`).
     · THE ENTRANCE: each row is a <LitOnView> (components/landing/lit-on-view.tsx) carrying `data-landing-reader` and
       `data-landing-who-anim`; when its top reaches 65 % of the viewport it gets `data-lit`; its words and its shape rise
       in (app/globals.css `.landing-rise`, the shape 150 ms after the words) and then its own animation runs once —
       the phone's answer becomes chosen, the desk's path lights line by line, the letter's press is pressed and its
       state appears. Under reduced motion no rule applies and everything is simply there; WITHOUT JAVASCRIPT the
       <noscript> rule shows everything at once, the chosen fill included.

   Server component: the shapes are async server components rendered here; the client <LitOnView> only sets an
   attribute. Catalog searched (part 3, and part 3b for the device shell and the letter sheet); nothing fits unmodified
   — the records are docs/ui-rules.md §5 part 3 and part 3b. */
import { Fragment, type ReactNode } from 'react'
import { getTranslations } from 'next-intl/server'

import type { WhoFrameKey } from '@/components/landing/how-frames/parts'
import { LETTER_EM } from '@/components/landing/lit-letters'
import { LitOnView } from '@/components/landing/lit-on-view'
import { PeopleFrame } from '@/components/landing/who-frames/people'
import { ProvidersFrame } from '@/components/landing/who-frames/providers'
import { TeamsFrame } from '@/components/landing/who-frames/teams'
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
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

/** Each reader's animation, read by app/globals.css on the row (`data-landing-who-anim`). */
export const WHO_ANIM: Record<WhoFrameKey, 'choose' | 'path' | 'sign'> = { people: 'choose', teams: 'path', providers: 'sign' }

/** The three compositions (from `md`; below it every row is words, then the shape). */
const ROW = {
  /** Words left, the phone centred in the wider right column. */
  people: 'grid grid-cols-1 items-center gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] md:gap-12',
  /** The words a band above, the desk the full width under it. */
  teams: 'flex flex-col gap-6 md:gap-10',
  /** Mirrored: the letter in the wider left column (its root is `md:order-first`, providers.tsx), the words right. */
  providers: 'grid grid-cols-1 items-center gap-6 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:gap-12',
} as const satisfies Record<WhoFrameKey, string>

/** The words block (people, providers): the name, the line, the door under them. */
const WORDS = 'landing-rise flex min-w-0 flex-col gap-5'
/** The teams band: the name and the line at the left, the door at the right end, bottoms aligned. */
const BAND = 'landing-rise grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-end md:gap-8'
/** The landing's door, exactly as how-scene.tsx draws it (44 px, the control radius): the stock `secondary` Button — a fill, no border (the founder, 17 Oct 2026: "unnecessary background borders"; the outline's hairline and translucent box are gone; the page's one filled button is still the hero's). */
const DOOR = 'h-11 w-fit rounded-lg px-4'

/** Without JavaScript nothing writes `data-lit`: show the words, the shapes and every animation's end at once — the
 *  phone's chosen answer on its fill, the desk's path, the letter's arrow and state. (No quotes in the selectors: the
 *  text is a <style> child.) */
const NO_SCRIPT =
  '[data-landing-section=who] .landing-rise{opacity:1!important;animation:none!important}' +
  '[data-landing-section=who] [data-landing-frame-chosen]{background-color:var(--primary)!important;color:var(--primary-foreground)!important}' +
  '[data-landing-section=who] :is([data-landing-frame-progress-step],[data-landing-frame-act]>*){opacity:1!important;animation:none!important}'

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

/** A reader's door: the stock secondary Button (a fill, no border) over the anchor — the locale Link, or a plain anchor for an in-page hash. */
function Door({ href, link, native = false, className, children }: { href: string; link: string; native?: boolean; className?: string; children: ReactNode }) {
  return (
    <Button asChild variant="secondary" size="lg" className={cn(DOOR, className)}>
      {native ? (
        <a href={href} data-landing-link={link}>
          {children}
        </a>
      ) : (
        <Link href={href} data-landing-link={link}>
          {children}
        </Link>
      )}
    </Button>
  )
}

export async function WhoFor({ locale }: { locale: Locale }) {
  const l = await getTranslations({ locale, namespace: 'landing' })
  const title = l('who.title')
  const name = (key: WhoFrameKey) => (
    <h3 className="m-0 max-w-[18ch] leading-[1.1] font-medium text-foreground" style={{ fontSize: WHO_NAME_SIZE }}>
      <Unbroken text={l(`who.${key}.name`)} />
    </h3>
  )
  const line = (key: WhoFrameKey) => <p className="m-0 max-w-[36ch] text-headline text-muted-foreground">{l(`who.${key}.line`)}</p>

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
        <ul role="list" className="m-0 flex list-none flex-col gap-20 p-0 md:gap-28">
          <li>
            <LitOnView data-landing-reader="people" data-landing-who-anim={WHO_ANIM.people} className={ROW.people}>
              <div className={WORDS} data-landing-who-words="">
                {name('people')}
                {line('people')}
                <Door href={routes.auth.signup} link="signup" className="mt-2">
                  {l('who.people.link')}
                </Door>
              </div>
              <PeopleFrame locale={locale} />
            </LitOnView>
          </li>
          <li>
            <LitOnView data-landing-reader="teams" data-landing-who-anim={WHO_ANIM.teams} className={ROW.teams}>
              <div className={BAND} data-landing-who-words="">
                <div className="flex min-w-0 flex-col gap-5">
                  {name('teams')}
                  {line('teams')}
                </div>
                <Door href="#how" link="how" native className="md:justify-self-end">
                  {l('who.teams.link')}
                </Door>
              </div>
              <TeamsFrame locale={locale} />
            </LitOnView>
          </li>
          <li>
            <LitOnView data-landing-reader="providers" data-landing-who-anim={WHO_ANIM.providers} className={ROW.providers}>
              <div className={WORDS} data-landing-who-words="">
                {name('providers')}
                {line('providers')}
                <Door href={routes.forProviders()} link="provider" className="mt-2">
                  {l('who.providers.link')}
                </Door>
              </div>
              <ProvidersFrame locale={locale} />
            </LitOnView>
          </li>
        </ul>
      </div>
    </section>
  )
}
