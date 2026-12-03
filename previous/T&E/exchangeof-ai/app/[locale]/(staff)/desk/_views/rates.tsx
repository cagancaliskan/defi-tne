/* Desk › Rates, its three views (Wave 6, W6-L1, 26 Sep 2026; w6-staff-merges.md §6.4). "Which rates are
   in force today?"

     List rates     Instrument · Region · Rate · In force from · Source
     Model prices   Model · Provider · Input, per million tokens · Output, per million tokens · In force from
     FX rates       Pair · Rate · Date · Source

   IN FORCE BY DEFAULT. Each view shows the row in force per key — an instrument in a region, a
   model, a currency pair — and "Show history" (`?history=1`, the house history switch) shows every
   row with the day it came into force. The reference cards are bitemporal: a list rate or a model
   price is in force while it has no end date; an FX rate is the pair's latest dated row.

   A MODEL IS TWO PRICES. A model's row reads its uncached input price and its visible output price
   side by side (`billing_class` input_uncached, output_visible); the other billing classes (cache
   writes and reads, reasoning, audio …) stay on the reference card and in the history. The FX
   chart and the three always-open add panels are gone: "Add a rate" opens the current view's form
   in a sheet.

   Server components. None opens a session or reads the URL. */
import { getTranslations } from 'next-intl/server'

import { EmptyState } from '@/components/app/empty-state'
import { DeskTable, type DeskColumn, type DeskRow } from '@/components/desk/desk-table'
import { deskEnumGlosses, deskTableLabels } from '@/components/desk/table-labels'
import type { Pagination } from '@/components/app/data-table'
import { pageOf } from '@/components/desk/views'
import { Money } from '@/components/figure/money'
import { Rate } from '@/components/figure/rate'
import { Stamp } from '@/components/figure/stamp'
import type { AppSession } from '@/lib/auth/session'
import { clock } from '@/lib/clock'
import { fxRates, instrumentListRates, pricePoints } from '@/lib/queries/desk/reference'
import { instrumentLabel, providerLabel, regionLabel } from '@/lib/ui/labels'

export type RatesView = 'list' | 'models' | 'fx'

const currencyOf = (c: string): 'USD' | 'TRY' => (c.trim() === 'TRY' ? 'TRY' : 'USD')

