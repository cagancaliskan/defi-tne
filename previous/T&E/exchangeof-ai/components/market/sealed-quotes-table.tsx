'use client'
'use no memo' // React Compiler: DataTable's TanStack table returns unmemoisable functions (docs/adr/0001-pins.md)
/* <SealedQuotesTable> — the client half of <SealedQuotes> (./sealed-quotes.tsx, the server
   half, which is what pages import). `/market/rfq/[id]` (20 §4). Before the deadline: the
   word "sealed" and the count, never a price or a seller. At/after: every quote revealed with
   its 48h validity countdown, Accept/Decline per row — drawn only for a session that may
   accept (`mayAccept`, asked on the server with the session-aware `can()`, Wave 0 residual).

   Wave C: the revealed quotes were a second hand-rolled `py-2 pr-4` table with a rule under
   every row; they are now the product's one <DataTable>. The per-row action cell keeps its
   own `useActionState` pair — that is why <QuoteActions> is a component rather than a
   fragment: a row's hooks have to live in a component of their own. */
import { useActionState, useEffect, useRef } from 'react'
import { useTranslations } from 'next-intl'
import { useRouter } from '@/i18n/navigation'
import { acceptQuote, declineQuote } from '@/lib/actions/market-buyer/rfq'
import { isMarketBuyerRefusalCode, marketBuyerRefusalRule } from './refusals'
import { DataTable, type Column, type TableLabels } from '@/components/app/data-table'
import { StateChip } from '@/components/figure/state-chip'
import { quoteTone } from '@/components/figure/state-groups'
import { Money } from '@/components/figure/money'
import { Stamp } from '@/components/figure/stamp'
import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { Refusal } from '@/components/app/refusal'
import { Button } from '@/components/ui/button'
import { SubmitButton } from '@/components/app/submit-button'
import { Rate } from '@/components/figure/rate'
import { IDLE, type MarketBuyerState } from './action-state'
import type { QuoteState } from '@/domain/enums'
import { useIdempotencyKey } from './idempotency'

/** `sellerRef` is a per-request handle (`seller-1`, `seller-2`, … — SECURITY-R1 SEC-020a),
 *  never the seller's organisation id; nothing here renders it. */
export type RevealedQuoteRow = { id: string; sellerRef: string; sellerKybTier: string; price: string; currency: string; units: string; validUntil: string; state: string }
export type QuoteView = { sealed: true; n: number } | { sealed: false; quotes: RevealedQuoteRow[] }

export type SealedQuotesLabels = {
  sealed: string
  sealedNote: string
  price: string
  units: string
  seller: string
  validUntil: string
  state: string
  accept: string
  accepting: string
  decline: string
  declining: string
  accepted: string
  declined: string
  /** The confirmation step on Decline: what it does and what cannot be undone. */
  declineConfirmTitle: string
  declineConfirmConsequence: string
  declineKeep: string
  refusal: { label: string; rule: string; audited: string }
  refusalRule: Record<string, string>
  fallback: string
  empty: string
  /** The state chip's words, one per quote state (`market-common.quoteState.*`). The code
   *  rides in the chip's title; it is never the visible text (CLAUDE.md rule 10). */
  quoteState: Record<QuoteState, string>
}

