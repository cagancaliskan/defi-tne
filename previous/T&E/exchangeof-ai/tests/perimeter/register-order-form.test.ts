/* A commitment's Order Form, downloaded by its own organisation (B1-S N-3; w3-register.md §5.6;
   SECURITY-R2 SEC2-021 and the colleague's `order_form_not_opened`).

   The handler is lib/queries/register/order-form.ts `GET`; the route file
   (`app/[locale]/(customer)/register/commitments/[id]/order-form/route.ts`) is its one-line
   re-export in the SEC2 hand-off commit (H-13). This holds, with the real area rules, the real
   permission matrix and a scripted database:

     1. the gate first — signed out 401; a malformed id 404 before anything; a staff, provider or
        held seat 403 with the Register's own `register.access_denied` row, before any SQL;
     2. the read is the organisation's own: the SQL runs in its tenant session and names
        `core.current_tenant()` for the commitment AND the document — another organisation's id
        comes back empty, and that is 404 with nothing recorded;
     3. the bytes are re-hashed: a blob that no longer matches the stored sha256 is served to
        nobody and recorded as read by nobody;
     4. the REQUIRED `register.document.read` row — `{ what: 'order_form' }` on
        `commitment:<id>`, the row the colleague verifier's rule reads — is written after the
        bytes were checked and BEFORE they leave; a row that cannot be written serves nothing
        (503); an impersonated download is recorded as one;
     5. the answer is an attachment nobody caches and no browser sniffs, served as a PDF or plain
        text only. */
import { createHash } from 'node:crypto'
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const dialect = new PgDialect()
const TENANT = '22222222-2222-4222-8222-222222222222'
const USER = '11111111-1111-4111-8111-111111111111'
const COMMITMENT = '44444444-4444-4444-8444-444444444444'
const BYTES = new TextEncoder().encode('%PDF-1.7\n%%EOF\n')
const SHA = createHash('sha256').update(BYTES).digest('hex')

const h = vi.hoisted(() => ({
  session: null as Record<string, unknown> | null,
  order: [] as string[],
  sql: [] as string[],
  sessions: [] as Record<string, unknown>[],
  audited: [] as { action: string; resource?: string; meta?: Record<string, unknown>; required?: boolean; tenantId?: string | null; actorUserId?: string | null }[],
  rows: [] as Record<string, unknown>[],
  blob: null as Uint8Array | null,
  auditFails: false,
}))

