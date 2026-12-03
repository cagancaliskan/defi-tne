/* <MarketSheet> — the one dispatcher for the sheets over /market (W2 C0; BUILD-SPEC §3.0).

   The switch moved here verbatim from market/page.tsx, so the page (W2-L3's) and the sheets
   (W2-L5's) meet at one frozen seam, `MarketSheetProps` (./types.ts):
     · transfer, request — need an id; any string opens the sheet, which answers a malformed
       one with its E0 sentence (plan §2.3);
     · activity — the id-less chart at full size, from `i` and `range`: it reads its own data
       (W2-L5), so the page passes nothing for it (the C0 `activity` bridge went at the W2 closing gate);
     · buy, ask — the Buy and Ask-for-prices flows (W2-L5). The documents sheet is retired (W4,
       B1-R): every signed text is Settings › Agreements, and the Market answers `?sheet=documents`
       with a 308 there;
     · follow — the seller's "Capacities you follow" (Round 3 · Stage 6, 0915): id-less, it reads
       the board and the reader's own switches itself.
   Every sheet reads through the reader's own session, inside its own keyed <Suspense>. */
import { ActivitySheet } from './activity'
import { AskSheet } from './ask'
import { BuySheet } from './buy'
import { FollowSheet } from './follow'
import { RequestSheet } from './request'
import { TransferSheet } from './transfer'
import type { MarketSheetProps } from './types'

export type { MarketSheetKind, MarketSheetProps } from './types'
export { MARKET_SHEET_KINDS } from './types'

export async function MarketSheet(p: MarketSheetProps) {
  switch (p.kind) {
    case 'transfer':
      return p.id !== null ? <TransferSheet id={p.id} closeHref={p.closeHref} locale={p.locale} session={p.session} tenant={p.tenant} /> : null
    case 'request':
      return p.id !== null ? <RequestSheet id={p.id} closeHref={p.closeHref} locale={p.locale} session={p.session} tenant={p.tenant} /> : null
    case 'activity':
      return <ActivitySheet {...p} />
    case 'buy':
      return <BuySheet {...p} />
    case 'ask':
      return <AskSheet {...p} />
    case 'follow':
      return <FollowSheet {...p} />
  }
}
