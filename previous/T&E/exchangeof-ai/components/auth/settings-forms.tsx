/* The settings forms: the entity record, an invitation's revoke, removals, sessions and the
   password. Client, one action-state each. The Invite and Change role forms that stood here
   (a select, then W4-L2's role rows) were deleted at Round 3 · Stage 3: the People sheets draw
   `PresetInviteForm` / `PresetChangeRoleForm` (components/settings/people-forms.tsx) over the
   role presets, and nothing called the old pair any more. */
'use client'

import { useTranslations } from 'next-intl'

import { updateOrganizationAction } from '@/lib/actions/auth/organization'
import { revokeInvitationAction } from '@/lib/actions/auth/invitation'
import { removeMemberAction, revokeOtherSessionsAction } from '@/lib/actions/auth/members'
import { resetMemberTwoStepAction } from '@/lib/actions/auth/mfa'
import { changePasswordAction } from '@/lib/actions/auth/password'
import { ConfirmSubmit, type ConfirmLabels } from '@/components/app/confirm-submit'
import { AuthForm } from './auth-form'
import { Field, SelectField } from './field'
import { PasswordField } from './password-field'
import { StateBanner, SubmitButton } from './form-parts'
import { fieldError } from './action-state'
import type { RefusalLabels } from './simple-forms'

type Option = { value: string; label: string }

/* A REFUSAL UNDER IMPERSONATION SAYS WHY, ON EVERY FORM HERE (Wave 0 round 4).

   An impersonated session only reads: every action below answers `impersonation_refused`
   to it — the org, member and invitation writes through `assert`, the session and password
   ones through `guarded()`'s `permission: null` rule (lib/actions/auth/guard.ts). Unmapped,
   the banner printed the refusal's raw detail — a permission slug, or the code again — where
   a sentence belongs. The sentence is the one every area uses, `auth.guard.impersonationRefused`,
   read here rather than threaded through each page's labels, so a page that forgets to pass it
   cannot bring the raw slug back. */
function useImpersonationRefused(): string {
  const t = useTranslations('auth')
  return t('guard.impersonationRefused')
}

export function OrgForm({
  locale,
  labels,
  countries,
  timezones,
  defaults,
}: {
  locale: 'en' | 'tr'
  labels: Record<
    'displayName' | 'registrationNumber' | 'jurisdiction' | 'taxResidency' | 'addressHeading' | 'line1' | 'line2' | 'city' | 'postal' | 'country' | 'domain' | 'timezone' | 'submit' | 'submitting' | 'saved' | 'savedReKyb' | 'fallback',
    string
  > & { refusal: RefusalLabels }
  countries: readonly Option[]
  timezones: readonly Option[]
  defaults: Record<'displayName' | 'registrationNumber' | 'jurisdiction' | 'taxResidency' | 'line1' | 'line2' | 'city' | 'postalCode' | 'country' | 'domain' | 'timezone', string>
}) {
  const impersonationRefused = useImpersonationRefused()
  return (
    <AuthForm action={updateOrganizationAction} locale={locale}>
      {(state) => (
        <>
          <StateBanner
            state={state}
            messages={{ saved: labels.saved, saved_re_kyb: labels.savedReKyb, impersonation_refused: impersonationRefused, fallback: labels.fallback }}
            refusalLabels={labels.refusal}
          />
          <Field id="so-name" name="displayName" label={labels.displayName} defaultValue={defaults.displayName} required error={fieldError(state, 'displayName')} />
          <div className="grid gap-x-4 sm:grid-cols-3">
            <Field id="so-reg" name="registrationNumber" label={labels.registrationNumber} defaultValue={defaults.registrationNumber} error={fieldError(state, 'registrationNumber')} />
            <SelectField id="so-jur" name="jurisdiction" label={labels.jurisdiction} options={countries} defaultValue={defaults.jurisdiction} required error={fieldError(state, 'jurisdiction')} />
            <SelectField id="so-res" name="taxResidency" label={labels.taxResidency} options={countries} defaultValue={defaults.taxResidency} required error={fieldError(state, 'taxResidency')} />
          </div>
          <h2 className="mt-4 mb-2">{labels.addressHeading}</h2>
          <Field id="so-a1" name="addressLine1" label={labels.line1} defaultValue={defaults.line1} required error={fieldError(state, 'addressLine1')} />
          <Field id="so-a2" name="addressLine2" label={labels.line2} defaultValue={defaults.line2} error={fieldError(state, 'addressLine2')} />
          <div className="grid gap-x-4 sm:grid-cols-3">
            <Field id="so-city" name="addressCity" label={labels.city} defaultValue={defaults.city} required error={fieldError(state, 'addressCity')} />
            <Field id="so-post" name="addressPostalCode" label={labels.postal} defaultValue={defaults.postalCode} required error={fieldError(state, 'addressPostalCode')} />
            <SelectField id="so-country" name="addressCountry" label={labels.country} options={countries} defaultValue={defaults.country} required error={fieldError(state, 'addressCountry')} />
          </div>
          <div className="mt-4 grid gap-x-4 sm:grid-cols-2">
            <Field id="so-domain" name="corporateDomain" label={labels.domain} defaultValue={defaults.domain} error={fieldError(state, 'corporateDomain')} />
            <SelectField id="so-tz" name="primaryTimezone" label={labels.timezone} options={timezones} defaultValue={defaults.timezone} required error={fieldError(state, 'primaryTimezone')} />
          </div>
          <SubmitButton label={labels.submit} pendingLabel={labels.submitting} full={false} />
        </>
      )}
    </AuthForm>
  )
}

