/* `confirmAuthorityAction` under its own verb (25 Sep 2026, founder answer 5; ADR-0012).

   SEC-006's second person used to be guarded by `desk.read` — a read every staff role held — and
   narrowed in the handler to a private list of three roles. The confirmation is now
   `desk.authority.confirm`, held by exactly desk_lead, compliance and head_compliance in
   lib/auth/roles.ts, and the REAL `assert` (lib/auth/access.ts) is the whole role check: a desk
   seat is refused `permission_denied` naming the verb, an impersonation `impersonation_refused`
   because the verb is a write, and the creator is still refused by the handler
   (`authority_second_person`). tests/actions/desk/integrity.test.ts keeps SEC-006's evidence and
   locking cases.

   SECURITY-R2 SEC2-003 — the second person confirms what it was shown, having opened it:
     · the form posts the page's fingerprint (lib/queries/desk/reference.ts
       `authorityFingerprint`); missing or different from the locked row's is `authority_changed`,
       and nothing is written;
     · without this person's `desk.authorities.evidence_read` row for this entry and this document
       it is `evidence_not_opened`, and nothing is written;
     · SEC2-025: a fresh step-up, or `step_up_required` before any statement. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ALL_ROLES, PERMS, orgTypeOfRole, type Role } from '@/lib/auth/roles'
import { SystemClock } from '@/lib/clock'

const dialect = new PgDialect()
const USER = '11111111-1111-4111-8111-111111111111'
const CREATOR = '22222222-2222-4222-8222-222222222222'
const AUTHORITY = '44444444-4444-4444-8444-444444444444'

const h = vi.hoisted(() => ({
  session: null as Record<string, unknown> | null,
  audited: [] as { action: string; meta?: Record<string, unknown> }[],
  sql: [] as string[],
  params: [] as unknown[][],
  createdBy: '' as string,
  /** The facts the locked row answers with — a test edits one to play "changed since". */
  row: {} as Record<string, unknown>,
  /** Whether this person has an evidence_read row for the entry's document. */
  opened: true,
}))

