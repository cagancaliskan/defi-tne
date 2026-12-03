/* The Azure connector and Azure's two attestation reads (Round 4 · Part 3 · Stage A, lane L10; CONNECT LIST rows 27 and
   30; plan "PART 3": "Azure multi-tenant Entra app + Cost Management Reader + Reservations Reader"; deviation 3).

   KEYLESS FOR THE CUSTOMER. Nothing is pasted. The customer's Entra admin consents to T&E's multi-tenant app and assigns
   it Cost Management Reader (and Reservations Reader for a PTU reservation) on the subscriptions it names; the account
   row keeps only those facts (`register.provider_account.connection`, 0211: `{mode: 'entra_consent', tenantId,
   subscriptionIds}`). T&E signs in AS ITS OWN APP into the customer's directory with the client-credentials grant —
   `AZURE_CONNECTOR_CLIENT_ID` / `AZURE_CONNECTOR_CLIENT_SECRET` are T&E's environment, never the customer's and never in
   the database (the secret is read here from the environment the deployment holds; Vercel encrypts it).

   THE CALLS (adapters/shared/http.ts `azure`):
     token        POST login.microsoftonline.com/<customer tenant>/oauth2/v2.0/token   client_credentials, scope ARM
     cost         POST management.azure.com/subscriptions/<sub>/providers/Microsoft.CostManagement/query
                  ?api-version=2023-11-01 — a READ by contract (the query is the body); ActualCost, Daily, grouped by
                  meter sub-category, meter, unit of measure and resource, filtered to the AI services; paged by
                  `properties.nextLink` (the same path with a `$skiptoken`)
     reservation  GET  management.azure.com/providers/Microsoft.Capacity/reservationOrders/<o>/reservations/<r>
                  ?api-version=2022-11-01 — the PTU reservation (attestation, strong)
     deployment   GET  management.azure.com/subscriptions/…/accounts/<a>/deployments/<d>?api-version=2024-10-01 — a
                  provisioned deployment's capacity (attestation, strong)

   HONEST ROWS. A Cost Management line has a meter, not a model and a token side: the class is named only when the meter
   says input, cached input or output; the quantity is in tokens only when the unit of measure is a token count;
   everything else is the cost in `usd` with a null class (05 §2.2.3). No stated invoice: Cost Management is what is
   ingested (`statedInvoiceTotal` null).

   HONEST PROBE. The probe signs in and runs one day of the cost query (→ `cost_management.reader`) and lists the
   reservation orders (→ `reservation.utilization.read`). It cannot see which OTHER roles the customer assigned the app
   without reading role assignments (not on the allowlist), so `writeCapable: 'unknown'` and `scopesVerified: false`.

   STAGE A. Requests and mappings are unit-tested (tests/unit/connectors/keyless-connectors.test.ts) and replayed from SYNTHETIC fixtures
   (tests/contract/azure/); the send is `notBuiltSend` until stage H (F24). First drafts to confirm then: the ServiceName
   filter values for Foundry/OpenAI meters, the meter-name spellings for input/output/cached, the api-versions, and the
   reservation's `displayProvisioningState` values. */
import { AdapterNotBuiltError, VendorHttpError } from '@/adapters/errors'
import { addDaysToIsoDate } from '@/adapters/shared/time'
import type { AttestationSnapshot, CanonicalRow, FetchWindow, IsoDate, ProbeResult, ProviderConnection, ProviderConnector } from '@/adapters/types'
import type { BillingClass } from '@/domain/enums'
import type { Decimal } from '@/domain/decimal'
import { arr, call, connectionOf, notBuiltSend, num, obj, str, type ConnectorRequest, type ConnectorSend } from './shared'

type Env = Readonly<Record<string, string | undefined>>
type Entra = Extract<ProviderConnection, { mode: 'entra_consent' }>

export const AZURE_LOGIN = 'https://login.microsoftonline.com'
export const AZURE_ARM = 'https://management.azure.com'
export const COST_API_VERSION = '2023-11-01'
export const RESERVATION_API_VERSION = '2022-11-01'
export const DEPLOYMENT_API_VERSION = '2024-10-01'
/** The services whose meters are AI usage (first draft; stage H confirms against T&E's own subscription). */
export const AZURE_AI_SERVICES = ['Cognitive Services', 'Foundry Models', 'Azure OpenAI'] as const
const MAX_PAGES = 50

