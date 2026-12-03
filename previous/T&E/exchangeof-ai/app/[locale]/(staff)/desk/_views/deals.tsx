/* Desk › Deals, its three views (Wave 6, W6-L1, 26 Sep 2026; w6-staff-merges.md §6.2). "Which deals
   and leads are we working, and what is the next step on each?"

     Deals          Customer · What we are doing · Stage · Next step · Owner
                    by stage order, then as the board read them; realised and lost ones follow the
                    open ones, in muted ink — the stage column is the grouping, no group rows
     Seller leads   Customer · Instrument · Likely unused · Status · Owner
     Buyer leads    the same

   THE KANBAN GOES. Eight lanes of cards, "1 cards", a sideways scroll and two lead pages became one
   table per view; the whole row opens the deal's or the lead's sheet. The Next step a deal row reads
   is its sheet's own (components/desk/deal-next.ts) — so the table and the sheet cannot disagree —
   and is read only for the ten rows on screen.

   Server components. None opens a session or reads the URL. */
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { EmptyState } from '@/components/app/empty-state'
import { InlineLink } from '@/components/app/inline-link'
import { dealStep, type DealStep } from '@/components/desk/deal-next'
import { DeskTable, type DeskColumn, type DeskRow } from '@/components/desk/desk-table'
import { SentenceCase } from '@/components/desk/sentence-case'
import { deskTableLabels } from '@/components/desk/table-labels'
import { pageOf } from '@/components/desk/views'
import { Money } from '@/components/figure/money'
import { StateChip } from '@/components/figure/state-chip'
import { dealTone, leadTone } from '@/components/figure/state-groups'
import { stageOrder } from '@/domain/desk-fee'
import type { DealStage } from '@/domain/enums'
import type { AppSession } from '@/lib/auth/session'
import { clock } from '@/lib/clock'
import { dealBoard, dealDetail, type DealCard } from '@/lib/queries/desk/deals'
import { buyerLeads, sellerLeads, type LeadRow } from '@/lib/queries/desk/leads'
import { routes } from '@/lib/routes'
import { instrumentLabel } from '@/lib/ui/labels'

type Tr = Awaited<ReturnType<typeof getTranslations>>

/** The words of a deal's next step in the table: its action's own name, or none once it ended. */
export function nextWords(t: Tr, step: DealStep): string | null {
  switch (step) {
    case 'generate':
      return t('deals.generateBaseline')
    case 'freeze':
      return t('deals.freezeBaseline')
    case 'confirm':
      return t('deals.action.confirm')
    case 'recover':
      return t('deals.action.recover')
    case 'invoice':
      return t('deals.action.invoice')
    default:
      return null
  }
}

const ENDED: ReadonlySet<string> = new Set(['realised', 'closed_lost'])

/** Every deal, in the table's order: open ones by stage, then the ended ones. */
export async function dealRows(session: AppSession): Promise<DealCard[]> {
  const board = await dealBoard(session)
  const rank = (s: DealStage) => (ENDED.has(s) ? stageOrder.length + (s === 'closed_lost' ? 1 : 0) : Math.max(0, stageOrder.indexOf(s)))
  return board.map((d, i) => ({ d, i })).sort((a, b) => rank(a.d.stage) - rank(b.d.stage) || a.i - b.i).map(({ d }) => d)
}

