/* core.lead in the database (0914_core_lead.sql; Round 3 · Stage 6, lane B; plan Part 5a). Proven
   against a real clone of the migrated template, as the application's roles:

     ARRIVES   the signed-out action writes as app_staff with no person (`asStaff(null, …)`): a row
               is born unhandled and uninvited — a row that claims either is refused, and so is a
               column the action never writes;
     HANDLED   the desk records its own handling: invited_* / handled_* name the person of the
               session, never anybody else, and never a session with no person; one person may
               invite and another handle; nothing deletes a row at runtime;
     READS     staff and the regulator read; no customer, provider or index session reads a row;
               the regulator writes nothing;
     SHAPE     the kind, the interest, the language and the message length are checked; the two
               handling pairs are all or nothing;
     KEPT      the nightly retention job deletes a message older than twelve months, and only that. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { EPOCH, pointAtClone } from '../actions/auth/ba-harness'
import { testDatabase, type Sql } from '../helpers/db'
import { makeUser } from '../helpers/factories'

const db = testDatabase('lead_rls')

async function failure(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    const err = e as { code?: string }
    return err.code ?? '?'
  }
}

let ada: string
let bora: string

type Mods = {
  runner: typeof import('@/lib/jobs/runner')
  clock: typeof import('@/lib/clock')
  client: typeof import('@/lib/db/client')
}
let m: Mods

beforeAll(async () => {
  ada = await makeUser(db, { name: 'Ada Desk' })
  bora = await makeUser(db, { name: 'Bora Desk' })
  await pointAtClone(db)
  m = { runner: await import('@/lib/jobs/runner'), clock: await import('@/lib/clock'), client: await import('@/lib/db/client') }
}, 120_000)

afterAll(async () => {
  m?.clock.resetClockProvider()
  await m?.client.closeDb()
})

const staff = <T>(userId: string | null, fn: (tx: Sql) => Promise<T>) => db.as('app_staff', { userId }, fn)
const arrive = (over: Partial<{ kind: string; interest: string; message: string | null; locale: string; email: string }> = {}) =>
  staff(null, (tx) => tx<{ id: string }[]>`
    INSERT INTO core.lead (kind, name, email, company, interest, message, locale)
    VALUES (${over.kind ?? 'contact'}, 'Rosalind Beck', ${over.email ?? 'rosalind@cartwright.example'}, 'Cartwright', ${over.interest ?? 'buy'},
            ${over.message ?? null}, ${over.locale ?? 'en'})
    RETURNING id::text`).then((r) => r[0].id)

describe('ARRIVES — signed out, as app_staff with no person', () => {
  it('a message is written unhandled and uninvited', async () => {
    const id = await arrive({ kind: 'waitlist', interest: 'provider' })
    const [row] = await db.migrator<{ kind: string; interest: string; handled_at: unknown; invited_at: unknown; created_at: unknown }[]>`
      SELECT kind, interest, handled_at, invited_at, created_at FROM core.lead WHERE id = ${id}::uuid`
    expect(row).toMatchObject({ kind: 'waitlist', interest: 'provider', handled_at: null, invited_at: null })
    expect(row.created_at).not.toBeNull()
  })

  it('a row that claims to be handled or invited already is refused, and so is a column the action never writes', async () => {
    expect(await failure(staff(ada, (tx) => tx`
      INSERT INTO core.lead (kind, name, email, interest, locale, handled_at, handled_by)
      VALUES ('contact', 'X Y', 'x@example.com', 'buy', 'en', ops.now(), ${ada})`))).toBe('42501')
    expect(await failure(staff(null, (tx) => tx`
      INSERT INTO core.lead (kind, name, email, interest, locale, note) VALUES ('contact', 'X Y', 'x@example.com', 'buy', 'en', 'pre-filled')`))).toBe('42501')
  })
})

describe('HANDLED — the desk records its own handling', () => {
  it('invite and handle as yourself; another person may handle what one invited', async () => {
    const id = await arrive()
    const invited = await staff(ada, (tx) => tx`UPDATE core.lead SET invited_at = ops.now(), invited_by = ${ada} WHERE id = ${id}::uuid`)
    expect(invited.count).toBe(1)
    const handled = await staff(bora, (tx) => tx`UPDATE core.lead SET handled_at = ops.now(), handled_by = ${bora}, note = 'Replied.' WHERE id = ${id}::uuid`)
    expect(handled.count).toBe(1)
    const [row] = await db.migrator<{ invited_by: string; handled_by: string; note: string }[]>`
      SELECT invited_by::text, handled_by::text, note FROM core.lead WHERE id = ${id}::uuid`
    expect(row).toEqual({ invited_by: ada, handled_by: bora, note: 'Replied.' })
  })

  it('a handling that names somebody else, or no person at all, is refused', async () => {
    const id = await arrive()
    expect(await failure(staff(ada, (tx) => tx`UPDATE core.lead SET handled_at = ops.now(), handled_by = ${bora} WHERE id = ${id}::uuid`))).toBe('42501')
    expect(await failure(staff(ada, (tx) => tx`UPDATE core.lead SET invited_at = ops.now(), invited_by = ${bora} WHERE id = ${id}::uuid`))).toBe('42501')
    expect(await failure(staff(null, (tx) => tx`UPDATE core.lead SET note = 'anonymous' WHERE id = ${id}::uuid`))).toBe('42501')
  })

  it('the message itself is not edited, and nothing deletes a row at runtime', async () => {
    const id = await arrive()
    expect(await failure(staff(ada, (tx) => tx`UPDATE core.lead SET email = 'other@example.com' WHERE id = ${id}::uuid`))).toBe('42501')
    expect(await failure(staff(ada, (tx) => tx`DELETE FROM core.lead WHERE id = ${id}::uuid`))).toBe('42501')
  })

  it('the pairs are all or nothing', async () => {
    const id = await arrive()
    expect(await failure(db.migrator`UPDATE core.lead SET handled_at = ops.now() WHERE id = ${id}::uuid`)).toBe('23514')
    expect(await failure(db.migrator`UPDATE core.lead SET invited_by = ${ada} WHERE id = ${id}::uuid`)).toBe('23514')
  })
})

describe('READS — staff and the regulator, nobody else', () => {
  it('staff and the regulator read every message; the regulator writes none', async () => {
    await arrive()
    const all = (await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM core.lead`)[0].n
    expect((await staff(ada, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM core.lead`))[0].n).toBe(all)
    expect((await db.as('app_regulator', {}, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM core.lead`))[0].n).toBe(all)
    expect(await failure(db.as('app_regulator', {}, (tx) => tx`
      INSERT INTO core.lead (kind, name, email, interest, locale) VALUES ('contact', 'X Y', 'x@example.com', 'buy', 'en')`))).toBe('42501')
  })

  it('a customer, provider or index session reads nothing at all', async () => {
    for (const role of ['app_tenant', 'app_index'] as const) {
      expect(await failure(db.as(role, { tenantId: null, userId: null }, (tx) => tx`SELECT id FROM core.lead LIMIT 1`)), role).toBe('42501')
    }
  })
})

describe('SHAPE', () => {
  it('kind, interest, language and length are checked', async () => {
    expect(await failure(arrive({ kind: 'sales' }))).toBe('23514')
    expect(await failure(arrive({ interest: 'everything' }))).toBe('23514')
    expect(await failure(arrive({ locale: 'de' }))).toBe('23514')
    expect(await failure(arrive({ message: 'x'.repeat(2001) }))).toBe('23514')
    expect(await failure(arrive({ interest: 'question', message: 'x'.repeat(2000) }))).toBeNull()
  })
})

describe('KEPT — twelve months (lib/jobs/retention.ts)', () => {
  it('the retention job deletes a message older than twelve months, and only that', async () => {
    const tag = Math.random().toString(36).slice(2, 8)
    await db.migrator`
      INSERT INTO core.lead (kind, name, email, interest, locale, created_at) VALUES
        ('contact', 'Old One', ${`old-${tag}@example.com`}, 'buy', 'en', ${EPOCH}::timestamptz - interval '366 days'),
        ('waitlist', 'Recent One', ${`recent-${tag}@example.com`}, 'sell', 'tr', ${EPOCH}::timestamptz - interval '364 days')`
    const run = await m.runner.runKind('retention')
    expect(run.status).toBe('done')
    expect((run.detail as { detail: { deleted: Record<string, number> } }).detail.deleted.lead).toBeGreaterThanOrEqual(1)
    const left = (await db.migrator<{ email: string }[]>`SELECT email FROM core.lead WHERE email LIKE ${`%-${tag}@example.com`}`).map((r) => r.email)
    expect(left).toEqual([`recent-${tag}@example.com`])
  })
})