function QuoteActions({ q, labels, mayAccept }: { q: RevealedQuoteRow; labels: SealedQuotesLabels; mayAccept: boolean }) {
  const [acceptState, acceptAction, acceptPending] = useActionState<MarketBuyerState, FormData>(acceptQuote, IDLE)
  const [declineState, declineAction, declinePending] = useActionState<MarketBuyerState, FormData>(declineQuote, IDLE)
  /* One key for the pair — Accept and Decline are one intent about this quote — rotated on
     RESULT IDENTITY (components/market/idempotency.ts, 22 Sep 2026). It rotated on a status
     change, so a refused Accept followed by a second refused Accept kept the spent key and
     the buyer was replayed the first refusal whatever had changed since. */
  const key = useIdempotencyKey(acceptState, declineState)

  const state = acceptState.status !== 'idle' ? acceptState : declineState
  /* Accept and Decline both assert `quote.accept` (lib/actions/market-buyer/rfq.ts); a
     session that does not hold it — another seat, or an impersonation, which only reads —
     is not offered two buttons that can only be refused. */
  const canAct = q.state === 'revealed' && mayAccept

  // Accepting creates a match and declining closes the quote; neither action revalidates a
  // path, so without this the row's state chip above still reads `revealed` afterwards and
  // the page disagrees with itself.
  const router = useRouter()
  const refreshed = useRef<MarketBuyerState | null>(null)
  useEffect(() => {
    if (state.status === 'ok' && refreshed.current !== state) {
      refreshed.current = state
      router.refresh()
    }
  }, [state, router])

  return (
    <span className="grid grid-cols-1 gap-1">
      {canAct && (
        <span className="flex gap-2">
          <form action={acceptAction}>
            <input type="hidden" name="quoteId" value={q.id} />
            <input type="hidden" name="idempotencyKey" value={key} />
            <Button type="submit" size="sm" disabled={acceptPending || declinePending}>
              {acceptPending ? labels.accepting : labels.accept}
            </Button>
          </form>
          <form action={declineAction}>
            <input type="hidden" name="quoteId" value={q.id} />
            <input type="hidden" name="idempotencyKey" value={key} />
            {/* Declining is final for this quote and for the seller who priced it: there is
                no path from `declined` back to `revealed`. One click was not enough room to
                say that. */}
            <ConfirmSubmit labels={{ title: labels.declineConfirmTitle, consequence: labels.declineConfirmConsequence, trigger: labels.decline, cancel: labels.declineKeep }}>
              <SubmitButton label={labels.decline} pendingLabel={labels.declining} size="sm" />
            </ConfirmSubmit>
          </form>
        </span>
      )}
      {state.status === 'ok' && <span role="status" className="text-caption text-foreground">{state === acceptState ? labels.accepted : labels.declined}</span>}
      {state.status === 'refused' && (
        <Refusal
          code={state.code}
          rule={isMarketBuyerRefusalCode(state.code) ? marketBuyerRefusalRule(state.code) : ''}
          message={labels.refusalRule[state.code] ?? labels.fallback}
          auditId={state.ref}
          labels={labels.refusal}
        />
      )}
      {state.status === 'error' && <span className="text-caption text-destructive">{labels.fallback}</span>}
    </span>
  )
}

export function SealedQuotesTable({
  view,
  labels,
  tableLabels,
  observedAt,
  mayAccept,
}: {
  view: QuoteView
  labels: SealedQuotesLabels
  tableLabels: TableLabels
  observedAt: string
  /** The session may accept or decline a quote (`quote.accept`), asked on the server. */
  mayAccept: boolean
}) {
  /* THE SELLER'S TIER BY NAME. The seller chip read "Seller" on every row — the column's
     header again — so the one fact a revealed quote says about an anonymous seller, which
     tier its identity file stands at, was only in `title` (ADR-0010 §7). The chip's words
     are now that tier's own name from the ladder (/onboarding/kyb): Seller, Contributor.
     Read here rather than handed in with `labels`, because the tier is known per row and the
     ladder is four names the client provider already carries. A code with no name shows
     as itself. An attribute, so grey. */
  const o = useTranslations('onboarding')
  const tierName = (tier: string) => (o.has(`kyb.tiers.${tier.toLowerCase()}.name`) ? o(`kyb.tiers.${tier.toLowerCase()}.name`) : tier)

  if (view.sealed) {
    return (
      <p className="r border border-dashed border-border px-4 py-3" data-sealed-count={view.n}>
        {labels.sealed} · <Rate v={String(view.n)} unit="count" decimals={0} />
        <span className="ml-2 text-muted-foreground">{labels.sealedNote}</span>
      </p>
    )
  }

  if (view.quotes.length === 0) {
    return <p className="text-muted-foreground">{labels.empty}</p>
  }

  const columns: Column<RevealedQuoteRow>[] = [
    { id: 'seller', header: labels.seller, width: '22ch', accessor: (q) => <StateChip code={q.sellerKybTier} gloss={tierName(q.sellerKybTier)} /> },
    { id: 'price', header: labels.price, width: '24ch', align: 'right', accessor: (q) => <Money v={q.price} currency={q.currency as 'USD' | 'TRY'} decimals={10} /> },
    { id: 'units', header: labels.units, width: '14ch', align: 'right', accessor: (q) => <span className="tabular-nums">{q.units}</span> },
    { id: 'validUntil', header: labels.validUntil, width: '24ch', accessor: (q) => <Stamp iso={q.validUntil} className="text-caption text-muted-foreground" /> },
    { id: 'state', header: labels.state, width: '20ch', accessor: (q) => <StateChip code={q.state} gloss={Object.hasOwn(labels.quoteState, q.state) ? labels.quoteState[q.state as QuoteState] : '—'} tone={quoteTone(q.state)} /> },
    { id: 'act', header: '', width: '26ch', accessor: (q) => <QuoteActions q={q} labels={labels} mayAccept={mayAccept} /> },
  ]

  return <DataTable columns={columns} rows={view.quotes} rowKey={(q) => q.id} caption={{ observedAt }} labels={tableLabels} where="market:rfq:quotes" density="relaxed" />
}