export async function RatesTable({ session, view, history, here, page }: { session: AppSession; view: RatesView; history: boolean; here: string; page: number }) {
  const [t, rt, labels, glosses] = await Promise.all([getTranslations('desk'), getTranslations(), deskTableLabels(), deskEnumGlosses()])
  const now = clock().iso()
  const basis = (b: string) => glosses.rateBasis[b as keyof typeof glosses.rateBasis] ?? b
  const table = (where: string, columns: DeskColumn[], rows: DeskRow[], pagination: Pagination | undefined) => {
    return (
      <DeskTable
        where={`desk:rates:${where}`}
        columns={columns}
        rows={rows}
        caption={{ observedAt: now }}
        labels={labels}
        stackBelow="sm"
        regionLabel={t(`rates.views.${view}`)}
        pagination={pagination}
      />
    )
  }

  if (view === 'list') {
    const all = await instrumentListRates(session)
    const rows = history ? all : all.filter((r) => r.effectiveTo === null)
    if (rows.length === 0) return <EmptyState sentence={t('reference.empty')} />
    const { shown, pagination } = pageOf(rows, page, here)
    const rate = (r: (typeof rows)[number]) => (
      <span className="tabular-nums" title={r.unit}>
        <Money v={r.rate} currency={currencyOf(r.currency)} decimals={2} />
        <span className="text-muted-foreground"> / {r.unit}</span>
      </span>
    )
    return table(
      'list',
      [
        { id: 'instrument', header: t('rates.col.instrument'), width: '24ch', clip: true },
        { id: 'region', header: t('rates.col.region'), width: '18ch', clip: true },
        { id: 'rate', header: t('rates.col.rate'), align: 'right', width: '24ch' },
        { id: 'from', header: t('rates.col.inForce'), width: '18ch' },
        { id: 'source', header: t('rates.col.source'), width: '30ch', clip: true },
      ],
      shown.map((r) => ({
        key: r.id,
        cells: {
          instrument: <span title={r.instrument}>{instrumentLabel(rt, r.instrument)}</span>,
          region: <span title={r.region}>{regionLabel(rt, r.region)}</span>,
          rate: rate(r),
          from: <Stamp iso={r.effectiveFrom} mode="date" />,
          source: <span data-code={r.rateBasis}>{basis(r.rateBasis)}</span>,
        },
        mobile: { title: `${instrumentLabel(rt, r.instrument)} · ${regionLabel(rt, r.region)}`, meta: rate(r) },
      })),
      pagination,
    )
  }

  if (view === 'models') {
    const all = await pricePoints(session)
    const live = history ? all : all.filter((r) => r.effectiveTo === null)
    /* One row per model in a region and a day it came into force; its input and output prices. */
    type ModelRow = { key: string; provider: string; model: string; region: string; from: string; input: (typeof all)[number] | null; output: (typeof all)[number] | null }
    const byKey = new Map<string, ModelRow>()
    for (const p of live) {
      if (p.class !== 'input_uncached' && p.class !== 'output_visible') continue
      const key = [p.provider, p.model, p.region, p.effectiveFrom].join('|')
      const row = byKey.get(key) ?? { key, provider: p.provider, model: p.model, region: p.region, from: p.effectiveFrom, input: null, output: null }
      if (p.class === 'input_uncached') row.input = p
      else row.output = p
      byKey.set(key, row)
    }
    const rows = [...byKey.values()]
    if (rows.length === 0) return <EmptyState sentence={t('reference.empty')} />
    const { shown, pagination } = pageOf(rows, page, here)
    const price = (p: (typeof all)[number] | null) => (p ? <Money v={p.rate} currency={currencyOf(p.currency)} decimals={2} /> : '—')
    return table(
      'models',
      [
        { id: 'model', header: t('rates.col.model'), width: '30ch', clip: true },
        { id: 'provider', header: t('rates.col.provider'), width: '20ch', clip: true },
        { id: 'input', header: t('rates.col.input'), align: 'right', width: '22ch' },
        { id: 'output', header: t('rates.col.output'), align: 'right', width: '22ch' },
        { id: 'from', header: t('rates.col.inForce'), width: '18ch' },
      ],
      shown.map((r) => ({
        key: r.key,
        cells: {
          model: (
            <span translate="no" title={r.region}>
              {r.model}
            </span>
          ),
          provider: <span title={r.provider}>{providerLabel(rt, r.provider)}</span>,
          input: price(r.input),
          output: price(r.output),
          from: <Stamp iso={r.from} mode="date" />,
        },
        mobile: {
          title: <span translate="no">{r.model}</span>,
          meta: (
            <>
              {price(r.input)} · {price(r.output)}
            </>
          ),
        },
      })),
      pagination,
    )
  }

  const all = await fxRates(session)
  /* The pair's latest dated row, unless the history is asked for. The read is newest first. */
  const seen = new Set<string>()
  const rows = history
    ? all
    : all.filter((r) => {
        const pair = `${r.base}/${r.quote}`
        if (seen.has(pair)) return false
        seen.add(pair)
        return true
      })
  if (rows.length === 0) return <EmptyState sentence={t('reference.empty')} />
  const { shown, pagination } = pageOf(rows, page, here)
  return table(
    'fx',
    [
      { id: 'pair', header: t('rates.col.pair'), width: '16ch' },
      { id: 'rate', header: t('rates.col.rate'), align: 'right', width: '18ch' },
      { id: 'date', header: t('rates.col.date'), width: '18ch' },
      { id: 'source', header: t('rates.col.source'), width: '36ch', clip: true },
    ],
    shown.map((r) => ({
      key: r.id,
      cells: {
        pair: <span translate="no">{`${r.base}/${r.quote}`}</span>,
        rate: <Rate v={r.rate} unit="×" decimals={6} />,
        date: <Stamp iso={r.rateDate} mode="dateOnly" />,
        source: r.source,
      },
      mobile: { title: <span translate="no">{`${r.base}/${r.quote}`}</span>, meta: <Stamp iso={r.rateDate} mode="dateOnly" /> },
    })),
    pagination,
  )
}
