/* GET /api/regulator/[view] — one view of the Regulator page as CSV (Wave 6, W6-L3, 26 Sep 2026;
   w6-staff-merges.md §6.8, BUILD-SPEC-W3-7 §4.2). Reviewed by the SR2 owner (§4.0). Outside the
   locale, like every API route; the page's ⋯ links here with the view on screen.

   A READ-ONLY GET, and nothing is read before the gate:
     1. no session — 401 (e2e/routes.ts sweeps it signed out and expects exactly that);
     2. the regulator's area and page rule (`regulator.read`, lib/auth/page-read.ts), asked for the
        Regulator PAGE — the view's home, since an `/api` path belongs to no area:
        `areaRefusedInHandler` writes the page's own refusal row, and the handler answers 403;
     3. a regulator seat in a regulator organisation (the page's own test) — else 403;
     4. the view: one of activity · transfers · participants · index · halts, else 404 naming it;
     5. the view's OWN read, the one its table renders from, every row as codes, ids and ISO
        instants (components/admin/csv.ts). Transfers is every state and every exit, zeros
        included (`everySliceState`), as the page draws it.

   The regulator's role holds SELECT and nothing else (0012_grants.sql): every read below is
   `readAsRegulator`, and nothing here can write. */
import { csvOf, csvResponse, refuse } from '@/components/admin/csv'
import { areaRefusedInHandler } from '@/components/auth/customer-gate'
import { getSession } from '@/lib/auth/session'
import { clock } from '@/lib/clock'
import { everySliceState, regulatorHalts, regulatorSeries, regulatorSliceSummary, regulatorTenants } from '@/lib/queries/admin/regulator'
import { marketFiveForRegulator } from '@/lib/queries/dashboard'
import { routes } from '@/lib/routes'

export const runtime = 'nodejs'

const REGULATOR_VIEWS = ['activity', 'transfers', 'participants', 'index', 'halts'] as const

export async function GET(_request: Request, { params }: { params: Promise<{ view: string }> }): Promise<Response> {
  const session = await getSession()
  if (!session) return refuse(401, 'not_signed_in')
  if (await areaRefusedInHandler(session, routes.regulator)) return refuse(403, 'permission_denied')
  if (session.orgType !== 'regulator_readonly') return refuse(403, 'permission_denied')

  const { view } = await params
  if (!(REGULATOR_VIEWS as readonly string[]).includes(view)) return refuse(404, 'unknown_view')
  const now = clock().iso()

  switch (view) {
    case 'activity': {
      const five = await marketFiveForRegulator(session)
      const figures = [
        ['listings_attested', five.listingsAttested],
        ['slices_matched', five.slicesMatched],
        ['slices_consented', five.slicesConsented],
        ['slices_executed', five.slicesExecuted],
        ['slices_printed', five.slicesPrinted],
      ] as const
      return csvResponse(
        'regulator-activity',
        csvOf(
          ['figure', 'value', 'unit', 'observed_at'],
          figures.map(([name, o]) => [name, String(o.value), o.unit, o.observedAt]),
        ),
      )
    }
    case 'transfers': {
      const states = everySliceState(await regulatorSliceSummary(session), now)
      return csvResponse('regulator-transfers', csvOf(['slice_state', 'count', 'observed_at'], states.map((s) => [s.state, String(s.count.value), now])))
    }
    case 'participants': {
      const tenants = await regulatorTenants(session)
      return csvResponse(
        'regulator-participants',
        csvOf(
          ['tenant_id', 'slug', 'display_name', 'org_type', 'kyb_tier', 'created_at', 'suspended', 'observed_at'],
          tenants.map((x) => [x.id, x.slug, x.displayName, x.orgType, x.kybTier, x.createdAt, String(x.suspended), now]),
        ),
      )
    }
    case 'index': {
      const series = await regulatorSeries(session)
      return csvResponse('regulator-index', csvOf(['series', 'state', 'last_published_on', 'observed_at'], series.map((s) => [s.series, s.state, s.asOf, now])))
    }
    default: {
      const halts = await regulatorHalts(session)
      return csvResponse(
        'regulator-halts',
        csvOf(
          ['halt_id', 'scope', 'scope_ref', 'trigger', 'halted_at', 'restored_at', 'observed_at'],
          halts.map((h) => [h.id, h.scope, h.scopeRef, h.trigger, h.haltedAt, h.restoredAt, now]),
        ),
      )
    }
  }
}
