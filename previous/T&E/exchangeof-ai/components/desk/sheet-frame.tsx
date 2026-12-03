/* The frame every Wave 6 desk sheet shares, and the labels every form in one takes (W6-L1, 26 Sep
   2026; w6-staff-merges.md §6; BUILD-SPEC-W3-7 V10, V17).

   · <DeskSheetFrame> is <RouteSheet> with the house close label and, for a record sheet over a list,
     the stepper: Previous and Next as WORDS in the title row (V10 — DESIGN-DIRECTION §2.8 allows
     four icon-only controls, and ‹ › are not among them), J / K on the keyboard.
   · `sheetFormLabels()` is the desk's form labels with the staff step-up wording (V17): a sheet
     form refused `step_up_required` reads "Confirm it's you first →", linking to
     `/account/confirm?next=` this sheet's own address (<DeskForm>'s StepUpRefusal reads the path
     AND the query, so the reader comes back with the sheet open). */
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { RouteSheet } from '@/components/app/route-sheet'
import { deskFormLabels } from '@/components/desk/table-labels'
import { SheetStepper } from '@/components/staff/sheet-stepper'
import type { Locale } from '@/i18n/routing'
import type { AppSession } from '@/lib/auth/session'

/* WAVE 6 (W6-L1, 26 Sep 2026; w6-staff-merges.md §6.2–§6.5). The sheets over the merged desk pages —
   a deal, a lead, a provider over Deals and Providers; a new person, a new rate, this week's
   numbers and a renewal over Providers, Rates and Reports. Same contract as the transfer sheet: the
   page gates on the whole href (the sheet's own read rule included, `QUERY_READ`), reads the URL,
   and hands these in; a sheet never opens a session and never reads the URL itself. */
export type DeskPageSheetProps = {
  session: AppSession
  locale: Locale
  /** `?id=` — the record, for a record sheet; null for a form sheet. */
  id: string | null
  /** The page without the sheet (its view and page number kept). */
  closeHref: string
  /** This sheet's own address. */
  selfHref: string
  /** `?done=1` — the sheet's write just went through. */
  done: boolean
  /** Previous / Next through the page's rows (V10), or null over a form sheet. */
  stepper: { prev: string | null; next: string | null } | null
}

export async function DeskSheetFrame({
  p,
  kind,
  title,
  status,
  description,
  footerSlot = false,
  children,
}: {
  p: DeskPageSheetProps
  kind: string
  /** The record's NAME alone (Round 4 · polish §1.9): its chip goes in `status`. */
  title: ReactNode
  /** The line under the title: the record's one chip and its stamp, muted. */
  status?: ReactNode
  /** One sentence for the dialog's name; kept off the screen (a sheet has no intro line). */
  description: string
  footerSlot?: boolean
  children: ReactNode
}) {
  const c = await getTranslations('common')
  const stepper =
    p.stepper && (p.stepper.prev !== null || p.stepper.next !== null) ? (
      <SheetStepper
        prevHref={p.stepper.prev}
        nextHref={p.stepper.next}
        labels={{ group: c('staff.stepper.label'), previous: c('staff.stepper.previous'), next: c('staff.stepper.next') }}
      />
    ) : undefined
  return (
    <RouteSheet
      kind={kind}
      id={p.id ?? ''}
      closeHref={p.closeHref}
      title={title}
      status={status}
      description={description}
      descriptionHidden
      closeLabel={c('sheet.close')}
      stepper={stepper}
      footerSlot={footerSlot}
    >
      {children}
    </RouteSheet>
  )
}

/** The desk's form labels, with the staff wording for a step-up refusal (V17). */
export async function sheetFormLabels(): Promise<Awaited<ReturnType<typeof deskFormLabels>>> {
  const [base, c] = await Promise.all([deskFormLabels(), getTranslations('common')])
  return { ...base, stepUp: c('staff.fourEyes.stepUpFirst') }
}
