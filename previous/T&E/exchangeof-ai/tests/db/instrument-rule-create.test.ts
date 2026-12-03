/* Admin › Rules › "Add instrument rule", against a real database (Round 3 · Stage 6; plan "make
   it real" Part 4d).

   The SAME action the page calls, with a mocked request session, on a template clone:
     · a new rule lands in force from the business clock, as an assignment, with its unit, its
       minimum lot as numeric and its divisibility, the column defaults for the provider's part
       (`consented`) and the consent status (`unknown`); the chain has `admin.instruments.rule_added`;
     · a second rule for the same provider, instrument, region and data class while the first is in
       force meets the EXCLUDE constraint (23P01) and answers `rule_exists`, and no row is added;
     · the same key in another region is a different rule;
     · a rule whose validity closed before now does not stand in the way.

   The application modules read DATABASE_URL at import, so the clone's URLs are installed before
   they are imported (dynamic imports in beforeAll), as tests/db/admin-instruments.test.ts. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { testDatabase } from '../helpers/db'
import { addMember, makeTenant, makeUser } from '../helpers/factories'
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

const LABEL = 'instrumentrulecreate'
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
}
let m: Mod
let n = 0

function add(fields: Record<string, string>) {
  const f = new FormData()
  const all: Record<string, string> = {
    provider: 'mistral',
    instrument: 'neocloud_top',
    region: 'eu-west',
    dataClass: 'D2',
    priceMode: 'rfq',
    unit: 'GPU-hour',
    minLot: '8',
    divisible: 'on',
    idempotencyKey: `rule-create-${++n}-key`,
    ...fields,
  }
  for (const [k, v] of Object.entries(all)) f.set(k, v)
  return m.instruments.addInstrumentRuleAction(m.state.IDLE, f)
}

type RuleRow = {
  provider: string
  market_form: string
  price_mode: string
  integration_depth: string
  consent_status: string
  unit: string
  min_lot: string | null
  divisible: boolean
  effective_from: Date
  effective_to: Date | null
}

async function rulesFor(provider: string, region: string): Promise<RuleRow[]> {
  return db.migrator<RuleRow[]>`
    SELECT provider::text, market_form::text, price_mode::text, integration_depth::text, consent_status::text, unit,
           min_lot::text, divisible, effective_from, effective_to
      FROM market.instrument_rule WHERE provider = ${provider}::register.provider_kind AND region = ${region} ORDER BY effective_from`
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
  }
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${EPOCH}, now())
             ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
  })
  await m.client.loadClockOverride()

  const staff = await makeTenant(db, { orgType: 'te_staff' })
  const opsAdmin = await makeUser(db)
  await addMember(db, staff.id, opsAdmin, 'ops_admin')
  sessionState.current = { userId: opsAdmin, sessionId: `s-${opsAdmin}`, organizationId: staff.id, orgType: 'te_staff', role: 'ops_admin', ip: null, kybTier: 'T0', impersonatedBy: null }
}, 60_000)

afterAll(async () => {
  await m?.client.closeDb()
})

describe('addInstrumentRuleAction — a new rule, in force from now', () => {
  it('lands as an assignment at the business clock, with its unit, lot and divisibility, and is on the chain', async () => {
    const s = await add({})
    expect(s.status, JSON.stringify(s)).toBe('ok')
    const rows = await rulesFor('mistral', 'eu-west')
    expect(rows).toHaveLength(1)
    const [r] = rows
    expect(r).toMatchObject({ market_form: 'assignment', price_mode: 'rfq', integration_depth: 'consented', consent_status: 'unknown', unit: 'GPU-hour', divisible: true, effective_to: null })
    expect(r!.min_lot).toBe('8.000000')
    expect(r!.effective_from.toISOString()).toBe(EPOCH)
    const id = (s as { ref: string }).ref.replace('instrument_rule:', '')
    const audit = await db.migrator<{ detail: Record<string, unknown> }[]>`
      SELECT detail FROM ops.audit_event WHERE action = 'admin.instruments.rule_added' AND resource_id = ${id}`
    expect(audit.some((a) => a.detail.market_form === 'assignment' && a.detail.provider === 'mistral')).toBe(true)
  })

  it('a second rule for the same key while the first is in force is rule_exists, and nothing is added', async () => {
    const s = await add({ priceMode: 'posted', unit: 'GPU-hour' })
    expect(s).toMatchObject({ status: 'refused', code: 'rule_exists' })
    expect(await rulesFor('mistral', 'eu-west')).toHaveLength(1)
  })

  it('the same provider and instrument in another region is a different rule', async () => {
    expect((await add({ region: 'us-east' })).status).toBe('ok')
    expect(await rulesFor('mistral', 'us-east')).toHaveLength(1)
  })

  it('a rule whose validity has closed does not stand in the way', async () => {
    await db.migrator`
      INSERT INTO market.instrument_rule (provider, instrument, region, data_class, unit, effective_from, effective_to)
      VALUES ('groq', 'neocloud_top', 'ap-south', 'D2', 'GPU-hour', '2026-01-01T00:00:00Z', '2026-06-01T00:00:00Z')`
    const s = await add({ provider: 'groq', region: 'ap-south', minLot: '' })
    expect(s.status, JSON.stringify(s)).toBe('ok')
    const rows = await rulesFor('groq', 'ap-south')
    expect(rows).toHaveLength(2)
    expect(rows[1]!.min_lot).toBeNull()
  })
})
