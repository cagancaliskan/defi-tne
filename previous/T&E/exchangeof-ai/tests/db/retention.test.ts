/* SECURITY-R1 SEC-037 against a real database: retention, and whose address goes on whose chain.

     · the nightly `retention` job — run through the real runner (since 1019 its deletes go through the staff door
       ops.retention_purge, tests/db/refresh-all-as-staff.test.ts), so the enum slot (1002), the
       registry and `ops.job_run` are exercised too — deletes exactly what has outlived its
       period and nothing else: idempotency keys (2 days, never unexpired), rate-limit buckets
       (1 day, on the business AND the wall clock), mail (90 days — an alert delivery keeps its
       row and loses the pointer, 1002), rejected applications (180 days; pending and approved
       ones stay), /contact messages (`core.lead`, 12 months — Round 3 · Stage 6, plan Part 5a),
       unconfirmed prices email addresses (`core.prices_subscriber` pending, 7 days — Round 4 ·
       Part 2; a confirmed one stays however old);
     · `transition()` writes the mover's (coarse) address on the chain only when they hold a seat
       in the organisation whose chain it is — never a buyer's, a desk member's or a provider's
       address in the seller's audit trail. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { EPOCH, pointAtClone } from '../actions/auth/ba-harness'
import { testDatabase } from '../helpers/db'
import { addMember, makeCommitment, makeInstrumentRule, makeListing, makeTenant, makeUser } from '../helpers/factories'

const db = testDatabase('sec_l7_retention')

type Mods = {
  runner: typeof import('@/lib/jobs/runner')
  transition: typeof import('@/lib/actions/lifecycle/transition')
  clock: typeof import('@/lib/clock')
  client: typeof import('@/lib/db/client')
}
let m: Mods

beforeAll(async () => {
  await pointAtClone(db)
  m = {
    runner: await import('@/lib/jobs/runner'),
    transition: await import('@/lib/actions/lifecycle/transition'),
    clock: await import('@/lib/clock'),
    client: await import('@/lib/db/client'),
  }
}, 120_000)

afterAll(async () => {
  m?.clock.resetClockProvider()
  await m?.client.closeDb()
})

describe('the retention job (SEC-037)', () => {
  it('deletes exactly the rows past their period, and records its run', async () => {
    const tag = Math.random().toString(36).slice(2, 8)
    const t = await makeTenant(db)

    // Idempotency keys: two days, and never one that has not expired.
    await db.migrator`
      INSERT INTO ops.idempotency_key (key, tenant_id, action, created_at, expires_at) VALUES
        (${`old-expired-${tag}`}, ${t.id}, 'test', ${EPOCH}::timestamptz - interval '3 days', ${EPOCH}::timestamptz - interval '2 days'),
        (${`old-unexpired-${tag}`}, ${t.id}, 'test', ${EPOCH}::timestamptz - interval '3 days', ${EPOCH}::timestamptz + interval '1 day'),
        (${`fresh-${tag}`}, ${t.id}, 'test', ${EPOCH}::timestamptz - interval '1 day', ${EPOCH}::timestamptz - interval '1 hour')`

    // Rate-limit buckets: a day old on both clocks (EPOCH is behind the wall clock here).
    await db.migrator`
      INSERT INTO ops.rate_limit_bucket (bucket_key, tokens, refilled_at) VALUES
        (${`old-${tag}`}, 3, ${EPOCH}::timestamptz - interval '3 days'),
        (${`recent-${tag}`}, 3, ${EPOCH}::timestamptz - interval '12 hours')`

    // Mail: ninety days. One old message was an alert's delivery.
    const [oldMail, oldAlertMail, recentMail] = await db.migrator<{ id: string }[]>`
      INSERT INTO ops.outbox_message (channel, to_address, subject, body, queued_at) VALUES
        ('email', ${`old-${tag}@example.com`}, 's', 'b', ${EPOCH}::timestamptz - interval '91 days'),
        ('email', ${`alert-${tag}@example.com`}, 's', 'b', ${EPOCH}::timestamptz - interval '120 days'),
        ('email', ${`recent-${tag}@example.com`}, 's', 'b', ${EPOCH}::timestamptz - interval '89 days')
      RETURNING id::text`
    const [alert] = await db.migrator<{ id: string }[]>`
      INSERT INTO register.alert (tenant_id, alert_type, bucket) VALUES (${t.id}, 'ingest_stale', ${`b-${tag}`}) RETURNING id::text`
    const [delivery] = await db.migrator<{ id: string }[]>`
      INSERT INTO register.alert_delivery (alert_id, channel, recipient, outbox_message_id)
      VALUES (${alert.id}, 'email', ${`alert-${tag}@example.com`}, ${oldAlertMail.id}) RETURNING id::text`

    // Waitlist: rejected applications, one hundred and eighty days; pending and approved stay.
    await db.migrator`
      INSERT INTO core.waitlist_entry (email, requested_at, rejected_at, approved_at) VALUES
        (${`rejected-old-${tag}@example.com`}, ${EPOCH}::timestamptz - interval '300 days', ${EPOCH}::timestamptz - interval '181 days', null),
        (${`rejected-recent-${tag}@example.com`}, ${EPOCH}::timestamptz - interval '300 days', ${EPOCH}::timestamptz - interval '179 days', null),
        (${`pending-old-${tag}@example.com`}, ${EPOCH}::timestamptz - interval '400 days', null, null),
        (${`approved-old-${tag}@example.com`}, ${EPOCH}::timestamptz - interval '400 days', null, ${EPOCH}::timestamptz - interval '399 days')`

    // /contact messages: twelve months, whether handled or not (0914; lib/jobs/retention.ts).
    await db.migrator`
      INSERT INTO core.lead (kind, name, email, interest, locale, created_at) VALUES
        ('contact', 'Old One', ${`lead-old-${tag}@example.com`}, 'buy', 'en', ${EPOCH}::timestamptz - interval '366 days'),
        ('waitlist', 'Recent One', ${`lead-recent-${tag}@example.com`}, 'provider', 'tr', ${EPOCH}::timestamptz - interval '364 days')`

    // The weekly prices email (1007): an address never confirmed goes after seven days; a confirmed
    // one stays however old.
    await db.migrator`
      INSERT INTO core.prices_subscriber (email, email_sha256, locale, status, confirm_token_sha256, confirm_expires_at, confirmed_at, unsubscribe_token_sha256, created_at) VALUES
        (${`prices-old-${tag}@example.com`}, encode(sha256(convert_to(${`a1-${tag}`}, 'UTF8')), 'hex'), 'en', 'pending', encode(sha256(convert_to(${`b1-${tag}`}, 'UTF8')), 'hex'), ${EPOCH}::timestamptz - interval '6 days', null, encode(sha256(convert_to(${`c1-${tag}`}, 'UTF8')), 'hex'), ${EPOCH}::timestamptz - interval '8 days'),
        (${`prices-recent-${tag}@example.com`}, encode(sha256(convert_to(${`a2-${tag}`}, 'UTF8')), 'hex'), 'tr', 'pending', encode(sha256(convert_to(${`b2-${tag}`}, 'UTF8')), 'hex'), ${EPOCH}::timestamptz + interval '1 day', null, encode(sha256(convert_to(${`c2-${tag}`}, 'UTF8')), 'hex'), ${EPOCH}::timestamptz - interval '1 day'),
        (${`prices-confirmed-${tag}@example.com`}, encode(sha256(convert_to(${`a3-${tag}`}, 'UTF8')), 'hex'), 'en', 'confirmed', null, null, ${EPOCH}::timestamptz - interval '399 days', encode(sha256(convert_to(${`c3-${tag}`}, 'UTF8')), 'hex'), ${EPOCH}::timestamptz - interval '400 days')`

    const run = await m.runner.runKind('retention')
    expect(run.status).toBe('done')
    const [recorded] = await db.migrator<{ kind: string; status: string }[]>`SELECT kind::text, status FROM ops.job_run WHERE id = ${run.jobRunId}::uuid`
    expect(recorded).toEqual({ kind: 'retention', status: 'done' })
    const deleted = (run.detail as { detail: { deleted: Record<string, number> } }).detail.deleted
    for (const k of ['idempotencyKey', 'rateLimitBucket', 'outbox', 'rejectedWaitlist', 'lead', 'pendingPricesSubscriber']) expect(deleted[k], k).toBeGreaterThanOrEqual(1)

    const keys = (await db.migrator<{ key: string }[]>`SELECT key FROM ops.idempotency_key WHERE key LIKE ${`%-${tag}`}`).map((r) => r.key).sort()
    expect(keys).toEqual([`fresh-${tag}`, `old-unexpired-${tag}`])

    const buckets = (await db.migrator<{ bucket_key: string }[]>`SELECT bucket_key FROM ops.rate_limit_bucket WHERE bucket_key LIKE ${`%-${tag}`}`).map((r) => r.bucket_key)
    expect(buckets).toEqual([`recent-${tag}`])

    const mail = (await db.migrator<{ id: string }[]>`SELECT id::text FROM ops.outbox_message WHERE id IN (${oldMail.id}, ${oldAlertMail.id}, ${recentMail.id})`).map((r) => r.id)
    expect(mail).toEqual([recentMail.id])
    const [kept] = await db.migrator<{ outbox_message_id: string | null; recipient: string }[]>`
      SELECT outbox_message_id::text, recipient FROM register.alert_delivery WHERE id = ${delivery.id}::uuid`
    expect(kept).toEqual({ outbox_message_id: null, recipient: `alert-${tag}@example.com` })

    const waitlist = (await db.migrator<{ email: string }[]>`SELECT email FROM core.waitlist_entry WHERE email LIKE ${`%-${tag}@example.com`}`).map((r) => r.email).sort()
    expect(waitlist).toEqual([`approved-old-${tag}@example.com`, `pending-old-${tag}@example.com`, `rejected-recent-${tag}@example.com`])

    const leads = (await db.migrator<{ email: string }[]>`SELECT email FROM core.lead WHERE email LIKE ${`lead-%-${tag}@example.com`}`).map((r) => r.email)
    expect(leads).toEqual([`lead-recent-${tag}@example.com`])

    const subscribers = (await db.migrator<{ email: string }[]>`SELECT email FROM core.prices_subscriber WHERE email LIKE ${`prices-%-${tag}@example.com`} ORDER BY email`).map((r) => r.email)
    expect(subscribers).toEqual([`prices-confirmed-${tag}@example.com`, `prices-recent-${tag}@example.com`])
  })

  it('a demo clock moved forward never empties a bucket that is still counting real requests', async () => {
    const tag = Math.random().toString(36).slice(2, 8)
    await db.migrator`
      INSERT INTO ops.rate_limit_bucket (bucket_key, tokens, refilled_at) VALUES
        (${`wall-fresh-${tag}`}, 3, now()),
        (${`wall-old-${tag}`}, 3, now() - interval '2 days')`
    // The business clock a year ahead of the wall clock: by it, both buckets are old. The demo clock moves TypeScript and
    // SQL together (ADR-17), and since 1019 the job's deletes run in SQL against ops.now() (ops.retention_purge refuses a
    // cutoff younger than its floor), so the override row moves with the process clock here, as `pnpm clock advance` does.
    const moveSqlClock = (at: string) =>
      db.migrator.begin(async (tx) => {
        await tx`SELECT set_config('app.env', 'dev', true)`
        await tx`UPDATE ops.clock_override SET now_at = ${at}::timestamptz`
      })
    m.clock.setClockProvider(() => new m.clock.FixedClock('2027-09-14T09:00:00.000Z'))
    await moveSqlClock('2027-09-14T09:00:00.000Z')
    try {
      expect((await m.runner.runKind('retention')).status).toBe('done')
    } finally {
      m.clock.setClockProvider(() => new m.clock.FixedClock(EPOCH))
      await moveSqlClock(EPOCH)
    }
    const left = (await db.migrator<{ bucket_key: string }[]>`SELECT bucket_key FROM ops.rate_limit_bucket WHERE bucket_key LIKE ${`%-${tag}`}`).map((r) => r.bucket_key)
    expect(left).toEqual([`wall-fresh-${tag}`])
  })
})

describe('transition() — an address only on the chain of an organisation the mover belongs to (SEC-037)', () => {
  it('the seller’s own member keeps a coarse address; a buyer, as the broker, leaves none', async () => {
    const seller = await makeTenant(db, { kybTier: 'T2' })
    const buyer = await makeTenant(db, { kybTier: 'T2' })
    const sellerMember = await makeUser(db)
    await addMember(db, seller.id, sellerMember, 'owner')
    const buyerOfficer = await makeUser(db)
    await addMember(db, buyer.id, buyerOfficer, 'owner')
    const commitment = await makeCommitment(db, seller.id)
    const rule = await makeInstrumentRule(db)
    const listing = await makeListing(db, seller.id, commitment, rule, { state: 'intake' })
    const ip = '198.51.100.23'

    // intake → kyb_cleared is not in the matrix: each call is refused, and each refusal is a row
    // on the SELLER's chain — the row this rule is about.
    const broker = (userId: string) => ({ tenantId: null, userId, orgType: 'te_staff' as const, role: 'owner', ip })
    expect((await m.transition.transition('listing', listing, 'kyb_cleared', broker(buyerOfficer))).ok).toBe(false)
    expect((await m.transition.transition('listing', listing, 'kyb_cleared', broker(sellerMember))).ok).toBe(false)
    expect((await m.transition.transition('listing', listing, 'kyb_cleared', { tenantId: seller.id, userId: sellerMember, orgType: 'customer', role: 'owner', ip })).ok).toBe(false)

    const rows = await db.migrator<{ actor_user_id: string; ip: string | null }[]>`
      SELECT actor_user_id::text, host(ip) AS ip FROM ops.audit_event
       WHERE tenant_id = ${seller.id}::uuid AND action = 'listing.transition.kyb_cleared' ORDER BY id`
    expect(rows).toEqual([
      { actor_user_id: buyerOfficer, ip: null },
      { actor_user_id: sellerMember, ip: '198.51.100.0' },
      { actor_user_id: sellerMember, ip: '198.51.100.0' },
    ])
  })
})
