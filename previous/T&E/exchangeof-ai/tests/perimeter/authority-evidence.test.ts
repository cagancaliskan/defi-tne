/* The consent authority's channel evidence, opened by the person who confirms it (SECURITY-R2
   SEC2-003). The handler is lib/actions/desk/authority-evidence-handler.ts; the route file
   (`app/[locale]/(staff)/desk/authorities/[id]/evidence/route.ts`) is its one-line re-export in the
   SEC2 hand-off commit (H-7). This holds, with the real read rule and the real belt:

     1. the gate first — signed out 401; a malformed id 404 before anything is read; a desk seat
        without `desk.authority.confirm`, IT and an officer 403 with the area's row, before any SQL;
     2. only an UNVERIFIED, active entry is served: the SQL asks for it, and an entry it does not
        return (verified, inactive, unknown, no evidence) is 404 with no read recorded;
     3. the bytes are re-hashed: a blob that no longer matches `core.document.sha256` is served to
        nobody and recorded as read by nobody;
     4. the REQUIRED `desk.authorities.evidence_read` row (the document and its hash) is written
        after the bytes were checked and BEFORE they leave; a row that cannot be written serves
        nothing (503);
     5. the answer is an attachment nobody caches: `no-store`, `attachment`, `nosniff`. */
import { createHash } from 'node:crypto'
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { orgTypeOfRole, type Role } from '@/lib/auth/roles'

const dialect = new PgDialect()
const AUTHORITY = '44444444-4444-4444-8444-444444444444'
const BYTES = new Uint8Array([37, 80, 68, 70, 45, 49])
const SHA = createHash('sha256').update(BYTES).digest('hex')

const h = vi.hoisted(() => ({
  session: null as Record<string, unknown> | null,
  order: [] as string[],
  sql: [] as string[],
  audited: [] as { action: string; resource?: string; meta?: Record<string, unknown>; required?: boolean }[],
  rows: [] as Record<string, unknown>[],
  blob: null as Uint8Array | null,
  auditFails: false,
}))

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => {
    throw new Error('tests/perimeter: no database in this suite')
  },
  authSql: () => {
    throw new Error('tests/perimeter: no database in this suite')
  },
  migratorSql: () => {
    throw new Error('tests/perimeter: no database in this suite')
  },
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))
vi.mock('@/lib/auth/session', () => ({
  NotSignedIn: class NotSignedIn extends Error {},
  NotPermitted: class NotPermitted extends Error {},
  getSession: async () => h.session,
}))
vi.mock('@/components/app/shell-data', () => ({ shellData: async () => ({ areas: [], nav: [], palette: [] }) }))
vi.mock('@/lib/db/withSession', () => {
  const tx = {
    execute: async (q: Parameters<PgDialect['sqlToQuery']>[0]) => {
      h.sql.push(dialect.sqlToQuery(q).sql)
      h.order.push('read')
      return h.rows
    },
  }
  const open = async (_c: unknown, fn: (t: unknown) => Promise<unknown>) => fn(tx)
  return {
    DB_ROLE_BY_ORG_TYPE: { customer: 'app_tenant', provider: 'app_tenant', te_staff: 'app_staff', benchmark_admin: 'app_index', regulator_readonly: 'app_regulator' },
    withStaff: open,
    withSession: open,
    withRegulator: open,
  }
})
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; resource?: string; meta?: Record<string, unknown>; required?: boolean }) => {
    h.order.push(`audit:${i.action}`)
    if (h.auditFails && i.required) throw Object.assign(new Error('audit_unavailable'), { code: 'audit_unavailable' })
    h.audited.push(i)
    return 'audit-1'
  },
  writeAuditOnce: async (_k: string, i: { action: string; meta?: Record<string, unknown> }) => {
    h.order.push(`audit:${i.action}`)
    h.audited.push(i)
    return 'audit-1'
  },
}))
vi.mock('@/adapters', () => ({
  adapters: async () => ({
    blobs: {
      get: async () => {
        h.order.push('blob')
        return h.blob
      },
    },
  }),
}))
/* The area gate as it answers a handler (components/auth/customer-gate.tsx `areaRefusedInHandler`,
   whose own tests are tests/perimeter/area-gates.test.ts): the area, then the page's read rule —
   the REAL rule of lib/auth/page-read.ts — and the area's row when it refuses. */
vi.mock('@/components/auth/customer-gate', async () => {
  const { areaDeniedAction, areaOfRoute, can, mayEnterArea } = await import('@/lib/auth/access')
  const { readRuleOf, ruleAdmits } = await import('@/lib/auth/page-read')
  return {
    areaRefusedInHandler: async (session: never, current: string) => {
      h.order.push(`gate:${current}`)
      const area = areaOfRoute(current)
      if (!area) return false
      if (mayEnterArea(session, area) && ruleAdmits(current, (p) => can(session, p))) return false
      h.audited.push({ action: areaDeniedAction(area), resource: current, meta: { page_rule: readRuleOf(current)?.anyOf.join(',') ?? 'none' } })
      return true
    },
  }
})

