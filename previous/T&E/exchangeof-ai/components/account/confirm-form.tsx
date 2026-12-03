/* "Confirm it's you" — the step-up form on /account/confirm (SECURITY-R1 SEC-011).

   The password, and the code from the authenticator app (or a recovery code) when two-step
   sign-in is on; the page decides whether to draw the code field (`twoStepState().enabled`),
   and the action checks again. On success `stepUpAction` stamps this session and answers the
   page to go back to — `next`, only when `safeNextPath` accepted it — which this form follows;
   with no `next` it says the confirmation holds for ten minutes and stays. */
'use client'

import { SubmitButton } from '@/components/app/submit-button'
import { IDLE } from '@/components/auth/action-state'
import { Field } from '@/components/auth/field'
import { PasswordField } from '@/components/auth/password-field'
import { stepUpAction } from '@/lib/actions/auth/step-up'
import { AccountBanner, NavigateOnOk, fieldMessage } from './account-banner'
import type { CommonLabels, ConfirmLabels } from './labels'
import { useKeyedAction } from './use-keyed-action'

export function StepUpForm({
  locale,
  next,
  needCode,
  labels,
  common,
}: {
  locale: 'en' | 'tr'
  /** The locale-prefixed page to go back to, already accepted by `safeNextPath`; or null. */
  next: string | null
  needCode: boolean
  labels: ConfirmLabels
  common: CommonLabels
}) {
  const { state, formAction, key } = useKeyedAction(stepUpAction, IDLE)
  const to = state.status === 'ok' ? state.to : undefined
  return (
    <form action={formAction} noValidate className="max-w-[420px]" data-testid="step-up-form">
      {to ? <NavigateOnOk to={to} /> : null}
      <input type="hidden" name="idempotencyKey" value={key} />
      <input type="hidden" name="locale" value={locale} />
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <AccountBanner state={state} common={common} done={to ? undefined : { stepped_up: labels.done }} />
      <PasswordField
        name="password"
        label={labels.password}
        autoComplete="current-password"
        labels={{ show: common.show, hide: common.hide }}
        error={fieldMessage(state, 'password', labels.missingPassword)}
      />
      {needCode ? (
        <Field
          id="step-up-code"
          name="code"
          label={labels.code}
          autoComplete="one-time-code"
          required
          error={fieldMessage(state, 'code', labels.missingCode)}
        />
      ) : null}
      <SubmitButton label={labels.submit} pendingLabel={common.working} />
    </form>
  )
}
