/* The two forms of recovery from a lost phone, on /mfa (Round 4 · Part 2, debt register #47;
   founder Q-F7). Every word comes from the page.

     StartRecoveryForm   "Lost your phone?": the consent tick to the video check (J32 — the check
                         starts only after it) and "Start recovery". A success replaces the form
                         with the sentence that says what happens next.
     CancelRecoveryForm  the mail's cancel link: one sentence and one button. Opening the link does
                         nothing (a mail scanner's prefetch cancels nobody); the POST spends it. */
'use client'

import type { ReactNode } from 'react'

import { AuthForm } from './auth-form'
import { StateBanner, SubmitButton } from './form-parts'
import { cancelTwoStepRecoveryAction, startTwoStepRecoveryAction } from '@/lib/actions/auth/recovery'

type RefusalLabels = { label: string; rule: string; audited: string }

export function StartRecoveryForm({
  locale,
  labels,
  done,
}: {
  locale: 'en' | 'tr'
  labels: { consent: string; start: string; starting: string; fallback: string; refusal: RefusalLabels }
  done: ReactNode
}) {
  return (
    <AuthForm action={startTwoStepRecoveryAction} locale={locale} onDone={() => <>{done}</>}>
      {(state) => (
        <>
          <StateBanner state={state} messages={{ fallback: labels.fallback }} refusalLabels={labels.refusal} />
          <label className="mb-4 flex min-h-[24px] items-start gap-2 text-body">
            <input type="checkbox" name="consent" value="on" className="mt-1 size-4 shrink-0 accent-primary" data-testid="recovery-consent" />
            {labels.consent}
          </label>
          <SubmitButton label={labels.start} pendingLabel={labels.starting} />
        </>
      )}
    </AuthForm>
  )
}

export function CancelRecoveryForm({
  locale,
  token,
  labels,
  done,
}: {
  locale: 'en' | 'tr'
  token: string
  labels: { submit: string; submitting: string; fallback: string; refusal: RefusalLabels }
  done: ReactNode
}) {
  return (
    <AuthForm action={cancelTwoStepRecoveryAction} locale={locale} hidden={{ token }} onDone={() => <>{done}</>}>
      {(state) => (
        <>
          <StateBanner state={state} messages={{ fallback: labels.fallback }} refusalLabels={labels.refusal} />
          <SubmitButton label={labels.submit} pendingLabel={labels.submitting} />
        </>
      )}
    </AuthForm>
  )
}
