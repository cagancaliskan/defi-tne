/* <SealedQuotes> — the revealed (or still sealed) quotes on a request, `/market/rfq/[id]`
   (20 §4). The SERVER half: it asks the two things only the server knows and hands the rest
   to <SealedQuotesTable> (./sealed-quotes-table.tsx, the client half with the row actions).

   WHY A SERVER HALF (Wave 0 residual, verdict 4-1 #4; Wave 1, 24 Sep 2026). Accept and
   Decline were drawn for every revealed quote whatever the session could do, and an
   impersonated buyer officer who pressed Accept met `impersonation_refused` as a bare code:
   the map the page builds had no sentence for it, and the row fell back to the code itself.
     · `mayAccept` is the verb both actions assert, `quote.accept`, through the session-aware
       `can()` (`seatCan`, lib/auth/access.ts) — so an impersonation, which only reads, is
       not offered the two buttons at all;
     · the refusal map always carries `impersonation_refused` (market-buyer.refusals), and a
       code with no sentence falls back to the page's sentence, never to the code (the code
       is in the refusal's Details fold).
   The page's own labels win where it passes a sentence for the same code. Pages import this
   file; nothing about their props changed. */
import { getTranslations } from 'next-intl/server'

import { seatCan } from '@/lib/auth/access'
import type { TableLabels } from '@/components/app/data-table'
import { SealedQuotesTable, type QuoteView, type SealedQuotesLabels } from './sealed-quotes-table'

export type { QuoteView, RevealedQuoteRow, SealedQuotesLabels } from './sealed-quotes-table'

export async function SealedQuotes({ view, labels, tableLabels, observedAt }: { view: QuoteView; labels: SealedQuotesLabels; tableLabels: TableLabels; observedAt: string }) {
  const [may, b] = await Promise.all([seatCan(), getTranslations('market-buyer')])
  return (
    <SealedQuotesTable
      view={view}
      tableLabels={tableLabels}
      observedAt={observedAt}
      mayAccept={may('quote.accept')}
      labels={{ ...labels, refusalRule: { impersonation_refused: b('refusals.impersonation_refused'), ...labels.refusalRule } }}
    />
  )
}
