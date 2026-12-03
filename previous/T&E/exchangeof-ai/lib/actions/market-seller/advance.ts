/* Moving a signed listing along the chain — every move through P5-E's `transition()`.

   ADR-01: `lib/actions/lifecycle/transition.ts` is the only writer of `market.listing.state`.
   This file never updates a state column. It asks for `attested`, then `kyb_cleared`, then
   `consent_precheck`, then `listed`, and stops at the first refusal, which it returns with
   the reason code and corpus rule the transition service (or the database trigger behind
   it) produced.

   What a refusal MEANS is decided here (`rules`/`refusals.isTerminalRefusal`): a refusal
   that time cannot repair — a class refused in writing, an empty corridor, a red screen —
   takes the listing out through `rejected` with its documented reason code; anything else
   (a KYB tier compliance has not raised yet, an amber review still open, a stale poll)
   HOLDS the listing where it stands, and the listing detail page says what it waits for.

   NOT `"use server"`: it takes a transition context, which only an action may build. */
import type { ListingState } from '@/domain/enums'
import { transition } from '@/lib/actions/lifecycle/transition'
import type { TransitionCtx } from '@/lib/actions/lifecycle/types'
import { rejectionReasonFor } from './refusals'

const CHAIN: readonly ListingState[] = ['intake', 'attested', 'kyb_cleared', 'consent_precheck', 'listed']

export type AdvanceOutcome =
  | { kind: 'listed'; state: 'listed' }
  | { kind: 'held'; state: ListingState; code: string; rule: string; detail?: string }
  | { kind: 'rejected'; state: 'rejected'; code: string; rule: string; detail?: string }
  | { kind: 'not_advanceable'; state: ListingState }

export async function advanceListing(listingId: string, from: ListingState, ctx: TransitionCtx): Promise<AdvanceOutcome> {
  const start = CHAIN.indexOf(from)
  if (start === -1) return { kind: 'not_advanceable', state: from }
  let state: ListingState = from

  for (const to of CHAIN.slice(start + 1)) {
    const r = await transition('listing', listingId, to, stepCtx(ctx, to))
    if (r.ok) {
      state = to
      continue
    }
    const reason = rejectionReasonFor(r.reasonCode)
    if (reason) {
      const out = await rejectListing(listingId, reason, ctx)
      if (out.ok) return { kind: 'rejected', state: 'rejected', code: r.reasonCode, rule: r.corpusRule, detail: r.detail }
    }
    return { kind: 'held', state, code: r.reasonCode, rule: r.corpusRule, detail: r.detail }
  }
  return { kind: 'listed', state: 'listed' }
}

/** A `rejected` exit with its documented reason (the `g_rejected` guard refuses any other). */
export async function rejectListing(listingId: string, reason: string, ctx: TransitionCtx): Promise<{ ok: boolean; code?: string }> {
  const r = await transition('listing', listingId, 'rejected', stepCtx(ctx, 'rejected'), { reason, payload: { reason } })
  return r.ok ? { ok: true } : { ok: false, code: r.reasonCode }
}

function stepCtx(ctx: TransitionCtx, to: string): TransitionCtx {
  // One client key per wizard submit; the transition service suffixes kind/id/to itself, but a
  // retried "advance" after a KYB change must be allowed to try again, so the key is scoped
  // to the intent AND the target, never reused across two different submits.
  return ctx.idempotencyKey ? { ...ctx, idempotencyKey: `${ctx.idempotencyKey}:${to}` } : ctx
}
