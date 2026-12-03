/* <FourEyesReview> — X2, maker–checker: "check the change, then approve and apply" (Wave 5, W5-L1,
   26 Sep 2026; w5-staff-lists.md §3.4, BUILD-SPEC-W3-7 V17).

     checker     What        Payout account
                 Was         Garanti BBVA ···· 4411
                 Now         Akbank ···· 0937
                 Asked by    Leyla Kurtuluş
                 Asked on    25 Sep 2026 14:02 UTC
                 Why         The company changed banks.
                 You confirm it's you before this applies.                        (13 muted)
                                                   [ Return… ]  [██ Approve and apply ██]
     requester   the same summary, then one sentence naming who can approve:
                 "You asked for this. İpek Doğan or Leyla Kurtuluş can approve it." — no button
     excluded    (a revenue owner the rule excludes) "İpek Doğan or Leyla Kurtuluş can approve it."

   · The summary is the installed `KeyValueList` (21st #25162), bordered. Was and Now are TWO
     ROWS with their own labels — never a strikethrough, never an arrow inside one cell. Its rows
     come from the area, labelled with `common.staff.fourEyes.*`.
   · THE FORMS ARE SLOTS. Each area posts to its own actions through its own form wrapper
     (components/compliance/compliance-form.tsx, components/index/action-form.tsx), so this owns
     the layout and the words and never an action: `returnForm` is the outline Return… (a
     controlled `ConfirmSubmit` with a required reason; null when the kind has no return path)
     and `approveForm` the one filled Approve and apply behind "Apply this change?". Right
     aligned, 8px apart, Return first.
   · STEP-UP (V17). Every approve and apply asks for the password again. The one muted line says
     so before the press; the refusal after it — "Confirm it's you first →", back to THIS SHEET —
     is the form's, built with components/staff/step-up.ts (`staffStepUp` / `withStaffStepUp`,
     `useStaffStepUpHref` in a client form).
   · The requester's and the excluded viewer's sentence IS the sheet's next-step sentence
     (`data-sheet-next`, the W7 marker): it names who acts. A sheet that draws this for them
     draws no second one. The names come from `approversFor` (the requester and any revenue
     owner already removed), joined with "or" in the reader's language (`listOf`, disjunction).

   Hand-composed, and why: the catalog search "approval review before after old new values maker
   checker summary list approve" (A5 §12, 26 Sep 2026) returned AI-agent approval cards (#23595,
   #23792, #26580, #12387, #12374) and a marketing before/after with strikethroughs (#26826).
   This is the installed `KeyValueList` and two slots. Server component. */
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { KeyValueList, type KeyValueItem } from '@/components/app/key-value-list'
import type { Locale } from '@/i18n/routing'
import { listOf } from '@/lib/fmt/list'

export type FourEyesViewer = 'checker' | 'requester' | 'excluded'

export type FourEyesReviewProps = {
  locale: Locale
  /** What · Was · Now · Asked by · Asked on · Why, labelled with `common.staff.fourEyes.*`. */
  summary: KeyValueItem[]
  viewer: FourEyesViewer
  /** Who can approve (`approversFor`, minus the requester and any revenue owner); [] = nobody. */
  approvers: readonly string[]
  /** Checker only: the area's Return… form; null when the kind has no return path. */
  returnForm?: ReactNode | null
  /** Checker only: the area's Approve and apply form. */
  approveForm?: ReactNode | null
  /** A muted fact under the summary ("The first payout to the new account is held for 24 hours."). */
  note?: ReactNode
}

/** Who can approve, as the sentence the reader sees: the requester is told it is theirs. */
export function approversSentence(t: (key: string, values?: Record<string, string>) => string, locale: Locale, viewer: FourEyesViewer, approvers: readonly string[]): string {
  if (approvers.length === 0) return t('staff.fourEyes.nobody')
  const names = listOf(approvers, locale, 'disjunction')
  return viewer === 'requester' ? t('staff.fourEyes.yours', { names }) : t('staff.fourEyes.others', { names })
}

export async function FourEyesReview({ locale, summary, viewer, approvers, returnForm = null, approveForm = null, note }: FourEyesReviewProps): Promise<ReactNode> {
  const t = await getTranslations('common')
  return (
    <div data-four-eyes={viewer} className="flex flex-col gap-3">
      <KeyValueList items={summary} />
      {note ? <p className="m-0 text-footnote text-muted-foreground">{note}</p> : null}
      {viewer === 'checker' ? (
        <>
          <p className="m-0 text-footnote text-muted-foreground" data-four-eyes-step-up>
            {t('staff.fourEyes.stepUp')}
          </p>
          {returnForm || approveForm ? (
            <div className="flex flex-wrap items-start justify-end gap-2" data-four-eyes-actions>
              {returnForm}
              {approveForm}
            </div>
          ) : null}
        </>
      ) : (
        <p className="m-0 text-body text-foreground" data-sheet-next data-four-eyes-waits>
          {approversSentence(t, locale, viewer, approvers)}
        </p>
      )}
    </div>
  )
}
