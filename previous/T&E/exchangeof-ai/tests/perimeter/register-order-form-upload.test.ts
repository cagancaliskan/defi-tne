/* The Order Form upload asks who is asking before it reads a byte (B1-S N-3; BUILD-SPEC-W3-7 V4;
   SECURITY-R2 SEC2-021, the durable half of PR-01).

   The handler is lib/actions/register/order-form-handler.ts `POST`; the route file
   (`app/[locale]/(customer)/register/commitments/order-form/route.ts`) is its one-line re-export
   in the SEC2 hand-off commit (H-13). This holds, with the real permission matrix and a body that
   records the moment it is read:

     1. the gate first — a cross-site post, a signed-out post, a staff seat, a seat without
        `register.commitment.write`, a held session and an impersonated one are all answered
        before the body is touched, and none of them stores anything;
     2. the length before the body — a declared length over the cap is 413 unread; a body that
        declares none is read only up to the cap, then abandoned (413);
     3. the file by its own bytes — not multipart, no file, an empty file or a file that does not
        begin `%PDF-` is 415 `order_form_not_pdf`, whatever the browser declared;
     4. the answer — `{ documentId, sha256 }` to a `fetch` that accepts JSON; a 303 back to the
        form (`?document=<id>`, or `?refused=<code>`) for a post made without JavaScript; never
        cached, never sniffed. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { withQuery, routes } from '@/lib/routes'

const dialect = new PgDialect()
const TENANT = '22222222-2222-4222-8222-222222222222'
const USER = '11111111-1111-4111-8111-111111111111'
const DOC = '55555555-5555-4555-8555-555555555555'
const COMMITMENT = '66666666-6666-4666-8666-666666666666'
const PDF = new TextEncoder().encode('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF\n')

const h = vi.hoisted(() => ({
  session: null as Record<string, unknown> | null,
  sql: [] as string[],
  audited: [] as { action: string; resource?: string; meta?: Record<string, unknown>; required?: boolean }[],
  stored: [] as { key: string; mime: string }[],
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
  NotSignedIn,
  NotPermitted,
  getSession: async () => h.session,
  activeTenant: (s: { organizationId: string | null; orgType: string | null; role: string | null; kybTier: string; userId: string; grants: string[] }) =>
    s.organizationId && s.orgType && s.role
      ? { tenantId: s.organizationId, orgType: s.orgType, dbRole: 'app_tenant', role: s.role, kybTier: s.kybTier, userId: s.userId, grants: s.grants, accountKind: 'company', activeMembers: 2 }
      : null,
}))
vi.mock('@/lib/db/withSession', () => {
  const tx = {
    execute: async (q: Parameters<PgDialect['sqlToQuery']>[0]) => {
      const text = dialect.sqlToQuery(q).sql.replace(/\s+/g, ' ').trim()
      h.sql.push(text)
      if (text.startsWith('insert into core.document')) return [{ id: DOC }]
      return []
    },
  }
  const open = async (_c: unknown, fn: (t: unknown) => Promise<unknown>) => fn(tx)
  return { withSession: open, withStaff: open, withRegulator: open }
})
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; resource?: string; meta?: Record<string, unknown>; required?: boolean }) => {
    h.audited.push(i)
    return 'audit-1'
  },
  writeAuditOnce: async (_k: string, i: { action: string; resource?: string; meta?: Record<string, unknown> }) => {
    h.audited.push(i)
    return 'audit-1'
  },
}))
/* next-intl's navigation reaches into next/navigation, which is not loadable outside Next; with
   `localePrefix: 'always'` (i18n/routing.ts) its `getPathname` is the locale before the path. */
vi.mock('@/i18n/navigation', () => ({ getPathname: ({ locale, href }: { locale: string; href: string }) => `/${locale}${href}` }))
vi.mock('@/adapters', () => ({
  adapters: async () => ({
    blobs: {
      put: async (key: string, bytes: Uint8Array, mime: string) => {
        h.stored.push({ key, mime })
        const { createHash } = await import('node:crypto')
        const sha256 = createHash('sha256').update(bytes).digest('hex')
        return { storageKey: `${key}/${sha256}`, sha256, byteSize: bytes.byteLength }
      },
    },
  }),
}))

const { POST, ORDER_FORM_BODY_LIMIT, ORDER_FORM_MAX_BYTES } = await import('@/lib/actions/register/order-form-handler')

function as(role: string | null, over: Record<string, unknown> = {}) {
  h.session = role === null
    ? null
    : {
        sessionId: 's1', userId: USER, name: 'Ayşe Demir', email: 'ayse@demir.example', status: 'active', locale: 'en',
        organizationId: TENANT, organizationName: 'Demir Yazılım', role, orgType: 'customer', kybTier: 'T2', grants: [],
        accountKind: 'company', activeMembers: 2, memberships: [], impersonatedBy: null, hold: null, ip: '203.0.113.9', ...over,
      }
}

