/* The four onboarding forms. Client, because each holds its own action state and key. */
'use client'

import { useActionState, useEffect, useRef, useState, type ReactNode } from 'react'

import { ActTick, useActTick } from '@/components/market/act-tick'
import { useRouter } from '@/i18n/navigation'

import { saveProfileAction } from '@/lib/actions/onboarding/profile'
import { submitKybTierAction, addUboAction } from '@/lib/actions/onboarding/kyb'
import { addProviderAccountAction, removeProviderAccountAction } from '@/lib/actions/onboarding/providers'
import { addPayoutAccountAction } from '@/lib/actions/onboarding/payout'
import { signAcknowledgementAction } from '@/lib/actions/onboarding/acknowledgements'
import { ConfirmSubmit, type ConfirmLabels } from '@/components/app/confirm-submit'
import { InlineLink } from '@/components/app/inline-link'
import { AuthForm } from './auth-form'
import { Field, SelectField } from './field'
import { StateBanner, SubmitButton } from './form-parts'
import { IDLE, fieldError, type ActionState } from './action-state'
import type { RefusalLabels } from './simple-forms'

type Option = { value: string; label: string }

/** The first option of a select whose question has no safe default. A native select shows
 *  and posts its first option, so without this an untouched form ANSWERS: the bank question
 *  said "Yes", the bank's country said the first country on the list, and a beneficial owner
 *  was "not politically exposed" (Wave 0 round 2, verdict-1 #8). The em dash is the house's
 *  "nothing here", the same blank `components/register/commitment-labels.ts` uses; the action
 *  reads the empty value as not answered (`unanswered` in lib/actions/onboarding/kyb.ts). */
const UNANSWERED: Option = { value: '', label: '—' }

export type ProfileLabels = {
  legalName: string
  registrationNumber: string
  taxId: string
  jurisdiction: string
  taxResidency: string
  residencyHint: string
  addressHeading: string
  addressLine1: string
  addressLine2: string
  addressCity: string
  addressPostal: string
  addressCountry: string
  corporateDomain: string
  timezone: string
  timezoneHint: string
  framework: string
  frameworkHint: string
  submit: string
  submitting: string
  saved: string
  residencyRequired: string
  fallback: string
  refusal: RefusalLabels
}

