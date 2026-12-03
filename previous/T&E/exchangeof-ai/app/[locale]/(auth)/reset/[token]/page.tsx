/* /reset/[token] — set a new password (T6; w4-settings-front.md §6.5). Frame only in W4-L3: the
   token is still checked by the action on submit; checking it before the form waits on SR2's
   `resetTokenState` (hand-off H-12). */
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { InlineLink } from '@/components/app/inline-link'
import { AuthCard } from '@/components/auth/auth-card'
import { PasswordFieldProvider } from '@/components/auth/password-field'
import { ResetForm } from '@/components/auth/simple-forms'
import type { Locale } from '@/i18n/routing'
import { routes } from '@/lib/routes'

export default async function ResetPage({ params }: PageProps<'/[locale]/reset/[token]'>) {
  const { locale, token } = await params
  setRequestLocale(locale)
  const t = await getTranslations('auth')
  const c = await getTranslations('common')

  return (
    <AuthCard locale={locale as Locale} here={routes.auth.reset(token)} door="signIn" title={t('reset.title')}>
      <PasswordFieldProvider names={{ show: t('shared.passwordShow'), hide: t('shared.passwordHide') }}>
        <ResetForm
          locale={locale as Locale}
          token={token}
          done={
            <div role="status">
              <p className="m-0 text-foreground">{t('reset.done')}</p>
              <p className="mt-3 mb-0">
                <InlineLink href={routes.auth.login}>{t('login.submit')}</InlineLink>
              </p>
            </div>
          }
          labels={{
            password: t('shared.passwordLabel'),
            passwordHint: t('shared.passwordHint'),
            passwordShow: t('shared.passwordShowWord'),
            passwordHide: t('shared.passwordHideWord'),
            submit: t('reset.submit'),
            submitting: t('reset.submitting'),
            expired: t('reset.expired'),
            fallback: t('shared.genericError'),
            refusal: { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') },
          }}
        />
      </PasswordFieldProvider>
    </AuthCard>
  )
}
