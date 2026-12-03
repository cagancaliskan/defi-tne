/* THE WEBHOOK INBOX — store once, process after (Round 4 · Part 3 · Stage A, lane L2; plan "PART 3", "Webhooks";
   ADR-0017 §3 decision 3; migration 1300 `ops.webhook_event`).

   `storeWebhookEvent` is the route's write, AFTER the verifier passed: `insert … on conflict (provider, event_id) do
   nothing`. A provider retrying a delivery, or anyone replaying a captured one inside its signature window, adds no row;
   a different body under an id already stored is logged by code (`webhook.replay_mismatch`) and changes nothing.

   `processWebhookEvents` is the worker (the route's `after()` for the row it just stored; the `webhook_process` job every
   five minutes for the rest):
     1. CLAIM due rows with FOR UPDATE SKIP LOCKED: `attempts + 1` and a two-minute lease, in one short transaction.
     2. RUN the registered handler (lib/webhooks/registry.ts) outside any transaction — it re-fetches from the provider.
        No handler: processed, outcome `ignored`.
     3. DONE: `processed_at`, `outcome`, and a Sumsub or Postmark payload NULLED in the same statement (1300's CHECK
        requires it for Sumsub; a Postmark bounce, complaint or subscription change names the recipient's address, and the
        suppression list keeps only its sha256, so the row must not keep it either).
        FAILED: a short code in `last_error` and a back-off; at the eighth failed attempt the row is dead-lettered
        (`dead_at`, a Sumsub or Postmark payload nulled) and pages Sev-3 (`webhook.dead_letter`).

   Every statement runs as app_staff (`asStaff`): the route has no session, and 1300 gives the inbox to staff. */
import { clock } from '@/lib/clock'
import { log } from '@/lib/log'
import { asStaff, raw, rows } from '@/lib/queries/auth/sql'

import { handlerFor, WEBHOOK_HANDLERS, type StoredWebhookEvent, type WebhookHandler } from './registry'
import type { Verified, WebhookProvider } from './verify/types'

import type { InternalPager } from '@/adapters/types'

/** Eight attempts, then the dead letter and a Sev-3 page. */
export const MAX_WEBHOOK_ATTEMPTS = 8
/** Minutes to wait after the n-th failed attempt (n = 1 … 7). */
export const WEBHOOK_BACKOFF_MINUTES = [1, 5, 15, 30, 60, 120, 240] as const
/** One run claims at most this many batches. */
const MAX_BATCHES = 20

/** The minutes to wait after `attempts` failed attempts. Pure. */
export function webhookBackoffMinutes(attempts: number): number {
  return WEBHOOK_BACKOFF_MINUTES[Math.min(Math.max(attempts, 1), WEBHOOK_BACKOFF_MINUTES.length) - 1]!
}

/** A short code for `last_error`, never a message. Pure. */
export function webhookErrorCode(e: unknown): string {
  const c = (e as { code?: unknown } | null)?.code
  return typeof c === 'string' && /^[a-z][a-z0-9_.]{0,63}$/.test(c) ? c : 'handler_failed'
}

export type Stored = { id: string; inserted: boolean }

/** Store one verified event (see the header). */
export async function storeWebhookEvent(provider: WebhookProvider, v: Verified, payloadSha256: string): Promise<Stored> {
  return asStaff(null, async (tx) => {
    const inserted = await rows<{ id: string }>(
      tx,
      raw`insert into ops.webhook_event (provider, event_id, event_type, scope, payload, payload_sha256)
          values (${provider}, ${v.eventId}, ${v.eventType}, ${v.scope}, ${JSON.stringify(v.payload)}::jsonb, ${payloadSha256})
          on conflict (provider, event_id) do nothing
          returning id::text as id`,
    )
    if (inserted[0]) return { id: inserted[0].id, inserted: true }
    const [existing] = await rows<{ id: string; payload_sha256: string }>(
      tx,
      raw`select id::text as id, payload_sha256 from ops.webhook_event where provider = ${provider} and event_id = ${v.eventId}`,
    )
    if (existing && existing.payload_sha256 !== payloadSha256) log.warn('webhook.replay_mismatch', { provider, eventType: v.eventType })
    return { id: existing?.id ?? '', inserted: false }
  })
}

type ClaimedEvent = {
  id: string
  provider: WebhookProvider
  event_id: string
  event_type: string
  scope: 'platform' | 'connect' | null
  payload: Record<string, unknown> | string | null
  attempts: number
}

