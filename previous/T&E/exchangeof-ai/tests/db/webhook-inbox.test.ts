/* 1300 ops.webhook_event — the webhook inbox (Round 4 · Part 3 · Stage A, lane L2; ADR-0017 §3 decision 3; CONNECT LIST
   rows 6, 12–18), on a clone of the migrated template.

     1  THE TABLE — RLS forced; app_staff reads, inserts and updates; the regulator reads; no tenant, index, login or auth
        session holds anything; the CHECKs hold (a processed Sumsub event keeps no payload; processed and dead are final).
     2  STORE ONCE — the same (provider, event id) twice is one row; a replay with another body changes nothing.
     3  PROCESS — after the store, the registered handler runs; no handler is `ignored`; a Sumsub payload is nulled in the
        statement that marks it processed; a failing handler backs off with a code, and the eighth attempt dead-letters
        the event, nulls a Sumsub payload and pages Sev-3; two workers never take the same row (SKIP LOCKED).
     4  POSTMARK → THE SUPPRESSION LIST — a hard bounce suppresses on its stream; lifting needs the provider's re-fetch.
     5  THE ROUTE — a signed Stripe delivery through `POST /api/webhooks/stripe`: verified, stored, processed after the
        response, 200; the same delivery again is a duplicate; a bad signature 401 and nothing stored; an unknown
        provider 404; a body over 1 MB 413.
     6  RETENTION — an event older than 90 days goes (lib/jobs/retention.ts), and a suppression keeps its row.

   The application modules read DATABASE_URL at import, so the clone's URLs are installed before they are imported. */
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { testDatabase } from '../helpers/db'

const db = testDatabase('webhook_inbox')

