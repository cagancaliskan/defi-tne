'use client'
/* Alert triage (08 §5) and the quarterly tuning-log entry form. */
import { useState } from 'react'
import { ComplianceForm, SubmitButton, type RefusalLabels } from './compliance-form'
import { triageTmAlertAction, tuneTmRuleAction } from '@/lib/actions/compliance/tm'
import { useSheetDone } from './sheet-done'

type Labels = RefusalLabels & {
  triage: string; submitting: string; disposition: string; falsePositive: string; caseRef: string; triaged: string
  rule: string; before: string; after: string; rationale: string; tune: string; tuned: string
}

const field = 'r w-full border border-border bg-background px-2 py-1.5 text-caption'

export function TriageForm({ alertId, labels, doneHref }: { alertId: string; labels: Labels; doneHref?: string }) {
  const [done, setDone] = useState(false)
  const sheetDone = useSheetDone(doneHref)
  if (done) return <p className="m-0 text-foreground">{labels.triaged}</p>
  return (
    <ComplianceForm action={triageTmAlertAction} hidden={{ alertId }} onDone={() => { if (!sheetDone('triaged')) setDone(true) }} labels={labels}>
      {() => (
        <div className="grid max-w-md gap-2">
          <label className="grid grid-cols-1 gap-1 text-caption text-muted-foreground">{labels.disposition}<textarea name="disposition" required rows={2} className={field} /></label>
          <label className="flex min-h-[24px] items-center gap-2 py-1 text-caption text-muted-foreground"><input type="checkbox" name="falsePositive" value="true" className="size-4 shrink-0 accent-primary" /> {labels.falsePositive}</label>
          <label className="grid grid-cols-1 gap-1 text-caption text-muted-foreground">{labels.caseRef}<input name="caseRef" className={field} /></label>
          <SubmitButton label={labels.triage} pendingLabel={labels.submitting} />
        </div>
      )}
    </ComplianceForm>
  )
}

const TM_RULES = ['TM1', 'TM2', 'TM3', 'TM4', 'TM5', 'TM6', 'TM7', 'TM8', 'TM9', 'TM10'] as const

/* THE TUNING FORM IN A SHEET (Wave 6, W6-L2, 26 Sep 2026; w6-staff-merges.md §6.7). Records › Rule
   changes opens it as `?sheet=rule-change`. There it takes `rules` — each rule's value with its
   words ("structuring"), because a code alone is not a word — and a `doneHref`: the Rule changes
   view, which the form replaces the address with (`…&done=tuned`) once the entry is recorded, so
   the sheet closes onto the log with the new row first and one status line. Without either (the
   tuning-log page until W6-R retires it) it renders exactly as before: the codes, and its own
   notice in place. */
export function TuneRuleForm({ labels, rules, doneHref }: { labels: Labels; rules?: readonly { value: string; label: string }[]; doneHref?: string }) {
  const [done, setDone] = useState(false)
  const sheetDone = useSheetDone(doneHref)
  if (done) return <p className="m-0 text-foreground">{labels.tuned}</p>
  const options = rules ?? TM_RULES.map((r) => ({ value: r, label: r }))
  return (
    <ComplianceForm action={tuneTmRuleAction} onDone={() => { if (!sheetDone('tuned')) setDone(true); return null }} labels={labels}>
      {() => (
        <div className="grid max-w-lg gap-2">
          <label className="grid grid-cols-1 gap-1 text-caption text-muted-foreground">
            {labels.rule}
            <select name="rule" required className={field} defaultValue="TM1">
              {options.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </label>
          <label className="grid grid-cols-1 gap-1 text-caption text-muted-foreground">{labels.before}<textarea name="before" required rows={2} className={field} /></label>
          <label className="grid grid-cols-1 gap-1 text-caption text-muted-foreground">{labels.after}<textarea name="after" required rows={2} className={field} /></label>
          <label className="grid grid-cols-1 gap-1 text-caption text-muted-foreground">{labels.rationale}<textarea name="rationale" required rows={2} className={field} /></label>
          <SubmitButton label={labels.tune} pendingLabel={labels.submitting} />
        </div>
      )}
    </ComplianceForm>
  )
}
