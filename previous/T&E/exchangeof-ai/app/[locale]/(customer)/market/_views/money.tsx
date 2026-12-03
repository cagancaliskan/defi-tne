/* "Your transfers" › Money — one ledger table with a Kind column (W2, BUILD-SPEC §3.3 and
   R20; DESIGN-DIRECTION AM-W2-6).

     On its way to you  $1,250.00 · TRY 40,000.00 $1,093.00
     Transfer                    Kind                Account             Amount                Date
     Azure provisioned …         Collection          Buyer receivable    $11,800.00  Debit     3 days ago
     Azure provisioned …         T&E fee · TE-…      —                   $590.00               3 days ago

   What the retired Money tab showed in three views — settlements, fee invoices, ledger lines —
   is ONE table of what moved: this organisation's ledger lines, its T&E fee lines and its fee
   waivers, newest first (lib/queries/market/blotter.ts `buildMoneyRows`). Payment status per
   transfer lives in the transfer sheet's Money fold and the Payments CSV (the "⋯" menu).

   ABOVE THE TABLE, at most two lines: what is on its way to the reader, per currency and never
   summed across (a TRY total carries its USD reference, or "USD reference not available" —
   never a 1:1 figure, 03 §4); and an open reconciliation break, one sentence with its code in
   the Details fold (<Refusal>). Each name opens the transfer sheet. Gate first. */
import { getTranslations } from 'next-intl/server'
import type { JSX, ReactNode } from 'react'

import { EmptyState } from '@/components/app/empty-state'
import { LinkPending } from '@/components/app/link-pending'
import { Refusal } from '@/components/app/refusal'
import { Relative, type RelativeLabels } from '@/components/app/relative'
import { Money } from '@/components/figure/money'
import { Link } from '@/i18n/navigation'
import { corpusRule } from '@/lib/actions/lifecycle/types'
import { clock } from '@/lib/clock'
import { BLOTTER_PAGE_SIZE, currencyOf, pageOf, readMoney, type MoneyRow, type PayoutTotal } from '@/lib/queries/market/blotter'
import { marketHref, type MarketState } from '@/lib/queries/market/workspace'
import { routes } from '@/lib/routes'
import { glosses, tableLabels } from '../_components/labels'
import { marketGate } from '../_components/market-frame'
import { SellerTable, type SellerRow } from '../_components/seller-table'

