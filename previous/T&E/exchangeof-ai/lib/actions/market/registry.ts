/* "Capacities I want"'s action register (Round 3 · Stage 6, lane C) — the permission each action
   asserts and the `audit_event.action` it writes. Read the header of `lib/actions/auth/registry.ts`
   (P2) for what the perimeter sweep (P6) does with this. The two follow actions write
   `market.want.follow` when turned on and `market.want.unfollow` when turned off (the guard names
   the row for what happened, as `register.digest.subscribe` / `.unsubscribe` do). */
import type { Permission } from '@/lib/auth/roles'
import type { ActionSpec } from '@/lib/actions/auth/registry'

export type { ActionSpec }

export const MARKET_WANT_ACTIONS: readonly ActionSpec[] = [
  { name: 'market/wants.followOfferedAction', permission: 'quote.accept', auditAction: 'market.want.follow' },
  { name: 'market/wants.followRequestedAction', permission: 'listing.create', auditAction: 'market.want.follow' },
  { name: 'market/wants.capacitySeenAction', permission: 'register.read', auditAction: 'market.want.seen' },
] satisfies readonly { name: string; permission: Permission | null; auditAction: string }[]

/** Every audit action this area writes — the catalogue (domain/audit/actions.ts) must carry each. */
export const MARKET_WANT_AUDIT = ['market.want.follow', 'market.want.unfollow', 'market.want.seen'] as const
