/* /contact — "Contact us", "Join the waitlist" (`?about=waitlist`) and "For AI providers"
   (`?about=provider`) (Round 3 · Stage 6, lane B; plan Part 5a; founder, 10 Oct 2026).

     Exchange of AI                                                    Sign in
     ┌ Contact us ─────────────────────────────┐
     │ Name · Work email · Company              │
     │ I want to… Buy · Sell · Both · Enrol as an AI provider · Ask a question
     │ Message                                   │
     │ [██ Send ██]                              │
     │ Ready now? Request access →               │
     └──────────────────────────────────────────┘

   One page, one form (components/auth/lead-form.tsx); `?about=` switches only the title — and, for
   a provider, the one sentence saying that joining here is how a provider enrols and that T&E
   follows up (the quiet-pass allowlist's instruction row), with "Enrol as an AI provider" chosen.
   Any other `about` is "Contact us": never a 404 for a query value. Signed in or out alike — a
   message is not an account, and the page reads no session. The census counts it (49, the plan's
   second page under PAGE_CEILING 45 with `/series`).

   Its metadata (go-live phase 1, lane A, 18 Oct 2026; lib/site/metadata.ts): the title `about` chooses, one
   description for all three (`auth.contact.metaDescription`), and ONE canonical — the bare `/contact` — so the
   waitlist and the provider variants are the same page to a search engine; robots from the one switch. */
import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { InlineLink } from '@/components/app/inline-link'
import { AuthCard } from '@/components/auth/auth-card'
import { LeadForm } from '@/components/auth/lead-form'
import type { Locale } from '@/i18n/routing'
import { routes, withQuery } from '@/lib/routes'
import { publicPageMetadata } from '@/lib/site/page-metadata'

type About = 'waitlist' | 'provider' | null

function aboutOf(v: string | string[] | undefined): About {
  return v === 'waitlist' || v === 'provider' ? v : null
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}): Promise<Metadata> {
  const { locale } = await params
  const about = aboutOf((await searchParams).about)
  const t = await getTranslations({ locale, namespace: 'auth' })
  const title = about === 'waitlist' ? t('contact.titleWaitlist') : about === 'provider' ? t('contact.titleProvider') : t('contact.titleContact')
  return publicPageMetadata({ locale: locale as Locale, path: routes.contact, title, description: t('contact.metaDescription') })
}

export default async function ContactPage({ params, searchParams }: PageProps<'/[locale]'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const about = aboutOf((await searchParams).about)
  const t = await getTranslations('auth')
  const c = await getTranslations('common')
  const nav = await getTranslations('nav')

  const title = about === 'waitlist' ? t('contact.titleWaitlist') : about === 'provider' ? t('contact.titleProvider') : t('contact.titleContact')

  return (
    <AuthCard
      locale={locale as Locale}
      here={withQuery(routes.contact, { about })}
      door="signIn"
      title={title}
      lede={about === 'provider' ? t('contact.providerLede') : undefined}
      template="flow"
      footerNote={
        <span>
          {t('contact.readyNow')} <InlineLink href={routes.auth.signup}>{nav('items.requestAccess')}</InlineLink>
        </span>
      }
    >
      <LeadForm
        locale={locale as Locale}
        kind={about === 'waitlist' ? 'waitlist' : 'contact'}
        initialInterest={about === 'provider' ? 'provider' : undefined}
        labels={{
          name: t('shared.nameLabel'),
          email: t('contact.emailLabel'),
          company: t('contact.companyLabel'),
          companyHint: t('contact.companyHint'),
          interest: t('contact.interestLabel'),
          interests: {
            buy: t('contact.interest.buy'),
            sell: t('contact.interest.sell'),
            both: t('contact.interest.both'),
            provider: t('contact.interest.provider'),
            question: t('contact.interest.question'),
          },
          message: t('contact.messageLabel'),
          messageHint: t('contact.messageHint'),
          messageRequired: t('contact.messageRequired'),
          required: t('shared.required'),
          submit: t('contact.submit'),
          submitting: t('shared.submitting'),
          done: t('contact.done'),
          fallback: t('shared.genericError'),
          limited: t('refusals.lead_limited'),
          refusal: { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') },
        }}
      />
    </AuthCard>
  )
}
