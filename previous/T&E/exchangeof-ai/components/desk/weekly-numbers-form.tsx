'use client'
/* <WeeklyNumbersForm> — Reports › Weekly review › "Update this week's numbers": the four hand-entered
   figures of this week in one form with one Save (Wave 6, W6-L1, 26 Sep 2026; w6-staff-merges.md
   §6.5). It replaces the four Edit buttons that sat in four number boxes.

   ONE SAVE, FOUR WRITES. The desk records a figure one at a time (`saveManualMetricAction`: one
   code, one reading, its own audit row `desk.friday.manual_metric_saved` and its own idempotency
   key — lib/actions/desk/friday.ts, security round 2's file). Save sends one write per figure the
   reader changed, in order, and stops at the first that does not go through: that refusal is told
   in the house banner (<Banner>, a step-up refusal with its way to "Confirm it's you first"), and
   the boxes keep what was typed. When every write went through, the sheet's own address is
   replaced with `done=1`, so the server draws "Saved at {time}" from the rows it just stored — the
   time is the record's, never a clock read here (rule 4).

   Each box is named by the words of its row in the review, and holds a whole count. */
import { useState, useTransition, type FormEvent } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useRouter } from '@/i18n/navigation'
import { saveManualMetricAction } from '@/lib/actions/desk/friday'
import type { ManualMetricCode } from '@/lib/queries/desk/friday'
import { IDLE, type DeskActionState } from './action-state'
import { Banner, type DeskFormLabels } from './desk-form'

export type WeeklyNumberField = { code: ManualMetricCode; label: string; current: string | null }

export function WeeklyNumbersForm({
  fields,
  labels,
  doneHref,
}: {
  fields: WeeklyNumberField[]
  labels: DeskFormLabels & { save: string; submitting: string }
  /** This sheet's address with `done=1`. */
  doneHref: string
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [state, setState] = useState<DeskActionState>(IDLE)
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((f) => [f.code, f.current ?? ''])))

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    start(async () => {
      for (const f of fields) {
        const reading = values[f.code] ?? ''
        if (reading === (f.current ?? '') || reading === '') continue
        const form = new FormData()
        form.set('code', f.code)
        form.set('reading', reading)
        form.set('idempotencyKey', crypto.randomUUID())
        const result = await saveManualMetricAction(IDLE, form)
        if (result.status !== 'ok') {
          setState(result)
          return
        }
      }
      setState(IDLE)
      router.replace(doneHref, { scroll: false })
    })
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4" data-weekly-numbers="">
      <Banner state={state} labels={labels} />
      {fields.map((f) => {
        const id = `weekly-${f.code}`
        return (
          <div key={f.code} className="grid max-w-sm gap-1.5">
            <Label htmlFor={id}>{f.label}</Label>
            <Input
              id={id}
              name={f.code}
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              value={values[f.code] ?? ''}
              onChange={(e) => setValues((v) => ({ ...v, [f.code]: e.target.value }))}
              className="tabular-nums"
            />
          </div>
        )
      })}
      <div>
        <Button type="submit" disabled={pending} aria-busy={pending || undefined}>
          {pending ? labels.submitting : labels.save}
        </Button>
      </div>
    </form>
  )
}
