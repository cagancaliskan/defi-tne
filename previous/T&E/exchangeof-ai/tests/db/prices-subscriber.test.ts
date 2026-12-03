/* core.prices_subscriber and the weekly prices email in the database (1007; Round 4 · Part 2, L-PRICES;
   plan "PART 2", the weekly prices email). Against a real clone of the migrated template, as the
   application's roles:

     ARRIVES   the signed-out action writes as app_staff with no person: a row is born pending, never
               confirmed and never sent to — a row that claims either is refused, and so is a column
               the action never writes; the shape (language, hashes, the pending/confirmed pairs) is
               checked;
     READS     staff and the regulator read; no customer or index session reads a row; the regulator
               writes nothing;
     FLOW      the store (lib/jobs/prices-digest.ts) end to end: one row per address whatever its case;
               a second ask re-issues a pending link and kills the old one; the link confirms once and
               only while it lives; a confirmed address is never sent back to pending; unsubscribe
               deletes the row;
     WEEKLY    the `prices_digest` job through the real runner (the 1008 slot, the registry,
               ops.job_run): a week with nothing published sends nothing; a published week sends each
               confirmed address one `prices.weekly` — its unsubscribe link masked on the outbox row
               (#79) — stamps the week, and a rerun sends nothing twice. The published series are the
               one thing mocked: the clone has no index day, and lib/queries/index/public.ts is proven
               on its own (tests/db/index-series-history.test.ts). */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { EPOCH, pointAtClone } from '../actions/auth/ba-harness'
import { testDatabase, type Sql } from '../helpers/db'

const h = vi.hoisted(() => ({ published: [] as unknown[] }))
vi.mock('@/lib/queries/index/public', () => ({ publishedSeries: async () => h.published }))

const db = testDatabase('prices_subscriber')

async function failure(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    return (e as { code?: string }).code ?? '?'
  }
}

type Mods = {
  store: typeof import('@/lib/jobs/prices-digest')
  runner: typeof import('@/lib/jobs/runner')
  clock: typeof import('@/lib/clock')
  client: typeof import('@/lib/db/client')
}
let m: Mods

beforeAll(async () => {
  await pointAtClone(db)
  m = {
    store: await import('@/lib/jobs/prices-digest'),
    runner: await import('@/lib/jobs/runner'),
    clock: await import('@/lib/clock'),
    client: await import('@/lib/db/client'),
  }
}, 120_000)

afterAll(async () => {
  m?.clock.resetClockProvider()
  await m?.client.closeDb()
})

const staff = <T>(fn: (tx: Sql) => Promise<T>) => db.as('app_staff', { userId: null }, fn)
const HEX = (c: string) => c.repeat(64)
const tag = () => Math.random().toString(36).slice(2, 8)

describe('ARRIVES — signed out, as app_staff with no person', () => {
  it('a pending row is written; a confirmed or already-sent one is refused, and so is a column the action never writes', async () => {
    const t = tag()
    await staff((tx) => tx`
      INSERT INTO core.prices_subscriber (email, email_sha256, locale, confirm_token_sha256, confirm_expires_at, unsubscribe_token_sha256)
      VALUES (${`arrive-${t}@example.com`}, encode(sha256(convert_to(${t}, 'UTF8')), 'hex'), 'en', ${HEX('a')}, ops.now() + interval '48 hours',
              encode(sha256(convert_to(${`u-${t}`}, 'UTF8')), 'hex'))`)
    const [row] = await db.migrator<{ status: string; confirmed_at: unknown; last_sent_week: unknown }[]>`
      SELECT status, confirmed_at, last_sent_week FROM core.prices_subscriber WHERE email = ${`arrive-${t}@example.com`}`
    expect(row).toEqual({ status: 'pending', confirmed_at: null, last_sent_week: null })

    expect(await failure(staff((tx) => tx`
      INSERT INTO core.prices_subscriber (email, email_sha256, locale, status, confirmed_at, unsubscribe_token_sha256)
      VALUES ('x@example.com', ${HEX('b')}, 'en', 'confirmed', ops.now(), ${HEX('c')})`)), 'born confirmed').toBe('42501')
    expect(await failure(staff((tx) => tx`
      INSERT INTO core.prices_subscriber (email, email_sha256, locale, confirm_token_sha256, confirm_expires_at, unsubscribe_token_sha256, last_sent_week)
      VALUES ('x@example.com', ${HEX('b')}, 'en', ${HEX('d')}, ops.now(), ${HEX('c')}, '2026-W38')`)), 'born sent').toBe('42501')
  })

  it('the shape: a language of ours, hex hashes, a pending row with its live link, a confirmed one without', async () => {
    const ins = (over: { locale?: string; sha?: string; confirm?: string | null; expires?: boolean }) =>
      staff((tx) => tx`
        INSERT INTO core.prices_subscriber (email, email_sha256, locale, confirm_token_sha256, confirm_expires_at, unsubscribe_token_sha256)
        VALUES ('shape@example.com', ${over.sha ?? HEX('e')}, ${over.locale ?? 'en'}, ${over.confirm === undefined ? HEX('f') : over.confirm},
                ${over.expires === false ? null : EPOCH}::timestamptz, ${HEX('9')})`)
    expect(await failure(ins({ locale: 'de' }))).toBe('23514')
    expect(await failure(ins({ sha: 'Z'.repeat(64) }))).toBe('23514')
    expect(await failure(ins({ confirm: null }))).toBe('23514')
    expect(await failure(ins({ expires: false }))).toBe('23514')
    const [{ id }] = await db.migrator<{ id: string }[]>`
      INSERT INTO core.prices_subscriber (email, email_sha256, locale, confirm_token_sha256, confirm_expires_at, unsubscribe_token_sha256)
      VALUES ('shape2@example.com', ${HEX('1')}, 'en', ${HEX('2')}, ops.now(), ${HEX('3')}) RETURNING id::text`
    expect(await failure(db.migrator`UPDATE core.prices_subscriber SET status = 'confirmed', confirmed_at = ops.now() WHERE id = ${id}::uuid`), 'confirmed with a live link').toBe('23514')
  })
})

