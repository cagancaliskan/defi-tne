/* /login — the sign-in card (T6; w4-settings-front.md §6.3).

   Five controls in <main>: email, password, its "Show", "Forgotten your password?" on the
   password's label row, and Sign in. "Request access" is the header's door, not a line under the
   form. The Forgot link and the toggle's long names reach the password field through
   <PasswordFieldProvider>: the form in between is the security round's and is rendered as it
   ships.

   Its metadata (go-live phase 1, lane A, 18 Oct 2026; lib/site/metadata.ts): "Sign in", the card's own line as the
   description, the bare `/login` as the canonical (a `?next=` is the same page), robots from the one switch. Not in
   the sitemap: a public door, not a page to find. */
import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { InlineLink } from '@/components/app/inline-link'
import { AuthCard } from '@/components/auth/auth-card'
import { LoginForm } from '@/components/auth/login-form'
import { PasswordFieldProvider } from '@/components/auth/password-field'
import { authFigure } from '@/components/auth/facts'
import { localeLess } from '@/components/auth/refusal-copy'
import type { Locale } from '@/i18n/routing'
import { safeNextPath } from '@/lib/auth/step-up'
import { routes, withQuery } from '@/lib/routes'
import { publicPageMetadata } from '@/lib/site/page-metadata'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'auth' })
  return publicPageMetadata({ locale: locale as Locale, path: routes.auth.login, title: t('login.title'), description: t('login.lede') })
}

export default async function LoginPage({ params, searchParams }: PageProps<'/[locale]'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('auth')
  const c = await getTranslations('common')
  /* `?next=` — where "Sign in to accept" (an invitation, SEC-066) or any other page that sent the
     reader here wants them back. `safeNextPath` accepts a same-origin, locale-prefixed path and
     nothing else; anything it refuses is dropped and sign-in lands where it always did. */
  const sp = await searchParams
  const next = safeNextPath(Array.isArray(sp.next) ? sp.next[0] : sp.next)

  return (
    <AuthCard locale={locale as Locale} here={withQuery(routes.auth.login, { next })} door="requestAccess" title={t('login.title')} lede={t('login.lede')}>
      <PasswordFieldProvider
        aside={
          <InlineLink href={routes.auth.forgot} arrow={false} data-forgot-link="">
            {t('login.forgot')}
          </InlineLink>
        }
        names={{ show: t('shared.passwordShow'), hide: t('shared.passwordHide') }}
      >
        <LoginForm
          locale={locale as Locale}
          next={routes.home}
          back={next ? localeLess(next) : undefined}
          labels={{
            email: t('shared.emailLabel'),
            password: t('shared.passwordLabel'),
            passwordShow: t('shared.passwordShowWord'),
            passwordHide: t('shared.passwordHideWord'),
            submit: t('login.submit'),
            submitting: t('login.submitting'),
            failed: t('login.failed'),
            locked: t('login.locked', { minutes: authFigure('auth.lockout_window_minutes') }),
            fallback: t('shared.genericError'),
            refusal: { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') },
          }}
        />
      </PasswordFieldProvider>
    </AuthCard>
  )
}
