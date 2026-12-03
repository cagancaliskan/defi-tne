/* The outbox seals what it masks, and the dispatcher nulls it when it sends (Round 4 · Part 3 · Stage A, lane L2; plan
   "PART 3", "Mail/chat/pager"; ADR-0017 §3 decisions 4 and 9; migration 1301; debt register #79 — closed in dev here),
   on a clone of the migrated template.

     1  SEALED IN DEV — a password reset queued with its TRUE link: the row's subject and body are masked (the link keeps
        its shape, never its key), the true values are a `tev1.local.` envelope in `sealed_vars`, and every reader the
        platform has (staff, the regulator, the mock mailer's own login) reads the masked body only.
     2  SENT, THEN NULLED — the dispatcher opens the envelope in memory, hands the transport the TRUE link, stamps
        `sent_at` and nulls `sealed_vars` in one statement; the database refuses a sent row that keeps its envelope.
     3  NEVER FAILS ON SEALING (the binding rule from batch 1) — in staging before stage C sealing is refused (KMS only,
        no key; or the key set and the KMS call not built): the mail is still queued, masked, `sealed_vars` NULL and
        `unsealed_reason` saying why, and the dispatcher sends the masked body only. The queue is the same for the mock
        and the real mailer, so neither fails an enqueue over a seal.
     4  HOLDS — an address on the suppression list is held `suppressed` for good (its envelope nulled, nothing sent); a
        commercial mail to a recipient in Türkiye is held `iys_pending` (its envelope kept); the same commercial mail to
        anyone else leaves on the broadcast stream with the TRUE one-click unsubscribe link in its headers.
     5  FAILURE — a transport that cannot send backs the row off with a code; the eighth attempt gives it up, nulls its
        envelope and pages Sev-3.
     6  THE MOCK MAILER AND THE REAL PAGER — `createMockMailer().send` seals in dev (debt #79 closes there); the real pager
        always writes the internal alert row and, PagerDuty not being built yet, mails OPS_ALERT_TO for a Sev-2 and not
        for a Sev-3.

   The application modules read DATABASE_URL at import, so the clone's URLs are installed before they are imported. */
import { beforeAll, describe, expect, it } from 'vitest'

import type { OutgoingMail } from '@/adapters/types'
import { testDatabase } from '../helpers/db'

const db = testDatabase('outbox_sealed')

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

const DEV = { APP_ENV: 'dev', OUTBOX_SEAL_KEY: 'k'.repeat(64), BETTER_AUTH_SECRET: 'b'.repeat(64) }
const STAGING = { APP_ENV: 'staging', ADAPTER_MAILER: 'mock' }
const TOKEN = 'sDp2qmLhQSzOmPqi15ddzYX5'
const RESET = `http://localhost:3000/en/reset/${TOKEN}`

type Mods = {
  outbox: typeof import('@/lib/mail/outbox')
  dispatch: typeof import('@/lib/mail/dispatch')
  envelope: typeof import('@/lib/crypto/envelope')
  mock: typeof import('@/adapters/mock/mailer')
  pager: typeof import('@/adapters/real/pager')
}
let m: Mods
let wrapper: import('@/lib/crypto/envelope').KeyWrapper
const sent: OutgoingMail[] = []
const capture = { deliver: async (mail: OutgoingMail) => { sent.push(mail); return { providerMessageId: `pm-${sent.length}` } } }
const pages: { severity: string; code: string; ref?: string }[] = []
const pager = { page: async (a: { severity: 'sev1' | 'sev2' | 'sev3'; code: string; summary: string; ref?: string }) => { pages.push(a); return { alertId: 'x' } } }

