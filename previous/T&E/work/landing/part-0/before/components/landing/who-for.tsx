/* "Who it is for" (Round 3 · Stage 10, lane A; landing plan §1, §3 row 4, §4; ADR-0013).

   ITS ONE JOB is to let each visitor find themselves — in the order the founder put them: people and
   one-person companies first (ADR-0013: no procurement, no officer words), then finance and platform
   teams, then AI providers. Each column is a name, one sentence that answers that reader's doubt,
   and ONE <InlineLink>:

     people     Join as yourself        → sign-up (it asks "A company, or just me?")
     teams      How a transfer works →  → the steps above (`#how`, an in-page anchor; `→`, not `↓`:
                                          the steps sit above this section, and <InlineLink> has no `↑`)
     providers  Enrol as a provider     → /contact?about=provider (`routes.forProviders()`, D4)

   Hand-built from type and the house link; no card, no icon tile (the plan's never list). The
   columns sit on one aligned grid (Round 4, D4: the 0 / 48 / 96 px stagger and the phone inset are
   gone — three names on one baseline, three links on one line); on a phone they stack on the same
   left edge. Each link is a 44 px target on the anchor itself (plan §4, phone first). */
import { getTranslations } from 'next-intl/server'

import { InlineLink } from '@/components/app/inline-link'
import { routes } from '@/lib/routes'

/** The anchor's own 44 px tap target (a wrapper's height is not the link's). */
const TARGET = 'inline-flex min-h-11 items-center'

export async function WhoFor() {
  const l = await getTranslations('landing')
  const columns = [
    { key: 'people', link: <InlineLink href={routes.auth.signup} className={TARGET} data-landing-link="signup">{l('who.people.link')}</InlineLink> },
    {
      key: 'teams',
      link: (
        <InlineLink href="#how" native className={TARGET} data-landing-link="how">
          {l('who.teams.link')}
        </InlineLink>
      ),
    },
    { key: 'providers', link: <InlineLink href={routes.forProviders()} className={TARGET} data-landing-link="provider">{l('who.providers.link')}</InlineLink> },
  ] as const

  return (
    <section data-landing-section="who" aria-labelledby="landing-who" className="mt-16 w-full px-6">
      <div className="mx-auto w-full max-w-7xl">
        <h2 id="landing-who" className="mb-10 text-display/8 font-medium">
          {l('who.title')}
        </h2>
        <ul className="m-0 grid list-none grid-cols-1 gap-10 p-0 md:grid-cols-3 md:gap-12">
          {columns.map((c) => (
            <li key={c.key} className="flex max-w-[36ch] flex-col gap-2">
              <h3 className="m-0 text-headline font-medium">{l(`who.${c.key}.name`)}</h3>
              <p className="m-0 flex-1 text-callout/6 text-muted-foreground">{l(`who.${c.key}.line`)}</p>
              <span className="text-callout">{c.link}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
