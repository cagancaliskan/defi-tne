/* /forgot — the reset-link card (T6; w4-settings-front.md §6.5). Two controls: the address and
   "Send the link". "Remembered it? Sign in" went: "Sign in" is the header's door. */
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { AuthCard } from '@/components/auth/auth-card'
import { ForgotForm } from '@/components/auth/simple-forms'
import type { Locale } from '@/i18n/routing'
import { routes } from '@/lib/routes'

export default async function ForgotPage({ params }: PageProps<'/[locale]'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('auth')
  const c = await getTranslations('common')

  return (
    <AuthCard locale={locale as Locale} here={routes.auth.forgot} door="signIn" title={t('forgot.title')}>
      <ForgotForm
        locale={locale as Locale}
        labels={{
          email: t('shared.emailLabel'),
          submit: t('forgot.submit'),
          submitting: t('forgot.submitting'),
          /* Unchanged until the form can say the address back: the new value ("If {email} has an
             account…") needs the address the form holds, and ForgotForm passes none (A4 §8.2;
             B1-C0 deviation 2). */
          sent: t('forgot.sent'),
          fallback: t('shared.genericError'),
          refusal: { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') },
        }}
      />
    </AuthCard>
  )
}
