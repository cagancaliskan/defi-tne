'use client'
/* The three KYB decision forms on `/compliance/kyb/[orgId]` — Approve (grants a tier, the
   T2 bank-in-own-name/jurisdiction rule enforced by the 0009 DB trigger), Defer (records
   conditions, leaves the check open), Reject (fails the check with a reason).

   THE BANK FACTS ARE READ, NOT TYPED (SECURITY-R1 SEC-041). Approve used to carry a "bank
   account in own name" tick and a bank-jurisdiction box, and the T2 trigger checked what the
   APPROVER typed — one person could grant T2, where money moves, to an organisation that never
   said it banks in its own name. The action now reads the applicant's own statement
   (lib/actions/compliance/kyb.ts) and ignores anything posted, so the form shows those facts
   read-only, under one sentence saying where they came from, and posts neither. */
import { useState } from 'react'
import { ComplianceForm, SubmitButton, type RefusalLabels } from './compliance-form'
import { useSheetDone } from './sheet-done'
import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { decideKybAction } from '@/lib/actions/compliance/kyb'

/** J41 (W2-L7): who can sell or buy for this company by a grant, and the one tick confirming the
 *  signing-authority evidence names them — shown only when a T1+ clear needs it (a holder the
 *  registry did not name at admission). Names and basis in words; never an email or a role. */
export type AuthorityCheck = {
  heading: string
  holders: { name: string; basis: string }[]
  confirm: string
  /** SECURITY-R2 SEC2-030 (hand-off H-6): `kybOrgDetail(...).authority.digest` — the fingerprint of
   *  the holders listed above, posted with the tick. A clear whose holders changed after the file
   *  was opened is refused `authority_changed`, never ticked for people nobody was shown. */
  digest: string
}

type Labels = RefusalLabels & {
  approve: string; defer: string; reject: string; submitting: string
  tierGranted: string; bankOwnName: string; bankJurisdiction: string; bankFactsFromApplicant: string; conditions: string; reason: string
  approved: string; deferred: string; rejected: string
  /* 09 §6(d) — a KYB decision is made once. Reject failed the check outright, in one click,
     with nothing on the page about what that costs the applicant. */
  cancel: string; rejectConfirmTitle: string; rejectConfirmConsequence: string
}

const field = 'r w-full border border-border bg-background px-2 py-1.5 text-caption'
const KYB_TIERS = ['T0', 'T1', 'T2', 'T3'] as const

/** The applicant's own bank statement for this check, already in words ("yes", "DE", "—"). */
export type BankFacts = { ownName: string; jurisdiction: string }

export function ApproveKybForm({
  kybCheckId,
  tenantId,
  bankFacts,
  labels,
  authority,
  doneHref,
}: {
  kybCheckId: string
  tenantId: string
  bankFacts: BankFacts
  labels: Labels
  authority?: AuthorityCheck | null
  doneHref?: string
}) {
  const [done, setDone] = useState(false)
  const sheetDone = useSheetDone(doneHref)
  if (done) return <p className="m-0 text-foreground">{labels.approved}</p>
  return (
    <ComplianceForm action={decideKybAction} hidden={{ kybCheckId, tenantId, decision: 'approve' }} onDone={() => { if (!sheetDone('kyb_approved')) setDone(true) }} labels={labels}>
      {() => (
        <div className="grid max-w-sm gap-2">
          <label className="grid grid-cols-1 gap-1 text-caption text-muted-foreground">
            {labels.tierGranted}
            <select name="tierGranted" required className={field} defaultValue="T1">
              {KYB_TIERS.map((tier) => <option key={tier} value={tier}>{tier}</option>)}
            </select>
          </label>
          <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-caption" data-bank-facts>
            <dt className="text-muted-foreground">{labels.bankOwnName}</dt>
            <dd className="m-0 text-foreground">{bankFacts.ownName}</dd>
            <dt className="text-muted-foreground">{labels.bankJurisdiction}</dt>
            <dd className="m-0 text-foreground">{bankFacts.jurisdiction}</dd>
          </dl>
          <p className="m-0 text-caption text-muted-foreground">{labels.bankFactsFromApplicant}</p>
          {authority && authority.holders.length > 0 ? (
            <div className="grid gap-2" data-authority-check="">
              <p className="m-0 text-caption text-muted-foreground">{authority.heading}</p>
              <ul className="m-0 grid gap-1 p-0 text-caption">
                {authority.holders.map((h) => (
                  <li key={`${h.name}:${h.basis}`} className="list-none text-foreground">
                    {h.name} · <span className="text-muted-foreground">{h.basis}</span>
                  </li>
                ))}
              </ul>
              <input type="hidden" name="authorityDigest" value={authority.digest} />
              {/* The stock Checkbox, never pre-ticked; the action refuses a clear without it. */}
              <div className="flex items-start gap-2">
                <Checkbox id={`authority-${kybCheckId}`} name="authorityConfirmed" value="on" className="mt-0.5" />
                <Label htmlFor={`authority-${kybCheckId}`} className="text-caption font-normal">
                  {authority.confirm}
                </Label>
              </div>
            </div>
          ) : null}
          <SubmitButton label={labels.approve} pendingLabel={labels.submitting} />
        </div>
      )}
    </ComplianceForm>
  )
}

export function DeferKybForm({ kybCheckId, tenantId, labels, doneHref }: { kybCheckId: string; tenantId: string; labels: Labels; doneHref?: string }) {
  const [done, setDone] = useState(false)
  const sheetDone = useSheetDone(doneHref)
  if (done) return <p className="m-0 text-muted-foreground">{labels.deferred}</p>
  return (
    <ComplianceForm action={decideKybAction} hidden={{ kybCheckId, tenantId, decision: 'defer' }} onDone={() => { if (!sheetDone('kyb_deferred')) setDone(true) }} labels={labels}>
      {() => (
        <div className="grid max-w-sm gap-2">
          <label className="grid grid-cols-1 gap-1 text-caption text-muted-foreground">{labels.conditions}<textarea name="note" rows={2} className={field} /></label>
          {/* OUTLINE: the sheet's one filled act is Approve (S27b, Round 4 · Part 1). */}
          <SubmitButton label={labels.defer} pendingLabel={labels.submitting} variant="outline" />
        </div>
      )}
    </ComplianceForm>
  )
}

export function RejectKybForm({ kybCheckId, tenantId, labels, doneHref }: { kybCheckId: string; tenantId: string; labels: Labels; doneHref?: string }) {
  const [done, setDone] = useState(false)
  const sheetDone = useSheetDone(doneHref)
  if (done) return <p className="m-0 text-destructive">{labels.rejected}</p>
  return (
    <ComplianceForm action={decideKybAction} hidden={{ kybCheckId, tenantId, decision: 'reject' }} onDone={() => { if (!sheetDone('kyb_rejected')) setDone(true) }} labels={labels}>
      {() => (
        <div className="grid max-w-sm gap-2">
          <label className="grid grid-cols-1 gap-1 text-caption text-muted-foreground">{labels.reason}<textarea name="note" required rows={2} className={field} /></label>
          <ConfirmSubmit labels={{ title: labels.rejectConfirmTitle, consequence: labels.rejectConfirmConsequence, trigger: labels.reject, cancel: labels.cancel }}>
            <SubmitButton label={labels.reject} pendingLabel={labels.submitting} />
          </ConfirmSubmit>
        </div>
      )}
    </ComplianceForm>
  )
}
