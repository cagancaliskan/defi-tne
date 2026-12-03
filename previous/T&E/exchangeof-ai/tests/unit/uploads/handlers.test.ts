/* The chunked upload's routes and the two handlers that consume a session (Round 4 · Part 3 · Stage A, lane L7;
   ADR-0017 §3 decision 10). With the real permission matrix and a session module that records every call:

     1. WHO IS ASKING FIRST — a cross-site request, a signed-out one and a staff seat are answered before a session is
        opened or a part's body is read; a seat without the PURPOSE's permission is refused with the consuming handler's
        own row (a finops seat may send an Order Form, not a usage CSV);
     2. A PART IS CAPPED — a declared length over 4 MiB is 413 unread; a body that streams past 4 MiB is 413 at the cap;
     3. REFUSALS ARE ANSWERS — a session refusal (`upload_too_many_open`, `upload_expired`, …) is its status and
        `{ refused }`, never a 500;
     4. THE HANDLERS TAKE AN uploadId — the Order Form handler consumes the person's session and stores the concatenated
        bytes exactly as a file posted whole; a session it cannot use answers the session's refusal. */
import { createHash } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const TENANT = '22222222-2222-4222-8222-222222222222'
const USER = '11111111-1111-4111-8111-111111111111'
const UPLOAD = '33333333-3333-4333-8333-333333333333'
const DOC = '55555555-5555-4555-8555-555555555555'
const PDF = new TextEncoder().encode('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF\n')

const h = vi.hoisted(() => ({
  session: null as Record<string, unknown> | null,
  sessionReads: 0,
  audited: [] as { action: string; meta?: Record<string, unknown> }[],
  calls: [] as { fn: string; args: unknown[] }[],
  upload: null as Record<string, unknown> | null,
  openThrows: null as Error | null,
  consumeThrows: null as Error | null,
  stored: [] as { key: string; bytes: number }[],
}))

class NotPermitted extends Error {
  readonly code: string
  constructor(code: string) {
    super(code)
    this.code = code
  }
}

vi.mock('@/lib/db/client', () => ({
  db: {}, authDb: () => ({}), migratorDb: () => ({}), runtimeSql: () => ({}), authSql: () => ({}), migratorSql: () => ({}),
  closeDb: async () => {}, loadClockOverride: async () => null, unloadClockOverride: () => {},
}))
vi.mock('@/lib/auth/session', () => ({
  NotPermitted,
  NotSignedIn: class extends Error {},
  getSession: async () => {
    h.sessionReads++
    return h.session
  },
  activeTenant: (s: { organizationId: string | null; orgType: string | null; role: string | null; kybTier: string; userId: string; grants: string[] }) =>
    s.organizationId && s.orgType && s.role
      ? { tenantId: s.organizationId, orgType: s.orgType, dbRole: 'app_tenant', role: s.role, kybTier: s.kybTier, userId: s.userId, grants: s.grants, accountKind: 'company', activeMembers: 2 }
      : null,
}))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; meta?: Record<string, unknown> }) => {
    h.audited.push(i)
    return 'audit-1'
  },
}))
vi.mock('@/i18n/navigation', () => ({ getPathname: ({ locale, href }: { locale: string; href: string }) => `/${locale}${href}` }))
vi.mock('@/lib/uploads/sessions', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/uploads/sessions')>()
  return {
    ...real,
    openUpload: async (...args: unknown[]) => {
      h.calls.push({ fn: 'openUpload', args })
      if (h.openThrows) throw h.openThrows
      return { uploadId: UPLOAD, partBytes: 4 * 1024 * 1024, partCount: 2 }
    },
    uploadOf: async (...args: unknown[]) => {
      h.calls.push({ fn: 'uploadOf', args })
      return h.upload
    },
    putPart: async (_t: unknown, _u: unknown, n: number, bytes: Uint8Array) => {
      h.calls.push({ fn: 'putPart', args: [n, bytes.byteLength] })
      return { n, sha256: createHash('sha256').update(bytes).digest('hex') }
    },
    consumeUpload: async (...args: unknown[]) => {
      h.calls.push({ fn: 'consumeUpload', args })
      if (h.consumeThrows) throw h.consumeThrows
      return { bytes: PDF, mime: 'application/pdf', sha256: createHash('sha256').update(PDF).digest('hex') }
    },
  }
})
vi.mock('@/lib/queries/register/sql', async (importOriginal) => {
  const { PgDialect } = await import('drizzle-orm/pg-core')
  const dialect = new PgDialect()
  return {
    ...(await importOriginal<typeof import('@/lib/queries/register/sql')>()),
    asRegisterTenant: async (_t: unknown, fn: (tx: unknown) => Promise<unknown>) =>
      fn({ execute: async (q: Parameters<typeof dialect.sqlToQuery>[0]) => (dialect.sqlToQuery(q).sql.replace(/\s+/g, ' ').trim().startsWith('insert into core.document') ? [{ id: DOC }] : []) }),
  }
})
vi.mock('@/adapters', () => ({
  adapters: async () => ({
    blobs: {
      put: async (key: string, bytes: Uint8Array) => {
        h.stored.push({ key, bytes: bytes.byteLength })
        const sha256 = createHash('sha256').update(bytes).digest('hex')
        return { storageKey: `${key}/${sha256}`, sha256, byteSize: bytes.byteLength }
      },
    },
  }),
}))

