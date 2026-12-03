/* The usage CSV upload is a route handler (Round 4 · Part 2, debt #56; SECURITY-R2 SEC2-021) — and
   with it, Next's two body limits are back to 2 MB.

   The handler is lib/actions/register/csv-handler.ts `POST`, mounted by
   `app/[locale]/(customer)/register/usage-csv/route.ts`. With the real permission matrix, the real
   CSV adapters and checks 1–10, and a body that records the moment it is read:

     1. the gate first — a cross-site post (403), a signed-out post (401), a staff seat (403), a
        seat without `register.source.connect` (403 with its audit row), an impersonated session
        and a held one are all answered before the body is touched, and none stores anything;
     2. the length before the body — a declared length over the cap is 413 unread; a body that
        declares none is read only up to the cap, then abandoned (413); not multipart is 415;
     3. the file — no file, an empty file or a field where the file should be is 415, an
        adapter that is not one of ours is a rejected field, never a guess;
     4. the answer — the RegisterState the form draws, to a `fetch` that accepts JSON (the stored
        file's fingerprint and the ten checks, one REQUIRED `register.csv.validate` row); a 303
        back to the upload sheet (`?csvFile=` with the choices, `?csvRefused=`, `?csvInvalid=`)
        for a post made without JavaScript; never cached, never sniffed; a validation the chain
        cannot record is 503;
     5. the load step names the stored file by fingerprint and carries none (csv.ts Input);
     6. the perimeter around it — next.config.ts's two limits are '2mb' (the same 2 MB the
        signed-out cap weighs), proxy.ts's matcher skips the two upload handlers (the proxy's
        2 MB buffer would cut their bodies short), and the PDF routes trace the files render.ts
        reads at run time (L-REPORT's hand-off). */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { settingsHref } from '@/lib/settings/sections'
import { routes, withQuery } from '@/lib/routes'

const TENANT = '22222222-2222-4222-8222-222222222222'
const USER = '11111111-1111-4111-8111-111111111111'
const CSV = readFileSync(join(process.cwd(), 'adapters', 'fixtures', 'csv', 'passthrough', 'sample.csv'))

const h = vi.hoisted(() => ({
  session: null as Record<string, unknown> | null,
  audited: [] as { action: string; resource?: string; meta?: Record<string, unknown>; required?: boolean }[],
  stored: [] as { key: string; mime: string }[],
  auditDown: false,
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
    throw new Error('tests/actions: no database in this suite')
  },
  authSql: () => {
    throw new Error('tests/actions: no database in this suite')
  },
  migratorSql: () => {
    throw new Error('tests/actions: no database in this suite')
  },
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))
vi.mock('@/lib/auth/session', () => ({
  NotSignedIn,
  NotPermitted,
  getSession: async () => h.session,
  requireSession: async () => h.session,
  activeTenant: (s: { organizationId: string | null; orgType: string | null; role: string | null; kybTier: string; userId: string; grants: string[] }) =>
    s.organizationId && s.orgType && s.role
      ? { tenantId: s.organizationId, orgType: s.orgType, dbRole: 'app_tenant', role: s.role, kybTier: s.kybTier, userId: s.userId, grants: s.grants, accountKind: 'company', activeMembers: 2 }
      : null,
}))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; resource?: string; meta?: Record<string, unknown>; required?: boolean }) => {
    if (h.auditDown && i.required) throw Object.assign(new Error('audit down'), { code: 'audit_unavailable' })
    h.audited.push(i)
    return 'audit-1'
  },
}))
// The ingest context (price points) is a database read; check 8 is not under test here.
vi.mock('@/lib/actions/register/ingest', () => ({
  loadIngestContext: async () => ({ resolvableModels: new Set<string>() }),
  loadIngestRun: async () => {
    throw new Error('the validate step never loads')
  },
}))
vi.mock('@/lib/queries/register/sql', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/queries/register/sql')>()),
  asRegisterTenant: async (_c: unknown, fn: (t: unknown) => Promise<unknown>) => fn({}),
}))
/* next-intl's navigation reaches into next/navigation, which is not loadable outside Next; with
   `localePrefix: 'always'` (i18n/routing.ts) its `getPathname` is the locale before the path. */
