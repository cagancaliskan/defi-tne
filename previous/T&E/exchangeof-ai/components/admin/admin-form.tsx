'use client'
/* <AdminForm> — the client half of every admin form. Mirrors components/desk/desk-form.tsx
   almost verbatim (COMMON.md §9's shared discipline), owned here per docs/ownership.json
   I-admin. */
import { useActionState, useId, useState, type ReactNode } from 'react'

import { Fold } from '@/components/app/fold'
import { Refusal } from '@/components/app/refusal'
import { IDLE, type AdminActionState } from './action-state'
import { anyRefusalRule } from './refusals'

/* The four states every form owes its reader (COMMON.md §9), not two.

   This banner rendered `refused` and `error` and nothing else. `ok` fell through to `null`,
   so a suspended organisation, a flipped flag and a changed instrument mode all answered a
   submit with no acknowledgement at all — the reader pressed the button, the page came back
   looking much as before, and the only way to tell whether anything had happened was to
   read the table again. Pending is <SubmitButton>'s (useFormStatus); success is this.
   components/index/action-form.tsx is the surface that already had all four. */
export type AdminFormLabels = {
  refusalLabel: string
  refusalRule: string
  refusalAudited: string
  fallback: string
  /** What a refusal says when the action raised a code but no sentence of its own. The
   *  generic error sentence is the wrong one here: a refusal is the product working. */
  refusedFallback: string
  /** What the reader sees when the action committed. */
  done: string
  /** The lead-in for a schema failure. `invalid` used to render nothing at all: the submit
   *  bounced, the page came back unchanged, and nothing on it said a field was wrong. */
  invalidHint: string
  /** Where to go when the action is refused — a refusal should name a next step, not only
   *  what failed. Optional: some forms have no better place to send anyone than this page. */
  remedy?: { label: string; href: string }
  /** Every refusal sentence the area words, by code (`admin.shared.refused.*`), rendered on
   *  the SERVER (components/admin/form-labels.ts). The banner used to look them up itself with
   *  `useTranslations('admin')`, which shipped `admin.shared.refused` to every browser
   *  (SECURITY-R1 SEC-019, i18n/client-messages.ts CLIENT_SUBTREES). A code with no sentence
   *  reads `refusedFallback`. */
  refused: Readonly<Record<string, string>>
  /** A failure that is not a refusal but is owed its own sentence: `audit_unavailable` — the
   *  act was not made because its record could not be written (SEC-033). */
  errors?: Readonly<Record<string, string>>
  /** A refusal's own next step, by code, ahead of `remedy`: `step_up_required` → "Confirm it's
   *  you" at /account/confirm?next=<this page> (SEC-011); a held session → Account › Security. */
  remedies?: Readonly<Record<string, { label: string; href: string }>>
}

export type AdminAction = (prev: AdminActionState, form: FormData) => Promise<AdminActionState>

/* `children` is a plain `ReactNode`, not a render-prop function taking `state` (an
   earlier draft did that, mirroring components/desk/desk-form.tsx literally — but every
   desk page reaches DeskForm through its OWN small "use client" wrapper, e.g.
   components/desk/friday-editor.tsx, so the function never crosses the server→client
   boundary. This package's pages call AdminForm directly from Server Components, and a
   plain closure is not a value React can pass as a Client Component's prop from server
   code ("Functions are not valid as a child of Client Component" — found by loading the
   live page, not by typecheck or lint). None of this package's call sites need `state`
   inside their fields, so the render-prop was never earning its complexity; dropped. */
export function AdminForm({
  action,
  hidden,
  children,
  labels,
}: {
  action: AdminAction
  hidden?: Readonly<Record<string, string>>
  children: ReactNode
  labels: AdminFormLabels
}) {
  const [state, formAction] = useActionState(action, IDLE)
  const formId = useId()
  /* A SETTLED RESPONSE IS THE END OF ONE INTENT (final gate, 27 Sep 2026). The key was minted
     once per mount, so a form that stays mounted across its own answer — a flag's switch, the
     clock's Advance — replayed its first answer on every later press under Invariant 23: the
     second "Disable" said "Done." and switched nothing. A double press BEFORE the answer still
     shares one key and replays, which is the invariant's point. components/auth/auth-form.tsx
     and components/desk/desk-form.tsx already do this. */
  const [idempotencyKey, setKey] = useState(() => crypto.randomUUID())
  const [lastState, setLastState] = useState(state)
  if (state !== lastState) {
    setLastState(state)
    if (state.status !== 'idle') setKey(crypto.randomUUID())
  }

  return (
    <form action={formAction} id={formId} noValidate className="grid grid-cols-1 gap-3">
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      {hidden ? Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />) : null}
      <Banner state={state} labels={labels} />
      {children}
    </form>
  )
}

