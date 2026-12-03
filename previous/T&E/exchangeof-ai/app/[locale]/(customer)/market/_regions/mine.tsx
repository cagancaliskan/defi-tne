/* The `mine` region — "Your transfers" (W2, BUILD-SPEC §3.3).

   Every market seat has it, and it is the one region every seat shares: a visible h2, the view
   choice (Open · History · Money in one select — Round 4 · D7; no counts), the "⋯" menu, then
   the view's rows inside their own keyed <Suspense> so the heading and the strip stay while a
   view is read. The "⋯" menu holds what is rare: the CSV files of the view on screen (the
   existing `/market/export?tab=&view=` files, so a saved script keeps working) and every signed
   document (Settings › Agreements) — and, first, for a seat that may sell now, "Capacities you
   follow" (the follow sheet; D7 moved it here from the page header).

   Gate first (tests/perimeter/area-gates.test.ts): nothing is read before `marketGate`. */
import { getTranslations } from 'next-intl/server'
import { Suspense, type JSX } from 'react'

import { Blotter } from '@/components/app/blotter'
import { MoreMenu, type MoreMenuItem } from '@/components/app/more-menu'
import { GhostTable } from '@/components/app/skeleton'
import type { Locale } from '@/i18n/routing'
import { exportHref } from '@/lib/queries/market/blotter'
import { marketHref, type MarketSeat, type MarketState } from '@/lib/queries/market/workspace'
import { MARKET_VIEWS, type MarketQuery } from '@/lib/queries/market/workspace-types'
import { routes } from '@/lib/routes'
import { settingsHref } from '@/lib/settings/sections'
import { marketGate } from '../_components/market-frame'
import { MoneyView } from '../_views/money'
import { RowsView } from '../_views/rows'

export async function MineRegion({ q, base, seat, follow = false, locale }: { q: MarketQuery; base: MarketState; seat: MarketSeat; follow?: boolean; locale: Locale }): Promise<JSX.Element | null> {
  const gate = await marketGate({ current: routes.market.root })
  if (!gate.ok) return null

  const w = await getTranslations('market-common')
  const view = q.view
  const open = q.sheet && q.id ? { sheet: q.sheet, id: q.id } : null
  /* Every signed text is Settings › Agreements (W4, B1-R). */
  const documents: MoreMenuItem = { label: w('views.documents'), href: settingsHref('agreements'), testId: 'more-documents' }
  /* "Capacities you follow" (0915): a seat that may sell now (`act.sell`). */
  const following: MoreMenuItem[] = follow ? [{ label: w('follow.title'), href: routes.market.follow(), testId: 'more-follow', marker: 'follow-link' }] : []
  const more: MoreMenuItem[] =
    view === 'money'
      ? [
          ...following,
          { label: w('views.export.ledger'), href: exportHref(locale, 'money', 'journal'), download: true, testId: 'more-export-ledger' },
          { label: w('views.export.payments'), href: exportHref(locale, 'money', 'settlements'), download: true, testId: 'more-export-payments' },
          { label: w('views.export.fees'), href: exportHref(locale, 'money', 'invoices'), download: true, testId: 'more-export-fees' },
          documents,
        ]
      : [
          ...following,
          { label: w('views.export.transfers'), href: exportHref(locale, 'transfers', view), download: true, testId: 'more-export-transfers' },
          ...(seat.ask || seat.quote
            ? [{ label: w('views.export.requests'), href: exportHref(locale, 'requests', seat.ask ? 'mine' : 'quote'), download: true, testId: 'more-export-requests' }]
            : []),
          documents,
        ]

  return (
    <Blotter
      heading={w('views.label')}
      tabsLabel={w('views.label')}
      tabs={MARKET_VIEWS.map((v) => ({ label: w(`views.${v}`), href: marketHref({ ...base, view: v, page: null }), current: v === view }))}
      more={<MoreMenu label={w('views.more')} items={more} name="transfers" />}
    >
      {/* Keyed on everything that changes the rows: an unkeyed boundary never shows its
          fallback again after the first view. */}
      <Suspense key={`${view}:${q.page}`} fallback={<GhostTable rows={10} cols={4} />}>
        {view === 'money' ? <MoneyView page={q.page} base={base} open={open} /> : <RowsView view={view} page={q.page} base={base} open={open} />}
      </Suspense>
    </Blotter>
  )
}