vi.mock('@/i18n/navigation', () => ({ getPathname: ({ locale, href }: { locale: string; href: string }) => `/${locale}${href}` }))
vi.mock('@/adapters', async () => {
  const { CSV_ADAPTERS } = await import('@/adapters/csv')
  return {
    adapters: async () => ({
      csv: CSV_ADAPTERS,
      blobs: {
        put: async (key: string, bytes: Uint8Array, mime: string) => {
          h.stored.push({ key, mime })
          const { createHash } = await import('node:crypto')
          const sha256 = createHash('sha256').update(bytes).digest('hex')
          return { storageKey: `${key}/${sha256}`, sha256, byteSize: bytes.byteLength }
        },
      },
    }),
  }
})
/* proxy.ts imports next-intl's middleware, whose ESM build imports `next/server` bare; only the
   matcher is under test here. */
vi.mock('next-intl/middleware', () => ({ default: () => () => new Response(null, { status: 200 }) }))

const { POST, USAGE_CSV_BODY_LIMIT, USAGE_CSV_MAX_BYTES, MULTIPART_ALLOWANCE } = await import('@/lib/actions/register/csv-handler')

function as(role: string | null, over: Record<string, unknown> = {}) {
  h.session =
    role === null
      ? null
      : {
          sessionId: 's1', userId: USER, name: 'Ayşe Demir', email: 'ayse@demir.example', status: 'active', locale: 'en',
          organizationId: TENANT, organizationName: 'Demir Yazılım', role, orgType: 'customer', kybTier: 'T2', grants: [],
          accountKind: 'company', activeMembers: 2, memberships: [], impersonatedBy: null, hold: null, ip: '203.0.113.9', ...over,
        }
}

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

type Opts = { accept?: string; origin?: string | null; length?: string | null; type?: string; body?: ReadableStream<Uint8Array>; locale?: string }

async function post(fields: Record<string, string | Blob>, o: Opts = {}): Promise<Response> {
  const built = await multipart(fields)
  const headers = new Headers({ host: 'app.example', 'content-type': o.type ?? built.type })
  if (o.accept !== undefined) headers.set('accept', o.accept)
  if (o.origin !== null) headers.set('origin', o.origin ?? 'https://app.example')
  if (o.length !== null) headers.set('content-length', o.length ?? String(built.bytes.byteLength))
  const req = new Request('https://app.example/en/register/usage-csv', { method: 'POST', headers, body: o.body ?? tracked(built.bytes), duplex: 'half' } as RequestInit)
  return POST(req, { params: Promise.resolve({ locale: o.locale ?? 'en' }) })
}

const csvFile = () => new File([CSV], 'usage.csv', { type: 'text/csv' })
const upload = (over: Record<string, string | Blob> = {}) => ({ adapter: 'passthrough', file: csvFile(), statedTotal: '', statedCurrency: 'USD', ...over })
const JSON_ACCEPT = 'application/json'
const sheet = (q: Record<string, string | undefined>) => `/en${withQuery(settingsHref('connections', { sheet: 'upload' }), q)}`

beforeEach(() => {
  h.audited = []
  h.stored = []
  h.auditDown = false
  pulls = 0
  as('admin')
})