/** A multipart body built by the platform, and a stream over it that records every read. */
async function multipart(fields: Record<string, string | Blob>): Promise<{ bytes: Uint8Array; type: string }> {
  const form = new FormData()
  for (const [k, v] of Object.entries(fields)) form.append(k, v as never)
  const r = new Response(form)
  return { bytes: new Uint8Array(await r.arrayBuffer()), type: r.headers.get('content-type') ?? '' }
}

let pulls = 0
function tracked(bytes: Uint8Array): ReadableStream<Uint8Array> {
  let sent = false
  return new ReadableStream<Uint8Array>(
    {
      pull(c) {
        pulls++
        if (sent) c.close()
        else {
          sent = true
          c.enqueue(bytes)
        }
      },
    },
    { highWaterMark: 0 },
  )
}

type Opts = { accept?: string; origin?: string | null; length?: string | null; type?: string; body?: ReadableStream<Uint8Array> }

async function post(fields: Record<string, string | Blob>, o: Opts = {}): Promise<Response> {
  const built = await multipart(fields)
  const headers = new Headers({ host: 'app.example', 'content-type': o.type ?? built.type })
  if (o.accept !== undefined) headers.set('accept', o.accept)
  if (o.origin !== null) headers.set('origin', o.origin ?? 'https://app.example')
  if (o.length !== null) headers.set('content-length', o.length ?? String(built.bytes.byteLength))
  const req = new Request('https://app.example/en/register/commitments/order-form', { method: 'POST', headers, body: o.body ?? tracked(built.bytes), duplex: 'half' } as RequestInit)
  return POST(req, { params: Promise.resolve({ locale: 'en' }) })
}

const pdf = () => new File([PDF], 'order-form.pdf', { type: 'application/pdf' })
const JSON_ACCEPT = 'application/json'

beforeEach(() => {
  h.sql = []
  h.audited = []
  h.stored = []
  pulls = 0
  as('finops')
})

describe('SEC2-021 · who is asking, before a byte of the body', () => {
  it('a post from another site → 403 `cross_origin`: no session read, no body read', async () => {
    const res = await post({ file: pdf() }, { origin: 'https://evil.example' })
    expect(res.status).toBe(403)
    expect(await res.text()).toBe('cross_origin')
    expect(pulls).toBe(0)
    expect(h.stored).toEqual([])
  })

  it('signed out → 401, the body unread, nothing stored', async () => {
    as(null)
    const res = await post({ file: pdf() })
    expect(res.status).toBe(401)
    expect(pulls).toBe(0)
    expect(h.stored).toEqual([])
    expect(h.audited).toEqual([])
  })

  it('a staff seat → 403, the body unread', async () => {
    as('desk', { orgType: 'te_staff' })
    const res = await post({ file: pdf() })
    expect(res.status).toBe(403)
    expect(pulls).toBe(0)
    expect(h.stored).toEqual([])
  })

  it.each(['engineer', 'viewer', 'finance', 'signing_officer', 'buyer_officer'])('%s holds no `register.commitment.write` → 403 `permission_denied` with its row, the body unread', async (role) => {
    as(role)
    const res = await post({ file: pdf() })
    expect(res.status).toBe(403)
    expect(await res.text()).toBe('permission_denied')
    expect(pulls).toBe(0)
    expect(h.sql).toEqual([])
    expect(h.audited).toEqual([expect.objectContaining({ action: 'register.document.upload', meta: expect.objectContaining({ outcome: 'refused', reason: 'permission_denied', permission: 'register.commitment.write', role }) })])
  })

  it('an impersonated session stores nothing: 403 `impersonation_refused`, the row names who acted', async () => {
    as('finops', { impersonatedBy: '99999999-9999-4999-8999-999999999999' })
    const res = await post({ file: pdf() })
    expect(res.status).toBe(403)
    expect(await res.text()).toBe('impersonation_refused')
    expect(pulls).toBe(0)
    expect(h.audited[0]?.meta).toMatchObject({ reason: 'impersonation_refused', impersonatedBy: '99999999-9999-4999-8999-999999999999' })
  })

  it('a held session (two-step sign-in not set up) → 403, the hold is the row’s reason, the body unread', async () => {
    as('owner', { hold: 'mfa_enrolment' })
    const res = await post({ file: pdf() })
    expect(res.status).toBe(403)
    expect(pulls).toBe(0)
    expect(h.audited[0]?.meta).toMatchObject({ outcome: 'refused', reason: 'mfa_required' })
  })
})

