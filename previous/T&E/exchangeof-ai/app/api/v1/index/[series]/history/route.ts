/* GET /api/v1/index/{series}/history — every published day, latest revision per day.
   Licensed (05 §5; Q-F7): without an active licence row for the caller's organisation the answer
   is a 402-style JSON body naming the tiers, never an empty list. A verified customer sees the
   chart on screen and still gets 402 here: the machine feed is what the licence sells.

   The licence used is the caller's own seat's, in a session that is the person's own and holds
   something (`licenceSeatOf`): an impersonated session (the eyes are te_staff's, C10) and a held
   one answer 402 like any unlicensed caller, before anything is read.

   The days are read in the caller's OWN tenant session (CHARTS-SPEC §2.4 M-1): the licence is
   checked here and again by `index.v_licensed_history` (0707), which returns every day only to a
   licensed organisation and nothing to anyone else — a reader that forgot this check would get
   no day at all. */
import { jsonNoStore } from '@/app/api/v1/no-store'

import { licenceRequiredBody, licenceSeatOf, toApiPoint } from '@/lib/index/api'
import { getSession } from '@/lib/auth/session'
import { currentHeadline, hasHistoryLicence, history } from '@/lib/queries/index/public'
import { log } from '@/lib/log'

export const dynamic = 'force-dynamic'

export async function GET(_req: Request, { params }: { params: Promise<{ series: string }> }) {
  const { series } = await params
  try {
    const latest = await currentHeadline(series)
    if (!latest) return jsonNoStore({ error: 'not_found', methodology_version: null }, { status: 404 })
    const seat = licenceSeatOf(await getSession())
    const licensed = seat ? await hasHistoryLicence(seat.tenantId, seat.userId) : false
    if (!seat || !licensed) return jsonNoStore(licenceRequiredBody(latest.methodologyVersion), { status: 402 })
    const points = await history(seat.tenantId, seat.userId, series)
    return jsonNoStore({ series: latest.code, methodology_version: latest.methodologyVersion, points: points.map(toApiPoint) })
  } catch (e) {
    log.error('index.api.history_failed', { series, error: e })
    return jsonNoStore({ error: 'unavailable', methodology_version: null }, { status: 503 })
  }
}
