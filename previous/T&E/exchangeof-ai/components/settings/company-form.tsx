/* <CompanyIdentityForm> — Settings › Company › Edit, for a company that is already verified
   (Round 4 · Part 1, S13e, 11 Oct 2026; DESIGN-DIRECTION T5 "one form open ≤ 12 controls").

   It posts the same action as before, `updateOrganizationAction`, with the same fields and the
   same names — it replaces components/auth/settings-forms.tsx `<OrgForm>`, which only this section
   drew. What changed is the shape:

     Legal name              Registration number
     Jurisdiction            Tax residency
     Registered address
     Address line
     ▸ More details          (address line 2, the corporate domain, the primary timezone)
     City                    Postal code
     Country
                                                                              [ Save ]

   · THE OPTIONAL FIELDS ARE FOLDED. Address line 2 and the domain are optional and the timezone has
     a value already, so the three sit in one closed fold ("More details") and the form is nine
     controls and a fold instead of twelve. A closed `<details>` still posts its fields (and works with
     JavaScript off); a fold whose field the server refused opens itself, so a refusal is never
     hidden.
   · ONE COLUMN, `max-w-[28rem]` (polish §1.7, §1.11); the pairs share a row in two columns from `sm` up
     and stack on a phone, where a half-width select would wrap its label.
   · SAVE IS DOCKED ON A PHONE. Below 768 px the button is the page header's dock — fixed above the
     customer bottom bar, full width and 44 px — so it never sits 600 px down a long form
     (e2e/fixtures/measure.ts counts a fixed ancestor as docked). From `md` up it is in the flow,
     under the last field. The form takes `max-md:pb-16` so the dock hides no field.

   Client: AuthForm owns the action state and the idempotency key (components/auth/auth-form.tsx). */
'use client'

import { fieldError } from '@/components/auth/action-state'
import { AuthForm } from '@/components/auth/auth-form'
import { Field, SelectField } from '@/components/auth/field'
import { StateBanner, SubmitButton } from '@/components/auth/form-parts'
import type { RefusalLabels } from '@/components/auth/simple-forms'
import { Fold } from '@/components/app/fold'
import { updateOrganizationAction } from '@/lib/actions/auth/organization'
import { useTranslations } from 'next-intl'

type Option = { value: string; label: string }

/** The page header's dock (components/app/page-header.tsx `DOCK`), for a button in a form: fixed above
 *  the customer bottom bar below `md`, 44 px tall and full width; in the flow from `md`. */
const DOCKED =
  'max-md:fixed max-md:inset-x-4 max-md:z-30 max-md:bottom-[calc(var(--bottom-bar-h,3.5rem)+env(safe-area-inset-bottom)+0.5rem)] max-md:[&>button]:h-11 max-md:[&>button]:w-full'

export type CompanyIdentityLabels = Record<
  | 'displayName'
  | 'registrationNumber'
  | 'jurisdiction'
  | 'taxResidency'
  | 'addressHeading'
  | 'line1'
  | 'line2'
  | 'city'
  | 'postal'
  | 'country'
  | 'domain'
  | 'timezone'
  | 'more'
  | 'submit'
  | 'submitting'
  | 'saved'
  | 'savedReKyb'
  | 'fallback',
  string
> & { refusal: RefusalLabels }

export function CompanyIdentityForm({
  locale,
  labels,
  countries,
  timezones,
  defaults,
}: {
  locale: 'en' | 'tr'
  labels: CompanyIdentityLabels
  countries: readonly Option[]
  timezones: readonly Option[]
  defaults: Record<'displayName' | 'registrationNumber' | 'jurisdiction' | 'taxResidency' | 'line1' | 'line2' | 'city' | 'postalCode' | 'country' | 'domain' | 'timezone', string>
}) {
  /* An impersonated session only reads; the sentence is the one every area uses
     (`auth.guard.impersonationRefused`), read here so a caller cannot bring the raw slug back. */
  const impersonationRefused = useTranslations('auth')('guard.impersonationRefused')
  return (
    <AuthForm action={updateOrganizationAction} locale={locale}>
      {(state) => (
        <div className="max-w-[28rem] max-md:pb-16">
          <StateBanner
            state={state}
            messages={{ saved: labels.saved, saved_re_kyb: labels.savedReKyb, impersonation_refused: impersonationRefused, fallback: labels.fallback }}
            refusalLabels={labels.refusal}
          />
          <div className="grid gap-x-4 sm:grid-cols-[3fr_2fr]">
            <Field id="so-name" name="displayName" label={labels.displayName} defaultValue={defaults.displayName} required error={fieldError(state, 'displayName')} />
            <Field id="so-reg" name="registrationNumber" label={labels.registrationNumber} defaultValue={defaults.registrationNumber} error={fieldError(state, 'registrationNumber')} />
          </div>
          <div className="grid gap-x-4 sm:grid-cols-2">
            <SelectField id="so-jur" name="jurisdiction" label={labels.jurisdiction} options={countries} defaultValue={defaults.jurisdiction} required error={fieldError(state, 'jurisdiction')} />
            <SelectField id="so-res" name="taxResidency" label={labels.taxResidency} options={countries} defaultValue={defaults.taxResidency} required error={fieldError(state, 'taxResidency')} />
          </div>

          <h3 className="mt-2 mb-3">{labels.addressHeading}</h3>
          <Field id="so-a1" name="addressLine1" label={labels.line1} defaultValue={defaults.line1} required error={fieldError(state, 'addressLine1')} />
          <Fold
            name="more-details"
            summary={labels.more}
            open={Boolean(fieldError(state, 'addressLine2') || fieldError(state, 'corporateDomain') || fieldError(state, 'primaryTimezone'))}
            className="mb-4"
          >
            <div className="pt-1">
              <Field id="so-a2" name="addressLine2" label={labels.line2} defaultValue={defaults.line2} error={fieldError(state, 'addressLine2')} />
              <Field id="so-domain" name="corporateDomain" label={labels.domain} defaultValue={defaults.domain} error={fieldError(state, 'corporateDomain')} />
              <SelectField id="so-tz" name="primaryTimezone" label={labels.timezone} options={timezones} defaultValue={defaults.timezone} required error={fieldError(state, 'primaryTimezone')} />
            </div>
          </Fold>
          <div className="grid gap-x-4 sm:grid-cols-2">
            <Field id="so-city" name="addressCity" label={labels.city} defaultValue={defaults.city} required error={fieldError(state, 'addressCity')} />
            <Field id="so-post" name="addressPostalCode" label={labels.postal} defaultValue={defaults.postalCode} required error={fieldError(state, 'addressPostalCode')} />
          </div>
          <SelectField id="so-country" name="addressCountry" label={labels.country} options={countries} defaultValue={defaults.country} required error={fieldError(state, 'addressCountry')} />

          <div className={DOCKED}>
            <SubmitButton label={labels.submit} pendingLabel={labels.submitting} full={false} />
          </div>
        </div>
      )}
    </AuthForm>
  )
}
