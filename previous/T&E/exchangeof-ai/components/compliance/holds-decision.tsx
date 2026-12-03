'use client'
/* Amber hold forms — Release (requires the seller's signed distress attestation) or Reject
   (08 §2.4/§2.5).

   NO "RECORD WHY THE PRICE IS LOW" FORM ANY MORE (SECURITY-R1 SEC-052). An officer could type
   the distress attestation on the seller's behalf and then release the hold on it — one person
   writing both the justification and the decision it justifies. The attestation is the
   seller's own, signed in the listing wizard on their own listing (0906's trigger), and the
   staff action now only refuses (`attestation_from_seller`). So a hold with no attestation
   offers Reject and a sentence saying the release waits on the seller. */
import { useState } from 'react'
import { ComplianceForm, SubmitButton, type RefusalLabels } from './compliance-form'
import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { decideHoldAction } from '@/lib/actions/compliance/holds'
import { useSheetDone } from './sheet-done'

type Labels = RefusalLabels & {
  release: string; reject: string; submitting: string; released: string; rejected: string
  /* Rejecting an amber hold takes the listing off the venue; the review closes and the
     outcome is written once. It was a bare button beside Release, the same size and shape. */
  cancel: string; rejectConfirmTitle: string; rejectConfirmConsequence: string
  /* 08 §2.4/§2.5 — Release is refused outright without a signed distress attestation
     (`distress_attestation_required`). The page has always known whether one is on file and
     offered the button anyway, so the officer learned the rule by being refused. */
  releaseNeedsAttestation: string
}

export function DecideHoldForm({ reviewId, listingId, attested, labels, doneHref }: { reviewId: string; listingId: string; attested: boolean; labels: Labels; doneHref?: string }) {
  const [done, setDone] = useState<'release' | 'reject' | null>(null)
  const sheetDone = useSheetDone(doneHref)
  if (done === 'release') return <p className="m-0 text-foreground">{labels.released}</p>
  if (done === 'reject') return <p className="m-0 text-destructive">{labels.rejected}</p>
  return (
    <div className="flex flex-wrap items-center gap-2">
      {attested ? (
        <ComplianceForm action={decideHoldAction} hidden={{ reviewId, listingId, decision: 'release' }} onDone={() => { if (!sheetDone('released')) setDone('release') }} labels={labels}>
          {() => <SubmitButton label={labels.release} pendingLabel={labels.submitting} />}
        </ComplianceForm>
      ) : (
        <p className="m-0 max-w-[48ch] text-footnote text-muted-foreground">{labels.releaseNeedsAttestation}</p>
      )}
      <ComplianceForm action={decideHoldAction} hidden={{ reviewId, listingId, decision: 'reject' }} onDone={() => { if (!sheetDone('hold_rejected')) setDone('reject') }} labels={labels}>
        {() => (
          <ConfirmSubmit labels={{ title: labels.rejectConfirmTitle, consequence: labels.rejectConfirmConsequence, trigger: labels.reject, cancel: labels.cancel }}>
            <SubmitButton label={labels.reject} pendingLabel={labels.submitting} />
          </ConfirmSubmit>
        )}
      </ComplianceForm>
    </div>
  )
}
