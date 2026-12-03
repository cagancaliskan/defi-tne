/* GET /[locale]/admin/audit/export?view=chains|barrier|acting — one view of Admin › Audit as CSV
   (Wave 6, W6-L3, 26 Sep 2026; w6-staff-merges.md §6.12, BUILD-SPEC-W3-7 §4.2). Reviewed by the
   SR2 owner (§4.0). The header's ⋯ on the page links here with the view on screen.

   In this order, and nothing is read before the gate:
     1. no session — 401;
     2. the admin area and the audit page's read rule (`admin.audit.read`, lib/auth/page-read.ts):
        `areaRefusedInHandler` writes the page's own refusal row, once per session and path, and
        the handler answers 403 with the bare code;
     3. the view: absent is Chains (the page's default); unknown or repeated is a 400 naming it —
        never another view's rows under this one's name;
     4. the view's OWN read, the one its table renders from (lib/queries/admin/audit.ts: the
        nightly verdicts and the chain heads; the barrier attempts; the impersonation log) — every
        row it returns, as codes, ids and ISO instants (components/admin/csv.ts).

   Chains carry the STORED verdict (`verified` / `broken` / `not_checked`), never a recomputation:
   a download must not make the venue rehash itself (SEC-016). */
import { csvOf, csvResponse, refuse, single } from '@/components/admin/csv'
import { areaRefusedInHandler } from '@/components/auth/customer-gate'
import { getSession } from '@/lib/auth/session'
import { clock } from '@/lib/clock'
import { barrierCrossingAttempts, impersonationLog, lastAuditVerdicts, listChains, type EventRow } from '@/lib/queries/admin/audit'
import { routes } from '@/lib/routes'

export const runtime = 'nodejs'

const VIEWS = ['chains', 'barrier', 'acting'] as const
type AuditView = (typeof VIEWS)[number]

const EVENT_HEADER = ['event_id', 'at', 'action', 'tenant_name', 'actor_user_id', 'resource', 'observed_at'] as const

function eventRows(rows: readonly EventRow[], observedAt: string): (string | null)[][] {
  return rows.map((r) => [r.id, r.at, r.action, r.tenantName, r.actorUserId, r.resource, observedAt])
}

export async function GET(request: Request): Promise<Response> {
  const session = await getSession()
  if (!session) return refuse(401, 'not_signed_in')
  if (await areaRefusedInHandler(session, routes.admin.auditExport)) return refuse(403, 'permission_denied')

  // Absent is the page's default; a repeated view is null, and refused — never `??`-ed away.
  const raw = single(new URL(request.url).searchParams, 'view')
  const asked = raw === undefined ? 'chains' : raw
  if (asked === null || !(VIEWS as readonly string[]).includes(asked)) return refuse(400, 'invalid_view')
  const view = asked as AuditView
  const now = clock().iso()

  if (view === 'chains') {
    const [stored, chains] = await Promise.all([lastAuditVerdicts(session), listChains(session)])
    const rows = chains.map((ch) => {
      const v = stored.byChain[ch.chainKey]
      return [ch.chainKey, ch.tenantName, String(ch.events.value), ch.lastAt, ch.lastHash, !v ? 'not_checked' : v.ok ? 'verified' : 'broken', stored.verifiedAt, now]
    })
    return csvResponse('audit-chains', csvOf(['chain_key', 'tenant_name', 'events', 'last_event_at', 'last_hash', 'verdict', 'verified_at', 'observed_at'], rows))
  }
  const events = view === 'barrier' ? await barrierCrossingAttempts(session) : await impersonationLog(session)
  return csvResponse(`audit-${view}`, csvOf(EVENT_HEADER, eventRows(events, now)))
}
