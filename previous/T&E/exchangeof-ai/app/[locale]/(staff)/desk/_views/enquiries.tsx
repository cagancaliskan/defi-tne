/* Desk › Deals › Enquiries (Round 3 · Stage 6, lane B; plan Part 5a). "Who wrote to us from /contact,
   and has anyone answered?"

     Received · Name · Company · Wants · Status
     the ones nobody has handled first, newest first; a row opens the enquiry's sheet

   Wants is the sender's own answer to "I want to…" — Buy, Sell, Both, Provider (an AI provider
   enrolling; founder, 10 Oct 2026) or Question. Status is derived (lib/queries/desk/enquiries.ts):
   New, Invited, Handled. The email and the message are the sheet's, not the table's.

   Server component. Opens no session and reads no URL. */
import { getTranslations } from 'next-intl/server'

import { EmptyState } from '@/components/app/empty-state'
import { InlineLink } from '@/components/app/inline-link'
import { DeskTable, type DeskColumn, type DeskRow } from '@/components/desk/desk-table'
import { deskTableLabels } from '@/components/desk/table-labels'
import { pageOf } from '@/components/desk/views'
import { StateChip, type ChipTone } from '@/components/figure/state-chip'
import { Stamp } from '@/components/figure/stamp'
import type { AppSession } from '@/lib/auth/session'
import { clock } from '@/lib/clock'
import { enquiryList, type EnquiryRow, type EnquiryStatus } from '@/lib/queries/desk/enquiries'
import { routes } from '@/lib/routes'

/** A status's group: new needs the desk, invited is under way, handled is done. */
export const ENQUIRY_TONE: Record<EnquiryStatus, ChipTone> = { new: 'action', invited: 'progress', handled: 'done' }

export async function enquiryRows(session: AppSession): Promise<EnquiryRow[]> {
  return enquiryList(session)
}

export async function EnquiriesTable({ rows, here, page, selectedId }: { rows: EnquiryRow[]; here: string; page: number; selectedId: string | null }) {
  const [t, labels] = await Promise.all([getTranslations('desk'), deskTableLabels()])
  if (rows.length === 0) return <EmptyState sentence={t('enquiries.empty')} />
  const { shown, pagination } = pageOf(rows, page, here)
  const columns: DeskColumn[] = [
    { id: 'received', header: t('enquiries.col.received'), width: '14ch' },
    { id: 'name', header: t('enquiries.col.name'), width: '24ch', clip: true },
    { id: 'company', header: t('enquiries.col.company'), width: '24ch', clip: true },
    { id: 'wants', header: t('enquiries.col.wants'), width: '14ch' },
    { id: 'status', header: t('enquiries.col.status'), width: '16ch' },
  ]
  const deskRows: DeskRow[] = shown.map((e) => {
    const href = routes.desk.enquiry(e.id)
    const wants = t(`enquiries.wants.${e.interest}` as never)
    const chip = <StateChip code={e.status} gloss={t(`enquiries.status.${e.status}` as never)} tone={ENQUIRY_TONE[e.status]} />
    const handled = e.status === 'handled'
    return {
      key: e.id,
      href,
      cells: {
        received: <Stamp iso={e.createdAt} mode="date" className={handled ? 'text-muted-foreground' : ''} />,
        name: (
          <InlineLink href={href} arrow={false} data-row-link="" className={handled ? 'text-muted-foreground' : ''}>
            {e.name}
          </InlineLink>
        ),
        company: e.company ?? '—',
        wants,
        status: chip,
      },
      mobile: { title: e.name, chip, meta: [e.company, wants].filter(Boolean).join(' · ') },
    }
  })
  return (
    <DeskTable
      where="desk:deals:enquiries"
      columns={columns}
      rows={deskRows}
      caption={{ observedAt: clock().iso() }}
      labels={labels}
      stackBelow="sm"
      regionLabel={t('deals.views.enquiries')}
      pagination={pagination}
      selectedKey={selectedId ?? undefined}
    />
  )
}
