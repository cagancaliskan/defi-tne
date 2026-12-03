/* CSV export of the expiry timeline (05 §2.1 Persona A: "export the whole position as CSV").
   Machine form: full precision, the unit in its own column, data quality beside every
   amount (05 §2.11.2). Tenant-scoped through the session; audited as an export (05 §2.9).

   The whole commitment book at machine precision leaves the platform here, so the gate is
   `register.export` like the other two Register exports (SEC-051) — it shipped on
   `register.read` (SECURITY-R2 SEC2-017). The row names an impersonating administrator
   (`handlerAuditMeta`, SEC2-018).

   MOVED at B1-R (26 Sep 2026; BUILD-SPEC-W3-7 V27) from /register/timeline/export, which answers
   308 here (lib/routes.ts `RETIRED`): the timeline page is retired into Commitments, and the file
   is Commitments' ⋯ › Export. The audit `resource` (`timeline:csv`) is unchanged, so an old row and
   a new one name the same file. The area gate (`areaRefusedInHandler`) now writes the refused
   seat's row, as the Market export's does. */
import { csvEscape } from '@/lib/fmt/fmt-v0'
import { activeTenant, getSession } from '@/lib/auth/session'
import { can } from '@/lib/auth/access'
import { handlerAuditMeta } from '@/lib/auth/handler-audit'
import { writeAudit } from '@/lib/queries/auth/audit'
import { routes } from '@/lib/routes'
import { areaRefusedInHandler } from '@/components/auth/customer-gate'
import { computationBundle } from '@/lib/queries/register/computations'
import { listCommitments } from '@/lib/queries/register/commitments'

export const runtime = 'nodejs'

export async function GET(): Promise<Response> {
  const session = await getSession()
  if (!session) return new Response('not_signed_in', { status: 401 })
  // The area and the page's read rule first (lib/auth/page-read.ts), with their audit row —
  // then the tenant and the verb this file itself asks, before any read.
  if (await areaRefusedInHandler(session, routes.register.commitmentsExport)) return new Response('permission_denied', { status: 403 })
  const tenant = session.orgType === 'customer' ? activeTenant(session) : null
  if (!tenant || !can(session, 'register.export')) return new Response('permission_denied', { status: 403 })

  const [commitments, bundle] = await Promise.all([listCommitments(tenant), computationBundle(tenant)])
  const header = ['commitment_id', 'label', 'provider', 'kind', 'parent_commitment_id', 'model_locked', 'amount', 'currency', 'amount_usd_ref', 'starts_on', 'ends_on', 'days_remaining', 'rollover', 'data_quality', 'strand_lock_date', 'exchange_policy_cliff']
  const lines = [header.join(',')]
  for (const c of commitments) {
    const f = bundle.forecasts.get(c.id)
    lines.push(
      [c.id, c.label, c.provider, c.kind, c.parentCommitmentId, String(c.modelLocked), c.amount, c.currency, c.amountUsdRef, c.startsOn, c.endsOn, String(c.daysRemaining), c.rollover, c.dataQuality, f?.lockDate ?? null, c.exchangePolicyCliff]
        .map((v) => csvEscape(v ?? null))
        .join(','),
    )
  }
  await writeAudit({ tenantId: tenant.tenantId, actorUserId: session.userId, actorRole: session.role, action: 'register.export', resource: 'timeline:csv', ip: session.ip, meta: handlerAuditMeta(session, { rows: commitments.length }) })
  return new Response(lines.join('\n') + '\n', {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="commitment-timeline.csv"', 'cache-control': 'no-store' },
  })
}
