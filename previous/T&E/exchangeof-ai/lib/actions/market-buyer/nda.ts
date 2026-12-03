'use server'
/* `/market/nda` — the buyer-tenant-scoped NDA acceptance that gates `provider_billing_
   to_buyer` on `/market/browse` (20 §2; this package's `db/migrations/0501_market_buyer.
   sql`). Modelled as a click-to-accept, versioned record — the same shape as `core.
   acknowledgement` (P2's onboarding acknowledgements) rather than a full `Esign` envelope
   round-trip: 20 §2 names the outcome ("qualified buyers under NDA") and not a signer/
   countersigner exchange, and every other versioned consent in the system that is a single
   party's own acceptance (not a two-party letter) is recorded this way. Documented as a
   simplification against the brief's literal "via Esign" in this package's report.

   25 Sep 2026 (W2-L7; DECISIONS-SPEC D11, R32): the confidentiality agreement is a binding text,
   and a personal account's version of it is not in force until counsel approves it — so a
   personal account is refused `personal_texts_pending` first, before anything is written.

   Round 3 · Stage 5 (lane B): the acceptance's body lives in ./steps.ts (`acceptNdaRow`), shared
   with the Buy sheet's one submit (`buyAction`), which writes the same row and audit row. */
import { z } from 'zod'
import { requirePersonalTextsSignable } from '@/lib/auth/personal-texts'
import { Refused, guardedMarketBuyer } from './guard'
import { ok, type MarketBuyerState } from '@/components/market/action-state'
import { acceptNdaRow } from './steps'

const schema = z.object({ idempotencyKey: z.string().min(1) })

export async function acceptNda(_prev: MarketBuyerState, form: FormData): Promise<MarketBuyerState> {
  return guardedMarketBuyer({ action: 'market_buyer.nda.accept', permission: 'nda.accept', schema, form, resource: 'buyer_nda_acceptance' }, async ({ session, tenant, audit }) => {
    requirePersonalTextsSignable(session, (code) => {
      throw new Refused(code)
    })
    // Append-only (0017; 0023): the body is shared with the Buy sheet's one submit (./steps.ts).
    await acceptNdaRow({ session, tenant, audit })
    return ok('accepted')
  })
}