vi.mock('@/lib/auth/session', () => {
  class NotSignedIn extends Error {}
  class NotPermitted extends Error {
    readonly code: string
    constructor(code: string) {
      super(code)
      this.code = code
    }
  }
  return { NotSignedIn, NotPermitted, requireSession: async () => h.session, getSession: async () => h.session }
})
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
vi.mock('@/components/app/shell-data', () => ({ shellData: async () => ({ areas: [], nav: [], palette: [] }) }))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; meta?: Record<string, unknown> }) => {
    h.audited.push({ action: i.action, meta: i.meta })
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
vi.mock('@/lib/log', () => ({ log: { error: () => {}, warn: () => {}, info: () => {}, debug: () => {} } }))
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('@/lib/queries/desk/sql', async () => {
  const { sql } = await import('drizzle-orm')
  const run = async (q: unknown) => {
    const { sql: text, params } = dialect.sqlToQuery(q as Parameters<PgDialect['sqlToQuery']>[0])
    h.sql.push(text)
    h.params.push(params)
    if (/from market\.consent_authority/.test(text)) return [{ ...h.row, created_by: h.createdBy, verified_at: null, active: true, channel_evidence_document_id: 'doc-1' }]
    if (/from ops\.audit_event/.test(text)) return h.opened ? [{ one: 1 }] : []
    return []
  }
  const tx = { execute: run }
  return { raw: sql, rows: (_tx: unknown, q: unknown) => run(q), asDesk: async (_s: unknown, fn: (t: unknown) => Promise<unknown>) => fn(tx) }
})

const { confirmAuthorityAction } = await import('@/lib/actions/desk/authorities')
const { DESK_ACTIONS } = await import('@/lib/actions/desk/registry')
const { authorityFingerprint } = await import('@/lib/queries/desk/reference')

const FACTS = { person_name: 'Jane Roe', role: 'Head of Commercial Legal', email: 'jane.roe@anthropic.com', provider: 'anthropic', instrument: null }
/** What the page drew for the seeded row. */
const SHOWN = authorityFingerprint({ personName: FACTS.person_name, role: FACTS.role, email: FACTS.email, provider: FACTS.provider, instrument: FACTS.instrument, evidenceDocumentId: 'doc-1' })

let n = 0
function form(fingerprint: string | null = SHOWN): FormData {
  const f = new FormData()
  f.append('authorityId', AUTHORITY)
  if (fingerprint !== null) f.append('fingerprint', fingerprint)
  f.append('idempotencyKey', `idem-${String(++n).padStart(8, '0')}`)
  return f
}
function as(role: Role, extra: Record<string, unknown> = {}) {
  h.session = {
    sessionId: 's', userId: USER, name: 'n', email: 'e@te-staff.example', status: 'active', locale: 'en',
    organizationId: 'o', organizationName: 'Exchange of AI', role, orgType: orgTypeOfRole(role), kybTier: 'T0',
    memberships: [], impersonatedBy: null, ip: null, stepUpAt: new SystemClock().now().toISOString(), ...extra,
  }
}

beforeEach(() => {
  h.audited = []
  h.sql = []
  h.params = []
  h.createdBy = CREATOR
  h.row = { ...FACTS }
  h.opened = true
})

describe('desk.authority.confirm — the second person\'s own verb', () => {
  it('the registry row names the verb, and exactly the three confirmers hold it', () => {
    expect(DESK_ACTIONS.find((a) => a.name === 'desk/authorities.confirmAuthorityAction')?.permission).toBe('desk.authority.confirm')
    expect(ALL_ROLES.filter((r) => PERMS[r].includes('desk.authority.confirm')).sort()).toEqual(['compliance', 'desk_lead', 'head_compliance'])
  })

  it('a desk seat is refused permission_denied naming the verb, before any read', async () => {
    as('desk')
    const state = await confirmAuthorityAction({ status: 'idle' }, form())
    expect(state).toMatchObject({ status: 'refused', code: 'permission_denied', detail: 'desk.authority.confirm' })
    expect(h.sql).toEqual([])
    expect(h.audited.at(-1)).toMatchObject({ action: 'desk.authorities.confirmed', meta: { outcome: 'refused', reason: 'permission_denied' } })
  })

  it.each(['ops_admin', 'officer_ceo', 'officer_fin'] as Role[])('%s is refused permission_denied too', async (role) => {
    as(role)
    const state = await confirmAuthorityAction({ status: 'idle' }, form())
    expect(state).toMatchObject({ status: 'refused', code: 'permission_denied', detail: 'desk.authority.confirm' })
    expect(h.sql).toEqual([])
  })

  it.each(['desk_lead', 'compliance', 'head_compliance'] as Role[])('%s confirms someone else\'s entry', async (role) => {
    as(role)
    const state = await confirmAuthorityAction({ status: 'idle' }, form())
    expect(state).toMatchObject({ status: 'ok', code: 'confirmed' })
    expect(h.sql.some((t) => /update market\.consent_authority/.test(t))).toBe(true)
  })

  it('the creator is refused authority_second_person, even holding the verb', async () => {
    as('desk_lead')
    h.createdBy = USER
    const state = await confirmAuthorityAction({ status: 'idle' }, form())
    expect(state).toMatchObject({ status: 'refused', code: 'authority_second_person' })
    expect(h.sql.some((t) => /update market\.consent_authority/.test(t))).toBe(false)
  })

  it('an impersonated confirmer is refused by assert itself: the verb is a write', async () => {
    as('compliance', { impersonatedBy: 'ops-admin' })
    const state = await confirmAuthorityAction({ status: 'idle' }, form())
    expect(state).toMatchObject({ status: 'refused', code: 'impersonation_refused' })
    expect(h.sql).toEqual([])
  })
})

describe('SEC2-003 · the second person confirms what it was shown, having opened it', () => {
  const updated = () => h.sql.some((t) => /update market\.consent_authority/.test(t))

  it('no posted fingerprint → authority_changed, and no UPDATE', async () => {
    as('desk_lead')
    const state = await confirmAuthorityAction({ status: 'idle' }, form(null))
    expect(state).toMatchObject({ status: 'refused', code: 'authority_changed' })
    expect(updated()).toBe(false)
    expect(h.audited.at(-1)).toMatchObject({ action: 'desk.authorities.confirmed', meta: { outcome: 'refused', reason: 'authority_changed' } })
  })

  it.each([
    ['the address', { email: 'jane.roe@anthropic-legal-review.com' }],
    ['the name', { person_name: 'Jane Rowe' }],
    ['the role', { role: 'Paralegal' }],
    ['the provider', { provider: 'openai' }],
    ['the instrument', { instrument: 'azure_ptu' }],
  ])('%s changed after the page was drawn → authority_changed, and no UPDATE', async (_what, change) => {
    as('compliance')
    h.row = { ...FACTS, ...change }
    const state = await confirmAuthorityAction({ status: 'idle' }, form())
    expect(state).toMatchObject({ status: 'refused', code: 'authority_changed' })
    expect(updated()).toBe(false)
  })

  it('the fingerprint is recomputed from the row locked FOR UPDATE, never trusted from the form', async () => {
    as('desk_lead')
    await confirmAuthorityAction({ status: 'idle' }, form())
    const lock = h.sql.find((t) => /from market\.consent_authority/.test(t))
    expect(lock).toMatch(/person_name, role, email, provider::text as provider, instrument::text as instrument/)
    expect(lock).toMatch(/for update/)
  })

  it('no evidence read by this person → evidence_not_opened, and no UPDATE', async () => {
    as('head_compliance')
    h.opened = false
    const state = await confirmAuthorityAction({ status: 'idle' }, form())
    expect(state).toMatchObject({ status: 'refused', code: 'evidence_not_opened' })
    expect(updated()).toBe(false)
  })

  it('the read it looks for is this person\'s, of this entry and of this very document', async () => {
    as('desk_lead')
    await confirmAuthorityAction({ status: 'idle' }, form())
    const i = h.sql.findIndex((t) => /from ops\.audit_event/.test(t))
    expect(i).toBeGreaterThan(-1)
    const text = h.sql[i].replace(/\s+/g, ' ')
    expect(text).toMatch(/actor_user_id = \$\d+::uuid and action = 'desk\.authorities\.evidence_read' and resource_type = 'authority' and resource_id = \$\d+ and detail ->> 'document_id' = \$\d+/)
    expect(h.params[i]).toEqual(expect.arrayContaining([USER, AUTHORITY, 'doc-1']))
    // …and it is asked before the UPDATE.
    expect(h.sql.findIndex((t) => /update market\.consent_authority/.test(t))).toBeGreaterThan(i)
  })

  it('SEC2-025: without a fresh step-up → step_up_required before any statement', async () => {
    as('desk_lead', { stepUpAt: null })
    const state = await confirmAuthorityAction({ status: 'idle' }, form())
    expect(state).toMatchObject({ status: 'refused', code: 'step_up_required' })
    expect(h.sql).toEqual([])
    expect(h.audited.at(-1)).toMatchObject({ action: 'desk.authorities.confirmed', meta: { outcome: 'refused', reason: 'step_up_required', confirmedBefore: false } })
  })
})