export function ProfileForm({
  locale,
  labels,
  countries,
  timezones,
  defaults,
  showDomain = true,
}: {
  locale: 'en' | 'tr'
  labels: ProfileLabels
  countries: readonly Option[]
  timezones: readonly Option[]
  /** False for a company admitted on the registry path (W2-L7, D9): it proved no domain, the
   *  action keeps its domain empty whatever is typed, so the form does not ask for one. */
  showDomain?: boolean
  defaults: {
    legalName: string
    registrationNumber: string
    taxId: string
    jurisdiction: string
    taxResidency: string
    line1: string
    line2: string
    city: string
    postalCode: string
    country: string
    corporateDomain: string
    timezone: string
    framework: string
  }
}) {
  return (
    <AuthForm action={saveProfileAction} locale={locale}>
      {(state) => (
        <>
          <StateBanner
            state={state}
            messages={{ saved: labels.saved, residency_required: labels.residencyRequired, fallback: labels.fallback }}
            refusalLabels={labels.refusal}
          />
          <Field id="ob-legal-name" name="legalName" label={labels.legalName} defaultValue={defaults.legalName} required error={fieldError(state, 'legalName')} />
          <div className="grid gap-x-4 sm:grid-cols-2">
            <Field id="ob-reg" name="registrationNumber" label={labels.registrationNumber} defaultValue={defaults.registrationNumber} required error={fieldError(state, 'registrationNumber')} />
            <Field id="ob-tax" name="taxId" label={labels.taxId} defaultValue={defaults.taxId} error={fieldError(state, 'taxId')} />
            <SelectField id="ob-jur" name="jurisdiction" label={labels.jurisdiction} options={countries} defaultValue={defaults.jurisdiction} required error={fieldError(state, 'jurisdiction')} />
            <SelectField id="ob-res" name="taxResidency" label={labels.taxResidency} hint={labels.residencyHint} options={countries} defaultValue={defaults.taxResidency} required error={fieldError(state, 'taxResidency')} />
          </div>

          <h2 className="mt-4 mb-2">{labels.addressHeading}</h2>
          <Field id="ob-a1" name="addressLine1" label={labels.addressLine1} defaultValue={defaults.line1} required error={fieldError(state, 'addressLine1')} />
          <Field id="ob-a2" name="addressLine2" label={labels.addressLine2} defaultValue={defaults.line2} error={fieldError(state, 'addressLine2')} />
          <div className="grid gap-x-4 sm:grid-cols-3">
            <Field id="ob-city" name="addressCity" label={labels.addressCity} defaultValue={defaults.city} required error={fieldError(state, 'addressCity')} />
            <Field id="ob-post" name="addressPostalCode" label={labels.addressPostal} defaultValue={defaults.postalCode} required error={fieldError(state, 'addressPostalCode')} />
            <SelectField id="ob-country" name="addressCountry" label={labels.addressCountry} options={countries} defaultValue={defaults.country} required error={fieldError(state, 'addressCountry')} />
          </div>

          <div className="mt-4 grid gap-x-4 sm:grid-cols-3">
            {showDomain ? (
              <Field id="ob-domain" name="corporateDomain" label={labels.corporateDomain} defaultValue={defaults.corporateDomain} required error={fieldError(state, 'corporateDomain')} />
            ) : null}
            <SelectField id="ob-tz" name="primaryTimezone" label={labels.timezone} hint={labels.timezoneHint} options={timezones} defaultValue={defaults.timezone} required error={fieldError(state, 'primaryTimezone')} />
            <SelectField
              id="ob-fw"
              name="reportingFramework"
              label={labels.framework}
              hint={labels.frameworkHint}
              options={[
                { value: 'ifrs16', label: 'ifrs16' },
                { value: 'asc842', label: 'asc842' },
              ]}
              defaultValue={defaults.framework}
              required
              error={fieldError(state, 'reportingFramework')}
            />
          </div>

          <SubmitButton label={labels.submit} pendingLabel={labels.submitting} full={false} />
        </>
      )}
    </AuthForm>
  )
}

export type KybLabels = {
  tier: string
  incorporatedAt: string
  bankOwnName: string
  bankJurisdiction: string
  submit: string
  submitting: string
  submitted: string
  fallback: string
  yes: string
  no: string
  refusal: RefusalLabels
}

export function KybSubmitForm({
  locale,
  labels,
  countries,
  tiers,
}: {
  locale: 'en' | 'tr'
  labels: KybLabels
  countries: readonly Option[]
  tiers: readonly Option[]
}) {
  return (
    <AuthForm action={submitKybTierAction} locale={locale}>
      {(state) => (
        <>
          <StateBanner state={state} messages={{ kyb_submitted: labels.submitted, fallback: labels.fallback }} refusalLabels={labels.refusal} />
          <div className="grid gap-x-4 sm:grid-cols-2">
            <SelectField id="kyb-tier" name="tier" label={labels.tier} options={tiers} required error={fieldError(state, 'tier')} />
            <Field id="kyb-inc" name="incorporationDate" label={labels.incorporatedAt} placeholder="YYYY-MM-DD" error={fieldError(state, 'incorporationDate')} />
            <SelectField
              id="kyb-bank-own"
              name="bankAccountInOwnName"
              label={labels.bankOwnName}
              options={[UNANSWERED, { value: 'yes', label: labels.yes }, { value: 'no', label: labels.no }]}
              error={fieldError(state, 'bankAccountInOwnName')}
            />
            <SelectField id="kyb-bank-jur" name="bankJurisdiction" label={labels.bankJurisdiction} options={[UNANSWERED, ...countries]} error={fieldError(state, 'bankJurisdiction')} />
          </div>
          <SubmitButton label={labels.submit} pendingLabel={labels.submitting} full={false} />
        </>
      )}
    </AuthForm>
  )
}

