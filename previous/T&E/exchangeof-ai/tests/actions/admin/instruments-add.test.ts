/* `addInstrumentRuleAction` — Admin › Rules › "Add instrument rule" (Round 3 · Stage 6; plan
   "make it real" Part 4d). Pure TypeScript, no database: the staff transaction is scripted.

     · the insert carries `market_form = 'assignment'` whatever the form posts, the codes
       normalised (region lower case, data class upper case), the minimum lot as a decimal string,
       and starts at the business clock;
     · an overlap with a rule in force — the EXCLUDE constraint's 23P01 — is `rule_exists`;
     · a malformed region or minimum lot is `invalid` before any write;
     · the audit row is `admin.instruments.rule_added`, every dimension under its own name;
     · the verb is `admin.instruments`. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Q = { text: string; values: unknown[] }

const h = vi.hoisted(() => ({
  audited: [] as { action: string; resource?: string; meta?: Record<string, unknown> }[],
  inserts: [] as Q[],
  error: null as unknown,
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Ops Admin',
    email: 'ops@te-staff.example',
    status: 'active' as const,
    locale: 'en' as const,
    organizationId: '33333333-3333-4333-8333-333333333333',
    organizationName: 'Exchange of AI',
    role: 'ops_admin' as string,
    orgType: 'te_staff' as const,
    kybTier: 'T0' as const,
    memberships: [],
    impersonatedBy: null,
    ip: '203.0.113.9',
  },
}))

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

vi.mock('@/lib/auth/session', () => ({ NotSignedIn, NotPermitted, requireSession: async () => h.session }))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (input: { action: string; resource?: string; meta?: Record<string, unknown> }) => {
    h.audited.push(input)
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_key: string, _action: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => {
    throw new Error('tests/actions: no database in this suite')
  },
  authSql: () => {
    throw new Error('tests/actions: no database in this suite')
  },
  migratorSql: () => {
    throw new Error('tests/actions: no database in this suite')
  },
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))
vi.mock('@/lib/clock', () => ({ clock: () => ({ iso: () => '2026-09-14T09:00:00.000Z' }) }))
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('@/lib/queries/admin/sql', () => ({
  asAdmin: async <T,>(_s: unknown, fn: (t: unknown) => Promise<T>) => fn({}),
  raw: (strings: readonly string[], ...values: unknown[]): Q => ({ text: strings.join('?').replace(/\s+/g, ' ').trim(), values }),
  rows: async (_t: unknown, q: Q) => {
    if (h.error) throw h.error
    h.inserts.push(q)
    return [{ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }]
  },
}))

const { addInstrumentRuleAction } = await import('@/lib/actions/admin/instruments')

const IDLE = { status: 'idle' } as const
function form(over: Record<string, string> = {}): FormData {
  const f = new FormData()
  const fields: Record<string, string> = {
    provider: 'mistral',
    instrument: 'neocloud_top',
    region: 'EU-West',
    dataClass: 'd2',
    priceMode: 'rfq',
    unit: 'GPU-hour',
    minLot: '10.5',
    divisible: 'on',
    marketForm: 'standardised',
    idempotencyKey: 'k'.repeat(12),
    ...over,
  }
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}

beforeEach(() => {
  h.audited.length = 0
  h.inserts.length = 0
  h.error = null
  h.session.role = 'ops_admin'
})

describe('addInstrumentRuleAction (admin.instruments.rule_added)', () => {
  it('inserts an assignment rule from now, whatever market form the form posts, and audits each dimension', async () => {
    const s = await addInstrumentRuleAction(IDLE, form())
    expect(s).toMatchObject({ status: 'ok', code: 'rule_added', ref: 'instrument_rule:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' })
    expect(h.inserts).toHaveLength(1)
    const q = h.inserts[0]!
    expect(q.text).toContain("'assignment'::market.market_form")
    expect(q.values).not.toContain('standardised')
    expect(q.values).toEqual(['mistral', 'neocloud_top', 'eu-west', 'D2', 'rfq', 'GPU-hour', '10.5', true, '2026-09-14T09:00:00.000Z'])
    const row = h.audited.find((a) => a.action === 'admin.instruments.rule_added' && a.meta?.provider)
    expect(row?.meta).toMatchObject({ provider: 'mistral', instrument: 'neocloud_top', region: 'eu-west', data_class: 'D2', price_mode: 'rfq', market_form: 'assignment', unit: 'GPU-hour', min_lot: '10.5', divisible: true })
  })

  it('a blank minimum lot is no lot, and an unticked box is not divisible', async () => {
    const f = form({ minLot: '' })
    f.delete('divisible')
    expect(await addInstrumentRuleAction(IDLE, f)).toMatchObject({ status: 'ok' })
    expect(h.inserts[0]!.values.slice(6, 8)).toEqual([null, false])
  })

  it('an overlap with a rule in force (23P01) is rule_exists, never an error', async () => {
    h.error = Object.assign(new Error('Failed query'), { cause: { code: '23P01', constraint_name: 'instrument_rule_no_overlap' } })
    const s = await addInstrumentRuleAction(IDLE, form())
    expect(s).toMatchObject({ status: 'refused', code: 'rule_exists' })
    expect(h.audited.at(-1)?.meta).toMatchObject({ outcome: 'refused', reason: 'rule_exists' })
  })

  it('a malformed region, data class or minimum lot is invalid before any write', async () => {
    const bad: Record<string, string>[] = [{ region: 'eu west!' }, { dataClass: 'class two' }, { minLot: '1e3' }, { minLot: '-1' }, { provider: 'nobody' }]
    for (const over of bad) {
      expect(await addInstrumentRuleAction(IDLE, form(over)), JSON.stringify(over)).toMatchObject({ status: 'invalid' })
    }
    expect(h.inserts).toHaveLength(0)
  })

  it('a seat without admin.instruments is refused', async () => {
    h.session.role = 'desk'
    expect(await addInstrumentRuleAction(IDLE, form())).toMatchObject({ status: 'refused', code: 'permission_denied' })
    expect(h.inserts).toHaveLength(0)
  })
})
