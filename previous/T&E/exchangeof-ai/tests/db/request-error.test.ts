/* ERR state → a real ops.audit_event id (product.md §0 "ERR"; COMMON.md §9; ADR-05).

   The defect: app/[locale]/error.tsx showed Next's `error.digest`, which nothing on our side
   recorded — the reference a person quoted matched no row anywhere. This pins the chain from a
   thrown render error to the id the boundary shows:

     onRequestError(err with digest) → recordRequestError → one platform-chain audit row
       (detail.digest, the route template, no message, no concrete path)
     GET /api/errors/[digest] → requestErrorReferenceResponse → { reference: <that row's id> }
     <ErrorReference> → resolveErrorReference → { kind: 'audit_event', value: <that id> }

   The application modules read DATABASE_URL at import, so the clone's URLs are installed before
   they are imported (dynamic imports in beforeAll), as in tests/db/fee-visibility.test.ts. */
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { testDatabase } from '../helpers/db'
import { CLONE_PREFIX } from '../helpers/global-setup'

vi.mock('next/cache', () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }))

const LABEL = 'request_error'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

type Mod = {
  re: typeof import('@/lib/db/request-error')
  ui: typeof import('@/components/app/error-reference')
  log: typeof import('@/lib/log')
}
const lines: string[] = []
let m: Mod

const SECRET = 'sk-ant-api03-THISMUSTNEVERBESTORED0123456789'

function renderError(digest: string, message = `boom ${SECRET}`): Error & { digest: string } {
  const e = new TypeError(message) as TypeError & { digest: string }
  e.digest = digest
  return e
}

const REQUEST = { path: '/r/3f0c2a1e-capability-token?x=1', method: 'GET' }
const CONTEXT = { routerKind: 'App Router', routePath: '/r/[id]', routeType: 'render', renderSource: 'react-server-components' }

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  m = {
    re: await import('@/lib/db/request-error'),
    ui: await import('@/components/app/error-reference'),
    log: await import('@/lib/log'),
  }
  m.log.setLogSink((line) => lines.push(line))
})

describe('recordRequestError — one audit row per unhandled server error', () => {
  it('writes an app.request_error row on the platform chain carrying the digest', async () => {
    const id = await m.re.recordRequestError(renderError('1234567890'), REQUEST, CONTEXT)
    expect(id).toMatch(/^[0-9]+$/)
    const [row] = await db.migrator<{ tenant_id: string | null; actor_user_id: string | null; action: string; resource_type: string; resource_id: string; detail: Record<string, unknown> }[]>`
      SELECT tenant_id, actor_user_id, action, resource_type, resource_id, detail FROM ops.audit_event WHERE id = ${id}`
    expect(row.action).toBe('app.request_error')
    expect(row.tenant_id).toBeNull()
    expect(row.actor_user_id).toBeNull()
    expect(row.resource_type).toBe('route')
    expect(row.resource_id).toBe('/r/[id]')
    expect(row.detail).toEqual({
      digest: '1234567890',
      route_path: '/r/[id]',
      route_type: 'render',
      router_kind: 'App Router',
      render_source: 'react-server-components',
      method: 'GET',
      error_name: 'TypeError',
      // Fix round (SEC-070): the opaque reference a person quotes — never the row id.
      ref: expect.stringMatching(/^[0-9]{12}$/),
    })
  })

  it('never stores the message, a credential or the concrete (capability) path', async () => {
    const id = await m.re.recordRequestError(renderError('2222', `failed for ${SECRET}`), REQUEST, CONTEXT)
    const [row] = await db.migrator<{ t: string }[]>`SELECT row_to_json(e)::text AS t FROM ops.audit_event e WHERE id = ${id}`
    expect(row.t).not.toContain('sk-ant')
    expect(row.t).not.toContain('failed for')
    expect(row.t).not.toContain('capability-token')
  })

  it('the log line carries the audit id, the digest and the redacted stack — the way from the reference to the cause', async () => {
    lines.length = 0
    const id = await m.re.recordRequestError(renderError('3333', `bad ${SECRET}`), REQUEST, CONTEXT)
    expect(lines).toHaveLength(1)
    const line = JSON.parse(lines[0]) as { level: string; event: string; auditId: string; digest: string; error: { message: string; stack: string } }
    expect(line).toMatchObject({ level: 'error', event: 'app.request_error', auditId: id, digest: '3333' })
    expect(line.error.message).toBe('bad sk-ant-api03-[REDACTED]')
    expect(lines[0]).not.toContain('THISMUSTNEVER')
  })

  it('the row links into the platform chain (prev_hash = the hash before it; the head moves)', async () => {
    const rows = await db.migrator<{ tenant_id: string | null; actor_user_id: string | null; actor_role: string | null; action: string; resource_type: string | null; resource_id: string | null; ip: string | null; at: Date; detail: Record<string, string | number | boolean | null>; prev_hash: string; hash: string }[]>`
      SELECT tenant_id, actor_user_id, actor_role, action, resource_type, resource_id, ip::text AS ip, at, detail, prev_hash, hash
        FROM ops.audit_event WHERE tenant_id IS NULL ORDER BY id`
    const [head] = await db.migrator<{ last_hash: string }[]>`SELECT last_hash FROM ops.audit_chain_head WHERE chain_key = core.zero_uuid()`
    expect(head.last_hash).toBe(rows[rows.length - 1].hash)
    for (let i = 1; i < rows.length; i++) expect(rows[i].prev_hash).toBe(rows[i - 1].hash)
  })

  it('an error without a digest (a route handler) is still recorded, with digest null', async () => {
    const id = await m.re.recordRequestError(new Error('route'), { path: '/api/x', method: 'POST' }, { routerKind: 'App Router', routePath: '/api/x', routeType: 'route' })
    const [row] = await db.migrator<{ detail: Record<string, unknown> }[]>`SELECT detail FROM ops.audit_event WHERE id = ${id}`
    expect(row.detail.digest).toBeNull()
    expect(row.detail.route_type).toBe('route')
  })

  it('never throws, even for a thrown non-Error', async () => {
    await expect(m.re.recordRequestError('a string', REQUEST, {})).resolves.toMatch(/^[0-9]+$/)
  })
})

