/* Recovery from a lost phone: its store, its mails, and the job that completes it
   (`two_step_recovery`, hourly at :10, vercel.json; migration 1009 gives it its job-kind slot).
   Round 4 · Part 2, debt register #47 (founder Q-F7: a video check and a 72-hour hold; Q-F9: a
   one-person company or a personal account has no second owner to reset a lost second factor).

   THE FLOW (0112 says the same from the table's side).
     1. /mfa → "Lost your phone?" (`?recovery=1`): between the password and the code, the person
        ticks the video-check consent and starts (lib/actions/auth/recovery.ts
        `startTwoStepRecoveryAction`). The Liveness adapter (mocked) checks the face; a pass opens
        a recovery with a 72-hour hold, and `two_step.recovery_started` goes to the account's own
        address with a one-time cancel link (`/mfa?cancel=<token>`; only its SHA-256 is kept).
     2. The cancel link's page has one button (`cancelTwoStepRecoveryAction`): the recovery is
        cancelled and `two_step.recovery_cancelled` says so. Opening the link does nothing, so a
        mail scanner's prefetch cannot cancel anyone's recovery.
     3. This job, every hour: each OPEN recovery whose hold has run out is locked, the person's
        two-step sign-in is cleared (lib/auth/mfa.ts `clearTwoStep`, app_auth) and every passkey
        removed — the lost device may hold one — and only then is it `done` (which 0112's trigger
        allows only after `completes_at`), in the same transaction; a failed clear leaves it open
        for the next hour. Then `two_step.recovery_done` tells them to sign in with the password
        and turn it on again. One `auth.two_step_recovery.done` row per recovery.

   WHO. One open recovery per person and three in thirty days (0112). Never a staff, index or
   regulator seat: ops_admin resets those on /admin/users after a step-up — the action refuses to
   start one (`recovery_not_available`), and the job cancels an open one whose person has since
   taken such a seat, with its own row.

   Not a 'use server' file: the store helpers here are read by the actions and the /mfa page and
   are never a door the browser can call. Rows are app_staff's (`asStaff(null, …)`), the way the
   signed-out sign-up and /contact write theirs; the second factor is app_auth's. */
import { createHash, randomBytes } from 'node:crypto'

import { clock } from '@/lib/clock'
import { log } from '@/lib/log'

export type TwoStepRecoverySummary = {
  kind: 'two_step_recovery'
  at: string
  /** Open recoveries looked at. */
  examined: number
  /** Recoveries completed (two-step cleared) this run. */
  changed: number
  detail: Record<string, string | number | boolean | null>
}

/** Q-F7: the hold before two-step sign-in is turned off. 0112's CHECK holds the same 72 hours. */
export const RECOVERY_HOLD_HOURS = 72
/** Q-F7: at most this many recoveries per person in `RECOVERY_WINDOW_DAYS` (0112's trigger). */
export const RECOVERY_MONTHLY_LIMIT = 3
export const RECOVERY_WINDOW_DAYS = 30
/** The most recoveries one run completes; the rest wait for the next hour. */
const RUN_LIMIT = 200

/** Seats that are never recovered this way: Exchange of AI staff, the index administrator and the
 *  regulator (ops_admin resets them on /admin/users). */
const EXCLUDED_ORG_TYPES: ReadonlySet<string> = new Set(['te_staff', 'benchmark_admin', 'regulator_readonly'])

/** True when any seat the person holds is one that support resets instead. */
export function recoveryExcluded(orgTypes: readonly string[]): boolean {
  return orgTypes.some((t) => EXCLUDED_ORG_TYPES.has(t))
}

/** A fresh one-time cancel token (32 random bytes, base64url) and the SHA-256 hex kept in its place. */
export function newCancelToken(): { token: string; sha256: string } {
  const token = randomBytes(32).toString('base64url')
  return { token, sha256: cancelTokenSha256(token) }
}

