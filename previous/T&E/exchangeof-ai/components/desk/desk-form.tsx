'use client'
/* <DeskForm> — the client half of every desk form. Mints the idempotency key (Invariant 23
   — client-generated, so it survives a lost response), holds the `useActionState` result,
   renders the refusal/error banner through the shared `<Refusal>`/`<EmptyState>` pattern.
   Mirrors `components/auth/auth-form.tsx` (P2)'s shape, owned here per docs/ownership.json
   B-desk so this package never hand-edits another package's directory.

   Two silences were fixed here, and both were the same mistake — treating a form as a thing
   that only needs to speak when it fails.

   THE KEY NEVER ROTATED. One `useState` at mount, one key for the life of the component. A
   desk operator records a recovery event of 5,000, sees nothing (the banner had no `ok`
   branch either), assumes it failed, changes the amount to 3,000 and submits again — and
   `withIdempotency` replays the first response under the same key. The second event is never
   written and nothing says so. A settled response ends one intent; the next submit is a new
   intent and gets a new key, exactly as register/form.tsx already did.

   THE BANNER HAD TWO BRANCHES OUT OF FOUR. `refused` and `error` rendered; `ok` and
   `invalid` returned null. So a successful action printed nothing at all, and a form rejected
   by the zod boundary — a comma for a decimal point on /desk/reference/fx — printed nothing
   at all either: the button greyed, came back, and the row was not in the table. Both are
   here now, `ok` through `role="status"` so a screen reader is told, `invalid` naming the
   fields; components/index/action-form.tsx is the four-state reference.

   WORDS FIRST (Wave 1 quiet pass, 24 Sep 2026). Every branch leads with its sentence. The audit
   reference an `ok` or an `error` carries sits in a closed Details fold (<Fold>, native
   `<details>`, still in the server HTML), and an `invalid` names each field by the words its
   control is labelled with (`labels.fieldNames`), never by the form's `name` attribute — a
   field with no known name is told by its message alone, next to the one box it is about. A
   held write under impersonation is told in a sentence (`desk.shared.refusedImpersonation`),
   not by the permission codes the guard puts in its detail. */
import { useActionState, useId, useState, type ReactNode } from 'react'

import { Fold } from '@/components/app/fold'
import { Refusal } from '@/components/app/refusal'
import { useStaffStepUpHref } from '@/components/staff/use-staff-step-up'
import { IDLE, type DeskActionState } from './action-state'
import { SheetDone, useSheetDoneAction } from './sheet-done'
import { anyRefusalRule, deskRefusalRemedy } from './refusals'

export type DeskAction = (prev: DeskActionState, form: FormData) => Promise<DeskActionState>

/** What every desk form needs to say in each of its four states. */
export type DeskFormLabels = {
  refusalLabel: string
  refusalRule: string
  refusalAudited: string
  fallback: string
  /** Announced when the action commits. */
  done: string
  /** Shown when the zod boundary rejects the form. */
  invalidHint: string
  /** Route → the name of the board it opens, for the remedy under a refusal. */
  remedies: Readonly<Record<string, string>>
  /** A refusal that carries no detail of its own. */
  refusedGeneric: string
  /** `permission_denied` carries the PERMISSION CODE as its detail — machinery, not a
   *  sentence. The reader gets a sentence; the code is in the chip and the audit row. */
  refusedPermission: string
  /** `impersonation_refused` carries the permission codes too — same treatment. */
  refusedImpersonation: string
  /** Code → sentence, built on the server (components/desk/table-labels.ts). */
  refused?: Readonly<Record<string, string>>
  /** A form field's `name` → the words its control is labelled with, for the `invalid` list. */
  fieldNames?: Readonly<Record<string, string>>
  /** "Confirm it's you" — the way on from `step_up_required` (SECURITY-R2 SEC2-025, hand-off
   *  H-8): /account/confirm, sent back to this page afterwards. */
  stepUp?: string
}

export function DeskForm({
  action,
  hidden,
  children,
  onDone,
  doneHref,
  labels,
}: {
  action: DeskAction
  hidden?: Readonly<Record<string, string>>
  children: (state: DeskActionState) => ReactNode
  onDone?: (state: DeskActionState) => ReactNode
  /** A form in a sheet: where the sheet goes once the action answers `ok` (the same sheet with
   *  `done=1`). The move is made from the answer itself (`useSheetDoneAction`), because the
   *  re-read page that comes back with it usually no longer draws this form; meanwhile the form
   *  says `labels.done` (<SheetDone>). Takes the place of `onDone`. */
  doneHref?: string
  labels: DeskFormLabels
}) {
  const settled = useSheetDoneAction(action, doneHref)
  const [state, formAction] = useActionState(settled, IDLE)
  const formId = useId()
  const [idempotencyKey, setKey] = useState(() => crypto.randomUUID())
  const [lastState, setLastState] = useState(state)
  // A settled response is the end of one intent; the next submit is a new intent with a new
  // key. (A double click before the response arrives still replays under the same key, which
  // is the whole point of Invariant 23.)
  if (state !== lastState) {
    setLastState(state)
    if (state.status !== 'idle') setKey(crypto.randomUUID())
  }

  if (state.status === 'ok' && doneHref) return <SheetDone status={labels.done} />
  if (state.status === 'ok' && onDone) return <>{onDone(state)}</>

  return (
    <form action={formAction} id={formId} noValidate className="grid grid-cols-1 gap-3">
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      {hidden ? Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />) : null}
      <Banner state={state} labels={labels} />
      {children(state)}
    </form>
  )
}

