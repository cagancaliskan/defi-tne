/* GET /[locale]/provider/briefing/pdf — the anonymised stranding briefing as a PDF, through
   the shared document renderer (lib/documents/render.ts; P5G-provider.md build item 5).

   The same guard as the page, in the same order (P5-G#5): no session ⇒ 401; a seat that is
   not a provider seat ⇒ 403 and one `provider.access_denied` audit row, BEFORE any query. A
   provider seat under a hold (SECURITY-R2 SEC2-013) ⇒ 403 and one `provider.access_denied` row
   naming the hold, before any query too. Every row names an impersonating administrator
   (`handlerAuditMeta`, SEC2-018).
   Then the same `briefing()` read the page renders: a curve that has not cleared the
   k-anonymity rule (≥5 tenants, none above 30%; 05 §6) has no PDF — 409 with the rule's
   reason codes, never a document with fewer contributors. Only the aggregate reaches
   `briefingDocument()`. */
import { getTranslations } from 'next-intl/server'

import { holdRefusal, providerAreaStatus } from '@/lib/auth/access'
import { handlerAuditMeta } from '@/lib/auth/handler-audit'
import { getSession } from '@/lib/auth/session'
import { renderDocumentPdf } from '@/lib/documents/render'
import { writeAudit } from '@/lib/queries/auth/audit'
import { briefing } from '@/lib/queries/provider/briefing'
import { briefingDocument } from '@/lib/queries/provider/briefing-document'
import { routes } from '@/lib/routes'

export const runtime = 'nodejs'

const NO_STORE = { 'Cache-Control': 'no-store' }

export async function GET(_req: Request, { params }: { params: Promise<{ locale: string }> }): Promise<Response> {
  const { locale: raw } = await params
  const locale = raw === 'tr' ? 'tr' : 'en'
  const session = await getSession()
  const status = providerAreaStatus(session)
  if (!session || status === 'signed_out') return new Response('not_signed_in', { status: 401, headers: NO_STORE })
  if (status === 'denied' || status === 'held') {
    // The hold names itself (`mfa_required` / `trading_prohibition_stale`), so the row and the
    // answer say why a provider seat was refused; a seat outside the area is `permission_denied`.
    const held = status === 'held' ? holdRefusal(session) : null
    await writeAudit({
      tenantId: session.organizationId,
      actorUserId: session.userId,
      action: 'provider.access_denied',
      resource: `${routes.provider.briefing}/pdf`,
      ip: session.ip,
      meta: handlerAuditMeta(session, { role: session.role ?? 'none', orgType: session.orgType ?? 'none', ...(held ? { reason: held } : {}) }),
    })
    return new Response(held ?? 'permission_denied', { status: 403, headers: NO_STORE })
  }

  const b = await briefing(session)
  if (!b.ok) return new Response(`k_anonymity_not_cleared: ${b.reasons.join(',')}`, { status: 409, headers: NO_STORE })

  const t = await getTranslations({ locale, namespace: 'provider' })
  const doc = briefingDocument(b, (key, values) => t(key as never, values as never), locale)
  const bytes = await renderDocumentPdf(doc)
  return new Response(new Uint8Array(bytes), {
    status: 200,
    headers: {
      ...NO_STORE,
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="stranding-briefing-${b.instrument}-${b.asOf.slice(0, 10)}.pdf"`,
    },
  })
}
