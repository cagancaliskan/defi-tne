/* The sign-in code step on /mfa (SECURITY-R1 SEC-011; L1-MFA-READY.md §4).

   After a right password, when two-step sign-in is on, there is no session yet — a signed
   challenge cookie (ten minutes, five tries) stands in for one. One field: the six digits the
   app shows. "Use a recovery code instead" swaps the field and posts to the recovery action,
   which spends the code and tells the person. "Trust this browser for thirty days" is drawn only
   when the page says it may be offered (every seat in a customer or provider organisation);
   the action checks that again and ignores the tick otherwise. On success the action answers
   the seat's landing and the session cookie is already set, so the form follows it.

   THE FORM OUTLIVES ITS OWN SUCCESS (final gate, 25 Sep 2026). A right code spends the challenge
   and sets the session cookie; a Server Action that writes a cookie makes Next render /mfa again
   in the same response, and that render finds no challenge — the page used to answer it by
   swapping this form for "This step has expired", which unmounted the form before it could
   follow its landing, and a person who had just signed in was told to sign in again. So the page
   always renders this component and hands it `pending` and the expired sentence: with no
   challenge it draws that sentence, unless its own answer is the success it is following. */
'use client'

import { useState, type ReactNode } from 'react'

import { SubmitButton } from '@/components/app/submit-button'
import { IDLE } from '@/components/auth/action-state'
import { Field } from '@/components/auth/field'
import { Button } from '@/components/ui/button'
import { useRecoveryCodeAction, verifySignInCodeAction } from '@/lib/actions/auth/mfa'
import { routes } from '@/lib/routes'
import { AccountBanner, NavigateOnOk, fieldMessage } from './account-banner'
import type { CommonLabels, SignInCodeLabels } from './labels'
import { useKeyedAction } from './use-keyed-action'

export function SignInCodeForm({
  locale,
  pending = true,
  expired = null,
  trustOffered,
  labels,
  common,
}: {
  locale: 'en' | 'tr'
  /** A live challenge: a right password within the last ten minutes, and tries left. */
  pending?: boolean
  /** What to draw when there is no challenge and this form is not following a success. */
  expired?: ReactNode
  trustOffered: boolean
  labels: SignInCodeLabels
  common: CommonLabels
}) {
  const [mode, setMode] = useState<'app' | 'recovery'>('app')
  return (
    <div className="flex flex-col gap-3">
      {mode === 'app' ? (
        <CodeForm key="app" locale={locale} recovery={false} pending={pending} expired={expired} trustOffered={trustOffered} labels={labels} common={common} />
      ) : (
        <CodeForm key="recovery" locale={locale} recovery pending={pending} expired={expired} trustOffered={trustOffered} labels={labels} common={common} />
      )}
      {pending ? (
        <div>
          <Button type="button" variant="ghost" size="sm" onClick={() => setMode(mode === 'app' ? 'recovery' : 'app')} data-testid="sign-in-code-switch">
            {mode === 'app' ? labels.useRecovery : labels.useApp}
          </Button>
        </div>
      ) : null}
    </div>
  )
}

function CodeForm({
  locale,
  recovery,
  pending,
  expired,
  trustOffered,
  labels,
  common,
}: {
  locale: 'en' | 'tr'
  recovery: boolean
  pending: boolean
  expired: ReactNode
  trustOffered: boolean
  labels: SignInCodeLabels
  common: CommonLabels
}) {
  const { state, formAction, key } = useKeyedAction(recovery ? useRecoveryCodeAction : verifySignInCodeAction, IDLE)
  const to = state.status === 'ok' ? state.to : undefined
  // No challenge left: expired — unless this form's own success spent it, and is being followed.
  if (!pending && !to) return <>{expired}</>
  return (
    <form action={formAction} noValidate className="max-w-[360px]" data-testid={recovery ? 'sign-in-recovery-form' : 'sign-in-code-form'}>
      {to ? <NavigateOnOk to={to} /> : null}
      <input type="hidden" name="idempotencyKey" value={key} />
      <input type="hidden" name="locale" value={locale} />
      <AccountBanner
        state={state}
        common={common}
        remedies={{ mfa_challenge_expired: { label: labels.signInAgain, href: routes.auth.login } }}
      />
      <Field
        id={recovery ? 'sign-in-recovery' : 'sign-in-code'}
        name="code"
        label={recovery ? labels.recovery : labels.code}
        hint={recovery ? labels.recoveryHint : labels.codeHint}
        autoComplete="one-time-code"
        inputMode={recovery ? 'text' : 'numeric'}
        required
        error={fieldMessage(state, 'code', labels.missingCode)}
      />
      {trustOffered ? (
        <label className="mb-4 flex min-h-[24px] items-center gap-2 text-body">
          <input type="checkbox" name="trustDevice" value="on" className="size-4 shrink-0 accent-primary" />
          {labels.trust}
        </label>
      ) : null}
      <SubmitButton label={labels.submit} pendingLabel={common.working} full />
    </form>
  )
}