const refOf = async (id: string | null) => (await db.migrator<{ ref: string }[]>`SELECT detail->>'ref' AS ref FROM ops.audit_event WHERE id = ${id}`)[0].ref

describe('the boundary gets the opaque reference for its digest (SEC-070 fix round)', () => {
  it('the same digest again within ten minutes is the same row — one row, one reference', async () => {
    const first = await m.re.recordRequestError(renderError('555@E42'), REQUEST, CONTEXT)
    const second = await m.re.recordRequestError(renderError('555@E42'), REQUEST, CONTEXT)
    expect(second).toBe(first)
    expect(await db.migrator`SELECT 1 FROM ops.audit_event WHERE action = 'app.request_error' AND detail->>'digest' = '555@E42'`).toHaveLength(1)
    const ref = await m.re.requestErrorReference('555@E42', { attempts: 1 })
    expect(ref).toBe(await refOf(first))
    expect(ref).not.toBe(first)
  })

  it('a flood past the bucket is logged, not chained', async () => {
    const [{ n: before }] = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.audit_event WHERE action = 'app.request_error'`
    const ids: (string | null)[] = []
    for (let i = 0; i < m.re.RECORD_LIMIT + 5; i++) ids.push(await m.re.recordRequestError(renderError(`flood-${i}`), REQUEST, CONTEXT))
    const [{ n: after }] = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.audit_event WHERE action = 'app.request_error'`
    expect(after - before).toBeLessThanOrEqual(m.re.RECORD_LIMIT)
    expect(ids.filter((x) => x === null).length).toBeGreaterThan(0)
    // The next window takes rows again.
    await db.migrator`DELETE FROM ops.rate_limit_bucket WHERE bucket_key = 'app.request_error:record'`
  })

  it('an unknown digest resolves to null after the wait; a malformed one is refused without a query', async () => {
    expect(await m.re.requestErrorReference('999999999', { attempts: 2, intervalMs: 10 })).toBeNull()
    expect(await m.re.requestErrorReference("1' or '1'='1", { attempts: 1 })).toBeNull()
    expect(m.re.isRequestDigest('1234@E1')).toBe(true)
    expect(m.re.isRequestDigest('')).toBe(false)
    expect(m.re.isRequestDigest('a b')).toBe(false)
  })

  it('waits for an INSERT that lands after the lookup starts (3 × 200 ms at most)', async () => {
    const pending = m.re.requestErrorReference('7777')
    const id = await m.re.recordRequestError(renderError('7777'), REQUEST, CONTEXT)
    expect(await pending).toBe(await refOf(id))
    // Asking for more waiting than that is not granted.
    const t0 = performance.now()
    expect(await m.re.requestErrorReference('never-recorded', { attempts: 50, intervalMs: 1000 })).toBeNull()
    expect(performance.now() - t0).toBeLessThan(1500)
  })

  it('the route body: { reference } with no-store; 400 on a malformed digest; 429 past the per-network meter', async () => {
    const id = await m.re.recordRequestError(renderError('8888'), REQUEST, CONTEXT)
    const ok = await m.re.requestErrorReferenceResponse('8888', '198.51.100.7')
    expect(ok.status).toBe(200)
    expect(ok.headers.get('cache-control')).toBe('no-store')
    expect(await ok.json()).toEqual({ reference: await refOf(id) })
    const bad = await m.re.requestErrorReferenceResponse('../../etc')
    expect(bad.status).toBe(400)
    let last = 200
    for (let i = 0; i < m.re.LOOKUP_LIMIT + 1; i++) last = (await m.re.requestErrorReferenceResponse('8888', '203.0.113.9')).status
    expect(last).toBe(429)
    // Another network is unaffected.
    expect((await m.re.requestErrorReferenceResponse('8888', '192.0.2.1')).status).toBe(200)
  })

  it('<ErrorReference> resolves the digest to the audit id through the route, and falls back to the digest', async () => {
    const id = await m.re.recordRequestError(renderError('4444'), REQUEST, CONTEXT)
    const urls: string[] = []
    const viaRoute = async (url: string) => {
      urls.push(url)
      const digest = decodeURIComponent(url.split('/').pop() as string)
      return m.re.requestErrorReferenceResponse(digest)
    }
    expect(await m.ui.resolveErrorReference('4444', viaRoute)).toEqual({ kind: 'audit_event', value: await refOf(id) })
    expect(urls).toEqual(['/api/errors/4444'])
    expect(await m.ui.resolveErrorReference('4445', async () => Response.json({ reference: null }))).toEqual({ kind: 'digest', value: '4445' })
    expect(await m.ui.resolveErrorReference('4446', async () => { throw new Error('offline') })).toEqual({ kind: 'digest', value: '4446' })
    expect(await m.ui.resolveErrorReference('4447', async () => Response.json({ reference: '<script>' }))).toEqual({ kind: 'digest', value: '4447' })
  })
})
