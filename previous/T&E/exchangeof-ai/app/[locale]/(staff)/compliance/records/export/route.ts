/* GET /[locale]/compliance/records/export?view=<view> — one Records view as CSV (Wave 6, W6-L2,
   26 Sep 2026; w6-staff-merges.md §6.7; BUILD-SPEC-W3-7 §4.2). The examiner's download: Records'
   `⋯` › "Download CSV (this view)".

   THE GATES, IN ORDER, BEFORE ANY READ — the page's own, so the file and the page can never admit
   different seats:
     1. no session — 401;
     2. the compliance area and the Records read rule (lib/auth/page-read.ts `/compliance/records
        (/export)?`: the case readers and the halts readers). `areaRefusedInHandler` writes the
        page's own `compliance.access_denied` row, once per session and path; 403 with the bare code;
     3. the VIEW's own rule (`QUERY_READ`): the handler asks the gate about the Records page WITH the
        view, exactly as the page does (`/compliance/records?view=…`), so an officer or ops_admin
        asking for anything but Halts is refused with that view's row. Without `?view=` (or with an
        unknown one) the file is the first view the seat may read, as the page opens on.

   THE FILE is the machine form of the view (components/compliance/records-model.ts): snake_case
   keys, codes as codes, stored values at full precision, the same bytes in both locales — and only
   what the page shows the seat. A halt the seat reads as scope and times only exports those, with
   nulls for who, why and what it names (the read never selected them, ADR-0012).

   NOT AUDITED AS AN EXPORT. The audit catalogue (domain/audit/actions.ts) names no compliance
   export action and this lane may not add one; the security-round owner decides whether the
   download writes a row (hand-off). The refusals above are audited. */
import { areaRefusedInHandler } from '@/components/auth/customer-gate'
import {
  appealStates,
  csvText,
  decisionsCsv,
  haltsCsv,
  isRecordsView,
  limitRows,
  limitsCsv,
  penaltiesCsv,
  rulesCsv,
  screeningCsv,
  RECORDS_VIEWS,
  type CsvTable,
  type RecordsView,
} from '@/components/compliance/records-model'
import { can } from '@/lib/auth/access'
import { firstReadable } from '@/lib/auth/page-read'
import { getSession, type AppSession } from '@/lib/auth/session'
import { appeals } from '@/lib/queries/compliance/appeals'
import { cardCapUsage, concentrationSnapshot } from '@/lib/queries/compliance/concentration'
import { halts } from '@/lib/queries/compliance/halts'
import { ladderEvents } from '@/lib/queries/compliance/ladder'
import { decisions } from '@/lib/queries/compliance/records'
import { sanctionsView } from '@/lib/queries/compliance/sanctions'
import { tmTuningLog } from '@/lib/queries/compliance/tm'
import { routes, withQuery } from '@/lib/routes'

export const runtime = 'nodejs'

const NO_STORE = { 'Cache-Control': 'no-store' }

/** One view's rows, through the same reads the page draws them from. */
async function tableOf(view: RecordsView, session: AppSession): Promise<CsvTable> {
  switch (view) {
    case 'screening':
      return screeningCsv((await sanctionsView(session)).deltaRuns)
    case 'decisions':
      return decisionsCsv(await decisions(session, { limit: 500 }))
    case 'penalties': {
      const [events, filed] = await Promise.all([ladderEvents(session), appeals(session)])
      return penaltiesCsv(events, appealStates([...filed.open, ...filed.decided]))
    }
    case 'halts': {
      const data = await halts(session)
      return haltsCsv([...data.open, ...data.restored])
    }
    case 'limits': {
      const [snapshot, cards] = await Promise.all([concentrationSnapshot(session), cardCapUsage(session)])
      return limitsCsv(limitRows(snapshot.rows, cards), snapshot.asOf)
    }
    case 'rules':
      return rulesCsv(await tmTuningLog(session))
  }
}

export async function GET(request: Request): Promise<Response> {
  const session = await getSession()
  if (!session) return new Response('not signed in', { status: 401, headers: NO_STORE })
  if (await areaRefusedInHandler(session, routes.compliance.recordsExport)) {
    return new Response('permission_denied', { status: 403, headers: NO_STORE })
  }
  const asked = new URL(request.url).searchParams.get('view')
  const view = isRecordsView(asked) ? asked : (firstReadable(routes.compliance.records, 'view', RECORDS_VIEWS, (p) => can(session, p)) as RecordsView | null)
  if (view === null || (await areaRefusedInHandler(session, withQuery(routes.compliance.records, { view })))) {
    return new Response('permission_denied', { status: 403, headers: NO_STORE })
  }
  const table = await tableOf(view, session)
  return new Response(csvText(table), {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="compliance-records-${view}.csv"`,
      ...NO_STORE,
    },
  })
}