vi.mock('@/lib/db/client', () => ({
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  runtimeSql: () => {
    throw new Error('tests/perimeter: no database in this suite')
  },
  authSql: () => {
    throw new Error('tests/perimeter: no database in this suite')
  },
  migratorSql: () => {
    throw new Error('tests/perimeter: no database in this suite')
  },
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))
vi.mock('@/lib/auth/session', () => ({
  NotSignedIn: class NotSignedIn extends Error {},
  NotPermitted: class NotPermitted extends Error {},
  getSession: async () => h.session,
  activeTenant: (s: { organizationId: string | null; orgType: string | null; role: string | null; kybTier: string; userId: string; grants: string[] }) =>
    s.organizationId && s.orgType && s.role
      ? { tenantId: s.organizationId, orgType: s.orgType, dbRole: 'app_tenant', role: s.role, kybTier: s.kybTier, userId: s.userId, grants: s.grants, accountKind: 'company', activeMembers: 2 }
      : null,
}))
vi.mock('@/lib/db/withSession', () => {
  const tx = {
    execute: async (q: Parameters<PgDialect['sqlToQuery']>[0]) => {
      h.sql.push(dialect.sqlToQuery(q).sql.replace(/\s+/g, ' ').trim())
      h.order.push('read')
      return h.rows
    },
  }
  return {
    withSession: async (ctx: Record<string, unknown>, fn: (t: unknown) => Promise<unknown>) => {
      h.sessions.push(ctx)
      return fn(tx)
    },
    withStaff: async () => {
      throw new Error('the Order Form is never read in a staff session')
    },
    withRegulator: async () => {
      throw new Error('the Order Form is never read in a regulator session')
    },
  }
})
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; required?: boolean }) => {
    h.order.push(`audit:${i.action}`)
    if (h.auditFails && i.required) throw Object.assign(new Error('audit_unavailable'), { code: 'audit_unavailable' })
    h.audited.push(i)
    return 'audit-1'
  },
  writeAuditOnce: async (_k: string, i: { action: string }) => {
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
/* The area gate as it answers a handler (components/auth/customer-gate.tsx `areaRefusedInHandler`;
   its own tests are tests/perimeter/area-gates.test.ts): the area — holds and misfits included —
   and the area's row when it refuses. */
vi.mock('@/components/auth/customer-gate', async () => {
  const { areaDeniedAction, areaOfRoute, mayEnterArea } = await import('@/lib/auth/access')
  return {
    areaRefusedInHandler: async (session: never, current: string) => {
      h.order.push(`gate:${current}`)
      const area = areaOfRoute(current)
      if (!area) return false
      if (mayEnterArea(session, area)) return false
      h.audited.push({ action: areaDeniedAction(area), resource: current })
      return true
    },
  }
})

const { GET, commitmentOrderFormPath } = await import('@/lib/queries/register/order-form')

function as(role: string | null, over: Record<string, unknown> = {}) {
  h.session = role === null
    ? null
    : {
        sessionId: 's1', userId: USER, name: 'Can Öz', email: 'can@demir.example', status: 'active', locale: 'en',
        organizationId: TENANT, organizationName: 'Demir Yazılım', role, orgType: 'customer', kybTier: 'T2', grants: [],
        accountKind: 'company', activeMembers: 2, memberships: [], impersonatedBy: null, hold: null, ip: '203.0.113.9', ...over,
      }
}
const get = (id = COMMITMENT) => GET(new Request(`http://localhost/en/register/commitments/${id}/order-form`), { params: Promise.resolve({ locale: 'en', id }) })
const onFile = (over: Record<string, unknown> = {}) => [{ document_id: 'doc-1', storage_key: `tenant/${TENANT}/order-forms/${SHA}`, sha256: SHA, byte_size: BYTES.byteLength, mime: 'application/pdf', label: 'OpenAI prepaid 2026', ...over }]

beforeEach(() => {
  h.order = []
  h.sql = []
  h.sessions = []
  h.audited = []
  h.rows = onFile()
  h.blob = BYTES
  h.auditFails = false
  as('signing_officer')
})

describe('the gate answers first', () => {
  it('signed out → 401, and nothing is read', async () => {
    as(null)
    expect((await get()).status).toBe(401)
    expect(h.order).toEqual([])
  })

  it('a malformed id → 404 before the gate or any read', async () => {
    expect((await get('not-an-id')).status).toBe(404)
    expect(h.order).toEqual([])
  })

  it.each([
    ['a staff seat', 'desk', { orgType: 'te_staff' }],
    ['a provider seat', 'account_owner', { orgType: 'provider' }],
    ['a held customer seat', 'owner', { hold: 'mfa_enrolment' }],
  ] as [string, string, Record<string, unknown>][])('%s → 403 with the Register’s row, and no SQL', async (_who, role, over) => {
    as(role, over)
    const res = await get()
    expect(res.status).toBe(403)
    expect(await res.text()).toBe('permission_denied')
    expect(h.sql).toEqual([])
    expect(h.audited).toEqual([expect.objectContaining({ action: 'register.access_denied', resource: commitmentOrderFormPath(COMMITMENT) })])
  })

  it('the path the gate judges is the Order Form beside its commitment', () => {
    expect(commitmentOrderFormPath(COMMITMENT)).toBe(`/register/commitments/${COMMITMENT}/order-form`)
  })
})

describe('the organisation’s own Order Form, re-hashed, recorded first', () => {
  it.each(['owner', 'admin', 'finops', 'finance', 'engineer', 'viewer', 'signing_officer', 'buyer_officer'])('%s reads it: gate → tenant read → blob → required row → bytes', async (role) => {
    as(role)
    const res = await get()
    expect(res.status).toBe(200)
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(BYTES)
    expect(h.order).toEqual([`gate:${commitmentOrderFormPath(COMMITMENT)}`, 'read', 'blob', 'audit:register.document.read'])
    expect(h.audited).toEqual([
      expect.objectContaining({
        tenantId: TENANT, actorUserId: USER, action: 'register.document.read', resource: `commitment:${COMMITMENT}`, required: true,
        meta: { what: 'order_form', document_id: 'doc-1', sha256: SHA },
      }),
    ])
  })

  it('reads in the organisation’s tenant session, the commitment AND the document its own', async () => {
    await get()
    expect(h.sessions).toEqual([expect.objectContaining({ tenantId: TENANT, userId: USER, orgType: 'customer' })])
    expect(h.sql[0]).toMatch(/where c\.id = \$1::uuid and c\.tenant_id = core\.current_tenant\(\) and d\.tenant_id = core\.current_tenant\(\)/)
    expect(h.sql[0]).toMatch(/join core\.document d on d\.id = c\.source_document_id/)
  })

  it('another organisation’s commitment, or one with no Order Form, reads as nothing: 404, no blob, no row', async () => {
    h.rows = []
    const res = await get()
    expect(res.status).toBe(404)
    expect(h.order).not.toContain('blob')
    expect(h.audited).toEqual([])
  })

  it('a missing blob → 404, nothing recorded', async () => {
    h.blob = null
    expect((await get()).status).toBe(404)
    expect(h.audited).toEqual([])
  })

  it('a blob that no longer matches its stored hash is served to nobody and read by nobody', async () => {
    h.blob = new TextEncoder().encode('%PDF-1.7 altered')
    const res = await get()
    expect(res.status).toBe(404)
    expect(h.audited).toEqual([])
  })

  it('a read the chain cannot record is not served: 503, no bytes', async () => {
    h.auditFails = true
    const res = await get()
    expect(res.status).toBe(503)
    expect(await res.text()).toBe('audit_unavailable')
  })

  it('an impersonated download is recorded as one (SEC2-018)', async () => {
    as('owner', { impersonatedBy: '99999999-9999-4999-8999-999999999999' })
    expect((await get()).status).toBe(200)
    expect(h.audited[0]?.meta).toEqual({ what: 'order_form', document_id: 'doc-1', sha256: SHA, impersonatedBy: '99999999-9999-4999-8999-999999999999' })
  })
})

describe('the answer', () => {
  it('an attachment nobody caches and no browser sniffs, named after the commitment', async () => {
    const res = await get()
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(res.headers.get('Content-Type')).toBe('application/pdf')
    expect(res.headers.get('Content-Disposition')).toBe('attachment; filename="OpenAI-prepaid-2026.pdf"')
  })

  it('a seeded text Order Form is plain text; any other stored type is bytes, never something a browser renders', async () => {
    const text = new TextEncoder().encode('ORDER FORM')
    const sha = createHash('sha256').update(text).digest('hex')
    h.blob = text
    h.rows = onFile({ sha256: sha, mime: 'text/plain' })
    let res = await get()
    expect(res.headers.get('Content-Type')).toBe('text/plain; charset=utf-8')
    expect(res.headers.get('Content-Disposition')).toMatch(/\.txt"$/)
    h.rows = onFile({ sha256: sha, mime: 'text/html' })
    res = await get()
    expect(res.headers.get('Content-Type')).toBe('application/octet-stream')
    expect(res.headers.get('Content-Disposition')).toMatch(/\.bin"$/)
  })

  it('every refusal is uncached too', async () => {
    as(null)
    expect((await get()).headers.get('Cache-Control')).toBe('no-store')
  })
})