/* Revoking an invitation kills a link somebody may be about to click, and nothing tells
   them. So it asks first, and the four states are all here: the trigger, the consequence,
   the pending label on the real submit, and a banner for what came back. It used to render
   a bare ghost button with no confirmation and no banner at all — a click, and silence
   whether it worked or was refused. */
export function RevokeInvitationButton({
  locale,
  invitationId,
  label,
  pendingLabel,
  labels,
}: {
  locale: 'en' | 'tr'
  invitationId: string
  label: string
  pendingLabel: string
  labels: { confirm: ConfirmLabels; revoked: string; fallback: string; refusal: RefusalLabels }
}) {
  const impersonationRefused = useImpersonationRefused()
  return (
    <AuthForm action={revokeInvitationAction} locale={locale} hidden={{ invitationId }}>
      {(state) => (
        <>
          <StateBanner state={state} messages={{ revoked: labels.revoked, impersonation_refused: impersonationRefused, fallback: labels.fallback }} refusalLabels={labels.refusal} />
          <ConfirmSubmit labels={labels.confirm}>
            <SubmitButton label={label} pendingLabel={pendingLabel} full={false} />
          </ConfirmSubmit>
        </>
      )}
    </AuthForm>
  )
}

/* Removing a seat ends a colleague's access on one click and cannot be undone — the way
   back is a fresh invitation they have to accept again. The page used to print that
   sentence UNDER the button, as a caption nobody reads before clicking. It is now the
   consequence line of a confirmation that has to be opened first. */
export function RemoveMemberButton({
  locale,
  memberUserId,
  labels,
}: {
  locale: 'en' | 'tr'
  memberUserId: string
  labels: { submit: string; submitting: string; lastOwner: string; ownerByOwner: string; removed: string; fallback: string; confirm: ConfirmLabels; refusal: RefusalLabels }
}) {
  const impersonationRefused = useImpersonationRefused()
  return (
    <AuthForm action={removeMemberAction} locale={locale} hidden={{ memberUserId }}>
      {(state) => (
        <>
          <StateBanner
            state={state}
            messages={{
              removed: labels.removed,
              last_owner: labels.lastOwner,
              owner_by_owner_only: labels.ownerByOwner,
              impersonation_refused: impersonationRefused,
              fallback: labels.fallback,
            }}
            refusalLabels={labels.refusal}
          />
          <ConfirmSubmit labels={labels.confirm}>
            <SubmitButton label={labels.submit} pendingLabel={labels.submitting} full={false} />
          </ConfirmSubmit>
        </>
      )}
    </AuthForm>
  )
}

