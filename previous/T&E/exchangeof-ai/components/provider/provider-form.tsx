'use client'
/* <ProviderForm> — the client half of every provider form. Typed directly on P5-E's
   `TransferState` (lib/actions/transfers/state.ts) rather than a re-declared local type: the
   consent/execution forms below submit E's own Server Actions
   (`recordProviderResponseAction`, `recordExecutionAction`, `reportExecutionFailureAction`)
   unchanged, and the carve-out forms submit this package's own actions, which return the
   same shape on purpose (COMMON.md §9's "same four states" convention — mirrors
   `components/auth/auth-form.tsx` (P2) and `components/desk/desk-form.tsx` (P5-B)). Mints
   the client-generated idempotency key (Invariant 23) and renders the refusal/error banner.

   After `ok` the route is refreshed through the router (wave-4 E11). P5-E's transfer actions
   revalidate no provider path, so without the refresh an accepted consent or refusal
   answered `{status:'ok'}` while the server-rendered page kept showing the `sent` request
   and its forms: no funds-collected line, no execution window, no `refused` chip. The key
   is re-minted at the same moment, so a new intent on the same page gets a new key. */
import { useActionState, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useFormStatus } from 'react-dom'

import { Fold } from '@/components/app/fold'
import { Refusal } from '@/components/app/refusal'
import { Button } from '@/components/ui/button'
import { useRouter } from '@/i18n/navigation'
import { IDLE, type TransferState } from '@/lib/actions/transfers/state'
import { PROVIDER_REFUSALS, providerRefusalRule } from './refusals'

type Out = Record<string, string | number | boolean | null>
export type ProviderAction = (prev: TransferState<Out>, form: FormData) => Promise<TransferState<Out>>

/* The four states every form owes its reader (COMMON.md §9), not two.

   This banner rendered `refused`, `error` and `invalid` — never `ok`. A provider signed a
   consent, the router refreshed, the forms disappeared because the slice had moved on, and
   nothing anywhere said "signed". The disappearance WAS the acknowledgement, which is an
   acknowledgement only to someone who already knew what to expect. Pending is
   <SubmitButton>'s (useFormStatus); success is this. */
export type ProviderFormLabels = {
  refusalLabel: string
  refusalRule: string
  refusalAudited: string
  /** The sentence for an unexpected failure — not for a refusal. */
  fallback: string
  /** What a refusal says when the action raised a code but no sentence of its own. */
  refusedFallback: string
  /** The sentence for each refusal code a form here can meet (`providerRefusedSentences()`,
   *  ./refused.ts — built on the server). A code not in it reads `refusedFallback`. */
  refused?: Readonly<Record<string, string>>
  /** What the reader sees when the action committed. */
  done: string
  /** The sentence for a schema failure. It used to borrow `fallback` — "something went wrong
   *  on our side" — for a form the reader can fix themselves. */
  invalidHint: string
  /** Where to go when the action is refused. A refusal that names no next step leaves the
   *  reader re-pressing the same button. */
  remedy?: { label: string; href: string }
  /** A refusal's own next step, by code, ahead of `remedy` (Wave 5, W5-L4; BUILD-SPEC-W3-7 V17):
   *  in the request sheet `step_up_required` reads "Confirm it's you first →" back to the sheet
   *  (components/staff/step-up.ts `withStaffStepUp`). */
  remedies?: Readonly<Record<string, { label: string; href: string }>>
}

export function ProviderForm({
  action,
  hidden,
  children,
  onDone,
  onSubmit,
  labels,
}: {
  action: ProviderAction
  hidden?: Readonly<Record<string, string>>
  /** The form's fields. The second argument is the form's id, for a button drawn OUTSIDE the form
   *  (the sheet's footer, <FooterAct>) that names it with `form=`. */
  children: (state: TransferState<Out>, formId: string) => ReactNode
  onDone?: (state: TransferState<Out>) => ReactNode
  /** A guard before the action runs: a prevented submit sends nothing (the legal act's tick, X1 —
   *  components/market/act-tick.tsx `useActTick().guard`). */
  onSubmit?: (e: FormEvent<HTMLFormElement>) => void
  labels: ProviderFormLabels
}) {
  const [state, formAction] = useActionState(action, IDLE as TransferState<Out>)
  const formId = useId()
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID())
  const router = useRouter()
  const handled = useRef<TransferState<Out> | null>(null)

  /* Rotate on ANY settled response, not just `ok`. It rotated only on success, so an
     account_owner refused `carve_out_cap_pair` — a per-quarter cap without its currency —
     fixed the form, submitted again, and replayed the same refusal under the same key. The
     refresh still belongs to success alone: a refusal changed nothing to re-read. */
  useEffect(() => {
    if (state.status === 'idle' || handled.current === state) return
    handled.current = state
    setIdempotencyKey(crypto.randomUUID())
    if (state.status === 'ok') router.refresh()
  }, [state, router])

  if (state.status === 'ok' && onDone) return <>{onDone(state)}</>

  return (
    <form action={formAction} id={formId} noValidate onSubmit={onSubmit} className="grid grid-cols-1 gap-3">
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      {hidden ? Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />) : null}
      <Banner state={state} labels={labels} />
      {children(state, formId)}
    </form>
  )
}

