/* Offers — the posted book on the capacity on screen, for a seat that buys (W2, BUILD-SPEC §3.3
   "Offers"; DESIGN-DIRECTION AM-W2-6: constant columns become sentences).

     Totals appear after your company signs the confidentiality agreement.  Read and sign →
     Every seller here has passed the ownership check.
     Units   Term left   Price             Buy
     200     150 days    $118.00           [Buy]

   Columns: Units · Term left · Price · Total per unit (only once the confidentiality agreement is
   signed) · Ownership check (a weak row's chip — only when any row is weak) · Buy. A value
   identical on every row is one sentence above the table, not a column (ui-rules §3): "Every
   seller here has passed the ownership check" when no row is weak. No tier column (walk loop 3,
   as the Buy sheet: "Seller · Seller" — the T2 tier's name is "Seller", which told the buyer
   nothing; the ownership check is the seller fact a buyer acts on).

   NEVER BEFORE THE AGREEMENT. A billing row's total, fee and corridor leave the database as null
   for a reader without the confidentiality agreement (Wave 0 server redaction, browse.ts); this
   table does not even draw the Total column then, and puts no billing in a `title`. The seller
   is never named: a tier's word and a check, never an organisation (20 §2).

   ONE CONTROL PER ROW: its Buy button (an outline `sm` link to `routes.market.buy(id)`, the Buy
   sheet — W2-L5's), `data-primary data-buy`. The reader's own organisation's offer reads "Your
   company's offer" and has none (a company never buys its own offer); a row the Buy sheet could
   not take (desk-listed, no ask) has none either. Term left is not drawn below md.

   WIDTHS (Round 4 · polish §1.12, 11 Oct 2026): every column declares one — units and term a
   count (10ch), price and total money (12ch: "TRY 4,150.00"), the ownership chip 16ch, the Buy
   column the button's own 9rem — so DataTable renders the table `table-fixed w-auto`: the
   columns sit together at the left, and a long value in one row cannot move the others. The
   table keeps its box: it FILLS the region (`fill`), whose sticky head is drawn on the panel
   surface, and a panel-coloured head with no edge round it would read as a band.
   Gate first. */
import { getTranslations } from 'next-intl/server'
import type { JSX } from 'react'

import { InlineLink } from '@/components/app/inline-link'
import { Money } from '@/components/figure/money'
import { StateChip } from '@/components/figure/state-chip'
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import type { BrowseRow } from '@/lib/queries/market-buyer/browse'
import { isLiftable } from '@/lib/queries/market/workspace'
import { obs, priceDecimals, quantityDecimals, quantityUnit } from '@/lib/queries/market-seller/observations'
import { routes } from '@/lib/routes'
import { settingsHref } from '@/lib/settings/sections'
import { figureLabels, tableLabels } from '../_components/labels'
import { marketGate } from '../_components/market-frame'
import { SellerTable, type SellerColumn, type SellerRow } from '../_components/seller-table'

/** The house column widths (components/app/data-table.tsx `COLUMN_WIDTH`, polish §1.12), spelled
 *  here: that module is a client one, and a server component importing a plain value from it
 *  gets a client reference, not the string. The Buy column is the outline `sm` "Buy" button,
 *  or "Your company's offer" in words. */
const WIDTH = { count: '10ch', money: '12ch', chip: '16ch' } as const
const BUY_WIDTH = '9rem'

