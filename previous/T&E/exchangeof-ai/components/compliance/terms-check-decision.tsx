'use client'
/* The two decisions of a terms check (DECISIONS-SPEC D8, J36; W2-L6; DESIGN-DIRECTION X2 — a
   two-person-style check: "Approve and apply" filled, "Return…" outline).

     [ Confirm the terms ]          the one filled button of the sheet
     [ Return… ]                    outline; opens the inline confirm, which asks WHY (one of the
                                    seven closed reasons, a stock Select, required, nothing
                                    preselected) and says what the customer will be told

   COMPOSED, NOT INSTALLED (21st.dev searched 25 Sep 2026: "review queue sheet approve return",
   "document verification review panel confirm or return with reason"). Rejected: #28857 Access
   Request Inbox (framer-motion, type under 12px, bulk approve and supersede — the never list),
   #23595 / #23792 approval cards (an AI agent's multiple choice with a dot pager), #7913
   Confirmation Button (✅/❌ glyphs), #26522 (animated approve/reject icon pair). Built from
   the house <ComplianceForm> and <ConfirmSubmit> and the stock `Select` and `Button` — the
   compositions every compliance decision already uses.

   CONFIRM IS DOCKED (Round 4 · Part 2 · FIX, S27k, 12 Oct 2026). Under every checked term and the
   party, the one filled act ended 14 px below a phone's screen. It is drawn in the sheet's footer
   strip now (<SheetFooter>, naming its form with `form=`), so it never scrolls away; "Return…"
   and its reason stay in the body, outline, under the evidence. Outside a sheet with a footer it
   draws in place, as before.

   AFTER A DECISION the sheet says so in one status line and stays open (X5: it never moves on
   by itself). The action does not revalidate the page, so the line is not replaced by the
   closed request's "no longer open"; closing the sheet navigates to the list, which is read
   again. */
import { useState } from 'react'

import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { SheetFooter } from '@/components/app/route-sheet'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { confirmTermsAction, returnTermsAction } from '@/lib/actions/compliance/terms-check'
import { ComplianceForm, SubmitButton, type RefusalLabels } from './compliance-form'
import { useSheetDone } from './sheet-done'

export type TermsDecisionLabels = RefusalLabels & {
  confirm: string
  return: string
  returnTitle: string
  returnConsequence: string
  returnSubmit: string
  cancel: string
  reason: string
  /** The seven closed reasons, in order, each in words. */
  reasons: readonly { value: string; label: string }[]
  submitting: string
  confirmed: string
  returned: string
}

export function TermsCheckDecision({ requestId, labels, doneHref }: { requestId: string; labels: TermsDecisionLabels; doneHref?: string }) {
  const [done, setDone] = useState<'confirmed' | 'returned' | null>(null)
  const sheetDone = useSheetDone(doneHref)
  if (done) {
    return (
      <p role="status" className="m-0 text-body" data-terms-decided={done}>
        {labels[done]}
      </p>
    )
  }
  return (
    <div className="grid gap-3" data-terms-decision>
      <ComplianceForm action={confirmTermsAction} hidden={{ requestId }} onDone={() => { if (!sheetDone('confirmed')) setDone('confirmed') }} labels={labels}>
        {(_state, formId) => (
          <SheetFooter>
            <SubmitButton label={labels.confirm} pendingLabel={labels.submitting} form={formId} />
          </SheetFooter>
        )}
      </ComplianceForm>
      <ComplianceForm action={returnTermsAction} hidden={{ requestId }} onDone={() => { if (!sheetDone('terms_returned')) setDone('returned') }} labels={labels}>
        {(state) => (
          <ConfirmSubmit tone="default" testId="terms-return" labels={{ title: labels.returnTitle, consequence: labels.returnConsequence, trigger: labels.return, cancel: labels.cancel }}>
            <label className="grid min-w-[16rem] gap-1.5 text-footnote text-muted-foreground">
              {labels.reason}
              <Select name="reason" required>
                <SelectTrigger className="w-full" aria-invalid={state.status === 'invalid' && 'reason' in state.fields ? true : undefined}>
                  <SelectValue placeholder={labels.reason} />
                </SelectTrigger>
                <SelectContent>
                  {labels.reasons.map((r) => (
                    <SelectItem key={r.value} value={r.value}>
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            <SubmitButton label={labels.returnSubmit} pendingLabel={labels.submitting} />
          </ConfirmSubmit>
        )}
      </ComplianceForm>
    </div>
  )
}
