'use server'
/* "Capacities I want" — follow, unfollow, and "Got it" (Round 3 · Stage 6, lane C; plan Part 4d;
   0915 `market.want`).

   ONE PERSON'S OWN SWITCHES. Each writes the reader's own row in `market.want` and nobody else's
   (RLS `tenant_id = core.current_tenant() and user_id = core.current_user()`, in a TENANT session),
   the way "Email me weekly" writes `register.digest_preference` (lib/actions/register/digest.ts).

     followOfferedAction    "Tell me when this is offered" — the capacity region, a buying seat
                            (`quote.accept`) at Buy verification (T1) or above; side `buy`
     followRequestedAction  "Tell me when this is requested" — the Market's "Capacities you
                            follow" sheet, a selling seat (`listing.create`); side `sell`
     capacitySeenAction     "Got it" on the bell / Home row: stamps `seen_at` on the person's own
                            row, so the row goes until the next notice

   Both follow actions take `on` / `off`: on inserts (a second "on" is a no-op), off DELETES —
   unfollowing leaves nothing behind. Turning one on refuses an instrument the board does not have
   open (`instrument_not_open` — a rule refused in writing, Bedrock, or none in force); turning one
   off never refuses, so a person can always stop the mail. The audit row is the guard's own, named
   for what happened (`market.want.follow` | `market.want.unfollow`).

   "Got it" rides `register.read` — every customer seat holds it, and the row is the reader's own
   by RLS — and so refuses an impersonated session itself (`impersonation_refused`): an operator
   never changes what a customer is shown. */
import { z } from 'zod'

import { INSTRUMENT_KIND } from '@/domain/enums'
import { instrumentBoard } from '@/lib/queries/market-buyer/instruments'
import { asBuyerTenant, asMarketReader, raw, rows } from '@/lib/queries/market-buyer/sql'
import { clock } from '@/lib/clock'
import type { TenantContext } from '@/lib/auth/session'
import { guardedWant, WantRefused, type WantState } from './guard'

const FollowInput = z.object({
  instrument: z.enum(INSTRUMENT_KIND),
  on: z.enum(['on', 'off']),
  idempotencyKey: z.string().min(8),
})

const SeenInput = z.object({
  wantId: z.string().uuid(),
  idempotencyKey: z.string().min(8),
})

const TIER_RANK = { T0: 0, T1: 1, T2: 2, T3: 3 } as const

/** Is `instrument` open on the board now — a rule in force that is not refused in writing?
 *  `rfqOnly`: and does it take requests for prices (`priceMode` rfq)? A request can be opened
 *  on no other (rfq.ts `instrument_not_rfq`), so a seller's follow on one could never fire. */
async function instrumentOpen(instrument: string, rfqOnly = false): Promise<boolean> {
  const now = clock().iso()
  const board = await asMarketReader((tx) => instrumentBoard(tx, now))
  return board.some((c) => c.instrument === instrument && c.status === 'open' && (!rfqOnly || c.priceMode === 'rfq'))
}

/** On: the person's own row (a second "on" changes nothing). Off: the row is deleted. */
async function setWant(tenant: TenantContext, instrument: string, side: 'buy' | 'sell', on: boolean): Promise<void> {
  await asBuyerTenant(tenant, (tx) =>
    on
      ? rows(
          tx,
          raw`insert into market.want (tenant_id, user_id, instrument, side)
              values (${tenant.tenantId}::uuid, ${tenant.userId}::uuid, ${instrument}::market.instrument_kind, ${side})
              on conflict (tenant_id, user_id, instrument, side) do nothing`,
        )
      : rows(
          tx,
          raw`delete from market.want
               where tenant_id = ${tenant.tenantId}::uuid and user_id = ${tenant.userId}::uuid
                 and instrument = ${instrument}::market.instrument_kind and side = ${side}`,
        ),
  )
}

/** "Tell me when this is offered" — a buying seat, side `buy`. */
export async function followOfferedAction(_prev: WantState, form: FormData): Promise<WantState> {
  const on = form.get('on') === 'on'
  return guardedWant(
    { action: on ? 'market.want.follow' : 'market.want.unfollow', permission: 'quote.accept', schema: FollowInput, form, resource: 'want:buy' },
    async ({ tenant, input }) => {
      const wanted = input.on === 'on'
      if (wanted) {
        if (TIER_RANK[tenant.kybTier] < TIER_RANK.T1) throw new WantRefused('tier_required')
        if (!(await instrumentOpen(input.instrument))) throw new WantRefused('instrument_not_open', input.instrument)
      }
      await setWant(tenant, input.instrument, 'buy', wanted)
      return { status: 'ok', code: wanted ? 'following' : 'not_following' }
    },
  )
}

/** "Tell me when this is requested" — a selling seat, side `sell`. */
export async function followRequestedAction(_prev: WantState, form: FormData): Promise<WantState> {
  const on = form.get('on') === 'on'
  return guardedWant(
    { action: on ? 'market.want.follow' : 'market.want.unfollow', permission: 'listing.create', schema: FollowInput, form, resource: 'want:sell' },
    async ({ tenant, input }) => {
      const wanted = input.on === 'on'
      if (wanted && !(await instrumentOpen(input.instrument, true))) throw new WantRefused('instrument_not_open', input.instrument)
      await setWant(tenant, input.instrument, 'sell', wanted)
      return { status: 'ok', code: wanted ? 'following' : 'not_following' }
    },
  )
}

/** "Got it" on a capacity row: the person's own row, seen now. */
export async function capacitySeenAction(_prev: WantState, form: FormData): Promise<WantState> {
  return guardedWant({ action: 'market.want.seen', permission: 'register.read', schema: SeenInput, form }, async ({ session, tenant, input }) => {
    if ((session.impersonatedBy ?? null) !== null) throw new WantRefused('impersonation_refused')
    const seen = await asBuyerTenant(tenant, (tx) =>
      rows<{ id: string }>(
        tx,
        raw`update market.want set seen_at = ops.now()
             where id = ${input.wantId}::uuid and user_id = ${tenant.userId}::uuid and notified_at is not null
            returning id::text as id`,
      ),
    )
    if (seen.length !== 1) throw new WantRefused('not_found')
    return { status: 'ok', code: 'seen' }
  })
}
