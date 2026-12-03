/* ERR state → an ops.audit_event row (product.md §0 "ERR"; COMMON.md §9; ADR-05).

   The ERR boundary (app/[locale]/error.tsx) used to show Next's `error.digest` — a string hash
   of the message and stack that nothing on our side recorded, so a person quoting it gave ops
   nothing to look up. Every unhandled server error now writes one audit row on the platform
   chain, and the boundary shows that row's id.

   How the two meet. `ops.audit_event.id` is an identity column: the id exists only after the
   INSERT, and Next calls `instrumentation.onRequestError` asynchronously, after the digest has
   already been serialised to the client (next/dist/server/app-render/create-error-handler.js
   sets `err.digest` and returns it; the instrumentation hook is awaited behind a module
   promise). The digest is therefore the one value both sides hold. The hook stores it in
   `detail.digest`; the boundary asks `GET /api/errors/[digest]` for the newest row carrying
   it (`requestErrorReference`), and the handler waits briefly for the INSERT to land.

   What goes into `detail` (writeAudit's rule: identifiers, never values): the digest, the
   route TEMPLATE (`/[locale]/market/listings/[id]`, never the concrete path — `/r/[id]` is a
   capability link), the method, the router/route/render kind, and the error's class name.
   Never the message: an error message can carry a pasted value. The message and stack go to
   the log line instead, through lib/log.ts's redaction, keyed by the same digest and audit id,
   which is how an operator gets from the reference a person quotes to the stack.

   The platform chain (tenant_id NULL, actor NULL): resolving the session inside the error hook
   would put a second database round trip, and a second way to fail, on a path that exists
   because something already failed. */
import { randomInt } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { writeAudit } from '@/lib/queries/auth/audit'
import { takeToken } from '@/lib/queries/auth/rate-limit'
import { withStaff } from '@/lib/db/withSession'
import { coarsenIp } from '@/lib/auth/client-ip'
import { log } from '@/lib/log'

export const REQUEST_ERROR_ACTION = 'app.request_error'

/* SECURITY-R1 SEC-070, fix round (verifier 3 #6). The hook wrote one platform-chain row for EVERY
   unhandled error — and errors can be caused without signing in — with no dedupe and no limit:
   unbounded growth of a chain retention never purges, contention on the platform chain head
   that every sign-in also locks, and false "head" breaks for the nightly verify. The lookup held
   each request ~1.8 s over eight transactions, was not rate-limited, and answered the GLOBAL
   bigint `audit_event.id` — a venue-wide activity counter for anyone who can make an error.
   Now:
     · one row per digest per DEDUPE_MINUTES (the same error seen again is the same row);
     · at most RECORD_LIMIT rows per RECORD_WINDOW_MINUTES across the venue (a token bucket);
       past it the error is still logged, with its stack, and simply not chained;
     · the reference a person quotes is an opaque random number stored in the row (`detail.ref`),
       never the row id;
     · the lookup polls 3 × 200 ms and is metered per coarse client network. */
export const DEDUPE_MINUTES = 10
export const RECORD_LIMIT = 60
export const RECORD_WINDOW_MINUTES = 1
export const LOOKUP_LIMIT = 30
export const LOOKUP_WINDOW_MINUTES = 1

/** An opaque reference: twelve random digits (the ERR boundary shows a digit string). */
export function newErrorReference(): string {
  return String(randomInt(100_000, 1_000_000)) + String(randomInt(0, 1_000_000)).padStart(6, '0')
}

/** Next's digest: a decimal string hash, optionally `@E<code>`. Anything else is refused
 *  before it reaches SQL. */
const DIGEST = /^[A-Za-z0-9@_-]{1,128}$/

export function isRequestDigest(v: unknown): v is string {
  return typeof v === 'string' && DIGEST.test(v)
}

/** The subset of Next's `RequestErrorContext` / request this module reads (structural, so the
 *  unit test needs no Next import). */
export type RequestErrorRequest = Readonly<{ path: string; method: string }>
export type RequestErrorContext = Readonly<{
  routerKind?: string
  routePath?: string
  routeType?: string
  renderSource?: string
}>

export type RequestErrorDetail = {
  digest: string | null
  route_path: string | null
  route_type: string | null
  router_kind: string | null
  render_source: string | null
  method: string | null
  error_name: string
}

function digestOf(error: unknown): string | null {
  const d = typeof error === 'object' && error !== null && 'digest' in error ? (error as { digest?: unknown }).digest : undefined
  return isRequestDigest(d) ? d : null
}

function nameOf(error: unknown): string {
  if (error instanceof Error) return /^[A-Za-z0-9_$]{1,64}$/.test(error.name) ? error.name : 'Error'
  return error === null ? 'null' : typeof error
}

function short(v: string | undefined, max = 200): string | null {
  return typeof v === 'string' && v.length > 0 ? v.slice(0, max) : null
}

