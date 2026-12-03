/* One /contact message — `/desk/deals?view=enquiries&sheet=enquiry&id=<uuid>` (Round 3 · Stage 6,
   lane B; plan Part 5a).

     Rosalind Beck   [New]                                        Previous  Next  ×
     rosalind@cartwright.example ↗                (mailto: — the desk answers from its own mailbox)
     Northwind · Buy · Waitlist
     "We have a reservation we will not use…"     (the message, as written)
     [██ Invite to apply ██]                      (desk.lead.write; once — then Invited by …)
     Note  [            ]   [ Mark handled ]
     ▸ Details   language, when it arrived

   The one filled button is "Invite to apply" while the message is new; once invited, "Mark
   handled" is. A handled message has nothing left to do: who handled it and the note. The email is
   a `mailto:` link (a native anchor: it is not a page of ours). The sheet never opens a session and
   never reads the URL; the page gated the whole href first. */
import { getTranslations } from 'next-intl/server'

import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { InlineLink } from '@/components/app/inline-link'
import { KeyValueList } from '@/components/app/key-value-list'
import { InviteEnquiryButton, MarkHandledForm } from '@/components/desk/enquiry-forms'
import { DeskSheetFrame, sheetFormLabels } from '@/components/desk/sheet-frame'
import { StateChip } from '@/components/figure/state-chip'
import { Stamp } from '@/components/figure/stamp'
import { can } from '@/lib/auth/access'
import { enquiryById, type EnquiryRow } from '@/lib/queries/desk/enquiries'
import { withQuery } from '@/lib/routes'
import { ENQUIRY_TONE } from '../_views/enquiries'
import type { DeskPageSheetProps } from './types'

export async function EnquirySheet({ p }: { p: DeskPageSheetProps }) {
  const t = await getTranslations('desk')
  const e = p.id !== null ? await enquiryById(p.session, p.id) : null
  const title = e ? e.name : t('enquiries.title')
  const status = e ? <StateChip code={e.status} gloss={t(`enquiries.status.${e.status}` as never)} tone={ENQUIRY_TONE[e.status]} /> : undefined
  return (
    <DeskSheetFrame p={p} kind="enquiry" title={title} status={status} description={t('enquiries.title')}>
      {e ? (
        <EnquiryBody p={p} e={e} />
      ) : (
        <div data-template="record" data-desk-sheet="enquiry">
          <EmptyState sentence={t('enquiries.empty')} />
        </div>
      )}
    </DeskSheetFrame>
  )
}

async function EnquiryBody({ p, e }: { p: DeskPageSheetProps; e: EnquiryRow }) {
  const [t, x, labels] = await Promise.all([getTranslations('desk'), getTranslations('transfers'), sheetFormLabels()])
  const doneHref = withQuery(p.selfHref, { done: '1' })
  const mayWrite = can(p.session, 'desk.lead.write')
  const facts = [e.company, t(`enquiries.wants.${e.interest}` as never), t(`enquiries.kind.${e.kind}` as never)].filter(Boolean).join(' · ')

  let actions = null
  if (e.status !== 'handled' && mayWrite) {
    actions = (
      <>
        {e.status === 'new' ? (
          <InviteEnquiryButton leadId={e.id} doneHref={doneHref} labels={{ ...labels, done: t('enquiries.invited'), invite: t('enquiries.invite') }} />
        ) : null}
        <MarkHandledForm
          leadId={e.id}
          doneHref={doneHref}
          primary={e.status === 'invited'}
          labels={{ ...labels, done: t('enquiries.handled'), markHandled: t('enquiries.markHandled'), note: t('enquiries.note') }}
        />
      </>
    )
  }

  const details = [
    { label: t('enquiries.col.received'), value: <Stamp iso={e.createdAt} /> },
    { label: t('enquiries.language'), value: <span translate="no">{e.locale === 'tr' ? 'Türkçe' : 'English'}</span> },
    ...(e.invitedAt ? [{ label: t('enquiries.invitedBy', { name: e.invitedByName ?? '—' }), value: <Stamp iso={e.invitedAt} /> }] : []),
    ...(e.handledAt ? [{ label: t('enquiries.handledBy', { name: e.handledByName ?? '—' }), value: <Stamp iso={e.handledAt} /> }] : []),
    ...(e.note ? [{ label: t('enquiries.note'), value: <span className="whitespace-pre-line">{e.note}</span> }] : []),
  ]

  return (
    <div className="flex flex-col gap-5" data-template="record" data-desk-sheet="enquiry" data-status={e.status}>
      <div className="flex flex-col gap-1">
        <p className="m-0">
          <InlineLink href={`mailto:${e.email}`} native arrow="↗" data-enquiry-email="">
            {e.email}
          </InlineLink>
        </p>
        {facts ? <p className="m-0 text-footnote text-muted-foreground">{facts}</p> : null}
      </div>

      {e.message ? (
        <div>
          <p className="m-0 mb-1 text-footnote text-muted-foreground">{t('enquiries.message')}</p>
          <p className="m-0 whitespace-pre-line [overflow-wrap:anywhere]" data-enquiry-message="">
            {e.message}
          </p>
        </div>
      ) : null}

      <div className="flex flex-col gap-3" data-sheet-actions="">
        {actions ?? (
          <p className="m-0 text-footnote text-muted-foreground" data-sheet-nothing="">
            {x('sheet.nothing')}
          </p>
        )}
      </div>

      <div className="flex flex-col divide-y border-t [&>details]:py-3">
        <Fold name="details" summary={x('sheet.fold.details')}>
          <KeyValueList bordered={false} className="-mx-3.5" items={details} />
        </Fold>
      </div>
    </div>
  )
}
