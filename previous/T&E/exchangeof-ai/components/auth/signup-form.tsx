/* The sign-up form: "A company, or just me?" (W2-L7; DECISIONS-SPEC D9, J23, J31; decisions/solo.md
   §4.6).

   ONE QUESTION FIRST. Who the account is for decides everything after it: a company names itself,
   its country of registration and — without an email domain of its own — its registration number,
   and ticks "I can act for this company"; a person names the country they live in and ticks that
   the account is for their work, not as a consumer. The fields of the other answer are not drawn,
   so they are not posted.

   THE CHOOSER is the pattern of 21st #28339 "Radio Group in Card with Separators", COPIED, not
   installed: its registry payload would overwrite components/ui/{radio-group,card,label,
   separator}.tsx and needs a `field.tsx` that is not installed. Rows in one stock `Card`, a stock
   `Separator` between them, the stock `RadioGroup`. The selected row takes the HOUSE SELECTION
   FILL for a chosen VALUE (`bg-primary` / `text-primary-foreground`, the fill the radio, checkbox
   and toggle already take; Round 4 · D2, 11 Oct 2026: the light `accent-ui` fill now means
   "where you are", never "what you chose") — no border change, no coloured edge (J23;
   CLAUDE.md rule 6: selection is a fill). Rejected, with reasons, in decisions/solo.md §4.6: #748
   (a coloured ring on selection), #28351 (a 2×2 icon grid), #28337 / #10156 (price furniture).

   WHERE THE CHOOSER STARTS is `initialKind`, the page's `?kind=` (landing audit #4, 17 Oct 2026):
   "Join as yourself" opens on "Just me", "Join as a company" on "A company"; with none it is
   "A company", as before. It is only the starting answer — the visitor can still change it, and the
   server reads the posted radio. Nothing else here depends on it.

   THE TICKS ARE STOCK `Checkbox`es, never pre-ticked. The server refuses an entry without its tick
   (the zod refinement, then 0049's trigger); the sentence under an unticked box is the form's.

   NO COUNTRY IS PRESELECTED (DESIGN-DIRECTION §6: "a preselected country" is a dark pattern). The
   select opens on "Choose a country".

   A FREE-MAIL ADDRESS FOR A COMPANY shows the registration number and one sentence saying why
   ("Without a company email domain, we check the company registry instead.") as the address is
   typed. Without JavaScript the field appears with the server's answer instead.

   IT FITS 1440×810 WHOLE (e2e/budgets.ts P03, `fold: 'fits'`; gate fixes, 10 Oct 2026). From `md`
   the card is 720 px wide (components/auth/auth-card.tsx), the chooser's two rows sit side by side
   with a vertical `Separator` (at every width since Round 4), and the fields take two columns: name · email, password · the first
   field of the answer, and so on; the tick spans both. The answer's wrapper is `display: contents`
   there, so its fields join the grid and `[data-kind-fields]` still marks them. Every field, hint
   and the order they are read in are unchanged; under `md` it is the one column it was.

   IT FITS ONE PHONE SCREEN TOO (Round 4 · Part 1, D3; founder, 11 Oct 2026; PART1-PLAN §2). CSS
   only, `max-md:` only: the server markup keeps every field and the form posts without
   JavaScript. Below `md` the card is unboxed (components/auth/auth-card.tsx); the question
   ("Who is this account for?") and each answer's hint are read out but not drawn; the chooser is
   two 40 px rows side by side at every width; fields are 40 px, 12 px apart, their under-hints
   read out only (`phoneHint="sr"`), the password's on its label line; with a registration number,
   Country and Registration share one row; a free-mail address says so in one line under Email
   (`signup.freeMailNote`, `aria-live`); Request access is 44 px. 390×760 has 617 px between the
   header and the footer: a company with a corporate address takes 578, with a free-mail address
   599, a person 524. A refused press (banner, errors) may scroll: a different screen. */
'use client'

import { useState, type ChangeEvent } from 'react'

import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Separator } from '@/components/ui/separator'
import { signUpAction } from '@/lib/actions/auth/sign-up'
import { fieldError } from './action-state'
import { AuthForm } from './auth-form'
import { Field, SelectField } from './field'
import { StateBanner, SubmitButton } from './form-parts'
import { PasswordField } from './password-field'
import { isFreeMail } from './refusals'

