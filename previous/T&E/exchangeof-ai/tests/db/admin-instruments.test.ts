/* /admin/instruments · the price-mode flip against a real database.

   22 Sep 2026: `changeInstrumentModeAction` inserted `refused_classes` as `${row.refused_classes}`
   — a JS array inside a Drizzle `sql` template, which Drizzle expands into a parenthesised
   value LIST (`($1, $2, …)`, a row constructor), not a Postgres array. Every rule that refuses
   a class (the seeded azure_ptu refuses four) failed the flip with "Something went wrong"; the
   action's unit test mocks the database, so nothing caught it until the first journey drove
   the action for real (e2e/journeys/workspace.spec.ts). The fix sends the array as one
   comma-joined text through `string_to_array`, the house idiom (lib/queries/thread.ts,
   lib/queries/transfers/org.ts).

   These tests call the SAME action the page calls, with a mocked request session, on a
   template clone:
     · a rule refusing two classes flips: the old row closes at the business clock, the new
       row opens at it, in the new mode, with the SAME classes in the same order;
     · a rule refusing none flips to an EMPTY array (`'{}'`), never NULL — the `nullif` edge;
     · the negative control: the old shape, sent through Drizzle, fails on this database —
       so the idiom is load-bearing, not decorative.

   The application modules read DATABASE_URL at import, so the clone's URLs are installed
   before they are imported (dynamic imports in beforeAll), as tests/db/provider.test.ts. */
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { testDatabase } from '../helpers/db'
import { addMember, makeInstrumentRule, makeTenant, makeUser, type TenantRow } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

const sessionState = vi.hoisted(() => ({ current: null as null | Record<string, unknown> }))
vi.mock('@/lib/auth/session', () => {
  class NotSignedIn extends Error {
    constructor() {
      super('not_signed_in')
      this.name = 'NotSignedIn'
    }
  }
  class NotPermitted extends Error {
    readonly code: string
    constructor(code: string) {
      super(code)
      this.name = 'NotPermitted'
      this.code = code
    }
  }
  return {
    NotSignedIn,
    NotPermitted,
    getSession: async () => sessionState.current,
    requireSession: async () => {
      if (!sessionState.current) throw new NotSignedIn()
      return sessionState.current
    },
  }
})
vi.mock('next/cache', () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }))

const LABEL = 'admininstruments'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`
const EPOCH = '2026-09-14T09:00:00.000Z'

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

type Mod = {
  client: typeof import('@/lib/db/client')
  instruments: typeof import('@/lib/actions/admin/instruments')
  state: typeof import('@/components/admin/action-state')
  sql: typeof import('@/lib/queries/admin/sql')
}
let m: Mod
let staff: TenantRow
let opsAdmin: string

type RuleRow = { id: string; price_mode: string; refused_classes: string[] | null; effective_from: Date; effective_to: Date | null }

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.set(k, v)
  return f
}

/** Every row of one rule's identity (provider, instrument, region, data class), oldest first. */
async function history(ruleId: string): Promise<RuleRow[]> {
  return db.migrator<RuleRow[]>`
    SELECT r.id::text AS id, r.price_mode::text AS price_mode, r.refused_classes, r.effective_from, r.effective_to
      FROM market.instrument_rule r
      JOIN market.instrument_rule o ON o.id = ${ruleId}::uuid
     WHERE r.provider = o.provider AND r.instrument = o.instrument AND r.region = o.region AND r.data_class = o.data_class
     ORDER BY r.effective_from`
}

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  process.env.MOCK_CLOCK = '1'
  process.env.APP_ENV = 'dev'
  m = {
    client: await import('@/lib/db/client'),
    instruments: await import('@/lib/actions/admin/instruments'),
    state: await import('@/components/admin/action-state'),
    sql: await import('@/lib/queries/admin/sql'),
  }
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${EPOCH}, now())
             ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
  })
  await m.client.loadClockOverride()

  staff = await makeTenant(db, { orgType: 'te_staff' })
  opsAdmin = await makeUser(db)
  await addMember(db, staff.id, opsAdmin, 'ops_admin')
  sessionState.current = {
    userId: opsAdmin,
    sessionId: `s-${opsAdmin}`,
    organizationId: staff.id,
    orgType: 'te_staff',
    role: 'ops_admin',
    ip: null,
    kybTier: 'T0',
  }
})

async function flip(ruleId: string, priceMode: 'desk' | 'rfq' | 'posted', key: string) {
  return m.instruments.changeInstrumentModeAction(m.state.IDLE, form({ ruleId, priceMode, integrationDepth: 'consented', idempotencyKey: key }))
}

describe('changeInstrumentModeAction — refused_classes survive the bitemporal flip (text[])', () => {
  it('a rule refusing two classes flips: old row closed at the clock, new row open at it, classes intact and in order', async () => {
    const ruleId = await makeInstrumentRule(db)
    await db.migrator`UPDATE market.instrument_rule SET refused_classes = ARRAY['promotional', 'startup']::text[] WHERE id = ${ruleId}::uuid`

    const result = await flip(ruleId, 'posted', 'admin-instruments-flip-two-classes')
    expect(result.status, JSON.stringify(result)).toBe('ok')

    const rows = await history(ruleId)
    expect(rows).toHaveLength(2)
    const [closed, open] = rows
    expect(closed.id).toBe(ruleId)
    expect(closed.price_mode).toBe('desk')
    expect(closed.effective_to?.toISOString()).toBe(EPOCH)
    expect(open.price_mode).toBe('posted')
    expect(open.effective_from.toISOString()).toBe(EPOCH)
    expect(open.effective_to).toBeNull()
    expect(open.refused_classes).toEqual(['promotional', 'startup'])
  })

  it('a rule refusing no class flips to an EMPTY array, never NULL (the nullif edge)', async () => {
    // The column DEFAULT refuses four classes (promotional, startup, trial, grant — 0007), so
    // "refuses none" is set explicitly: that is the row whose joined text is '' and whose
    // array must come back '{}', not NULL.
    const ruleId = await makeInstrumentRule(db)
    await db.migrator`UPDATE market.instrument_rule SET refused_classes = '{}'::text[] WHERE id = ${ruleId}::uuid`

    const result = await flip(ruleId, 'rfq', 'admin-instruments-flip-no-classes')
    expect(result.status, JSON.stringify(result)).toBe('ok')

    const open = (await history(ruleId)).at(-1)!
    expect(open.price_mode).toBe('rfq')
    expect(open.refused_classes).toEqual([])
  })

  it('the negative control: a JS array sent straight through a Drizzle template is NOT a Postgres array here', async () => {
    // What the action did before the fix, reduced to the one parameter: Drizzle renders
    // `(${['promotional', 'startup']})` as `(($1, $2))`, a record, and Postgres refuses to
    // read a record as text[]. If this ever passes, Drizzle changed and the idiom can go.
    await expect(
      m.sql.asAdminJob((tx) => m.sql.rows(tx, m.sql.raw`select (${['promotional', 'startup']})::text[] as classes`)),
    ).rejects.toThrow()
    // …and the idiom, on the same connection, is the array.
    const joined = ['promotional', 'startup'].join(',')
    const [ok] = await m.sql.asAdminJob((tx) =>
      m.sql.rows<{ classes: string[] }>(tx, m.sql.raw`select coalesce(string_to_array(nullif(${joined}, ''), ','), '{}'::text[]) as classes`),
    )
    expect(ok.classes).toEqual(['promotional', 'startup'])
  })
})
