/* GET /api/errors/[digest] — the ERR boundary's reference line (SECURITY-R1 SEC-070; product.md
   §0 "ERR"). The boundary holds only Next's `error.digest`; instrumentation.ts `onRequestError`
   wrote one platform-chain audit row carrying it. This answers `{ reference: <that row's id> }`
   (or null), so the person sees a number ops can look up rather than a hash nothing recorded.

   What it can tell a stranger: whether a digest they already hold was recorded, and a row id —
   no message, no path, no actor (lib/db/request-error.ts). The digest shape is checked before
   any SQL; the answer is never cached. */
import { clientIp } from '@/lib/auth/client-ip'
import { requestErrorReferenceResponse } from '@/lib/db/request-error'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/* Fix round (SEC-070, verifier 3 #6): the answer is an opaque reference, never the row id, and
   the lookup is metered per coarse client network. */
export async function GET(req: Request, { params }: { params: Promise<{ digest: string }> }): Promise<Response> {
  const { digest } = await params
  return requestErrorReferenceResponse(digest, clientIp(req.headers))
}
