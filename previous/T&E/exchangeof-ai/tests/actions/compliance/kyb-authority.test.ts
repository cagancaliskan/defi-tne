/* J41 — authority is proved before anything trades (lib/actions/compliance/kyb.ts; W2-L7), and
   J31 — one person, one account (0908's refusal), through `guarded()` with a scripted transaction.

   Pinned:
     · a T1+ clear of a customer COMPANY with a live sole-member grant is refused
       `sole_member_unconfirmed` without the tick, and clears with it;
     · owner-given grants only → `authority_unconfirmed`;
     · a holder the registry named at admission needs no tick;
     · SECURITY-R2 SEC2-002: an officer seat counts like a grant (`authority_unconfirmed`);
     · SEC2-001: "named by the registry" is the identity match, not `representative_verified_at`;
     · SEC2-030: a posted tick carries the holders' digest; a changed list is `authority_changed`;
     · a company with nobody who can sign or buy, and a personal account, are unaffected;
     · the decision row records `authorityConfirmed`;
     · 0908's refusal of a duplicate person's clear reads as `duplicate_identity`. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Row = Record<string, unknown>
type Responder = (text: string, params: unknown[]) => Row[] | Error | undefined

const h = vi.hoisted(() => ({
  audited: [] as { action: string; meta?: Record<string, unknown> }[],
  executed: [] as { text: string; params: unknown[] }[],
  responders: [] as ((text: string, params: unknown[]) => Record<string, unknown>[] | Error | undefined)[],
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Compliance Officer',
    email: 'compliance@te-staff.example',
    status: 'active',
    locale: 'en',
    organizationId: '22222222-2222-4222-8222-222222222222',
    organizationName: 'Exchange of AI (staff)',
    role: 'compliance' as string,
    orgType: 'te_staff',
    kybTier: 'T0',
    memberships: [],
    impersonatedBy: null as string | null,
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

vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('@/lib/db/client', () => ({
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  runtimeSql: () => {
    throw new Error('no database')
  },
  authSql: () => {
    throw new Error('no database')
  },
  migratorSql: () => {
    throw new Error('no database')
  },
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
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
vi.mock('@/lib/queries/compliance/sql', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/queries/compliance/sql')>()
  const dialect = new PgDialect()
  function run(query: Parameters<typeof dialect.sqlToQuery>[0]): Row[] {
    const { sql, params } = dialect.sqlToQuery(query)
    const text = sql.replace(/\s+/g, ' ').trim()
    h.executed.push({ text, params })
    for (const r of h.responders) {
      const out = r(text, params)
      if (out instanceof Error) throw out
      if (out) return out
    }
    return []
  }
  return {
    ...actual,
    asCompliance: async (_s: unknown, fn: (tx: { execute: (q: unknown) => Promise<Row[]> }) => Promise<unknown>) => fn({ execute: async (q) => run(q as never) }),
    rows: async (_tx: unknown, q: unknown) => run(q as never),
  }
})

const kyb = await import('@/lib/actions/compliance/kyb')
const { authorityDigest } = await import('@/lib/queries/compliance/kyb')

const KEY = 'idem-key-0001'
const CHECK = '33333333-3333-4333-8333-333333333333'
const TENANT = '44444444-4444-4444-8444-444444444444'
const IDLE = { status: 'idle' } as const
const respond = (r: Responder) => h.responders.push(r)

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}
const decide = (extra: Record<string, string>) => kyb.decideKybAction(IDLE, form({ idempotencyKey: KEY, kybCheckId: CHECK, tenantId: TENANT, ...extra }))
const updated = (ok: boolean) => respond((t) => (t.startsWith('update compliance.kyb_check') ? (ok ? [{ id: CHECK }] : []) : undefined))


beforeEach(() => {
  h.audited.length = 0
  h.executed.length = 0
  h.responders.length = 0
})

const tenantKind = (org_type: string, account_kind: string) =>
  respond((t) => (t.startsWith('select org_type::text as org_type, account_kind::text as account_kind from core.tenant') ? [{ org_type, account_kind }] : undefined))
const holders = (rows: Row[]) => respond((t) => (t.includes('from core.v_member_authority v') ? rows : undefined))

describe('J41: the signing-authority evidence names every grant holder at T1+', () => {
  it('a sole-member grant: refused without the tick, nothing cleared', async () => {
    tenantKind('customer', 'company')
    holders([{ user_id: 'u1', name: 'Ayşe Demir', basis: 'sole_member', registry_matched: false }])
    updated(true)
    expect(await decide({ decision: 'approve', tierGranted: 'T1' })).toMatchObject({ status: 'refused', code: 'sole_member_unconfirmed' })
    expect(h.executed.some((q) => q.text.startsWith('update compliance.kyb_check'))).toBe(false)
  })

  it('with the tick and the digest of the list shown: cleared, and the decision row says so', async () => {
    tenantKind('customer', 'company')
    holders([{ user_id: 'u1', name: 'Ayşe Demir', basis: 'sole_member', registry_matched: false }])
    updated(true)
    const digest = authorityDigest([{ userId: 'u1', basis: 'sole_member' }])
    expect(await decide({ decision: 'approve', tierGranted: 'T1', authorityConfirmed: 'on', authorityDigest: digest })).toMatchObject({ status: 'ok', code: 'kyb_approved' })
    expect(h.audited.find((a) => a.action === 'compliance.kyb.approve')?.meta).toMatchObject({ authorityConfirmed: true, authorityDigest: digest })
  })

  it('owner-given grants only: authority_unconfirmed', async () => {
    tenantKind('customer', 'company')
    holders([{ user_id: 'u2', name: 'Helen Vasquez', basis: 'owner', registry_matched: false }])
    updated(true)
    expect(await decide({ decision: 'approve', tierGranted: 'T2' })).toMatchObject({ status: 'refused', code: 'authority_unconfirmed' })
  })

  it('every holder named by the registry at admission: no tick needed', async () => {
    tenantKind('customer', 'company')
    holders([{ user_id: 'u1', name: 'Ayşe Demir', basis: 'sole_member', registry_matched: true }])
    updated(true)
    expect(await decide({ decision: 'approve', tierGranted: 'T1' })).toMatchObject({ status: 'ok', code: 'kyb_approved' })
    expect(h.audited.find((a) => a.action === 'compliance.kyb.approve')?.meta).toMatchObject({ authorityConfirmed: false })
  })

  it('a company where nobody can sign or buy is unaffected (nobody to confirm)', async () => {
    tenantKind('customer', 'company')
    holders([])
    updated(true)
    expect(await decide({ decision: 'approve', tierGranted: 'T1' })).toMatchObject({ status: 'ok', code: 'kyb_approved' })
  })

  it('a personal account is unaffected: its identity check is the proof', async () => {
    tenantKind('customer', 'personal')
    holders([{ user_id: 'u3', name: 'Deniz Kaya', basis: 'sole_member', registry_matched: false }])
    updated(true)
    expect(await decide({ decision: 'approve', tierGranted: 'T1' })).toMatchObject({ status: 'ok', code: 'kyb_approved' })
    expect(h.executed.some((q) => q.text.includes('from core.v_member_authority v'))).toBe(false)
  })

  it('a T0 decision asks nothing', async () => {
    tenantKind('customer', 'company')
    holders([{ user_id: 'u1', name: 'Ayşe Demir', basis: 'sole_member', registry_matched: false }])
    updated(true)
    expect(await decide({ decision: 'approve', tierGranted: 'T0' })).toMatchObject({ status: 'ok' })
  })
})

describe('J31: a duplicate person is never cleared', () => {
  it("0908's refusal reads as duplicate_identity, never an error", async () => {
    tenantKind('customer', 'personal')
    respond((t) =>
      t.startsWith('update compliance.kyb_check k set status = \'cleared\'')
        ? new Error('duplicate_identity: this person already has an account here; the check is declined, never cleared (0908, J31)')
        : undefined,
    )
    expect(await decide({ decision: 'approve', tierGranted: 'T1' })).toMatchObject({ status: 'refused', code: 'duplicate_identity' })
  })

  it('declining it works as for any check', async () => {
    updated(true)
    expect(await decide({ decision: 'reject', note: 'Same person as another account.' })).toMatchObject({ status: 'ok', code: 'kyb_rejected' })
  })
})


/* ── SECURITY-R2 (26 Sep 2026, SEC2-L2) ────────────────────────────────────────────────── */
describe('SEC2-002: an officer seat is confirmed like a grant', () => {
  const officer = { user_id: 'u5', name: 'Kerem Aydın', via: 'role', basis: null, registry_matched: false }

  it('a company whose only signer is an officer, cleared at T1 without the tick: authority_unconfirmed', async () => {
    tenantKind('customer', 'company')
    holders([officer])
    updated(true)
    expect(await decide({ decision: 'approve', tierGranted: 'T1' })).toMatchObject({ status: 'refused', code: 'authority_unconfirmed' })
    expect(h.executed.some((q) => q.text.startsWith('update compliance.kyb_check'))).toBe(false)
  })

  it('with the tick and the digest (basis officer): cleared', async () => {
    tenantKind('customer', 'company')
    holders([officer])
    updated(true)
    const digest = authorityDigest([{ userId: 'u5', basis: 'officer' }])
    expect(await decide({ decision: 'approve', tierGranted: 'T1', authorityConfirmed: 'on', authorityDigest: digest })).toMatchObject({ status: 'ok', code: 'kyb_approved' })
  })

  it('reads officer seats and grants both, and "named by the registry" is the identity match (SEC2-001)', async () => {
    tenantKind('customer', 'company')
    holders([officer])
    updated(true)
    await decide({ decision: 'approve', tierGranted: 'T1' })
    const q = h.executed.find((e) => e.text.includes('from core.v_member_authority v'))!.text
    expect(q).toMatch(/v\.via in \('grant', 'role'\)/)
    expect(q).toMatch(/w\.representative_identity_matched_at is not null/)
    expect(q).not.toMatch(/representative_verified_at/)
  })
})

