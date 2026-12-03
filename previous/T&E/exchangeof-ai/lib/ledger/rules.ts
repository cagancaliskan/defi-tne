/* Posting rules for a transfer. 05 §4.4; 19 §2 (the money flow); 20 §6 (the fee is never
   on this path); Invariant 2 (payout = |transfer amount|, never netted).

   Three movements, one currency each, keyed by the settlement id so a retried step posts
   once:

     collect   the processor receives the payer's money on the payee's behalf
                 Dr processor_clearing (platform, counterparty = payer)
                 Cr seller_payable     (payee,    counterparty = payer)
     payout    the processor pays the payee what it is owed — the whole amount
                 Dr seller_payable     (payee,    counterparty = payer)
                 Cr processor_clearing (platform, counterparty = payer)
     refund    the reversal of the collection (`reverseJournal`), never a new invention

   After a payout the payee's account nets to zero and so does clearing: T&E held nothing
   at any point, which is Invariant 1 read off the ledger. The T&E fee does not appear —
   it is invoiced separately (`fee_invoice`), and a fee line here would be the netting 20 §6
   forbids. Pure: no I/O, so the unit tests pin the shapes. */
import { dec, type DecimalLike } from '@/domain/decimal'
import type { AccountKey, Posting } from './index'

export interface SettlementForLedger {
  settlementId: string
  sliceId: string
  payerTenantId: string
  payeeTenantId: string
  /** Signed transfer amount; the ledger moves its absolute value (a negative transfer
   *  price means the SELLER pays, which the payer/payee pair already says). */
  transferAmount: DecimalLike
  currency: string
}

export function settlementLedgerKeys(s: SettlementForLedger): { clearing: AccountKey; payable: AccountKey } {
  return {
    clearing: { tenantId: null, counterpartyTenantId: s.payerTenantId, currency: s.currency, type: 'processor_clearing' },
    payable: { tenantId: s.payeeTenantId, counterpartyTenantId: s.payerTenantId, currency: s.currency, type: 'seller_payable' },
  }
}

/* ── The entry's kind ──────────────────────────────────────────────────────────────────
   Every entry a settlement posts is keyed `<kind>:<settlement id>`: collect and payout
   below, refund in `refundInTx` (lib/actions/transfers/core/settlement.ts). The key is
   UNIQUE and NOT NULL (0010_ledger.sql) and the ledger is insert-only, so the kind a
   writer named is the kind a reader gets back, for every row ever written.
   lib/jobs/recon.ts already classifies entries this way (`like 'collect:%'`).

   Proof there is no fourth kind (debt #39, 23 Sep 2026): every write is `postJournal`
   (lib/ledger/index.ts). Its production callers are exactly three — collect (consent.ts,
   `collectPosting`), payout (settlement.ts, `payoutPosting`) and refund (settlement.ts,
   `reverseJournal`, which always sets `reverses_entry_id`). `fxCross` has no production
   caller and the seed posts no ledger row (db/seed/transfers.ts). A refund's REASON is not
   in its key: it is the `raw.reason` of the refund's payment event, which carries the same
   key (lib/queries/transfers/org.ts joins the two, refunds only). */
export const LEDGER_ENTRY_KIND = ['collect', 'payout', 'refund'] as const
export type LedgerEntryKind = (typeof LEDGER_ENTRY_KIND)[number]

/** The idempotency key of a settlement's entry of `kind`: the one place its shape is written. */
export function entryKey(kind: LedgerEntryKind, settlementId: string): string {
  return `${kind}:${settlementId}`
}

const ENTRY_KEY = new RegExp(`^(${LEDGER_ENTRY_KIND.join('|')}):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`)

/** The kind an entry was posted as, read back from its key. Null for any other shape: an
 *  fx leg (`…:out`), a hand-inserted fixture, a writer not named here. Never guessed. */
export function entryKindOf(idempotencyKey: string): LedgerEntryKind | null {
  const m = ENTRY_KEY.exec(idempotencyKey)
  return m ? (m[1] as LedgerEntryKind) : null
}

export function collectPosting(s: SettlementForLedger): Posting {
  const { clearing, payable } = settlementLedgerKeys(s)
  const amt = dec(s.transferAmount).abs()
  return {
    idempotencyKey: entryKey('collect', s.settlementId),
    currency: s.currency,
    description: `funds collected on consent for slice ${s.sliceId} (ADR-04)`,
    externalRef: s.sliceId,
    lines: [
      { account: clearing, debit: amt, memo: 'collected by the processor' },
      { account: payable, credit: amt, memo: 'owed to the payee' },
    ],
  }
}

export function payoutPosting(s: SettlementForLedger): Posting {
  const { clearing, payable } = settlementLedgerKeys(s)
  const amt = dec(s.transferAmount).abs()
  return {
    idempotencyKey: entryKey('payout', s.settlementId),
    currency: s.currency,
    description: `payout for slice ${s.sliceId} — the whole amount, never netted (Invariant 2)`,
    externalRef: s.sliceId,
    lines: [
      { account: payable, debit: amt, memo: 'paid to the payee' },
      { account: clearing, credit: amt, memo: 'released by the processor' },
    ],
  }
}
