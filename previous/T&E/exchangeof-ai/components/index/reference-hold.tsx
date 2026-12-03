'use client'
/* <ReferenceHold> — a reference row's `⋯` on Index › Inputs › Reference set (Wave 6, W6-L4, 26 Sep 2026;
   w6-staff-merges.md §6.16; DESIGN-DIRECTION T2 "Row actions": a rare action goes in the last
   column's `⋯`).

   One item — "Hold…" for a row in the set, "Release" for a held one — and choosing it opens the house
   confirm in place (components/app/confirm-submit.tsx, controlled mode) with the REASON INSIDE IT,
   the shape the pack sheet's "Return…" has (../../app/[locale]/(index)/index/_components/pack-return.tsx).
   It posts the index area's own `holdReferenceAction` unchanged (direction, reference, reason), with
   the index forms' client-minted idempotency key, re-minted on every settled answer. A refusal is
   the shared <Refusal> with the area's sentence; a short reason is an error at its field, never a
   disabled submit. The reason stays in `index.*` — the audit chain records only what happened
   (SECURITY-R1 SEC-018).

   Composed, not installed, and why: 21st.dev searched 26 Sep 2026 ("table row overflow menu action
   opens confirm with reason textarea": #23696, #28277, #365, #26651, #30790, #198, #505, #31838).
   #23696 is the row-⋯ pattern <MoreMenu> already follows — its registry payload ships a second
   primitive set that would overwrite components/ui/dropdown-menu.tsx (rule 16); the confirm dialogs
   are framer-motion or Base UI modals that portal the submit out of its form, and none takes a
   reason. The trigger and the menu are the STOCK dropdown and button; the confirm is the house one. */
import { MoreHorizontal } from 'lucide-react'
import { useActionState, useEffect, useId, useRef, useState } from 'react'

import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { Refusal } from '@/components/app/refusal'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Textarea } from '@/components/ui/textarea'
import { useRouter } from '@/i18n/navigation'
import { holdReferenceAction } from '@/lib/actions/index/reference'
import type { IndexFormLabels } from './action-form'
import { IDLE, type IndexActionState } from './action-state'
import { indexRefusalRule } from './refusals'

export type ReferenceHoldLabels = {
  /** The `⋯` trigger's accessible name — the row's own name ("More for venue print · 12 Sep"). */
  menu: string
  /** "Hold…" (`index.inputs.hold`) or "Release" (`index.reference.release`). */
  item: string
  /** The confirm's question and what happens. */
  title: string
  consequence: string
  /** "Reason" */
  reason: string
  /** The real submit. */
  submit: string
  cancel: string
  form: IndexFormLabels
}

export function ReferenceHold({ referenceId, direction, labels }: { referenceId: string; direction: 'hold' | 'release'; labels: ReferenceHoldLabels }) {
  const [open, setOpen] = useState(false)
  const [state, formAction, pending] = useActionState(holdReferenceAction, IDLE)
  const [key, setKey] = useState(() => crypto.randomUUID())
  const router = useRouter()
  const handled = useRef<IndexActionState | null>(null)
  const reasonId = useId()

  useEffect(() => {
    if (state.status === 'idle' || handled.current === state) return
    handled.current = state
    setKey(crypto.randomUUID())
    // A held row leaves the set: the refreshed table draws it without this `⋯`, so the confirm
    // needs no closing of its own.
    if (state.status === 'ok') router.refresh()
  }, [state, router])

  const reasonError = state.status === 'invalid' ? state.fields.reason : undefined

  return (
    <form action={formAction} noValidate data-index-form={`${direction}-${referenceId}`} className="m-0 flex flex-col items-end gap-2">
      <input type="hidden" name="idempotencyKey" value={key} />
      <input type="hidden" name="referenceId" value={referenceId} />
      <input type="hidden" name="direction" value={direction} />

      {state.status === 'refused' ? (
        <Refusal
          code={state.code}
          rule={indexRefusalRule(state.code)}
          message={labels.form.refusals[state.code]}
          fallback={labels.form.fallback}
          auditId={state.ref}
          labels={labels.form.refusal}
        />
      ) : null}
      {state.status === 'error' ? (
        <p role="alert" className="m-0 text-footnote text-destructive">
          {labels.form.fallback}
        </p>
      ) : null}

      {!open ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={labels.menu} title={labels.menu} data-more-menu="">
              <MoreHorizontal aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-40">
            <DropdownMenuItem onSelect={() => setOpen(true)} data-reference-hold={direction}>
              {labels.item}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
      <ConfirmSubmit labels={{ title: labels.title, consequence: labels.consequence, trigger: labels.item, cancel: labels.cancel }} tone={direction === 'hold' ? 'critical' : 'default'} open={open} onCancel={() => setOpen(false)}>
        <div className="flex basis-full flex-col gap-1 text-left">
          <label htmlFor={reasonId} className="text-footnote font-medium">
            {labels.reason}
          </label>
          <Textarea id={reasonId} name="reason" required rows={2} aria-invalid={reasonError ? true : undefined} aria-describedby={reasonError ? `${reasonId}-error` : undefined} />
          {reasonError ? (
            <p id={`${reasonId}-error`} role="alert" className="m-0 text-caption text-destructive">
              {reasonError}
            </p>
          ) : null}
        </div>
        <Button type="submit" size="sm" disabled={pending} aria-busy={pending}>
          {pending ? labels.form.submitting : labels.submit}
        </Button>
      </ConfirmSubmit>
    </form>
  )
}