export async function OffersTable({
  rows,
  ownIds,
  unit,
  instrumentName,
  canBuy,
  canSignNda,
  now,
}: {
  rows: readonly BrowseRow[]
  ownIds: readonly string[]
  /** The instrument's unit (`card.unit`). */
  unit: string
  instrumentName: string
  /** The seat may buy (`quote.accept`, this session). */
  canBuy: boolean
  /** The seat may sign the confidentiality agreement (`nda.accept`, this session). */
  canSignNda: boolean
  now: string
}): Promise<JSX.Element | null> {
  const gate = await marketGate({ current: routes.market.root })
  if (!gate.ok) return null

  const w = await getTranslations('market-common')
  const c = await getTranslations('common')
  if (rows.length === 0) {
    return (
      <p data-offers-empty="" className="m-0 text-body text-muted-foreground">
        {w('offers.empty', { instrument: instrumentName })}
      </p>
    )
  }

  const fl = await figureLabels()
  const own = new Set(ownIds)
  const qu = quantityUnit(unit)
  const qd = quantityDecimals(unit)
  const pd = priceDecimals(unit)
  const beforeNda = rows.some((r) => r.ndaRedacted)
  const anyWeak = rows.some((r) => r.attestationStrength === 'weak')
  const tierAll = !anyWeak

  const columns: SellerColumn[] = [
    { id: 'units', header: w('offers.col.units'), unit: qu, decimals: qd, width: WIDTH.count },
    { id: 'term', header: w('offers.col.term'), unit: 'days' as const, decimals: 0, hideBelowMd: true, width: WIDTH.count },
    { id: 'price', header: w('offers.col.price'), align: 'right', width: WIDTH.money },
    ...(beforeNda ? [] : [{ id: 'total', header: w('offers.col.total'), align: 'right' as const, width: WIDTH.money }]),
    ...(anyWeak ? [{ id: 'ownership', header: w('offers.col.ownership'), width: WIDTH.chip }] : []),
    { id: 'buy', header: w('offers.col.buy'), align: 'right', width: BUY_WIDTH },
  ]

  const table: SellerRow[] = rows.map((r) => {
    const settle = r.settlementCurrency === 'TRY' ? 'TRY' : 'USD'
    const askCurrency = (r.askCurrency ?? r.settlementCurrency) === 'TRY' ? 'TRY' : 'USD'
    const yours = own.has(r.id)
    return {
      key: r.id,
      cells: {
        units: { kind: 'obs', o: obs(r.unitsAvailable, { unit: qu, decimals: qd, observedAt: r.observedAt, sourceKind: 'derived', quality: 'measured', method: '#market' }) },
        term: { kind: 'obs', o: obs(r.remainingTermDays === null ? null : String(r.remainingTermDays), { unit: 'days', decimals: 0, observedAt: r.observedAt, sourceKind: 'derived', quality: 'measured', method: '#lifecycle' }) },
        price: { kind: 'node', node: r.ask ? <Money v={r.ask} currency={askCurrency} decimals={pd} /> : '—' },
        total: { kind: 'node', node: r.effectiveAllInPerUnit ? <Money v={r.effectiveAllInPerUnit} currency={settle} decimals={pd} /> : '—' },
        ownership: { kind: 'node', node: r.attestationStrength === 'weak' ? <StateChip code="weak" gloss={w('offers.weak')} /> : null },
        buy: {
          kind: 'node',
          node: yours ? (
            <span className="text-footnote text-muted-foreground">{w('offers.yours')}</span>
          ) : canBuy && isLiftable(r) ? (
            <Button asChild variant="outline" size="sm">
              <Link href={routes.market.buy(r.id)} scroll={false} data-primary="" data-buy={r.id} aria-label={w('offers.buyName')}>
                {w('offers.buy')}
              </Link>
            </Button>
          ) : null,
        },
      },
    }
  })

  return (
    <div className="flex flex-col gap-2 md:min-h-0 md:flex-1">
      {beforeNda ? (
        <p data-nda-sentence="" className="m-0 text-footnote text-muted-foreground">
          {w('offers.ndaSentence')}
          {canSignNda ? (
            <>
              {' '}
              <InlineLink href={settingsHref('agreements', { sheet: 'read', id: 'nda' })}>{c('work.action.readAndSign')}</InlineLink>
            </>
          ) : null}
        </p>
      ) : null}
      {tierAll ? (
        <p data-tier-all="" className="m-0 text-footnote text-muted-foreground">
          {w('offers.tierAll')}
        </p>
      ) : null}
      <div data-offers="" className="flex flex-col overflow-hidden rounded-lg border md:min-h-0 md:flex-1">
        <SellerTable
          where="market:offers"
          regionLabel={w('offers.label')}
          fill
          keyboardNavigation
          columns={columns}
          rows={table}
          caption={{ observedAt: now }}
          labels={await tableLabels()}
          figureLabels={fl}
        />
      </div>
    </div>
  )
}