// ── the requests (pure) ───────────────────────────────────────────────────────────────────────────────────────────

/** T&E's app, signing into the customer's directory. The client secret is T&E's own environment variable. */
export function azureTokenRequest(tenantId: string, app: { clientId: string; clientSecret: string }): ConnectorRequest {
  const body = new URLSearchParams({
    client_id: app.clientId,
    client_secret: app.clientSecret,
    scope: `${AZURE_ARM}/.default`,
    grant_type: 'client_credentials',
  })
  return {
    vendor: 'azure',
    method: 'POST',
    url: `${AZURE_LOGIN}/${encodeURIComponent(tenantId)}/oauth2/v2.0/token`,
    headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
    body: body.toString(),
  }
}

const bearer = (token: string) => ({ authorization: `Bearer ${token}`, accept: 'application/json' })

export function azureCostQueryBody(w: { from: IsoDate; to: IsoDate }): Record<string, unknown> {
  return {
    type: 'ActualCost',
    timeframe: 'Custom',
    timePeriod: { from: `${w.from}T00:00:00Z`, to: `${w.to}T23:59:59Z` },
    dataset: {
      granularity: 'Daily',
      aggregation: { totalCost: { name: 'Cost', function: 'Sum' }, totalQuantity: { name: 'UsageQuantity', function: 'Sum' } },
      grouping: [
        { type: 'Dimension', name: 'MeterSubCategory' },
        { type: 'Dimension', name: 'Meter' },
        { type: 'Dimension', name: 'UnitOfMeasure' },
        { type: 'Dimension', name: 'ResourceId' },
      ],
      filter: { dimensions: { name: 'ServiceName', operator: 'In', values: [...AZURE_AI_SERVICES] } },
    },
  }
}

export function azureCostRequest(token: string, subscriptionId: string, w: { from: IsoDate; to: IsoDate }, nextLink?: string | null): ConnectorRequest {
  const url = nextLink ?? `${AZURE_ARM}/subscriptions/${encodeURIComponent(subscriptionId)}/providers/Microsoft.CostManagement/query?api-version=${COST_API_VERSION}`
  return { vendor: 'azure', method: 'POST', url, headers: { ...bearer(token), 'content-type': 'application/json' }, body: JSON.stringify(azureCostQueryBody(w)) }
}

export function azureReservationOrdersRequest(token: string): ConnectorRequest {
  return { vendor: 'azure', method: 'GET', url: `${AZURE_ARM}/providers/Microsoft.Capacity/reservationOrders?api-version=${RESERVATION_API_VERSION}`, headers: bearer(token) }
}

/** `ref` is the reservation's ARM path (0213 kind azure_reservation). */
export function azureReservationRequest(token: string, ref: string): ConnectorRequest {
  return { vendor: 'azure', method: 'GET', url: `${AZURE_ARM}${ref}?api-version=${RESERVATION_API_VERSION}`, headers: bearer(token) }
}

/** `ref` is the deployment's ARM path (0213 kind azure_deployment). */
export function azureDeploymentRequest(token: string, ref: string): ConnectorRequest {
  return { vendor: 'azure', method: 'GET', url: `${AZURE_ARM}${ref}?api-version=${DEPLOYMENT_API_VERSION}`, headers: bearer(token) }
}

// ── the answers (pure) ────────────────────────────────────────────────────────────────────────────────────────────

export function azureTokenOf(answer: unknown): string {
  const t = str(obj(answer).access_token)
  if (!t) throw new VendorHttpError('azure', 502, null, false)
  return t
}

/** The meter's side, when the meter names one. */
export function azureMeterClass(meter: string): BillingClass | null {
  const m = meter.toLowerCase()
  if (/\bcached\b|cache[- ]?read/.test(m)) return 'input_cache_read'
  if (/\b(inp|input)\b/.test(m) || /-inp-|-inp\b/.test(m)) return 'input_uncached'
  if (/\b(outp|output)\b/.test(m) || /-outp-|-outp\b/.test(m)) return 'output_visible'
  return null
}

