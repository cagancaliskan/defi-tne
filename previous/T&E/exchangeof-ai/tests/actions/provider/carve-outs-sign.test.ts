/* `signCarveOutAction` (lib/actions/provider/carve-outs.ts) — SECURITY-R1 SEC-031, through the
   real `runForm` → `operation()` path with the database replaced by a scripted transaction.

   Once the desk applies a standing carve-out, every later slice of the class skips
   per-transaction consent, so the signature is the whole control. Pinned here:
     · the signer is an active, register-verified consent authority of THIS provider — read as
       the platform (`provider_user_id` is a column app_tenant may not read, 0020), keyed to the
       session's own tenant and user, never a posted id; otherwise `no_active_authority`;
     · the signer is not the proposer (`signer_is_proposer`), and nothing is written;
     · the signed document carries the canonical terms and their sha256 exactly as the database
       computed them (0803 `market.carve_out_terms` / `…_sha256`), and a row whose stamped hash
       disagrees is an error, never a signature;
     · every outcome is one audit row (operation()), a refusal included.
   The database side — the trigger that stamps `terms_sha256`, freezes the terms and refuses a
   proposer-signer — is tests/db/compliance-perimeter.test.ts. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Row = Record<string, unknown>
type Responder = (text: string, params: unknown[]) => Row[] | Error | undefined

const h = vi.hoisted(() => ({
  audited: [] as { action: string; meta?: Record<string, unknown> }[],
  executed: [] as { text: string; params: unknown[]; as: 'tenant' | 'staff' }[],
  responders: [] as ((text: string, params: unknown[]) => Record<string, unknown>[] | Error | undefined)[],
  blobs: [] as string[],
  pages: [] as Record<string, unknown>[],
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Azure Authority',
    email: 'authority@provider.example',
    status: 'active',
    locale: 'en',
    organizationId: '22222222-2222-4222-8222-222222222222',
    organizationName: 'Azure (provider)',
    role: 'account_owner' as string,
    orgType: 'provider',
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
vi.mock('@/lib/auth/session', () => ({ NotSignedIn, requireSession: async () => h.session, getSession: async () => h.session }))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; meta?: Record<string, unknown> }) => {
    h.audited.push({ action: i.action, meta: i.meta })
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
vi.mock('@/adapters', () => ({
  adapters: async () => ({
    blobs: {
      put: async (_prefix: string, bytes: Uint8Array) => {
        h.blobs.push(new TextDecoder().decode(bytes))
        return { storageKey: `blob/${h.blobs.length}`, sha256: 'b'.repeat(64), byteSize: bytes.length }
      },
    },
    pager: { page: async (p: Record<string, unknown>) => void h.pages.push(p) },
  }),
}))
/* Two doors, one script: the tenant transaction (`withSession`) and the platform read
   (`asStaff`) both reach `rows()` from lib/queries/auth/sql, tagged by which door ran. */
const door = vi.hoisted(() => ({ current: 'tenant' as 'tenant' | 'staff' }))
vi.mock('@/lib/queries/auth/sql', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/queries/auth/sql')>()
  const dialect = new PgDialect()
  function run(query: Parameters<typeof dialect.sqlToQuery>[0]): Row[] {
    const { sql, params } = dialect.sqlToQuery(query)
    const text = sql.replace(/\s+/g, ' ').trim()
    h.executed.push({ text, params, as: door.current })
    for (const r of h.responders) {
      const out = r(text, params)
      if (out instanceof Error) throw out
      if (out) return out
    }
    return []
  }
  return {
    ...actual,
    asStaff: async (_u: unknown, fn: (t: unknown) => Promise<unknown>) => {
      door.current = 'staff'
      try {
        return await fn({})
      } finally {
        door.current = 'tenant'
      }
    },
    rows: async (_tx: unknown, q: unknown) => run(q as never),
  }
})
vi.mock('@/lib/db/withSession', () => ({ withSession: async (_ctx: unknown, fn: (tx: unknown) => Promise<unknown>) => fn({}) }))

const carveOuts = await import('@/lib/actions/provider/carve-outs')

const KEY = 'idem-key-0001'
const PROPOSAL = '33333333-3333-4333-8333-333333333333'
const PROPOSER = '44444444-4444-4444-8444-444444444444'
const TERMS = { class: 'intra_group', provider: 'azure_foundry', instrument: 'azure_ptu', proposal_id: PROPOSAL }
const TERMS_SHA = 'c'.repeat(64)
const IDLE = { status: 'idle' } as const

const respond = (r: Responder) => h.responders.push(r)

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}
const sign = () => carveOuts.signCarveOutAction(IDLE as never, form({ idempotencyKey: KEY, proposalId: PROPOSAL }))