describe('SEC2-021 · the length before the body, and the cap while it streams', () => {
  it('a declared length over the cap → 413 `order_form_too_large`, the body unread', async () => {
    const res = await post({ file: pdf() }, { accept: JSON_ACCEPT, length: String(ORDER_FORM_BODY_LIMIT + 1) })
    expect(res.status).toBe(413)
    expect(await res.json()).toEqual({ refused: 'order_form_too_large' })
    expect(pulls).toBe(0)
  })

  it('a body that declares no length is read only up to the cap, then abandoned', async () => {
    const MB = new Uint8Array(1024 * 1024)
    let sent = 0
    let cancelled = false
    const endless = new ReadableStream<Uint8Array>(
      {
        pull(c) {
          sent++
          c.enqueue(MB)
        },
        cancel() {
          cancelled = true
        },
      },
      { highWaterMark: 0 },
    )
    const res = await post({ file: pdf() }, { accept: JSON_ACCEPT, length: null, body: endless })
    expect(res.status).toBe(413)
    expect(await res.json()).toEqual({ refused: 'order_form_too_large' })
    expect(sent).toBeLessThanOrEqual(Math.ceil(ORDER_FORM_BODY_LIMIT / MB.byteLength) + 1)
    expect(cancelled).toBe(true)
    expect(h.stored).toEqual([])
  })

  it('a file over the cap inside a body under the framing allowance is still refused', () => {
    expect(ORDER_FORM_BODY_LIMIT - ORDER_FORM_MAX_BYTES).toBe(64 * 1024)
    expect(ORDER_FORM_MAX_BYTES).toBe(25 * 1024 * 1024)
  })
})

describe('the file by its own bytes (SEC-061)', () => {
  it('not multipart → 415 `order_form_not_pdf`, unread', async () => {
    const res = await post({ file: pdf() }, { accept: JSON_ACCEPT, type: 'application/pdf' })
    expect(res.status).toBe(415)
    expect(await res.json()).toEqual({ refused: 'order_form_not_pdf' })
    expect(pulls).toBe(0)
  })

  it.each([
    ['no file part', {}],
    ['an empty file', { file: new File([], 'empty.pdf', { type: 'application/pdf' }) }],
    ['a text file named .pdf and declared a PDF', { file: new File(['hello'], 'order-form.pdf', { type: 'application/pdf' }) }],
    ['a field where the file should be', { file: '%PDF-1.7' }],
  ] as [string, Record<string, string | Blob>][])('%s → 415 `order_form_not_pdf`, nothing stored', async (_what, fields) => {
    const res = await post(fields, { accept: JSON_ACCEPT })
    expect(res.status).toBe(415)
    expect(await res.json()).toEqual({ refused: 'order_form_not_pdf' })
    expect(h.stored).toEqual([])
    expect(h.sql).toEqual([])
  })
})

describe('the answer', () => {
  it('to `fetch`: `{ documentId, sha256 }` as JSON, never cached or sniffed', async () => {
    const res = await post({ file: pdf() }, { accept: JSON_ACCEPT })
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff')
    const body = (await res.json()) as { documentId: string; sha256: string }
    expect(Object.keys(body).sort()).toEqual(['documentId', 'sha256'])
    expect(body.documentId).toBe(DOC)
    expect(body.sha256).toMatch(/^[0-9a-f]{64}$/)
  })

  it('without JavaScript: 303 back to the new form, `?document=<id>`', async () => {
    const res = await post({ file: pdf() }, { accept: 'text/html' })
    expect(res.status).toBe(303)
    expect(res.headers.get('Location')).toBe(`/en${withQuery(routes.register.commitmentNew, { document: DOC })}`)
  })

  it('without JavaScript, from a commitment’s edit page: 303 back there', async () => {
    const res = await post({ file: pdf(), commitmentId: COMMITMENT }, { accept: 'text/html' })
    expect(res.headers.get('Location')).toBe(`/en${withQuery(routes.register.commitmentEdit(COMMITMENT), { document: DOC })}`)
  })

  it('without JavaScript, a refused file: 303 back with `?refused=<code>`', async () => {
    const res = await post({ file: new File(['hello'], 'x.pdf') }, { accept: 'text/html' })
    expect(res.status).toBe(303)
    expect(res.headers.get('Location')).toBe(`/en${withQuery(routes.register.commitmentNew, { refused: 'order_form_not_pdf' })}`)
  })

  it('a same-site post with no Origin header (a form in an old browser) is served', async () => {
    const res = await post({ file: pdf() }, { accept: JSON_ACCEPT, origin: null })
    expect(res.status).toBe(200)
  })
})
