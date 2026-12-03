/* "Questions" (Round 3 · Stage 10, lane A; landing plan §3 row 6; founder D5, 10 Oct 2026).

   ITS ONE JOB is to answer what is left: Is it allowed by my provider? · Who holds the money? · What
   does it cost? · Can a person join? · Where do prices come from?

   THE LAYOUT is `mohammadshehadeh/faq-05` #26656 "FAQ Two Column" — LAYOUT ONLY (D5): its two-column
   grid, the title on the start side and the questions on the end side. NOT taken: its accordion
   (Radix, `hover:underline`, and closed content unmounted), its 10 px uppercase mono eyebrow, its
   serif headline and its intro. Round 4 (D4, the polish system's hairline rule) also unboxes it: the
   box around the block, the vertical divider and the rule under the title are gone, so the only
   lines left are the neutral `divide-y` hairlines between questions (structure between rows, not a
   coloured edge). The grid is `1fr 2fr` with a 48 px gap on the page's 7xl measure, so the title
   shares its left edge with "Who it is for" above. The items are the house <Fold>
   (components/app/fold.tsx, native <details>), which draws the house chevron before each question:
   they open with JavaScript off, their answers stay in the server HTML, and they arrive closed. The
   catalog was searched again in Round 4 (26656, 24876, 24850, 27103, 26910, 502, 24849, 6507): every
   chevron accordion there is a Radix or animated client component, so the house fold stays. No file
   was installed for this section; recorded in docs/ui-rules.md §5. */
import { getTranslations } from 'next-intl/server'

import { Fold } from '@/components/app/fold'

const ITEMS = ['allowed', 'money', 'cost', 'person', 'prices'] as const

export async function Questions() {
  const l = await getTranslations('landing')
  return (
    <section data-landing-section="questions" aria-labelledby="landing-questions" className="w-full px-6 py-16 md:py-24">
      <div className="mx-auto grid w-full max-w-7xl grid-cols-1 gap-6 md:grid-cols-[1fr_2fr] md:gap-12">
        <h2 id="landing-questions" className="m-0 text-display/8 font-medium">
          {l('questions.title')}
        </h2>
        <div className="flex flex-col divide-y divide-border">
          {ITEMS.map((k) => (
            <Fold key={k} name={`landing-question-${k}`} summary={<span className="inline-block py-3 text-callout/5">{l(`questions.${k}.q`)}</span>}>
              <p className="m-0 pb-4 text-callout/6 text-muted-foreground">{l(`questions.${k}.a`)}</p>
            </Fold>
          ))}
        </div>
      </div>
    </section>
  )
}
