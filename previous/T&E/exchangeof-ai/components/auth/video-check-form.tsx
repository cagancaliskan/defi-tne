/* The video check's one control, and the consent that comes before it (W2-L7; DECISIONS-SPEC J32;
   R40).

   Every video check of a face — the registry path's on /waitlist, a company's T2 and a person's —
   starts only after the person ticks their EXPLICIT consent: biometric processing is the one
   KVKK/GDPR step that cannot be simplified away. The tick is a stock `Checkbox`, never pre-ticked,
   directly before the start button; the button is never disabled — an unticked press says "Tick
   the box to agree to the video check first." at the box and moves focus there (the X1 shape,
   `useActTick`). The consent travels as `livenessConsent=on`, and the server refuses without it
   (`liveness_consent_missing`) whatever the browser did.

   The registry path may also ask the company's registration number inline (J38: a company that
   applied on its own domain and cannot publish the record switches to this path here).

   A PERSON, NOT A TYPED NAME (SECURITY-R2 SEC2-001, hand-off H-5). On the registry path the
   vendor matches an ID document to the officer the registry names, so the form asks the
   applicant's date of birth and the document's kind and issuing country (`identity`). Without
   them the action answers `invalid` at these fields and starts nothing — the registry path
   fails closed. The document itself is the vendor's to hold; nothing of it is posted here but
   its kind and country. Same stock parts as the personal identity form (personal-forms.tsx):
   the native date input and the shared selects, no country or kind preselected.

   Hand-written from stock parts (`Checkbox`, `Label` through ActTick; the shared submit): 21st.dev
   searched "identity verification consent checkbox start check" (25 Sep 2026) — #24989 keeps the
   submit disabled until every box is ticked (a disabled submit is on the never list), #8255 is a
   virtual ID card with Framer Motion and a PIN input (the vendor owns the check), #661 / #11451 are
   plain checkboxes the stock one already is. Recorded for docs/ui-rules.md §5 at the closing gate.

   THE WAY ON (Round 4 · Part 3, lane L4). A company's or a person's video check runs on the identity vendor's own page:
   the action records the consent tick only and answers `liveness_consented`, and `next` draws the one link that goes
   there — `/go/liveness?id=<checkId>`, a GET door that starts the vendor's session (lib/identity/doors.ts). It is a PLAIN
   anchor (lib/routes.ts "THE VENDOR DOORS"), never the client router's <Link>: that would prefetch or RSC-fetch the
   door, and its fallback re-GETs it, starting a second session. It is the same link a phone can open. */
'use client'

import type { FormEvent, MouseEvent } from 'react'

import { ActTick, useActTick } from '@/components/market/act-tick'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { fieldError, type ActionState } from './action-state'
import { AuthForm, type AuthAction } from './auth-form'
import { Field, FieldFrame, SelectField } from './field'
import { StateBanner, SubmitButton } from './form-parts'

type Option = { value: string; label: string }

/** The registry path's identity fields (SEC2-001): who the applicant is, for the vendor to match
 *  to the officer the registry names. */
export type VideoCheckIdentity = {
  dob: string
  dobInvalid: string
  idKind: string
  idCountry: string
  choose: string
  kinds: readonly Option[]
  countries: readonly Option[]
}

export type VideoCheckLabels = {
  consent: string
  consentFirst: string
  start: string
  starting: string
  /** Shown once the action answers ok, keyed by its ok code. */
  done: Readonly<Record<string, string>>
  registration?: string
  registrationHint?: string
  required?: string
  fallback: string
  refusal: { label: string; rule: string; audited: string }
}

