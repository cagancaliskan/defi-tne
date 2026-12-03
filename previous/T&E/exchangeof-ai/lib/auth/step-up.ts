/* Step-up: confirm it's you before a sensitive act (SECURITY-R1 SEC-011).

   A signed-in session is not proof that the person at the keyboard is the person who signed
   in: a laptop left open, a copied cookie. So the acts that move money, change who holds a
   seat, reach into someone else's account or weaken a sign-in ask for the password again —
   and the two-step code, when it is on — within the last ten minutes.

   The stamp is `auth.session.step_up_at`, written by the step-up action (lib/actions/auth/
   step-up.ts) and read into `AppSession.stepUpAt` by lib/auth/session.ts. It is a WALL-CLOCK
   instant, like every Better Auth stamp: `pnpm clock advance` moves the business clock by
   days in the demo, and a confirmation must not expire, or survive, because of it. So the
   check here reads `SystemClock` from lib/clock.ts — never `clock()` — and so must whatever
   writes the stamp.

   WHERE `requireStepUp` GOES (the SEC-011 list): payout request/apply and the first payout
   account; invite, role change, remove; impersonation start; user and organisation suspend
   and restore; every four-eyes approve/apply (payout, ladder, appeal, halt, index); two-step
   disable, new recovery codes and reset; erasure; W2's authority grant and revoke. Call it
   inside the handler, after the permission check and before any effect:

     async ({ session, input }) => {
       requireStepUp(session)
       …
     }

   It throws a `NotPermitted` (lib/auth/session.ts) whose code is `step_up_required` and whose
   name is `StepUpRequired`. Every area guard already turns a `NotPermitted` into a refusal —
   never `action_failed`; a guard whose refusal catalogue carries `step_up_required` answers
   with that code (`isStepUpRequired`, by code), and the form shows "Confirm it's you to
   continue." with a link to `/account/confirm?next=<this page>` (`safeNextPath` validates
   `next`). After confirming, the person submits again. One page, no per-form dialog.

   Why the class is built on first throw and not exported from lib/auth/session.ts: a test
   that replaces lib/auth/session with a partial mock (tests/db/register.test.ts pins every
   export of it; others mock one function) must still be able to IMPORT this module, which
   every auth guard now does. A subclass declared at module level would read `NotPermitted`
   at import time and break them.

   An impersonated session is never stepped up: the operator does not hold the person's
   password, 0103's trigger keeps `step_up_at` null on such a row, and this module refuses it
   whatever the row says. */
import { SystemClock, type Clock } from '@/lib/clock'
import { NotPermitted, type AppSession } from '@/lib/auth/session'

/** How long one confirmation lasts (SEC-011: ten minutes, wall clock). */
export const STEP_UP_WINDOW_MS = 10 * 60 * 1000

/** The refusal code. Identical in both locales and in the audit row (house rule 10). */
export const STEP_UP_REQUIRED = 'step_up_required' as const

/** The rule printed beside the refusal, like every entry in components/{area}/refusals.ts. */
export const STEP_UP_RULE = 'SEC-011 — a sensitive act needs the password, and the two-step code when it is on, confirmed in the last ten minutes'

/** The wrong-password refusal of the step-up action itself (`auth.refusals.step_up_failed`). */
export const STEP_UP_FAILED = 'step_up_failed' as const

/** The session fields step-up reads. */
export type StepUpSubject = Pick<AppSession, 'impersonatedBy'> & { stepUpAt?: string | null }

/** The wall clock. Injected in tests as a `FixedClock`. */
export function wallClock(): Clock {
  return new SystemClock()
}

/** Parse a stored ISO instant into epoch milliseconds, or null. Text only: `new Date()` is
 *  lib/clock.ts's alone (Invariant 9). */
function epochMs(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?Z$/.exec(iso)
  if (!m) return null
  const [, y, mo, d, h, mi, s, frac] = m
  const ms = Number(((frac ?? '0') + '00').slice(0, 3))
  return Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s), ms)
}

/** True when the session confirmed within the window, by the wall clock `now`. A stamp in the
 *  future (clock skew, a forged row) is not fresh: it would otherwise last longer than ten
 *  minutes. */
export function stepUpFresh(session: StepUpSubject, now: Clock = wallClock()): boolean {
  if ((session.impersonatedBy ?? null) !== null) return false
  const at = session.stepUpAt ? epochMs(session.stepUpAt) : null
  if (at === null) return false
  const nowMs = now.now().getTime()
  return at <= nowMs && nowMs - at < STEP_UP_WINDOW_MS
}

let StepUpRequired: (new () => NotPermitted) | undefined

/** The error `requireStepUp` throws: a `NotPermitted('step_up_required')` named
 *  `StepUpRequired` (see above for why it is built here, on first use). */
export function stepUpRequiredError(): NotPermitted {
  StepUpRequired ??= class StepUpRequired extends NotPermitted {
    constructor() {
      super(STEP_UP_REQUIRED)
      this.name = 'StepUpRequired'
    }
  }
  return new StepUpRequired()
}

/** Throws `stepUpRequiredError()` unless the session confirmed within the last ten minutes. */
export function requireStepUp(session: StepUpSubject, now: Clock = wallClock()): void {
  if (!stepUpFresh(session, now)) throw stepUpRequiredError()
}

/** True for the error `requireStepUp` throws. By code, not `instanceof`: a test that replaces
 *  lib/auth/session with its own classes still reaches the right branch. */
export function isStepUpRequired(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { code?: unknown }).code === STEP_UP_REQUIRED
}

/* THE AUDIT DETAIL of a step-up refusal, written as a literal at the call site so
   tests/perimeter/tenant-audit-no-screening.test.ts can read it (a helper that returns the
   object is "a detail the scan cannot read"):

     { outcome: 'refused', reason: 'step_up_required', confirmedBefore: Boolean(session.stepUpAt) }

   The reason, and whether the session had ever confirmed — never the stamp itself. */

/* `next` — WHERE /account/confirm SENDS THE PERSON BACK. A same-origin, locale-prefixed path
   and nothing else: no scheme, no host, no `//`, no backslash, no dot segment, no fragment,
   at most 512 characters. Anything else answers null and the page falls back to the account
   page. The same rule serves the "Sign in to accept" link of an invitation (SEC-066). */
const NEXT_PATH = /^\/(en|tr)(\/[A-Za-z0-9\-._~%]+)*\/?(\?[A-Za-z0-9\-._~%&=+]*)?$/

export function safeNextPath(next: unknown): string | null {
  if (typeof next !== 'string' || next.length === 0 || next.length > 512) return null
  if (next.includes('//') || next.includes('\\')) return null
  if (!NEXT_PATH.test(next)) return null
  const path = next.split('?')[0]
  if (path.split('/').some((seg) => seg === '.' || seg === '..' || /%2e/i.test(seg) || /%2f|%5c/i.test(seg))) return null
  return next
}