const pendingAfter: Promise<unknown>[] = []
vi.mock('next/server', async (orig) => ({ ...(await orig<typeof import('next/server')>()), after: (fn: () => Promise<unknown>) => { pendingAfter.push(fn()) } }))

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${db.name}`
  return u.toString()
}

async function failure(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    const err = e as { code?: string; cause?: { code?: string } }
    return err.code ?? err.cause?.code ?? 'error'
  }
}

type Mods = {
  inbox: typeof import('@/lib/webhooks/inbox')
  postmark: typeof import('@/lib/webhooks/handlers/postmark')
  stripe: typeof import('@/lib/webhooks/verify/stripe')
  rules: typeof import('@/lib/mail/rules')
  retention: typeof import('@/lib/jobs/retention')
  route: typeof import('@/app/api/webhooks/[provider]/route')
  clock: typeof import('@/lib/clock')
  types: typeof import('@/lib/webhooks/verify/types')
}
let m: Mods
const pages: { severity: string; code: string; ref?: string }[] = []
const pager = { page: async (a: { severity: 'sev1' | 'sev2' | 'sev3'; code: string; summary: string; ref?: string }) => { pages.push(a); return { alertId: 'x' } } }

const verified = (eventId: string, eventType: string, payload: Record<string, unknown>) => ({ ok: true as const, eventId, eventType, scope: null, payload })

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  process.env.DATABASE_AUTH_URL = onClone(process.env.DATABASE_AUTH_URL)
  m = {
    inbox: await import('@/lib/webhooks/inbox'),
    postmark: await import('@/lib/webhooks/handlers/postmark'),
    stripe: await import('@/lib/webhooks/verify/stripe'),
    rules: await import('@/lib/mail/rules'),
    retention: await import('@/lib/jobs/retention'),
    route: await import('@/app/api/webhooks/[provider]/route'),
    clock: await import('@/lib/clock'),
    types: await import('@/lib/webhooks/verify/types'),
  }
})

describe('1 · the table', () => {
  it('has RLS forced, and the privileges 1300 gives: staff SIU, regulator S, nobody else anything', async () => {
    const [t] = await db.admin<{ rls: boolean; forced: boolean; policies: string[] }[]>`
      SELECT c.relrowsecurity AS rls, c.relforcerowsecurity AS forced,
             coalesce((SELECT array_agg(p.polname::text ORDER BY p.polname) FROM pg_policy p WHERE p.polrelid = c.oid), '{}') AS policies
        FROM pg_class c WHERE c.oid = 'ops.webhook_event'::regclass`
    expect(t).toEqual({ rls: true, forced: true, policies: ['migrator_all', 'reg_r', 'staff_i', 'staff_r', 'staff_u'] })
    const privs = await db.admin<{ role: string; s: boolean; i: boolean; u: boolean; d: boolean }[]>`
      SELECT r AS role, has_table_privilege(r, 'ops.webhook_event', 'SELECT') AS s, has_table_privilege(r, 'ops.webhook_event', 'INSERT') AS i,
             has_table_privilege(r, 'ops.webhook_event', 'UPDATE') AS u, has_table_privilege(r, 'ops.webhook_event', 'DELETE') AS d
        FROM unnest(ARRAY['app_staff', 'app_regulator', 'app_tenant', 'app_index', 'app_login', 'app_auth']) AS r ORDER BY 1`
    expect(privs).toEqual([
      { role: 'app_auth', s: false, i: false, u: false, d: false },
      { role: 'app_index', s: false, i: false, u: false, d: false },
      { role: 'app_login', s: false, i: false, u: false, d: false },
      { role: 'app_regulator', s: true, i: false, u: false, d: false },
      { role: 'app_staff', s: true, i: true, u: true, d: false },
      { role: 'app_tenant', s: false, i: false, u: false, d: false },
    ])
    expect(await failure(db.as('app_tenant', {}, (tx) => tx`SELECT * FROM ops.webhook_event`))).toBe('42501')
  })

  it('refuses a processed Sumsub event that keeps its payload, and a row both processed and dead', async () => {
    const [row] = await db.migrator<{ id: string }[]>`
      INSERT INTO ops.webhook_event (provider, event_id, event_type, payload, payload_sha256)
      VALUES ('sumsub', 'check-1', 'applicantReviewed', '{"applicantId":"a"}', repeat('a', 64)) RETURNING id::text`
    expect(await failure(db.migrator`UPDATE ops.webhook_event SET processed_at = now(), outcome = 'handled' WHERE id = ${row!.id}::uuid`)).toBe('23514')
    expect(await failure(db.migrator`UPDATE ops.webhook_event SET processed_at = now(), outcome = 'handled', dead_at = now(), payload = NULL WHERE id = ${row!.id}::uuid`)).toBe('23514')
    expect(await failure(db.migrator`UPDATE ops.webhook_event SET last_error = 'Not A Code' WHERE id = ${row!.id}::uuid`)).toBe('23514')
    await db.migrator`DELETE FROM ops.webhook_event WHERE id = ${row!.id}::uuid`
  })
})

describe('2 · store once', () => {
  it('stores the same (provider, event id) once, and a different body under it changes nothing', async () => {
    const v = verified('evt_store_once', 'payment_intent.succeeded', { id: 'evt_store_once', n: 1 })
    const a = await m.inbox.storeWebhookEvent('stripe', v, 'a'.repeat(64))
    const b = await m.inbox.storeWebhookEvent('stripe', v, 'a'.repeat(64))
    const c = await m.inbox.storeWebhookEvent('stripe', { ...v, payload: { id: 'evt_store_once', n: 2 } }, 'b'.repeat(64))
    expect(a.inserted).toBe(true)
    expect([b.inserted, c.inserted]).toEqual([false, false])
    expect([b.id, c.id]).toEqual([a.id, a.id])
    const rows = await db.migrator<{ payload: { n: number }; payload_sha256: string }[]>`SELECT payload, payload_sha256 FROM ops.webhook_event WHERE event_id = 'evt_store_once'`
    expect(rows).toEqual([{ payload: { id: 'evt_store_once', n: 1 }, payload_sha256: 'a'.repeat(64) }])
  })
})

describe('3 · process', () => {
  it('runs the handler once, ignores a type nobody handles, and nulls a Sumsub payload as it marks it processed', async () => {
    const seen: string[] = []
    const handlers = [{ provider: 'sumsub' as const, types: ['applicantReviewed'], handle: async (e: { eventId: string; payload: unknown }) => { seen.push(`${e.eventId}:${JSON.stringify(e.payload)}`) } }]
    const s = await m.inbox.storeWebhookEvent('sumsub', verified('applicantReviewed:app-1:1', 'applicantReviewed', { applicantId: 'app-1' }), 'c'.repeat(64))
    const i = await m.inbox.storeWebhookEvent('iyzico', verified('ref-ignored', 'BANK_TRANSFER_AUTH', { status: 'SUCCESS' }), 'd'.repeat(64))
    const run = await m.inbox.processWebhookEvents({ ids: [s.id, i.id] }, { handlers, pager })
    expect(run.detail).toMatchObject({ handled: 1, ignored: 1, retried: 0, deadLettered: 0 })
    expect(seen).toEqual(['applicantReviewed:app-1:1:{"applicantId":"app-1"}'])
    const rows = await db.migrator<{ provider: string; outcome: string; payload: unknown; processed: boolean; attempts: number }[]>`
      SELECT provider, outcome, payload, processed_at IS NOT NULL AS processed, attempts FROM ops.webhook_event WHERE id IN (${s.id}::uuid, ${i.id}::uuid) ORDER BY provider`
    expect(rows).toEqual([
      { provider: 'iyzico', outcome: 'ignored', payload: { status: 'SUCCESS' }, processed: true, attempts: 1 },
      { provider: 'sumsub', outcome: 'handled', payload: null, processed: true, attempts: 1 },
    ])
    // Processed is final: a second run takes nothing.
    expect((await m.inbox.processWebhookEvents({ ids: [s.id, i.id] }, { handlers, pager })).examined).toBe(0)
    expect(seen).toHaveLength(1)
  })

  it('backs off a failing handler with its code, and dead-letters the eighth attempt with a Sev-3 page', async () => {
    const boom = [{ provider: 'sumsub' as const, types: ['applicantPending'], handle: async () => { throw Object.assign(new Error('Applicant Dana Doe could not be fetched'), { code: 'refetch_unavailable' }) } }]
    const s = await m.inbox.storeWebhookEvent('sumsub', verified('applicantPending:app-2:1', 'applicantPending', { applicantId: 'app-2' }), 'e'.repeat(64))
    const first = await m.inbox.processWebhookEvents({ ids: [s.id] }, { handlers: boom, pager })
    expect(first.detail).toMatchObject({ retried: 1, lastError: 'refetch_unavailable' })
    const [after1] = await db.migrator<{ attempts: number; last_error: string; later: boolean; payload: unknown }[]>`
      SELECT attempts, last_error, next_attempt_at > received_at AS later, payload FROM ops.webhook_event WHERE id = ${s.id}::uuid`
    expect(after1).toEqual({ attempts: 1, last_error: 'refetch_unavailable', later: true, payload: { applicantId: 'app-2' } })
    // Not due again until its back-off passes.
    expect((await m.inbox.processWebhookEvents({ ids: [s.id] }, { handlers: boom, pager })).examined).toBe(0)

    await db.migrator`UPDATE ops.webhook_event SET attempts = 7, next_attempt_at = received_at - interval '1 day' WHERE id = ${s.id}::uuid`
    const last = await m.inbox.processWebhookEvents({ ids: [s.id] }, { handlers: boom, pager })
    expect(last.detail).toMatchObject({ deadLettered: 1 })
    const [dead] = await db.migrator<{ attempts: number; dead: boolean; payload: unknown; processed: boolean }[]>`
      SELECT attempts, dead_at IS NOT NULL AS dead, payload, processed_at IS NOT NULL AS processed FROM ops.webhook_event WHERE id = ${s.id}::uuid`
    expect(dead).toEqual({ attempts: 8, dead: true, payload: null, processed: false })
    expect(pages.at(-1)).toMatchObject({ severity: 'sev3', code: 'webhook.dead_letter', ref: `webhook:${s.id}` })
    expect(JSON.stringify(pages)).not.toContain('Dana Doe')
  })

  it('never hands one row to two workers at once (FOR UPDATE SKIP LOCKED and the lease)', async () => {
    let inside = 0
    let most = 0
    const slow = [{ provider: 'iyzico' as const, types: ['SLOW'], handle: async () => { inside++; most = Math.max(most, inside); await new Promise((r) => setTimeout(r, 150)); inside-- } }]
    const s = await m.inbox.storeWebhookEvent('iyzico', verified('ref-slow', 'SLOW', { status: 'SUCCESS' }), 'f'.repeat(64))
    const [a, b] = await Promise.all([m.inbox.processWebhookEvents({ ids: [s.id] }, { handlers: slow, pager }), m.inbox.processWebhookEvents({ ids: [s.id] }, { handlers: slow, pager })])
    expect(a.examined + b.examined).toBe(1)
    expect(most).toBe(1)
  })
  it('the job\'s run (no ids) takes every due event', async () => {
    await m.inbox.storeWebhookEvent('iyzico', verified('ref-job-run', 'PAYOUT_COMPLETED', { status: 'SUCCESS' }), '5'.repeat(64))
    const run = await m.inbox.processWebhookEvents({}, { handlers: [], pager })
    expect(run.examined).toBeGreaterThanOrEqual(1)
    // "Now" is the business clock the inbox runs on (app.now), not the migrator connection's.
    const now = m.clock.clock().iso()
    const [due] = await db.migrator<{ n: number }[]>`
      SELECT count(*)::int AS n FROM ops.webhook_event WHERE processed_at IS NULL AND dead_at IS NULL AND next_attempt_at <= ${now}::timestamptz
         AND (claimed_until IS NULL OR claimed_until < ${now}::timestamptz)`
    expect(due!.n).toBe(0)
  })
})

describe('4 · Postmark → the suppression list', () => {
  const env = { POSTMARK_STREAM_TRANSACTIONAL: 'outbound', POSTMARK_STREAM_BROADCAST: 'broadcast' }

  it('suppresses a hard-bounced address on its stream, by hash, citing the event', async () => {
    const handlers = [m.postmark.postmarkSuppressionHandler({ env })]
    const s = await m.inbox.storeWebhookEvent('postmark', verified('Bounce:1:t', 'Bounce', { RecordType: 'Bounce', Type: 'HardBounce', Email: 'Gone@Example.test', MessageStream: 'outbound' }), '1'.repeat(64))
    expect((await m.inbox.processWebhookEvents({ ids: [s.id] }, { handlers, pager })).detail.handled).toBe(1)
    const rows = await db.migrator<{ address_sha256: string; stream: string; reason: string; source: string; webhook_event_id: string }[]>`
      SELECT address_sha256, stream, reason, source, webhook_event_id::text FROM ops.mail_suppression`
    expect(rows).toEqual([{ address_sha256: m.rules.addressSha256('gone@example.test'), stream: 'transactional', reason: 'hard_bounce', source: 'postmark_webhook', webhook_event_id: s.id }])
    // The address was in the payload; the list keeps its hash only, and so does the event once it is processed.
    const [kept] = await db.migrator<{ payload: unknown }[]>`SELECT payload FROM ops.webhook_event WHERE id = ${s.id}::uuid`
    expect(kept!.payload).toBeNull()
  })

  it('lifts it only when the provider, re-fetched, says it is gone; a transport that cannot tell is retried', async () => {
    const lift = (id: string) => verified(`SubscriptionChange:${id}:t`, 'SubscriptionChange', { RecordType: 'SubscriptionChange', Recipient: 'gone@example.test', SuppressSending: false, MessageStream: 'outbound' })
    const unknown = [m.postmark.postmarkSuppressionHandler({ env, mailer: async () => ({ suppressionOf: async () => null }) })]
    const a = await m.inbox.storeWebhookEvent('postmark', lift('a'), '2'.repeat(64))
    expect((await m.inbox.processWebhookEvents({ ids: [a.id] }, { handlers: unknown, pager })).detail).toMatchObject({ retried: 1, lastError: 'refetch_unavailable' })
    expect((await db.migrator`SELECT 1 FROM ops.mail_suppression`).length).toBe(1)

    const still = [m.postmark.postmarkSuppressionHandler({ env, mailer: async () => ({ suppressionOf: async () => true }) })]
    const b = await m.inbox.storeWebhookEvent('postmark', lift('b'), '3'.repeat(64))
    await m.inbox.processWebhookEvents({ ids: [b.id] }, { handlers: still, pager })
    expect((await db.migrator`SELECT 1 FROM ops.mail_suppression`).length).toBe(1)

    const gone = [m.postmark.postmarkSuppressionHandler({ env, mailer: async () => ({ suppressionOf: async () => false }) })]
    const c = await m.inbox.storeWebhookEvent('postmark', lift('c'), '4'.repeat(64))
    expect((await m.inbox.processWebhookEvents({ ids: [c.id] }, { handlers: gone, pager })).detail.handled).toBe(1)
    expect((await db.migrator`SELECT 1 FROM ops.mail_suppression`).length).toBe(0)
  })
})

describe('5 · the route', () => {
  const SECRET = 'whsec_test_route_0123456789abcdef'
  const nowSec = () => Math.floor(new m.clock.SystemClock().now().getTime() / 1000)
  const post = (provider: string, body: Uint8Array, headers: Record<string, string>) =>
    m.route.POST(new Request(`http://localhost:3000/api/webhooks/${provider}`, { method: 'POST', headers, body: body as Uint8Array<ArrayBuffer> }), { params: Promise.resolve({ provider }) })

  it('verifies, stores, answers 200 and processes after the response; the same delivery again is a duplicate', async () => {
    process.env.STRIPE_WEBHOOK_SECRET_PLATFORM = SECRET
    try {
      const raw = new Uint8Array(Buffer.from(JSON.stringify({ id: 'evt_route_1', type: 'customer.created', data: {} })))
      const t = nowSec()
      const headers = { 'content-type': 'application/json', 'stripe-signature': `t=${t},v1=${m.stripe.stripeSignature(SECRET, t, raw)}` }
      const res = await post('stripe', raw, headers)
      expect(res.status).toBe(200)
      expect(await res.json()).toEqual({ received: true, duplicate: false })
      await Promise.all(pendingAfter.splice(0))
      const [row] = await db.migrator<{ scope: string; outcome: string; sha: string }[]>`SELECT scope, outcome, payload_sha256 AS sha FROM ops.webhook_event WHERE event_id = 'evt_route_1'`
      expect(row).toEqual({ scope: 'platform', outcome: 'ignored', sha: m.types.sha256Hex(raw) })

      const again = await post('stripe', raw, headers)
      expect(await again.json()).toEqual({ received: true, duplicate: true })
      expect(pendingAfter).toHaveLength(0)

      const bad = await post('stripe', raw, { ...headers, 'stripe-signature': `t=${t},v1=${'0'.repeat(64)}` })
      expect(bad.status).toBe(401)
      expect(await bad.json()).toEqual({ refused: 'webhook_signature_invalid' })
    } finally {
      delete process.env.STRIPE_WEBHOOK_SECRET_PLATFORM
    }
    expect((await post('stripe', new Uint8Array(2), {})).status, 'no secret configured: nothing is connected here').toBe(404)
    expect((await post('paypal', new Uint8Array(2), {})).status).toBe(404)
    expect((await post('sumsub', new Uint8Array(1024 * 1024 + 1), {})).status).toBe(413)
    expect((await db.migrator`SELECT 1 FROM ops.webhook_event WHERE event_id LIKE 'evt_route%'`).length).toBe(1)
  })
})

