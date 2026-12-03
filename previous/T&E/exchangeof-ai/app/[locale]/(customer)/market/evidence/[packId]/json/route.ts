/* GET /[locale]/market/evidence/[packId]/json — the evidence pack as canonical JSON
   (RFC 8785, `domain/audit.canonicalJson`), downloaded by a party to the slice (20 §9;
   P5D brief item 4 "JSON download"). Read through the caller's own session, so RLS decides:
   no session ⇒ 401, not a party or no such pack ⇒ 404 (one answer for both). The body
   carries the document hashes, the pack hash and the settlement amounts as decimal strings;
   nothing is re-derived here.

   THE MARKET AREA'S OWN GATE, FIRST (SECURITY-R1 SEC-050). The page beside this route sits
   behind the market area (finance, engineer and viewer seats are refused there, with an
   audit row); the route checked only the session and the organisation type, so those seats
   downloaded the pack anyway. Now, in this order: a malformed id is a 404 before anything is
   read; `areaRefusedInHandler` answers the area exactly as the page does — the same
   `market.access_denied` row, once per session and path — and the handler says 403 with the
   bare code (a Route Handler cannot translate); only then the organisation type and RLS.
   The pack carries its manifest (SEC-063), so a holder can recompute `packSha256`. */
import { canonicalJson, type Json } from '@/domain/audit'
import { areaRefusedInHandler } from '@/components/auth/customer-gate'
import { getSession } from '@/lib/auth/session'
import { routes } from '@/lib/routes'
import { consentView, evidenceView, executionView, readerOf, settlementView } from '@/lib/queries/transfers/slice'

export const runtime = 'nodejs'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(_req: Request, { params }: { params: Promise<{ locale: string; packId: string }> }) {
  const { packId } = await params
  const session = await getSession()
  const reader = readerOf(session)
  if (!session || !reader) return new Response('not signed in', { status: 401, headers: { 'Cache-Control': 'no-store' } })
  if (!UUID.test(packId)) return new Response('not found', { status: 404, headers: { 'Cache-Control': 'no-store' } })
  if (await areaRefusedInHandler(session, routes.market.evidence(packId))) {
    return new Response('permission_denied', { status: 403, headers: { 'Cache-Control': 'no-store' } })
  }
  if (reader.orgType !== 'customer') return new Response('not found', { status: 404, headers: { 'Cache-Control': 'no-store' } })
  const pack = await evidenceView(reader, { packId })
  if (!pack) return new Response('not found', { status: 404, headers: { 'Cache-Control': 'no-store' } })
  const [consent, execution, settlement] = await Promise.all([
    consentView(reader, pack.sliceId),
    executionView(reader, pack.sliceId),
    settlementView(reader, pack.sliceId),
  ])
  // Drop absent optional fields first: JCS has no `undefined`.
  const plain = JSON.parse(JSON.stringify({ evidence_pack: pack, consent, execution, settlement })) as Json
  const body = canonicalJson(plain)
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="evidence-pack-${pack.packId}.json"`,
      'Cache-Control': 'no-store',
    },
  })
}