export function UboForm({
  locale,
  kybCheckId,
  labels,
  countries,
}: {
  locale: 'en' | 'tr'
  kybCheckId: string
  labels: { name: string; share: string; country: string; pep: string; submit: string; submitting: string; added: string; fallback: string; yes: string; no: string; refusal: RefusalLabels }
  countries: readonly Option[]
}) {
  return (
    <AuthForm action={addUboAction} locale={locale} hidden={{ kybCheckId }}>
      {(state) => (
        <>
          {/* One answer whatever the screen said: `addUboAction` returns `ubo_added` for a
              clear, a near miss and a hit alike, because telling the applicant which it was
              is tipping off (Wave 0). */}
          <StateBanner
            state={state}
            messages={{ ubo_added: labels.added, fallback: labels.fallback }}
            refusalLabels={labels.refusal}
          />
          <div className="grid gap-x-4 sm:grid-cols-4">
            <Field id="ubo-name" name="name" label={labels.name} required error={fieldError(state, 'name')} />
            <Field id="ubo-share" name="sharePct" label={labels.share} inputMode="numeric" required error={fieldError(state, 'sharePct')} />
            {/* Blank first, like the bank's country (Wave 0 round 3, verdict2-1 #8): with the
                sorted list first, an untouched form recorded the owner as resident in the first
                country on it, and both audit rows carried that answer nobody gave. Still
                required — the action refuses a blank country as invalid. */}
            <SelectField id="ubo-country" name="country" label={labels.country} options={[UNANSWERED, ...countries]} required error={fieldError(state, 'country')} />
            <SelectField
              id="ubo-pep"
              name="pep"
              label={labels.pep}
              options={[UNANSWERED, { value: 'no', label: labels.no }, { value: 'yes', label: labels.yes }]}
              required
              error={fieldError(state, 'pep')}
            />
          </div>
          <SubmitButton label={labels.submit} pendingLabel={labels.submitting} full={false} />
        </>
      )}
    </AuthForm>
  )
}

export function ProviderAccountForm({
  locale,
  labels,
  providers,
}: {
  locale: 'en' | 'tr'
  labels: { provider: string; externalId: string; externalIdHint: string; displayName: string; submit: string; submitting: string; added: string; fallback: string; refusal: RefusalLabels }
  providers: readonly Option[]
}) {
  return (
    <AuthForm action={addProviderAccountAction} locale={locale}>
      {(state) => (
        <>
          <StateBanner state={state} messages={{ provider_account_added: labels.added, fallback: labels.fallback }} refusalLabels={labels.refusal} />
          <div className="grid gap-x-4 sm:grid-cols-3">
            <SelectField id="pa-provider" name="provider" label={labels.provider} options={providers} required error={fieldError(state, 'provider')} />
            <Field id="pa-ext" name="externalAccountId" label={labels.externalId} hint={labels.externalIdHint} required error={fieldError(state, 'externalAccountId')} />
            <Field id="pa-name" name="displayName" label={labels.displayName} required error={fieldError(state, 'displayName')} />
          </div>
          <SubmitButton label={labels.submit} pendingLabel={labels.submitting} full={false} />
        </>
      )}
    </AuthForm>
  )
}

/* THE CONTROL THAT WAS WRITTEN AND NEVER RENDERED.

   `removeProviderAccountAction` has existed since the step was built: registered in
   lib/actions/onboarding/registry.ts, permissioned on `register.source.revoke`, audited as
   `onboarding.provider_account.remove`. Nothing rendered it. So a buyer who mistyped the
   tenant or billing-profile id the provider knows their account by — the whole content of
   this step — had no way to take the wrong one off, and the list grew a permanent bad row
   with a correct one beside it. Nobody could tell the product which was which.

   It asks first, because the row it revokes is what makes the organisation eligible to buy:
   a transfer is provisioned INTO one of these accounts, and removing the last one leaves a
   purchase nowhere to go. That is what the consequence line says.

   Revoking is not deleting. The action stamps `revoked_at` and the query reads
   `revoked_at is null` (lib/queries/auth/onboarding.ts), so the row leaves the list and
   stays in the record — which is the only shape an audited product can offer, and is why
   the consequence promises a disappearance rather than an erasure. */