function authority(n: number) {
  respond((t) => (t.startsWith('select count(*)::int as n from market.consent_authority') ? [{ n }] : undefined))
}
function proposal(row: Row | null) {
  respond((t) => (t.startsWith('select p.id::text as id, p.proposed_by_user_id::text as proposed_by_user_id') ? (row ? [row] : []) : undefined))
}
function documentInsert() {
  respond((t) => (t.startsWith('insert into core.document') ? [{ id: 'doc-1' }] : undefined))
}
function signed(sha: string | null) {
  respond((t) => (t.startsWith('update market.carve_out_proposal') ? [{ id: PROPOSAL, class: 'intra_group', terms_sha256: sha }] : undefined))
}

beforeEach(() => {
  h.audited.length = 0
  h.executed.length = 0
  h.responders.length = 0
  h.blobs.length = 0
  h.pages.length = 0
  h.session.role = 'account_owner'
  h.session.impersonatedBy = null
})

describe('who may sign (19 §5; SEC-031)', () => {
  it('a seat that is not a verified consent authority of this provider is `no_active_authority`, audited, and nothing is read or written as the tenant', async () => {
    authority(0)
    expect(await sign()).toMatchObject({ status: 'refused', code: 'no_active_authority', ref: 'audit-1' })
    expect(h.executed.filter((e) => e.as === 'tenant')).toHaveLength(0)
    expect(h.audited).toHaveLength(1)
    expect(h.audited[0].meta).toMatchObject({ outcome: 'refused', code: 'no_active_authority' })
  })

  it('the authority read is the platform’s, keyed to the session’s own tenant and user — never a posted id', async () => {
    authority(0)
    await sign()
    const read = h.executed.find((e) => e.text.startsWith('select count(*)::int as n from market.consent_authority'))!
    expect(read.as).toBe('staff')
    expect(read.text).toContain('provider_user_id =')
    expect(read.text).toContain('verified_at is not null')
    expect(read.params).toEqual([h.session.organizationId, h.session.userId])
  })

  it('the proposer may not sign their own proposal: `signer_is_proposer`, and no document is recorded', async () => {
    authority(1)
    proposal({ id: PROPOSAL, proposed_by_user_id: h.session.userId, signed_at: null, terms: TERMS, terms_sha256: TERMS_SHA })
    expect(await sign()).toMatchObject({ status: 'refused', code: 'signer_is_proposer' })
    expect(h.blobs).toHaveLength(0)
    expect(h.executed.some((e) => e.text.startsWith('update market.carve_out_proposal'))).toBe(false)
  })

  it('an engineer seat is refused before anything is read', async () => {
    h.session.role = 'provider_engineer'
    expect(await sign()).toMatchObject({ status: 'refused', code: 'permission_denied' })
    expect(h.executed).toHaveLength(0)
  })

  it('a signed or foreign proposal is `proposal_not_signable`', async () => {
    authority(1)
    proposal({ id: PROPOSAL, proposed_by_user_id: PROPOSER, signed_at: '2026-09-14 09:00:00+00', terms: TERMS, terms_sha256: TERMS_SHA })
    expect(await sign()).toMatchObject({ status: 'refused', code: 'proposal_not_signable' })
  })
})

describe('what is signed (SEC-031)', () => {
  it('a second authority signs: the document carries the database’s terms and hash, and the row’s stamped hash agrees', async () => {
    authority(1)
    proposal({ id: PROPOSAL, proposed_by_user_id: PROPOSER, signed_at: null, terms: TERMS, terms_sha256: TERMS_SHA })
    documentInsert()
    signed(TERMS_SHA)
    expect(await sign()).toMatchObject({ status: 'ok', code: 'signed', data: { proposalId: PROPOSAL } })

    const body = JSON.parse(h.blobs[0]) as Record<string, unknown>
    expect(body).toMatchObject({ kind: 'carve_out_signature', proposal_id: PROPOSAL, terms: TERMS, terms_sha256: TERMS_SHA, signed_by: h.session.userId })
    // The terms and the hash come from the database's functions, read in the tenant's own transaction.
    const read = h.executed.find((e) => e.text.startsWith('select p.id::text as id'))!
    expect(read.as).toBe('tenant')
    expect(read.text).toContain('market.carve_out_terms(p)')
    expect(read.text).toContain('market.carve_out_terms_sha256(p)')
    const update = h.executed.find((e) => e.text.startsWith('update market.carve_out_proposal'))!
    expect(update.text).toContain('signed_at is null')
    expect(update.text).toContain('returning id, class, terms_sha256')
    expect(h.pages).toHaveLength(1)
  })

  it('a row whose stamped hash is not the document’s is an error — the signature does not stand', async () => {
    authority(1)
    proposal({ id: PROPOSAL, proposed_by_user_id: PROPOSER, signed_at: null, terms: TERMS, terms_sha256: TERMS_SHA })
    documentInsert()
    signed('d'.repeat(64))
    expect(await sign()).toMatchObject({ status: 'error', code: 'action_failed' })
    expect(h.pages).toHaveLength(0)
  })
})
