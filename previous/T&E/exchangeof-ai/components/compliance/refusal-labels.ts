/* The refusal labels every compliance form takes, built once, on the SERVER (SECURITY-R1
   SEC-011, SEC-019).

   Eleven pages each spelled out the same four strings, and the refusal SENTENCE was the one
   thing none of them passed: <ComplianceForm> and the waitlist forms looked it up in the browser
   with `useTranslations('compliance')`, which is why `compliance.shared.refused` rode to every
   visitor in the client catalogue (i18n/client-messages.ts CLIENT_SUBTREES). The sentences
   travel with the page now, as `refused`, and the sub-tree can leave the client pick.

   `step_up_required` carries its own remedy: "Confirm it's you" at
   /account/confirm?next=<this page>, locale-prefixed because that is the only shape
   `safeNextPath` accepts (lib/auth/step-up.ts). The officer confirms, is sent back, and submits
   again — every four-eyes approve and every apply asks for it (payout, ladder, halt restore,
   appeal overturn). A held session (`mfa_required`, `trading_prohibition_stale`) is sent to
   Account › Security, where two-step sign-in is turned on and the prohibition is signed. Every
   other refusal keeps the page's remedy (normally "Open the queue again": the row moved on
   while the page was open). */
import { getTranslations } from 'next-intl/server'

import type { RefusalLabels } from '@/components/compliance/compliance-form'
import { routes, withQuery } from '@/lib/routes'

type Remedy = { label: string; href: string }

/** /account/confirm, sent back to `current` in this locale afterwards (`safeNextPath`). */
export function complianceStepUpHref(locale: string, current: string): string {
  return withQuery(routes.account.confirm, { next: `/${locale}${current}` })
}

/** Every sentence a compliance refusal can print, by code, `fallback` included. */
export async function complianceRefusalSentences(): Promise<Readonly<Record<string, string>>> {
  const t = await getTranslations('compliance')
  return t.raw('shared.refused') as Readonly<Record<string, string>>
}

/** The four labels, the sentences and the remedies for a form on the page at `current`. */
export async function complianceRefusalLabels(locale: string, current: string, remedy?: Remedy): Promise<RefusalLabels> {
  const t = await getTranslations('compliance')
  const c = await getTranslations('common')
  return {
    refusalLabel: c('refusal.label'),
    refusalRule: c('refusal.rule'),
    refusalAudited: c('refusal.audited'),
    fallback: t('shared.genericError'),
    remedy,
    refused: await complianceRefusalSentences(),
    remedies: {
      step_up_required: { label: t('shared.confirmIt'), href: complianceStepUpHref(locale, current) },
      mfa_required: { label: t('shared.openSecurity'), href: routes.account.security },
      trading_prohibition_stale: { label: t('shared.openSecurity'), href: routes.account.security },
    },
  }
}
