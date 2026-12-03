/* "Your transfers" — Open and History (W2, BUILD-SPEC §3.3; lib/queries/market/blotter.ts
   `buildMarketRows`).

     Transfer                               Units         Status          Next
     OpenAI … · a buyer asks for a price    500 USD       (Open)          [Send a price]
     Azure … · selling                      100 PTU-mo.   (Buyer found)   The desk asks the provider next

   Four columns (Units not drawn below md). EVERY ROW CARRIES EXACTLY ONE CONTROL, marked
   `data-primary` (the stop DataTable's roving focus lands on): its action — an outline `sm`
   button from `workActionFor`, the same words and the same place as the row Home and the bell
   show for it — when the row needs this person; otherwise its name, which opens the record
   (`aria-label` "Open {name}"). The Next cell of a row without an action is one muted sentence
   naming what happens next and, when the data has one, when (<Stamp> / <Relative>). No count,
   no chip beyond the one state, no second button, and never a filled button in a row.

   ONE INSTRUMENT IS NAMED ONCE (Round 4, 11 Oct 2026). A company that trades one capacity read
   "Azure OpenAI PTU reservation · selling" on every row. When every row on the page with an
   instrument has the same one, the Transfer column's header is that instrument's name and each
   row says only what it is — "Selling", "Buying", "Asking for prices", "A buyer asks for a
   price" (`rows.short.*`). The link's accessible name and its `title` keep the full name, so a
   screen reader and a hover lose nothing. Rows of two or more instruments keep the full names.

   Gate first (tests/perimeter/area-gates.test.ts): the rows are read only after `marketGate`
   passes, inside the page's keyed <Suspense>. */
import { getTranslations } from 'next-intl/server'
import type { JSX, ReactNode } from 'react'

import { EmptyState } from '@/components/app/empty-state'
import { LinkPending } from '@/components/app/link-pending'
import { Relative, type RelativeLabels } from '@/components/app/relative'
import { FigureCell } from '@/components/figure/figure-cell'
import { Stamp } from '@/components/figure/stamp'
import { StateChip } from '@/components/figure/state-chip'
import { envelopeTone } from '@/components/figure/state-groups'
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import { clock } from '@/lib/clock'
import { entityViewerOf } from '@/lib/queries/auth/shell'
import { BLOTTER_PAGE_SIZE, pageOf, readMarketRows, type MarketRow, type NextSentence } from '@/lib/queries/market/blotter'
import { marketHref, type MarketState } from '@/lib/queries/market/workspace'
import type { MarketView } from '@/lib/queries/market/workspace-types'
import { obs, quantityDecimals, quantityUnit } from '@/lib/queries/market-seller/observations'
import { routes } from '@/lib/routes'
import { figureLabels, glosses, listingTone, rfqTone, sliceTone, tableLabels, type Glosses } from '../_components/labels'
import { marketGate } from '../_components/market-frame'
import { SellerTable, type SellerRow } from '../_components/seller-table'

/** A message's text with one `{name}` placeholder replaced by a node (a <Stamp>, a
 *  <Relative>): the date reaches the DOM through its own component, never as a string. */
function withNode(template: string, name: string, node: ReactNode): ReactNode {
  const at = template.indexOf(`{${name}}`)
  if (at === -1) return template
  return (
    <>
      {template.slice(0, at)}
      {node}
      {template.slice(at + name.length + 2)}
    </>
  )
}

