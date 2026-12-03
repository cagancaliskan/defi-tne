'use client'
/* The three lead-row actions. The note box was the widest control on the board and had no
   accessible name at all — a screen reader read "edit text" and nothing else — so it takes
   the column's own label now. */
import { addLeadNoteAction, introduceLeadToMatchingAction, openDealFromLeadAction } from '@/lib/actions/desk/leads'
import { fieldValue } from './action-state'
import { DeskForm, SubmitButton, type DeskFormLabels } from './desk-form'

type L = DeskFormLabels & { submitting: string }

export function LeadNoteForm({ leadId, defaultNote, labels }: { leadId: string; defaultNote: string | null; labels: L & { addNote: string; note: string } }) {
  return (
    <DeskForm action={addLeadNoteAction} hidden={{ leadId }} labels={labels}>
      {(state) => (
        /* The input gives way, the button does not (24 Sep 2026, Wave 0 T21). In the 30ch
           note cell a `flex-1` input without `min-w-0` kept its intrinsic width, so the row
           overflowed the cell and the next column's button covered this one until "Add note"
           read "Add nc". The stock Button is already `shrink-0`; only the input had to yield. */
        <span className="flex items-center gap-2">
          <input
            name="note"
            defaultValue={fieldValue(state, 'note') ?? defaultNote ?? ''}
            required
            aria-label={labels.note}
            className="r min-w-0 flex-1 border border-border bg-background px-2 py-1 text-caption transition-colors hover:border-border"
          />
          <SubmitButton label={labels.addNote} pendingLabel={labels.submitting} size="sm" />
        </span>
      )}
    </DeskForm>
  )
}

export function OpenDealButton({ leadId, labels, locale }: { leadId: string; labels: L & { openDeal: string }; /** The action redirects in this locale. */ locale?: string }) {
  return (
    <DeskForm action={openDealFromLeadAction} hidden={locale ? { leadId, locale } : { leadId }} labels={labels}>
      {() => <SubmitButton label={labels.openDeal} pendingLabel={labels.submitting} size="sm" />}
    </DeskForm>
  )
}

export function IntroduceButton({ leadId, listingId, labels }: { leadId: string; listingId: string; labels: L & { introduce: string } }) {
  return (
    <DeskForm action={introduceLeadToMatchingAction} hidden={{ leadId, listingId }} labels={labels}>
      {() => <SubmitButton label={labels.introduce} pendingLabel={labels.submitting} size="sm" />}
    </DeskForm>
  )
}

/** The buyer lead sheet's one action (Wave 6, W6-L1; w6-staff-merges.md §6.2): pick a listing on
 *  offer and suggest this buyer for it — the old row button `IntroduceButton`, now a choice. The
 *  action takes the desk to that listing's match step. */
export function SuggestLeadForm({
  leadId,
  locale,
  offers,
  labels,
}: {
  leadId: string
  locale: string
  /** The listings on offer, in words: "{seller} · {instrument}". */
  offers: { id: string; label: string }[]
  labels: L & { suggest: string; offer: string }
}) {
  return (
    <DeskForm action={introduceLeadToMatchingAction} hidden={{ leadId, locale }} labels={labels}>
      {(state) => (
        <span className="flex flex-wrap items-center gap-2">
          <select
            name="listingId"
            required
            defaultValue={fieldValue(state, 'listingId')}
            aria-label={labels.offer}
            className="r h-8 max-w-full border border-border bg-background px-2 text-footnote transition-colors hover:border-border"
          >
            {offers.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
          <SubmitButton label={labels.suggest} pendingLabel={labels.submitting} size="sm" />
        </span>
      )}
    </DeskForm>
  )
}
