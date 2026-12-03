/* The buyer's confirmation, as the transfer sheet reads it (DECISIONS-SPEC D4;
   decisions/buyer-confirm.md §4.7, §8). One read, shaped per READER, in the sheet's own tenant
   transaction (`asBuyerTenant` — the reader's own session and RLS):

     · `holder`  — a person at the buyer who can buy for it: the terms and the organisation's name
                   the act is signed for, the deadline; after the decision who decided and when,
                   the signed document, and a decline's reason. The act's exact words are not
                   carried here: <BuyerConfirmAct> builds them with `confirmationText(locale, …)`
                   (lib/transfers/confirmation-text.ts) — the one source the action checks against;
     · `buyer`   — anyone else at the buyer: the state and the deadline, the names of the people
                   who can confirm (`names`), and once decided who decided and when (their own
                   company's fact);
     · `seller`  — the deadline of a PENDING confirmation and nothing else (answer 5): the seller's
                   session cannot read the table at all (0606 §7, buyer-only), so the date comes
                   through the one DEFINER door that answers it (`market.buyer_confirmation_due`).
                   SEC2-036 (0608): that door answers the DATE (`due_on`), never the instant — the
                   end of the day in the buyer's own timezone told the seller where the buyer is.
                   So the seller's shape carries `dueOn` (YYYY-MM-DD, rendered `dateOnly`) and no
                   `dueAt`; the buyer's readers keep the instant.

   Null when there is none to show — no confirmation was asked for, or (seller) it is no longer
   pending: the slice's own exit then says the transfer ended. */
import type { BuyerConfirmationState, DeclineReason } from '@/domain/lifecycle/buyer-confirmation'
import { dec } from '@/domain/decimal'
import type { Tx } from '@/lib/db/withSession'
import { authorityHoldersOf } from '@/lib/queries/auth/authority'
import { one, raw, toIso } from '@/lib/queries/transfers/sql'

export type SheetConfirmationReader = 'holder' | 'buyer' | 'seller'

type SheetConfirmationFacts = {
  state: BuyerConfirmationState
  /** Holder only: the terms the act carries — decimal strings, formatted by the page. */
  terms?: { pricePerUnit: string; currency: string; units: string; unit: string; total: string; billingMoves: boolean }
  /** Holder only: the organisation the act is signed for, as the act's words name it. */
  org?: string
  /** Buyer (not holder): who can confirm, names only. */
  names?: string[]
  decidedByName?: string
  decidedAt?: string
  /** The signed confirmation document (`core.document`), once confirmed. */
  documentId?: string
  declineReason?: DeclineReason | null
}

/** Per reader. The buyer's people read the deadline as an INSTANT; the seller reads its DATE only
 *  (SEC2-036), which is timezone-invariant and says nothing about where the buyer is. */
export type SheetConfirmation =
  | (SheetConfirmationFacts & {
      reader: 'holder' | 'buyer'
      /** ISO instant: the end of the buyer's second business day, in its own timezone. */
      dueAt: string
      dueOn?: undefined
    })
  | (SheetConfirmationFacts & {
      reader: 'seller'
      /** YYYY-MM-DD: the buyer's second business day (`<Stamp mode="dateOnly">`). */
      dueOn: string
      dueAt?: undefined
    })

type Row = {
  state: BuyerConfirmationState
  due_at: string | Date
  buyer_tenant_id: string
  price_per_unit: string
  currency: string
  units: string
  unit: string
  billing_moves: boolean
  decided_at: string | Date | null
  decided_by_name: string | null
  document_id: string | null
  decline_reason: DeclineReason | null
  org: string | null
}

/** The confirmation of `sliceId` as `reader` may see it, or null when there is none. */
export async function confirmationForSheet(tx: Tx, sliceId: string, reader: SheetConfirmationReader): Promise<SheetConfirmation | null> {
  if (reader === 'seller') {
    // The date as the database's own text: no Date round trip through the process timezone.
    const due = await one<{ due_on: string | null }>(tx, raw`select market.buyer_confirmation_due(${sliceId}::uuid)::text as due_on`)
    const dueOn = due?.due_on ?? null
    return dueOn ? { reader, state: 'pending', dueOn } : null
  }

  // The buyer's own row (0606 party_rw: the buyer's session reads it, nobody else's does).
  const r = await one<Row>(
    tx,
    raw`select bc.state, bc.due_at, bc.buyer_tenant_id::text as buyer_tenant_id,
               bc.price_per_unit::text as price_per_unit, trim(bc.currency) as currency, bc.units::text as units, bc.unit,
               bc.billing_moves, bc.decided_at, register.member_name(bc.decided_by) as decided_by_name,
               bc.document_id::text as document_id, bc.decline_reason, t.display_name as org
          from market.buyer_confirmation bc
          left join core.tenant t on t.id = bc.buyer_tenant_id
         where bc.slice_id = ${sliceId}::uuid`,
  )
  if (!r) return null
  const dueAt = toIso(r.due_at) as string
  const decided = {
    ...(r.decided_at ? { decidedAt: toIso(r.decided_at) as string } : {}),
    ...(r.decided_by_name ? { decidedByName: r.decided_by_name } : {}),
    ...(r.document_id ? { documentId: r.document_id } : {}),
    declineReason: r.decline_reason,
  }

  if (reader === 'holder') {
    return {
      reader,
      state: r.state,
      dueAt,
      terms: {
        pricePerUnit: r.price_per_unit,
        currency: r.currency,
        units: r.units,
        unit: r.unit,
        total: dec(r.price_per_unit).times(dec(r.units)).toDP(6).toString(),
        billingMoves: r.billing_moves,
      },
      org: r.org ?? '',
      ...decided,
    }
  }

  // Anyone else at the buyer: who can confirm, by name (never a role, R30), while it waits.
  const names = r.state === 'pending' ? (await authorityHoldersOf(r.buyer_tenant_id)).buy.map((h) => h.name) : undefined
  return { reader, state: r.state, dueAt, ...(names ? { names } : {}), ...decided }
}
