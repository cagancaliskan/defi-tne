/* POST /[locale]/register/commitments/order-form — the Order Form, stored before the commitment
   that cites it (B1-S N-3; BUILD-SPEC-W3-7 V4; w3-register.md §4.4; SECURITY-R2 SEC2-021, the
   durable half of PR-01).

   WHY A HANDLER AND NOT AN ACTION. A Server Action's body is parsed by Next before any line of
   ours runs, under one global size limit — it was 26 MB so that this upload fitted, for every
   action on every page, the signed-out ones included (SEC-061, PR-01). A route handler reads its
   own body, so it can ask who is asking FIRST and read a byte only for a seat that may store a
   commitment. This and the usage CSV now post to handlers, so the global limit is 2 MB
   (`ACTION_BODY_LIMIT` in next.config.ts).

   The route file is a one-line re-export of `POST` (hand-off H-13, B1-I). Not "use server": a
   route handler, never an action. In this order:
     1. the origin (403 `cross_origin`): a browser's cross-site post is refused before the session
        is read — Next does the same for its own actions; the session cookie is SameSite=Lax too;
     2. a session (401), a customer organisation and `register.commitment.write` (403 — the hold,
        the permission or the impersonation, with the guards' own codes and one audit row) —
        BEFORE the body is touched;
     3. the declared length (413 `order_form_too_large`) and the body type (415
        `order_form_not_pdf` unless it is multipart) — still before a byte is read;
     4. the body, streamed and CAPPED: the read stops at ORDER_FORM_MAX_BYTES plus the multipart
        framing, whatever the length header claimed (413);
     5. one `file` part whose own first bytes say PDF (`sniffOrderForm`, SEC-061) — never the
        browser's declared type (415), and no larger than the cap (413);
     6. stored content-addressed (`tenant/<id>/order-forms/<sha256>`) and recorded as ONE
        `core.document` of kind `order_form` per organisation and hash — the same file uploaded
        twice is the same document — in the organisation's own tenant session;
     7. the REQUIRED `register.document.upload` row (an impersonated session never gets this far);
        a store the chain cannot record hands back no id (503);
     8. the answer: `{ documentId, sha256 }` as JSON to a `fetch` that accepts JSON, or a 303 back
        to the form it came from (`?document=<id>`) for a post made without JavaScript. A refused
        file goes back the same way with `?refused=<code>` (JSON: `{ refused }` and the status).

   `saveCommitmentAction` then names the document by id (lib/actions/register/commitment-core.ts
   `saveBasicsIn`): a document of this organisation's, of kind `order_form`, or `not_found`.

   A CHUNKED UPLOAD (Round 4 · Part 3 · Stage A, lane L7; ADR-0017 §3 decision 10). A file over Vercel's 4.5 MB request
   cap cannot arrive in one body, so with JavaScript the browser sends it first in 4 MiB parts to /api/uploads
   (components/app/chunked-upload.tsx, lib/uploads) and then posts THIS handler a small form whose `uploadId` names the
   session instead of a `file`. Step 5 then consumes that session — this person's, this purpose's, complete, once — and
   the concatenated bytes go through the same sniff, cap, store and row as a file posted whole. A session that cannot be
   used answers `{ refused: 'upload_<code>' }` with its status (JSON only: a post without JavaScript always carries the
   file itself). */
import { adapters } from '@/adapters'
import { sniffOrderForm } from '@/lib/actions/register/commitment-core'
import { assert, permissionRefusal } from '@/lib/auth/access'
import { handlerAuditMeta, type HandlerAuditDetail } from '@/lib/auth/handler-audit'
import { activeTenant, getSession, NotPermitted, type AppSession } from '@/lib/auth/session'
import { getPathname } from '@/i18n/navigation'
import { defaultLocale, locales, type Locale } from '@/i18n/routing'
import { log } from '@/lib/log'
import { writeAudit } from '@/lib/queries/auth/audit'
import { asRegisterTenant, one, raw } from '@/lib/queries/register/sql'
import { routes, withQuery } from '@/lib/routes'
import { isUploadId } from '@/lib/uploads/plan'
import { consumeUpload, refusalOf, UPLOAD_REFUSAL_STATUS } from '@/lib/uploads/sessions'

/** "PDF, up to 25 MB" (w3-register.md §4.4): one signed Order Form. */
export const ORDER_FORM_MAX_BYTES = 25 * 1024 * 1024

/** The multipart framing around the one file: boundaries, part headers and the small fields
 *  (the idempotency key, the locale, the commitment). Generous, and still a hard ceiling. */
