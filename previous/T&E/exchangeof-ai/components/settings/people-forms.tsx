/* The People forms of Round 3 · Stage 3: Invite and Change role with the role presets
   (<RolePicker>), and the four department forms. Client, one action-state each, built from the
   auth forms' parts (components/auth/{auth-form,form-parts,field}.tsx) so a banner, a refusal and
   a pending label read as everywhere else in Settings.

   The invitation and the role change post to the same actions as before
   (lib/actions/auth/{invitation,members}.ts) with the same `role` field; the department forms post
   to lib/actions/settings/departments.ts. Every success of a department form names the sheet to
   return to, so the page re-reads and the list is current. */
'use client'

import { useTranslations } from 'next-intl'

import { ConfirmSubmit, type ConfirmLabels } from '@/components/app/confirm-submit'
import { fieldError } from '@/components/auth/action-state'
import { AuthForm } from '@/components/auth/auth-form'
import { Field, SelectField } from '@/components/auth/field'
import { StateBanner, SubmitButton } from '@/components/auth/form-parts'
import type { RefusalLabels } from '@/components/auth/simple-forms'
import { inviteMemberAction } from '@/lib/actions/auth/invitation'
import { changeMemberRoleAction } from '@/lib/actions/auth/members'
import { archiveDepartmentAction, createDepartmentAction, renameDepartmentAction, setMemberDepartmentAction } from '@/lib/actions/settings/departments'
import { RolePicker, type RolePickerLabels } from './role-picker'
import type { RolePresets } from './role-presets'

type Locale = 'en' | 'tr'

/** The impersonation sentence every area uses (components/auth/settings-forms.tsx does the same). */
function useImpersonationRefused(): string {
  return useTranslations('auth')('guard.impersonationRefused')
}

export type SeatRefusalLabels = { roleNotInOrg: string; ownerByOwner: string; officerByOwner: string; fallback: string; refusal: RefusalLabels }

/* ── Invite ─────────────────────────────────────────────────────────────────────────────── */

export function PresetInviteForm({
  locale,
  presets,
  defaultRole,
  picker,
  labels,
}: {
  locale: Locale
  presets: RolePresets
  defaultRole?: string
  picker: RolePickerLabels
  labels: SeatRefusalLabels & { email: string; submit: string; submitting: string; sent: string; freeMail: string }
}) {
  const impersonationRefused = useImpersonationRefused()
  return (
    <AuthForm action={inviteMemberAction} locale={locale}>
      {(state) => (
        <>
          <StateBanner
            state={state}
            messages={{
              invited: labels.sent,
              free_mail_domain: labels.freeMail,
              role_not_in_org: labels.roleNotInOrg,
              owner_by_owner_only: labels.ownerByOwner,
              officer_by_owner_only: labels.officerByOwner,
              impersonation_refused: impersonationRefused,
              fallback: labels.fallback,
            }}
            refusalLabels={labels.refusal}
          />
          <Field id="inv-email" name="email" type="email" label={labels.email} inputMode="email" required error={fieldError(state, 'email')} />
          <RolePicker presets={presets} defaultRole={defaultRole} idPrefix="inv-role" labels={picker} error={fieldError(state, 'role')} />
          <SubmitButton label={labels.submit} pendingLabel={labels.submitting} full={false} />
        </>
      )}
    </AuthForm>
  )
}

/* ── Change role ────────────────────────────────────────────────────────────────────────── */

export function PresetChangeRoleForm({
  locale,
  memberUserId,
  currentRole,
  presets,
  moreOpen,
  picker,
  labels,
}: {
  locale: Locale
  memberUserId: string
  currentRole: string
  presets: RolePresets
  moreOpen: boolean
  picker: RolePickerLabels
  labels: SeatRefusalLabels & { submit: string; submitting: string; changed: string; lastOwner: string }
}) {
  const impersonationRefused = useImpersonationRefused()
  return (
    <AuthForm action={changeMemberRoleAction} locale={locale} hidden={{ memberUserId }}>
      {(state) => (
        <>
          <StateBanner
            state={state}
            messages={{
              role_changed: labels.changed,
              last_owner: labels.lastOwner,
              role_not_in_org: labels.roleNotInOrg,
              owner_by_owner_only: labels.ownerByOwner,
              officer_by_owner_only: labels.officerByOwner,
              impersonation_refused: impersonationRefused,
              fallback: labels.fallback,
            }}
            refusalLabels={labels.refusal}
          />
          <RolePicker presets={presets} defaultRole={currentRole} moreOpen={moreOpen} idPrefix={`role-${memberUserId}`} labels={picker} error={fieldError(state, 'role')} />
          <SubmitButton label={labels.submit} pendingLabel={labels.submitting} variant="outline" full={false} />
        </>
      )}
    </AuthForm>
  )
}

