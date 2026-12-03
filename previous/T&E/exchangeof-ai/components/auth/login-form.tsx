'use client'

import { signInAction } from '@/lib/actions/auth/sign-in'
import { AuthForm } from './auth-form'
import { Field } from './field'
import { PasswordField } from './password-field'
import { StateBanner, SubmitButton } from './form-parts'
import { fieldError } from './action-state'
import { PasskeySignIn } from './passkey-sign-in'

export type LoginLabels = {
  email: string
  /** Optional: the sign-in card carries no hint under the address (Wave 1). */
  emailHint?: string
  password: string
  passwordShow: string
  passwordHide: string
  submit: string
  submitting: string
  failed: string
  locked: string
  fallback: string
  refusal: { label: string; rule: string; audited: string }
}

export function LoginForm({
  locale,
  labels,
  next,
  back,
}: {
  locale: 'en' | 'tr'
  labels: LoginLabels
  next: string
  /** The page that sent the reader here (`?next=`, already accepted by `safeNextPath` and made
   *  locale-less): a signed-in person goes back to it rather than to their landing area — the
   *  invitation they were asked to sign in to accept (SEC-066). */
  back?: string
}) {
  return (
    <>
      <AuthForm action={signInAction} locale={locale} fallbackTo={next} preferTo={back ? { onCode: 'signed_in', to: back } : undefined}>
        {(state) => (
          <>
            <StateBanner
              state={state}
              messages={{ sign_in_failed: labels.failed, sign_in_locked: labels.locked, fallback: labels.fallback }}
              refusalLabels={labels.refusal}
            />
            <Field
              id="login-email"
              name="email"
              type="email"
              label={labels.email}
              hint={labels.emailHint}
              autoComplete="username"
              inputMode="email"
              required
              error={fieldError(state, 'email')}
            />
            <PasswordField
              name="password"
              label={labels.password}
              autoComplete="current-password"
              labels={{ show: labels.passwordShow, hide: labels.passwordHide }}
              error={fieldError(state, 'password')}
            />
            <SubmitButton label={labels.submit} pendingLabel={labels.submitting} />
          </>
        )}
      </AuthForm>
      {/* Round 4 · Part 2 (debt #3): a passkey is two-step on its own — no code step after it. */}
      <PasskeySignIn locale={locale} next={next} back={back} locked={labels.locked} />
    </>
  )
}