export type SignupLabels = {
  kind: string
  kindCompany: string
  kindCompanyHint: string
  kindPersonal: string
  kindPersonalHint: string
  name: string
  email: string
  emailHint: string
  password: string
  passwordHint: string
  passwordShow: string
  passwordHide: string
  organisation: string
  organisationHint: string
  country: string
  countryChoose: string
  registration: string
  registrationHint: string
  actsForCompany: string
  residence: string
  businessUse: string
  required: string
  tickRequired: string
  submit: string
  submitting: string
  created: string
  duplicate: string
  freeMail: string
  /** One line under Email on a phone, for a company on a free-mail address (Round 4, D3). */
  freeMailNote: string
  fallback: string
  refusal: { label: string; rule: string; audited: string }
}

/** Who the account is for: the chooser's two answers. */
export type SignupKind = 'company' | 'personal'
type Kind = SignupKind

/** A declaration tick: the stock Checkbox, its words, and — when the server said it was missing —
 *  one sentence at it. Posts `on` when ticked, nothing when not. */
function DeclarationTick({ id, name, label, error }: { id: string; name: string; label: string; error?: string }) {
  return (
    <div className="mb-4 flex flex-col gap-1 max-md:mb-3 md:col-span-2" data-declaration={name}>
      <div className="flex items-start gap-2">
        <Checkbox
          id={id}
          name={name}
          value="on"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="mt-0.5"
        />
        <Label htmlFor={id} className="text-footnote font-normal">
          {label}
        </Label>
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="m-0 ml-6 text-caption text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}

/** One row of the chooser: the radio, the answer, the one-line hint. The whole row is the label. */
function KindRow({ value, title, hint }: { value: Kind; title: string; hint: string }) {
  const id = `signup-kind-${value}`
  return (
    <Label
      htmlFor={id}
      data-kind-option={value}
      className="flex cursor-pointer items-start gap-3 px-4 py-3 font-normal transition-colors hover:bg-muted has-[[data-state=checked]]:bg-primary has-[[data-state=checked]]:text-primary-foreground max-md:h-10 max-md:items-center max-md:py-0"
    >
      <RadioGroupItem value={value} id={id} className="mt-0.5 max-md:mt-0" />
      <span className="flex min-w-0 flex-col gap-1">
        <span className="text-body font-medium">{title}</span>
        <span className="text-footnote opacity-80 max-md:sr-only">{hint}</span>
      </span>
    </Label>
  )
}

export function SignupForm({
  locale,
  labels,
  countries,
  done,
  initialKind,
}: {
  locale: 'en' | 'tr'
  labels: SignupLabels
  countries: readonly { value: string; label: string }[]
  done: React.ReactNode
  /** The chooser's starting answer (the page's `?kind=`); without one, "A company". */
  initialKind?: Kind
}) {
  const [kind, setKind] = useState<Kind>(initialKind ?? 'company')
  const [email, setEmail] = useState('')
  /* A company on a free-mail address: the registration number is asked, and on a phone one line
     under Email says why (the registration hint is read out only there). */
  const freeMailCompany = kind === 'company' && isFreeMail(email)
  /* The list is ordered by ISO code so both locales agree; its first option is the question,
     never an answer somebody did not choose. */
  const countryOptions = [{ value: '', label: labels.countryChoose }, ...countries]
  const onFieldChange = (e: ChangeEvent<HTMLDivElement>) => {
    const target = e.target as unknown as HTMLInputElement
    if (target?.name === 'email') setEmail(target.value)
  }

  return (
    <AuthForm action={signUpAction} locale={locale} onDone={() => <>{done}</>}>
      {(state) => {
        const tick = (name: string) => (fieldError(state, name) ? labels.tickRequired : undefined)
        /* The server's "required" is a code; anything else it says about a field is its rule. */
        const required = (name: string) => {
          const e = fieldError(state, name)
          return e === 'required' ? labels.required : e
        }
        const showRegistration = kind === 'company' && (isFreeMail(email) || fieldError(state, 'registrationNumber') !== undefined)
        return (
          <>
            <StateBanner
              state={state}
              messages={{ free_mail_domain: labels.freeMail, duplicate: labels.duplicate, fallback: labels.fallback }}
              refusalLabels={labels.refusal}
            />

            <fieldset className="mb-5 border-0 p-0 max-md:mb-4">
              <legend className="mb-2 text-footnote text-foreground max-md:sr-only">{labels.kind}</legend>
              <Card className="gap-0 py-0" data-kind-chooser="">
                <RadioGroup
                  name="kind"
                  value={kind}
                  onValueChange={(v) => setKind(v === 'personal' ? 'personal' : 'company')}
                  className="grid-cols-[1fr_auto_1fr] gap-0"
                >
                  <KindRow value="company" title={labels.kindCompany} hint={labels.kindCompanyHint} />
                  <Separator orientation="vertical" />
                  <KindRow value="personal" title={labels.kindPersonal} hint={labels.kindPersonalHint} />
                </RadioGroup>
              </Card>
            </fieldset>

            <div onChange={onFieldChange} className="md:grid md:grid-cols-2 md:gap-x-4" data-signup-fields="">
              <Field id="signup-name" name="name" label={labels.name} autoComplete="name" required error={fieldError(state, 'name')} />
              <Field
                id="signup-email"
                name="email"
                type="email"
                label={labels.email}
                hint={labels.emailHint}
                phoneHint="sr"
                autoComplete="username"
                inputMode="email"
                required
                error={fieldError(state, 'email')}
              />
              {/* Always in the markup (an empty live region is announced when it fills); drawn on a
                  phone only, where the registration hint is read out but not drawn. */}
              <p aria-live="polite" className={freeMailCompany ? 'm-0 -mt-1.5 mb-3 text-caption text-muted-foreground md:hidden' : 'm-0 md:hidden'} data-free-mail-note="">
                {freeMailCompany ? labels.freeMailNote : null}
              </p>
              <PasswordField
                name="password"
                label={labels.password}
                hint={labels.passwordHint}
                hintBeside
                autoComplete="new-password"
                labels={{ show: labels.passwordShow, hide: labels.passwordHide }}
                error={fieldError(state, 'password')}
              />

              {kind === 'company' ? (
                <div data-kind-fields="company" className="md:contents">
                  <Field
                    id="signup-org"
                    name="organisation"
                    label={labels.organisation}
                    hint={labels.organisationHint}
                    phoneHint="sr"
                    autoComplete="organization"
                    required
                    error={required('organisation')}
                  />
                  {/* With a registration number, Country and Registration share one row on a phone; from
                      `md` (and without one) the wrapper is `display: contents`. The wrapper is always
                      drawn, so the chosen country survives the registration field appearing. */}
                  <div className={showRegistration ? 'grid grid-cols-2 gap-x-3 md:contents' : 'contents'} data-signup-pair="">
                    <SelectField
                      id="signup-country"
                      name="country"
                      label={labels.country}
                      options={countryOptions}
                      defaultValue=""
                      required
                      error={required('country')}
                    />
                    {showRegistration ? (
                      <Field
                        id="signup-registration"
                        name="registrationNumber"
                        label={labels.registration}
                        hint={labels.registrationHint}
                        phoneHint="sr"
                        required
                        error={required('registrationNumber')}
                      />
                    ) : null}
                  </div>
                  <DeclarationTick id="signup-acts" name="actsForCompany" label={labels.actsForCompany} error={tick('actsForCompany')} />
                </div>
              ) : (
                <div data-kind-fields="personal" className="md:contents">
                  <SelectField
                    id="signup-residence"
                    name="residence"
                    label={labels.residence}
                    options={countryOptions}
                    defaultValue=""
                    required
                    error={required('residence')}
                  />
                  <DeclarationTick id="signup-business" name="businessUse" label={labels.businessUse} error={tick('businessUse')} />
                </div>
              )}
            </div>

            <SubmitButton label={labels.submit} pendingLabel={labels.submitting} className="max-md:h-11" />
          </>
        )
      }}
    </AuthForm>
  )
}