/** Tokens per unit of measure when the unit is a token count ("1K", "1M", "1K Tokens"); null otherwise. */
export function azureTokensPerUnit(unit: string): number | null {
  const u = unit.trim().toLowerCase()
  const m = /^(1|10|100)\s*([km])(\s*tokens?)?$/.exec(u)
  if (m) return Number.parseInt(m[1]!, 10) * (m[2] === 'k' ? 1_000 : 1_000_000)
  if (/^tokens?$/.test(u)) return 1
  return null
}

/** Cost Management's `UsageDate` (20261003) or an ISO string → `YYYY-MM-DD`. */
function usageDay(v: unknown): string | null {
  if (typeof v === 'number' && Number.isInteger(v)) {
    const s = String(v)
    return /^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : null
  }
  const s = str(v)
  return s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null
}

export function azureRowsOf(pages: readonly unknown[], subscriptionId: string): CanonicalRow[] {
  const rows: CanonicalRow[] = []
  for (const page of pages) {
    const p = obj(obj(page).properties)
    const cols = arr(p.columns).map((c) => str(obj(c).name) ?? '')
    const at = (name: string) => cols.findIndex((c) => c.toLowerCase() === name.toLowerCase())
    const iCost = at('Cost')
    const iQty = at('UsageQuantity')
    const iDay = at('UsageDate')
    const iSub = at('MeterSubCategory')
    const iMeter = at('Meter')
    const iUnit = at('UnitOfMeasure')
    const iRes = at('ResourceId')
    const iCcy = at('Currency')
    if (iCost < 0 || iDay < 0) continue
    for (const r of arr(p.rows)) {
      const row = arr(r)
      const cost = num(row[iCost])
      const d = usageDay(row[iDay])
      if (cost === null || !d) continue
      const meter = iMeter >= 0 ? (str(row[iMeter]) ?? '') : ''
      const sub = iSub >= 0 ? (str(row[iSub]) ?? '') : ''
      const unit = iUnit >= 0 ? (str(row[iUnit]) ?? '') : ''
      const resource = iRes >= 0 ? (str(row[iRes]) ?? '') : ''
      const perUnit = azureTokensPerUnit(unit)
      const qtyRaw = iQty >= 0 ? num(row[iQty]) : null
      const cls = azureMeterClass(meter)
      const tokens: Decimal | null = perUnit !== null && qtyRaw !== null && cls !== null ? qtyRaw.times(perUnit) : null
      rows.push({
        provider: 'azure_foundry',
        model: sub || meter || 'unattributed',
        billingClass: tokens ? cls : null,
        quantity: tokens ?? cost,
        quantityUnit: tokens ? 'token' : 'usd',
        cost,
        currency: ((iCcy >= 0 ? str(row[iCcy]) : null) ?? 'USD').toUpperCase(),
        occurredAt: `${d}T00:00:00Z`,
        sourceLineId: `azure:${subscriptionId}:${d}:${resource}:${meter}:${unit}`,
        dimensions: { ...(resource ? { resource_ref: resource } : {}), meter },
      })
    }
  }
  return rows
}

export const azureNextLinkOf = (page: unknown): string | null => str(obj(obj(page).properties).nextLink)

/** A reservation (Microsoft.Capacity) → the attestation's facts. `asOf` is the business instant. */
export function azureReservationSnapshot(ref: string, answer: unknown, asOf: string): Omit<AttestationSnapshot, 'polledAt' | 'hardFail'> {
  const p = obj(obj(answer).properties)
  const state = (str(p.displayProvisioningState) ?? str(p.provisioningState) ?? '').toLowerCase()
  const expiry = str(p.expiryDateTime) ?? (str(p.expiryDate) ? `${str(p.expiryDate)}T00:00:00Z` : null)
  const quantity = num(p.quantity)
  if (state === 'expired' || (expiry !== null && expiry <= asOf)) return { commitmentRef: ref, status: 'expired' }
  if (state !== 'succeeded') return { commitmentRef: ref, status: 'not_found' }
  return { commitmentRef: ref, status: 'active', ...(quantity ? { remaining: quantity, remainingUnit: 'PTU' } : {}) }
}

