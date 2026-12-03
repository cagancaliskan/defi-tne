/* "Got it" takes a group's open alerts as one comma list (lib/actions/register/alert-ids.ts,
   24 Sep 2026): one to fifty uuids, trimmed and de-duplicated before they are counted. The
   statement's all-or-nothing count depends on that — a repeated id counted twice could never
   match the rows it finds. The database half (RLS, suppressed, another tenant, the permission,
   the open set read whole) is tests/db/register.test.ts.

   The action's own shape is checked here too, with the transaction and the guard stood in for:
     · a short count is refused INSIDE the transaction, so `withSession` rolls the press back
       rather than committing half a group under a `not_found` (the fake transaction below
       counts a throw from inside its callback as a rollback, and anything else as a commit);
     · a full press writes one audit row per alert and answers with no ref — the banner would
       print a ref as a uuid in <code> beside "Marked as seen.". */
import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// No database in the unit config. The schema module imports only zod; the mock is here so a
// later import of the query layer through it cannot open a pool at import.
vi.mock('@/lib/db/client', () => ({ db: {}, runtimeSql: () => ({}), migratorSql: () => ({}), loadClockOverride: async () => null }))

/* What the action sees of the database and the guard. `moved` is what the one statement
   returns; `tx` counts how each transaction ended. */
const fake = vi.hoisted(() => ({ moved: [] as { id: string }[], tx: { committed: 0, rolledBack: 0 }, audits: [] as (string | undefined)[] }))

vi.mock('@/lib/queries/register/sql', () => ({
  raw: (strings: TemplateStringsArray, ...values: unknown[]) => ({ strings, values }),
  rows: async () => fake.moved,
  asRegisterTenant: async (_ctx: unknown, fn: (tx: unknown) => Promise<unknown>) => {
    try {
      const r = await fn({})
      fake.tx.committed++
      return r
    } catch (e) {
      fake.tx.rolledBack++
      throw e
    }
  },
}))

/* The guard, reduced to what this action relies on: parse, run, turn a `Refused` into a
   refusal. Session, permission and idempotency are the real guard's (tests/db). */
vi.mock('@/lib/actions/register/guard', async () => {
  const state = await import('@/components/register/action-state')
  class Refused extends Error {
    readonly code: string
    constructor(code: string) {
      super(code)
      this.code = code
    }
  }
  type Handler = (ctx: { session: unknown; tenant: unknown; input: unknown; audit: (action: string, resource?: string) => Promise<string | null> }) => Promise<unknown>
  return {
    Refused,
    ok: state.ok,
    guardedRegister: async (opts: { schema: { safeParse: (v: unknown) => { success: boolean; data?: unknown } }; form: FormData }, handler: Handler) => {
      const parsed = opts.schema.safeParse(Object.fromEntries(opts.form.entries()))
      if (!parsed.success) return state.invalid({ _: 'invalid' })
      const audit = async (_action: string, resource?: string) => {
        fake.audits.push(resource)
        return null
      }
      try {
        return await handler({ session: {}, tenant: {}, input: parsed.data, audit })
      } catch (e) {
        if (e instanceof Refused) return state.refused(e.code as Parameters<typeof state.refused>[0])
        throw e
      }
    },
  }
})

import { AckAlertsInput } from '@/lib/actions/register/alert-ids'
import { acknowledgeAlertAction } from '@/lib/actions/register/alerts'
import { IDLE } from '@/components/register/action-state'

const KEY = 'idem-key-0001'
const ids = (n: number) => Array.from({ length: n }, () => randomUUID())
const parse = (alertIds: string) => AckAlertsInput.safeParse({ alertIds, idempotencyKey: KEY })

describe('AckAlertsInput', () => {
  it('accepts one id', () => {
    const [id] = ids(1)
    const r = parse(id)
    expect(r.success).toBe(true)
    if (r.success) expect(r.data.alertIds).toEqual([id])
  })

  it('accepts fifty ids', () => {
    const list = ids(50)
    const r = parse(list.join(','))
    expect(r.success).toBe(true)
    if (r.success) expect(r.data.alertIds).toEqual(list)
  })

  it('refuses none — an empty field, or nothing but commas and spaces', () => {
    expect(parse('').success).toBe(false)
    expect(parse(' , ,, ').success).toBe(false)
  })

  it('refuses fifty-one', () => {
    const r = parse(ids(51).join(','))
    expect(r.success).toBe(false)
    if (!r.success) expect(r.error.issues[0].path).toEqual(['alertIds'])
  })

  it('refuses a list with one id that is not a uuid', () => {
    expect(parse([...ids(2), 'not-a-uuid'].join(',')).success).toBe(false)
    expect(parse("1; drop table register.alert").success).toBe(false)
  })

  it('trims each id and drops repeats before counting, keeping the first order', () => {
    const [a, b] = ids(2)
    const r = parse(` ${a} ,${b},${a}, ${b} ,`)
    expect(r.success).toBe(true)
    if (r.success) expect(r.data.alertIds).toEqual([a, b])
  })

  it('fifty distinct ids sent twice over are fifty, not a hundred', () => {
    const list = ids(50)
    const r = parse([...list, ...list].join(','))
    expect(r.success).toBe(true)
    if (r.success) expect(r.data.alertIds).toHaveLength(50)
  })

  it('still requires the idempotency key (Invariant 23)', () => {
    expect(AckAlertsInput.safeParse({ alertIds: ids(1)[0] }).success).toBe(false)
    expect(AckAlertsInput.safeParse({ alertIds: ids(1)[0], idempotencyKey: 'short' }).success).toBe(false)
  })
})

describe('acknowledgeAlertAction', () => {
  beforeEach(() => {
    fake.moved = []
    fake.tx = { committed: 0, rolledBack: 0 }
    fake.audits = []
  })

  const press = (list: string[]) => {
    const form = new FormData()
    form.set('alertIds', list.join(','))
    form.set('idempotencyKey', KEY)
    return acknowledgeAlertAction(IDLE, form)
  }

  it('a short count is refused not_found from inside the transaction, so nothing commits and nothing is audited', async () => {
    const list = ids(3)
    fake.moved = [{ id: list[0] }, { id: list[1] }]
    const r = await press(list)
    expect(r).toMatchObject({ status: 'refused', code: 'not_found' })
    expect(fake.tx, 'rolled back, never committed').toEqual({ committed: 0, rolledBack: 1 })
    expect(fake.audits).toEqual([])
  })

  it('a full press commits once, audits every alert, and answers with no ref', async () => {
    const list = ids(2)
    fake.moved = list.map((id) => ({ id }))
    const r = await press(list)
    expect(r).toEqual({ status: 'ok', code: 'alert_acknowledged', ref: undefined, detail: undefined })
    expect(fake.tx).toEqual({ committed: 1, rolledBack: 0 })
    expect(fake.audits).toEqual(list.map((id) => `alert:${id}`))
  })
})
