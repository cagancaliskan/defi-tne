/* <TaxIdentityForm> — Settings › Company › Invoice details (Round 4 · Part 3 · Stage A, lane L9; migration 0114;
   ADR-0017 §3 decision 12).

     Kind of number          Tax number
     Tax office
     Billing email
     ▸ e-Invoice address     (the GİB e-Fatura alias — optional, folded)
                                                                              [ Save ]

   It posts `saveTaxIdentityAction` (lib/actions/settings/tax-identity.ts). House parts only — the auth form's Field,
   SelectField, StateBanner and SubmitButton, and the house <Fold> — like components/settings/company-form.tsx: a
   catalog fieldset (21st.dev was searched: "payment / account settings fieldset") would bring its own card, legend and
   spacing into a section whose groups are already the house SettingsGroup rows. No coloured edge, no underline.

   A refused field says what to do in one sentence; the codes the action answers (`tax_id_invalid`,
   `tax_office_required`, `alias_tr_only`) never reach the screen. The optional alias sits in a closed fold that opens
   itself when the server refused it. Client: AuthForm owns the action state and the idempotency key. */
'use client'

import { fieldError } from '@/components/auth/action-state'
import { AuthForm } from '@/components/auth/auth-form'
import { Field, SelectField } from '@/components/auth/field'
import { StateBanner, SubmitButton } from '@/components/auth/form-parts'
import type { RefusalLabels } from '@/components/auth/simple-forms'
import { Fold } from '@/components/app/fold'
import { saveTaxIdentityAction } from '@/lib/actions/settings/tax-identity'
import { useTranslations } from 'next-intl'

export type TaxIdentityLabels = Record<
  | 'kind'
  | 'taxId'
  | 'taxIdHint'
  | 'taxIdInvalid'
  | 'taxOffice'
  | 'taxOfficeHint'
  | 'taxOfficeRequired'
  | 'billingEmail'
  | 'billingEmailInvalid'
  | 'aliasFold'
  | 'alias'
  | 'aliasHint'
  | 'aliasInvalid'
  | 'submit'
  | 'submitting'
  | 'saved'
  | 'fallback',
  string
> & { refusal: RefusalLabels; kinds: readonly { value: string; label: string }[] }

export function TaxIdentityForm({
  locale,
  labels,
  defaults,
}: {
  locale: 'en' | 'tr'
  labels: TaxIdentityLabels
  defaults: Record<'taxIdKind' | 'taxId' | 'taxOffice' | 'einvoiceAlias' | 'billingEmail', string>
}) {
  const impersonationRefused = useTranslations('auth')('guard.impersonationRefused')
  return (
    <AuthForm action={saveTaxIdentityAction} locale={locale}>
      {(state) => {
        const aliasError = fieldError(state, 'einvoiceAlias') ? labels.aliasInvalid : undefined
        return (
          <div className="max-w-[28rem]" data-settings-form="tax-identity">
            <StateBanner state={state} messages={{ saved: labels.saved, impersonation_refused: impersonationRefused, fallback: labels.fallback }} refusalLabels={labels.refusal} />
            <div className="grid gap-x-4 sm:grid-cols-[2fr_3fr]">
              <SelectField id="tx-kind" name="taxIdKind" label={labels.kind} options={labels.kinds} defaultValue={defaults.taxIdKind} required error={fieldError(state, 'taxIdKind') ? labels.taxIdInvalid : undefined} />
              <Field
                id="tx-id"
                name="taxId"
                label={labels.taxId}
                hint={labels.taxIdHint}
                defaultValue={defaults.taxId}
                required
                inputMode="numeric"
                autoComplete="off"
                error={fieldError(state, 'taxId') ? labels.taxIdInvalid : undefined}
              />
            </div>
            <Field
              id="tx-office"
              name="taxOffice"
              label={labels.taxOffice}
              hint={labels.taxOfficeHint}
              defaultValue={defaults.taxOffice}
              error={fieldError(state, 'taxOffice') ? labels.taxOfficeRequired : undefined}
            />
            <Field
              id="tx-email"
              name="billingEmail"
              type="email"
              label={labels.billingEmail}
              defaultValue={defaults.billingEmail}
              autoComplete="email"
              error={fieldError(state, 'billingEmail') ? labels.billingEmailInvalid : undefined}
            />
            <Fold name="einvoice-alias" summary={labels.aliasFold} open={Boolean(aliasError) || defaults.einvoiceAlias !== ''} className="mb-4">
              <div className="pt-1">
                <Field id="tx-alias" name="einvoiceAlias" label={labels.alias} hint={labels.aliasHint} defaultValue={defaults.einvoiceAlias} autoComplete="off" error={aliasError} />
              </div>
            </Fold>
            <SubmitButton label={labels.submit} pendingLabel={labels.submitting} full={false} />
          </div>
        )
      }}
    </AuthForm>
  )
}
