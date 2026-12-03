/* THE UPLOAD ROUTES (Round 4 · Part 3 · Stage A, lane L7; plan deviation 2; ADR-0017 §3 decision 10):

     POST /api/uploads                     → open a session        (app/api/uploads/route.ts)
     PUT  /api/uploads/<id>/parts/<n>      → one part, ≤ 4 MiB     (app/api/uploads/[id]/parts/[n]/route.ts)

   Each route file is a one-line re-export of a handler here (the Order Form's pattern, H-13), and
   tests/perimeter/api-route-guards.test.ts holds the gate. Route handlers, never Server Actions ("a file upload is an
   authenticated route handler", the house checklist): `/api` is outside proxy.ts's matcher, so the body is the
   request's own stream and never the proxy's 2 MB copy. In this order, before a byte of a part is read:
     1. the origin (403 `cross_origin`) — a browser's cross-site request is refused before the session is read;
     2. a session (401), a customer organisation (403) and the PURPOSE's permission (403, with the guards' own codes
        and one audit row, the consuming handler's action): the order form's `register.commitment.write`, the CSV's
        `register.source.connect` — for a part, the purpose of the session it names, which must be the person's own;
     3. for a part: the declared length (413 over 4 MiB, unread) and the body read CAPPED at 4 MiB as it streams;
     4. the work (lib/uploads/sessions.ts), whose refusals answer `{ refused: <code> }` with their status.
   Answers are JSON, `no-store`, `nosniff`. The file itself is used by POSTing `uploadId` to the purpose's own handler
   (lib/actions/register/{order-form,csv}-handler.ts), which consumes the session. */
import { assert, permissionRefusal } from '@/lib/auth/access'
import { handlerAuditMeta } from '@/lib/auth/handler-audit'
import { activeTenant, getSession, NotPermitted, type AppSession, type TenantContext } from '@/lib/auth/session'
import { BodyTooLarge, crossOrigin, declaredBodyLength, readCapped } from '@/lib/http/action-body-cap'
import { writeAudit } from '@/lib/queries/auth/audit'
import { isUploadId, isUploadPurpose, UPLOAD_PART_BYTES, UPLOAD_PURPOSES, type UploadPurpose } from './plan'
import { openUpload, putPart, refusalOf, UPLOAD_REFUSAL_STATUS, uploadOf } from './sessions'

const NO_STORE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }

/** The audit action of the handler that consumes each purpose — a refused upload is that handler's refusal. */
const ACTION_OF: Readonly<Record<UploadPurpose, string>> = {
  order_form: 'register.document.upload',
  usage_csv: 'register.csv.validate',
}

/** The open request's own JSON is tiny; anything bigger is not one. */
const OPEN_BODY_LIMIT = 2 * 1024

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...NO_STORE, 'Content-Type': 'application/json; charset=utf-8' } })
}

function bare(status: number, code: string): Response {
  return new Response(code, { status, headers: NO_STORE })
}

function refused(e: unknown): Response {
  const r = refusalOf(e)
  if (!r) throw e
  return json(UPLOAD_REFUSAL_STATUS[r.code], { refused: r.code })
}

/** Steps 1–2 short of the purpose: the origin, a session, a customer organisation. */
async function whoIsAsking(req: Request): Promise<{ session: AppSession; tenant: TenantContext } | Response> {
  if (crossOrigin(req)) return bare(403, 'cross_origin')
  const session = await getSession()
  if (!session) return bare(401, 'not_signed_in')
  const tenant = session.orgType === 'customer' ? activeTenant(session) : null
  if (!tenant) return bare(403, 'permission_denied')
  return { session, tenant }
}

/** Step 2's last part: the purpose's permission, refused with the guards' code and the consuming handler's row. */
async function permitted(session: AppSession, purpose: UploadPurpose): Promise<Response | null> {
  const permission = UPLOAD_PURPOSES[purpose].permission
  try {
    assert(session, permission)
    return null
  } catch (e) {
    if (!(e instanceof NotPermitted)) throw e
    const r = permissionRefusal(session, e.code, permission)
    await writeAudit({
      tenantId: session.organizationId,
      actorUserId: session.userId,
      actorRole: session.role,
      action: ACTION_OF[purpose],
      resource: undefined,
      ip: session.ip,
      meta: handlerAuditMeta(session, { ...r.meta, step: 'upload' }),
    })
    return bare(403, r.code)
  }
}

/** POST /api/uploads — `{ purpose, byteSize, mime? }` → 201 `{ uploadId, partBytes, partCount }`. */
export async function openUploadHandler(req: Request): Promise<Response> {
  const who = await whoIsAsking(req)
  if (who instanceof Response) return who
  const declared = declaredBodyLength(req)
  if (declared !== null && declared > OPEN_BODY_LIMIT) return json(413, { refused: 'upload_invalid' })
  let input: { purpose?: unknown; byteSize?: unknown; mime?: unknown }
  try {
    input = JSON.parse(new TextDecoder().decode(await readCapped(req.body, OPEN_BODY_LIMIT))) as typeof input
    if (typeof input !== 'object' || input === null) throw new Error('not an object')
  } catch (e) {
    if (e instanceof BodyTooLarge) return json(413, { refused: 'upload_invalid' })
    return json(422, { refused: 'upload_invalid' })
  }
  if (!isUploadPurpose(input.purpose)) return json(422, { refused: 'upload_purpose_unknown' })
  const denied = await permitted(who.session, input.purpose)
  if (denied) return denied
  try {
    const opened = await openUpload(who.tenant, { purpose: input.purpose, byteSize: input.byteSize, mime: input.mime })
    return json(201, opened)
  } catch (e) {
    return refused(e)
  }
}

/** PUT /api/uploads/<id>/parts/<n> — the part's raw bytes → 200 `{ n, sha256 }`. */
export async function putPartHandler(req: Request, { params }: { params: Promise<{ id: string; n: string }> }): Promise<Response> {
  const who = await whoIsAsking(req)
  if (who instanceof Response) return who
  const { id, n: nRaw } = await params
  if (!isUploadId(id) || !/^\d{1,2}$/.test(nRaw)) return json(404, { refused: 'upload_not_found' })
  let upload
  try {
    upload = await uploadOf(who.tenant, id)
  } catch (e) {
    return refused(e)
  }
  if (!upload) return json(404, { refused: 'upload_not_found' })
  const denied = await permitted(who.session, upload.purpose)
  if (denied) return denied

  // 3. The length before the body, then the body capped as it streams.
  const declared = declaredBodyLength(req)
  if (declared !== null && declared > UPLOAD_PART_BYTES) return json(413, { refused: 'upload_part_size' })
  let bytes: Uint8Array
  try {
    bytes = await readCapped(req.body, UPLOAD_PART_BYTES)
  } catch (e) {
    if (e instanceof BodyTooLarge) return json(413, { refused: 'upload_part_size' })
    throw e
  }
  try {
    return json(200, await putPart(who.tenant, upload, Number.parseInt(nRaw, 10), bytes))
  } catch (e) {
    return refused(e)
  }
}