export function Banner({ state, labels }: { state: TransferState<Out>; labels: ProviderFormLabels }) {
  if (state.status === 'refused') {
    /* <Refusal> rather than this file's own box: one appearance for a refusal across the
       whole product, and — the reason it was worth swapping — a place for the remedy. It
       keeps the reason CODE reachable from role="alert" with no intervening </div>, which
       e2e/journeys/smoke.spec.ts:55 matches on every route for every refused seat.

       The sentence comes from the CODE (SECURITY-R1 hand-off, 25 Sep 2026): the page's map of
       `provider.shared.refused.*` over `transfers.reason.*`, else the page's fallback. Never
       `state.detail` — the operation's note for the audit row, in English whatever the
       locale — and never the code (it stays in the Details fold). `signer_is_proposer` reads
       "A second consent authority has to sign this…". */
    return (
      <Refusal
        code={state.code}
        // This area's own rule where it has one: the core stamps a code it does not
        // catalogue (`signer_is_proposer`) with its generic guard rule.
        rule={Object.hasOwn(PROVIDER_REFUSALS, state.code) ? providerRefusalRule(state.code) : (state.rule ?? providerRefusalRule(state.code))}
        message={labels.refused?.[state.code] ?? labels.refusedFallback}
        auditId={state.ref}
        action={labels.remedies?.[state.code] ?? labels.remedy}
        labels={{ label: labels.refusalLabel, rule: labels.refusalRule, audited: labels.refusalAudited }}
      />
    )
  }
  if (state.status === 'ok') {
    return (
      <p role="status" className="m-0 text-footnote text-foreground">
        {labels.done}
      </p>
    )
  }
  if (state.status === 'error') {
    /* The sentence is the answer; the reference a reader quotes to the desk sits in a closed
       Details fold under it (Wave 1 quiet pass), never as a code on the sentence's line. */
    return (
      <div role="alert" className="grid gap-1">
        <p className="m-0 text-destructive">{labels.fallback}</p>
        {state.ref && (
          <Fold name="reference" summary={labels.refusalLabel} className="text-caption text-muted-foreground">
            <code>{state.ref}</code>
          </Fold>
        )}
      </div>
    )
  }
  if (state.status === 'invalid') {
    return (
      <p role="alert" className="m-0 text-footnote text-destructive">
        {labels.invalidHint}
      </p>
    )
  }
  return null
}

/* THE SHEET'S ACT (Round 4 · Part 1, S31/S31a, 11 Oct 2026). A form on a record sheet keeps its fields
   in the body and draws its submit in the sheet's footer strip (`<SheetFooter>`, a portal into
   `[data-sheet-footer]` — components/app/route-sheet.tsx), so the act is docked: on a phone it is
   never 400 px down the scroll area, on a desktop it sits at the right under the hairline like
   every other sheet's. The button names its form with `form=` (the id <ProviderForm> hands its
   children). It is a child of the form in the React tree, so `useFormStatus` still reads that
   form's pending state through the portal. Draw it inside a <SheetFooter> beside any sibling act
   so the strip holds both as its own children (a phone gives each the full width and 44 px). */
export function FooterAct({
  formId,
  label,
  pendingLabel,
  variant = 'default',
  testId,
}: {
  formId: string
  label: string
  pendingLabel: string
  variant?: 'default' | 'outline'
  testId?: string
}) {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" form={formId} variant={variant} disabled={pending} aria-busy={pending} data-testid={testId}>
      {pending ? pendingLabel : label}
    </Button>
  )
}

/* One appearance for "commit this form", from components/app/submit-button.tsx. The four
   copies of this that lived in desk-form / admin-form / provider-form / compliance-form were
   byte-identical and had already started to drift. Re-exported rather than moved so no call
   site in this area changes. */
export { SubmitButton } from '@/components/app/submit-button'