/* A MEMBER WHO LOST THEIR PHONE (SECURITY-R1 SEC-011, 25 Sep 2026).

   Clearing somebody's two-step sign-in lets them in with the password alone until they set it
   up again, so it asks first and says so — and the action asks for a fresh confirmation of the
   person doing it (`step_up_required` → "Confirm it's you", back to this page; the banner's
   default remedy, form-parts.tsx). The refusals it can meet each have their sentence in
   `auth.refusals`: `mfa_reset_self` (never your own — the page does not offer it on your own
   row), `mfa_reset_elsewhere` (the person also sits in another organisation, so Exchange of AI
   support resets it), and the owner rule. */
export function ResetTwoStepButton({
  locale,
  memberUserId,
  labels,
}: {
  locale: 'en' | 'tr'
  memberUserId: string
  labels: { submit: string; submitting: string; done: string; ownerByOwner: string; fallback: string; confirm: ConfirmLabels; refusal: RefusalLabels }
}) {
  return (
    <AuthForm action={resetMemberTwoStepAction} locale={locale} hidden={{ memberUserId }}>
      {(state) => (
        <>
          <StateBanner
            state={state}
            messages={{ mfa_reset: labels.done, owner_by_owner_only: labels.ownerByOwner, fallback: labels.fallback }}
            refusalLabels={labels.refusal}
          />
          <ConfirmSubmit labels={labels.confirm} testId={`reset-two-step:${memberUserId}`}>
            <SubmitButton label={labels.submit} pendingLabel={labels.submitting} full={false} />
          </ConfirmSubmit>
        </>
      )}
    </AuthForm>
  )
}

/* Signing every other device out is not reversible from here — whatever was half-finished
   in those sessions is gone and the person has to sign in again — and it sat next to
   Sign out as an identical hollow button. It asks first now, and says what it takes with it. */
export function RevokeSessionsForm({
  locale,
  labels,
}: {
  locale: 'en' | 'tr'
  labels: { submit: string; submitting: string; done: string; fallback: string; confirm: ConfirmLabels; refusal: RefusalLabels }
}) {
  const impersonationRefused = useImpersonationRefused()
  return (
    <AuthForm action={revokeOtherSessionsAction} locale={locale}>
      {(state) => (
        <>
          <StateBanner state={state} messages={{ sessions_revoked: labels.done, impersonation_refused: impersonationRefused, fallback: labels.fallback }} refusalLabels={labels.refusal} />
          <ConfirmSubmit labels={labels.confirm}>
            <SubmitButton label={labels.submit} pendingLabel={labels.submitting} full={false} />
          </ConfirmSubmit>
        </>
      )}
    </AuthForm>
  )
}

export function ChangePasswordForm({
  locale,
  labels,
}: {
  locale: 'en' | 'tr'
  labels: {
    current: string
    next: string
    hint: string
    show: string
    hide: string
    submit: string
    submitting: string
    changed: string
    fallback: string
    refusal: RefusalLabels
  }
}) {
  const impersonationRefused = useImpersonationRefused()
  return (
    <AuthForm action={changePasswordAction} locale={locale}>
      {(state) => (
        <>
          <StateBanner state={state} messages={{ password_changed: labels.changed, impersonation_refused: impersonationRefused, fallback: labels.fallback }} refusalLabels={labels.refusal} />
          <div className="grid gap-x-4 sm:grid-cols-2">
            <PasswordField name="currentPassword" label={labels.current} autoComplete="current-password" labels={{ show: labels.show, hide: labels.hide }} error={fieldError(state, 'currentPassword')} />
            <PasswordField name="newPassword" label={labels.next} hint={labels.hint} autoComplete="new-password" labels={{ show: labels.show, hide: labels.hide }} error={fieldError(state, 'newPassword')} />
          </div>
          <SubmitButton label={labels.submit} pendingLabel={labels.submitting} full={false} />
        </>
      )}
    </AuthForm>
  )
}
