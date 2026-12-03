/* The closing door (Round 3 · Stage 10, lane A; landing plan §3 row 7).

   ITS ONE JOB is to ask once more, calmly: "Bring the commitment you won't use." and Request access as
   the stock `outline` Button (the page's one filled button is the hero's), 44 px tall with the
   control radius, the same shape as the hero's CTA (Round 4, D4).

   THE WEEKLY PRICES EMAIL (Round 4 · Part 2, L-PRICES; founder, 11 Oct 2026: "the weekly prices
   email is built now", superseding D3's "not now" of 10 Oct). Under the door, one sentence, one
   address field and the outline "Email me the prices weekly" (<PricesSubscribe>,
   components/landing/prices-subscribe.tsx): a double opt-in, so the answer is always "Check your
   inbox". No digit, and nothing asked of another origin (tests/perimeter/landing-truth.test.ts).

   Under it, the front door's line for a person not ready for an account — "Not ready for an account?
   Join the waitlist" → `/contact?about=waitlist`. It is <JoinWaitlistLine>'s markup and words
   (components/auth/auth-card.tsx, `landing.notReady` / `landing.joinWaitlist`, `data-join-waitlist`),
   drawn here so its link can carry the page contract's `data-landing-link="waitlist"`; that file is
   not this lane's to change. */
import { getLocale, getTranslations } from 'next-intl/server'

import { InlineLink } from '@/components/app/inline-link'
import { PricesSubscribe } from '@/components/landing/prices-subscribe'
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import { routes } from '@/lib/routes'

export async function Closing() {
  const l = await getTranslations('landing')
  const a = await getTranslations('auth')
  const c = await getTranslations('common')
  const locale = (await getLocale()) === 'tr' ? 'tr' : 'en'
  return (
    <section data-landing-section="closing" aria-labelledby="landing-closing" className="w-full px-6 pt-8 pb-24">
      <div className="mx-auto flex w-full max-w-7xl flex-col items-start gap-6 md:pl-[calc(100%/12*6)]">
        <h2 id="landing-closing" className="m-0 max-w-[24ch] text-display/8 font-medium">
          {l('closing.title')}
        </h2>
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
    </section>
  )
}
