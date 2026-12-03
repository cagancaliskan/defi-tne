/* A COMMITMENT'S ORDER FORM, READ BACK BY ITS OWN ORGANISATION (B1-S N-3; BUILD-SPEC-W3-7 V4;
   w3-register.md §5.5–§5.6; SECURITY-R2 §4.5).

   `orderFormOf(ctx, id)` is where the stored Order Form of one commitment is: its document, its
   storage key and the sha256 the upload recorded — in the organisation's own tenant session, so
   RLS answers another organisation's id as nothing at all (Invariant 14).

   `GET` is `GET /[locale]/register/commitments/[id]/order-form`, the file itself. The route file
   is a one-line re-export of it (hand-off H-13, B1-I), the way `/compliance/terms/[id]/order-form`
   answers the checker. A route handler, never an action, and in this order:
     1. a session (401), and a well-formed id (404) — before anything is read or written;
     2. the area, exactly as a page answers it: `areaRefusedInHandler` writes the Register's
        `register.access_denied` row once per session and path, and the handler says 403 with the
        bare code — a staff, provider or held seat never reaches step 3;
     3. a customer organisation and `register.read` (403) — every customer seat reads its own
        commitments, and an impersonated session reads too (it is recorded as such, below);
     4. `orderFormOf` in the tenant session (404 for anything it does not return);
     5. the bytes, re-hashed: a blob that no longer matches `core.document.sha256` is served to
        nobody and recorded as read by nobody (404, logged);
     6. the REQUIRED `register.document.read` row — `{ what: 'order_form' }`, on the commitment —
        written after the bytes were checked and BEFORE they leave; a read the chain cannot
        record is not served (503). It is the row the colleague verifier's `order_form_not_opened`
        rule looks for (lib/queries/register/terms-check.ts `standingFactsIn`: this person, this
        commitment, at or after its current version);
     7. an attachment nobody caches and no browser sniffs: `Content-Disposition: attachment`,
        `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`.

   The Order Form is served as the type it was stored with when that is a PDF or plain text (the
   seeded forms are text), and as bytes otherwise — never as anything a browser would render. */
import { createHash } from 'node:crypto'

import { adapters } from '@/adapters'
import { areaRefusedInHandler } from '@/components/auth/customer-gate'
import { can } from '@/lib/auth/access'
import { handlerAuditMeta } from '@/lib/auth/handler-audit'
import { activeTenant, getSession, type TenantContext } from '@/lib/auth/session'
import { log } from '@/lib/log'
import { writeAudit } from '@/lib/queries/auth/audit'
import { asRegisterTenant, one, raw } from '@/lib/queries/register/sql'
import { routes } from '@/lib/routes'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SHA256_HEX = /^[0-9a-f]{64}$/
const NO_STORE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }

export type OrderFormFile = {
  documentId: string
  storageKey: string
  sha256: string
  byteSize: number | null
  mime: string | null
  /** The commitment's name, for the saved file's name. */
  label: string
}

/** The stored Order Form of one of this organisation's commitments, or null: an unknown id,
 *  another organisation's (RLS), or a commitment with no Order Form on file. */
export async function orderFormOf(ctx: TenantContext, commitmentId: string): Promise<OrderFormFile | null> {
  if (!UUID.test(commitmentId)) return null
  const r = await asRegisterTenant(ctx, (tx) =>
    one<{ document_id: string; storage_key: string; sha256: string; byte_size: number | string | null; mime: string | null; label: string }>(
      tx,
      raw`select d.id::text as document_id, d.storage_key, d.sha256, d.byte_size, d.mime, c.label
            from register.commitment c
            join core.document d on d.id = c.source_document_id
           where c.id = ${commitmentId}::uuid
             and c.tenant_id = core.current_tenant()
             and d.tenant_id = core.current_tenant()`,
    ),
  )
  if (!r) return null
  const size = r.byte_size === null ? null : Number.parseInt(String(r.byte_size), 10)
  return {
    documentId: r.document_id,
    storageKey: r.storage_key,
    sha256: String(r.sha256).trim().toLowerCase(),
    byteSize: size !== null && Number.isFinite(size) ? size : null,
    mime: r.mime,
    label: r.label,
  }
}

/** The path the area gate judges and the audit rows name: the Order Form beside its commitment.
 *  `routes.register.commitmentOrderForm` replaces it when B1-I lands the key with the route file
 *  (H-13); until then it is built on the commitment's own route. */
export function commitmentOrderFormPath(id: string): string {
  return `${routes.register.commitment(id)}/order-form`
}

/** The two types an Order Form is served as; anything else is bytes. */
const SERVED_AS: Readonly<Record<string, { type: string; ext: string }>> = {
  'application/pdf': { type: 'application/pdf', ext: 'pdf' },
  'text/plain': { type: 'text/plain; charset=utf-8', ext: 'txt' },
}

/** A file name a browser can save: the commitment's name, letters, digits and dashes only. */
function fileName(label: string, ext: string): string {
  const safe = label.normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 60)
  return `${safe || 'order-form'}.${ext}`
}

/** By code, not `instanceof` (`AuditUnavailable`, lib/queries/auth/audit.ts): a test that
 *  replaces the audit module still reaches this branch. */
function isAuditUnavailable(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { code?: unknown }).code === 'audit_unavailable'
}

export async function GET(_req: Request, { params }: { params: Promise<{ locale: string; id: string }> }): Promise<Response> {
  const { id } = await params
  const session = await getSession()
  if (!session) return new Response('not_signed_in', { status: 401, headers: NO_STORE })
  if (!UUID.test(id)) return new Response('not_found', { status: 404, headers: NO_STORE })
  const current = commitmentOrderFormPath(id)
  if (await areaRefusedInHandler(session, current)) return new Response('permission_denied', { status: 403, headers: NO_STORE })

  const tenant = session.orgType === 'customer' ? activeTenant(session) : null
  if (!tenant || !can(session, 'register.read')) return new Response('permission_denied', { status: 403, headers: NO_STORE })

  const form = await orderFormOf(tenant, id)
  if (!form || !SHA256_HEX.test(form.sha256)) return new Response('not_found', { status: 404, headers: NO_STORE })
  const bytes = await (await adapters()).blobs.get(form.storageKey)
  if (!bytes) return new Response('not_found', { status: 404, headers: NO_STORE })
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  if (sha256 !== form.sha256) {
    // The stored file is not the one the commitment was saved against: nobody is handed it.
    log.error('register.order_form.hash_mismatch', { commitmentId: id, documentId: form.documentId })
    return new Response('not_found', { status: 404, headers: NO_STORE })
  }

  try {
    await writeAudit({
      tenantId: tenant.tenantId,
      actorUserId: session.userId,
      actorRole: session.role,
      action: 'register.document.read',
      resource: `commitment:${id}`,
      ip: session.ip,
      meta: handlerAuditMeta(session, { what: 'order_form', document_id: form.documentId, sha256 }),
      required: true,
    })
  } catch (e) {
    if (isAuditUnavailable(e)) return new Response('audit_unavailable', { status: 503, headers: NO_STORE })
    throw e
  }

  const served = (form.mime !== null ? SERVED_AS[form.mime.split(';')[0]!.trim().toLowerCase()] : undefined) ?? { type: 'application/octet-stream', ext: 'bin' }
  return new Response(Buffer.from(bytes), {
    status: 200,
    headers: {
      ...NO_STORE,
      'Content-Type': served.type,
      'Content-Disposition': `attachment; filename="${fileName(form.label, served.ext)}"`,
    },
  })
}
