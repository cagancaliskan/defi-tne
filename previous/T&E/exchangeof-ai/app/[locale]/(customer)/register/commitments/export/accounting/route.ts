/* The IFRS 16.59(b)(iv) uncommenced-lease schedule export (05 §2.7). It reads
   `register.lease_assessment_reviewed` — the view IS the export (0005) — so an unreviewed
   machine verdict cannot reach it (Invariant 18). `domain/lease.uncommencedSchedule` is run
   over the rows as the second guard. Machine form: full precision, unit columns. Audited.

   MOVED at B1-R (26 Sep 2026; BUILD-SPEC-W3-7 V27) from /register/lease/export, which answers 308
   here: the lease page is retired into Commitments' accounting view, whose "Download the
   schedule" this is. The page's read rule is `register.export` (lib/auth/page-read.ts, B1-S N-4),
   asked through `areaRefusedInHandler` with its row; the audit `resource` (`lease:59b_iv`) is
   unchanged. */
import { uncommencedSchedule } from '@/domain/lease'
import { can } from '@/lib/auth/access'
import { handlerAuditMeta } from '@/lib/auth/handler-audit'
import { activeTenant, getSession } from '@/lib/auth/session'
import { csvEscape } from '@/lib/fmt/fmt-v0'
import { writeAudit } from '@/lib/queries/auth/audit'
import { routes } from '@/lib/routes'
import { areaRefusedInHandler } from '@/components/auth/customer-gate'
import { reviewedScheduleRows } from '@/lib/queries/register/governance'

export const runtime = 'nodejs'

export async function GET(): Promise<Response> {
  const session = await getSession()
  if (!session) return new Response('not_signed_in', { status: 401 })
  // The area and the page's read rule first (lib/auth/page-read.ts), with their audit row —
  // then the tenant and the verb this file itself asks, before any read.
  if (await areaRefusedInHandler(session, routes.register.accountingExport)) return new Response('permission_denied', { status: 403 })
  const tenant = session.orgType === 'customer' ? activeTenant(session) : null
  if (!tenant || !can(session, 'register.export')) return new Response('permission_denied', { status: 403 })

  const rows = await reviewedScheduleRows(tenant)
  // The guard throws on any unreviewed uncommenced row; the view already excludes them, so
  // this proves the property rather than filtering.
  uncommencedSchedule(rows.map((r) => ({ reviewedBy: r.reviewedAt, notYetCommenced: r.notYetCommenced, expectedCommencement: r.startsOn, committedUndiscounted: 0 })))

  const header = ['commitment_id', 'label', 'framework', 'verdict', 'not_yet_commenced', 'expected_commencement', 'ends_on', 'committed_undiscounted', 'currency', 'reviewed_at', 'data_quality']
  const lines = [header.join(',')]
  for (const r of rows) {
    lines.push([r.commitmentId, r.label, r.framework, r.verdict, String(r.notYetCommenced), r.startsOn, r.endsOn, r.amount, r.currency, r.reviewedAt, 'derived'].map((v) => csvEscape(v ?? null)).join(','))
  }
  await writeAudit({ tenantId: tenant.tenantId, actorUserId: session.userId, actorRole: session.role, action: 'register.export', resource: 'lease:59b_iv', ip: session.ip, meta: handlerAuditMeta(session, { rows: rows.length }) })
  return new Response(lines.join('\n') + '\n', {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="uncommenced-lease-schedule.csv"', 'cache-control': 'no-store' },
  })
}
