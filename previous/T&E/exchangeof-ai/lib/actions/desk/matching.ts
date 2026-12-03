'use server'
/* `/desk/matching/[listingId]` — the desk makes a Mode 1 match (20 §4 Mode 1; P5B-desk.md
   build item 5) through the Transfers core, never around it.

   This file is a door (WAVE3-FIX; `lib/actions/transfers/doors.ts`): the desk guard (session,
   `desk.match.create`, zod, idempotency key, the desk audit row) and then
   `createMatch` (`lib/actions/transfers/core/match.ts`), which in ONE transaction:
   refuses a listing that is not `listed` or a suspended seller; checks ADR-04 buyer
   eligibility server-side (T1+, verified payment method, mirror-intermediation
   acknowledgement, the buyer's own provider account, the NDA where the buyer pays provider
   billing); re-polls the attestation (20 §8 A1); applies the 20% buyer concentration cap
   (08 §2.1); recomputes the UBO overlap from UBO hashes, payout destination and corporate
   domain (20 §8 A6 — a client-sent `uboOverlap` field is stripped by the schema); inserts
   the slice (units reserved, A3) and the match with its corridor snapshot; and assesses the
   fee (20 §6) so the slice can later be finalised, settled and printed.

   The price and the units are decimal strings (CLAUDE.md rule 3). Never a reservation
   value or a recommended tick reaches this file or the page it serves (ADR-18; 20 §5). */
import { revalidatePath } from 'next/cache'
import type { z } from 'zod'

import { actorFromSession } from '@/lib/actions/transfers/actor'
import { createMatch } from '@/lib/actions/transfers/core/match'
import { DeskMatchInput, toDeskState } from '@/lib/actions/transfers/doors'
import { routes } from '@/lib/routes'
import { guarded, type Handler } from './guard'
import type { DeskActionState } from '@/components/desk/action-state'

const handler: Handler<z.output<typeof DeskMatchInput>, DeskActionState> = async ({ session, input }) => {
  const outcome = await createMatch(
    {
      listingId: input.listingId,
      buyerTenantId: input.buyerTenantId,
      pricePerUnit: input.pricePerUnit,
      priceMode: 'desk',
      units: input.units,
    },
    actorFromSession(session, input.idempotencyKey),
  )
  if (outcome.status === 'ok') {
    revalidatePath(routes.desk.transfers)
    revalidatePath(routes.desk.root)
  }
  return toDeskState(outcome, 'sliceId')
}

export async function createMatchAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded({ action: 'desk.matching.match_created', permission: 'desk.match.create', schema: DeskMatchInput, form }, handler)
}