export function Banner({ state, labels }: { state: DeskActionState; labels: DeskFormLabels }) {
  if (state.status === 'ok') {
    return (
      <div role="status" className="text-footnote text-foreground">
        <p className="m-0">{labels.done}</p>
        {state.ref ? (
          <Fold summary={labels.refusalLabel} className="mt-1 text-caption text-muted-foreground">
            <code>{state.ref}</code>
          </Fold>
        ) : null}
      </div>
    )
  }
  if (state.status === 'invalid') {
    return (
      <div role="alert" className="r border border-border px-3 py-2 text-footnote">
        <p className="m-0 text-foreground">{labels.invalidHint}</p>
        <ul className="m-0 mt-1 list-none p-0 text-caption text-destructive">
          {Object.entries(state.fields).map(([name, message]) => {
            const field = labels.fieldNames?.[name]
            return <li key={name}>{field ? `${field} — ${message}` : message}</li>
          })}
        </ul>
      </div>
    )
  }
  if (state.status === 'refused' && state.code === 'step_up_required' && labels.stepUp) {
    return <StepUpRefusal code={state.code} auditId={state.ref} labels={labels} />
  }
  if (state.status === 'refused') {
    /* This box was hand-rolled — an outline in --critical with its own type scale, the ninth
       appearance of "we refused this" in the product — and it could not carry a next step.
       It is the shared <Refusal> now, which renders the remedy under the rule line and keeps
       the reason code reachable from role="alert" with no intervening </div>
       (e2e/journeys/smoke.spec.ts:55 matches on exactly that). */
    const href = deskRefusalRemedy(state.code)
    const remedy = href ? labels.remedies[href] : undefined
    return (
      <Refusal
        code={state.code}
        rule={anyRefusalRule(state.code)}
        /* The sentence for the CODE (desk.refusals, over transfers.reason — the desk's consent,
           match and execution doors answer with the Transfers core's codes), never
           `state.detail`: that is the operation's note for the audit row, in English whatever
           the locale, and often a code itself (`signing_officer`, `matched → closed_lost`). A
           code with no sentence reads the area's generic refusal; the code stays in the fold. */
        message={
          state.code === 'permission_denied'
            ? labels.refusedPermission
            : state.code === 'impersonation_refused'
              ? labels.refusedImpersonation
              : labels.refused?.[state.code]
        }
        fallback={labels.refusedGeneric}
        auditId={state.ref}
        action={href && remedy ? { label: remedy, href } : undefined}
        labels={{ label: labels.refusalLabel, rule: labels.refusalRule, audited: labels.refusalAudited }}
      />
    )
  }
  if (state.status === 'error') {
    return (
      <div role="alert" className="text-destructive">
        <p className="m-0">{labels.fallback}</p>
        {state.ref ? (
          <Fold summary={labels.refusalLabel} className="mt-1 text-caption text-muted-foreground">
            <code>{state.ref}</code>
          </Fold>
        ) : null}
      </div>
    )
  }
  return null
}

/* STEP-UP (SECURITY-R2 SEC2-025, hand-off H-8). The desk's second-person acts ask for the
   password again; the refusal's way on is /account/confirm with `?next=` set to where the reader
   is. The place is read here, in the browser, because the desk's form labels are built once per
   request for thirty-odd pages and none of them knows which page it is on.

   AND BACK TO THE SHEET (Wave 5, W5-L2; BUILD-SPEC-W3-7 V17). A desk decision is taken in the
   transfer sheet, whose address is its QUERY (`/desk?sheet=transfer&id=…`); `next` built from
   the pathname alone came back to the list with the sheet closed. `useStaffStepUpHref` reads the
   path and the query (components/staff/use-staff-step-up.ts). A sheet passes the staff wording,
   "Confirm it's you first", as `labels.stepUp`. */
function StepUpRefusal({ code, auditId, labels }: { code: string; auditId?: string; labels: DeskFormLabels }) {
  const href = useStaffStepUpHref()
  return (
    <Refusal
      code={code}
      rule={anyRefusalRule(code)}
      message={labels.refused?.[code]}
      fallback={labels.refusedGeneric}
      auditId={auditId}
      action={labels.stepUp ? { label: labels.stepUp, href } : undefined}
      labels={{ label: labels.refusalLabel, rule: labels.refusalRule, audited: labels.refusalAudited }}
    />
  )
}

/* One appearance for "commit this form", from components/app/submit-button.tsx. The four
   copies of this that lived in desk-form / admin-form / provider-form / compliance-form were
   byte-identical and had already started to drift. Re-exported rather than moved so no call
   site in this area changes. */
export { SubmitButton } from '@/components/app/submit-button'
