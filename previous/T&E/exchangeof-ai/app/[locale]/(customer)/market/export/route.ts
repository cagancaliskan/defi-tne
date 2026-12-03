/* CSV export of one blotter tab (plan v4.1 §1.1 "Export", 22 Sep 2026).

     GET /{locale}/market/export?tab=transfers|requests|documents|money[&view=…]

   Views: transfers open|history (plan v4.2 §9.2 — default open, the tab label's rows),
   requests mine|quote, money settlements|invoices|journal; documents has none. The journal
   (v4.3, debt #33 — the ledger lines the retired /market/settlements page carried) has an
   honest CSV shape: a line is a debit XOR a credit (the ledger's CHECK), so each row is one
   line, its `side` as a code and its amount as the figure, its kind and a refund's reason as
   codes (`entry_kind`, `refund_reason` — debt #39) and its description word for word
   (blotter.ts `journalCsv`).

   The machine form of exactly what the tab shows: the tab's OWN read (the same helper in
   lib/queries/market/blotter.ts the tab body renders from — never a second query that could
   drift from it), every row rather than one page, enum codes untranslated (CLAUDE.md rule 10),
   decimals as the database's strings at full precision, the figure columns in fmt-v0's
   `CSV_COLUMNS` shape, `observed_at` the business clock's instant (lib/clock.ts — never the
   wall clock), and the file named `market-{tab}-{today}.csv` for the business day. The view
   is not in the name (the contract's shape); it is in every row of a view that has one
   (`transfers` and `requests` carry a `view` column) or in the columns themselves
   (settlement vs invoice).

   THE GATE IS THE AREA, NOT A VERB. The register's exports require `register.export`, which
   neither trading seat holds; what a market seat may read here is exactly what the workspace
   already shows it, so `marketGate` with no tier is the whole check (and every read below is
   tenant-bounded on its own — see the session shapes in blotter.ts).

   A CLOSED LIST, AND LOUD. The page falls back silently on a bad `?tab=` (a typo never 404s a
   reader); a file download must not — a script asking for `?tab=money&view=invoces` and
   receiving settlements would be handed the wrong ledger under the right name. So an unknown
   or repeated `tab`, or a `view` outside the tab's list, is a 400 naming the parameter. A
   missing `view` takes the tab's default, the same one the tab body takes. */
import { activeTenant, getSession } from '@/lib/auth/session'
import { can } from '@/lib/auth/access'
import { handlerAuditMeta } from '@/lib/auth/handler-audit'
import { clock } from '@/lib/clock'
import {
  documentsCsv,
  invoicesCsv,
  journalCsv,
  moneyView,
  readDocuments,
  readInvoices,
  readJournal,
  readRequestsMine,
  readRequestsQuote,
  readSettlements,
  readTransfers,
  requestsCsv,
  requestsView,
  settlementsCsv,
  transferRowsOf,
  transfersCsv,
  transfersView,
} from '@/lib/queries/market/blotter'
import { WORKSPACE_TABS, WORKSPACE_VIEWS, type WorkspaceTab } from '@/lib/queries/market/workspace-types'
import { routes } from '@/lib/routes'
import { writeAudit } from '@/lib/queries/auth/audit'
import { areaRefusedInHandler } from '@/components/auth/customer-gate'

export const runtime = 'nodejs'

function refuse(status: number, code: string): Response {
  return new Response(`${code}\n`, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } })
}

/** The single value of a query parameter; `undefined` when absent, `null` when repeated. */
function single(params: URLSearchParams, key: string): string | null | undefined {
  const all = params.getAll(key)
  if (all.length === 0) return undefined
  return all.length === 1 ? all[0] : null
}

export async function GET(request: Request): Promise<Response> {
  // Signed out answers 401 before anything else. Then the market area's own refusal — its
  // audit row written before any market read runs — WITHOUT marketGate: that renders a
  // translated E0, and a Route Handler cannot translate (areaRefusedInHandler's header).
  const session = await getSession()
  if (!session) return refuse(401, 'not_signed_in')
  if (await areaRefusedInHandler(session, routes.market.export)) return refuse(403, 'permission_denied')
  const tenant = session.orgType === 'customer' ? activeTenant(session) : null
  if (!tenant) return refuse(403, 'permission_denied')
  const gate = { session, tenant }

  const params = new URL(request.url).searchParams
  // An absent tab is the workspace's own default (the blotter opens on Transfers); a repeated
  // or unknown one is refused, so a script is never handed the wrong ledger under the right name.
  const rawTab = single(params, 'tab') ?? 'transfers'
  if (rawTab === null || !(WORKSPACE_TABS as readonly string[]).includes(rawTab)) return refuse(400, 'invalid_tab')
  const tab = rawTab as WorkspaceTab
  const rawView = single(params, 'view')
  if (rawView === null) return refuse(400, 'invalid_view')
  if (rawView !== undefined) {
    const allowed: readonly string[] = tab === 'documents' ? [] : WORKSPACE_VIEWS[tab]
    if (!allowed.includes(rawView)) return refuse(400, 'invalid_view')
  }

  const now = clock().iso()
  let body: string
  let rows = 0
  let view: string | null = null
  switch (tab) {
    case 'transfers': {
      // The view on screen, not the whole book: Open is what the tab label counts.
      const v = transfersView(rawView ?? null)
      const read = transferRowsOf(await readTransfers(gate.tenant, gate.session), v)
      view = v
      rows = read.length
      body = transfersCsv(read, v, now)
      break
    }
    case 'requests': {
      const v = requestsView(rawView ?? null, { request: can(gate.session, 'rfq.create'), quote: can(gate.session, 'quote.submit') })
      const book = v === 'mine' ? await readRequestsMine(gate.tenant, now) : await readRequestsQuote(gate.tenant, now)
      view = v
      rows = book.rows.length
      body = requestsCsv(book.rows, v, now)
      break
    }
    case 'documents':
      {
        const read = (await readDocuments(gate.tenant)).rows
        rows = read.length
        body = documentsCsv(read, now)
      }
      break
    case 'money': {
      const v = moneyView(rawView ?? null)
      view = v
      if (v === 'settlements') {
        const data = await readSettlements(gate.session)
        if (!data) return refuse(403, 'permission_denied')
        rows = data.settlements.length
        body = settlementsCsv(data.settlements, now)
      } else if (v === 'invoices') {
        const data = await readInvoices(gate.session)
        if (!data) return refuse(403, 'permission_denied')
        rows = data.invoices.length
        body = invoicesCsv(data.invoices, now)
      } else {
        // An `else` that read invoices is how `?view=journal` was handed the fee invoices the
        // moment the view list grew. So this arm is pinned to its one view: a fourth money
        // view fails to compile here instead of exporting the journal under its name.
        const journal: 'journal' = v
        view = journal
        const data = await readJournal(gate.session)
        if (!data) return refuse(403, 'permission_denied')
        rows = data.rows.length
        body = journalCsv(data.rows, now)
      }
      break
    }
  }

  // An export is data leaving the platform: recorded like the Register's three
  // (register/*/export/route.ts → 'register.export'), after the read and before the bytes.
  await writeAudit({
    tenantId: gate.tenant.tenantId,
    actorUserId: gate.session.userId,
    actorRole: gate.session.role,
    action: 'market.export',
    resource: `market_export:${tab}`,
    ip: gate.session.ip,
    meta: handlerAuditMeta(session, { rows, view }),
  })
  return new Response(body, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="market-${tab}-${clock().today()}.csv"`,
      'cache-control': 'no-store',
    },
  })
}