const { openUploadHandler, putPartHandler } = await import('@/lib/uploads/handlers')
const { UploadRefusal } = await import('@/lib/uploads/sessions')
const orderForm = await import('@/lib/actions/register/order-form-handler')

function as(role: string | null, over: Record<string, unknown> = {}) {
  h.session = role === null
    ? null
    : {
        sessionId: 's1', userId: USER, name: 'Ayşe Demir', email: 'ayse@demir.example', status: 'active', locale: 'en',
        organizationId: TENANT, organizationName: 'Demir Yazılım', role, orgType: 'customer', kybTier: 'T2', grants: [],
        accountKind: 'company', activeMembers: 2, memberships: [], impersonatedBy: null, hold: null, ip: '203.0.113.9', ...over,
      }
}

let pulls = 0
function tracked(bytes: Uint8Array): ReadableStream<Uint8Array> {
  const chunks: Uint8Array[] = []
  for (let i = 0; i < bytes.byteLength; i += 1024 * 1024) chunks.push(bytes.subarray(i, i + 1024 * 1024))
  return new ReadableStream<Uint8Array>({ pull(c) {
    pulls++
    const next = chunks.shift()
    if (next) c.enqueue(next)
    else c.close()
  } }, { highWaterMark: 0 })
}

function request(method: string, path: string, body: Uint8Array, o: { origin?: string | null; length?: string | null; type?: string } = {}): Request {
  const headers = new Headers({ host: 'app.example', 'content-type': o.type ?? 'application/json', accept: 'application/json' })
  if (o.origin !== null) headers.set('origin', o.origin ?? 'https://app.example')
  if (o.length !== null) headers.set('content-length', o.length ?? String(body.byteLength))
  return new Request(`https://app.example${path}`, { method, headers, body: tracked(body), duplex: 'half' } as RequestInit)
}

const openBody = (o: Record<string, unknown>) => new TextEncoder().encode(JSON.stringify(o))
const openReq = (o: Record<string, unknown>, opts = {}) => openUploadHandler(request('POST', '/api/uploads', openBody(o), opts))
const partReq = (bytes: Uint8Array, opts: { id?: string; n?: string; length?: string | null; origin?: string | null } = {}) =>
  putPartHandler(request('PUT', `/api/uploads/${opts.id ?? UPLOAD}/parts/${opts.n ?? '0'}`, bytes, { ...opts, type: 'application/octet-stream' }), { params: Promise.resolve({ id: opts.id ?? UPLOAD, n: opts.n ?? '0' }) })

beforeEach(() => {
  h.audited = []
  h.calls = []
  h.stored = []
  h.sessionReads = 0
  h.openThrows = null
  h.consumeThrows = null
  h.upload = { id: UPLOAD, purpose: 'order_form', mime: 'application/pdf', byte_size: String(5 * 1024 * 1024), part_count: 2, state: 'open', user_id: USER, live: true }
  pulls = 0
  as('finops')
})

describe('POST /api/uploads — who is asking first', () => {
  it('a cross-site request → 403 before the session is read', async () => {
    const res = await openReq({ purpose: 'order_form', byteSize: 10 }, { origin: 'https://evil.example' })
    expect(res.status).toBe(403)
    expect(h.sessionReads).toBe(0)
    expect(h.calls).toEqual([])
  })

  it('signed out → 401; a staff seat → 403; nothing opened', async () => {
    as(null)
    expect((await openReq({ purpose: 'order_form', byteSize: 10 })).status).toBe(401)
    as('desk', { orgType: 'te_staff' })
    expect((await openReq({ purpose: 'order_form', byteSize: 10 })).status).toBe(403)
    expect(h.calls).toEqual([])
  })

  it('asks the PURPOSE\'s permission: finops may send an Order Form, not a usage CSV (refused with the CSV handler\'s row)', async () => {
    const ok = await openReq({ purpose: 'order_form', byteSize: 10, mime: 'application/pdf' })
    expect(ok.status).toBe(201)
    expect(await ok.json()).toEqual({ uploadId: UPLOAD, partBytes: 4 * 1024 * 1024, partCount: 2 })
    const no = await openReq({ purpose: 'usage_csv', byteSize: 10 })
    expect(no.status).toBe(403)
    expect(await no.text()).toBe('permission_denied')
    expect(h.audited.map((a) => a.action)).toEqual(['register.csv.validate'])
    expect(h.calls.map((c) => c.fn)).toEqual(['openUpload'])
  })

  it('an unknown purpose → 422; an oversized or malformed body → 413/422; a refusal → its status', async () => {
    expect((await openReq({ purpose: 'avatar', byteSize: 10 })).status).toBe(422)
    expect((await openUploadHandler(request('POST', '/api/uploads', new Uint8Array(4096)))).status).toBe(413)
    expect((await openUploadHandler(request('POST', '/api/uploads', new TextEncoder().encode('not json')))).status).toBe(422)
    h.openThrows = new UploadRefusal('upload_too_many_open')
    const res = await openReq({ purpose: 'order_form', byteSize: 10 })
    expect(res.status).toBe(429)
    expect(await res.json()).toEqual({ refused: 'upload_too_many_open' })
  })
})