export function RemoveProviderAccountButton({
  locale,
  accountId,
  labels,
}: {
  locale: 'en' | 'tr'
  accountId: string
  labels: { submit: string; submitting: string; removed: string; fallback: string; confirm: ConfirmLabels; refusal: RefusalLabels }
}) {
  return (
    <AuthForm action={removeProviderAccountAction} locale={locale} hidden={{ accountId }}>
      {(state) => (
        <>
          <StateBanner
            state={state}
            messages={{ provider_account_removed: labels.removed, fallback: labels.fallback }}
            refusalLabels={labels.refusal}
          />
          {/* One trigger per row, so the confirmation has to name WHICH account it is about
              — `testId` keeps the two same-worded controls separable (confirm-submit.tsx). */}
          <ConfirmSubmit labels={labels.confirm} testId={`remove-provider-account:${accountId}`}>
            <SubmitButton label={labels.submit} pendingLabel={labels.submitting} full={false} />
          </ConfirmSubmit>
        </>
      )}
    </AuthForm>
  )
}

export function PayoutForm({
  locale,
  labels,
  remedies,
  countries,
  defaultHolder,
  defaultJurisdiction,
}: {
  locale: 'en' | 'tr'
  labels: {
    holder: string
    holderHint: string
    country: string
    reference: string
    referenceHint: string
    submit: string
    submitting: string
    added: string
    mismatch: string
    /** `ok('payout_change_requested')`: the organisation already has a destination, so the
     *  add was filed as the four-eyes change request it is (lib/actions/onboarding/payout.ts). */
    changeRequested: string
    /** `ok('payout_on_file')`: the destination sent is the one already on file; nothing was
     *  written. It used to be silent, and a reader who pressed Add saw nothing happen. */
    onFile: string
    /** `auth.guard.impersonationRefused`: an impersonated session adds and changes no payout
     *  destination (lib/auth/access.ts). Optional only so a caller that never renders this
     *  form under impersonation need not pass it; without it the refusal prints its detail. */
    impersonationRefused?: string
    fallback: string
    refusal: RefusalLabels
  }
  /* Both answers here that leave the reader with something to do next name it. A holder-name
     mismatch is a refusal, answered by reading the legal name actually on file; a filed
     change request is a SUCCESS (not a refusal: it was recorded, and it waits for a second
     named person), answered by the page that lists the outstanding requests. */
  remedies?: { mismatch?: { label: string; href: string }; changeRequested?: { label: string; href: string } }
  countries: readonly Option[]
  defaultHolder: string
  defaultJurisdiction: string
}) {
  return (
    <AuthForm action={addPayoutAccountAction} locale={locale}>
      {(state) => (
        <>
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
          {/* <StateBanner> draws a remedy under a refusal only; this success has a next step
              too, so it is drawn here, under the sentence — weight and an arrow, no line. */}
          {state.status === 'ok' && state.code === 'payout_change_requested' && remedies?.changeRequested ? (
            <p className="-mt-2 mb-4 text-footnote" data-remedy="payout_change_requested">
              <InlineLink href={remedies.changeRequested.href}>{remedies.changeRequested.label}</InlineLink>
            </p>
          ) : null}
          <div className="grid gap-x-4 sm:grid-cols-3">
            <Field id="po-holder" name="accountHolderName" label={labels.holder} hint={labels.holderHint} defaultValue={defaultHolder} required error={fieldError(state, 'accountHolderName')} />
            <SelectField id="po-country" name="bankJurisdiction" label={labels.country} options={countries} defaultValue={defaultJurisdiction} required error={fieldError(state, 'bankJurisdiction')} />
            <Field id="po-ref" name="accountReference" label={labels.reference} hint={labels.referenceHint} required error={fieldError(state, 'accountReference')} />
          </div>
          <SubmitButton label={labels.submit} pendingLabel={labels.submitting} full={false} />
        </>
      )}
    </AuthForm>
  )
}