describe('SEC2-030: the tick names the holders the page showed', () => {
  it('a grant added between render and clear: authority_changed, nothing cleared', async () => {
    tenantKind('customer', 'company')
    const shown = authorityDigest([{ userId: 'u1', basis: 'sole_member' }])
    holders([
      { user_id: 'u1', name: 'Ayşe Demir', basis: 'sole_member', registry_matched: false },
      { user_id: 'u9', name: 'Ayşe Demir (ops)', basis: 'owner', registry_matched: false },
    ])
    updated(true)
    expect(await decide({ decision: 'approve', tierGranted: 'T2', authorityConfirmed: 'on', authorityDigest: shown })).toMatchObject({ status: 'refused', code: 'authority_changed' })
    expect(h.executed.some((q) => q.text.startsWith('update compliance.kyb_check'))).toBe(false)
  })

  it('a tick posted without the digest: authority_changed (open the file again)', async () => {
    tenantKind('customer', 'company')
    holders([{ user_id: 'u1', name: 'Ayşe Demir', basis: 'sole_member', registry_matched: false }])
    updated(true)
    expect(await decide({ decision: 'approve', tierGranted: 'T1', authorityConfirmed: 'on' })).toMatchObject({ status: 'refused', code: 'authority_changed' })
  })

  it('the digest is the sorted ids and bases — order-free, basis-bound', () => {
    const a = authorityDigest([{ userId: 'u1', basis: 'owner' }, { userId: 'u2', basis: 'officer' }])
    expect(authorityDigest([{ userId: 'u2', basis: 'officer' }, { userId: 'u1', basis: 'owner' }])).toBe(a)
    expect(authorityDigest([{ userId: 'u1', basis: 'sole_member' }, { userId: 'u2', basis: 'officer' }])).not.toBe(a)
    expect(a).toMatch(/^[0-9a-f]{64}$/)
  })
})
