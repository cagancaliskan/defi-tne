'use client'
/* The legal act's tick (DESIGN-DIRECTION X1, AM-W2-10; W2-L5): the stock Checkbox, its words,
   and — after an unticked press — the one sentence "Tick the box to sign." at it, in
   destructive INK (no coloured edge: the stock checkbox's own invalid ring is a control's
   edge, §0.11), with focus moved there. The button it guards is never disabled; the form's
   onSubmit is the guard, and a prevented submit sends nothing (React skips a form action whose
   submit event was prevented).

   Its own module, with no Server Action in it, so the forms that use it — the NDA's, the
   pledge's — do not pull each other's actions into a static render. */
import { useId, useState, type FormEvent } from 'react'

import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'

/** The legal act's tick: the stock Checkbox, its words, and — after an unticked press — the
 *  one sentence at it. `useActTick` holds the state, the checkbox's id and the form's guard.
 *  No ref: the guard finds the checkbox by its id, in the event handler. */
export function useActTick() {
  const id = useId()
  const [ticked, setTicked] = useState(false)
  const [missing, setMissing] = useState(false)
  /** The form's onSubmit: an unticked press sends nothing (React skips a form action whose
   *  submit event was prevented) and moves focus to the tick. */
  const guard = (e: FormEvent) => {
    if (ticked) return
    e.preventDefault()
    setMissing(true)
    document.getElementById(id)?.focus()
  }
  const onChange = (v: boolean) => {
    setTicked(v)
    if (v) setMissing(false)
  }
  return { id, ticked, missing, guard, onChange }
}

export function ActTick({
  label,
  tickFirst,
  tick,
  testId,
}: {
  label: string
  /** `common.sign.tickFirst` — "Tick the box to sign." */
  tickFirst: string
  tick: ReturnType<typeof useActTick>
  testId?: string
}) {
  const { id, ticked, missing, onChange } = tick
  const err = `${id}-error`
  return (
    <div className="flex flex-col gap-1" data-act-tick="">
      <div className="flex items-start gap-2">
        <Checkbox
          id={id}
          checked={ticked}
          onCheckedChange={(v) => onChange(v === true)}
          aria-invalid={missing ? true : undefined}
          aria-describedby={missing ? err : undefined}
          className="mt-0.5"
          data-testid={testId}
        />
        <Label htmlFor={id} className="text-footnote font-normal">
          {label}
        </Label>
      </div>
      {missing ? (
        <p id={err} role="alert" className="m-0 ml-6 text-caption text-destructive">
          {tickFirst}
        </p>
      ) : null}
    </div>
  )
}
