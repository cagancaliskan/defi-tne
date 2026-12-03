/* `lib/actions/admin/instruments.ts#changeMode` — wave-2 review P5-I#2 (also
   `docs/build/reports/wave2-reviews.json`, package P5-I, findings[1]): the SELECT against
   `market.instrument_rule` originally never fetched `price_mode`, yet the audit call
   logged `from_price_mode: row.market_form` — mislabelling the *market_form* value as the
   *previous price_mode*, and never capturing the real previous price_mode anywhere. This
   test freezes the fix: the audit event's `from_price_mode` is the row's actual prior
   `price_mode` (not `market_form`), and every one of the three enum dimensions the P5I
   brief names ("audits from_price_mode / to_price_mode correctly, and from/to market_form
   and integration_depth under their own names") is present under its own key.

   Pure TypeScript, no database (tests/actions/** convention — vitest.config.ts): the
   session, audit writer, idempotency store and `lib/queries/admin/sql` are all mocked,
   mirroring `tests/actions/admin/guard.test.ts`. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  audited: [] as { action: string; resource?: string; meta?: Record<string, unknown> }[],
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Cem Bilgin',
    email: 'staff-ops-admin@te-staff.example',
    status: 'active' as const,
    locale: 'en' as const,
    organizationId: '33333333-3333-4333-8333-333333333333',
    organizationName: 'Exchange of AI',
    role: 'ops_admin' as const,
    orgType: 'te_staff' as const,
    kybTier: 'T0' as const,
    memberships: [],
    impersonatedBy: null,
    ip: '203.0.113.9',
  },
  currentRow: {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    provider: 'openai',
    instrument: 'api_usage',
    region: 'us',
    data_class: 'usage',
    price_mode: 'desk',
    market_form: 'assignment',
    integration_depth: 'consented',
    consent_status: 'standing',
    refused_in_writing: false,
    refusal_document_id: null,
    min_lot: null,
    unit: 'usd',
    divisible: true,
    buyer_guarantee: false,
    consent_cycle_days_p50: null,
    refused_classes: [] as string[],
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

vi.mock('@/lib/auth/session', () => ({
  NotSignedIn,
  NotPermitted,
  requireSession: async () => h.session,
}))

vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (input: { action: string; resource?: string; meta?: Record<string, unknown> }) => {
    h.audited.push(input)
    return `audit-${h.audited.length}`
  },
}))

vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T>(_key: string, _action: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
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

vi.mock('@/lib/clock', () => ({
  clock: () => ({ iso: () => '2026-09-14T09:00:00.000Z' }),
}))

// Real `revalidatePath` needs Next's request-scoped static-generation store, which does not
// exist under plain vitest (`node` environment, no Next runtime) — a no-op here is standard
// for testing a Server Action's own logic, same as every other side effect above.
vi.mock('next/cache', () => ({
  revalidatePath: () => {},
}))

/* The one file `lib/actions/admin/instruments.ts` actually talks to for every read/write —
   a scripted stand-in for the transaction: the SELECT returns the seeded current row, the
   UPDATE/INSERT that close and reopen the bitemporal row are accepted and ignored (this
   test is about the audit event's shape, not the SQL text). */
vi.mock('@/lib/queries/admin/sql', () => ({
  asAdmin: async <T>(_session: unknown, fn: (tx: unknown) => Promise<T>) => fn({}),
  raw: (strings: readonly string[], ...values: unknown[]) => ({ strings, values }),
  rows: async (_tx: unknown, query: { strings: readonly string[] }) => (query.strings.join('?').trim().toLowerCase().startsWith('select') ? [h.currentRow] : []),
}))

const { changeInstrumentModeAction } = await import('@/lib/actions/admin/instruments')

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}

beforeEach(() => {
  h.audited.length = 0
  h.currentRow.price_mode = 'desk'
  h.currentRow.market_form = 'assignment'
  h.currentRow.integration_depth = 'consented'
})

describe('admin.instruments.mode_changed audit (wave-2 review P5-I#2)', () => {
  it('audits the row’s real previous price_mode under from_price_mode, never market_form', async () => {
    const state = await changeInstrumentModeAction({} as never, form({ ruleId: h.currentRow.id, priceMode: 'rfq', integrationDepth: 'partner', idempotencyKey: 'k'.repeat(10) }))
    expect(state.status).toBe('ok')

    const entry = h.audited.find((a) => a.action === 'admin.instruments.mode_changed')
    expect(entry).toBeDefined()
    // The bug this test guards against: from_price_mode used to read 'assignment' (the row's
    // market_form) instead of 'desk' (the row's actual prior price_mode).
    expect(entry?.meta?.from_price_mode).toBe('desk')
    expect(entry?.meta?.from_price_mode).not.toBe(h.currentRow.market_form)
  })

  it('audits from/to under their own name for every one of the three enum dimensions (20 §4)', async () => {
    await changeInstrumentModeAction({} as never, form({ ruleId: h.currentRow.id, priceMode: 'rfq', integrationDepth: 'partner', idempotencyKey: 'k'.repeat(10) }))
    const entry = h.audited.find((a) => a.action === 'admin.instruments.mode_changed')
    expect(entry?.meta).toMatchObject({
      from_price_mode: 'desk',
      to_price_mode: 'rfq',
      from_market_form: 'assignment',
      to_market_form: 'assignment', // this editor never changes market_form — from equals to, and says so
      from_integration_depth: 'consented',
      to_integration_depth: 'partner',
    })
  })
})
