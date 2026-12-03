/* /verify/[token] — the applicant confirms their email address (SEC-L2; founder decision
   29 Sep 2026, option A). The reset page's frame: the signed-out card, "Sign in" as its door.

   OPENING THIS PAGE CONFIRMS NOTHING. Mail scanners (Outlook Safe Links and the like) fetch every
   link in a message before the person does, so a GET that spent the token would confirm the
   address for the scanner and hand the person a dead link. The page reads no row and never looks
   at the token: it draws one sentence and one button, and `confirmEmailAction` spends the link
   on the POST. An unknown, used or expired link therefore draws the same page, and the button
   answers with one sentence and the way to a new link (sign in → Waitlist → Send the link
   again). No session is needed, like `/reset/<token>`. */
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { InlineLink } from '@/components/app/inline-link'
import { AuthCard } from '@/components/auth/auth-card'
import { ConfirmEmailForm } from '@/components/auth/simple-forms'
import type { Locale } from '@/i18n/routing'
import { routes } from '@/lib/routes'

export default async function VerifyEmailPage({ params }: PageProps<'/[locale]/verify/[token]'>) {
  const { locale, token } = await params
  setRequestLocale(locale)
  const t = await getTranslations('auth')
  const c = await getTranslations('common')

  return (
    <AuthCard locale={locale as Locale} here={routes.auth.verifyEmail(token)} door="signIn" title={t('verifyEmail.title')}>
      <p className="mt-0 mb-4 text-muted-foreground">{t('verifyEmail.body')}</p>
      <ConfirmEmailForm
        locale={locale as Locale}
        token={token}
        done={
          <div role="status">
            <p className="m-0 text-foreground">{t('verifyEmail.done')}</p>
            <p className="mt-3 mb-0">
              <InlineLink href={routes.auth.waitlist}>{t('verifyEmail.next')}</InlineLink>
            </p>
          </div>
        }
        labels={{
          submit: t('verifyEmail.submit'),
          submitting: t('shared.submitting'),
          fallback: t('shared.genericError'),
          refusal: { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') },
        }}
      />
    </AuthCard>
  )
}
