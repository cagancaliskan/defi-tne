'use server'
/* Server Actions: the match (20 §3–§5; ADR-04). The session is the first thing read
   (`runForm`), zod is the boundary, the client idempotency key is required, and the
   operation asserts `quote.accept` and the relationship. Registered in ./registry.ts.

   There is no generic "create a match" action any more (SECURITY-R1 SEC-067). The one this
   file exported was reachable by no page, and it let a buyer post a match at a price of its
   own choosing — Mode 2 and Mode 3 prices are the market's (a quote, a posted ask), never
   the buyer's. A match is made through a door that fixes the price's source: the desk's
   Mode 1 form (lib/actions/desk/matching.ts), a buyer accepting a quote (below, and
   lib/actions/market-buyer/rfq.ts) or lifting an ask (lib/actions/market-buyer/browse.ts). */
import { z } from 'zod'
import { acceptQuoteAndMatch, type MatchOutcome } from './core/match'
import { runForm } from './form'
import type { TransferState } from './state'

const uuid = z.string().uuid()

const AcceptQuote = z.object({ idempotencyKey: z.string().min(8), quoteId: uuid })

export async function acceptQuoteAndMatchAction(_prev: TransferState<MatchOutcome>, form: FormData): Promise<TransferState<MatchOutcome>> {
  return runForm(AcceptQuote, form, (i, actor) => acceptQuoteAndMatch(i, actor))
}
