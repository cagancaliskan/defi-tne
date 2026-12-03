/* Index › Series › "New series", against a real database (Round 3 · Stage 6; plan "make it real"
   Part 4d).

   The SAME action the page calls, with a mocked index administrator's session, on a template clone:
     · with an instrument rule in force for the key, the series is inserted as app_index — a draft,
       its code `TE.<instrument>.<region>.<data class>.<tenor>`, its cessation fallback named, under
       the methodology in force — and the chain has `index.series.create`;
     · the same key again (or the same code) is `series_exists`, and nothing is added;
     · a key with no rule in force — none at all, or one whose validity has closed — is
       `no_instrument_rule`; the rule table is read through the staff door, one count, and the
       index role itself still holds no grant on it (the barrier is unchanged).

   The application modules read DATABASE_URL at import, so the clone's URLs are installed before
   they are imported (dynamic imports in beforeAll), as tests/db/admin-instruments.test.ts. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { testDatabase } from '../helpers/db'
import { addMember, makeUser, singletonTenant } from '../helpers/factories'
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

const LABEL = 'indexseriescreate'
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
  series: typeof import('@/lib/actions/index/series')
}
let m: Mod
let n = 0

function create(fields: Record<string, string>) {
  const f = new FormData()
  const all: Record<string, string> = {
    name: 'Vertex GSU · US Central · D2 · 6-12 months',
    instrument: 'vertex_gsu',
    region: 'us-central1',
    dataClass: 'D2',
    tenor: '6-12',
    unit: '$/GSU-mo',
    fallback: 'cash-settles at the last unflagged point',
    idempotencyKey: `series-create-${++n}-key`,
    ...fields,
  }
  for (const [k, v] of Object.entries(all)) f.set(k, v)
  return m.series.createSeriesAction({ status: 'idle' }, f)
}

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  process.env.MOCK_CLOCK = '1'
  process.env.APP_ENV = 'dev'
  m = {
    client: await import('@/lib/db/client'),
    series: await import('@/lib/actions/index/series'),
  }
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${EPOCH}, now())
             ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
  })
  await m.client.loadClockOverride()

  const bench = await singletonTenant(db, 'benchmark_admin')
  const admin = await makeUser(db)
  await addMember(db, bench.id, admin, 'index_admin')
  sessionState.current = { userId: admin, sessionId: `s-${admin}`, organizationId: bench.id, orgType: 'benchmark_admin', role: 'index_admin', ip: null, kybTier: 'T0', impersonatedBy: null }

  // The rule the series stands on, in force since January; and one that closed in June.
  await db.migrator`
    INSERT INTO market.instrument_rule (provider, instrument, region, data_class, unit, effective_from)
    VALUES ('google_vertex', 'vertex_gsu', 'us-central1', 'D2', 'GSU-month', '2026-01-01T00:00:00Z')`
  await db.migrator`
    INSERT INTO market.instrument_rule (provider, instrument, region, data_class, unit, effective_from, effective_to)
    VALUES ('aws_bedrock', 'bedrock_pt', 'us-east-1', 'D2', 'PTU-month', '2026-01-01T00:00:00Z', '2026-06-01T00:00:00Z')`
}, 60_000)

afterAll(async () => {
  await m?.client.closeDb()
})

describe('createSeriesAction — Index › Series › New series', () => {
  it('creates a draft series under its code, with its fallback, and puts it on the chain', async () => {
    const s = await create({})
    expect(s.status, JSON.stringify(s)).toBe('ok')
    const id = (s as { ref: string }).ref
    const [row] = await db.migrator<{ code: string; state: string; cessation_fallback: string; tenor_bucket: string; unit: string; currency: string }[]>`
      SELECT code, state::text, cessation_fallback, tenor_bucket, unit, currency FROM index.series WHERE id = ${id}`
    expect(row).toMatchObject({
      code: 'TE.vertex_gsu.us-central1.D2.6-12',
      state: 'draft',
      cessation_fallback: 'cash-settles at the last unflagged point',
      tenor_bucket: '6-12',
      unit: '$/GSU-mo',
      currency: 'USD',
    })
    const audit = await db.migrator<{ detail: Record<string, unknown> }[]>`
      SELECT detail FROM ops.audit_event WHERE action = 'index.series.create' AND resource_id = ${id}`
    expect(audit.some((a) => a.detail.code === 'TE.vertex_gsu.us-central1.D2.6-12')).toBe(true)
  })

  it('the same key again is series_exists, and nothing is added', async () => {
    expect(await create({ name: 'A second name for the same key' })).toMatchObject({ status: 'refused', code: 'series_exists' })
    const all = await db.migrator`SELECT 1 FROM index.series WHERE code = 'TE.vertex_gsu.us-central1.D2.6-12'`
    expect(all.length).toBe(1)
  })

  it('a key with no rule in force — none, or one that closed — is no_instrument_rule', async () => {
    expect(await create({ instrument: 'anthropic_pt', region: 'global' })).toMatchObject({ status: 'refused', code: 'no_instrument_rule' })
    expect(await create({ instrument: 'bedrock_pt', region: 'us-east-1' })).toMatchObject({ status: 'refused', code: 'no_instrument_rule' })
    expect(await create({ dataClass: 'D3' })).toMatchObject({ status: 'refused', code: 'no_instrument_rule' })
    const made = await db.migrator`SELECT 1 FROM index.series WHERE instrument IN ('anthropic_pt', 'bedrock_pt') OR data_class = 'D3'`
    expect(made.length).toBe(0)
  })

  it('the barrier is unchanged: app_index still holds no grant on the rule table', async () => {
    const [p] = await db.admin<{ sel: boolean }[]>`SELECT has_table_privilege('app_index', 'market.instrument_rule', 'SELECT') AS sel`
    expect(p!.sel).toBe(false)
  })
})
