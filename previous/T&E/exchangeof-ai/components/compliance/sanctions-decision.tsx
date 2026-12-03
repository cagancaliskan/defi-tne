'use client'
/* The dispose-screen form on `/compliance/sanctions` — the analyst's note that closes a
   near-miss or hit ("the log is what an examiner reads", 08 §5).

   A HIT STOPS NOTHING UNTIL SOMEONE SAYS IT IS REAL (SECURITY-R1 SEC-008, fix round verifier 3
   #11). The nightly screen used to halt on its own, and a disposition could only confirm it.
   Now the screen pages an analyst and halts nothing; the disposition of a HIT records its
   `outcome` — `confirmed` or `false_positive` — and only a confirmed match opens the seller
   halt that stops this organisation's payouts (lib/actions/compliance/sanctions.ts). So a hit's
   form asks for the finding, with each choice saying what it does, and the warning above it no
   longer claims a freeze that has not happened. The choice starts on `confirmed`, which is the
   action's own default when nothing is posted: the cautious answer is the one a reader has to
   change on purpose. A near miss or a clear result has no finding to state and posts none. */
import { useState } from 'react'
import { ComplianceForm, SubmitButton, type RefusalLabels } from './compliance-form'
import { disposeScreenAction } from '@/lib/actions/compliance/sanctions'
import { useSheetDone } from './sheet-done'

type Labels = RefusalLabels & {
  dispose: string; submitting: string; note: string; hitWarning: string
  /** "Recorded. Nothing is stopped." — every disposition but a confirmed hit. */
  disposed: string
  /** A confirmed hit: the organisation's payouts are halted. */
  disposedHalted: string
  outcomeLabel: string; outcomeConfirmed: string; outcomeFalsePositive: string
}

const OUTCOMES = ['confirmed', 'false_positive'] as const

export function DisposeScreenForm({ screenId, result, labels, doneHref }: { screenId: string; result: 'clear' | 'near_miss' | 'hit'; labels: Labels; doneHref?: string }) {
  const [done, setDone] = useState<string | null>(null)
  const sheetDone = useSheetDone(doneHref)
  if (done) return <p className="m-0 text-foreground">{done === 'sanctions_hit_frozen' ? labels.disposedHalted : labels.disposed}</p>
  const words = { confirmed: labels.outcomeConfirmed, false_positive: labels.outcomeFalsePositive } as const
  return (
    <ComplianceForm action={disposeScreenAction} hidden={{ screenId }} onDone={(s) => { const code = s.status === 'ok' ? (s.code ?? 'sanctions_disposed') : 'sanctions_disposed'; if (!sheetDone(code === 'sanctions_hit_frozen' ? 'disposed_halted' : 'disposed')) setDone(code) }} labels={labels}>
      {() => (
        <div className="grid max-w-md gap-2">
          {result === 'hit' && (
            <>
              <p className="m-0 text-caption text-foreground">{labels.hitWarning}</p>
              <fieldset className="m-0 grid gap-1.5 border-0 p-0" data-outcome>
                <legend className="mb-1 p-0 text-caption text-muted-foreground">{labels.outcomeLabel}</legend>
                {OUTCOMES.map((o) => (
                  <label key={o} className="flex items-start gap-2 text-footnote text-foreground">
                    <input type="radio" name="outcome" value={o} defaultChecked={o === 'confirmed'} className="mt-[3px] size-4 shrink-0 accent-primary" />
                    <span>{words[o]}</span>
                  </label>
                ))}
              </fieldset>
            </>
          )}
          <label className="grid grid-cols-1 gap-1 text-caption text-muted-foreground">
            {labels.note}
            <textarea name="disposition" required rows={2} className="r w-full border border-border bg-background px-2 py-1.5 text-caption" />
          </label>
          <SubmitButton label={labels.dispose} pendingLabel={labels.submitting} />
        </div>
      )}
    </ComplianceForm>
  )
}