describe('#56 · who is asking, before a byte of the body', () => {
  it('a post from another site → 403 `cross_origin`: no session read, no body read', async () => {
    const res = await post(upload(), { origin: 'https://evil.example' })
    expect(res.status).toBe(403)
    expect(await res.text()).toBe('cross_origin')
    expect(pulls).toBe(0)
    expect(h.stored).toEqual([])
  })

  it('signed out → 401, the body unread, nothing stored, no row', async () => {
    as(null)
    const res = await post(upload())
    expect(res.status).toBe(401)
    expect(pulls).toBe(0)
    expect(h.stored).toEqual([])
    expect(h.audited).toEqual([])
  })

  it('a staff seat → 403, the body unread', async () => {
    as('desk', { orgType: 'te_staff' })
    const res = await post(upload())
    expect(res.status).toBe(403)
    expect(pulls).toBe(0)
    expect(h.stored).toEqual([])
  })

  it.each(['finops', 'finance', 'engineer', 'viewer', 'signing_officer', 'buyer_officer'])('%s holds no `register.source.connect` → 403 `permission_denied` with its row, the body unread', async (role) => {
    as(role)
    const res = await post(upload())
    expect(res.status).toBe(403)
    expect(await res.text()).toBe('permission_denied')
    expect(pulls).toBe(0)
    expect(h.stored).toEqual([])
    expect(h.audited).toEqual([
      expect.objectContaining({ action: 'register.csv.validate', meta: expect.objectContaining({ outcome: 'refused', reason: 'permission_denied', permission: 'register.source.connect', role }) }),
    ])
  })

  it('an impersonated session stores nothing: 403 `impersonation_refused`, the row names who acted', async () => {
    as('admin', { impersonatedBy: '99999999-9999-4999-8999-999999999999' })
    const res = await post(upload())
    expect(res.status).toBe(403)
    expect(await res.text()).toBe('impersonation_refused')
    expect(pulls).toBe(0)
    expect(h.audited[0]?.meta).toMatchObject({ reason: 'impersonation_refused', impersonatedBy: '99999999-9999-4999-8999-999999999999' })
  })

  it('a held session (two-step sign-in not set up) → 403, the body unread', async () => {
    as('owner', { hold: 'mfa_enrolment' })
    const res = await post(upload())
    expect(res.status).toBe(403)
    expect(pulls).toBe(0)
    expect(h.audited[0]?.meta).toMatchObject({ outcome: 'refused', reason: 'mfa_required' })
  })
})

describe('#56 · the length before the body, and the cap while it streams', () => {
  it('the caps: 20 MB of file, 64 KiB of framing', () => {
    expect(USAGE_CSV_MAX_BYTES).toBe(20 * 1024 * 1024)
    expect(MULTIPART_ALLOWANCE).toBe(64 * 1024)
    expect(USAGE_CSV_BODY_LIMIT).toBe(USAGE_CSV_MAX_BYTES + MULTIPART_ALLOWANCE)
  })

  it('a declared length over the cap → 413 `csv_unreadable`, the body unread', async () => {
    const res = await post(upload(), { accept: JSON_ACCEPT, length: String(USAGE_CSV_BODY_LIMIT + 1) })
    expect(res.status).toBe(413)
    expect(await res.json()).toEqual({ status: 'refused', code: 'csv_unreadable', detail: 'file too large' })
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
    const res = await post(upload(), { accept: JSON_ACCEPT, length: null, body: endless })
    expect(res.status).toBe(413)
    expect(sent).toBeLessThanOrEqual(Math.ceil(USAGE_CSV_BODY_LIMIT / MB.byteLength) + 1)
    expect(cancelled).toBe(true)
    expect(h.stored).toEqual([])
  })

  it('a chunked body counts as undeclared, whatever its length says: still capped, never trusted', async () => {
    const built = await multipart(upload())
    const headers = new Headers({ host: 'app.example', origin: 'https://app.example', 'content-type': built.type, 'content-length': '10', 'transfer-encoding': 'chunked', accept: JSON_ACCEPT })
    const req = new Request('https://app.example/en/register/usage-csv', { method: 'POST', headers, body: tracked(built.bytes), duplex: 'half' } as RequestInit)
    const res = await POST(req, { params: Promise.resolve({ locale: 'en' }) })
    expect(res.status).toBe(200)
  })

  it('not multipart → 415 `csv_unreadable`, unread', async () => {
    const res = await post(upload(), { accept: JSON_ACCEPT, type: 'text/csv' })
    expect(res.status).toBe(415)
    expect(await res.json()).toMatchObject({ status: 'refused', code: 'csv_unreadable' })
    expect(pulls).toBe(0)
  })
})