export async function RowsView({
  view,
  page,
  base,
  open,
}: {
  view: Exclude<MarketView, 'money'>
  page: number
  /** The page's state, without a sheet: every row link patches it. */
  base: MarketState
  /** The record open in a sheet, so its row reads as current. */
  open: { sheet: string; id: string } | null
}): Promise<JSX.Element | null> {
  const gate = await marketGate({ current: routes.market.root })
  if (!gate.ok) return null

  const w = await getTranslations('market-common')
  const tr = await getTranslations()
  const c = await getTranslations('common')
  const now = clock().iso()
  const book = await readMarketRows(gate.session, gate.tenant, now, entityViewerOf(gate.session))
  const shown = view === 'history' ? book.history : book.open

  if (shown.length === 0) {
    // One sentence (house EmptyState, no icon, no title); History is one click away in the strip.
    const sentence =
      view === 'history' ? w('rows.empty.history') : book.history.length > 0 ? w('rows.empty.openHistory') : w('rows.empty.all')
    return (
      <div data-rows-empty={view}>
        <EmptyState scroll={false} sentence={sentence} />
      </div>
    )
  }

  const g = await glosses()
  const fl = await figureLabels()
  const relative = c.raw('relative') as RelativeLabels
  const paged = pageOf(shown, page)
  const recordHref = (r: MarketRow): string | null => {
    if (!r.record) return null
    if ('document' in r.record) return routes.market.document(r.record.document)
    return marketHref({ ...base, sheet: r.record.sheet, id: r.record.id })
  }
  /* One instrument on the page (header): named once, in the column header. */
  const instruments = new Set(paged.rows.map((r) => (r.kind === 'document' ? null : r.instrument)).filter((i): i is string => Boolean(i)))
  const onlyInstrument = paged.rows.length > 1 && instruments.size === 1 && paged.rows.every((r) => r.kind !== 'document') ? [...instruments][0] : null
  const selected = open ? paged.rows.find((r) => r.record && 'sheet' in r.record && r.record.sheet === open.sheet && r.record.id === open.id)?.key : undefined

  const rows: SellerRow[] = paged.rows.map((r) => {
    const name = nameOf(r, w, g)
    const visible = onlyInstrument ? (shortNameOf(r, w) ?? name) : name
    // The hover keeps the full name — and, for a document, its stored title.
    const hover = r.kind === 'document' && r.title ? r.title : name
    const href = recordHref(r)
    const unit = r.unit ? quantityUnit(r.unit) : null
    return {
      key: r.key,
      cells: {
        transfer: {
          kind: 'node',
          node:
            r.action || !href ? (
              // The row's control is its action (or it has no record to open): the name is text.
              <span className="block min-w-0 truncate font-medium" title={hover}>
                {visible}
              </span>
            ) : (
              <Link
                href={href}
                scroll={false}
                data-primary=""
                data-row={r.key}
                aria-label={w('rows.open', { name })}
                title={hover}
                className="plain flex min-w-0 items-center gap-2 font-medium text-foreground transition-colors hover:text-muted-foreground"
              >
                <span className="min-w-0 truncate">{visible}</span>
                <LinkPending />
              </Link>
            ),
        },
        units: {
          kind: 'node',
          node:
            r.units !== null && r.unit !== null && unit !== null ? (
              <span className="inline-flex items-baseline justify-end gap-1.5">
                <FigureCell
                  o={obs(r.units, { unit, decimals: quantityDecimals(r.unit), observedAt: now, sourceKind: 'derived', quality: 'measured', method: '#market' })}
                  column={{ unit, decimals: quantityDecimals(r.unit) }}
                  where={`market:rows:units:${r.key}`}
                  labels={fl}
                />
                {/* A dollar-denominated instrument's figure carries its mark; every other
                    instrument's unit is printed once, beside the number, as plain text. */}
                {unit === 'count' ? <span className="text-footnote text-muted-foreground">{r.unit}</span> : null}
              </span>
            ) : (
              '—'
            ),
        },
        status: { kind: 'node', node: chipOf(r, g) },
        next: {
          kind: 'node',
          node: r.action ? (
            <Button asChild variant="outline" size="sm">
              <Link href={r.action.href} scroll={false} data-primary="" data-row-action={r.inboxKind ?? ''} data-row={r.key}>
                {tr(r.action.labelKey)}
              </Link>
            </Button>
          ) : r.next ? (
            <span className="text-footnote text-muted-foreground" data-next={r.next.key}>
              {nextSentence(r.next, w.raw(`rows.next.${r.next.key}`) as string, now, relative)}
            </span>
          ) : null,
        },
      },
    }
  })

  return (
    <div data-rows={view} className="flex flex-col overflow-hidden rounded-lg border md:min-h-0 md:flex-1">
      <SellerTable
        where={`market:rows:${view}`}
        regionLabel={`${w('views.label')} · ${w(`views.${view}`)}`}
        fill
        keyboardNavigation
        selectedKey={selected}
        columns={[
          { id: 'transfer', header: onlyInstrument ? g.instrument(onlyInstrument) : w('rows.col.transfer'), width: '40%', clip: true },
          { id: 'units', header: w('rows.col.units'), width: '16%', align: 'right', hideBelowMd: true },
          { id: 'status', header: w('rows.col.status'), width: '16%' },
          { id: 'next', header: w('rows.col.next'), width: '28%' },
        ]}
        rows={rows}
        caption={{ observedAt: now }}
        labels={await tableLabels()}
        figureLabels={fl}
        pagination={{ page: paged.page, pageSize: BLOTTER_PAGE_SIZE, total: paged.total, baseHref: marketHref({ ...base, page: null }) }}
      />
    </div>
  )
}