const { GET, authorityEvidencePath } = await import('@/lib/actions/desk/authority-evidence-handler')

function as(role: Role | null) {
  h.session = role === null
    ? null
    : {
        sessionId: 's', userId: '11111111-1111-4111-8111-111111111111', name: 'n', email: 'e@te-staff.example', status: 'active', locale: 'en',
        organizationId: '33333333-3333-4333-8333-333333333333', organizationName: 'Exchange of AI', role, orgType: orgTypeOfRole(role),
        kybTier: 'T0', memberships: [], impersonatedBy: null, ip: null,
      }
}
const get = (id = AUTHORITY) => GET(new Request(`http://localhost/en/desk/authorities/${id}/evidence`), { params: Promise.resolve({ locale: 'en', id }) })
const unverified = () => [{ id: AUTHORITY, document_id: 'doc-1', storage_key: 'desk/authority-evidence/openai/abc', sha256: SHA, mime: 'application/pdf' }]

beforeEach(() => {
  h.order = []
  h.sql = []
  h.audited = []
  h.rows = unverified()
  h.blob = BYTES
  h.auditFails = false
  as('desk_lead')
})

describe('SEC2-003 · the gate answers first', () => {
  it('signed out → 401, and nothing is read', async () => {
    as(null)
    expect((await get()).status).toBe(401)
    expect(h.sql).toEqual([])
  })

  it('a malformed id → 404 before the gate or any read', async () => {
    expect((await get('not-an-id')).status).toBe(404)
    expect(h.order).toEqual([])
  })

  it.each(['desk', 'ops_admin', 'officer_ceo'] as Role[])('%s → 403 with the desk area\'s row naming the rule, and no SQL', async (role) => {
    as(role)
    const res = await get()
    expect(res.status).toBe(403)
    expect(await res.text()).toBe('permission_denied')
    expect(h.sql).toEqual([])
    expect(h.audited).toEqual([expect.objectContaining({ action: 'desk.access_denied', resource: authorityEvidencePath(AUTHORITY) })])
    if (role === 'desk') expect(h.audited[0].meta).toEqual({ page_rule: 'desk.authority.confirm' })
  })

  it('the path the gate judges is the evidence route beside the register', () => {
    expect(authorityEvidencePath(AUTHORITY)).toBe(`/desk/authorities/${AUTHORITY}/evidence`)
  })
})

describe('SEC2-003 · an unverified entry\'s evidence, re-hashed, recorded first', () => {
  it.each(['desk_lead', 'compliance', 'head_compliance'] as Role[])('%s receives the file: gate → read → blob → required row → bytes', async (role) => {
    as(role)
    const res = await get()
    expect(res.status).toBe(200)
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(BYTES)
    expect(h.order).toEqual([`gate:${authorityEvidencePath(AUTHORITY)}`, 'read', 'blob', 'audit:desk.authorities.evidence_read'])
    expect(h.audited).toEqual([
      expect.objectContaining({ action: 'desk.authorities.evidence_read', resource: `authority:${AUTHORITY}`, required: true, meta: { document_id: 'doc-1', sha256: SHA } }),
    ])
  })

  it('answers an attachment nobody caches and no browser sniffs', async () => {
    const res = await get()
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(res.headers.get('Content-Disposition')).toMatch(/^attachment; filename="channel-evidence-44444444\.pdf"$/)
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(res.headers.get('Content-Type')).toBe('application/pdf')
  })

  it('asks for an unverified, active entry only — a verified or unknown one comes back empty: 404, nothing recorded', async () => {
    await get()
    expect(h.sql[0].replace(/\s+/g, ' ')).toMatch(/where a\.id = \$1::uuid and a\.verified_at is null and a\.active/)
    h.order = []
    h.audited = []
    h.rows = []
    const res = await get()
    expect(res.status).toBe(404)
    expect(h.order).not.toContain('blob')
    expect(h.audited).toEqual([])
  })

  it('a blob that no longer matches its stored hash is served to nobody and read by nobody', async () => {
    h.blob = new Uint8Array([1, 2, 3])
    const res = await get()
    expect(res.status).toBe(404)
    expect(h.audited).toEqual([])
  })

  it('a missing blob is 404 with no row', async () => {
    h.blob = null
    expect((await get()).status).toBe(404)
    expect(h.audited).toEqual([])
  })

  it('a read the chain cannot record is not served (503, no bytes)', async () => {
    h.auditFails = true
    const res = await get()
    expect(res.status).toBe(503)
    expect(await res.text()).toBe('audit_unavailable')
  })
})