export const MULTIPART_ALLOWANCE = 64 * 1024

/** The most this handler ever reads from one request body. */
export const ORDER_FORM_BODY_LIMIT = ORDER_FORM_MAX_BYTES + MULTIPART_ALLOWANCE

const PERMISSION = 'register.commitment.write' as const
const ACTION = 'register.document.upload'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const NO_STORE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }

/** The two refusals a file meets; each has its words in `register.refusals.*`. */
export type OrderFormRefusal = 'order_form_not_pdf' | 'order_form_too_large'

class BodyTooLarge extends Error {}

/** The body, read chunk by chunk and abandoned the moment it passes `limit`. */
async function readCapped(body: ReadableStream<Uint8Array> | null, limit: number): Promise<Uint8Array<ArrayBuffer>> {
  if (body === null) return new Uint8Array(0)
  const reader = body.getReader()
  const parts: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > limit) {
      await reader.cancel().catch(() => undefined)
      throw new BodyTooLarge()
    }
    parts.push(value)
  }
  const out = new Uint8Array(total)
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.byteLength
  }
  return out
}

/** The declared length, or null when there is none to trust (absent, not plain digits, or
 *  beside a chunked transfer — the lib/http/action-body-cap.ts rule). */
function declaredLength(req: Request): number | null {
  if (req.headers.get('transfer-encoding') !== null) return null
  const v = req.headers.get('content-length')?.trim() ?? ''
  return /^\d{1,15}$/.test(v) ? Number.parseInt(v, 10) : null
}

/** A browser's post from another site. A request with no `Origin` (a non-browser client, an old
 *  browser) carries no cross-site cookie either: SameSite=Lax keeps it signed out. */
function crossOrigin(req: Request): boolean {
  const origin = req.headers.get('origin')
  if (origin === null) return false
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host')
  if (!host) return true
  try {
    return new URL(origin).host !== host.split(',')[0]!.trim()
  } catch {
    return true
  }
}

/** `fetch` asks for JSON; a form posted without JavaScript asks for a page. */
function wantsJson(req: Request): boolean {
  return (req.headers.get('accept') ?? '').toLowerCase().includes('application/json')
}

/** The form a no-JavaScript post came from: a commitment's edit page, or the new one. */
function formPath(locale: Locale, commitmentId: string | null, query: Record<string, string>): string {
  const href = commitmentId ? withQuery(routes.register.commitmentEdit(commitmentId), query) : withQuery(routes.register.commitmentNew, query)
  return getPathname({ locale, href })
}

function json(status: number, body: Record<string, string>): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...NO_STORE, 'Content-Type': 'application/json; charset=utf-8' } })
}

function seeOther(location: string): Response {
  return new Response(null, { status: 303, headers: { ...NO_STORE, Location: location } })
}

/** A refused file: its status and code to `fetch`, or back to the form with `?refused=`. */
function refuseFile(req: Request, locale: Locale, commitmentId: string | null, code: OrderFormRefusal, status: 413 | 415): Response {
  return wantsJson(req) ? json(status, { refused: code }) : seeOther(formPath(locale, commitmentId, { refused: code }))
}

/** The one row an upload writes: its outcome, on the stored document when there is one. */
function writeRow(session: AppSession, resource: string | undefined, meta: HandlerAuditDetail, required = false): Promise<string | null> {
  return writeAudit({
    tenantId: session.organizationId,
    actorUserId: session.userId,
    actorRole: session.role,
    action: ACTION,
    resource,
    ip: session.ip,
    meta: handlerAuditMeta(session, meta),
    required,
  })
}

/** By code, not `instanceof` (`AuditUnavailable`): a test that replaces the audit module still
 *  reaches this branch. */
function isAuditUnavailable(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { code?: unknown }).code === 'audit_unavailable'
}

