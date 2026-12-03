/* The /contact form: "Contact us", "Join the waitlist", and an AI provider's enrolment (Round 3 ·
   Stage 6, lane B; plan Part 5a; founder, 10 Oct 2026: providers join through this same form).

   ONE FORM, ONE BUTTON. Name, work email, company (optional), "I want to…" (Buy · Sell · Both ·
   Enrol as an AI provider · Ask a question) and a message — required only for a question. After
   the send, one sentence: "Thanks — we'll be in touch." The answer is the same for every address
   (lib/actions/public/leads.ts), so the form has nothing else to say.

   21st.dev SEARCHED (10 Oct 2026; CLAUDE.md rule 16): "contact form" — #35258 (a two-column section
   with its own header and contact details), #27904 (centred, with trust badges), #4741, #25224 (a
   brand marquee), #26911 "Centered Contact Form" (pulled: its own h2 and lede, a `rounded-full`
   button, a client-only `onSubmit` that sends nothing, and a registry payload that overwrites
   components/ui/{button,input}.tsx); "waitlist form" — #2276, #3073, #20047, #7230, #9534 (an email
   box with a countdown, avatars or an animated hero). None fits inside <AuthCard>, whose card already
   carries the h1, without either restyling it or replacing the stock primitives, so nothing is
   installed. The form is composed from components/ui (Input through <Field>, Textarea, RadioGroup,
   Card, Separator) and the chooser is the sign-up form's own copy of #28339 "Radio Group in Card with
   Separators" (components/auth/signup-form.tsx): rows in one stock Card, the selected row the house
   selection FILL for a chosen value (`bg-primary text-primary-foreground`; Round 4 · D2), no
   coloured edge.

   ON A PHONE THE SEND BUTTON IS ON THE FIRST SCREEN (Round 3 gate, 10 Oct 2026; e2e/budgets.ts
   P09c/P09cw/P09cp, the T4 `sticky` fold). Every field stays; the form is shorter instead: the
   chooser's rows are compact (32 px, still well over the 24 px target), the two short hints
   ("Optional.", "Needed when you ask a question.") sit on their labels' line, the fields sit
   12 px apart below `md`, and the frame around a flow has less air on a phone
   (components/auth/auth-card.tsx). Round 4 · Part 1 (D3): on a phone the flow is unboxed — no ring,
   no fill, no card padding, the lede read out only — and the inputs are 40 px like the sign-up's.

   A REFUSED PRESS KEEPS EVERY VALUE. React 19 resets the form after the action returns; without
   <KeepValuesOnReset> a person who forgot the message lost the name and the email too (gate
   fixes, 10 Oct 2026). On ok the form is gone anyway: <AuthForm> draws the "Thanks" instead.

   THE HONEYPOT. `website` is drawn off screen inside an `aria-hidden` box, out of the tab order and
   never autofilled; a person never sees it, a script fills it, and the action answers both the same. */
'use client'

import { useState } from 'react'

import { KeepValuesOnReset } from '@/components/app/keep-values-on-reset'
import { Card } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Separator } from '@/components/ui/separator'
import { Textarea } from '@/components/ui/textarea'
import { submitLeadAction } from '@/lib/actions/public/leads'
import { fieldError } from './action-state'
import { AuthForm } from './auth-form'
import { Field, FieldFrame } from './field'
import { StateBanner, SubmitButton } from './form-parts'

export const LEAD_INTEREST_OPTIONS = ['buy', 'sell', 'both', 'provider', 'question'] as const
export type LeadInterestOption = (typeof LEAD_INTEREST_OPTIONS)[number]

export type LeadFormLabels = {
  name: string
  email: string
  company: string
  companyHint: string
  interest: string
  interests: Record<LeadInterestOption, string>
  message: string
  messageHint: string
  messageRequired: string
  required: string
  submit: string
  submitting: string
  done: string
  fallback: string
  limited: string
  refusal: { label: string; rule: string; audited: string }
}

/** One row of the chooser: the radio and its words. The whole row is the label. */
function InterestRow({ value, title }: { value: LeadInterestOption; title: string }) {
  const id = `lead-interest-${value}`
  return (
    <Label
      htmlFor={id}
      data-interest-option={value}
      className="flex cursor-pointer items-center gap-3 px-4 py-1.5 font-normal transition-colors hover:bg-muted has-[[data-state=checked]]:bg-primary has-[[data-state=checked]]:text-primary-foreground"
    >
      <RadioGroupItem value={value} id={id} />
      <span className="text-body">{title}</span>
    </Label>
  )
}