function Body({
  state,
  labels,
  askRegistration,
  identity,
}: {
  state: ActionState
  labels: VideoCheckLabels
  askRegistration: boolean
  identity?: VideoCheckIdentity
}) {
  const tick = useActTick()
  const regError = fieldError(state, 'registrationNumber')
  /* The server's "required" is a code; its other answer on the date is a rule, worded here. */
  const identityError = (name: 'dateOfBirth' | 'idDocumentKind' | 'idDocumentCountry'): string | undefined => {
    const e = fieldError(state, name)
    if (e === undefined) return undefined
    if (e === 'required') return labels.required ?? e
    return name === 'dateOfBirth' ? identity?.dobInvalid : e
  }
  const withChoose = (o: readonly Option[]) => [{ value: '', label: identity?.choose ?? '' }, ...o]
  /* An unticked press sends nothing: the click on the submit is stopped before the form submits
     (an Enter in a field presses the same button), and the sentence and focus go to the box. */
  const guardSubmit = (e: MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button[type="submit"]')) tick.guard(e as unknown as FormEvent)
  }
  return (
    <div className="flex flex-col gap-3" data-video-check="" onClickCapture={guardSubmit}>
      <StateBanner
        state={state}
        messages={{ ...labels.done, liveness_consent_missing: labels.consentFirst, fallback: labels.fallback }}
        refusalLabels={labels.refusal}
      />
      {askRegistration && labels.registration ? (
        <Field
          id="video-check-registration"
          name="registrationNumber"
          label={labels.registration}
          hint={labels.registrationHint}
          required
          error={regError === 'required' ? labels.required : regError}
        />
      ) : null}
      {identity ? (
        <div data-video-check-identity="">
          <FieldFrame id="video-check-dob" label={identity.dob} required error={identityError('dateOfBirth')}>
            <Input
              id="video-check-dob"
              name="dateOfBirth"
              type="date"
              autoComplete="bday"
              required
              aria-invalid={identityError('dateOfBirth') ? true : undefined}
              aria-describedby={identityError('dateOfBirth') ? 'video-check-dob-error' : undefined}
            />
          </FieldFrame>
          <div className="grid gap-x-4 sm:grid-cols-2">
            <SelectField id="video-check-id-kind" name="idDocumentKind" label={identity.idKind} options={withChoose(identity.kinds)} defaultValue="" required error={identityError('idDocumentKind')} />
            <SelectField id="video-check-id-country" name="idDocumentCountry" label={identity.idCountry} options={withChoose(identity.countries)} defaultValue="" required error={identityError('idDocumentCountry')} />
          </div>
        </div>
      ) : null}
      <ActTick label={labels.consent} tickFirst={labels.consentFirst} tick={tick} testId="video-check-consent" />
      {tick.ticked ? <input type="hidden" name="livenessConsent" value="on" /> : null}
      <div>
        <SubmitButton label={labels.start} pendingLabel={labels.starting} variant="outline" full={false} />
      </div>
    </div>
  )
}

export function VideoCheckForm({
  action,
  locale,
  hidden,
  labels,
  askRegistration = false,
  identity,
  next,
}: {
  action: AuthAction
  locale: 'en' | 'tr'
  hidden?: Readonly<Record<string, string>>
  labels: VideoCheckLabels
  askRegistration?: boolean
  /** The registry path only (SEC2-001): date of birth and the ID document's kind and country. */
  identity?: VideoCheckIdentity
  /** When the action answers `code`, the link onward (the vendor's video check, through `/go/liveness`): `href` is the
   *  locale-prefixed path (`getPathname`), drawn as a plain anchor. */
  next?: { code: string; href: string; label: string }
}) {
  return (
    <AuthForm
      action={action}
      locale={locale}
      hidden={hidden}
      onDone={(state) => (
        <div className="flex flex-col gap-3">
          <p role="status" className="m-0 text-foreground" data-video-check-done="">
            {(state.status === 'ok' && state.code ? labels.done[state.code] : undefined) ?? labels.done.default}
          </p>
          {next && state.status === 'ok' && state.code === next.code ? (
            <div>
              <Button asChild size="sm">
                <a href={next.href} data-video-check-next="">
                  {next.label}
                </a>
              </Button>
            </div>
          ) : null}
        </div>
      )}
    >
      {(state) => <Body state={state} labels={labels} askRegistration={askRegistration} identity={identity} />}
    </AuthForm>
  )
}

/** "Send the link to my phone" (Round 4 · Part 3 · Stage A, the SEAMS lane, item 3): beside the door on the verify
 *  sheet's video step, once the consent is on file. One outline submit; the action queues the door's link to the
 *  signed-in person's own address (lib/actions/onboarding/kyb.ts `sendLivenessLinkAction`) and the answer replaces the
 *  button in place. A stock outline Button through the shared submit — no coloured edge, no marker line. */
export function SendLivenessLinkForm({
  action,
  locale,
  kybCheckId,
  labels,
}: {
  action: AuthAction
  locale: 'en' | 'tr'
  kybCheckId: string
  labels: { submit: string; submitting: string; sent: string; fallback: string; refusal: { label: string; rule: string; audited: string } }
}) {
  return (
    <AuthForm
      action={action}
      locale={locale}
      hidden={{ kybCheckId }}
      onDone={() => (
        <p role="status" className="m-0 text-foreground" data-verify-liveness-mailed="">
          {labels.sent}
        </p>
      )}
    >
      {(state) => (
        <div className="flex flex-col gap-2" data-verify-liveness-mail="">
          <StateBanner state={state} messages={{ fallback: labels.fallback }} refusalLabels={labels.refusal} />
          <SubmitButton label={labels.submit} pendingLabel={labels.submitting} variant="outline" full={false} />
        </div>
      )}
    </AuthForm>
  )
}