type T = Awaited<ReturnType<typeof getTranslations>>

/** The row's name in words (`rows.name.*`): what is traded and which way, a request and whose,
 *  or the document's kind (its stored title is the hover's). */
function nameOf(r: MarketRow, w: T, g: Glosses): string {
  const instrument = r.instrument ? g.instrument(r.instrument) : ''
  switch (r.kind) {
    case 'transfer':
      return w('rows.name.transfer', { instrument, side: w(`rows.side.${r.side ?? 'selling'}`) })
    case 'myRequest':
      return w('rows.name.myRequest', { instrument })
    case 'priceRequest':
      return w('rows.name.priceRequest', { instrument })
    case 'document':
      // By its KIND, in words (Round 4, P17 SO "codes on screen"): the stored title is a filename
      // or an id often enough that it is not a name a person reads. It stays in `title=`.
      return g.document(r.documentKind)
  }
}

/** The row's name without its instrument (`rows.short.*`), for a page whose rows all share one —
 *  the instrument is the column's header then. A document has no short name. */
function shortNameOf(r: MarketRow, w: T): string | null {
  switch (r.kind) {
    case 'transfer':
      return w(`rows.short.${r.side ?? 'selling'}`)
    case 'myRequest':
      return w('rows.short.myRequest')
    case 'priceRequest':
      return w('rows.short.priceRequest')
    case 'document':
      return null
  }
}

function chipOf(r: MarketRow, g: Glosses): ReactNode {
  const { code, of } = r.state
  switch (of) {
    case 'listing':
      return <StateChip code={code} gloss={g.listing(code)} tone={listingTone(code)} />
    case 'slice':
      return <StateChip code={code} gloss={g.slice(code)} tone={sliceTone(code)} />
    case 'rfq':
      return <StateChip code={code} gloss={g.rfq(code)} tone={rfqTone(code)} />
    case 'envelope':
      return <StateChip code={code} gloss={g.envelope(code)} tone={envelopeTone(code)} />
  }
}

/** The Next sentence, its date through <Stamp> (a civil date) or <Relative> (an instant). */
function nextSentence(n: NextSentence, template: string, now: string, relative: RelativeLabels): ReactNode {
  if (!('at' in n)) return template
  if (n.key === 'until') return withNode(template, 'date', <Stamp iso={n.at} mode="dateOnly" />)
  if (n.key === 'awaitingBuyer' || n.key === 'awaitingYourCompany') return withNode(template, 'date', <Relative iso={n.at} now={now} labels={relative} />)
  return withNode(template, 'when', <Relative iso={n.at} now={now} labels={relative} />)
}
