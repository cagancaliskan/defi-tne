/* "What we never do" (Round 3 · Stage 10, lane A; landing plan §3 row 5, §4 "Never band"; CLAUDE.md rule 14. REBUILT in
   Round 4 · landing part 4, lane L4-NEVER, 17 Oct 2026 — docs/ui-rules.md §5 "Round 4 · landing part 4 records").

   ITS ONE JOB is to remove the fears, in four sentences (`neverDo.*`, word for word): we never hold your money; we never
   ask for or keep your keys or credits; nothing moves without the provider's written consent; we never name a price for
   you. Then one door: Fees (`/method#fees`), where the rates are. No rate on this page.

   THE PAGE'S SECOND DARK ISLAND. The page runs dark (hero, how: letter-lit headlines) → light (who: shapes and doors)
   → dark again here, so the trust statement bookends the product in the hero's own voice. The section is stamped
   `data-theme="dark"` (the tokens invert inside it, so the outline door draws its dark arm) on the stage ground and
   ink the hero and how islands use. Straight edges, as theirs: the inverted band's ellipse top (`clip-path`) is
   retired.

     · THE H2 is `neverDo.title` as <LitLetters as="h2" trigger="view"> at the how section's display line
       (`neverTitleSize`, the formula of how-scene.tsx `howTitleSize`; a unit test holds the two equal).
     · THE FOUR LINES are a litany, not a list: drawn big, one under the other (money → keys → consent → price), each a
       <LitLetters as="p" trigger="view"> at `NEVER_LINE_SIZE` (the landing's line size, WHO_NAME_SIZE's clamp: 28 px
       on a phone to 40 px wide), weight 500, leading 1.15, at most 26 ch wide. They light IN SEQUENCE on one trigger:
       each run starts at its own `offsetMs` (0 / 350 / 700 / 1050 ms), written as `--lit-offset` on its root and
       added to every letter's delay by app/globals.css.
     · THE DOOR is the landing's outline Button over the locale Link (how-scene.tsx's `Door`: 44 px, the control
       radius, no arrow), `data-landing-link="fees"`, never `data-landing-cta`. It rises in (`.landing-rise`) at
       1300 ms, after the last line has started.
     · THE ENTRANCE: ONE <LitOnView> (`data-landing-never-lit`) holds the h2, the lines and the door; when its top
       reaches 65 % of the viewport it gets `data-lit`, and so does every `.landing-lit` inside it. Under reduced motion
       no rule applies: the letters are solid and the door is there. WITHOUT JAVASCRIPT nothing sets `data-lit`; the
       <noscript> rule shows every letter and the door at once. Phones: the same tree, the clamps shrink.

   Server component: <LitLetters> is server-safe and <LitOnView> only sets an attribute. House code under
   components/landing/** never imports `motion`. Catalog searched (part 4 records): nothing fits unmodified. */
import type { CSSProperties } from 'react'
import { getTranslations } from 'next-intl/server'

import { LETTER_EM, LitLetters } from '@/components/landing/lit-letters'
import { LitOnView } from '@/components/landing/lit-on-view'
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { routes } from '@/lib/routes'

/** The dark island's ground and ink: the stage values the hero and how islands paint (how-scene.tsx `GROUND`, the same
 *  object; it lives in a client module, so this server component cannot import it). */
const ISLAND: CSSProperties = { backgroundColor: 'var(--landing-stage-0)', color: 'var(--landing-stage-1)' }

/** The lines' size — the landing's line size, the same clamp as who-for.tsx `WHO_NAME_SIZE` (a named deviation of the
 *  type roles; a unit test holds the two equal): 28 px on a phone, 40 px from about 1300 px wide. */
export const NEVER_LINE_SIZE = 'clamp(1.75rem, 1.15rem + 1.9vw, 2.5rem)'

/** The h2's size: the how section's display line — 36 px on a phone to 72 px wide, capped so the longest word fits a
 *  phone's line (how-scene.tsx `howTitleSize`, the same formula; see the header for why it is not imported). */
export function neverTitleSize(text: string): string {
  const longest = Math.max(1, ...text.split(' ').map((w) => Array.from(w).length))
  return `min(clamp(2.25rem, 0.5rem + 4vw, 4.5rem), calc((100vw - 2rem) / ${longest * LETTER_EM}))`
}

/** The four promises in their order, each with the moment its run starts after the trigger. */
export const NEVER_LINES = [
  { key: 'money', offsetMs: 0 },
  { key: 'keys', offsetMs: 350 },
  { key: 'consent', offsetMs: 700 },
  { key: 'price', offsetMs: 1050 },
] as const

/** The door rises in once the last line has started. */
export const NEVER_DOOR_DELAY_MS = 1300

/** Without JavaScript nothing writes `data-lit`: every letter and the door solid at once. (No quotes in the selectors:
 *  the text is a <style> child.) */
const NO_SCRIPT = '[data-landing-section=never] .landing-lit>span>span,[data-landing-section=never] .landing-rise{opacity:1!important;animation:none!important}'

export async function NeverBand({ locale }: { locale: Locale }) {
  const l = await getTranslations({ locale, namespace: 'landing' })
  const title = l('neverDo.title')
  return (
    <section id="never" data-landing-section="never" aria-labelledby="landing-never" data-theme="dark" className="mt-24 w-full md:mt-32" style={ISLAND}>
      <noscript>
        <style>{NO_SCRIPT}</style>
      </noscript>
      <LitOnView data-landing-never-lit="" className="mx-auto w-full max-w-7xl px-6 py-28 md:py-36">
        <LitLetters as="h2" id="landing-never" text={title} trigger="view" size={neverTitleSize(title)} className="m-0 mb-12 md:mb-16" />
        <ul role="list" className="m-0 flex list-none flex-col gap-6 p-0 md:gap-8">
          {NEVER_LINES.map(({ key, offsetMs }) => (
            <li key={key} data-landing-never-line={key}>
              <LitLetters as="p" text={l(`neverDo.${key}`)} trigger="view" size={NEVER_LINE_SIZE} lineHeight={1.15} offsetMs={offsetMs} className="m-0 max-w-[26ch] font-medium" />
            </li>
          ))}
        </ul>
        {/* The rise is on a wrapper: an animation's `both` fill would hold the Button's own 1 px press. */}
        <div data-landing-never-door="" className="landing-rise mt-12" style={{ '--enter-delay': `${NEVER_DOOR_DELAY_MS}ms` } as CSSProperties}>
          <Button asChild variant="outline" size="lg" className="h-11 w-fit rounded-lg px-4">
            <Link href={`${routes.method}#fees`} data-landing-link="fees">
              {l('neverDo.fees')}
            </Link>
          </Button>
        </div>
      </LitOnView>
    </section>
  )
}