async function claim(opts: { ids?: readonly string[]; limit: number }): Promise<ClaimedEvent[]> {
  const only = opts.ids && opts.ids.length ? raw`and e.id::text in ${[...opts.ids]}` : raw``
  return asStaff(null, (tx) =>
    rows<ClaimedEvent>(
      tx,
      raw`update ops.webhook_event w
             set attempts = w.attempts + 1, claimed_until = ops.now() + interval '2 minutes'
           where w.id in (
                 select e.id from ops.webhook_event e
                  where e.processed_at is null and e.dead_at is null
                    and e.next_attempt_at <= ops.now()
                    and (e.claimed_until is null or e.claimed_until < ops.now())
                    ${only}
                  order by e.received_at
                  limit ${opts.limit}
                  for update skip locked)
       returning w.id::text as id, w.provider, w.event_id, w.event_type, w.scope, w.payload, w.attempts`,
    ),
  )
}

function storedOf(r: ClaimedEvent): StoredWebhookEvent {
  // drizzle's execute may hand jsonb back as text.
  const payload = typeof r.payload === 'string' ? (JSON.parse(r.payload) as Record<string, unknown>) : r.payload
  return { id: r.id, provider: r.provider, eventId: r.event_id, eventType: r.event_type, scope: r.scope, payload, attempts: r.attempts }
}

async function markProcessed(id: string, outcome: 'handled' | 'ignored'): Promise<void> {
  await asStaff(null, (tx) =>
    tx.execute(raw`update ops.webhook_event
                      set processed_at = ops.now(), outcome = ${outcome}, claimed_until = null, last_error = null,
                          payload = case when provider in ('sumsub', 'postmark') then null else payload end
                    where id = ${id}::uuid`),
  )
}

async function markFailed(r: ClaimedEvent, code: string): Promise<'retried' | 'deadLettered'> {
  const dead = r.attempts >= MAX_WEBHOOK_ATTEMPTS
  await asStaff(null, (tx) =>
    dead
      ? tx.execute(raw`update ops.webhook_event
                          set dead_at = ops.now(), last_error = ${code}, claimed_until = null,
                              payload = case when provider in ('sumsub', 'postmark') then null else payload end
                        where id = ${r.id}::uuid`)
      : tx.execute(raw`update ops.webhook_event
                          set last_error = ${code}, claimed_until = null,
                              next_attempt_at = ops.now() + make_interval(mins => ${webhookBackoffMinutes(r.attempts)})
                        where id = ${r.id}::uuid`),
  )
  return dead ? 'deadLettered' : 'retried'
}

export type WebhookRunSummary = {
  kind: 'webhook_process'
  at: string
  examined: number
  changed: number
  detail: { handled: number; ignored: number; retried: number; deadLettered: number; lastError: string | null }
}

export type ProcessDeps = { handlers?: readonly WebhookHandler[]; pager?: InternalPager }

/** Process what is due (see the header). `ids` narrows the run to the row a request just stored. */
export async function processWebhookEvents(opts: { ids?: readonly string[]; limit?: number } = {}, deps: ProcessDeps = {}): Promise<WebhookRunSummary> {
  const at = clock().iso()
  const detail: WebhookRunSummary['detail'] = { handled: 0, ignored: 0, retried: 0, deadLettered: 0, lastError: null }
  let examined = 0
  for (let n = 0; n < MAX_BATCHES; n++) {
    const batch = await claim({ ids: opts.ids, limit: opts.limit ?? 50 })
    if (batch.length === 0) break
    for (const r of batch) {
      examined++
      const handler = handlerFor(r.provider, r.event_type, deps.handlers ?? WEBHOOK_HANDLERS)
      if (!handler) {
        await markProcessed(r.id, 'ignored')
        detail.ignored++
        continue
      }
      try {
        await handler.handle(storedOf(r))
        await markProcessed(r.id, 'handled')
        detail.handled++
      } catch (e) {
        const code = webhookErrorCode(e)
        detail.lastError = code
        const outcome = await markFailed(r, code)
        detail[outcome]++
        log.warn('webhook.handler_failed', { provider: r.provider, eventType: r.event_type, code, attempt: r.attempts })
        if (outcome === 'deadLettered') {
          const pager = deps.pager ?? (await (await import('@/adapters')).adapters()).pager
          await pager.page({ severity: 'sev3', code: 'webhook.dead_letter', summary: `${r.provider} ${r.event_type} given up after ${r.attempts} attempts: ${code}`, ref: `webhook:${r.id}` })
        }
      }
    }
    if (opts.ids) break
  }
  const changed = detail.handled + detail.ignored + detail.deadLettered
  return { kind: 'webhook_process', at, examined, changed, detail }
}