/* THE SENTENCE IS THE AREA'S, NOT THE ACTION'S (Wave 1 quiet pass, 24 Sep 2026). A refusal
   used to print the action's raw `detail` as its message — for `permission_denied` and
   `impersonation_refused` that detail is a permission slug (`permissionRefusal`,
   lib/auth/access.ts), elsewhere an English engineering note ("already suspended") on a
   Turkish page. It reads `admin.shared.refused.<code>` — handed in by the page as
   `labels.refused` since SECURITY-R1 (SEC-019), one helper for every admin page
   (components/admin/form-labels.ts) — and a code with no sentence of its own reads
   `refusedFallback`. The detail still reaches the audit row; the code, the rule and the audit
   id sit in <Refusal>'s fold. */
export function Banner({ state, labels }: { state: AdminActionState; labels: AdminFormLabels }) {
  if (state.status === 'refused') return <AdminRefusal code={state.code} auditId={state.ref} labels={labels} />
  if (state.status === 'ok') {
    /* The outcome code ("enabled", "advanced_to_…") is the audit row's word, not the
       reader's: the sentence stays visible and the code sits one step away. */
    return (
      <div className="grid gap-1">
        <p role="status" className="m-0 text-footnote text-foreground">
          {labels.done}
        </p>
        {state.code && (
          <Fold name="result" summary={labels.refusalLabel} className="text-caption text-muted-foreground">
            <code>{state.code}</code>
          </Fold>
        )}
      </div>
    )
  }
  if (state.status === 'invalid') {
    return (
      <div role="alert" className="m-0 text-footnote text-destructive">
        <p className="m-0">{labels.invalidHint}</p>
        <ul className="m-0 mt-1 list-disc pl-5">
          {Object.entries(state.fields).map(([field, message]) => (
            <li key={field}>
              {field} — {message}
            </li>
          ))}
        </ul>
      </div>
    )
  }
  if (state.status === 'error') {
    return (
      <div role="alert" className="grid gap-1">
        <p className="m-0 text-destructive">{labels.errors?.[state.code] ?? labels.fallback}</p>
        {state.ref && (
          <Fold name="reference" summary={labels.refusalLabel} className="text-caption text-muted-foreground">
            <code>{state.ref}</code>
          </Fold>
        )}
      </div>
    )
  }
  return null
}

/* <Refusal> rather than this file's own box: one appearance for a refusal across the whole
   product, and — the reason it was worth swapping — a place for the remedy. It keeps the reason
   CODE reachable from role="alert" with no intervening </div>, which
   e2e/journeys/smoke.spec.ts:55 matches on every route for every refused seat.

   The sentence is the SERVER's (`labels.refused`), never a client lookup (SEC-019), and the
   remedy is the refusal's own when it has one: `step_up_required` sends the reader to confirm
   it's them and back to this page, where they submit again (lib/auth/step-up.ts). */
function AdminRefusal({ code, auditId, labels }: { code: string; auditId?: string; labels: AdminFormLabels }) {
  return (
    <Refusal
      code={code}
      rule={anyRefusalRule(code)}
      message={labels.refused[code]}
      fallback={labels.refusedFallback}
      auditId={auditId}
      action={labels.remedies?.[code] ?? labels.remedy}
      labels={{ label: labels.refusalLabel, rule: labels.refusalRule, audited: labels.refusalAudited }}
    />
  )
}

/* One appearance for "commit this form", from components/app/submit-button.tsx. The four
   copies of this that lived in desk-form / admin-form / provider-form / compliance-form were
   byte-identical and had already started to drift. Re-exported rather than moved so no call
   site in this area changes. */
export { SubmitButton } from '@/components/app/submit-button'