const reset = (key: string, to = `dana.${key}@example.test`) => ({ to, template: 'password.reset', locale: 'en' as const, vars: { name: 'Dana', resetUrl: RESET }, idempotencyKey: key })
const row = async (id: string) =>
  (await db.migrator<{ subject: string; body: string; sealed_vars: string | null; unsealed_reason: string | null; mail_class: string; sent: boolean; held_reason: string | null; attempts: number; last_error: string | null; failed: boolean; provider_message_id: string | null }[]>`
    SELECT subject, body, sealed_vars, unsealed_reason, mail_class, sent_at IS NOT NULL AS sent, held_reason, attempts, last_error, failed_at IS NOT NULL AS failed, provider_message_id
      FROM ops.outbox_message WHERE id = ${id}::uuid`)[0]!

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  process.env.DATABASE_AUTH_URL = onClone(process.env.DATABASE_AUTH_URL)
  m = {
    outbox: await import('@/lib/mail/outbox'),
    dispatch: await import('@/lib/mail/dispatch'),
    envelope: await import('@/lib/crypto/envelope'),
    mock: await import('@/adapters/mock/mailer'),
    pager: await import('@/adapters/real/pager'),
  }
  wrapper = m.envelope.localKeyWrapper(DEV)
})

describe('1 · sealed in dev, masked for every reader', () => {
  let id: string
  it('masks the row and seals the true values with the local key', async () => {
    const q = await m.outbox.queueMail(reset('seal-1'), { channel: 'email', wrapper: () => wrapper })
    id = q.outboxId
    expect(q).toMatchObject({ sealed: true, unsealedReason: null, mailClass: 'transactional' })
    const r = await row(id)
    expect(r.body).toContain('/en/reset/••••••')
    expect(`${r.subject}\n${r.body}\n${r.sealed_vars}`).not.toContain(TOKEN)
    expect(r.sealed_vars).toMatch(/^tev1\.local\./)
    expect(r.unsealed_reason).toBeNull()
    // The envelope opens to the true values — under this row's context only.
    expect(await m.envelope.withOpenedString(r.sealed_vars!, m.outbox.outboxSealContext(id), async (v) => JSON.parse(v), wrapper)).toEqual({ name: 'Dana', resetUrl: RESET })
    expect(await failure(m.envelope.withOpenedString(r.sealed_vars!, m.outbox.outboxSealContext('another-row'), async (v) => v, wrapper))).toBe('envelope_open_failed')
  })

  it('reads masked as staff, as the regulator and on the login connection', async () => {
    for (const role of ['app_staff', 'app_regulator'] as const) {
      const [r] = await db.as(role, {}, (tx) => tx<{ body: string }[]>`SELECT body FROM ops.outbox_message WHERE id = ${id}::uuid`)
      expect(r!.body, role).toContain('/en/reset/••••••')
      expect(r!.body, role).not.toContain(TOKEN)
    }
    const [l] = await db.login<{ body: string }[]>`SELECT body FROM ops.outbox_message WHERE id = ${id}::uuid`
    expect(l!.body).not.toContain(TOKEN)
  })

  it('queues one row for a retried key', async () => {
    const again = await m.outbox.queueMail(reset('seal-1'), { channel: 'email', wrapper: () => wrapper })
    expect(again.outboxId).toBe(id)
    expect((await db.migrator`SELECT 1 FROM ops.outbox_message WHERE id = ${id}::uuid`).length).toBe(1)
  })

  it('2 · sends the TRUE link, then keeps none: sent_at set and sealed_vars NULL in one statement', async () => {
    const run = await m.dispatch.dispatchOutbox({ ids: [id] }, { mailer: capture, wrapper, pager })
    expect(run.detail).toMatchObject({ sent: 1, asStored: 0 })
    const mail = sent.at(-1)!
    expect(mail.body).toContain(RESET)
    expect(mail).toMatchObject({ outboxId: id, channel: 'email', to: 'dana.seal-1@example.test', stream: 'transactional', template: 'password.reset', headers: {} })
    const r = await row(id)
    expect(r).toMatchObject({ sent: true, sealed_vars: null, attempts: 1, provider_message_id: `pm-${sent.length}` })
    expect(r.body).not.toContain(TOKEN)
    // Sent is final.
    expect((await m.dispatch.dispatchOutbox({ ids: [id] }, { mailer: capture, wrapper, pager })).examined).toBe(0)
  })

  it('refuses, in the database, a sent row that keeps its envelope', async () => {
    const q = await m.outbox.queueMail(reset('seal-check'), { channel: 'email', wrapper: () => wrapper })
    expect(await failure(db.migrator`UPDATE ops.outbox_message SET sent_at = now() WHERE id = ${q.outboxId}::uuid`)).toBe('23514')
    expect(await failure(db.migrator`UPDATE ops.outbox_message SET sealed_vars = 'plain text' WHERE id = ${q.outboxId}::uuid`)).toBe('23514')
  })
})