describe('6 · retention', () => {
  it('deletes an event older than ninety days, and a suppression it caused keeps its row', async () => {
    // Ninety-one days before the business clock the job counts from.
    const at = new m.clock.OffsetClock(m.clock.clock(), -91 * m.clock.DAY_MS).iso()
    const [old] = await db.migrator<{ id: string }[]>`
      INSERT INTO ops.webhook_event (provider, event_id, event_type, payload, payload_sha256, received_at)
      VALUES ('postmark', 'Bounce:old:t', 'Bounce', '{}', repeat('9', 64), ${at}::timestamptz) RETURNING id::text`
    await db.migrator`INSERT INTO ops.mail_suppression (address_sha256, stream, reason, source, webhook_event_id) VALUES (repeat('8', 64), 'all', 'spam_complaint', 'postmark_webhook', ${old!.id}::uuid)`
    const run = await m.retention.retention()
    expect(run.detail.deleted.webhookEvent).toBeGreaterThanOrEqual(1)
    expect((await db.migrator`SELECT 1 FROM ops.webhook_event WHERE id = ${old!.id}::uuid`).length).toBe(0)
    const [kept] = await db.migrator<{ webhook_event_id: string | null }[]>`SELECT webhook_event_id::text FROM ops.mail_suppression WHERE address_sha256 = repeat('8', 64)`
    expect(kept).toEqual({ webhook_event_id: null })
  })
})
