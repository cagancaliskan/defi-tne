/* The short forms: forgot, reset, accept an invitation, sign out — and the email confirmation
   link's button and its "Send the link again" (SEC-L2, 29 Sep 2026).

   They share one shape and would be four near-identical files; they are here together
   because reading them side by side is how you check that the same guard, the same key and
   the same banner are on all four. */
'use client'

import type { ReactNode } from 'react'

import { requestPasswordResetAction, resetPasswordAction } from '@/lib/actions/auth/password'
import { acceptInvitationAction } from '@/lib/actions/auth/invitation'
import { confirmEmailAction, resendVerificationAction } from '@/lib/actions/auth/email-verify'
import { signOutAction } from '@/lib/actions/auth/sign-out'
import { setActiveOrganizationAction } from '@/lib/actions/auth/members'
import { AuthForm } from './auth-form'
import { Field } from './field'
import { PasswordField } from './password-field'
import { StateBanner, SubmitButton } from './form-parts'
import { fieldError } from './action-state'

export type RefusalLabels = { label: string; rule: string; audited: string }

export function ForgotForm({
  locale,
  labels,
}: {
  locale: 'en' | 'tr'
  labels: { email: string; emailHint?: string; submit: string; submitting: string; sent: string; fallback: string; refusal: RefusalLabels }
}) {
  return (
    <AuthForm
      action={requestPasswordResetAction}
      locale={locale}
      onDone={() => (
        <p role="status" className="m-0 text-foreground">
          {labels.sent}
        </p>
      )}
    >
      {(state) => (
        <>
          <StateBanner state={state} messages={{ fallback: labels.fallback }} refusalLabels={labels.refusal} />
          <Field
            id="forgot-email"
            name="email"
            type="email"
            label={labels.email}
            hint={labels.emailHint}
            autoComplete="username"
            inputMode="email"
            required
            error={fieldError(state, 'email')}
          />
          <SubmitButton label={labels.submit} pendingLabel={labels.submitting} />
        </>
      )}
    </AuthForm>
  )
}

export function ResetForm({
  locale,
  token,
  labels,
  done,
}: {
  locale: 'en' | 'tr'
  token: string
  labels: {
    password: string
    passwordHint: string
    passwordShow: string
    passwordHide: string
    submit: string
    submitting: string
    expired: string
    fallback: string
    refusal: RefusalLabels
  }
  done: ReactNode
}) {
  return (
    <AuthForm action={resetPasswordAction} locale={locale} hidden={{ token }} onDone={() => <>{done}</>}>
      {(state) => (
        <>
          <StateBanner state={state} messages={{ invitation_expired: labels.expired, fallback: labels.fallback }} refusalLabels={labels.refusal} />
          <PasswordField
            name="password"
            label={labels.password}
            hint={labels.passwordHint}
            autoComplete="new-password"
            labels={{ show: labels.passwordShow, hide: labels.passwordHide }}
            error={fieldError(state, 'password')}
          />
          <SubmitButton label={labels.submit} pendingLabel={labels.submitting} />
        </>
      )}
    </AuthForm>
  )
}

/** The one button on `/verify/<token>` (SEC-L2). The page draws it and nothing else: the link is
 *  spent by this POST, never by opening the page, so a mail scanner's prefetch confirms nothing. */
export function ConfirmEmailForm({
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
    <AuthForm action={confirmEmailAction} locale={locale} hidden={{ token }} onDone={() => <>{done}</>}>
      {(state) => (
        <>
          <StateBanner state={state} messages={{ fallback: labels.fallback }} refusalLabels={labels.refusal} />
          <SubmitButton label={labels.submit} pendingLabel={labels.submitting} />
        </>
      )}
    </AuthForm>
  )
}

/** "Send the link again" on the Waitlist page (SEC-L2). Its answer replaces it in place. */
export function ResendVerificationForm({
  locale,
  labels,
}: {
  locale: 'en' | 'tr'
  labels: { submit: string; submitting: string; sent: string; alreadyConfirmed: string; fallback: string; refusal: RefusalLabels }
}) {
  return (
    <AuthForm
      action={resendVerificationAction}
      locale={locale}
      onDone={(state) => (
        <p role="status" className="m-0 text-foreground">
          {state.status === 'ok' && state.code === 'email_already_confirmed' ? labels.alreadyConfirmed : labels.sent}
        </p>
      )}
    >
      {(state) => (
        <>
          <StateBanner state={state} messages={{ fallback: labels.fallback }} refusalLabels={labels.refusal} />
          <SubmitButton label={labels.submit} pendingLabel={labels.submitting} variant="outline" full={false} />
        </>
      )}
    </AuthForm>
  )
}

export function AcceptInvitationForm({
  locale,
  invitationId,
  needsAccount,
  labels,
  done,
}: {
  locale: 'en' | 'tr'
  invitationId: string
  needsAccount: boolean
  labels: {
    name: string
    password: string
    passwordHint: string
    passwordShow: string
    passwordHide: string
    submit: string
    submitting: string
    expired: string
    exclusive: string
    fallback: string
    refusal: RefusalLabels
  }
  done: ReactNode
}) {
  return (
    <AuthForm action={acceptInvitationAction} locale={locale} hidden={{ invitationId }} onDone={() => <>{done}</>}>
      {(state) => (
        <>
          <StateBanner
            state={state}
            messages={{
              invitation_expired: labels.expired,
              org_type_exclusivity: labels.exclusive,
              fallback: labels.fallback,
            }}
            refusalLabels={labels.refusal}
          />
          {needsAccount ? (
            <>
              <Field id="invite-name" name="name" label={labels.name} autoComplete="name" required error={fieldError(state, 'name')} />
              <PasswordField
                name="password"
                label={labels.password}
                hint={labels.passwordHint}
                autoComplete="new-password"
                labels={{ show: labels.passwordShow, hide: labels.passwordHide }}
                error={fieldError(state, 'password')}
              />
            </>
          ) : null}
          <SubmitButton label={labels.submit} pendingLabel={labels.submitting} />
        </>
      )}
    </AuthForm>
  )
}

export function SignOutButton({ locale, label, pendingLabel }: { locale: 'en' | 'tr'; label: string; pendingLabel: string }) {
  return (
    <AuthForm action={signOutAction} locale={locale}>
      {() => <SubmitButton label={label} pendingLabel={pendingLabel} variant="outline" full={false} />}
    </AuthForm>
  )
}

/** ADR-08: the org switcher. Switching sets Better Auth's active organisation, which is
 *  what `app.tenant_id` is read from on the next request — so the page has to be
 *  re-requested, not patched. */
export function OrgSwitchButton({
  locale,
  organizationId,
  label,
  pendingLabel,
  labels,
}: {
  locale: 'en' | 'tr'
  organizationId: string
  label: string
  pendingLabel: string
  /* It rendered no banner at all, so `permission_denied` — "no seat in that organisation" —
     came back as nothing happening. The action carries `to` now and the page re-requests on
     success, so the only state left to draw here is the one that went wrong. */
  labels: { fallback: string; refusal: RefusalLabels }
}) {
  return (
    <AuthForm action={setActiveOrganizationAction} locale={locale} hidden={{ organizationId }}>
      {(state) => (
        <>
          <StateBanner state={state} messages={{ fallback: labels.fallback }} refusalLabels={labels.refusal} />
          <SubmitButton label={label} pendingLabel={pendingLabel} variant="outline" full={false} />
        </>
      )}
    </AuthForm>
  )
}
