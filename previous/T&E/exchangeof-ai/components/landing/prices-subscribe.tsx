/* The weekly prices email's three forms (Round 4 · Part 2, L-PRICES; plan "PART 2", the weekly
   prices email; founder, 11 Oct 2026: built now, the real delivery later — CONNECT LIST row 34).

     <PricesSubscribe>   one sentence, one address field, the outline "Email me the prices weekly",
                         and the one-line note. Whatever the address, the answer is "Check your
                         inbox" and one sentence under it (lib/actions/public/prices.ts answers
                         every address the same). UNUSED since 17 Oct 2026: the landing's closing
                         drew it until the founder, shown the row, said "remove that" (part 5f,
                         lane L5F-CLOSE). It is kept, with its labels and the action, for the next
                         entry point (a footer or the prices page; CONNECT LIST row 34).
     <ConfirmPricesForm> the one button on /subscribe/<token>;
     <UnsubscribeForm>   the one button on /unsubscribe/<token>.
                         Each page draws one sentence and this one POST button: opening a link
                         spends nothing, so a mail scanner's prefetch cannot confirm or
                         unsubscribe anyone. A link that names nothing answers one sentence
                         (and, for the confirm link, the way to sign up again) — never a refusal.

   21st.dev SEARCHED (12 Oct 2026; CLAUDE.md rule 16): "newsletter email subscribe inline form" —
   #35256 "Newsletter" (kevingirelli, pulled: a client-only `onSubscribe` that posts nothing
   without JavaScript, its own h2 and lede, a `bg-card` bordered band, and a registry payload that
   overwrites components/ui/button.tsx), #25059, #21496 and #21497 (a consent checkbox the double
   opt-in makes needless), #33900 (an eyebrow panel), #26897 (a pill `rounded-full` field), #25087
   (TanStack Form), #1842. None posts to a Server Action with JavaScript off inside the closing
   section's one column without a second heading or restyling, so nothing is installed. Composed
   from the house form parts (<AuthForm>, <Field> over the stock Input, <SubmitButton> over the
   stock Button), as the /contact form is. #35256's shape is kept: the sentence, the field, the
   button, the small note.

   THE HONEYPOT. `website` is drawn off screen inside an `aria-hidden` box, out of the tab order and
   never autofilled; a person never sees it, a script fills it, and the action answers both the
   same. No number is drawn here (tests/perimeter/landing-truth.test.ts), and nothing is asked of
   any other origin: the form posts to this app's own Server Action. */
'use client'

import type { ReactNode } from 'react'

import { KeepValuesOnReset } from '@/components/app/keep-values-on-reset'
import { fieldError } from '@/components/auth/action-state'
import { AuthForm } from '@/components/auth/auth-form'
import { Field } from '@/components/auth/field'
import { StateBanner, SubmitButton } from '@/components/auth/form-parts'
import { confirmPricesAction, subscribePricesAction, unsubscribePricesAction } from '@/lib/actions/public/prices'

type RefusalLabels = { label: string; rule: string; audited: string }

/** The action's answer for a link that names nothing (lib/actions/public/prices.ts). */
const LINK_INVALID = 'prices_link_invalid'

export type PricesSubscribeLabels = {
  sentence: string
  emailLabel: string
  submit: string
  working: string
  invalid: string
  checkInbox: string
  checkInboxBody: string
  note: string
  fallback: string
  refusal: RefusalLabels
}

export function PricesSubscribe({ locale, labels }: { locale: 'en' | 'tr'; labels: PricesSubscribeLabels }) {
  return (
    <div className="flex w-full max-w-sm flex-col gap-3" data-prices-subscribe="">
      <p className="m-0 text-body text-muted-foreground">{labels.sentence}</p>
      <AuthForm
        action={subscribePricesAction}
        locale={locale}
        onDone={() => (
          <div role="status" data-prices-done="">
            <p className="m-0 text-callout text-foreground">{labels.checkInbox}</p>
            <p className="mt-1 mb-0 text-footnote text-muted-foreground">{labels.checkInboxBody}</p>
          </div>
        )}
      >
        {(state) => (
          <>
            {/* A malformed address keeps what was typed, so it can be corrected. */}
            <KeepValuesOnReset />
            <StateBanner state={state} messages={{ fallback: labels.fallback }} refusalLabels={labels.refusal} />
            <Field
              id="prices-email"
              name="email"
              type="email"
              label={labels.emailLabel}
              autoComplete="email"
              inputMode="email"
              required
              error={fieldError(state, 'email') ? labels.invalid : undefined}
            />
            {/* The honeypot (see the header): no person reaches it. */}
            <div aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden" data-honeypot="">
              <input id="prices-website" name="website" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
            </div>
            <SubmitButton label={labels.submit} pendingLabel={labels.working} variant="outline" full={false} className="h-11 rounded-lg px-4" />
            <p className="mt-3 mb-0 text-footnote text-muted-foreground">{labels.note}</p>
          </>
        )}
      </AuthForm>
    </div>
  )
}

export type PricesLinkLabels = { submit: string; submitting: string; fallback: string; refusal: RefusalLabels }

/** The one button on `/subscribe/<token>`. `done` for a confirmed address, `invalid` for a link
 *  that is unknown, used or expired. */
export function ConfirmPricesForm({ locale, token, labels, done, invalid }: { locale: 'en' | 'tr'; token: string; labels: PricesLinkLabels; done: ReactNode; invalid: ReactNode }) {
  return (
    <AuthForm action={confirmPricesAction} locale={locale} hidden={{ token }} onDone={(state) => <>{state.status === 'ok' && state.code === LINK_INVALID ? invalid : done}</>}>
      {(state) => (
        <>
          <StateBanner state={state} messages={{ fallback: labels.fallback }} refusalLabels={labels.refusal} />
          <SubmitButton label={labels.submit} pendingLabel={labels.submitting} />
        </>
      )}
    </AuthForm>
  )
}

/** The one button on `/unsubscribe/<token>`: the address is deleted. */
export function UnsubscribeForm({ locale, token, labels, done, invalid }: { locale: 'en' | 'tr'; token: string; labels: PricesLinkLabels; done: ReactNode; invalid: ReactNode }) {
  return (
    <AuthForm action={unsubscribePricesAction} locale={locale} hidden={{ token }} onDone={(state) => <>{state.status === 'ok' && state.code === LINK_INVALID ? invalid : done}</>}>
      {(state) => (
        <>
          <StateBanner state={state} messages={{ fallback: labels.fallback }} refusalLabels={labels.refusal} />
          <SubmitButton label={labels.submit} pendingLabel={labels.submitting} />
        </>
      )}
    </AuthForm>
  )
}
