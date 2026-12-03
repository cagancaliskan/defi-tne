/* One lead — `/desk/deals?view=sellers|buyers&sheet=lead&id=<uuid>` (Wave 6, W6-L1, 26 Sep 2026;
   w6-staff-merges.md §6.2; BUILD-SPEC-W3-7 V10, V17). It replaces the lead rows' inline forms on the
   two retired lead pages.

     Meridian                                         [nobody has reached out yet]  Previous  Next  ×
     $412,000
     Likely unused
     [██ Open deal ██]                  (a seller lead: `desk.deal.write`; the deal sheet opens next)
     [ offer ▾ ] [██ Suggest for a listing ██]   (a buyer lead: `desk.lead.write`)
     ▸ Details   source, owner
     ▸ More      Add a note…

   The one action is a seller lead's "Open deal" or a buyer lead's "Suggest for a listing" — pick
   an offer on the market and take the desk to its match step. The lead's source moves into Details;
   the note, the rare act, into More. A converted or declined lead has nothing left to do here. */
import { getTranslations } from 'next-intl/server'

import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { KeyValueList } from '@/components/app/key-value-list'
import { LeadNoteForm, OpenDealButton, SuggestLeadForm } from '@/components/desk/lead-forms'
import { SentenceCase } from '@/components/desk/sentence-case'
import { Money } from '@/components/figure/money'
import { StateChip } from '@/components/figure/state-chip'
import { leadTone } from '@/components/figure/state-groups'
import { can } from '@/lib/auth/access'
import type { Permission } from '@/lib/auth/roles'
import { leadById, type LeadRow } from '@/lib/queries/desk/leads'
import { pipelineBoard } from '@/lib/queries/desk/pipeline'
import { instrumentLabel } from '@/lib/ui/labels'
import { DeskSheetFrame, sheetFormLabels } from '@/components/desk/sheet-frame'
import type { DeskPageSheetProps } from './types'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function LeadSheet({ p }: { p: DeskPageSheetProps }) {
  const t = await getTranslations('desk')
  const lead = p.id !== null && UUID.test(p.id) ? await leadById(p.session, p.id) : null
  const title = lead ? lead.tenantName : t('leads.sellersTitle')
  const status = lead ? (
    <StateChip code={lead.status} gloss={t.has(`states.leadStatus.${lead.status}` as never) ? t(`states.leadStatus.${lead.status}` as never) : lead.status} tone={leadTone(lead.status)} />
  ) : undefined
  return (
    <DeskSheetFrame p={p} kind="lead" title={title} status={status} description={lead?.side === 'buyer' ? t('leads.buyersTitle') : t('leads.sellersTitle')}>
      {lead ? (
        <LeadBody p={p} lead={lead} />
      ) : (
        <div data-template="record" data-desk-sheet="lead">
          <EmptyState sentence={t('leads.empty')} />
        </div>
      )}
    </DeskSheetFrame>
  )
}

async function LeadBody({ p, lead }: { p: DeskPageSheetProps; lead: LeadRow }) {
  const [t, rt, x, labels] = await Promise.all([getTranslations('desk'), getTranslations(), getTranslations('transfers'), sheetFormLabels()])
  const may = (v: Permission) => can(p.session, v)
  const open = lead.status === 'open' || lead.status === 'contacted'

  let action = null
  if (open && lead.side === 'seller' && may('desk.deal.write')) {
    action = <OpenDealButton leadId={lead.id} locale={p.locale} labels={{ ...labels, openDeal: t('leads.openDeal') }} />
  } else if (open && lead.side === 'buyer' && may('desk.lead.write')) {
    /* The offers a buyer can be suggested for: listings on the market now, in words. */
    const { listings } = await pipelineBoard(p.session)
    const offers = listings.filter((l) => l.state === 'listed').map((l) => ({ id: l.id, label: `${l.tenantName} · ${instrumentLabel(rt, l.instrument)}` }))
    action =
      offers.length > 0 ? (
        <SuggestLeadForm leadId={lead.id} locale={p.locale} offers={offers} labels={{ ...labels, suggest: t('deals.lead.suggest'), offer: t('deals.lead.suggest') }} />
      ) : null
  }

  const details = [
    ...(lead.instrument ? [{ label: t('deals.col.instrument'), value: <span title={lead.instrument}>{instrumentLabel(rt, lead.instrument)}</span> }] : []),
    // Where the lead came from is a code (`register_projection` …): copy-verbatim, inside this fold.
    { label: <SentenceCase>{t('leads.source')}</SentenceCase>, value: <code translate="no" className="text-caption">{lead.source}</code> },
    { label: t('deals.col.owner'), value: lead.ownerName ?? '—' },
  ]

  return (
    <div className="flex flex-col gap-5" data-template="record" data-desk-sheet="lead" data-side={lead.side}>
      {lead.projectedStrandingUsd ? (
        <div data-sheet-number="">
          <div className="text-display font-semibold">
            <Money v={lead.projectedStrandingUsd} currency={lead.currency.trim() === 'TRY' ? 'TRY' : 'USD'} decimals={0} />
          </div>
          <p className="m-0 mt-0.5 text-footnote text-muted-foreground">{t('deals.col.likelyUnused')}</p>
        </div>
      ) : null}

      <div className="flex flex-col gap-3" data-sheet-actions="">
        {action ?? (
          <p className="m-0 text-footnote text-muted-foreground" data-sheet-nothing="">
            {x('sheet.nothing')}
          </p>
        )}
      </div>

      <div className="flex flex-col divide-y border-t [&>details]:py-3">
        <Fold name="details" summary={x('sheet.fold.details')}>
          <KeyValueList bordered={false} className="-mx-3.5" items={details} />
        </Fold>
        {may('desk.lead.write') ? (
          <Fold name="more" summary={x('sheet.fold.more')}>
            <LeadNoteForm leadId={lead.id} defaultNote={lead.note} labels={{ ...labels, addNote: t('leads.addNote'), note: t('leads.note') }} />
          </Fold>
        ) : lead.note ? (
          <Fold name="note" summary={t('leads.note')}>
            <p className="m-0 text-footnote">{lead.note}</p>
          </Fold>
        ) : null}
      </div>
    </div>
  )
}
