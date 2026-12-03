/* /market/evidence/[packId] — answers 308 to its transfer's sheet (W2-L5; BUILD-SPEC §3.5
   "Evidence", §3.7).

   The proof of a transfer is part of the transfer: its record sheet's "Proof and documents"
   fold carries the pack's summary line, "Download (JSON)" and the signed documents, each opening
   its own page. So a pack's old address — a bookmark, a mail, an audit row that quotes it —
   lands there: the pack's slice is resolved AS A PARTY (the reader's own evidence read, RLS
   through `readerOf`), and the page answers with a permanent redirect to
   `routes.market.sheet('transfer', sliceId)`. It is a page-level redirect, not a RETIRED row
   (lib/routes.ts), because the destination depends on the pack.

   Anything else — signed out, not a customer seat, a malformed id, an unknown pack, a pack the
   reader is not a party to — is the one not-found sentence: "not yours" and "not there" are
   one answer. The canonical JSON stays at `./json` (routes.market.evidenceJson). */
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { EmptyState } from '@/components/app/empty-state'
import { permanentRedirect } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { isUuid } from '@/lib/ids'
import { evidenceView, readerOf } from '@/lib/queries/transfers/slice'
import { routes } from '@/lib/routes'
import { MarketFrame, marketGate } from '../../_components/market-frame'

export default async function EvidencePage({ params }: PageProps<'/[locale]/market/evidence/[packId]'>) {
  const { locale, packId } = await params
  setRequestLocale(locale)
  const x = await getTranslations('transfers')
  const current = routes.market.evidence(packId)
  const gate = await marketGate({ current })
  if (!gate.ok) {
    return (
      <MarketFrame locale={locale} current={current} title={x('evidencePage.title')}>
        {gate.view}
      </MarketFrame>
    )
  }

  const reader = readerOf(gate.session)
  const pack = reader && isUuid(packId) ? await evidenceView(reader, { packId }) : null
  if (pack) permanentRedirect({ href: routes.market.sheet('transfer', pack.sliceId), locale: locale as Locale })

  return (
    <MarketFrame locale={locale} current={current} title={x('evidencePage.title')}>
      <EmptyState sentence={x('evidencePage.notFound')} action={{ label: x('evidencePage.openMarket'), href: routes.market.root }} />
    </MarketFrame>
  )
}
