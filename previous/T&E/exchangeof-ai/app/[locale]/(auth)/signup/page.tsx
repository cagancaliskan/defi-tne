/* /signup — "Request access": who the account is for, then only what that answer needs.

   `?kind=personal` opens on "Just me", `?kind=company` on "A company" (landing audit #4, 17 Oct
   2026): the landing's two reader doors, "Join as yourself" and "Join as a company", each open the
   form on the answer their picture shows. Any other value, or none, is the form's own first answer,
   "A company" — never a 404 for a query value. The kind is only where the chooser starts: the
   visitor can still change it, and the server reads the posted radio, never the query.

   Its metadata (go-live phase 1, lane A, 18 Oct 2026; lib/site/metadata.ts): "Request access", a two-sentence
   description (`auth.signup.metaDescription`), the bare `/signup` as the canonical (both `?kind=` doors are the
   same page), robots from the one switch. Not in the sitemap: a public door, not a page to find. */
import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { InlineLink } from '@/components/app/inline-link'
import { AuthCard } from '@/components/auth/auth-card'
import { PasswordFieldProvider } from '@/components/auth/password-field'
import { SignupForm, type SignupKind } from '@/components/auth/signup-form'
import { countryOptions } from '@/components/auth/countries'
import { authFigure } from '@/components/auth/facts'
import type { Locale } from '@/i18n/routing'
import { routes, withQuery } from '@/lib/routes'
import { publicPageMetadata } from '@/lib/site/page-metadata'

/** The chooser's starting answer from `?kind=`; anything but the two answers is no answer. */
function kindOf(v: string | string[] | undefined): SignupKind | undefined {
  return v === 'personal' || v === 'company' ? v : undefined
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'auth' })
  return publicPageMetadata({ locale: locale as Locale, path: routes.auth.signup, title: t('signup.title'), description: t('signup.metaDescription') })
}

export default async function SignupPage({ params, searchParams }: PageProps<'/[locale]'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const kind = kindOf((await searchParams).kind)
  const t = await getTranslations('auth')
  const c = await getTranslations('common')

  return (
    <AuthCard locale={locale as Locale} here={withQuery(routes.auth.signup, { kind })} door="signIn" title={t('signup.title')} lede={t('signup.lede')} template="flow" wide>
      {/* "A company, or just me?" (W2-L7, DECISIONS-SPEC D9): the form asks who the account is
          for first, then only what that answer needs. No country is preselected. */}
      <PasswordFieldProvider names={{ show: t('shared.passwordShow'), hide: t('shared.passwordHide') }}>
        <SignupForm
          locale={locale as Locale}
          initialKind={kind}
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