/** A provisioned deployment (Microsoft.CognitiveServices) → the attestation's facts. */
export function azureDeploymentSnapshot(ref: string, answer: unknown): Omit<AttestationSnapshot, 'polledAt' | 'hardFail'> {
  const o = obj(answer)
  const sku = obj(o.sku)
  const state = (str(obj(o.properties).provisioningState) ?? '').toLowerCase()
  const provisioned = /provisioned/i.test(str(sku.name) ?? '')
  const capacity = num(sku.capacity)
  if (state !== 'succeeded' || !provisioned) return { commitmentRef: ref, status: 'not_found' }
  return { commitmentRef: ref, status: 'active', ...(capacity ? { remaining: capacity, remainingUnit: 'PTU' } : {}) }
}

// ── the connector ─────────────────────────────────────────────────────────────────────────────────────────────────

/** Stage A: refuse before the network. Stage H replaces this with `vendorSend` (./shared). */
const STAGE_H_SEND: ConnectorSend = notBuiltSend('ADAPTER_PROVIDERS')

export type AzureDeps = { env?: Env; today: () => IsoDate; send?: ConnectorSend }

/** T&E's app credential, or a refusal naming the missing variable (never a value). */
export function azureApp(env: Env): { clientId: string; clientSecret: string } {
  const clientId = (env.AZURE_CONNECTOR_CLIENT_ID ?? '').trim()
  const clientSecret = (env.AZURE_CONNECTOR_CLIENT_SECRET ?? '').trim()
  if (!clientId || !clientSecret) throw new AdapterNotBuiltError('AZURE_CONNECTOR_CLIENT_ID', 'unset (T&E\'s multi-tenant Entra app, F24)')
  return { clientId, clientSecret }
}

/** Sign in as T&E's app into the customer's directory. */
export async function azureSignIn(send: ConnectorSend, env: Env, conn: Entra): Promise<string> {
  return azureTokenOf(await call(send, azureTokenRequest(conn.tenantId, azureApp(env))))
}

export function createAzureConnector(deps: AzureDeps): ProviderConnector {
  const send = deps.send ?? STAGE_H_SEND
  const env = deps.env ?? process.env

  async function costPages(token: string, sub: string, w: { from: IsoDate; to: IsoDate }): Promise<unknown[]> {
    const pages: unknown[] = []
    let next: string | null = null
    for (let i = 0; i < MAX_PAGES; i++) {
      const p = await call(send, azureCostRequest(token, sub, w, next))
      pages.push(p)
      next = azureNextLinkOf(p)
      if (!next) break
    }
    return pages
  }

  return {
    provider: 'azure_foundry',
    adapter: 'azure_cm_export',

    async probeScopes(_secretName, connection) {
      const conn = connectionOf(connection, 'entra_consent', 'azure_cm_export')
      const token = await azureSignIn(send, env, conn)
      const day = addDaysToIsoDate(deps.today(), -1)
      const scopes: string[] = []
      const tries: [string, ConnectorRequest][] = [
        ['cost_management.reader', azureCostRequest(token, conn.subscriptionIds[0]!, { from: day, to: day })],
        ['reservation.utilization.read', azureReservationOrdersRequest(token)],
      ]
      for (const [scope, req] of tries) {
        try {
          await call(send, req)
          scopes.push(scope)
        } catch (e) {
          if (!(e instanceof VendorHttpError && (e.status === 401 || e.status === 403))) throw e
        }
      }
      return { scopes, writeCapable: 'unknown', requestPathKey: false, scopesVerified: false } satisfies ProbeResult
    },

    async fetchWindow(_secretName, from, to, connection): Promise<FetchWindow> {
      const conn = connectionOf(connection, 'entra_consent', 'azure_cm_export')
      const token = await azureSignIn(send, env, conn)
      const rows: CanonicalRow[] = []
      for (const sub of conn.subscriptionIds) rows.push(...azureRowsOf(await costPages(token, sub, { from, to }), sub))
      return { rows, statementVersion: 1, earliestAvailable: null }
    },

    async statedInvoiceTotal() {
      return null
    },
  }
}
