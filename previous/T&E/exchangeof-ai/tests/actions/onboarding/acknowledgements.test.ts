/* Each side signs its own pledge (lib/actions/onboarding/acknowledgements.ts; SECURITY-R2 SEC2-039).

   `acknowledgement.sign` is held by the owner and by both officers, so any of them used to sign
   either side's text: a signing officer the buyer's `mirror_intermediation_ban`, a buyer officer
   the seller's `finality`. Now:
     · the buyer's pledge needs `quote.accept` too, the seller's `listing.create` — through the
       grant-aware rule (`permits`, what `can()` asks), so an owner's `buy` / `sign` grant counts;
     · a one-person company's owner, holding both sole-member grants, signs both (J39);
     · an owner holding neither signs neither; the four organisation texts need only
       `acknowledgement.sign`;
     · the refusal is the guard's own (`permission_denied` naming the verb), audited, and nothing
       is written. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  inserted: [] as { kind: string; version: string }[],
  audited: [] as { action: string; meta?: Record<string, unknown> }[],
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Ayşe Demir',
    email: 'ayse@demir.example',
    status: 'active',
    locale: 'en',
    organizationId: '22222222-2222-4222-8222-222222222222',
    organizationName: 'Demir Yazılım',
    role: 'owner' as string,
    orgType: 'customer' as string,
    accountKind: 'company' as 'company' | 'personal',
    kybTier: 'T1',
    grants: [] as string[],
    memberships: [] as unknown[],
    impersonatedBy: null as string | null,
    ip: '203.0.113.9',
    stepUpAt: null as string | null,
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

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => { throw new Error('tests/actions: no database in this suite') },
  authSql: () => { throw new Error('tests/actions: no database in this suite') },
  migratorSql: () => { throw new Error('tests/actions: no database in this suite') },
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))
vi.mock('@/lib/queries/auth/sql', () => ({
  raw: (strings: TemplateStringsArray, ...values: unknown[]) => ({ text: strings.join('?'), values }),
  rows: async (_tx: unknown, q: { text: string; values: unknown[] }) => {
    if (/insert into core\.acknowledgement/.test(q.text)) {
      h.inserted.push({ kind: String(q.values[1]), version: String(q.values[2]) })
      return [{ id: `ack-${h.inserted.length}` }]
    }
    throw new Error(`unexpected query: ${q.text}`)
  },
  asStaff: async <T,>(_actor: string | null, fn: (tx: unknown) => Promise<T>) => fn({ execute: async () => [] }),
  readBootstrap: async <T,>(_what: string, fn: () => Promise<T>) => fn(),
  readOrNull: async <T,>(_what: string, fn: () => Promise<T>) => fn(),
  isMissingSchemaObject: () => false,
  isNotGranted: () => false,
  toIso: (v: unknown) => (v == null ? null : String(v)),
  toIsoDate: (v: unknown) => (v == null ? null : String(v)),
}))
vi.mock('@/lib/auth/session', () => ({ NotSignedIn, NotPermitted, requireSession: async () => h.session, getSession: async () => h.session }))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; meta?: Record<string, unknown> }) => {
    h.audited.push({ action: i.action, meta: i.meta })
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))

const { signAcknowledgementAction } = await import('@/lib/actions/onboarding/acknowledgements')

const IDLE = { status: 'idle' } as const
let seq = 0
const sign = (kind: string) => {
  const f = new FormData()
  f.append('kind', kind)
  f.append('idempotencyKey', `ack-key-${++seq}`)
  return signAcknowledgementAction(IDLE, f)
}
const seat = (role: string, grants: string[] = []) => {
  h.session.role = role
  h.session.grants = grants
}

beforeEach(() => {
  h.inserted.length = 0
  h.audited.length = 0
  h.session.accountKind = 'company'
  h.session.impersonatedBy = null
  seat('owner')
})

describe('the buyer\'s pledge needs a seat that buys, the seller\'s a seat that lists', () => {
  it('a signing officer signs finality and is refused the buyer\'s pledge — quote.accept, audited, nothing written', async () => {
    seat('signing_officer')
    expect(await sign('finality')).toMatchObject({ status: 'ok', code: 'acknowledgement_signed' })
    h.inserted.length = 0
    expect(await sign('mirror_intermediation_ban')).toMatchObject({ status: 'refused', code: 'permission_denied', detail: 'quote.accept' })
    expect(h.inserted).toEqual([])
    expect(h.audited.find((a) => a.meta?.reason === 'permission_denied')?.meta).toMatchObject({ outcome: 'refused', permission: 'quote.accept' })
  })

  it('a buyer officer signs the pledge and is refused finality — listing.create', async () => {
    seat('buyer_officer')
    expect(await sign('mirror_intermediation_ban')).toMatchObject({ status: 'ok' })
    expect(await sign('finality')).toMatchObject({ status: 'refused', code: 'permission_denied', detail: 'listing.create' })
    expect(h.inserted.map((i) => i.kind)).toEqual(['mirror_intermediation_ban'])
  })

  it('J39: a one-person company\'s owner with both sole-member grants signs both', async () => {
    seat('owner', ['sign', 'buy'])
    expect(await sign('finality')).toMatchObject({ status: 'ok' })
    expect(await sign('mirror_intermediation_ban')).toMatchObject({ status: 'ok' })
  })

  it('an owner\'s grant counts for its own side only; an owner holding none signs neither pledge', async () => {
    seat('owner', ['buy'])
    expect(await sign('mirror_intermediation_ban')).toMatchObject({ status: 'ok' })
    expect(await sign('finality')).toMatchObject({ status: 'refused', detail: 'listing.create' })
    seat('owner')
    expect(await sign('mirror_intermediation_ban')).toMatchObject({ status: 'refused', detail: 'quote.accept' })
    expect(await sign('finality')).toMatchObject({ status: 'refused', detail: 'listing.create' })
  })

  it('the organisation\'s texts still need acknowledgement.sign alone', async () => {
    seat('owner')
    for (const kind of ['telemetry_licence', 'marketing_constraints', 'contributor_code', 'imbalance_terms']) {
      expect(await sign(kind), kind).toMatchObject({ status: 'ok' })
    }
  })

  it('a personal account is refused personal_texts_pending first, as before', async () => {
    seat('owner', ['sign', 'buy'])
    h.session.accountKind = 'personal'
    expect(await sign('finality')).toMatchObject({ status: 'refused', code: 'personal_texts_pending' })
    expect(h.inserted).toEqual([])
  })
})
