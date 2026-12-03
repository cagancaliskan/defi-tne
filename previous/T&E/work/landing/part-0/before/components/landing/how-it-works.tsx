/* "How a transfer works" — the four steps (Round 3 · Stage 10, lane A; landing plan §3 row 3, §5;
   ADR-0016 "no paperwork").

   ITS ONE JOB is to make the flow obvious, in the product's own words and states:

     offer      Offer it                          → the offer's state "On offer" (`listing.listed`)
     buy        Someone buys it                   → "Buyer found" (`slice.matched`)
     consent    The provider says yes in writing  → "Provider approved" (`slice.consented`)
     delivered  Delivered, then paid              → "Paid to seller" (`slice.settled`)

   Each card names the state the reader will meet as ONE muted word — the gloss the Market's chip
   carries for that state, at footnote size, `data-landing-state` = the code (Round 4, D4/D5: a
   chip is for a status column, and a page that describes states names them in words). So what
   the page promises is what the reader will meet, without a painted chip. One short line a card (the whole section stays under thirty words of running prose,
   founder D1); the money and the fee are answered in the questions below — never a rate here, and
   never "one tap" or "instant": the first Buy asks one sheet. No number anywhere: a step's number is
   the CSS counter (`counter(landing-step)`, generated content), never a digit in the DOM.

   The cards pin and overlap as you scroll (<StepStack>, danielpetho/stacking-cards #25275). Neutral
   surfaces step `panel` → `raised` (ADR-0010); the stock Card's own neutral ring tells one card from
   the next (Round 4, D4: no shadow) — no hue on any edge. Card 4 carries the section's one button:
   Request access, the stock `outline` Button (the page has one filled button, in the hero). */
import { getTranslations } from 'next-intl/server'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Link } from '@/i18n/navigation'
import { routes } from '@/lib/routes'
import { cn } from '@/lib/utils'

import { StepStack } from './step-stack'

type Step = 'offer' | 'buy' | 'consent' | 'delivered'

export async function HowItWorks() {
  const l = await getTranslations('landing')
  const s = await getTranslations('states')

  const steps: { key: Step; code: string; gloss: string }[] = [
    { key: 'offer', code: 'listed', gloss: s('listing.listed') },
    { key: 'buy', code: 'matched', gloss: s('slice.matched') },
    { key: 'consent', code: 'consented', gloss: s('slice.consented') },
    { key: 'delivered', code: 'settled', gloss: s('slice.settled') },
  ]

  const cards = steps.map((step, i) => ({
    key: step.key,
    card: (
      <Card
        data-landing-step={step.key}
        className={cn(
          'mx-auto w-full max-w-3xl gap-4 px-6 py-6 md:px-10 md:py-8',
          i % 2 === 0 ? 'bg-surface-panel' : 'bg-surface-raised',
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <h3 className="m-0 flex items-baseline gap-3 text-title/7 font-medium before:text-callout before:font-normal before:text-muted-foreground before:tabular-nums before:content-[counter(landing-step)]">
            {l(`how.${step.key}.title`)}
          </h3>
          <span data-landing-state={step.code} className="text-footnote text-muted-foreground">
            {step.gloss}
          </span>
        </div>
        <p className="m-0 text-callout/6 text-muted-foreground">{l(`how.${step.key}.line`)}</p>
        {step.key === 'delivered' ? (
          <Button asChild variant="outline" size="lg" className="mt-2 h-11 w-fit rounded-lg px-4">
            <Link href={routes.auth.signup} data-landing-cta="request-access-outline">
              {l('requestAccess')}
            </Link>
          </Button>
        ) : null}
      </Card>
    ),
  }))

  return (
    <section id="how" data-landing-section="how" aria-labelledby="landing-how" className="mt-24 w-full scroll-mt-6 px-6">
      <h2 id="landing-how" className="mx-auto mb-6 w-full max-w-3xl text-display/8 font-medium">
        {l('how.title')}
      </h2>
      <StepStack cards={cards} />
    </section>
  )
}
