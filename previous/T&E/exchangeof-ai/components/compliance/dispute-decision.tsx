'use client'
/* "Dispute settled: won | lost" (Round 4 · Part 3 · Stage A, the SEAMS lane, item 8; founder F8 pending — the manual
   path only). The processor closed a payer's dispute; the officer records how, read off the processor's dashboard.
   Two submits, each its own outcome, each behind <ConfirmSubmit> because it decides whether the payout goes: "Won"
   releases the payout's hold, "Lost" keeps it (the payer's bank took the money back) and pages the desk. Stock
   buttons through the shared submit; no coloured edge, no marker line. */
import { useState } from 'react'

import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { settleDisputeAction } from '@/lib/actions/compliance/dispute'
import { ComplianceForm, SubmitButton, type RefusalLabels } from './compliance-form'
import { useSheetDone } from './sheet-done'

type Labels = RefusalLabels & {
  won: string; lost: string; submitting: string; cancel: string
  wonTitle: string; wonConsequence: string; lostTitle: string; lostConsequence: string
  settledWon: string; settledLost: string
}

export function SettleDisputeForm({ sliceId, labels, doneHref }: { sliceId: string; labels: Labels; doneHref?: string }) {
  const [done, setDone] = useState<'won' | 'lost' | null>(null)
  const sheetDone = useSheetDone(doneHref)
  if (done) return <p role="status" className="m-0 text-foreground" data-dispute-settled={done}>{done === 'won' ? labels.settledWon : labels.settledLost}</p>
  return (
    <div className="flex flex-wrap items-center gap-2" data-dispute-settle="">
      {(['won', 'lost'] as const).map((outcome) => (
        <ComplianceForm
          key={outcome}
          action={settleDisputeAction}
          hidden={{ sliceId, outcome }}
          onDone={() => { if (!sheetDone(`dispute_${outcome}`)) setDone(outcome) }}
          labels={labels}
        >
          {() => (
            <ConfirmSubmit
              labels={{
                title: outcome === 'won' ? labels.wonTitle : labels.lostTitle,
                consequence: outcome === 'won' ? labels.wonConsequence : labels.lostConsequence,
                trigger: outcome === 'won' ? labels.won : labels.lost,
                cancel: labels.cancel,
              }}
            >
              <SubmitButton label={outcome === 'won' ? labels.won : labels.lost} pendingLabel={labels.submitting} />
            </ConfirmSubmit>
          )}
        </ComplianceForm>
      ))}
    </div>
  )
}