/* ── Departments ────────────────────────────────────────────────────────────────────────── */

export type DepartmentRefusalLabels = {
  /** settings.departments.refusals.* */
  nameTaken: string
  companyOnly: string
  archived: string
  notFound: string
  fallback: string
  refusal: RefusalLabels
}

function departmentMessages(l: DepartmentRefusalLabels, impersonationRefused: string, done: Record<string, string>) {
  return {
    ...done,
    department_name_taken: l.nameTaken,
    department_company_only: l.companyOnly,
    department_archived: l.archived,
    not_found: l.notFound,
    impersonation_refused: impersonationRefused,
    fallback: l.fallback,
  }
}

/** Add a department: its name and one button. */
export function CreateDepartmentForm({
  locale,
  labels,
}: {
  locale: Locale
  labels: DepartmentRefusalLabels & { name: string; hint: string; submit: string; submitting: string; created: string }
}) {
  const impersonationRefused = useImpersonationRefused()
  return (
    <AuthForm action={createDepartmentAction} locale={locale}>
      {(state) => (
        <>
          <StateBanner state={state} messages={departmentMessages(labels, impersonationRefused, { department_created: labels.created })} refusalLabels={labels.refusal} />
          <Field id="department-name" name="name" label={labels.name} hint={labels.hint} required error={fieldError(state, 'name')} />
          <SubmitButton label={labels.submit} pendingLabel={labels.submitting} full={false} />
        </>
      )}
    </AuthForm>
  )
}

/** Rename one live department. Its submit is the sheet's one filled button. */
export function RenameDepartmentForm({
  locale,
  departmentId,
  currentName,
  labels,
}: {
  locale: Locale
  departmentId: string
  currentName: string
  labels: DepartmentRefusalLabels & { name: string; submit: string; submitting: string; renamed: string }
}) {
  const impersonationRefused = useImpersonationRefused()
  return (
    <AuthForm action={renameDepartmentAction} locale={locale} hidden={{ departmentId }}>
      {(state) => (
        <>
          <StateBanner state={state} messages={departmentMessages(labels, impersonationRefused, { department_renamed: labels.renamed })} refusalLabels={labels.refusal} />
          <Field id={`department-name-${departmentId}`} name="name" label={labels.name} defaultValue={currentName} required error={fieldError(state, 'name')} />
          {/* The sheet's one filled act (S16e, Round 4 · Part 1): Archive stays in its fold. */}
          <SubmitButton label={labels.submit} pendingLabel={labels.submitting} full={false} />
        </>
      )}
    </AuthForm>
  )
}

/** Archive one department — behind a confirmation that says its people move to "No department". */
export function ArchiveDepartmentButton({
  locale,
  departmentId,
  labels,
}: {
  locale: Locale
  departmentId: string
  labels: DepartmentRefusalLabels & { submit: string; submitting: string; archivedDone: string; confirm: ConfirmLabels }
}) {
  const impersonationRefused = useImpersonationRefused()
  return (
    <AuthForm action={archiveDepartmentAction} locale={locale} hidden={{ departmentId }}>
      {(state) => (
        <>
          <StateBanner state={state} messages={departmentMessages(labels, impersonationRefused, { department_ended: labels.archivedDone })} refusalLabels={labels.refusal} />
          <ConfirmSubmit labels={labels.confirm}>
            <SubmitButton label={labels.submit} pendingLabel={labels.submitting} full={false} />
          </ConfirmSubmit>
        </>
      )}
    </AuthForm>
  )
}

/** One person's department: a select of the live departments and "No department". */
export function MemberDepartmentForm({
  locale,
  memberUserId,
  current,
  options,
  labels,
}: {
  locale: Locale
  memberUserId: string
  /** The person's department id, or `none`. */
  current: string
  options: readonly { value: string; label: string }[]
  labels: DepartmentRefusalLabels & { field: string; submit: string; submitting: string; assigned: string }
}) {
  const impersonationRefused = useImpersonationRefused()
  return (
    <AuthForm action={setMemberDepartmentAction} locale={locale} hidden={{ memberUserId }}>
      {(state) => (
        <>
          <StateBanner state={state} messages={departmentMessages(labels, impersonationRefused, { department_assigned: labels.assigned })} refusalLabels={labels.refusal} />
          <div className="flex items-end gap-2">
            <SelectField id={`department-${memberUserId}`} name="departmentId" label={labels.field} options={options} defaultValue={current} required error={fieldError(state, 'departmentId')} />
            <div className="mb-4">
              <SubmitButton label={labels.submit} pendingLabel={labels.submitting} variant="outline" full={false} />
            </div>
          </div>
        </>
      )}
    </AuthForm>
  )
}