describe('#56 · the file and the choices', () => {
  it.each([
    ['no file part', { file: undefined }],
    ['an empty file', { file: new File([], 'empty.csv', { type: 'text/csv' }) }],
    ['a field where the file should be', { file: 'occurred_on,provider' }],
  ] as [string, Record<string, string | Blob | undefined>][])('%s → 415 `csv_unreadable`, nothing stored', async (_what, over) => {
    const fields = Object.fromEntries(Object.entries(upload(over as Record<string, string | Blob>)).filter(([, v]) => v !== undefined)) as Record<string, string | Blob>
    const res = await post(fields, { accept: JSON_ACCEPT })
    expect(res.status).toBe(415)
    expect(await res.json()).toMatchObject({ status: 'refused', code: 'csv_unreadable' })
    expect(h.stored).toEqual([])
  })

  it('an adapter that is not ours is a rejected field — never sniffed, never stored', async () => {
    const res = await post(upload({ adapter: 'guess' }), { accept: JSON_ACCEPT })
    expect(res.status).toBe(422)
    expect(await res.json()).toMatchObject({ status: 'invalid', fields: { adapter: expect.any(String) } })
    expect(h.stored).toEqual([])
  })

  it('a stated total that is not a number is a rejected field', async () => {
    const res = await post(upload({ statedTotal: 'about 800' }), { accept: JSON_ACCEPT })
    expect(res.status).toBe(422)
    expect(await res.json()).toMatchObject({ status: 'invalid', fields: { statedTotal: expect.any(String) } })
  })
})

