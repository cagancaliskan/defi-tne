/* Desk › Transfers, its two views (Wave 6, W6-L1, 26 Sep 2026; w6-staff-merges.md §6.1; BUILD-SPEC-W3-7
   V13, V29). Every transfer's home: the pipeline board, the consent list, matching and execution
   pages were four views of one noun, and a retired link to any of them lands on this page's sheet.

     Open    every listing on its way to the market or on offer, and every transfer not yet complete
             Transfer · Units · Status · Next step · When
     Ended   the transfers that reached the end
             Transfer · Units · Ended as

   NO DECISION FROM A LIST. A row has no control: the whole row opens the transfer sheet over this
   page (`?sheet=transfer&id=`), where each step's one action sits beside its record (A5 W5-3). The
   sheet steps through this view's rows with Previous and Next, in the table's own order (V10).

   WHAT EACH COLUMN READS.
     · Status is the state in the reader's words (`states.listing.*`, `states.slice.*` — the words
       the customer's transfer sheet uses), the code in the chip's `title`.
     · Next step and When are Today's own sentence and clock for the same record (the desk's list,
       `staffWorkFor` — cached per request, so the bell and this column read one set of rows). A
       record Today does not carry waits on nobody the desk can name: its When is the pipeline's
       clock, and its Next step is the em dash.
     · A seat without `desk.read` — compliance, which reads this page to precheck and investigate —
       has no Today: its table has no Next step column, and When is the pipeline's clock.

   Server component. It never opens a session and never reads the URL: the page gates, reads the
   URL, and hands both in. */
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { EmptyState } from '@/components/app/empty-state'
import { InlineLink } from '@/components/app/inline-link'
import { DeskTable, type DeskColumn, type DeskRow } from '@/components/desk/desk-table'
import { deskTableLabels } from '@/components/desk/table-labels'
import { pageOf } from '@/components/desk/views'
import { Rate } from '@/components/figure/rate'
import { StateChip } from '@/components/figure/state-chip'
import { listingTone, sliceTone } from '@/components/figure/state-groups'
import { whenAt, whenNode, whenOf } from '@/components/staff/staff-rows'
import type { AppSession } from '@/lib/auth/session'
import { clock } from '@/lib/clock'
import { endOfDay } from '@/lib/queries/desk/transfer'
import { pipelineBoard, type ListingRow } from '@/lib/queries/desk/pipeline'
import { quantityDecimals, quantityUnit } from '@/lib/queries/market-seller/observations'
import { staffWorkFor, type StaffRow } from '@/lib/queries/staff/work-queue'
import { withQuery } from '@/lib/routes'
import { instrumentLabel } from '@/lib/ui/labels'

type Tr = Awaited<ReturnType<typeof getTranslations>>

export type TransfersView = 'open' | 'ended'

/** One transfer as a row of either view. */
export type TransferRow = {
  /** The listing or slice id the sheet opens with. */
  id: string
  lane: 'listing' | 'slice'
  state: string
  title: string
  units: string
  unit: string
  /** Today's sentence for this record, in the reader's words, or null. */
  next: string | null
  /** The `when` words, and the instant they are said against (`<time dateTime>`, ui-rules §3). */
  when: { text: string; late: boolean; at: string | null } | null
  /** Sort keys: a late row first, then the soonest deadline, then the newest. */
  due: string | null
  created: string
}

/** The record id a Today row names (`${step}:${id}`), for the rows that are transfers. */
function recordOf(row: StaffRow): string | null {
  const at = row.key.indexOf(':')
  return at === -1 ? null : row.key.slice(at + 1)
}

/** A pipeline SLA date as a Today-shaped row, so its When reads exactly as Today's does. */
function clockRow(due: string, late: boolean, created: string): StaffRow {
  return {
    area: 'desk',
    kind: 'clock',
    key: 'clock',
    mine: false,
    counted: false,
    halt: false,
    due,
    since: null,
    until: null,
    waitingDays: null,
    late,
    created,
    title: { key: '', vars: {} },
    sentence: { key: '', vars: {} },
    href: '',
    action: null,
  }
}

/** Every row of one view, in the table's order — the page draws a page of it and steps the sheet
 *  through all of it. */