describe('3 · never fails on sealing', () => {
  it('in staging with no KMS key: queued masked, sealed_vars NULL, seal_mode_refused — and sent masked', async () => {
    const q = await m.outbox.queueMail(reset('staging-1'), { channel: 'email', env: STAGING })
    expect(q).toMatchObject({ sealed: false, unsealedReason: 'seal_mode_refused' })
    const r = await row(q.outboxId)
    expect(r).toMatchObject({ sealed_vars: null, unsealed_reason: 'seal_mode_refused' })
    expect(r.body).not.toContain(TOKEN)
    const run = await m.dispatch.dispatchOutbox({ ids: [q.outboxId] }, { mailer: capture, wrapper, pager })
    expect(run.detail).toMatchObject({ sent: 1, asStored: 1 })
    expect(sent.at(-1)!.body).toBe(r.body)
    expect(sent.at(-1)!.body).not.toContain(TOKEN)
  })

  it('on a transport that really delivers, an unsealed row is given up as sealed_unavailable and nothing is sent', async () => {
    const q = await m.outbox.queueMail(reset('staging-real-1'), { channel: 'email', env: STAGING })
    const before = sent.length
    const run = await m.dispatch.dispatchOutbox({ ids: [q.outboxId] }, { mailer: capture, wrapper, pager, realTransport: true })
    expect(run.detail).toMatchObject({ sent: 0, failed: 1, lastError: 'sealed_unavailable' })
    expect(sent.length).toBe(before)
    expect(await row(q.outboxId)).toMatchObject({ sent: false, failed: true, last_error: 'sealed_unavailable', sealed_vars: null })
    expect(pages.at(-1)).toMatchObject({ severity: 'sev3', code: 'mail.dead_letter', ref: `outbox:${q.outboxId}` })
  })

  it('on a transport that really delivers, an unsealed commercial mail never leaves without its List-Unsubscribe', async () => {
    const q = await m.outbox.queueMail(
      { to: 'e@example.com', template: 'prices.weekly', locale: 'en', vars: { weekOf: '12 Oct 2026', seriesLines: 'AZ-PTU · 1.00 · transacted · 2026-10-09', url: 'http://localhost:3000/en/series', unsubscribeUrl: 'http://localhost:3000/en/unsubscribe/UNSUB-real-1' }, idempotencyKey: 'real-weekly-1' },
      { channel: 'email', env: STAGING },
    )
    expect(q).toMatchObject({ sealed: false, unsealedReason: 'seal_mode_refused', mailClass: 'commercial' })
    const before = sent.length
    const run = await m.dispatch.dispatchOutbox({ ids: [q.outboxId] }, { mailer: capture, wrapper, pager, realTransport: true })
    expect(run.detail).toMatchObject({ sent: 0, failed: 1 })
    expect(sent.length).toBe(before)
    expect(await row(q.outboxId)).toMatchObject({ sent: false, failed: true })
  })

  it('in staging with the KMS key named but its call not built (before stage C): seal_not_built, still queued', async () => {
    const q = await m.outbox.queueMail(reset('staging-2'), { channel: 'email', env: { ...STAGING, ADAPTER_MAILER: 'real', KMS_KEY_ID_SECRETS: 'alias/te-secrets', AWS_REGION: 'eu-central-1' } })
    expect(q).toMatchObject({ sealed: false, unsealedReason: 'seal_not_built' })
    expect((await row(q.outboxId)).body).not.toContain(TOKEN)
  })

  it('a mail with no secret in it needs no envelope and carries no reason', async () => {
    const q = await m.outbox.queueMail({ to: 'x@example.test', template: 'waitlist.approved', locale: 'en', vars: { name: 'X', inviteUrl: 'http://localhost:3000/en/login' }, idempotencyKey: 'plain-1' }, { channel: 'email', env: STAGING })
    expect(q).toMatchObject({ sealed: false, unsealedReason: null })
  })
})