export async function POST(req: Request, { params }: { params: Promise<{ locale: string }> }): Promise<Response> {
  const { locale: asked } = await params
  const locale: Locale = (locales as readonly string[]).includes(asked) ? (asked as Locale) : defaultLocale

  // 1–2. Who is asking, before a byte of the body.
  if (crossOrigin(req)) return new Response('cross_origin', { status: 403, headers: NO_STORE })
  const session = await getSession()
  if (!session) return new Response('not_signed_in', { status: 401, headers: NO_STORE })
  const tenant = session.orgType === 'customer' ? activeTenant(session) : null
  if (!tenant) return new Response('permission_denied', { status: 403, headers: NO_STORE })
  try {
    assert(session, PERMISSION)
  } catch (e) {
    if (!(e instanceof NotPermitted)) throw e
    // The hold, the missing verb, or the impersonation — the guards' codes and their row.
    const r = permissionRefusal(session, e.code, PERMISSION)
    await writeRow(session, undefined, r.meta)
    return new Response(r.code, { status: 403, headers: NO_STORE })
  }

  // 3. What it says it is, still before reading it.
  const declared = declaredLength(req)
  if (declared !== null && declared > ORDER_FORM_BODY_LIMIT) return refuseFile(req, locale, null, 'order_form_too_large', 413)
  const type = req.headers.get('content-type') ?? ''
  if (!type.trim().toLowerCase().startsWith('multipart/form-data')) return refuseFile(req, locale, null, 'order_form_not_pdf', 415)

  // 4. The body, capped as it streams.
  let body: Uint8Array<ArrayBuffer>
  try {
    body = await readCapped(req.body, ORDER_FORM_BODY_LIMIT)
  } catch (e) {
    if (e instanceof BodyTooLarge) return refuseFile(req, locale, null, 'order_form_too_large', 413)
    throw e
  }
  let form: FormData
  try {
    form = await new Response(body, { headers: { 'Content-Type': type } }).formData()
  } catch {
    return refuseFile(req, locale, null, 'order_form_not_pdf', 415)
  }
  const back = form.get('commitmentId')
  const commitmentId = typeof back === 'string' && UUID.test(back) ? back : null

  // 5. One file — in this body, or assembled from the person's chunked upload — a PDF by its own bytes, under the cap.
  let bytes: Uint8Array
  const uploadId = form.get('uploadId')
  if (typeof uploadId === 'string' && uploadId !== '') {
    if (!isUploadId(uploadId)) return json(404, { refused: 'upload_not_found' })
    try {
      bytes = (await consumeUpload(tenant, uploadId, 'order_form')).bytes
    } catch (e) {
      const r = refusalOf(e)
      if (!r) throw e
      return json(UPLOAD_REFUSAL_STATUS[r.code], { refused: r.code })
    }
    if (bytes.byteLength > ORDER_FORM_MAX_BYTES) return refuseFile(req, locale, commitmentId, 'order_form_too_large', 413)
  } else {
    const file = form.get('file')
    if (file === null || typeof file === 'string' || file.size === 0) return refuseFile(req, locale, commitmentId, 'order_form_not_pdf', 415)
    if (file.size > ORDER_FORM_MAX_BYTES) return refuseFile(req, locale, commitmentId, 'order_form_too_large', 413)
    bytes = new Uint8Array(await file.arrayBuffer())
  }
  const mime = sniffOrderForm(bytes)
  if (mime === null) return refuseFile(req, locale, commitmentId, 'order_form_not_pdf', 415)

  // 6. Stored by its hash; one document per organisation and hash.
  const put = await (await adapters()).blobs.put(`tenant/${tenant.tenantId}/order-forms`, bytes, mime)
  const stored = await asRegisterTenant(tenant, async (tx) => {
    const found = await one<{ id: string }>(
      tx,
      raw`select id::text from core.document
           where tenant_id = core.current_tenant() and kind = 'order_form' and sha256 = ${put.sha256}
           order by uploaded_at asc, id asc limit 1`,
    )
    if (found) return { id: found.id, created: false }
    const made = await one<{ id: string }>(
      tx,
      raw`insert into core.document (tenant_id, kind, storage_key, sha256, byte_size, mime, uploaded_by)
          values (${tenant.tenantId}::uuid, 'order_form', ${put.storageKey}, ${put.sha256}, ${put.byteSize}, ${mime}, ${session.userId}::uuid)
          returning id::text`,
    )
    if (!made) throw new Error('order_form_insert_failed')
    return { id: made.id, created: true }
  })

  // 7. Recorded, or not handed back.
  try {
    await writeRow(session, `document:${stored.id}`, { outcome: 'ok', sha256: put.sha256, byte_size: put.byteSize, created: stored.created }, true)
  } catch (e) {
    if (!isAuditUnavailable(e)) throw e
    log.error('register.order_form.upload_unrecorded', { documentId: stored.id })
    return new Response('audit_unavailable', { status: 503, headers: NO_STORE })
  }

  // 8. The id, to the script or back to the form.
  return wantsJson(req) ? json(200, { documentId: stored.id, sha256: put.sha256 }) : seeOther(formPath(locale, commitmentId, { document: stored.id }))
}
