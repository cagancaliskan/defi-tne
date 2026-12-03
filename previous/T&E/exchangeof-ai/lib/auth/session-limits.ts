/* SEC-035: how long a staff, index or regulator session lives (founder question 10, built as
   its default): 30 minutes without a request, 12 hours in all. Customers are covered by
   step-up (lib/auth/step-up.ts) and keep Better Auth's seven sliding days.

   Pure, so the limits are testable without a clock: `getSession` (lib/auth/session.ts) hands
   in the WALL clock — Better Auth's stamps are wall clock, and `pnpm clock advance` moves the
   business clock by days in the demo, which must neither expire nor extend a session. Kept out
   of lib/auth/session.ts because a test pins that module's exports. */

export const IDLE_MS = 30 * 60 * 1000
export const ABSOLUTE_MS = 12 * 60 * 60 * 1000
/** `last_active_at` is written at most once a minute. */
export const TOUCH_MS = 60 * 1000

/** Epoch milliseconds of an ISO instant (`…Z`), or null. Text only: `new Date()` is
 *  lib/clock.ts's alone. */
export function isoMs(iso: string | null | undefined): number | null {
  if (!iso) return null
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?Z$/.exec(iso)
  if (!m) return null
  const [, y, mo, d, h, mi, sec, frac] = m
  return Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(sec), Number(((frac ?? '0') + '00').slice(0, 3)))
}

/** Whether a short session has outlived its absolute or idle limit, needs its activity stamp
 *  touched, or is fresh. A missing `created` counts from now; a missing `lastActive` from
 *  `created`. */
export function shortSessionVerdict(createdMs: number | null, lastActiveMs: number | null, nowMs: number): 'idle' | 'absolute' | 'touch' | 'fresh' {
  const created = createdMs ?? nowMs
  const last = lastActiveMs ?? created
  if (nowMs - created >= ABSOLUTE_MS) return 'absolute'
  if (nowMs - last >= IDLE_MS) return 'idle'
  return nowMs - last >= TOUCH_MS ? 'touch' : 'fresh'
}
