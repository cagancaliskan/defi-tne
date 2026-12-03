'use client'
/* A small client wrapper around P2's <AuthForm>, needed only because AuthForm's
   `children` is a render-prop function and a Server Component may not pass a function
   into a Client Component's props (see components/admin/admin-form.tsx's header for the
   full explanation) — this file exists purely to move that closure onto the client side
   of the boundary, the same role components/desk/friday-editor.tsx plays for DeskForm. */
import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { SubmitButton } from '@/components/app/submit-button'
import { AuthForm } from '@/components/auth/auth-form'
import { StateBanner } from '@/components/auth/form-parts'
import { impersonateUserAction } from '@/lib/actions/auth/impersonate'

/* <SubmitButton> rather than the outlined mono uppercase control this file used to hand-roll.
   It sat in the same table row as the Suspend button and looked like a different KIND of
   thing, so nothing in /admin/users taught what a button was. One appearance for "commit
   this form" (components/app/submit-button.tsx), `sm` because it is inside a row — and it
   now shows its pending state, which the hand-rolled one never did.

   A REFUSAL IS A SENTENCE, NOT A BARE CODE (Wave 0 round 3, verdict2-1 #7). This printed
   `{state.code}` alone — "impersonation_refused" in red under the button, with the translated
   sentence sitting unused in both locales. It renders the auth package's own refusal now: the
   code, the rule, the sentence and the audit id, keyed by the action's refusal codes. The
   page draws this button only for a person whose every seat is a customer seat, so a
   `barrier_crossing` or `impersonation_refused` here means the seats changed between the page
   and the click.

   EVERY IMPERSONATION SAYS WHY (SECURITY-R1 SEC-014). The action refuses a start with no reason
   of at least three characters (`impersonation_reason_required`), writes the reason to the
   audit chain and mails it to the person. So the control asks first, inline — the reason
   field and the real submit are revealed by <ConfirmSubmit>, whose consequence says what
   happens and who is told — and it is one click no longer. It also needs a fresh confirmation
   (`step_up_required`, SEC-011): the refusal's remedy is "Confirm it's you", which comes back
   to this page. `tone="default"`: acting as someone changes nothing of theirs. */
export type ImpersonateMessages = Readonly<Record<string, string>> & {
  /** `auth.guard.impersonationTargetRefused` */
  impersonation_refused: string
  /** `auth.guard.impersonationBarrier` */
  barrier_crossing: string
  /** A failure that is not a refusal (`admin.shared.genericError`). */
  fallback: string
}

/** The question <ConfirmSubmit> asks, and the reason field it reveals. */
export type ImpersonateConfirmLabels = {
  title: string
  consequence: string
  reason: string
  reasonHint: string
  cancel: string
}

/** The reason's bounds — the action's own (lib/actions/auth/impersonate.ts: three to two
 *  hundred characters after trimming). */
const REASON_MIN = 3
const REASON_MAX = 200

export function ImpersonateButton({
  userId,
  locale,
  label,
  pendingLabel,
  messages,
  refusalLabels,
  confirm,
  remedies,
}: {
  userId: string
  locale: 'en' | 'tr'
  label: string
  pendingLabel: string
  messages: ImpersonateMessages
  refusalLabels: { label: string; rule: string; audited: string }
  confirm: ImpersonateConfirmLabels
  /** A refusal's own next step (`step_up_required` → /account/confirm and back). */
  remedies?: Readonly<Record<string, { label: string; href: string }>>
}) {
  const reasonId = `impersonate-reason-${userId}`
  return (
    <AuthForm action={impersonateUserAction} locale={locale} hidden={{ userId }}>
      {(state) => (
        <>
          <ConfirmSubmit
            tone="default"
            testId={`impersonate-${userId}`}
            labels={{ title: confirm.title, consequence: confirm.consequence, trigger: label, cancel: confirm.cancel }}
          >
            {/* The label names the field and nothing else; the hint is its description, so a
                screen reader hears "Reason" and then what a reason looks like. */}
            <div className="grid w-full grid-cols-1 gap-1 text-caption text-muted-foreground">
              <label htmlFor={reasonId}>{confirm.reason}</label>
              <input
                id={reasonId}
                name="reason"
                required
                minLength={REASON_MIN}
                maxLength={REASON_MAX}
                autoComplete="off"
                aria-describedby={`${reasonId}-hint`}
                className="r w-full border border-border bg-background px-2 py-1.5 text-footnote text-foreground"
              />
              <span id={`${reasonId}-hint`}>{confirm.reasonHint}</span>
            </div>
            <SubmitButton label={label} pendingLabel={pendingLabel} size="sm" />
          </ConfirmSubmit>
          {state.status === 'refused' || state.status === 'error' ? (
            <div className="mt-2">
              <StateBanner state={state} messages={messages} remedies={remedies} refusalLabels={refusalLabels} />
            </div>
          ) : null}
        </>
      )}
    </AuthForm>
  )
}