export function LeadForm({
  locale,
  kind,
  initialInterest,
  labels,
}: {
  locale: 'en' | 'tr'
  /** `waitlist` from `/contact?about=waitlist`, else `contact`. */
  kind: 'waitlist' | 'contact'
  /** `provider` from `/contact?about=provider`; nothing is chosen otherwise. */
  initialInterest?: LeadInterestOption
  labels: LeadFormLabels
}) {
  const [interest, setInterest] = useState<LeadInterestOption | ''>(initialInterest ?? '')
  const question = interest === 'question'

  return (
    <AuthForm
      action={submitLeadAction}
      locale={locale}
      hidden={{ kind }}
      onDone={() => (
        <p role="status" className="m-0 text-foreground" data-lead-done="">
          {labels.done}
        </p>
      )}
    >
      {(state) => {
        const required = (name: string) => {
          const e = fieldError(state, name)
          return e === 'required' ? (name === 'message' ? labels.messageRequired : labels.required) : e
        }
        return (
          <>
            {/* A refused press (no message for a question, a bad address) keeps what was typed. */}
            <KeepValuesOnReset />
            <StateBanner state={state} messages={{ lead_limited: labels.limited, fallback: labels.fallback }} refusalLabels={labels.refusal} />

            {/* On a phone the fields sit 12 px apart, not 16 (the header: Send on the first screen) —
                every <Field> does that itself since Round 4 (components/auth/field.tsx); the chooser's
                fieldset is this form's own. */}
            <div className="max-md:[&>fieldset]:mb-3" data-lead-fields="">
              <Field id="lead-name" name="name" label={labels.name} autoComplete="name" required error={fieldError(state, 'name')} />
              <Field
                id="lead-email"
                name="email"
                type="email"
                label={labels.email}
                autoComplete="email"
                inputMode="email"
                required
                error={fieldError(state, 'email')}
              />
              <Field
                id="lead-company"
                name="company"
                label={labels.company}
                hint={labels.companyHint}
                hintBeside
                autoComplete="organization"
                error={fieldError(state, 'company')}
              />

              <fieldset className="mb-4 border-0 p-0">
                <legend className="mb-1.5 text-footnote text-foreground">{labels.interest}</legend>
                <Card className="gap-0 py-0" data-interest-chooser="">
                  <RadioGroup
                    name="interest"
                    value={interest}
                    onValueChange={(v) => setInterest((LEAD_INTEREST_OPTIONS as readonly string[]).includes(v) ? (v as LeadInterestOption) : '')}
                    className="gap-0"
                    aria-invalid={fieldError(state, 'interest') ? true : undefined}
                    aria-describedby={fieldError(state, 'interest') ? 'lead-interest-error' : undefined}
                  >
                    {LEAD_INTEREST_OPTIONS.map((v, i) => (
                      <div key={v}>
                        {i > 0 ? <Separator /> : null}
                        <InterestRow value={v} title={labels.interests[v]} />
                      </div>
                    ))}
                  </RadioGroup>
                </Card>
                {fieldError(state, 'interest') ? (
                  <p id="lead-interest-error" role="alert" className="m-0 mt-1 text-caption text-destructive">
                    {labels.required}
                  </p>
                ) : null}
              </fieldset>

              <FieldFrame id="lead-message" label={labels.message} hint={labels.messageHint} hintBeside required={question} error={required('message')}>
                <Textarea
                  id="lead-message"
                  name="message"
                  rows={4}
                  maxLength={2000}
                  required={question}
                  aria-invalid={fieldError(state, 'message') ? true : undefined}
                  aria-describedby={['lead-message-hint', fieldError(state, 'message') ? 'lead-message-error' : null].filter(Boolean).join(' ')}
                />
              </FieldFrame>
            </div>

            {/* The honeypot (see the header): no person reaches it. */}
            <div aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden" data-honeypot="">
              <input id="lead-website" name="website" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
            </div>

            <SubmitButton label={labels.submit} pendingLabel={labels.submitting} />
          </>
        )
      }}
    </AuthForm>
  )
}