export async function transferRows(session: AppSession, view: TransfersView, readsToday: boolean): Promise<TransferRow[]> {
  const rt = await getTranslations()
  const now = clock().iso()
  const board = await pipelineBoard(session)
  const today = readsToday ? (await staffWorkFor(session)).desk : []
  const todayOf = new Map<string, StaffRow>()
  for (const r of today) {
    const id = recordOf(r)
    if (id !== null && !todayOf.has(id)) todayOf.set(id, r)
  }
  const listingById = new Map<string, ListingRow>(board.listings.map((l) => [l.id, l]))
  const instrument = (code: string) => instrumentLabel(rt, code)

  const whenFor = (id: string, sla: string | null, breached: boolean, created: string) => {
    const row = todayOf.get(id) ?? (sla ? clockRow(endOfDay(sla) ?? sla, breached, created) : null)
    const words = row ? whenOf(row, { t: rt, now }) : null
    return row && words ? { ...words, at: whenAt(row) } : null
  }
  const nextFor = (id: string) => {
    const row = todayOf.get(id)
    return row ? rt(row.sentence.key as never, row.sentence.vars as never) : null
  }

  const rows: TransferRow[] = []
  if (view === 'open') {
    for (const l of board.listings) {
      rows.push({
        id: l.id,
        lane: 'listing',
        state: l.state,
        title: rt('desk.today.row.title', { seller: l.tenantName, instrument: instrument(l.instrument) }),
        units: l.units,
        unit: l.unit,
        next: nextFor(l.id),
        when: whenFor(l.id, l.slaDeadline, l.slaBreached, l.enteredAt),
        due: todayOf.get(l.id)?.due ?? (l.slaDeadline ? endOfDay(l.slaDeadline) : null),
        created: l.enteredAt,
      })
    }
  }
  for (const s of board.slices) {
    const ended = s.state === 'printed'
    if ((view === 'ended') !== ended) continue
    const l = listingById.get(s.listingId)
    rows.push({
      id: s.id,
      lane: 'slice',
      state: s.state,
      title: rt('desk.today.row.titleSlice', { seller: l?.tenantName ?? '—', buyer: s.buyerTenantName, instrument: l ? instrument(l.instrument) : '—' }),
      units: s.units,
      unit: l?.unit ?? 'count',
      next: ended ? null : nextFor(s.id),
      when: ended ? null : whenFor(s.id, s.slaDeadline, s.slaBreached, s.matchedAt),
      due: ended ? null : (todayOf.get(s.id)?.due ?? (s.slaDeadline ? endOfDay(s.slaDeadline) : null)),
      created: s.matchedAt,
    })
  }

  // Late first, then the soonest deadline, then the newest. Ended rows have no deadline: newest first.
  return rows.sort((a, b) => {
    const la = a.when?.late ? 0 : 1
    const lb = b.when?.late ? 0 : 1
    if (la !== lb) return la - lb
    if (a.due !== b.due) return a.due === null ? 1 : b.due === null ? -1 : a.due < b.due ? -1 : 1
    return a.created < b.created ? 1 : a.created > b.created ? -1 : 0
  })
}

/** The words a state reads as (states.json), the code otherwise. */
function stateWord(st: Tr, lane: 'listing' | 'slice', code: string): string {
  return st.has(`${lane}.${code}` as never) ? st(`${lane}.${code}` as never) : code
}

export async function TransfersTable({
  rows,
  view,
  here,
  page,
  withNext,
  selectedId,
}: {
  rows: TransferRow[]
  view: TransfersView
  /** This view's own address (no sheet, no page): the rows' sheets and the page links hang off it. */
  here: string
  page: number
  /** The Next step column: only for a seat whose desk has a Today. */
  withNext: boolean
  selectedId: string | null
}) {
  const [t, st, labels] = await Promise.all([getTranslations('desk'), getTranslations('states'), deskTableLabels()])
  if (rows.length === 0) return <EmptyState sentence={view === 'ended' ? t('transfers.emptyEnded') : t('transfers.empty')} />

  const { shown, pagination } = pageOf(rows, page, here)
  const onPage = pagination && pagination.page > 1 ? withQuery(here, { page: String(pagination.page) }) : here

  const columns: DeskColumn[] =
    view === 'ended'
      ? [
          { id: 'transfer', header: t('transfers.col.transfer'), width: '48ch', clip: true },
          { id: 'units', header: t('transfers.col.units'), align: 'right', width: '14ch' },
          { id: 'status', header: t('transfers.col.endedAs'), width: '26ch' },
        ]
      : [
          { id: 'transfer', header: t('transfers.col.transfer'), width: '40ch', clip: true },
          { id: 'units', header: t('transfers.col.units'), align: 'right', width: '12ch' },
          { id: 'status', header: t('transfers.col.status'), width: '24ch' },
          ...(withNext ? [{ id: 'next', header: t('transfers.col.next'), width: '40ch', clip: true } satisfies DeskColumn] : []),
          { id: 'when', header: t('transfers.col.when'), align: 'right', width: '16ch' },
        ]

  const chip = (r: TransferRow) => (
    <StateChip code={r.state} gloss={stateWord(st, r.lane, r.state)} tone={r.lane === 'listing' ? listingTone(r.state) : sliceTone(r.state)} />
  )
  const units = (r: TransferRow) => <Rate v={r.units} unit={quantityUnit(r.unit)} decimals={quantityDecimals(r.unit)} />
  const when = (r: TransferRow): ReactNode =>
    r.when ? (
      <span className={r.when.late ? 'font-medium text-foreground' : 'text-muted-foreground'} data-late={r.when.late ? '' : undefined}>
        {whenNode(r.when.text, r.when.at)}
      </span>
    ) : (
      '—'
    )

  const deskRows: DeskRow[] = shown.map((r) => {
    const href = withQuery(onPage, { sheet: 'transfer', id: r.id })
    return {
      key: r.id,
      href,
      cells: {
        transfer: (
          <InlineLink href={href} arrow={false} data-row-link="">
            {r.title}
          </InlineLink>
        ),
        units: units(r),
        status: chip(r),
        next: r.next ?? '—',
        when: when(r),
      },
      mobile: {
        title: r.title,
        chip: chip(r),
        meta: (
          <>
            {units(r)}
            {r.next ? <> · {r.next}</> : null}
            {r.when ? <> · {whenNode(r.when.text, r.when.at)}</> : null}
          </>
        ),
      },
    }
  })

  return (
    <div data-desk-transfers={view}>
      <DeskTable
        where={`desk:transfers:${view}`}
        columns={columns}
        rows={deskRows}
        caption={{ observedAt: clock().iso() }}
        labels={labels}
        regionLabel={t('transfers.title')}
        stackBelow="sm"
        selectedKey={selectedId ?? undefined}
        pagination={pagination}
      />
    </div>
  )
}
