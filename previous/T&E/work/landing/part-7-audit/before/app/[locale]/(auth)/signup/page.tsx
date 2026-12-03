import { getTranslations, setRequestLocale } from 'next-intl/server'

import { InlineLink } from '@/components/app/inline-link'
import { AuthCard } from '@/components/auth/auth-card'
import { PasswordFieldProvider } from '@/components/auth/password-field'
import { SignupForm } from '@/components/auth/signup-form'
import { countryOptions } from '@/components/auth/countries'
import { authFigure } from '@/components/auth/facts'
import type { Locale } from '@/i18n/routing'
import { routes, withQuery } from '@/lib/routes'

export default async function SignupPage({ params }: PageProps<'/[locale]'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('auth')
  const c = await getTranslations('common')

  return (
    <AuthCard locale={locale as Locale} here={routes.auth.signup} door="signIn" title={t('signup.title')} lede={t('signup.lede')} template="flow" wide>
      {/* "A company, or just me?" (W2-L7, DECISIONS-SPEC D9): the form asks who the account is
          for first, then only what that answer needs. No country is preselected. */}
      <PasswordFieldProvider names={{ show: t('shared.passwordShow'), hide: t('shared.passwordHide') }}>
        <SignupForm
          locale={locale as Locale}
          countries={countryOptions(locale as Locale)}
          done={
            /* SECURITY-R2 SEC2-012 (hand-off H-4): sign-up no longer signs anyone in — a new
               address and an existing one get the same answer and no cookie — so the way on is
               to sign in, then the waitlist (`?next=`), never a link that assumes a session. */
            <div role="status">
              <p className="m-0 text-foreground">{t('signup.created')}</p>
              <p className="mt-2 mb-0 text-muted-foreground">{t('waitlist.sla', { days: authFigure('kyb.decision_sla_bd') })}</p>
              <p className="mt-3 mb-0">
                <InlineLink href={withQuery(routes.auth.login, { next: `/${locale}${routes.auth.waitlist}` })}>{t('login.title')}</InlineLink>
              </p>
            </div>
          }
          labels={{
            kind: t('signup.kindLabel'),
            kindCompany: t('signup.kindCompany'),
            kindCompanyHint: t('signup.kindCompanyHint'),
            kindPersonal: t('signup.kindPersonal'),
            kindPersonalHint: t('signup.kindPersonalHint'),
            name: t('shared.nameLabel'),
            email: t('signup.emailLabel'),
            emailHint: t('signup.emailHint'),
            password: t('shared.passwordLabel'),
            passwordHint: t('shared.passwordHint'),
            passwordShow: t('shared.passwordShowWord'),
            passwordHide: t('shared.passwordHideWord'),
            organisation: t('signup.orgNameLabel'),
            organisationHint: t('signup.orgNameHint'),
            country: t('signup.countryLabel'),
            countryChoose: t('signup.countryChoose'),
            registration: t('signup.registrationLabel'),
            registrationHint: t('signup.registrationHint'),
            actsForCompany: t('signup.actsForCompany'),
            residence: t('signup.residenceLabel'),
            businessUse: t('signup.businessUse'),
            required: t('shared.required'),
            tickRequired: t('signup.tickRequired'),
            submit: t('signup.submit'),
            submitting: t('shared.submitting'),
            created: t('signup.created'),
            duplicate: t('signup.duplicate'),
            freeMail: t('signup.freeMail'),
            freeMailNote: t('signup.freeMailNote'),
            fallback: t('shared.genericError'),
            refusal: { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') },
          }}
        />
      </PasswordFieldProvider>
    </AuthCard>
  )
}