describe('READS — staff and the regulator; nobody else', () => {
  it('staff and the regulator read; a customer or index session is not granted; the regulator writes nothing', async () => {
    const n = (role: 'app_staff' | 'app_regulator') => db.as(role, {}, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM core.prices_subscriber`)
    expect((await n('app_staff'))[0]!.n).toBeGreaterThan(0)
    expect((await n('app_regulator'))[0]!.n).toBeGreaterThan(0)
    expect(await failure(db.as('app_tenant', { tenantId: null }, (tx) => tx`SELECT 1 FROM core.prices_subscriber`))).toBe('42501')
    expect(await failure(db.as('app_index', {}, (tx) => tx`SELECT 1 FROM core.prices_subscriber`))).toBe('42501')
    expect(await failure(db.as('app_regulator', {}, (tx) => tx`DELETE FROM core.prices_subscriber`))).toBe('42501')
  })
})

describe('FLOW — the store as the actions use it', () => {
  it('one row per address whatever its case; a second ask re-issues the link; it confirms once; a confirmed address stays confirmed', async () => {
    const t = tag()
    const email = `flow-${t}@example.com`
    const key = m.store.sha256Hex(email)
    const first = m.store.newConfirmToken()
    const a = await m.store.writePending({ id: crypto.randomUUID(), email, emailSha256: key, locale: 'en', confirmSha256: first.sha256 })
    expect(a).toMatchObject({ status: 'pending', inserted: true })
    const id = (a as { id: string }).id

    const second = m.store.newConfirmToken()
    const b = await m.store.writePending({ id: crypto.randomUUID(), email, emailSha256: key, locale: 'tr', confirmSha256: second.sha256 })
    expect(b).toEqual({ status: 'pending', id, inserted: false })
    const [row] = await db.migrator<{ n: number; locale: string; confirm: string; unsub: string; ttl: number }[]>`
      SELECT count(*) OVER ()::int AS n, locale, confirm_token_sha256 AS confirm, unsubscribe_token_sha256 AS unsub,
             extract(epoch FROM confirm_expires_at - ops.now())::int / 3600 AS ttl
        FROM core.prices_subscriber WHERE email_sha256 = ${key}`
    expect(row).toMatchObject({ n: 1, locale: 'tr', confirm: second.sha256, ttl: 48 })
    // The unsubscribe hash is the row's own HMAC token's.
    expect(row!.unsub).toBe(m.store.sha256Hex(m.store.unsubscribeTokenFor(id)))

    expect(await m.store.confirmByToken(first.token), 'the old link died').toBeNull()
    expect(await m.store.confirmByToken(second.token)).toEqual({ id, emailSha256: key })
    expect(await m.store.confirmByToken(second.token), 'one use').toBeNull()

    const again = await m.store.writePending({ id: crypto.randomUUID(), email, emailSha256: key, locale: 'en', confirmSha256: m.store.newConfirmToken().sha256 })
    expect(again).toEqual({ status: 'confirmed' })
    const [after] = await db.migrator<{ status: string; confirm: string | null }[]>`SELECT status, confirm_token_sha256 AS confirm FROM core.prices_subscriber WHERE id = ${id}::uuid`
    expect(after).toEqual({ status: 'confirmed', confirm: null })
    // And no runtime session can put it back to pending.
    expect(await failure(staff((tx) => tx`
      UPDATE core.prices_subscriber SET status = 'pending', confirmed_at = null, confirm_token_sha256 = ${HEX('7')}, confirm_expires_at = ops.now()
       WHERE id = ${id}::uuid`))).toBe('42501')
    // Nor change the address it was confirmed for.
    expect(await failure(staff((tx) => tx`UPDATE core.prices_subscriber SET email = 'other@example.com' WHERE id = ${id}::uuid`))).toBe('42501')
  })

  it('an expired link confirms nothing', async () => {
    const t = tag()
    const tok = m.store.newConfirmToken()
    await db.migrator`
      INSERT INTO core.prices_subscriber (email, email_sha256, locale, confirm_token_sha256, confirm_expires_at, unsubscribe_token_sha256)
      VALUES (${`expired-${t}@example.com`}, ${m.store.sha256Hex(`expired-${t}`)}, 'en', ${tok.sha256}, ${EPOCH}::timestamptz - interval '1 minute',
              ${m.store.sha256Hex(`u-expired-${t}`)})`
    expect(await m.store.confirmByToken(tok.token)).toBeNull()
  })

  it('unsubscribe deletes the row its token names, once', async () => {
    const t = tag()
    const email = `gone-${t}@example.com`
    const w = await m.store.writePending({ id: crypto.randomUUID(), email, emailSha256: m.store.sha256Hex(email), locale: 'en', confirmSha256: m.store.newConfirmToken().sha256 })
    const id = (w as { id: string }).id
    const token = m.store.unsubscribeTokenFor(id)
    expect(await m.store.deleteByUnsubscribeToken(token)).toEqual({ id, emailSha256: m.store.sha256Hex(email) })
    expect((await db.migrator`SELECT 1 FROM core.prices_subscriber WHERE id = ${id}::uuid`).length).toBe(0)
    expect(await m.store.deleteByUnsubscribeToken(token)).toBeNull()
  })
})

describe('WEEKLY — prices_digest through the runner', () => {
  const point = { code: 'AZ-PTU-1M', displayName: 'Azure PTU, up to three months', unit: '$/PTU-mo', asOf: '2026-09-11', value: '2140.50', nTx: 7, flagged: false }

  it('nothing published: nothing sent, nothing stamped', async () => {
    h.published = []
    const run = await m.runner.runKind('prices_digest')
    expect(run.status).toBe('done')
    expect(run.detail).toMatchObject({ changed: 0, detail: { skipped: 'nothing_published' } })
    const stamped = await db.migrator`SELECT 1 FROM core.prices_subscriber WHERE last_sent_week IS NOT NULL`
    expect(stamped.length).toBe(0)
  })

  it('a published week: each confirmed address gets one mail, its unsubscribe link masked on the row; a rerun sends nothing twice', async () => {
    const t = tag()
    const email = `weekly-${t}@example.com`
    const tok = m.store.newConfirmToken()
    const w = await m.store.writePending({ id: crypto.randomUUID(), email, emailSha256: m.store.sha256Hex(email), locale: 'en', confirmSha256: tok.sha256 })
    const id = (w as { id: string }).id
    await m.store.confirmByToken(tok.token)
    const pendingEmail = `pending-${t}@example.com`
    await m.store.writePending({ id: crypto.randomUUID(), email: pendingEmail, emailSha256: m.store.sha256Hex(pendingEmail), locale: 'en', confirmSha256: m.store.newConfirmToken().sha256 })

    h.published = [point]
    const run = await m.runner.runKind('prices_digest')
    expect(run.status).toBe('done')
    const week = m.store.isoWeekOf(EPOCH.slice(0, 10))
    const [row] = await db.migrator<{ last_sent_week: string }[]>`SELECT last_sent_week FROM core.prices_subscriber WHERE id = ${id}::uuid`
    expect(row!.last_sent_week).toBe(week)

    const mails = await db.migrator<{ template: string; body: string; to_address: string }[]>`
      SELECT template, body, to_address FROM ops.outbox_message WHERE to_address IN (${email}, ${pendingEmail}) AND template = 'prices.weekly'`
    expect(mails.map((x) => x.to_address)).toEqual([email])
    expect(mails[0]!.body).toContain('Azure PTU, up to three months · $2,140.50/PTU-mo · Index · 11 Sep 2026 UTC')
    expect(mails[0]!.body).toContain('/en/unsubscribe/')
    expect(mails[0]!.body, 'the unsubscribe token never reaches the outbox row').not.toContain(m.store.unsubscribeTokenFor(id))

    const rerun = await m.runner.runKind('prices_digest')
    expect(rerun.status).toBe('done')
    const again = await db.migrator`SELECT 1 FROM ops.outbox_message WHERE to_address = ${email} AND template = 'prices.weekly'`
    expect(again.length).toBe(1)
  })
})
