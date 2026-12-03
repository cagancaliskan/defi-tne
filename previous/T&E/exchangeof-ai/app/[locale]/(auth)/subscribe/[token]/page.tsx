/* /subscribe/[token] — confirm the weekly prices email (Round 4 · Part 2, L-PRICES; plan "PART 2",
   the weekly prices email). The link `prices.confirm` carries; the frame of /verify/<token>: the
   signed-out card, "Sign in" as its door.

   OPENING THIS PAGE CONFIRMS NOTHING. Mail scanners fetch every link in a message before the person
   does, so the page reads no row and never looks at the token: one sentence and one button, and
   `confirmPricesAction` spends the link on the POST. An unknown, used or expired link therefore
   draws the same page, and the button answers with one sentence and "Sign up again" (the landing's
   address field) — never a refusal. No session is needed: a subscriber has no account. */
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { InlineLink } from '@/components/app/inline-link'
import { AuthCard } from '@/components/auth/auth-card'
import { ConfirmPricesForm } from '@/components/landing/prices-subscribe'
import type { Locale } from '@/i18n/routing'
import { routes } from '@/lib/routes'

export default async function SubscribePricesPage({ params }: PageProps<'/[locale]/subscribe/[token]'>) {
  const { locale, token } = await params
  setRequestLocale(locale)
  const t = await getTranslations('auth')
  const c = await getTranslations('common')

  return (
    <AuthCard locale={locale as Locale} here={routes.auth.subscribe(token)} door="signIn" title={t('subscribe.title')}>
      <p className="mt-0 mb-4 text-muted-foreground">{t('subscribe.body')}</p>
      <ConfirmPricesForm
        locale={locale as Locale}
        token={token}
        done={
          <div role="status" data-prices-confirmed="">
            <p className="m-0 text-foreground">{t('subscribe.done')}</p>
            <p className="mt-3 mb-0">
              <InlineLink href={routes.prices}>{t('subscribe.next')}</InlineLink>
            </p>
          </div>
        }
        invalid={
          <div role="status" data-prices-link-invalid="">
            <p className="m-0 text-foreground">{t('subscribe.invalid')}</p>
            <p className="mt-3 mb-0">
              <InlineLink href={routes.home}>{t('subscribe.again')}</InlineLink>
            </p>
          </div>
        }
        labels={{
          submit: t('subscribe.submit'),
          submitting: t('shared.submitting'),
          fallback: t('shared.genericError'),
          refusal: { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') },
        }}
      />
    </AuthCard>
  )
}
