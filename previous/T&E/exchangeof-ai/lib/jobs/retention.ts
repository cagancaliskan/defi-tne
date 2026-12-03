/* The retention job (SECURITY-R1 SEC-037, 25 Sep 2026) — `retention`, nightly.

   Nothing on the venue was ever deleted. Five stores kept rows long past any use, three of
   them holding personal data:

     ops.idempotency_key     a replay answer is worth its 24-hour window (Invariant 23), and the
                             stored answer can hold a person's details — kept 2 days, and never
                             while it has not expired;
     ops.rate_limit_bucket   keyed by a hashed address or a network (lib/queries/auth/rate-limit.ts)
                             — no window is longer than a day, so a bucket untouched for a day is
                             full anyway: deleting it changes nothing but what is kept — 1 day;
     ops.outbox_message      every mail ever queued, name and address included — 90 days;
     core.waitlist_entry     a REJECTED application (address, company, note) — 180 days. An
                             approved one became an account; a pending one is still a request.
     core.lead               a message from /contact (name, address, company, words) — 12 months
                             from when it arrived, handled or not (Round 3 · Stage 6, plan Part 5a;
                             0914). Whoever it became an application for has a waitlist entry of
                             their own by then.
     core.prices_subscriber  an address that asked for the weekly prices email and never pressed
                             the confirm link (`pending`) — 7 days from when it asked (Round 4 ·
                             Part 2, plan "PART 2", the weekly prices email; 1007). The link lasts
                             48 hours; a confirmed address stays until it unsubscribes, which
                             deletes it there and then.
     ops.webhook_event       every verified webhook a provider sent (Stripe, Sumsub, iyzico, Postmark),
                             payloads that name people included — 90 days from when it arrived,
                             processed or not (Round 4 · Part 3, plan "PART 3", Webhooks: "90-day
                             retention"; 1300). A Sumsub payload is already nulled once processed.

   The periods are FOUNDER INPUT (SECURITY-R1 founder question 12, built as its stated
   default, awaiting counsel): `RETENTION` is the one place they live.

   What is NOT here, deliberately: the audit chain (append-only, ADR-05 — its IPs are coarse
   instead, lib/queries/auth/audit.ts), and every business record (transfers, ledger, KYB), whose
   periods are regulatory and not this job's to guess.

   Run through `ops.retention_purge` (migration 1019, Round 4 · Part 3, lane L8), a SECURITY DEFINER door owned by the
   migrator and executable by app_staff only, because no runtime role holds DELETE on all seven and none should — and
   the deployed runtime has no migrator connection at all (DATABASE_MIGRATOR_URL is CI-only). The cutoffs are computed
   here; the door refuses one younger than its store's floor (the periods below, as of 12 Oct 2026), so lengthening a
   period is a change to RETENTION and shortening one below today's value needs a migration too. One transaction, so a
   run deletes all seven or nothing. Business time from
   `clock()` (CLAUDE.md rule 4) — except the rate-limit buckets, some of which are stamped on the
   wall clock (lib/report/rate-bucket.ts): a bucket goes only when it is a day old on BOTH, so a
   demo clock moved forward never empties a bucket that is still counting real requests. */
import { sql } from 'drizzle-orm'

import { clock, DAY_MS, OffsetClock, type Clock } from '@/lib/clock'
import { withStaff } from '@/lib/db/withSession'
import { log } from '@/lib/log'

/** FOUNDER INPUT — the retention periods, in days (SECURITY-R1 founder question 12). */
export const RETENTION = {
  idempotencyKeyDays: 2,
  rateLimitBucketDays: 1,
  outboxDays: 90,
  rejectedWaitlistDays: 180,
  /** Plan Part 5a: "retention 12 months" for core.lead. */
  leadDays: 365,
  /** Plan "PART 2" (the weekly prices email): pending rows of core.prices_subscriber, seven days. */
  pendingPricesSubscriberDays: 7,
  /** Plan "PART 3" (Webhooks): ops.webhook_event, 90 days (1300). */
  webhookEventDays: 90,
} as const

export type RetentionCutoffs = {
  /** The run's own instant. */
  at: string
  idempotencyKey: string
  rateLimitBucket: string
  outbox: string
  rejectedWaitlist: string
  lead: string
  pendingPricesSubscriber: string
  webhookEvent: string
}

/** Each store's cutoff: a row strictly older than it goes. Pure. */
export function retentionCutoffs(now: Clock = clock()): RetentionCutoffs {
  const back = (days: number) => new OffsetClock(now, -days * DAY_MS).iso()
  return {
    at: now.iso(),
    idempotencyKey: back(RETENTION.idempotencyKeyDays),
    rateLimitBucket: back(RETENTION.rateLimitBucketDays),
    outbox: back(RETENTION.outboxDays),
    rejectedWaitlist: back(RETENTION.rejectedWaitlistDays),
    lead: back(RETENTION.leadDays),
    pendingPricesSubscriber: back(RETENTION.pendingPricesSubscriberDays),
    webhookEvent: back(RETENTION.webhookEventDays),
  }
}

export type RetentionSummary = {
  kind: 'retention'
  at: string
  examined: number
  changed: number
  detail: {
    deleted: { idempotencyKey: number; rateLimitBucket: number; outbox: number; rejectedWaitlist: number; lead: number; pendingPricesSubscriber: number; webhookEvent: number }
    cutoffs: RetentionCutoffs
    periodsDays: typeof RETENTION
  }
}

export async function retention(): Promise<RetentionSummary> {
  const c = retentionCutoffs()
  let deleted: RetentionSummary['detail']['deleted']
  try {
    const cutoffs = { ...c, rateLimitBucketDays: RETENTION.rateLimitBucketDays }
    deleted = await withStaff({ userId: null, role: null }, async (tx) => {
      const rows = (await tx.execute(sql`select ops.retention_purge(${JSON.stringify(cutoffs)}::text::jsonb) as deleted`)) as unknown as { deleted: unknown }[]
      const raw = rows[0]?.deleted
      const d = (typeof raw === 'string' ? JSON.parse(raw) : raw) as Record<keyof RetentionSummary['detail']['deleted'], number | string>
      const n = (k: keyof RetentionSummary['detail']['deleted']) => Number.parseInt(String(d[k] ?? 0), 10)
      return {
        idempotencyKey: n('idempotencyKey'),
        rateLimitBucket: n('rateLimitBucket'),
        outbox: n('outbox'),
        rejectedWaitlist: n('rejectedWaitlist'),
        lead: n('lead'),
        pendingPricesSubscriber: n('pendingPricesSubscriber'),
        webhookEvent: n('webhookEvent'),
      }
    })
  } catch (e) {
    log.error('ops.retention.failed', { error: e })
    throw e
  }
  const changed =
    deleted.idempotencyKey + deleted.rateLimitBucket + deleted.outbox + deleted.rejectedWaitlist + deleted.lead + deleted.pendingPricesSubscriber + deleted.webhookEvent
  return { kind: 'retention', at: c.at, examined: changed, changed, detail: { deleted, cutoffs: c, periodsDays: RETENTION } }
}
