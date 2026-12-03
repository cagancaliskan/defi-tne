/* CSV export of this organisation's audit chain (05 §2.9). Hashes included so the export is
   independently verifiable; audited as an export.

   The `ip` column — a colleague's sign-in address — is written only for the seats that act on
   it, owner and admin (`AUDIT_IP_VERB`, LP-5). Every other exporter (finops, finance) gets the
   same file without that column, header included: the address is not selected for them
   (lib/queries/register/governance.ts), so there is nothing to leave blank.

   MOVED at B1-R (26 Sep 2026; BUILD-SPEC-W3-7 V27, w4-settings-front.md §2.2) from
   /register/audit/export, which answers 308 here: the audit page is Settings › Security, whose
   "Export CSV" this is. /settings is not an area, so no area gate answers for it: a seat that is
   not a customer's, or does not hold `register.export` (the page's read rule, lib/auth/page-read.ts),
   is refused here with the Settings page's own row (`settings.access_denied`, the customer
   gate's action), once per session and path, before any read. */
import { can } from '@/lib/auth/access'
import { handlerAuditMeta } from '@/lib/auth/handler-audit'
import { activeTenant, getSession } from '@/lib/auth/session'
import { csvEscape } from '@/lib/fmt/fmt-v0'
import { writeAudit, writeAuditOnce } from '@/lib/queries/auth/audit'
import { routes } from '@/lib/routes'
import { AUDIT_IP_VERB, auditEvents } from '@/lib/queries/register/governance'

export const runtime = 'nodejs'

export async function GET(): Promise<Response> {
  const session = await getSession()
  if (!session) return new Response('not_signed_in', { status: 401 })
  const tenant = session.orgType === 'customer' ? activeTenant(session) : null
  if (!tenant || !can(session, 'register.export')) {
    const current = routes.settings.auditExport
    await writeAuditOnce(`${session.sessionId}|settings.access_denied|${current}`, {
      tenantId: session.organizationId,
      actorUserId: session.userId,
      actorRole: session.role,
      action: 'settings.access_denied',
      resource: current,
      ip: session.ip,
      meta: handlerAuditMeta(session, { role: session.role ?? 'none', org_type: session.orgType ?? 'none', page_rule: 'register.export' }),
    })
    return new Response('permission_denied', { status: 403 })
  }
  const ip = can(session, AUDIT_IP_VERB)
  const events = await auditEvents(tenant, 10_000, { ip })
  const lines = [['id', 'at', 'actor', 'actor_role', 'action', 'resource', 'ip', 'prev_hash', 'hash'].filter((c) => ip || c !== 'ip').join(',')]
  for (const e of events) lines.push([e.id, e.at, e.actorName, e.actorRole, e.action, e.resource, ...(ip ? [e.ip] : []), e.prevHash, e.hash].map((v) => csvEscape(v ?? null)).join(','))
  await writeAudit({ tenantId: tenant.tenantId, actorUserId: session.userId, actorRole: session.role, action: 'register.export', resource: 'audit:csv', ip: session.ip, meta: handlerAuditMeta(session, { rows: events.length }) })
  return new Response(lines.join('\n') + '\n', { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="audit-chain.csv"', 'cache-control': 'no-store' } })
}