describe('4 · holds', () => {
  it('holds a mail to a suppressed address for good, nulls its envelope and sends nothing', async () => {
    const to = 'Bounced@Example.test'
    await db.migrator`INSERT INTO ops.mail_suppression (address_sha256, stream, reason, source) VALUES (${m.dispatch.addressSha256(to)}, 'all', 'hard_bounce', 'staff')`
    const q = await m.outbox.queueMail(reset('held-1', to), { channel: 'email', wrapper: () => wrapper })
    const before = sent.length
    const run = await m.dispatch.dispatchOutbox({ ids: [q.outboxId] }, { mailer: capture, wrapper, pager })
    expect(run.detail).toMatchObject({ suppressed: 1, sent: 0 })
    expect(sent.length).toBe(before)
    expect(await row(q.outboxId)).toMatchObject({ held_reason: 'suppressed', sealed_vars: null, sent: false })
    expect((await m.dispatch.dispatchOutbox({ ids: [q.outboxId] }, { mailer: capture, wrapper, pager })).examined).toBe(0)
  })

  const weekly = (key: string, locale: 'en' | 'tr', to: string) => ({
    to,
    template: 'prices.weekly',
    locale,
    vars: { weekOf: '12 Oct 2026', seriesLines: 'AZ-PTU · 1.00 · transacted · 2026-10-09', url: 'http://localhost:3000/en/series', unsubscribeUrl: `http://localhost:3000/${locale}/unsubscribe/UNSUB-${key}` },
    idempotencyKey: key,
  })

  it('holds a commercial mail to a recipient in Türkiye for İYS, keeping its envelope', async () => {
    for (const [key, locale, to] of [['iys-1', 'tr', 'a@example.com'], ['iys-2', 'en', 'b@firma.com.tr']] as const) {
      const q = await m.outbox.queueMail(weekly(key, locale, to), { channel: 'email', wrapper: () => wrapper })
      expect(q.mailClass).toBe('commercial')
      const run = await m.dispatch.dispatchOutbox({ ids: [q.outboxId] }, { mailer: capture, wrapper, pager })
      expect(run.detail, key).toMatchObject({ heldIys: 1, sent: 0 })
      const r = await row(q.outboxId)
      expect(r, key).toMatchObject({ held_reason: 'iys_pending', sent: false, mail_class: 'commercial' })
      expect(r.sealed_vars, key).toMatch(/^tev1\.local\./)
      expect(r.body, key).not.toContain(`UNSUB-${key}`)
    }
  })

  it('sends it to anyone else on the broadcast stream with the TRUE one-click unsubscribe link', async () => {
    const q = await m.outbox.queueMail(weekly('weekly-1', 'en', 'c@example.com'), { channel: 'email', wrapper: () => wrapper })
    await m.dispatch.dispatchOutbox({ ids: [q.outboxId] }, { mailer: capture, wrapper, pager })
    expect(sent.at(-1)).toMatchObject({
      stream: 'broadcast',
      headers: { 'List-Unsubscribe': '<http://localhost:3000/api/mail/unsubscribe/UNSUB-weekly-1>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
    })
    expect(sent.at(-1)!.body).toContain('UNSUB-weekly-1')
    expect(await row(q.outboxId)).toMatchObject({ sent: true, sealed_vars: null })
  })
})

describe('5 · failure', () => {
  it('backs off with a code, and gives up at the eighth attempt with its envelope nulled and a Sev-3 page', async () => {
    const broken = { deliver: async () => { throw Object.assign(new Error('Postmark said no to dana@example.test'), { code: 'adapter_not_built' }) } }
    const q = await m.outbox.queueMail(reset('fail-1'), { channel: 'email', wrapper: () => wrapper })
    const first = await m.dispatch.dispatchOutbox({ ids: [q.outboxId] }, { mailer: broken, wrapper, pager })
    expect(first.detail).toMatchObject({ retried: 1, lastError: 'adapter_not_built' })
    expect(await row(q.outboxId)).toMatchObject({ attempts: 1, last_error: 'adapter_not_built', sent: false, failed: false })
    expect((await row(q.outboxId)).sealed_vars).toMatch(/^tev1\./)
    expect((await m.dispatch.dispatchOutbox({ ids: [q.outboxId] }, { mailer: broken, wrapper, pager })).examined, 'not due before its back-off').toBe(0)

    await db.migrator`UPDATE ops.outbox_message SET attempts = 7, next_attempt_at = queued_at - interval '1 day' WHERE id = ${q.outboxId}::uuid`
    const last = await m.dispatch.dispatchOutbox({ ids: [q.outboxId] }, { mailer: broken, wrapper, pager })
    expect(last.detail).toMatchObject({ failed: 1 })
    expect(await row(q.outboxId)).toMatchObject({ attempts: 8, failed: true, sealed_vars: null, sent: false })
    expect(pages.at(-1)).toMatchObject({ severity: 'sev3', code: 'mail.dead_letter', ref: `outbox:${q.outboxId}` })
    expect(JSON.stringify(pages)).not.toContain('dana@example.test')
  })
})

describe('6 · the mock mailer and the real pager', () => {
  it('the mock mailer masks and seals in dev (debt #79 closes there)', async () => {
    const saved = { ...process.env }
    Object.assign(process.env, DEV)
    try {
      const { outboxId } = await m.mock.createMockMailer().send(reset('mock-1'))
      const r = await row(outboxId)
      expect(r.sealed_vars).toMatch(/^tev1\.local\./)
      expect(`${r.subject}\n${r.body}`).not.toContain(TOKEN)
    } finally {
      process.env = saved
    }
  })

  it('the real pager writes the row always, and mails OPS_ALERT_TO for a Sev-2 that PagerDuty did not take', async () => {
    const p = m.pager.createRealPager({ OPS_ALERT_TO: 'oncall@exchangeof.test' })
    const two = await p.page({ severity: 'sev2', code: 'recon.break', summary: 'three-way break over $0.01', ref: 'slice-9' })
    const three = await p.page({ severity: 'sev3', code: 'fx.crosscheck_failed', summary: 'ECB and TCMB disagree', ref: 'fx:USD/TRY:2026-10-09' })
    const alerts = await db.migrator<{ id: string; severity: number }[]>`SELECT id::text, severity FROM ops.internal_alert WHERE id IN (${two.alertId}::uuid, ${three.alertId}::uuid) ORDER BY severity`
    expect(alerts.map((a) => a.severity)).toEqual([2, 3])
    const mails = await db.migrator<{ template: string | null; subject: string; body: string }[]>`SELECT template, subject, body FROM ops.outbox_message WHERE to_address = 'oncall@exchangeof.test'`
    expect(mails).toHaveLength(1)
    expect(mails[0]).toMatchObject({ template: null, subject: 'Sev-2 recon.break' })
    expect(mails[0]!.body).toContain('adapter_not_built')
  })
})

describe('7 · the job\'s run (no ids)', () => {
  it('takes every due row, and leaves none due behind it', async () => {
    // "Now" is the business clock the dispatcher runs on (app.now), not the migrator connection's.
    const now = (await import('@/lib/clock')).clock().iso()
    const due = async () =>
      (await db.migrator<{ n: number }[]>`
        SELECT count(*)::int AS n FROM ops.outbox_message
         WHERE sent_at IS NULL AND failed_at IS NULL AND held_reason IS NULL
           AND (next_attempt_at IS NULL OR next_attempt_at <= ${now}::timestamptz) AND (claimed_until IS NULL OR claimed_until < ${now}::timestamptz)`)[0]!.n
    expect(await due()).toBeGreaterThan(0)
    const run = await m.dispatch.dispatchOutbox({}, { mailer: capture, wrapper, pager })
    expect(run.examined).toBeGreaterThan(0)
    expect(await due()).toBe(0)
    // Nothing sent keeps an envelope (the CHECK makes it so; this reads it back).
    expect((await db.migrator`SELECT 1 FROM ops.outbox_message WHERE sent_at IS NOT NULL AND sealed_vars IS NOT NULL`).length).toBe(0)
  })
})