/** The SHA-256 hex of a cancel token, as 0112 keeps it. */
export function cancelTokenSha256(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

/** The cancel link a mail carries: the /mfa page's cancel state, in the person's locale. The token
 *  is a bearer secret; lib/queries/auth/redact-links.ts masks `?cancel=` on every outbox row. */
export async function cancelUrlFor(locale: 'en' | 'tr', token: string): Promise<string> {
  const { appUrl } = await import('@/lib/auth/server')
  const { routes, withQuery } = await import('@/lib/routes')
  return `${appUrl()}/${locale}${withQuery(routes.auth.mfa, { cancel: token })}`
}

// ── the store (app_staff) ─────────────────────────────────────────────────────────────────────

export type OpenRecovery = { id: string; completesAt: string }

/** The person's open recovery, or null. */
export async function openRecoveryOf(userId: string): Promise<OpenRecovery | null> {
  const { asStaff, raw, rows, toIso } = await import('@/lib/queries/auth/sql')
  const found = await asStaff(null, (tx) =>
    rows<{ id: string; completes_at: Date | string }>(
      tx,
      raw`select id::text as id, completes_at from core.two_step_recovery where user_id = ${userId}::uuid and state = 'open' limit 1`,
    ),
  )
  const row = found[0]
  return row ? { id: row.id, completesAt: toIso(row.completes_at) ?? '' } : null
}

/** How many recoveries the person started in the last thirty days (every state). */
export async function recentRecoveryCount(userId: string): Promise<number> {
  const { asStaff, raw, rows } = await import('@/lib/queries/auth/sql')
  const found = await asStaff(null, (tx) =>
    rows<{ n: number }>(
      tx,
      raw`select count(*)::int as n from core.two_step_recovery
           where user_id = ${userId}::uuid and started_at > ops.now() - make_interval(days => ${RECOVERY_WINDOW_DAYS})`,
    ),
  )
  return found[0]?.n ?? 0
}

/** Open a recovery: consented now, held for 72 hours. Answers its instants. The trigger refuses a
 *  fourth in thirty days and the partial unique index a second open one (the action asks both
 *  first, so these are the belt). */
export async function insertRecovery(input: { id: string; userId: string; livenessRef: string; cancelTokenSha256: string }): Promise<{ startedAt: string; completesAt: string }> {
  const { asStaff, raw, rows, toIso } = await import('@/lib/queries/auth/sql')
  const inserted = await asStaff(null, (tx) =>
    rows<{ started_at: Date | string; completes_at: Date | string }>(
      tx,
      raw`insert into core.two_step_recovery (id, user_id, consented_at, liveness_ref, cancel_token_sha256, completes_at)
          values (${input.id}::uuid, ${input.userId}::uuid, ops.now(), ${input.livenessRef}, ${input.cancelTokenSha256},
                  ops.now() + make_interval(hours => ${RECOVERY_HOLD_HOURS}))
          returning started_at, completes_at`,
    ),
  )
  const row = inserted[0]
  if (!row) throw new Error('two_step_recovery_not_recorded')
  return { startedAt: toIso(row.started_at) ?? '', completesAt: toIso(row.completes_at) ?? '' }
}

/** Cancel the open recovery a cancel token names. Answers whose it was and when, or null for a
 *  token that names no open recovery (unknown, used, already done). */
export async function cancelRecoveryByToken(token: string): Promise<{ id: string; userId: string; cancelledAt: string } | null> {
  const { asStaff, raw, rows, toIso } = await import('@/lib/queries/auth/sql')
  const sha = cancelTokenSha256(token)
  const updated = await asStaff(null, (tx) =>
    rows<{ id: string; user_id: string; cancelled_at: Date | string }>(
      tx,
      raw`update core.two_step_recovery set state = 'cancelled', cancelled_at = ops.now()
           where cancel_token_sha256 = ${sha} and state = 'open'
       returning id::text as id, user_id::text as user_id, cancelled_at`,
    ),
  )
  const row = updated[0]
  return row ? { id: row.id, userId: row.user_id, cancelledAt: toIso(row.cancelled_at) ?? '' } : null
}

// ── the person and the mails ─────────────────────────────────────────────────────────────────

export type RecoveryPerson = { id: string; name: string; email: string; locale: 'en' | 'tr' }

/** The person a recovery mails, read as app_auth. Null when the account is gone. */
export async function recoveryPerson(userId: string): Promise<RecoveryPerson | null> {
  const { authSql } = await import('@/lib/db/client')
  const found = await authSql()<{ name: string | null; email: string; locale: string | null }[]>`
    select name, email, locale from auth."user" where id = ${userId}`
  const row = found[0]
  if (!row) return null
  return { id: userId, name: row.name ?? row.email, email: row.email, locale: row.locale === 'tr' ? 'tr' : 'en' }
}

/** Queue one of the three recovery mails (adapters/mock/templates.ts `two_step.*`). The cancel
 *  link travels true to the mailer; the mock masks it on write (#79). */
export async function mailRecovery(
  person: RecoveryPerson,
  template: 'two_step.recovery_started' | 'two_step.recovery_done' | 'two_step.recovery_cancelled',
  vars: Record<string, string>,
  recoveryId: string,
): Promise<void> {
  const { enqueueOutbox } = await import('@/lib/queries/auth/outbox')
  await enqueueOutbox({
    to: person.email,
    template,
    locale: person.locale,
    vars: { name: person.name, ...vars },
    idempotencyKey: `${template}:${recoveryId}`,
  })
}

// ── the job ──────────────────────────────────────────────────────────────────────────────────

/** Complete every recovery whose 72-hour hold has run out uncancelled (see the header). A
 *  recovery that cannot be completed throws, so `ops.job_run` records the run as failed — never a
 *  success that did nothing (debt register #37's rule for jobs). */
export async function twoStepRecovery(): Promise<TwoStepRecoverySummary> {
  const at = clock().iso()
  const { asStaff, raw, rows } = await import('@/lib/queries/auth/sql')
  const { writeAudit } = await import('@/lib/queries/auth/audit')
  const { memberOrgTypes } = await import('@/lib/queries/auth/tenant')
  const { clearTwoStep } = await import('@/lib/auth/mfa')
  const { removeAllPasskeys } = await import('@/lib/auth/passkey-policy')
  const { stamp } = await import('@/lib/fmt')

  const due = await asStaff(null, (tx) =>
    rows<{ id: string; user_id: string }>(
      tx,
      raw`select id::text as id, user_id::text as user_id from core.two_step_recovery
           where state = 'open' and completes_at <= ops.now()
           order by completes_at, id limit ${RUN_LIMIT}`,
    ),
  )

  let changed = 0
  let excluded = 0
  let passkeysRemoved = 0
  for (const r of due) {
    if (recoveryExcluded(await memberOrgTypes(r.user_id))) {
      // The person took a staff, index or regulator seat during the hold: support resets those.
      const cancelled = await asStaff(null, (tx) =>
        rows<{ id: string }>(
          tx,
          raw`update core.two_step_recovery set state = 'cancelled', cancelled_at = ops.now()
               where id = ${r.id}::uuid and state = 'open' returning id::text as id`,
        ),
      )
      if (cancelled[0]) {
        excluded++
        await writeAudit({ tenantId: null, actorUserId: null, action: 'auth.two_step_recovery.done', resource: `user:${r.user_id}`, meta: { outcome: 'refused', reason: 'recovery_not_available', recovery: r.id } })
      }
      continue
    }

    /* Claim and clear as ONE step. The open row is locked (FOR UPDATE) for the length of the clear,
       so a cancel racing the job waits and then finds nothing open; the row becomes `done` (0112
       allows it only after the hold) only once two-step sign-in is cleared and the passkeys are
       gone. When the clear throws (app_auth unavailable), the transaction rolls back: the row
       stays OPEN, this run fails in ops.job_run, and the next hour picks it up again. A `done`
       row is final (0112), so claiming before clearing would have left a failed clear stuck as
       done. The clear is idempotent, so a commit lost after it only repeats it next hour. */
    const gone = await asStaff(null, async (tx) => {
      const open = await rows<{ id: string }>(tx, raw`select id::text as id from core.two_step_recovery where id = ${r.id}::uuid and state = 'open' for update`)
      if (!open[0]) return null // cancelled since the scan
      await clearTwoStep(r.user_id)
      const removed = await removeAllPasskeys(r.user_id)
      const claimed = await rows<{ id: string }>(
        tx,
        raw`update core.two_step_recovery set state = 'done', completed_at = ops.now()
             where id = ${r.id}::uuid and state = 'open' returning id::text as id`,
      )
      if (!claimed[0]) throw new Error('two_step_recovery_not_claimed')
      return removed
    })
    if (gone === null) continue
    passkeysRemoved += gone
    await writeAudit({
      tenantId: null,
      actorUserId: null,
      action: 'auth.two_step_recovery.done',
      resource: `user:${r.user_id}`,
      meta: { outcome: 'done', recovery: r.id, passkeysRemoved: gone },
    })
    const person = await recoveryPerson(r.user_id)
    if (person) await mailRecovery(person, 'two_step.recovery_done', { time: stamp(at) }, r.id)
    else log.warn('auth.two_step_recovery.person_gone', { recovery: r.id })
    changed++
  }

  return { kind: 'two_step_recovery', at, examined: due.length, changed, detail: { excluded, passkeysRemoved } }
}
