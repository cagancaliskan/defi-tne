/* <CommitmentDepartmentForm> — the one control that files a commitment under a department, or
   under none (Round 3 · Stage 3; plan Part 2 "Departments"; 0208). It sits in the record's
   "Other details" fold, drawn by the page only in the Departments experience and only for a seat
   that holds `register.commitment.write`; a reader sees the department's name in the same row.

   A native select of the company's live departments plus "No department", and one outline
   button, posting `setCommitmentDepartmentAction` through the Register's own form (the
   client-minted idempotency key, the locale, the refusal banner). On `ok` the page is read again,
   so the row, the Commitments chips and the audit trail all say the new department.

   COMPOSED, NOT INSTALLED: 21st.dev #29832 "Select With Submit Button" is this exact composition;
   the house already has it (`SelectField` + stock Button, as Settings › People's department form
   draws it), and the native select works with JavaScript off. docs/ui-rules.md §5. */
'use client'

import { useEffect } from 'react'

import { SelectField } from '@/components/auth/field'
import { useRouter } from '@/i18n/navigation'
import { setCommitmentDepartmentAction } from '@/lib/actions/register/department'
import { fieldError } from './action-state'
import { Banner, RegisterForm, Submit, type BannerLabels } from './form'

export function CommitmentDepartmentForm({
  commitmentId,
  locale,
  current,
  options,
  labels,
  banner,
}: {
  commitmentId: string
  locale: 'en' | 'tr'
  /** The commitment's live department id, or `none`. */
  current: string
  /** The live departments and "No department", in the order the page lists them. */
  options: readonly { value: string; label: string }[]
  labels: { field: string; submit: string; pending: string }
  banner: BannerLabels
}) {
  return (
    <RegisterForm action={setCommitmentDepartmentAction} locale={locale} hidden={{ commitmentId }}>
      {(state) => (
        <div data-commitment-department="">
          {state.status === 'ok' ? <RefreshOnOk /> : null}
          <Banner state={state} labels={banner} fieldNames={{ departmentId: labels.field }} anchors={{ departmentId: `department-${commitmentId}` }} />
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[14rem]">
              <SelectField
                id={`department-${commitmentId}`}
                name="departmentId"
                label={labels.field}
                options={options}
                defaultValue={current}
                required
                error={fieldError(state, 'departmentId')}
              />
            </div>
            <div className="mb-4">
              <Submit label={labels.submit} pendingLabel={labels.pending} variant="outline" size="sm" />
            </div>
          </div>
        </div>
      )}
    </RegisterForm>
  )
}

/* The row was written; read the page again so it says so. `useRouter` is @/i18n/navigation's (rule 11). */
function RefreshOnOk() {
  const router = useRouter()
  useEffect(() => {
    router.refresh()
  }, [router])
  return null
}
