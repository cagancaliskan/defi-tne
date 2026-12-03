/* GET /[locale]/desk/authorities/[id]/evidence — the channel evidence of one UNVERIFIED consent
   authority, answered as its file to the person who confirms it (SECURITY-R2 SEC2-003).

   The route file is a one-line re-export of `GET` (hand-off H-7:
   `app/[locale]/(staff)/desk/authorities/[id]/evidence/route.ts`), the way the Order Form's
   handler sits beside /compliance/terms. Not "use server": a route handler, never an action.

     1. a session, and a well-formed id — else 401 / 404 before anything is read;
     2. the gate, exactly as a page answers it: `areaRefusedInHandler` writes the desk's
        `desk.access_denied` row once per session and path, and its read rule is
        `desk.authority.confirm` (lib/auth/page-read.ts) — a plain desk seat, IT and the officers
        never reach step 3, and the handler says 403 with the bare code;
     3. the registered read (`authorityEvidence`, lib/queries/desk/reference.ts, on the belt): an
        unverified, active entry only; the bytes re-hashed against `core.document.sha256`; the
        REQUIRED `desk.authorities.evidence_read` row written before they leave;
     4. the bytes, `Cache-Control: no-store`, `Content-Disposition: attachment` and `nosniff`:
        nothing is cached, and nothing renders inline in the staff origin.
   Anything else — a verified or unknown entry, no evidence, a missing or altered blob — is 404. */
import { areaRefusedInHandler } from '@/components/auth/customer-gate'
import { getSession } from '@/lib/auth/session'
import { authorityEvidence } from '@/lib/queries/desk/reference'
import { isReadRefused } from '@/lib/queries/read-refused'
import { routes } from '@/lib/routes'

/** By code, not `instanceof` (`AuditUnavailable`, lib/queries/auth/audit.ts): a test that
 *  replaces the audit module still reaches this branch. */
function isAuditUnavailable(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { code?: unknown }).code === 'audit_unavailable'
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const NO_STORE = { 'Cache-Control': 'no-store' }

const EXTENSION: Readonly<Record<string, string>> = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'text/plain': 'txt',
}

/** The path the gate judges: the evidence of one authority, beside the register. */
export function authorityEvidencePath(id: string): string {
  return routes.desk.authorityEvidence(id)
}

export async function GET(_req: Request, { params }: { params: Promise<{ locale: string; id: string }> }): Promise<Response> {
  const { id } = await params
  const session = await getSession()
  if (!session) return new Response('not signed in', { status: 401, headers: NO_STORE })
  if (!UUID.test(id)) return new Response('not found', { status: 404, headers: NO_STORE })
  if (await areaRefusedInHandler(session, authorityEvidencePath(id))) {
    return new Response('permission_denied', { status: 403, headers: NO_STORE })
  }
  let evidence: Awaited<ReturnType<typeof authorityEvidence>>
  try {
    evidence = await authorityEvidence(session, id)
  } catch (e) {
    // The belt's own refusal (a seat the page rule let in that holds no confirm verb) is a 403.
    if (isReadRefused(e)) return new Response('permission_denied', { status: 403, headers: NO_STORE })
    // A read the chain cannot record is not served (SEC-033).
    if (isAuditUnavailable(e)) return new Response('audit_unavailable', { status: 503, headers: NO_STORE })
    throw e
  }
  if (!evidence) return new Response('not found', { status: 404, headers: NO_STORE })
  const ext = EXTENSION[evidence.mime] ?? 'bin'
  return new Response(Buffer.from(evidence.bytes), {
    status: 200,
    headers: {
      ...NO_STORE,
      'Content-Type': evidence.mime,
      'Content-Disposition': `attachment; filename="channel-evidence-${evidence.authorityId.slice(0, 8)}.${ext}"`,
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
