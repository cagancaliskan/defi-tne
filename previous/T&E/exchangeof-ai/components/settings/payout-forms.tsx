/* The payout sheet's two forms (Round 4 · Part 1, S22, 11 Oct 2026): the first account, and a change
   request. Each draws its fields in the sheet's body and its ONE filled button in the sheet's footer
   strip (`<SheetFooter>`, a portal into `[data-sheet-footer]`; the button names its form with
   `form=`), so on a phone the act is never 600 px down the scroll area, and on a desktop it sits at
   the right under the hairline like every other sheet's act (polish §1.9).

   WHY THEY ARE HERE AND NOT THE OLD ONES. The sheet used `<PayoutForm>` (components/auth/
   onboarding-forms.tsx) and `<PayoutChangeForm>` (components/register/small-forms.tsx). Both draw
   their own submit inside the form, and neither exposes its form's id, so a footer button could not
   name it — and those files belong to other areas. These post the SAME actions with the SAME field
   names (`addPayoutAccountAction`, `requestPayoutChangeAction`), carry the same idempotency key rule
   (components/account/use-keyed-action.ts: minted in the browser, renewed when an answer settles),
   say the same sentences, and are one column at `max-w-[28rem]` (polish §1.7, §1.11).

   A REFUSAL STILL SAYS WHY AND WHAT NEXT. `step_up_required` names "Confirm it's you" through the
   banner's default remedy (auth) or the remedy the sheet passes (register); a holder-name mismatch
   names the page where the legal name on file is read; a filed change request names the page that
   lists the outstanding requests. Client: the action state lives here. */
'use client'

import { useId } from 'react'

import { InlineLink } from '@/components/app/inline-link'
import { SheetFooter } from '@/components/app/route-sheet'
import { IDLE as AUTH_IDLE, fieldError as authFieldError, type ActionState } from '@/components/auth/action-state'
import { Field, FieldFrame, SelectField } from '@/components/auth/field'
import { StateBanner } from '@/components/auth/form-parts'
import type { RefusalLabels } from '@/components/auth/simple-forms'
import { useKeyedAction } from '@/components/account/use-keyed-action'
import { IDLE as REGISTER_IDLE, fieldError as registerFieldError, type RegisterState } from '@/components/register/action-state'
import { Banner, type BannerLabels } from '@/components/register/form'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { addPayoutAccountAction } from '@/lib/actions/onboarding/payout'
import { requestPayoutChangeAction } from '@/lib/actions/register/payout'

type Option = { value: string; label: string }

/** The footer's one button: it names its form, shows the pending word while the request is in
 *  flight, and is never disabled otherwise. A direct child of the strip, so a phone gives it the
 *  full width and 44 px (components/app/route-sheet.tsx). */
function FooterAct({ formId, label, pendingLabel, pending, testId }: { formId: string; label: string; pendingLabel: string; pending: boolean; testId: string }) {
  return (
    <SheetFooter>
      <Button type="submit" form={formId} disabled={pending} aria-busy={pending} data-payout-submit={testId}>
        {pending ? pendingLabel : label}
      </Button>
    </SheetFooter>
  )
}

/* ── the first account ───────────────────────────────────────────────────────────────────── */

export type PayoutAddLabels = {
  holder: string
  holderHint: string
  country: string
  reference: string
  referenceHint: string
  submit: string
  submitting: string
  added: string
  mismatch: string
  /** `ok('payout_change_requested')`: the organisation already has a destination, so the add was
   *  filed as the four-eyes change request it is (lib/actions/onboarding/payout.ts). */
  changeRequested: string
  /** `ok('payout_on_file')`: the destination sent is the one already on file; nothing was written. */
  onFile: string
  impersonationRefused?: string
  fallback: string
  refusal: RefusalLabels
}

