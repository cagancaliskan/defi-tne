/* <FollowSheet> — `/market?sheet=follow`, "Capacities you follow" (Round 3 · Stage 6, lane C;
   plan Part 4d; 0915 `market.want`).

   A seat that sells is told when a buyer asks for prices on an instrument it follows. The sheet is
   one sentence — "Tell me when this is requested" — and one row per instrument OPEN on the board
   that takes requests for prices (a rule in force that is not refused in writing, priced `rfq`:
   Bedrock never appears, nor one a request cannot be opened on), each the instrument's
   name and one switch (components/market/follow-switch.tsx, side `sell`). Nothing else: no count,
   no history, no other seller. The switch writes the reader's own row and nobody else's.

   READS. The board staff-shaped (`instrumentBoard`, market-wide by nature — the same rules every
   eligible reader sees), the reader's own switches in their own TENANT session (`myWants`). Only a
   session that may sell now (`can(session, 'listing.create')`) is offered the switches; any other
   reader of the URL is told the sheet is not theirs, in one sentence. */
import { getTranslations } from 'next-intl/server'
import { Suspense } from 'react'

import { EmptyState } from '@/components/app/empty-state'
import { RouteSheet } from '@/components/app/route-sheet'
import { GhostRecord } from '@/components/app/skeleton'
import { FollowSwitch } from '@/components/market/follow-switch'
import type { InstrumentKind } from '@/domain/enums'
import { can } from '@/lib/auth/access'
import { clock } from '@/lib/clock'
import { myWants } from '@/lib/market/wants'
import { instrumentBoard } from '@/lib/queries/market-buyer/instruments'
import { asMarketReader } from '@/lib/queries/market-buyer/sql'
import { instrumentLabel } from '@/lib/ui/labels'
import type { MarketSheetProps } from './types'

export async function FollowSheet(p: MarketSheetProps) {
  const w = await getTranslations('market-common')
  const c = await getTranslations('common')
  return (
    <RouteSheet kind="follow" id="" closeHref={p.closeHref} title={w('follow.title')} description={w('follow.requested')} closeLabel={c('sheet.close')}>
      {/* The sheet's one template marker (T3, e2e/budgets.ts S06f), whichever sentence or list
          the body draws: without it the budget gate measured air (Round 3 gate, 10 Oct 2026). */}
      <div data-template="record">
        <Suspense key="follow" fallback={<GhostRecord rows={4} cols={1} />}>
          <FollowBody {...p} />
        </Suspense>
      </div>
    </RouteSheet>
  )
}

async function FollowBody({ session, tenant }: MarketSheetProps) {
  const w = await getTranslations('market-common')
  const root = await getTranslations()
  if (!can(session, 'listing.create')) return <EmptyState sentence={w('follow.notYours')} />

  const now = clock().iso()
  const [board, mine] = await Promise.all([asMarketReader((tx) => instrumentBoard(tx, now)), myWants(tenant)])
  const open: InstrumentKind[] = []
  for (const card of board) if (card.status === 'open' && card.priceMode === 'rfq' && !open.includes(card.instrument)) open.push(card.instrument)
  if (open.length === 0) return <EmptyState sentence={w('capacity.none')} />

  const labels = {
    saved: w('follow.saved'),
    refused: {
      instrument_not_open: w('follow.refused.instrument_not_open'),
      impersonation_refused: w('follow.refused.impersonation_refused'),
      permission_denied: w('follow.refused.permission_denied'),
    },
    fallback: w('follow.failed'),
  }
  return (
    <ul className="m-0 flex list-none flex-col p-0" data-follow-list="">
      {open.map((i) => (
        <li key={i} className="flex items-center border-b border-border py-3 last:border-b-0">
          <FollowSwitch side="sell" instrument={i} following={mine.sell.has(i)} labels={{ ...labels, label: instrumentLabel(root, i) }} />
        </li>
      ))}
    </ul>
  )
}
