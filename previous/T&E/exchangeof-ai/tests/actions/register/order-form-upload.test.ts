/* What the Order Form upload stores, and what the save does with it (B1-S N-3; w3-register.md
   §9.1; BUILD-SPEC-W3-7 V4).

   The gate and the refusals are tests/perimeter/register-order-form-upload.test.ts. This pins,
   through lib/actions/register/order-form-handler.ts `POST` with the database scripted:

     · the file is stored content-addressed under the organisation's own prefix, as the type its
       own bytes say (a PDF declared `application/octet-stream` is stored as a PDF);
     · ONE `core.document` of kind `order_form` per organisation and hash, written in the
       organisation's tenant session, naming who uploaded it — the same file twice is the same
       document (`created: false`), and no second row is inserted;
     · the REQUIRED `register.document.upload` row on the document, with its hash and size; a
       store the chain cannot record hands back no id (503);
     · the save names it by id: `saveBasicsIn` reads it back as a document of kind `order_form`
       in the same tenant session — another organisation's id is invisible there, so the save is
       `document_not_found` (the action's `not_found`), and a visible one becomes the commitment's
       `source_document_id`. */
import { createHash } from 'node:crypto'
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { PENDING_TERMS } from '@/domain/register/terms'

const dialect = new PgDialect()
const TENANT = '22222222-2222-4222-8222-222222222222'
const USER = '11111111-1111-4111-8111-111111111111'
const DOC = '55555555-5555-4555-8555-555555555555'
const EARLIER = '77777777-7777-4777-8777-777777777777'
const PDF = new TextEncoder().encode('%PDF-1.4\n% an order form\n%%EOF\n')
const SHA = createHash('sha256').update(PDF).digest('hex')

type Run = { text: string; params: unknown[] }

const h = vi.hoisted(() => ({
  session: null as Record<string, unknown> | null,
  executed: [] as { text: string; params: unknown[] }[],
  sessions: [] as Record<string, unknown>[],
  audited: [] as { action: string; resource?: string; meta?: Record<string, unknown>; required?: boolean; tenantId?: string | null; actorUserId?: string | null }[],
  stored: [] as { key: string; mime: string; size: number }[],
  existing: null as string | null,
  auditFails: false,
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
vi.mock('@/lib/auth/session', () => ({
  NotSignedIn,
  NotPermitted,
  getSession: async () => h.session,
  activeTenant: (s: { organizationId: string; orgType: string; role: string; kybTier: string; userId: string; grants: string[] }) => ({
    tenantId: s.organizationId, orgType: s.orgType, dbRole: 'app_tenant', role: s.role, kybTier: s.kybTier, userId: s.userId, grants: s.grants, accountKind: 'company', activeMembers: 2,
  }),
}))
vi.mock('@/lib/db/withSession', () => {
  const tx = {
    execute: async (q: Parameters<PgDialect['sqlToQuery']>[0]) => {
      const { sql, params } = dialect.sqlToQuery(q)
      const text = sql.replace(/\s+/g, ' ').trim()
      h.executed.push({ text, params })
      if (text.startsWith('select id::text from core.document')) return h.existing ? [{ id: h.existing }] : []
      if (text.startsWith('insert into core.document')) return [{ id: DOC }]
      return []
    },
  }
  const open = async (ctx: Record<string, unknown>, fn: (t: unknown) => Promise<unknown>) => {
    h.sessions.push(ctx)
    return fn(tx)
  }
  return { withSession: open, withStaff: open, withRegulator: open }
})
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; required?: boolean }) => {
    if (h.auditFails && i.required) throw Object.assign(new Error('audit_unavailable'), { code: 'audit_unavailable' })
    h.audited.push(i)
    return 'audit-1'
  },
  writeAuditOnce: async () => 'audit-1',
}))
vi.mock('@/i18n/navigation', () => ({ getPathname: ({ locale, href }: { locale: string; href: string }) => `/${locale}${href}` }))
vi.mock('@/adapters', () => ({
  adapters: async () => ({
    blobs: {
      put: async (key: string, bytes: Uint8Array, mime: string) => {
        h.stored.push({ key, mime, size: bytes.byteLength })
        const sha256 = createHash('sha256').update(bytes).digest('hex')
        return { storageKey: `${key}/${sha256}`, sha256, byteSize: bytes.byteLength }
      },
    },
  }),
}))

const { POST } = await import('@/lib/actions/register/order-form-handler')
const { saveBasicsIn } = await import('@/lib/actions/register/commitment-core')

function as(role: string, over: Record<string, unknown> = {}) {
  h.session = {
    sessionId: 's1', userId: USER, name: 'Ayşe Demir', email: 'ayse@demir.example', status: 'active', locale: 'en',
    organizationId: TENANT, organizationName: 'Demir Yazılım', role, orgType: 'customer', kybTier: 'T2', grants: [],
    accountKind: 'company', activeMembers: 2, memberships: [], impersonatedBy: null, hold: null, ip: '203.0.113.9', ...over,
  }
}

async function upload(file: File): Promise<Response> {
  const form = new FormData()
  form.append('file', file)
  form.append('idempotencyKey', 'idem-key-0001')
  const req = new Request('https://app.example/tr/register/commitments/order-form', { method: 'POST', body: form, headers: { accept: 'application/json', host: 'app.example', origin: 'https://app.example' } })
  return POST(req, { params: Promise.resolve({ locale: 'tr' }) })
}

