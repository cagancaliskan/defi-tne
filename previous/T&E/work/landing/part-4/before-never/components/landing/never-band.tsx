/* "What we never do" (Round 3 · Stage 10, lane A; landing plan §3 row 5, §4 "Never band"; CLAUDE.md
   rule 14).

   ITS ONE JOB is to remove the fears, in four lines: we never hold your money; we never ask for or
   keep your keys or credits; nothing moves without the provider's written consent; we never name a
   price for you. Then one door: Fees → (`/method#fees`), where the rates are — no rate on this page.

   THE PAGE'S ONE LOUD MOMENT: a full-bleed inversion, `bg-foreground` with `text-background` (the
   impersonation strip's pattern), its top edge a gentle curve from `clip-path: ellipse()` on a
   background layer of its own — geometry, not a border. Neutral in both themes, no hue.

   The link is drawn like <InlineLink> (weight 500, a trailing arrow, a neutral hover fill, never an
   underline) but in the inverted ink: <InlineLink> hard-codes `text-foreground`, which would vanish
   on this ground. Its focus outline is the background ink for the same reason (3:1 on the band). */
import { getTranslations } from 'next-intl/server'

import { Link } from '@/i18n/navigation'
import { routes } from '@/lib/routes'

const LINES = ['money', 'keys', 'consent', 'price'] as const

export async function NeverBand() {
  const l = await getTranslations('landing')
  return (
    <section data-landing-section="never" aria-labelledby="landing-never" className="relative isolate mt-32 w-full text-background">
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-foreground [clip-path:ellipse(150%_100%_at_50%_100%)]" />
      <div className="mx-auto w-full max-w-7xl px-6 pt-28 pb-20 md:pt-36 md:pb-24">
        <h2 id="landing-never" className="m-0 text-display/8 font-medium">
          {l('neverDo.title')}
        </h2>
        <ul className="m-0 mt-8 grid list-none grid-cols-1 gap-x-12 gap-y-4 p-0 text-headline/7 md:grid-cols-2">
          {LINES.map((k) => (
            <li key={k} className="max-w-[40ch]">
              {l(`neverDo.${k}`)}
            </li>
          ))}
        </ul>
        <p className="m-0 mt-8 text-callout">
          <Link
            href={`${routes.method}#fees`}
            data-landing-link="fees"
            className="inline-flex min-h-11 items-center rounded-sm font-medium text-background transition-colors hover:bg-muted-foreground/40 focus-visible:outline-background"
          >
            {l('neverDo.fees')}&nbsp;<span aria-hidden="true">→</span>
          </Link>
        </p>
      </div>
    </section>
  )
}