describe('PUT /api/uploads/<id>/parts/<n>', () => {
  it('refuses before reading: another site, signed out, a malformed id or part, a session that is not the person\'s', async () => {
    expect((await partReq(new Uint8Array(10), { origin: 'https://evil.example' })).status).toBe(403)
    as(null)
    expect((await partReq(new Uint8Array(10))).status).toBe(401)
    as('finops')
    expect((await partReq(new Uint8Array(10), { id: 'nope' })).status).toBe(404)
    expect((await partReq(new Uint8Array(10), { n: '-1' })).status).toBe(404)
    h.upload = null
    expect((await partReq(new Uint8Array(10))).status).toBe(404)
    expect(pulls).toBe(0)
  })

  it('asks the permission of the session\'s purpose', async () => {
    h.upload = { ...h.upload!, purpose: 'usage_csv' }
    const res = await partReq(new Uint8Array(10))
    expect(res.status).toBe(403)
    expect(pulls).toBe(0)
    expect(h.audited.map((a) => a.action)).toEqual(['register.csv.validate'])
  })

  it('a declared length over 4 MiB → 413 unread; a body that streams past 4 MiB → 413 at the cap', async () => {
    const big = new Uint8Array(4 * 1024 * 1024 + 1)
    const declared = await partReq(big)
    expect(declared.status).toBe(413)
    expect(pulls).toBe(0)
    const streamed = await partReq(big, { length: null })
    expect(streamed.status).toBe(413)
    expect(await streamed.json()).toEqual({ refused: 'upload_part_size' })
    expect(h.calls.filter((c) => c.fn === 'putPart')).toEqual([])
  })

  it('stores a part and answers its sha256', async () => {
    const part = new Uint8Array(4 * 1024 * 1024).fill(1)
    const res = await partReq(part)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ n: 0, sha256: createHash('sha256').update(part).digest('hex') })
    expect(h.calls.find((c) => c.fn === 'putPart')!.args).toEqual([0, 4 * 1024 * 1024])
  })
})

describe('the Order Form handler takes an uploadId', () => {
  async function postForm(fields: Record<string, string>): Promise<Response> {
    const form = new FormData()
    for (const [k, v] of Object.entries(fields)) form.append(k, v)
    const r = new Response(form)
    const bytes = new Uint8Array(await r.arrayBuffer())
    const req = new Request('https://app.example/en/register/commitments/order-form', {
      method: 'POST',
      headers: { host: 'app.example', origin: 'https://app.example', accept: 'application/json', 'content-type': r.headers.get('content-type')!, 'content-length': String(bytes.byteLength) },
      body: bytes,
    })
    return orderForm.POST(req, { params: Promise.resolve({ locale: 'en' }) })
  }

  it('consumes the person\'s order_form session and stores the concatenated bytes as one document', async () => {
    const res = await postForm({ uploadId: UPLOAD })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ documentId: DOC, sha256: createHash('sha256').update(PDF).digest('hex') })
    const consumed = h.calls.find((c) => c.fn === 'consumeUpload')!
    expect(consumed.args[1]).toBe(UPLOAD)
    expect(consumed.args[2]).toBe('order_form')
    expect(h.stored).toEqual([{ key: `tenant/${TENANT}/order-forms`, bytes: PDF.byteLength }])
  })

  it('answers a session it cannot use with the session\'s refusal, and stores nothing', async () => {
    h.consumeThrows = new UploadRefusal('upload_expired')
    const res = await postForm({ uploadId: UPLOAD })
    expect(res.status).toBe(410)
    expect(await res.json()).toEqual({ refused: 'upload_expired' })
    expect((await postForm({ uploadId: 'not-a-uuid' })).status).toBe(404)
    expect(h.stored).toEqual([])
  })
})