export async function DealsTable({ session, rows, here, page, selectedId }: { session: AppSession; rows: DealCard[]; here: string; page: number; selectedId: string | null }) {
  const [t, labels] = await Promise.all([getTranslations('desk'), deskTableLabels()])
  if (rows.length === 0) return <EmptyState sentence={t('deals.empty')} />
  const { shown, pagination } = pageOf(rows, page, here)
  const details = await Promise.all(shown.map((d) => (ENDED.has(d.stage) ? null : dealDetail(session, d.id))))

  const columns: DeskColumn[] = [
    { id: 'customer', header: t('deals.col.customer'), width: '24ch', clip: true },
    { id: 'play', header: t('deals.col.play'), width: '28ch', clip: true },
    { id: 'stage', header: t('deals.col.stage'), width: '20ch' },
    { id: 'next', header: t('deals.col.next'), width: '26ch', clip: true },
    { id: 'owner', header: t('deals.col.owner'), width: '18ch', clip: true },
  ]
  const deskRows: DeskRow[] = shown.map((d, i) => {
    const ended = ENDED.has(d.stage)
    const href = routes.desk.deal(d.id)
    const detail = details[i]
    const next = detail ? nextWords(t, dealStep(detail)) : null
    const play = d.play ? t(`states.dealPlay.${d.play}` as never) : '—'
    const chip = <StateChip code={d.stage} gloss={t(`deals.columns.${d.stage}` as never)} tone={dealTone(d.stage)} />
    const muted = (node: ReactNode) => (ended ? <span className="text-muted-foreground">{node}</span> : node)
    return {
      key: d.id,
      href,
      cells: {
        customer: (
          <InlineLink href={href} arrow={false} data-row-link="" className={ended ? 'text-muted-foreground' : ''}>
            {d.tenantName}
          </InlineLink>
        ),
        play: muted(<SentenceCase>{play}</SentenceCase>),
        stage: chip,
        next: muted(next ?? '—'),
        owner: muted(d.ownerName ?? '—'),
      },
      mobile: { title: d.tenantName, chip, meta: [play, next].filter(Boolean).join(' · ') },
    }
  })
  return (
    <DeskTable
      where="desk:deals:deals"
      columns={columns}
      rows={deskRows}
      caption={{ observedAt: clock().iso() }}
      labels={labels}
      stackBelow="sm"
      regionLabel={t('deals.views.deals')}
      pagination={pagination}
      selectedKey={selectedId ?? undefined}
    />
  )
}

/** Every lead of one side, newest first (the read's order). */
export async function leadRows(session: AppSession, side: 'sellers' | 'buyers'): Promise<LeadRow[]> {
  return side === 'sellers' ? sellerLeads(session) : buyerLeads(session)
}

export async function LeadsTable({ rows, side, here, page, selectedId }: { rows: LeadRow[]; side: 'sellers' | 'buyers'; here: string; page: number; selectedId: string | null }) {
  const [t, rt, labels] = await Promise.all([getTranslations('desk'), getTranslations(), deskTableLabels()])
  if (rows.length === 0) return <EmptyState sentence={t('leads.empty')} />
  const { shown, pagination } = pageOf(rows, page, here)
  const columns: DeskColumn[] = [
    { id: 'customer', header: t('deals.col.customer'), width: '26ch', clip: true },
    { id: 'instrument', header: t('deals.col.instrument'), width: '22ch', clip: true },
    { id: 'unused', header: t('deals.col.likelyUnused'), align: 'right', width: '18ch' },
    { id: 'status', header: t('deals.col.status'), width: '28ch' },
    { id: 'owner', header: t('deals.col.owner'), width: '18ch', clip: true },
  ]
  const deskRows: DeskRow[] = shown.map((l) => {
    const href = routes.desk.lead(side, l.id)
    const instrument = l.instrument ? instrumentLabel(rt, l.instrument) : '—'
    const chip = <StateChip code={l.status} gloss={t.has(`states.leadStatus.${l.status}` as never) ? t(`states.leadStatus.${l.status}` as never) : l.status} tone={leadTone(l.status)} />
    const unused = l.projectedStrandingUsd ? <Money v={l.projectedStrandingUsd} currency={l.currency.trim() === 'TRY' ? 'TRY' : 'USD'} decimals={0} /> : '—'
    return {
      key: l.id,
      href,
      cells: {
        customer: (
          <InlineLink href={href} arrow={false} data-row-link="">
            {l.tenantName}
          </InlineLink>
        ),
        instrument: <span title={l.instrument ?? undefined}>{instrument}</span>,
        unused,
        status: chip,
        owner: l.ownerName ?? '—',
      },
      mobile: {
        title: l.tenantName,
        chip,
        meta: (
          <>
            {instrument} · {unused}
          </>
        ),
      },
    }
  })
  return (
    <DeskTable
      where={`desk:deals:${side}`}
      columns={columns}
      rows={deskRows}
      caption={{ observedAt: clock().iso() }}
      labels={labels}
      stackBelow="sm"
      regionLabel={t(`deals.views.${side}`)}
      pagination={pagination}
      selectedKey={selectedId ?? undefined}
    />
  )
}