export async function MoneyView({ page, base, open }: { page: number; base: MarketState; open: { sheet: string; id: string } | null }): Promise<JSX.Element | null> {
  const gate = await marketGate({ current: routes.market.root })
  if (!gate.ok) return null

  const w = await getTranslations('market-common')
  const x = await getTranslations('transfers')
  const c = await getTranslations('common')
  const book = await readMoney(gate.session)
  const back = { label: w('views.label'), href: marketHref({ ...base, view: null, page: null }) }
  // Null only for a seat that is not a customer's: the gate refused those already.
  if (!book) return <EmptyState scroll={false} sentence={x('guard.signInRequired')} />

  const refusalLabels = { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') }
  const blocked = book.recon ? (
    <div data-testid="recon-blocked" className="shrink-0">
      <Refusal code="recon_break_open" rule={corpusRule('recon_break_open')} message={x('reason.recon_break_open')} labels={refusalLabels} />
    </div>
  ) : null
  const amount = (v: string, currency: string, usdRef?: string | null): ReactNode => {
    const cur = currencyOf(currency)
    // A value in a currency fmt-v0 does not know is not relabelled as dollars: it is absent.
    return cur ? <Money v={v} currency={cur} usdRef={usdRef ?? undefined} /> : '—'
  }
  const refMissing = <span className="text-footnote text-muted-foreground" data-suppressed="usd_ref">{w('money.usdRefMissing')}</span>
  const total = (t: PayoutTotal): ReactNode => (
    <>
      {amount(t.total, t.currency, t.usdRef)}
      {t.currency !== 'USD' && t.usdRef === null ? refMissing : null}
    </>
  )
  const onItsWay =
    book.onItsWay.length > 0 ? (
      <p data-awaiting-payout="" className="m-0 flex shrink-0 flex-wrap items-baseline gap-x-2 gap-y-1 text-body">
        <span className="text-muted-foreground">{w('money.onItsWay')}</span>
        {book.onItsWay.map((t, i) => (
          <span key={t.currency} className="inline-flex items-baseline gap-2">
            {i > 0 ? <span aria-hidden="true" className="text-muted-foreground">·</span> : null}
            {total(t)}
          </span>
        ))}
      </p>
    ) : null

  if (book.rows.length === 0) {
    return (
      <div data-money="" className="flex flex-col gap-3">
        {blocked}
        {onItsWay}
        <EmptyState scroll={false} sentence={w('money.empty')} action={back} />
      </div>
    )
  }

  const g = await glosses()
  const relative = c.raw('relative') as RelativeLabels
  const now = clock().iso()
  const paged = pageOf(book.rows, page)
  const selected = open?.sheet === 'transfer' ? paged.rows.find((r) => r.sliceId === open.id)?.key : undefined

  const kindOf = (r: MoneyRow): string => {
    if (r.kind === 'fee') return w('money.kind.fee', { number: r.number ?? '—' })
    if (r.kind === 'waiver') return w('money.kind.feeWaived')
    const word = r.entryKind ? x(`entryKind.${r.entryKind}`) : '—'
    return r.reversal ? `${word} · ${w('money.kind.reversal')}` : word
  }
  const rows: SellerRow[] = paged.rows.map((r) => {
    const name = r.instrument ? g.instrument(r.instrument) : '—'
    return {
      key: r.key,
      cells: {
        transfer: {
          kind: 'node',
          node: r.sliceId ? (
            <Link
              href={marketHref({ ...base, sheet: 'transfer', id: r.sliceId })}
              scroll={false}
              data-primary=""
              data-money-row={r.key}
              aria-label={w('rows.open', { name })}
              title={name}
              className="plain flex min-w-0 items-center gap-2 font-medium text-foreground transition-colors hover:text-muted-foreground"
            >
              <span className="min-w-0 truncate">{name}</span>
              <LinkPending />
            </Link>
          ) : (
            <span className="block min-w-0 truncate">{name}</span>
          ),
        },
        kind: { kind: 'text', text: kindOf(r) },
        account: { kind: 'text', text: r.accountType && x.has(`accountType.${r.accountType}`) ? x(`accountType.${r.accountType}`) : '—', muted: r.accountType === null },
        amount: {
          kind: 'node',
          node: (
            <span className="inline-flex items-baseline justify-end gap-2">
              {r.kind === 'waiver' ? <span className="text-footnote text-muted-foreground">{w('money.wouldHaveBeen')}</span> : null}
              {amount(r.amount, r.currency, r.usdRef)}
              {r.kind === 'fee' && r.currency !== 'USD' && r.usdRef === null ? refMissing : null}
              {r.side ? <span className="text-footnote text-muted-foreground">{w(r.side === 'debit' ? 'money.debit' : 'money.credit')}</span> : null}
            </span>
          ),
        },
        date: { kind: 'node', node: <Relative iso={r.at} now={now} labels={relative} className="whitespace-nowrap" /> },
      },
    }
  })

  return (
    <div data-money="" className="flex flex-col gap-3 md:min-h-0 md:flex-1">
      {blocked}
      {onItsWay}
      <div data-rows="money" className="flex flex-col overflow-hidden rounded-lg border md:min-h-0 md:flex-1">
        <SellerTable
          where="market:money"
          regionLabel={`${w('views.label')} · ${w('views.money')}`}
          fill
          keyboardNavigation
          selectedKey={selected}
          columns={[
            { id: 'transfer', header: w('money.col.transfer'), width: '28%', clip: true },
            { id: 'kind', header: w('money.col.kind'), width: '20%', clip: true },
            { id: 'account', header: w('money.col.account'), width: '16%', hideBelowMd: true },
            { id: 'amount', header: w('money.col.amount'), width: '22%', align: 'right' },
            { id: 'date', header: w('money.col.date'), width: '14%' },
          ]}
          rows={rows}
          caption={{ observedAt: book.observedAt }}
          labels={await tableLabels()}
          pagination={{ page: paged.page, pageSize: BLOTTER_PAGE_SIZE, total: paged.total, baseHref: marketHref({ ...base, page: null }) }}
        />
      </div>
    </div>
  )
}
