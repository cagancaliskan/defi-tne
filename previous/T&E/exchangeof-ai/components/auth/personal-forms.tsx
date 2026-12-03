/* The personal account's own forms (W2-L7; DECISIONS-SPEC D10, D11, J29, J30; decisions/solo.md
   §3.4, §3.5, §4.6): the person's details, the own-account statement, and the identity check.

   Nothing here says "company" or "organisation" (R30): a person reads "your", "your own name",
   "your identity". The company forms stay in components/auth/onboarding-forms.tsx (W2-L5).

   THE OWN-ACCOUNT STATEMENT IS A LEGAL ACT, IN THE ONE SHAPE (X1, AM-W2-10): a neutral hairline
   box; the section title; the full text at full height; "Signing as {name}, for yourself."; the
   tick directly before the button; the button never disabled — an unticked press puts "Tick the
   box to sign." at the box and moves focus there. After signing, one line says so. It is a
   declaration of fact and is signable now (J29), unlike the personal agreements.

   Hand-written from stock parts (`Input`, `Checkbox` through ActTick, the shared selects and
   submit): 21st.dev searched 25 Sep 2026 — "personal details form date of birth nationality"
   returned sign-up sections with social buttons and split panels (on the never list), and the
   legal act has its house shape already (X1). Recorded for docs/ui-rules.md §5 at the closing gate. */
'use client'

import type { FormEvent } from 'react'

import { ActTick, useActTick } from '@/components/market/act-tick'
import { Input } from '@/components/ui/input'
import { declareOwnAccountAction, submitKybTierAction } from '@/lib/actions/onboarding/kyb'
import { savePersonalProfileAction } from '@/lib/actions/onboarding/profile'
import { fieldError, type ActionState } from './action-state'
import { AuthForm } from './auth-form'
import { Field, FieldFrame, SelectField } from './field'
import { StateBanner, SubmitButton } from './form-parts'
import type { RefusalLabels } from './simple-forms'

type Option = { value: string; label: string }

/** The server's "required" is a code; anything else it says about a field is its rule. */
function messageOf(state: ActionState, name: string, required: string, overrides: Readonly<Record<string, string>> = {}): string | undefined {
  const e = fieldError(state, name)
  if (e === undefined) return undefined
  if (e === 'required') return required
  return overrides[name] ?? e
}

// ── the person's details ────────────────────────────────────────────────────────────────

export type PersonalProfileLabels = {
  legalName: string
  dob: string
  dobInvalid: string
  nationality: string
  address: string
  addressLine1: string
  addressLine2: string
  addressCity: string
  addressPostal: string
  residence: string
  taxScheme: string
  taxId: string
  taxIdHint: string
  taxIdInvalid: string
  tradingName: string
  choose: string
  required: string
  submit: string
  submitting: string
  saved: string
  fallback: string
  refusal: RefusalLabels
}

export function PersonalProfileForm({
  locale,
  labels,
  countries,
  schemes,
  defaults,
}: {
  locale: 'en' | 'tr'
  labels: PersonalProfileLabels
  countries: readonly Option[]
  schemes: readonly Option[]
  defaults: {
    legalName: string
    dateOfBirth: string
    nationality: string
    line1: string
    line2: string
    city: string
    postalCode: string
    residence: string
    taxIdScheme: string
    taxId: string
    tradingName: string
  }
}) {
  // No country and no scheme is preselected: the first option is the question.
  const withChoose = (o: readonly Option[]) => [{ value: '', label: labels.choose }, ...o]
  return (
    <AuthForm action={savePersonalProfileAction} locale={locale}>
      {(state) => {
        const err = (name: string) => messageOf(state, name, labels.required, { taxId: labels.taxIdInvalid, dateOfBirth: labels.dobInvalid })
        return (
          <div data-personal-profile="">
            <StateBanner state={state} messages={{ saved: labels.saved, fallback: labels.fallback }} refusalLabels={labels.refusal} />
            <Field id="pp-name" name="legalName" label={labels.legalName} defaultValue={defaults.legalName} autoComplete="name" required error={err('legalName')} />
            <div className="grid gap-x-4 sm:grid-cols-2">
              <FieldFrame id="pp-dob" label={labels.dob} required error={err('dateOfBirth')}>
                <Input
                  id="pp-dob"
                  name="dateOfBirth"
                  type="date"
                  defaultValue={defaults.dateOfBirth}
                  autoComplete="bday"
                  required
                  aria-invalid={err('dateOfBirth') ? true : undefined}
                  aria-describedby={err('dateOfBirth') ? 'pp-dob-error' : undefined}
                />
              </FieldFrame>
              <SelectField id="pp-nat" name="nationality" label={labels.nationality} options={withChoose(countries)} defaultValue={defaults.nationality} required error={err('nationality')} />
            </div>

            <h2 className="mt-4 mb-2">{labels.address}</h2>
            <Field id="pp-a1" name="addressLine1" label={labels.addressLine1} defaultValue={defaults.line1} autoComplete="address-line1" required error={err('addressLine1')} />
            <Field id="pp-a2" name="addressLine2" label={labels.addressLine2} defaultValue={defaults.line2} autoComplete="address-line2" error={err('addressLine2')} />
            <div className="grid gap-x-4 sm:grid-cols-3">
              <Field id="pp-city" name="addressCity" label={labels.addressCity} defaultValue={defaults.city} autoComplete="address-level2" required error={err('addressCity')} />
              <Field id="pp-post" name="addressPostalCode" label={labels.addressPostal} defaultValue={defaults.postalCode} autoComplete="postal-code" required error={err('addressPostalCode')} />
              <SelectField id="pp-res" name="residence" label={labels.residence} options={withChoose(countries)} defaultValue={defaults.residence} required error={err('residence')} />
            </div>

            <div className="mt-4 grid gap-x-4 sm:grid-cols-2">
              <SelectField id="pp-scheme" name="taxIdScheme" label={labels.taxScheme} options={withChoose(schemes)} defaultValue={defaults.taxIdScheme} required error={err('taxIdScheme')} />
              <Field id="pp-tax" name="taxId" label={labels.taxId} hint={labels.taxIdHint} defaultValue={defaults.taxId} inputMode="text" required error={err('taxId')} />
            </div>
            <Field id="pp-trading" name="tradingName" label={labels.tradingName} defaultValue={defaults.tradingName} error={err('tradingName')} />

            <SubmitButton label={labels.submit} pendingLabel={labels.submitting} full={false} />
          </div>
        )
      }}
    </AuthForm>
  )
}