export function PayoutAddForm({
  locale,
  labels,
  remedies,
  countries,
  defaultHolder,
  defaultJurisdiction,
}: {
  locale: 'en' | 'tr'
  labels: PayoutAddLabels
  /** The one next step a holder-name mismatch and a filed change request each offer. */
  remedies?: { mismatch?: { label: string; href: string }; changeRequested?: { label: string; href: string } }
  countries: readonly Option[]
  defaultHolder: string
  defaultJurisdiction: string
}) {
  const { state, formAction, key, pending } = useKeyedAction<ActionState>(addPayoutAccountAction, AUTH_IDLE)
  const formId = useId()
  return (
    <form id={formId} action={formAction} noValidate className="max-w-[28rem]" data-payout-form="add">
      <input type="hidden" name="idempotencyKey" value={key} />
      <input type="hidden" name="locale" value={locale} />
      <StateBanner
        state={state}
        messages={{
          payout_added: labels.added,
          payout_on_file: labels.onFile,
          payout_change_requested: labels.changeRequested,
          payout_name_mismatch: labels.mismatch,
          ...(labels.impersonationRefused ? { impersonation_refused: labels.impersonationRefused } : {}),
          fallback: labels.fallback,
        }}
        remedies={remedies?.mismatch ? { payout_name_mismatch: remedies.mismatch } : {}}
        refusalLabels={labels.refusal}
      />
      {/* <StateBanner> draws a remedy under a refusal only; a filed request is a success with a next
          step too, so it is drawn here, under the sentence — weight and an arrow, no line. */}
      {state.status === 'ok' && state.code === 'payout_change_requested' && remedies?.changeRequested ? (
        <p className="-mt-2 mb-4 text-footnote" data-remedy="payout_change_requested">
          <InlineLink href={remedies.changeRequested.href}>{remedies.changeRequested.label}</InlineLink>
        </p>
      ) : null}
      <Field id="po-holder" name="accountHolderName" label={labels.holder} hint={labels.holderHint} defaultValue={defaultHolder} required error={authFieldError(state, 'accountHolderName')} />
      <SelectField id="po-country" name="bankJurisdiction" label={labels.country} options={countries} defaultValue={defaultJurisdiction} required error={authFieldError(state, 'bankJurisdiction')} />
      <Field id="po-ref" name="accountReference" label={labels.reference} hint={labels.referenceHint} required error={authFieldError(state, 'accountReference')} />
      <FooterAct formId={formId} label={labels.submit} pendingLabel={labels.submitting} pending={pending} testId="add" />
    </form>
  )
}

/* ── a change request ────────────────────────────────────────────────────────────────────── */

export type PayoutRequestLabels = {
  account: string
  holder: string
  holderHint: string
  country: string
  reference: string
  referenceHint: string
  note: string
  submit: string
  submitting: string
  banner: BannerLabels
}

/** The request names the account it replaces (Wave 0, 24 Sep 2026): the action checks the id is one
 *  of this organisation's ACTIVE accounts, and compliance applies the request to that account and to
 *  no other. One account is a hidden field; more than one is a choice. */
export function PayoutRequestForm({
  locale,
  countries,
  accounts,
  defaults,
  labels,
}: {
  locale: 'en' | 'tr'
  countries: readonly Option[]
  accounts: readonly Option[]
  defaults: { holder: string; jurisdiction: string }
  labels: PayoutRequestLabels
}) {
  const { state, formAction, key, pending } = useKeyedAction<RegisterState>(requestPayoutChangeAction, REGISTER_IDLE)
  const formId = useId()
  const only = accounts.length === 1 ? accounts[0] : null
  const err = (name: string) => registerFieldError(state, name)
  return (
    <form id={formId} action={formAction} noValidate className="max-w-[28rem]" data-payout-form="change" data-change-form="">
      <input type="hidden" name="idempotencyKey" value={key} />
      <input type="hidden" name="locale" value={locale} />
      {only ? <input type="hidden" name="accountId" value={only.value} /> : null}
      <Banner
        state={state}
        labels={labels.banner}
        fieldNames={{ accountId: labels.account, accountHolderName: labels.holder, bankJurisdiction: labels.country, accountReference: labels.reference, note: labels.note }}
        anchors={{ accountId: 'pc-account', accountHolderName: 'pc-holder', bankJurisdiction: 'pc-country', accountReference: 'pc-ref', note: 'pc-note' }}
      />
      {only ? null : <SelectField id="pc-account" name="accountId" label={labels.account} options={accounts} required error={err('accountId')} />}
      <Field id="pc-holder" name="accountHolderName" label={labels.holder} hint={labels.holderHint} defaultValue={defaults.holder} required error={err('accountHolderName')} />
      <SelectField id="pc-country" name="bankJurisdiction" label={labels.country} options={countries} defaultValue={defaults.jurisdiction} error={err('bankJurisdiction')} />
      <Field id="pc-ref" name="accountReference" label={labels.reference} hint={labels.referenceHint} required error={err('accountReference')} />
      <FieldFrame id="pc-note" label={labels.note} error={err('note')}>
        <Textarea id="pc-note" name="note" aria-invalid={err('note') ? true : undefined} aria-describedby={err('note') ? 'pc-note-error' : undefined} />
      </FieldFrame>
      <FooterAct formId={formId} label={labels.submit} pendingLabel={labels.submitting} pending={pending} testId="change" />
    </form>
  )
}
