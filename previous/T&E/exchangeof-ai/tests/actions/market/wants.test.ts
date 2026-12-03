/* "Capacities I want" — the three actions (lib/actions/market/wants.ts; Round 3 · Stage 6, lane C)
   through `guardedWant()` with a scripted transaction.

   Pinned here:
     · a follow writes the PERSON'S OWN row — the session's person and organisation, never an id from
       the form — on `on`, and DELETES it on `off`; the audit row is named for what happened
       (`market.want.follow` | `market.want.unfollow`);
     · the buyer's switch needs `quote.accept` and Buy verification (T1); the seller's needs
       `listing.create`; a seat without the verb is refused and nothing is written;
     · turning one on refuses an instrument the board does not have open (`instrument_not_open`,
       Bedrock refused in writing); turning one off never refuses;
     · "Got it" stamps `seen_at` on the person's own row only, rides `register.read`, and refuses an
       impersonated session itself; a row that is not theirs is `not_found`.
   The row's perimeter is tests/db/want-rls.test.ts. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Row = Record<string, unknown>

const h = vi.hoisted(() => ({
  audited: [] as { action: string; resource?: string; meta?: Record<string, unknown> }[],
  executed: [] as { text: string; params: unknown[] }[],
  responders: [] as ((text: string, params: unknown[]) => Record<string, unknown>[] | undefined)[],
  board: [] as { instrument: string; status: 'open' | 'refused_in_writing'; priceMode: 'rfq' | 'posted' | 'desk' }[],
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Sam Lee',
    email: 'sam@northwind.example',
    status: 'active',
    locale: 'en',
    organizationId: '22222222-2222-4222-8222-222222222222',
    organizationName: 'Northwind Systems',
    role: 'buyer_officer' as string,
    orgType: 'customer',
    kybTier: 'T2' as string,
    grants: [] as string[],
    accountKind: 'company',
    activeMembers: 4,
    memberships: [],
    impersonatedBy: null as string | null,
    ip: '203.0.113.9',
  },
}))

class NotSignedIn extends Error {}
class NotPermitted extends Error {
  readonly code: string
  constructor(code: string) {
    super(code)
    this.code = code
  }
}

vi.mock('@/lib/db/client', () => ({
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  runtimeSql: () => {
    throw new Error('no database')
  },
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))
vi.mock('@/lib/auth/session', () => ({
  NotSignedIn,
  NotPermitted,
  requireSession: async () => h.session,
  getSession: async () => h.session,
  activeTenant: (s: { organizationId: string; orgType: string; role: string; kybTier: string; userId: string }) => ({
    tenantId: s.organizationId, orgType: s.orgType, dbRole: 'app_tenant', role: s.role, kybTier: s.kybTier, userId: s.userId, grants: [], accountKind: 'company', activeMembers: 4,
  }),
}))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; resource?: string; meta?: Record<string, unknown> }) => {
    h.audited.push({ action: i.action, resource: i.resource, meta: i.meta })
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
vi.mock('@/lib/queries/market-buyer/instruments', () => ({
  instrumentBoard: async () => h.board,
}))
vi.mock('@/lib/queries/market-buyer/sql', async () => {
  const dialect = new PgDialect()
  const { sql } = await import('drizzle-orm')
  function run(query: Parameters<typeof dialect.sqlToQuery>[0]): Row[] {
    const q = dialect.sqlToQuery(query)
    const text = q.sql.replace(/\s+/g, ' ').trim()
    h.executed.push({ text, params: q.params })
    for (const r of h.responders) {
      const out = r(text, q.params)
      if (out) return out
    }
    return []
  }
  const tx = { execute: async (q: unknown) => run(q as never) }
  return {
    raw: sql,
    asBuyerTenant: async (_c: unknown, fn: (t: unknown) => Promise<unknown>) => fn(tx),
    asMarketReader: async (fn: (t: unknown) => Promise<unknown>) => fn(tx),
    rows: async (_tx: unknown, q: unknown) => run(q as never),
  }
})

const { followOfferedAction, followRequestedAction, capacitySeenAction } = await import('@/lib/actions/market/wants')

const IDLE = { status: 'idle' } as const
const KEY = 'idem-key-0001'
const WANT = '33333333-3333-4333-8333-333333333333'
const ran = (prefix: string) => h.executed.filter((e) => e.text.startsWith(prefix))

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}
const offered = (instrument: string, on: 'on' | 'off') => followOfferedAction(IDLE, form({ idempotencyKey: KEY, instrument, on }))
const requested = (instrument: string, on: 'on' | 'off') => followRequestedAction(IDLE, form({ idempotencyKey: KEY, instrument, on }))

beforeEach(() => {
  h.audited.length = 0
  h.executed.length = 0
  h.responders.length = 0
  h.board = [
    { instrument: 'azure_ptu', status: 'open', priceMode: 'posted' },
    { instrument: 'openai_gc', status: 'open', priceMode: 'rfq' },
    { instrument: 'bedrock_pt', status: 'refused_in_writing', priceMode: 'rfq' },
  ]
  h.session.role = 'buyer_officer'
  h.session.kybTier = 'T2'
  h.session.impersonatedBy = null
})

describe('"Tell me when this is offered" — the buyer’s switch', () => {
  it('on: inserts the person’s own row (from the session, never the form), audited as a follow', async () => {
    const r = await followOfferedAction(IDLE, form({ idempotencyKey: KEY, instrument: 'azure_ptu', on: 'on', userId: 'someone-else', tenantId: 'other-org' }))
    expect(r).toEqual({ status: 'ok', code: 'following' })
    const [ins] = ran('insert into market.want')
    expect(ins.params).toEqual([h.session.organizationId, h.session.userId, 'azure_ptu', 'buy'])
    expect(ins.text).toMatch(/on conflict \(tenant_id, user_id, instrument, side\) do nothing/)
    expect(h.audited.map((a) => a.action)).toEqual(['market.want.follow'])
  })

  it('off: deletes the row, audited as an unfollow — and never refuses, even for an instrument no longer open', async () => {
    const r = await offered('bedrock_pt', 'off')
    expect(r).toEqual({ status: 'ok', code: 'not_following' })
    const [del] = ran('delete from market.want')
    expect(del.params).toEqual([h.session.organizationId, h.session.userId, 'bedrock_pt', 'buy'])
    expect(h.audited.map((a) => a.action)).toEqual(['market.want.unfollow'])
  })

  it('refuses an instrument that is not open (Bedrock, refused in writing), and writes nothing', async () => {
    const r = await offered('bedrock_pt', 'on')
    expect(r).toMatchObject({ status: 'refused', code: 'instrument_not_open' })
    expect(ran('insert into market.want')).toEqual([])
    expect(h.audited.at(-1)?.meta).toMatchObject({ outcome: 'refused', reason: 'instrument_not_open' })
  })

  it('below Buy verification it is refused (`tier_required`)', async () => {
    h.session.kybTier = 'T0'
    expect(await offered('azure_ptu', 'on')).toMatchObject({ status: 'refused', code: 'tier_required' })
    expect(ran('insert into market.want')).toEqual([])
  })

  it('a seat that cannot buy is refused before anything is read', async () => {
    h.session.role = 'signing_officer'
    expect(await offered('azure_ptu', 'on')).toMatchObject({ status: 'refused', code: 'permission_denied' })
    expect(h.executed).toEqual([])
  })

  it('an impersonated session changes nothing', async () => {
    h.session.impersonatedBy = '44444444-4444-4444-8444-444444444444'
    expect(await offered('azure_ptu', 'on')).toMatchObject({ status: 'refused', code: 'impersonation_refused' })
    expect(h.executed).toEqual([])
  })

  it('an unknown instrument is invalid, not a query', async () => {
    expect(await offered('not_an_instrument', 'on')).toMatchObject({ status: 'invalid' })
    expect(h.executed).toEqual([])
  })
})

describe('"Tell me when this is requested" — the seller’s switch', () => {
  it('a selling seat follows the sell side', async () => {
    h.session.role = 'signing_officer'
    expect(await requested('openai_gc', 'on')).toEqual({ status: 'ok', code: 'following' })
    expect(ran('insert into market.want')[0].params).toEqual([h.session.organizationId, h.session.userId, 'openai_gc', 'sell'])
  })

  it('refuses an instrument that is not open', async () => {
    h.session.role = 'signing_officer'
    expect(await requested('bedrock_pt', 'on')).toMatchObject({ status: 'refused', code: 'instrument_not_open' })
  })

  it('refuses an open instrument that takes no requests for prices (the switch could never fire)', async () => {
    h.session.role = 'signing_officer'
    expect(await requested('azure_ptu', 'on')).toMatchObject({ status: 'refused', code: 'instrument_not_open' })
    expect(await requested('azure_ptu', 'off')).toEqual({ status: 'ok', code: 'not_following' })
  })

  it('a seat that cannot sell is refused', async () => {
    expect(await requested('openai_gc', 'on')).toMatchObject({ status: 'refused', code: 'permission_denied' })
    expect(h.executed).toEqual([])
  })
})

describe('"Got it" — the capacity row seen', () => {
  it('stamps seen_at on the person’s own notified row', async () => {
    h.responders.push((text) => (text.startsWith('update market.want set seen_at') ? [{ id: WANT }] : undefined))
    expect(await capacitySeenAction(IDLE, form({ idempotencyKey: KEY, wantId: WANT }))).toEqual({ status: 'ok', code: 'seen' })
    const [upd] = ran('update market.want set seen_at')
    expect(upd.params).toEqual([WANT, h.session.userId])
    expect(upd.text).toMatch(/notified_at is not null/)
    expect(h.audited.map((a) => a.action)).toEqual(['market.want.seen'])
  })

  it('a row that is not the person’s is not_found', async () => {
    expect(await capacitySeenAction(IDLE, form({ idempotencyKey: KEY, wantId: WANT }))).toMatchObject({ status: 'refused', code: 'not_found' })
  })

  it('any customer seat may say it (a read verb), but never an impersonated session', async () => {
    h.session.role = 'viewer'
    h.responders.push(() => [{ id: WANT }])
    expect(await capacitySeenAction(IDLE, form({ idempotencyKey: KEY, wantId: WANT }))).toMatchObject({ status: 'ok' })
    h.session.impersonatedBy = '44444444-4444-4444-8444-444444444444'
    h.executed.length = 0
    expect(await capacitySeenAction(IDLE, form({ idempotencyKey: KEY, wantId: WANT }))).toMatchObject({ status: 'refused', code: 'impersonation_refused' })
    expect(h.executed).toEqual([])
  })

  it('takes no id but a uuid', async () => {
    expect(await capacitySeenAction(IDLE, form({ idempotencyKey: KEY, wantId: 'nope' }))).toMatchObject({ status: 'invalid' })
  })
})
