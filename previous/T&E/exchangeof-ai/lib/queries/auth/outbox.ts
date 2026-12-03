/* The outbox. Invariant: zero third-party network requests — nothing is ever sent. Every
   message this package produces (invitation, password reset, waitlist decision) goes
   through the Mailer adapter (`adapters().mailer.send`), which renders the real subject and
   body from `messages/{en,tr}/mail.json` (installed by `adapters()` itself) and writes the
   `ops.outbox_message` row `/admin/mocks` shows.

   Until wave 4 this file inserted the row by hand, with the template key as the subject
   and a `k: v` dump as the body — written before the adapters existed, and never swapped
   (wave-3 fix:J §3 / fix:S §3). The auth mails therefore never showed the words a person
   would have received. The template ids are the catalogue's (adapters/mock/templates.ts);
   an id outside it is refused by the mailer, loudly. Idempotent by the caller's key: the
   mailer derives the row id from it, so a retried action queues one message.

   NO LINK THAT OPENS AN ACCOUNT IS KEPT (Wave 0 round 4; verdict3-0 #1, verdict3-1 #1).
   `/admin/mocks` printed every outbox body, and two of them carry a bearer secret: the
   password-reset link (Better Auth's `/reset-password/<token>`) and the invitation link
   (`/invite/<invitation id>` — sign-up needs no verified address, so whoever holds the id can
   accept the seat). `request-password-reset` is public. So one ops_admin asked for a reset for
   the owner and for head_compliance, read both links off the panel, set both passwords, and
   completed a payout four-eyes change as two real people, neither session impersonated.

   The secret is therefore masked BEFORE the row is written — the token never reaches
   `ops.outbox_message` at all — and `mockPanel()` masks again on read, for the rows written
   before this change. Nothing reads a link back out of the outbox: no e2e journey, no seed,
   no test (grepped e2e/** and tests/**, 24 Sep 2026); the e2e fixtures sign in with seeded
   passwords. A mocked mailer that delivers nowhere has no honest recipient for a working
   link, so the row keeps the link's SHAPE — where it would have gone — and never its key.

   WHERE THE MASK IS (Round 4 · Part 2, debt register #79 — the interim; Part 3's sealed vars and
   real dispatch supersede it). Until now this function masked the variables before calling
   `mailer.send`, which is right for a mailer that delivers nowhere and wrong for a real one: the
   reset, invitation, confirmation, prices and recovery-cancel links would leave the building
   already masked and open nothing. So `Mailer.send` now receives the TRUE link (the contract in
   adapters/types.ts says so), and the mock mailer — the one implementation that WRITES the
   message where a person can read it — masks on write (adapters/mock/mailer.ts `redactVars`
   before rendering). The outbox row still never holds a token; a real mailer will deliver the
   link it is given. `mockPanel()` still masks on read, for rows written before Wave 0 round 4.

   PART 3 (lane L2, debt #79 closed in dev): both mailers queue through lib/mail/outbox.ts — the
   row is rendered from the MASKED variables and the TRUE ones are sealed in `sealed_vars` until
   the dispatcher (lib/mail/dispatch.ts) sends the mail and nulls them. This function is unchanged:
   it hands the true variables over and redacts nothing itself. */
import { log } from '@/lib/log'
import { isMissingSchemaObject, isNotGranted } from './sql'

export type OutboxMessage = {
  to: string
  /** A template id from the catalogue (lib/mail/catalogue.ts: `invitation.sent`,
   *  `password.reset`, `waitlist.received` …). */
  template: string
  locale: 'en' | 'tr'
  vars: Record<string, string>
  /** Carried by every mutating path; the mailer's row id is derived from it. */
  idempotencyKey: string
  /** Kept for the callers' shape; the Mailer contract (adapters/types.ts) carries no tenant. */
  tenantId?: string | null
}

export async function enqueueOutbox(msg: OutboxMessage): Promise<{ outboxId: string | null }> {
  try {
    // Imported lazily: this module sits under lib/auth/server.ts, which every session read
    // loads, and the adapter bundle (mock state, the clock, the mail catalogue) is only
    // needed when a message is actually queued.
    const { adapters } = await import('@/adapters')
    const { mailer } = await adapters()
    // The TRUE link (#79): the mailer that writes a readable row masks it on write.
    const { outboxId } = await mailer.send({
      to: msg.to,
      template: msg.template,
      locale: msg.locale,
      vars: msg.vars,
      idempotencyKey: msg.idempotencyKey,
    })
    return { outboxId }
  } catch (e) {
    if (isMissingSchemaObject(e) || isNotGranted(e)) {
      // The outbox table is not reachable on this database. The message is not lost
      // silently: it is logged with its template and idempotency key, and the caller still
      // succeeds, because refusing an invitation over a missing outbox would be a worse
      // failure than a logged one.
      log.warn('auth.outbox.schema_pending', { template: msg.template, idempotencyKey: msg.idempotencyKey })
      return { outboxId: null }
    }
    log.error('auth.outbox.failed', { template: msg.template, error: e })
    throw e
  }
}