// ── the own-account statement (a legal act, X1) ─────────────────────────────────────────

export type OwnAccountLabels = {
  heading: string
  text: string
  signingAs: string
  tick: string
  tickFirst: string
  sign: string
  signing: string
  done: string
  fallback: string
  refusal: RefusalLabels
}

function OwnAccountBody({ state, labels }: { state: ActionState; labels: OwnAccountLabels }) {
  const tick = useActTick()
  return (
    <div className="flex flex-col gap-3" onClickCapture={(e) => {
      if ((e.target as HTMLElement).closest('button[type="submit"]')) tick.guard(e as unknown as FormEvent)
    }}>
      <StateBanner state={state} messages={{ fallback: labels.fallback }} refusalLabels={labels.refusal} />
      {tick.ticked ? <input type="hidden" name="ownAccount" value="on" /> : null}
      <p className="m-0 text-footnote text-muted-foreground" data-signing-as="">{labels.signingAs}</p>
      <ActTick label={labels.tick} tickFirst={labels.tickFirst} tick={tick} testId="own-account-tick" />
      <div>
        <SubmitButton label={labels.sign} pendingLabel={labels.signing} full={false} />
      </div>
    </div>
  )
}

export function OwnAccountStatementForm({ locale, labels, signed }: { locale: 'en' | 'tr'; labels: OwnAccountLabels; signed: boolean }) {
  return (
    <section className="rounded-lg border p-4" data-legal-act="own_account">
      <h2 className="mt-0 mb-2 text-callout font-medium">{labels.heading}</h2>
      <p className="mt-0 mb-3 max-w-[68ch] text-body">{labels.text}</p>
      {signed ? (
        <p className="m-0 text-footnote text-foreground" data-own-account="signed">{labels.done}</p>
      ) : (
        <AuthForm action={declareOwnAccountAction} locale={locale} onDone={() => <p role="status" className="m-0 text-footnote text-foreground" data-own-account="signed">{labels.done}</p>}>
          {(state) => <OwnAccountBody state={state} labels={labels} />}
        </AuthForm>
      )}
    </section>
  )
}

// ── the identity check (a person's T1) ──────────────────────────────────────────────────

export type PersonalIdLabels = {
  heading: string
  body: string
  idKind: string
  idCountry: string
  pep: string
  yes: string
  no: string
  choose: string
  required: string
  submit: string
  submitting: string
  submitted: string
  detailsFirst: string
  fallback: string
  refusal: RefusalLabels
}

export function PersonalIdForm({
  locale,
  labels,
  countries,
  idKinds,
}: {
  locale: 'en' | 'tr'
  labels: PersonalIdLabels
  countries: readonly Option[]
  idKinds: readonly Option[]
}) {
  const withChoose = (o: readonly Option[]) => [{ value: '', label: labels.choose }, ...o]
  return (
    <AuthForm
      action={submitKybTierAction}
      locale={locale}
      hidden={{ tier: 'T1' }}
      onDone={() => (
        <p role="status" className="m-0 text-foreground" data-personal-kyc="submitted">
          {labels.submitted}
        </p>
      )}
    >
      {(state) => {
        const err = (name: string) => messageOf(state, name, labels.required)
        return (
          <div data-personal-kyc="">
            <h2 className="mb-2">{labels.heading}</h2>
            <p className="mt-0 text-muted-foreground">{labels.body}</p>
            <StateBanner state={state} messages={{ profile_incomplete: labels.detailsFirst, fallback: labels.fallback }} refusalLabels={labels.refusal} />
            <div className="grid gap-x-4 sm:grid-cols-2">
              <SelectField id="pk-kind" name="idDocumentKind" label={labels.idKind} options={withChoose(idKinds)} defaultValue="" required error={err('idDocumentKind')} />
              <SelectField id="pk-country" name="idDocumentCountry" label={labels.idCountry} options={withChoose(countries)} defaultValue="" required error={err('idDocumentCountry')} />
            </div>
            <SelectField
              id="pk-pep"
              name="pep"
              label={labels.pep}
              options={[
                { value: '', label: labels.choose },
                { value: 'no', label: labels.no },
                { value: 'yes', label: labels.yes },
              ]}
              defaultValue=""
              required
              error={err('pep')}
            />
            <SubmitButton label={labels.submit} pendingLabel={labels.submitting} full={false} />
          </div>
        )
      }}
    </AuthForm>
  )
}