/* THE BUY SHEET'S PLEDGE STEP (W2-L5, BUILD-SPEC §3.5). The same action and the same text,
   signed as a legal act (DESIGN-DIRECTION X1): `variant="act"` draws the tick directly before
   the button, and an unticked press sends nothing and moves focus to the tick (never a
   disabled button). `submitVariant` is the button's look — the act's one button is the sheet's
   filled button; the onboarding table keeps its outline. `onDone="refresh"` re-reads the page
   once the signature is on file, so the sheet moves on to its next step; a server page cannot
   hand a client component a callback, so the word names the one thing it does. */
export function SignAcknowledgementForm({
  locale,
  kind,
  labels,
  signedNode,
  signed,
  variant = 'row',
  submitVariant = 'outline',
  onDone,
  act,
}: {
  locale: 'en' | 'tr'
  kind: string
  labels: { submit: string; submitting: string; fallback: string; refusal: RefusalLabels }
  signedNode: ReactNode
  signed: boolean
  /** `row` (default): the onboarding table's cell. `act`: a legal act, with the tick. */
  variant?: 'row' | 'act'
  submitVariant?: 'default' | 'outline'
  /** `refresh`: re-read the page once the signature is on file. */
  onDone?: 'refresh'
  /** `act` only: the tick's words and the sentence an unticked press puts at it. */
  act?: { tick: string; tickFirst: string }
}) {
  if (signed) return <>{signedNode}</>
  if (variant === 'act' && act) {
    return <SignAcknowledgementAct locale={locale} kind={kind} labels={labels} signedNode={signedNode} submitVariant={submitVariant} refresh={onDone === 'refresh'} act={act} />
  }
  return (
    <AuthForm action={signAcknowledgementAction} locale={locale} hidden={{ kind }} onDone={() => <>{signedNode}{onDone === 'refresh' ? <RefreshOnMount /> : null}</>}>
      {(state) => (
        <>
          <StateBanner state={state} messages={{ fallback: labels.fallback }} refusalLabels={labels.refusal} />
          <SubmitButton label={labels.submit} pendingLabel={labels.submitting} variant={submitVariant} full={false} />
        </>
      )}
    </AuthForm>
  )
}

/** Re-reads the server view once, when it mounts (after an `ok`). */
function RefreshOnMount() {
  const router = useRouter()
  useEffect(() => {
    router.refresh()
  }, [router])
  return null
}

/** The legal-act form: its own <form>, because the tick guards the submit (AuthForm's form
 *  takes no submit handler). The key, the locale and the hidden kind are posted exactly as
 *  AuthForm posts them; a settled answer ends one intent and mints the next key. */
function SignAcknowledgementAct({
  locale,
  kind,
  labels,
  signedNode,
  submitVariant,
  refresh,
  act,
}: {
  locale: 'en' | 'tr'
  kind: string
  labels: { submit: string; submitting: string; fallback: string; refusal: RefusalLabels }
  signedNode: ReactNode
  submitVariant: 'default' | 'outline'
  refresh: boolean
  act: { tick: string; tickFirst: string }
}) {
  const [state, action] = useActionState<ActionState, FormData>(signAcknowledgementAction, IDLE)
  const [key, setKey] = useState(() => crypto.randomUUID())
  const [last, setLast] = useState(state)
  if (state !== last) {
    setLast(state)
    if (state.status !== 'idle') setKey(crypto.randomUUID())
  }
  const tick = useActTick()
  const router = useRouter()
  const seen = useRef<ActionState | null>(null)
  useEffect(() => {
    if (!refresh || state.status !== 'ok' || seen.current === state) return
    seen.current = state
    router.refresh()
  }, [state, refresh, router])
  if (state.status === 'ok') return <>{signedNode}</>
  return (
    <form action={action} onSubmit={tick.guard} noValidate className="flex flex-col gap-3" data-ack-form={kind}>
      <input type="hidden" name="idempotencyKey" value={key} />
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="kind" value={kind} />
      <StateBanner state={state} messages={{ fallback: labels.fallback }} refusalLabels={labels.refusal} />
      <ActTick label={act.tick} tickFirst={act.tickFirst} tick={tick} testId={`confirm-${kind}`} />
      <SubmitButton label={labels.submit} pendingLabel={labels.submitting} variant={submitVariant} full={false} />
    </form>
  )
}
