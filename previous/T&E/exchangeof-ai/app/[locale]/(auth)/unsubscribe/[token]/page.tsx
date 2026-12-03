/* /unsubscribe/[token] — stop the weekly prices email (Round 4 · Part 2, L-PRICES; plan "PART 2",
   the weekly prices email). The link in every `prices.weekly` footer; the frame of
   /verify/<token>: the signed-out card, "Sign in" as its door.

   OPENING THIS PAGE CHANGES NOTHING. A mail scanner's prefetch must not unsubscribe anyone, so the
   page reads no row and never looks at the token: one sentence and one button, and
   `unsubscribePricesAction` deletes the address on the POST (the audit row keeps its hash). A link
   that names nothing — already used, or never ours — answers one sentence: nothing was changed.
   One-click List-Unsubscribe (RFC 8058) is app/api/mail/unsubscribe/[token] (lib/mail/unsubscribe.ts); this page is the GET fallback a person reaches. */
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { InlineLink } from '@/components/app/inline-link'
import { AuthCard } from '@/components/auth/auth-card'
import { UnsubscribeForm } from '@/components/landing/prices-subscribe'
import type { Locale } from '@/i18n/routing'
import { routes } from '@/lib/routes'

export default async function UnsubscribePricesPage({ params }: PageProps<'/[locale]/unsubscribe/[token]'>) {
  const { locale, token } = await params
  setRequestLocale(locale)
  const t = await getTranslations('auth')
  const c = await getTranslations('common')

  return (
    <AuthCard locale={locale as Locale} here={routes.auth.unsubscribe(token)} door="signIn" title={t('unsubscribe.title')}>
      <p className="mt-0 mb-4 text-muted-foreground">{t('unsubscribe.body')}</p>
      <UnsubscribeForm
        locale={locale as Locale}
        token={token}
        done={
          <div role="status" data-prices-unsubscribed="">
            <p className="m-0 text-foreground">{t('unsubscribe.done')}</p>
            <p className="mt-3 mb-0">
              <InlineLink href={routes.home}>{t('unsubscribe.next')}</InlineLink>
            </p>
          </div>
        }
        invalid={
          <p role="status" className="m-0 text-foreground" data-prices-link-invalid="">
            {t('unsubscribe.invalid')}
          </p>
        }
        labels={{
          submit: t('unsubscribe.submit'),
          submitting: t('shared.submitting'),
          fallback: t('shared.genericError'),
          refusal: { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') },
        }}
      />
    </AuthCard>
  )
}