describe('#56 · the answer', () => {
  it('to `fetch`: the RegisterState the form draws — stored by its fingerprint, the ten checks, nothing loaded', async () => {
    const res = await post(upload(), { accept: JSON_ACCEPT })
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff')
    const state = (await res.json()) as { status: string; code: string; ref: string; detail: string }
    expect(state).toMatchObject({ status: 'ok', code: 'csv_validated' })
    expect(state.ref).toMatch(/^[0-9a-f]{64}$/)
    const result = JSON.parse(state.detail) as { step: string; adapter: string; storageKey: string; sha256: string; rowsIn: number; checks: { n: number }[] }
    expect(result).toMatchObject({ step: 'validate', adapter: 'passthrough', sha256: state.ref, storageKey: `tenant/${TENANT}/usage-csv/${state.ref}` })
    expect(result.rowsIn).toBeGreaterThan(0)
    expect(result.checks.map((c) => c.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(h.stored).toEqual([{ key: `tenant/${TENANT}/usage-csv`, mime: 'text/csv' }])
    expect(h.audited).toEqual([
      expect.objectContaining({ action: 'register.csv.validate', resource: `blob:${state.ref}`, required: true, meta: expect.objectContaining({ outcome: 'ok', adapter: 'passthrough', rows: result.rowsIn }) }),
    ])
  })

  it('without JavaScript: 303 back to the upload sheet, naming the stored file and the choices', async () => {
    const res = await post(upload({ statedTotal: '884.04', statedCurrency: 'TRY' }), { accept: 'text/html', locale: 'en' })
    expect(res.status).toBe(303)
    const location = res.headers.get('Location') ?? ''
    const sha = new URLSearchParams(location.split('?')[1]).get('csvFile') ?? ''
    expect(sha).toMatch(/^[0-9a-f]{64}$/)
    expect(location).toBe(sheet({ csvFile: sha, csvAdapter: 'passthrough', csvTotal: '884.04', csvCurrency: 'TRY' }))
  })

  it('without JavaScript, a refused file: 303 back with `?csvRefused=<code>`', async () => {
    const res = await post(upload({ file: new File([], 'empty.csv') }), { accept: 'text/html' })
    expect(res.status).toBe(303)
    expect(res.headers.get('Location')).toBe(sheet({ csvRefused: 'csv_unreadable' }))
  })

  it('without JavaScript, a rejected field: 303 back with `?csvInvalid=<field>`', async () => {
    const res = await post(upload({ adapter: 'guess' }), { accept: 'text/html' })
    expect(res.headers.get('Location')).toBe(sheet({ csvInvalid: 'adapter' }))
  })

  it('in Turkish, back to the Turkish sheet', async () => {
    const res = await post(upload({ adapter: 'guess' }), { accept: 'text/html', locale: 'tr' })
    expect(res.headers.get('Location')).toMatch(/^\/tr\/settings\?/)
  })

  it('a validation the audit chain cannot record hands back nothing: 503', async () => {
    h.auditDown = true
    const res = await post(upload(), { accept: JSON_ACCEPT })
    expect(res.status).toBe(503)
    expect(await res.text()).toBe('audit_unavailable')
  })

  it('a same-site post with no Origin header (a form in an old browser) is served', async () => {
    const res = await post(upload(), { accept: JSON_ACCEPT, origin: null })
    expect(res.status).toBe(200)
  })
})

describe('#56 · the route, the load step and the action register', () => {
  it('the route file only mounts the handler, on the Node runtime', () => {
    const src = readFileSync(join(process.cwd(), 'app', '[locale]', '(customer)', 'register', 'usage-csv', 'route.ts'), 'utf8')
    expect(src).toMatch(/export \{ POST \} from '@\/lib\/actions\/register\/csv-handler'/)
    expect(src).toMatch(/export const runtime = 'nodejs'/)
    expect(routes.register.usageCsv()).toBe('/register/usage-csv')
  })

  it('the load step carries no file: csvAction reads none, and names the stored file by key or fingerprint', () => {
    const src = readFileSync(join(process.cwd(), 'lib', 'actions', 'register', 'csv.ts'), 'utf8')
    expect(src).not.toMatch(/form\.get\('file'\)/)
    expect(src).not.toMatch(/blobs\.put\(/)
    expect(src).toMatch(/step: z\.literal\('load'\)/)
    expect(src).toMatch(/sha256: z\.string\(\)\.regex\(SHA256_HEX\)/)
  })

  it('the form posts the file to the handler, never to a Server Action', () => {
    const src = readFileSync(join(process.cwd(), 'components', 'register', 'csv-form.tsx'), 'utf8')
    expect(src).toMatch(/routes\.register\.usageCsv\(\)/)
    expect(src).toMatch(/method="post" action=\{handler\} encType="multipart\/form-data"/)
    // The Server Action's form has no file input and is not multipart.
    const load = src.slice(src.indexOf('<RegisterForm action={csvAction}'))
    expect(load).not.toMatch(/type="file"/)
    expect(load.split('</RegisterForm>')[0]).not.toMatch(/encType/)
  })
})

describe('#56 · Next’s two body limits are 2 MB, and the upload handlers are outside the proxy', () => {
  let nextConfig: { experimental?: { serverActions?: { bodySizeLimit?: unknown }; proxyClientMaxBodySize?: unknown }; outputFileTracingIncludes?: Record<string, string[]> }
  let config: typeof import('@/proxy')['config']
  let cap: typeof import('@/lib/http/action-body-cap')
  beforeAll(async () => {
    nextConfig = (await import('@/next.config')).default as typeof nextConfig
    config = (await import('@/proxy')).config
    cap = await import('@/lib/http/action-body-cap')
  })

  it("both limits are '2mb' — the same 2 MB the signed-out cap weighs", () => {
    expect(nextConfig.experimental?.serverActions?.bodySizeLimit).toBe('2mb')
    expect(nextConfig.experimental?.proxyClientMaxBodySize).toBe('2mb')
    expect(cap.ACTION_BODY_LIMIT).toBe('2mb')
    expect(cap.SIGNED_OUT_ACTION_BODY_LIMIT).toBe(2 * 1024 * 1024)
  })

  it('a Server Action that still reads a File reads it through the desk’s capped helper, and that cap fits under 2 MB with room for the form', () => {
    const walk = (dir: string): string[] =>
      readdirSync(join(process.cwd(), dir), { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : [],
      )
    const fileReaders = ['lib', 'app', 'components']
      .flatMap(walk)
      .filter((f) => /^\s*['"]use server['"]/m.test(readFileSync(join(process.cwd(), f), 'utf8')))
      .filter((f) => /instanceof File|uploadedFile\(|as File\b/.test(readFileSync(join(process.cwd(), f), 'utf8')))
    expect(fileReaders.length, 'the scan finds the desk’s document actions').toBeGreaterThan(0)
    for (const f of fileReaders) {
      const src = readFileSync(join(process.cwd(), f), 'utf8')
      expect(src, f).not.toMatch(/instanceof File|as File\b/)
      expect(src, f).toMatch(/storeDeskDocument/)
    }
    const guard = readFileSync(join(process.cwd(), 'lib', 'actions', 'desk', 'guard.ts'), 'utf8')
    const m = guard.match(/export const MAX_DESK_DOCUMENT_BYTES = ([\d\s*]+)\n/)
    expect(m, 'MAX_DESK_DOCUMENT_BYTES is a product of integers').not.toBeNull()
    const max = m![1]!.split('*').reduce((a, n) => a * Number(n.trim()), 1)
    expect(max + 64 * 1024).toBeLessThanOrEqual(cap.SIGNED_OUT_ACTION_BODY_LIMIT)
  })

  const MULTIPART = 'multipart/form-data; boundary=----x'
  const matches = (url: string, headers: Record<string, string> = {}) => unstable_doesMiddlewareMatch({ config, url, headers })

  it('the proxy never sees an upload handler, by any branch — its 2 MB buffer would cut the body short', () => {
    expect(cap.UPLOAD_HANDLER_PATHS).toEqual([routes.register.usageCsv(), routes.register.orderFormUpload()])
    for (const locale of ['en', 'tr']) {
      for (const path of cap.UPLOAD_HANDLER_PATHS) {
        const url = `/${locale}${path}`
        expect(matches(url), url).toBe(false)
        expect(matches(url, { 'content-type': MULTIPART }), url).toBe(false)
        expect(matches(url, { 'next-action': 'abc' }), url).toBe(false)
      }
    }
  })

  it('and only those two: the pages around them, a longer path and every other action-shaped post still meet the proxy', () => {
    for (const url of ['/en/register', '/en/register/reports', '/tr/register/commitments', '/en/register/commitments/new', '/en/register/usage-csv-x', '/en/register/usage-csv/more', '/en/settings']) {
      expect(matches(url), url).toBe(true)
    }
    expect(matches('/en/register/commitments/new', { 'content-type': MULTIPART })).toBe(true)
    expect(matches('/r/x', { 'content-type': MULTIPART })).toBe(true)
    expect(matches('/en/login', { 'next-action': 'abc' })).toBe(true)
  })

  it('the PDF routes trace the files lib/documents/render.ts reads with fs (L-REPORT’s hand-off, #19)', async () => {
    const includes = nextConfig.outputFileTracingIncludes ?? {}
    const { default: picomatch } = (await import('next/dist/compiled/picomatch' as string)) as { default: (g: string, o: object) => (s: string) => boolean }
    const { normalizeAppPath } = (await import('next/dist/shared/lib/router/utils/app-paths' as string)) as { normalizeAppPath: (p: string) => string }
    const pdfRoutes = ['app/api/r/[id]/pdf/route.ts', 'app/[locale]/(provider)/provider/briefing/pdf/route.ts']
    for (const file of pdfRoutes) {
      expect(existsSync(join(process.cwd(), file)), file).toBe(true)
      // The route as Next's build names it, matched the way collect-build-traces matches a key.
      const route = normalizeAppPath(file.replace(/^app/, '').replace(/\.ts$/, ''))
      const keys = Object.keys(includes).filter((g) => picomatch(g, { dot: true, contains: true })(route))
      expect(keys, route).toHaveLength(1)
      expect(includes[keys[0]!]).toEqual(['./public/fonts/pdf/**', './app/globals.css'])
    }
    // The globs name files that exist.
    expect(existsSync(join(process.cwd(), 'public', 'fonts', 'pdf'))).toBe(true)
    expect(existsSync(join(process.cwd(), 'app', 'globals.css'))).toBe(true)
    const render = readFileSync(join(process.cwd(), 'lib', 'documents', 'render.ts'), 'utf8')
    expect(render).toMatch(/'app', 'globals\.css'/)
    expect(render).toMatch(/fonts.*pdf|pdf.*fonts/)
  })
})