const inserts = () => h.executed.filter((e) => e.text.startsWith('insert into core.document'))

beforeEach(() => {
  h.executed = []
  h.sessions = []
  h.audited = []
  h.stored = []
  h.existing = null
  h.auditFails = false
  as('finops')
})

describe('stored by its hash, as what its bytes say', () => {
  it('under the organisation’s own prefix, as a PDF whatever the browser declared', async () => {
    const res = await upload(new File([PDF], 'scan.bin', { type: 'application/octet-stream' }))
    expect(res.status).toBe(200)
    expect(h.stored).toEqual([{ key: `tenant/${TENANT}/order-forms`, mime: 'application/pdf', size: PDF.byteLength }])
    expect(await res.json()).toEqual({ documentId: DOC, sha256: SHA })
  })

  it('one core.document of kind order_form, in the organisation’s tenant session, naming who uploaded it', async () => {
    await upload(new File([PDF], 'order-form.pdf'))
    expect(h.sessions).toEqual([expect.objectContaining({ tenantId: TENANT, userId: USER, orgType: 'customer' })])
    const lookup = h.executed[0]!
    expect(lookup.text).toMatch(/where tenant_id = core\.current_tenant\(\) and kind = 'order_form' and sha256 = \$1/)
    expect(lookup.params).toEqual([SHA])
    const [ins] = inserts()
    expect(ins!.text).toMatch(/insert into core\.document \(tenant_id, kind, storage_key, sha256, byte_size, mime, uploaded_by\) values \(\$1::uuid, 'order_form', \$2, \$3, \$4, \$5, \$6::uuid\)/)
    expect(ins!.params).toEqual([TENANT, `tenant/${TENANT}/order-forms/${SHA}`, SHA, PDF.byteLength, 'application/pdf', USER])
  })

  it('the same file again is the same document: no second row, `created: false`', async () => {
    h.existing = EARLIER
    const res = await upload(new File([PDF], 'order-form.pdf'))
    expect(await res.json()).toEqual({ documentId: EARLIER, sha256: SHA })
    expect(inserts()).toEqual([])
    expect(h.audited[0]).toMatchObject({ resource: `document:${EARLIER}`, meta: { created: false } })
  })
})

describe('recorded, or not handed back', () => {
  it('the required `register.document.upload` row, on the document, with its hash and size', async () => {
    await upload(new File([PDF], 'order-form.pdf'))
    expect(h.audited).toEqual([
      expect.objectContaining({
        tenantId: TENANT, actorUserId: USER, action: 'register.document.upload', resource: `document:${DOC}`, required: true,
        meta: { outcome: 'ok', sha256: SHA, byte_size: PDF.byteLength, created: true },
      }),
    ])
  })

  it('a store the chain cannot record hands back no id: 503', async () => {
    h.auditFails = true
    const res = await upload(new File([PDF], 'order-form.pdf'))
    expect(res.status).toBe(503)
    expect(await res.text()).toBe('audit_unavailable')
  })

  it.each(['owner', 'admin', 'finops'])('%s stores it — every seat that keeps the commitments', async (role) => {
    as(role)
    expect((await upload(new File([PDF], 'order-form.pdf'))).status).toBe(200)
  })
})

describe('the save names it by id (saveBasicsIn, the same tenant session)', () => {
  const basics = { label: 'OpenAI prepaid 2026', provider: 'openai', kind: 'prepaid_credit', amount: '90000.00', currency: 'USD', startsOn: '2026-03-01', endsOn: '2027-01-10', clauseRefs: {} }

  function tx(docVisible: boolean) {
    const ran: Run[] = []
    return {
      ran,
      tx: {
        execute: async (q: Parameters<PgDialect['sqlToQuery']>[0]) => {
          const { sql, params } = dialect.sqlToQuery(q)
          const text = sql.replace(/\s+/g, ' ').trim()
          ran.push({ text, params })
          if (text.startsWith('select id::text from core.document')) return docVisible ? [{ id: DOC }] : []
          if (text.startsWith('insert into register.commitment')) return [{ id: 'c-1', version: 1, terms_pending: [...PENDING_TERMS] }]
          return []
        },
      },
    }
  }

  it('another organisation’s document is invisible here: `document_not_found`, nothing inserted', async () => {
    const t = tx(false)
    await expect(saveBasicsIn(t.tx as never, TENANT, { ...basics, documentId: DOC } as never)).rejects.toThrow('document_not_found')
    expect(t.ran[0]!.text).toMatch(/select id::text from core\.document where id = \$1::uuid and kind = 'order_form'/)
    expect(t.ran.some((r) => r.text.startsWith('insert into register.commitment'))).toBe(false)
  })

  it('this organisation’s becomes the commitment’s Order Form', async () => {
    const t = tx(true)
    const saved = await saveBasicsIn(t.tx as never, TENANT, { ...basics, documentId: DOC } as never)
    expect(saved).toMatchObject({ id: 'c-1', created: true })
    const ins = t.ran.find((r) => r.text.startsWith('insert into register.commitment'))!
    expect(ins.text).toMatch(/source_document_id/)
    expect(ins.params).toContain(DOC)
  })
})
