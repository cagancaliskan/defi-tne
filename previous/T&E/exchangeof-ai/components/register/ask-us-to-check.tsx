/* <AskUsToCheck> — the one control that asks Exchange of AI to check a commitment's terms
   against its Order Form (DECISIONS-SPEC D8, J24; W2-L6). It lives on the commitment's page
   only: Home's row and the Sell checklist link here (one place to ask, no second form in a flow).

   One stock outline Button posting `requestTermsCheckAction` through the Register's own form
   (the client-minted idempotency key, the locale, the refusal banner). On `ok` the page is read
   again, so the line above it turns into "We are checking its terms against the Order Form."
   A refusal is the house one sentence plus Details; `colleague_can_verify` names the people who
   can check it, which the action returns in `detail` and the sentence's `{names}` takes here.

   COMPOSED, NOT INSTALLED: a button that posts is the stock Button (21st.dev search recorded in
   components/compliance/terms-check-decision.tsx; nothing in the catalog is closer than the
   primitive). */
'use client'

import { useEffect } from 'react'

import { useRouter } from '@/i18n/navigation'
import { requestTermsCheckAction } from '@/lib/actions/register/terms-check'
import type { RegisterState } from './action-state'
import { Banner, RegisterForm, Submit, type BannerLabels } from './form'

/** The banner's words for this state: `{names}` filled from the refusal's detail. */
function labelsFor(state: RegisterState, banner: BannerLabels): BannerLabels {
  if (state.status !== 'refused' || state.code !== 'colleague_can_verify') return banner
  const template = banner.messages.colleague_can_verify
  if (!template || !state.detail) return banner
  return { ...banner, messages: { ...banner.messages, colleague_can_verify: template.replace('{names}', state.detail) } }
}

export function AskUsToCheck({
  commitmentId,
  locale,
  label,
  pendingLabel,
  banner,
}: {
  commitmentId: string
  locale: 'en' | 'tr'
  /** `common.work.action.askCheck` — "Ask us to check". */
  label: string
  pendingLabel: string
  banner: BannerLabels
}) {
  return (
    <RegisterForm action={requestTermsCheckAction} locale={locale} hidden={{ commitmentId }} className="inline-block">
      {(state) =>
        state.status === 'ok' ? (
          <RefreshNow />
        ) : (
          <div className="inline-flex flex-wrap items-center gap-2" data-ask-check>
            <Banner state={state} labels={labelsFor(state, banner)} />
            <Submit label={label} pendingLabel={pendingLabel} variant="outline" size="sm" />
          </div>
        )
      }
    </RegisterForm>
  )
}

/* The request is on file: read the page again, which now says we are checking. `useRouter` is
   @/i18n/navigation's (rule 11). */
function RefreshNow() {
  const router = useRouter()
  useEffect(() => {
    router.refresh()
  }, [router])
  return null
}
