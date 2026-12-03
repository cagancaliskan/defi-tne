/* GET /[locale]/compliance/terms/[id]/order-form — the Order Form one OPEN terms check names,
   answered as its file to the compliance seat checking it (DECISIONS-SPEC D8, J36; W2-L6).

   The one door to a customer's Order Form on the staff side, and it is narrow on purpose: no
   staff page gets a general document reader (decisions/solo.md §3.2).
     1. a session, and a well-formed id — else 401 / 404 before anything is read;
     2. the gate, exactly as the page beside it answers it: `areaRefusedInHandler` writes the
        same `compliance.access_denied` row once per session and path, and the handler says 403
        with the bare code — the desk, ops, the officers never reach step 3;
     3. the registered read (`termsCheckOrderForm`, `compliance.case.read` on the belt): the
        request must be OPEN, and the read is audited (`register.terms_check.read`, `what:
        order_form`) BEFORE the bytes leave — a read the chain cannot record is not served;
     4. the bytes, `Cache-Control: no-store` and `Content-Disposition: attachment`: nothing is
        cached anywhere, and nothing renders inline in the staff origin.
   Anything else — a closed request, an unknown id, a missing blob — is 404. */
import { adapters } from '@/adapters'
import { areaRefusedInHandler } from '@/components/auth/customer-gate'
import { getSession } from '@/lib/auth/session'
import { termsCheckOrderForm } from '@/lib/queries/compliance/terms-check'
import { isReadRefused } from '@/lib/queries/read-refused'
import { routes } from '@/lib/routes'

export const runtime = 'nodejs'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const NO_STORE = { 'Cache-Control': 'no-store' }

/** A file name a browser can save: the commitment's name, letters, digits and dashes only. */
function fileName(label: string): string {
  const safe = label.normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 60)
  return `${safe || 'order-form'}.pdf`
}

export async function GET(_req: Request, { params }: { params: Promise<{ locale: string; id: string }> }) {
  const { id } = await params
  const session = await getSession()
  if (!session) return new Response('not signed in', { status: 401, headers: NO_STORE })
  if (!UUID.test(id)) return new Response('not found', { status: 404, headers: NO_STORE })
  if (await areaRefusedInHandler(session, routes.compliance.termsOrderForm(id))) {
    return new Response('permission_denied', { status: 403, headers: NO_STORE })
  }
  let form: Awaited<ReturnType<typeof termsCheckOrderForm>>
  try {
    form = await termsCheckOrderForm(session, id)
  } catch (e) {
    // The belt's own refusal (a seat the page rule let in that holds no case read) is a 403 too.
    if (isReadRefused(e)) return new Response('permission_denied', { status: 403, headers: NO_STORE })
    throw e
  }
  if (!form) return new Response('not found', { status: 404, headers: NO_STORE })
  const bytes = await (await adapters()).blobs.get(form.storageKey)
  if (!bytes) return new Response('not found', { status: 404, headers: NO_STORE })
  return new Response(Buffer.from(bytes), {
    status: 200,
    headers: {
      ...NO_STORE,
      'Content-Type': form.mime,
      'Content-Disposition': `attachment; filename="${fileName(form.label)}"`,
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