/** Pure: the audit detail for one error. Carries no message, no concrete path, no header. */
export function requestErrorDetail(error: unknown, request: RequestErrorRequest, context: RequestErrorContext): RequestErrorDetail {
  return {
    digest: digestOf(error),
    route_path: short(context.routePath),
    route_type: short(context.routeType, 32),
    router_kind: short(context.routerKind, 32),
    render_source: short(context.renderSource, 64),
    method: short(request.method, 16),
    error_name: nameOf(error),
  }
}

/** `instrumentation.onRequestError`: one platform-chain audit row per unhandled server error,
 *  and one redacted log line carrying the stack, the digest and the row id. Never throws —
 *  Next logs a throwing hook as a second error. Returns the audit id (or null) for tests. */
export async function recordRequestError(error: unknown, request: RequestErrorRequest, context: RequestErrorContext): Promise<string | null> {
  try {
    const detail = requestErrorDetail(error, request, context)
    // The same digest recorded a moment ago is the same error: one row, one reference.
    if (detail.digest) {
      const seen = await recentRow(detail.digest, DEDUPE_MINUTES)
      if (seen) {
        log.error(REQUEST_ERROR_ACTION, { auditId: seen.id, digest: detail.digest, routePath: detail.route_path, routeType: detail.route_type, repeated: true, error })
        return seen.id
      }
    }
    // A flood of errors is logged, not chained.
    const verdict = await takeToken('app.request_error:record', RECORD_LIMIT, RECORD_WINDOW_MINUTES)
    if (!verdict.allowed) {
      log.error(REQUEST_ERROR_ACTION, { auditId: null, digest: detail.digest, routePath: detail.route_path, routeType: detail.route_type, throttled: true, error })
      return null
    }
    const ref = newErrorReference()
    const auditId = await writeAudit({
      tenantId: null,
      actorUserId: null,
      action: REQUEST_ERROR_ACTION,
      resource: detail.route_path ? `route:${detail.route_path}` : 'route',
      meta: { ...detail, ref },
    })
    log.error(REQUEST_ERROR_ACTION, { auditId, ref, digest: detail.digest, routePath: detail.route_path, routeType: detail.route_type, error })
    return auditId
  } catch (e) {
    log.error('app.request_error.unrecorded', { error: e })
    return null
  }
}

/** The newest `app.request_error` row for `digest` within `minutes`: its id and its reference. */
async function recentRow(digest: string, minutes: number): Promise<{ id: string; ref: string | null } | null> {
  return withStaff({ userId: null, role: null }, async (tx) => {
    const res = (await tx.execute(sql`
      select id::text as id, detail->>'ref' as ref from ops.audit_event
       where action = ${REQUEST_ERROR_ACTION} and tenant_id is null
         and detail->>'digest' = ${digest}
         and at > ops.now() - make_interval(mins => ${minutes})
       order by id desc limit 1`)) as unknown as { id: string; ref: string | null }[]
    return res[0] ?? null
  })
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** The opaque reference of the newest `app.request_error` row carrying `digest`, written within
 *  the last hour of the business clock — never the row id. Waits up to `attempts × intervalMs`
 *  (3 × 200 ms) for the hook's INSERT, which races the browser's first render of the boundary.
 *  Null when there is none (or the database is unreachable — the boundary then falls back to
 *  the digest). A row written before references existed answers null too, never its id. */
export async function requestErrorReference(digest: string, opts: { attempts?: number; intervalMs?: number } = {}): Promise<string | null> {
  if (!isRequestDigest(digest)) return null
  const attempts = Math.min(3, Math.max(1, opts.attempts ?? 3))
  const intervalMs = Math.min(200, Math.max(0, opts.intervalMs ?? 200))
  try {
    for (let i = 0; i < attempts; i++) {
      const found = await recentRow(digest, 60)
      if (found) return found.ref && /^[0-9]{1,19}$/.test(found.ref) ? found.ref : null
      if (i < attempts - 1) await sleep(intervalMs)
    }
    return null
  } catch (e) {
    log.warn('app.request_error.reference_unavailable', { digest, error: e })
    return null
  }
}

/** The body of `app/api/errors/[digest]/route.ts` GET. `{ reference }` is the row's opaque
 *  reference, or null; never cached. Metered per coarse client network (`/24`, `/48`); an
 *  unknown address shares one bucket, which only ever limits the lookups, never the errors. */
export async function requestErrorReferenceResponse(digest: string, ip: string | null = null): Promise<Response> {
  const headers = { 'cache-control': 'no-store' }
  if (!isRequestDigest(digest)) return Response.json({ reference: null }, { status: 400, headers })
  const verdict = await takeToken(`app.request_error:lookup:${coarsenIp(ip) ?? 'unknown'}`, LOOKUP_LIMIT, LOOKUP_WINDOW_MINUTES)
  if (!verdict.allowed) {
    return Response.json({ reference: null }, { status: 429, headers: { ...headers, 'retry-after': String(LOOKUP_WINDOW_MINUTES * 60) } })
  }
  return Response.json({ reference: await requestErrorReference(digest) }, { headers })
}
