/* State → group, one table per domain (founder, 23 Sep 2026, option a; ADR-0010 §7).

   A group is what THIS reader should do about a state now: 'progress' (open; someone else
   moves next), 'done', 'refused', 'neutral' (ended without an outcome). These helpers answer
   from the state alone, so they NEVER return 'action' — "needs you" depends on who is
   looking, and only a call site holding an existing predicate (yourMove, awaiting + maySign,
   a page's may*() flag) may pass it. An unknown or missing code is 'neutral': colour is never
   guessed — and a key the table does not OWN is unknown too ('constructor', '__proto__',
   'toString' are not states, so the lookup never reads the prototype chain). The one helper
   that defaults otherwise is dealTone: it reads an ordered stage, so anything short of
   realised or closed_lost is open ('progress'). Pinned exhaustively against domain/enums.ts
   in tests/unit/components/figure/state-groups.test.ts. */
import type { ChipTone } from './state-chip'

const pick =
  (map: Record<string, ChipTone>) =>
  (code: string | null | undefined): ChipTone =>
    code != null && Object.hasOwn(map, code) ? (map[code] as ChipTone) : 'neutral'

export const listingTone = pick({ intake: 'progress', attested: 'progress', kyb_cleared: 'progress', consent_precheck: 'progress', listed: 'progress', rejected: 'refused', withdrawn: 'neutral', expired: 'neutral' })
export const sliceTone = pick({ matched: 'progress', consent_requested: 'progress', consented: 'progress', executed: 'progress', settled: 'done', printed: 'done', refused: 'refused', failed_execution: 'refused', withdrawn: 'neutral', expired: 'neutral', refunded: 'neutral' })
export const consentRequestTone = pick({ sent: 'progress', consented: 'done', refused: 'refused', expired: 'neutral' })
export const settlementTone = pick({ collected: 'progress', held: 'progress', paid_out: 'done', refunded: 'neutral' })
export const reconTone = pick({ clean: 'done', resolved: 'done', breaks_open: 'refused' })
export const rfqTone = pick({ open: 'progress', closed: 'done', cancelled: 'neutral' })
export const quoteTone = pick({ sealed: 'progress', revealed: 'progress', accepted: 'done', declined: 'neutral', expired: 'neutral' })
export const bandTone = pick({ green: 'done', amber: 'progress', red: 'refused' })
export const seriesTone = pick({ draft: 'progress', published: 'done', suspended: 'refused', delisted: 'neutral' })
export const jobTone = pick({ queued: 'progress', running: 'progress', done: 'done', failed: 'refused' })
export const kybTone = pick({ pending: 'progress', cleared: 'done', failed: 'refused', expired: 'neutral' })
export const screenTone = pick({ clear: 'done', near_miss: 'progress', hit: 'refused' })
export const userStatusTone = pick({ waitlisted: 'progress', active: 'done', suspended: 'refused' })
export const leadTone = pick({ open: 'progress', contacted: 'progress', converted: 'done', declined: 'neutral' })
export const envelopeTone = pick({ sent: 'progress', signed: 'progress', countersigned: 'done', declined: 'refused', unsigned: 'neutral' })
export const verificationTone = pick({ verified: 'done', unverified: 'progress', derived: 'neutral' })
export const ingestTone = pick({ ok: 'done', blocked: 'refused', failed: 'refused' })
export const invoiceTone = pick({ draft: 'progress', open: 'progress', paid: 'done', void: 'neutral' })
export const appealTone = (d: string | null): ChipTone => (d === null ? 'progress' : d === 'overturned' ? 'done' : d === 'upheld' ? 'refused' : 'neutral')
export const dealTone = (stage: string): ChipTone => (stage === 'realised' ? 'done' : stage === 'closed_lost' ? 'neutral' : 'progress')
