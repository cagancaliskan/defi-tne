/* The GCP connector: the customer's BigQuery billing export, read by T&E's own service account (Round 4 · Part 3 · Stage
   A, lane L10; CONNECT LIST rows 29 and 32; plan "PART 3": "GCP BigQuery billing export via service-account grant + WIF";
   deviation 3).

   KEYLESS ON BOTH SIDES. The customer grants T&E's connector service account (`GCP_CONNECTOR_SERVICE_ACCOUNT`) BigQuery
   Data Viewer on the dataset its Cloud Billing detailed export writes to; the account row keeps `{mode: 'gcp_wif',
   projectId, datasetId, tableId}` (0211). T&E holds no service-account key: the deployment's Vercel OIDC token is
   exchanged at Google's STS through Workload Identity Federation (`GCP_WORKLOAD_IDENTITY_PROVIDER`), the federated token
   impersonates the connector service account for a 15-minute BigQuery read-only token, and the query runs — and is
   billed — in T&E's own project (`GCP_BILLING_QUERY_PROJECT`).

   THE CALLS (adapters/shared/http.ts `gcp`, every one a POST that is a read by contract except the GET page):
     exchange     POST sts.googleapis.com/v1/token                                   (token exchange, the OIDC JWT)
     impersonate  POST iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/<sa>:generateAccessToken
     query        POST bigquery.googleapis.com/bigquery/v2/projects/<query project>/queries   (jobs.query, NAMED params)
     page         GET  bigquery.googleapis.com/bigquery/v2/projects/<query project>/queries/<jobId>?pageToken&location
   The table name cannot be a query parameter, so its three parts are checked against BigQuery's own identifier grammar
   (and 0211's CHECK) before they are written into the SQL; the window is two DATE parameters.

   HONEST ROWS. The export names a SKU, not a model and a side: the class is named only when the SKU says input or output
   and the unit is a token or character count; everything else is the cost (net of credits) in `usd` with a null class.
   The export is NOT backfilled — history starts the day the customer enabled it — so `earliestAvailable` is the first
   partition the table holds, asked of the table itself. No stated invoice (the export is what is ingested).

   Vertex attestation stays WEAK (CONNECT LIST row 32): no read surface for provisioned throughput is documented, so this
   connector is not asked about commitments at all (adapters/real/attestation.ts answers from the register's record).

   STAGE A. Requests and mappings are unit-tested (tests/unit/connectors/keyless-connectors.test.ts) and replayed from SYNTHETIC fixtures
   (tests/contract/gcp/); the send is `notBuiltSend` until stage H (F24). First drafts to confirm then: the SKU spellings
   for input/output, the units the export uses for Gemini (characters vs tokens), and credits netting. */
import { AdapterNotBuiltError, VendorHttpError } from '@/adapters/errors'
import { vercelOidcToken } from '@/adapters/real/aws/credentials'
import { addDaysToIsoDate } from '@/adapters/shared/time'
import type { CanonicalRow, FetchWindow, IsoDate, ProbeResult, ProviderConnection, ProviderConnector } from '@/adapters/types'
import type { BillingClass } from '@/domain/enums'
import { arr, call, connectionOf, notBuiltSend, num, obj, str, type ConnectorRequest, type ConnectorSend } from './shared'

type Env = Readonly<Record<string, string | undefined>>
type Export = Extract<ProviderConnection, { mode: 'gcp_wif' }>

export const GCP_STS = 'https://sts.googleapis.com/v1/token'
export const GCP_IAM = 'https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts'
export const BIGQUERY = 'https://bigquery.googleapis.com/bigquery/v2/projects'
export const BIGQUERY_READONLY = 'https://www.googleapis.com/auth/bigquery.readonly'
export const VERTEX_SERVICE = 'Vertex AI'
const MAX_PAGES = 50

// ── identifiers (pure) ────────────────────────────────────────────────────────────────────────────────────────────

const PROJECT = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/
const IDENT = /^[A-Za-z0-9_]{1,1024}$/
const WIF_PROVIDER = /^projects\/\d+\/locations\/global\/workloadIdentityPools\/[a-z0-9-]{4,32}\/providers\/[a-z0-9-]{4,32}$/
const SERVICE_ACCOUNT = /^[a-z][a-z0-9-]{4,28}[a-z0-9]@[a-z][a-z0-9-]{4,28}[a-z0-9]\.iam\.gserviceaccount\.com$/

/** The export's fully qualified table, refused unless every part is a BigQuery identifier (it is written into the SQL). */
export function exportTable(e: Export): string {
  if (!PROJECT.test(e.projectId) || !IDENT.test(e.datasetId) || !IDENT.test(e.tableId)) {
    throw new TypeError('gcp: the billing export table is not a BigQuery identifier (0211 connection)')
  }
  return `\`${e.projectId}.${e.datasetId}.${e.tableId}\``
}

/** T&E's own federation facts, or a refusal naming the missing variable. */
export function gcpIdentity(env: Env): { provider: string; serviceAccount: string; queryProject: string } {
  const provider = (env.GCP_WORKLOAD_IDENTITY_PROVIDER ?? '').trim()
  const serviceAccount = (env.GCP_CONNECTOR_SERVICE_ACCOUNT ?? '').trim()
  const queryProject = (env.GCP_BILLING_QUERY_PROJECT ?? '').trim()
  if (!provider || !serviceAccount || !queryProject) throw new AdapterNotBuiltError('GCP_WORKLOAD_IDENTITY_PROVIDER', 'unset (T&E\'s Workload Identity Federation, F24)')
  if (!WIF_PROVIDER.test(provider) || !SERVICE_ACCOUNT.test(serviceAccount) || !PROJECT.test(queryProject)) {
    throw new AdapterNotBuiltError('GCP_WORKLOAD_IDENTITY_PROVIDER', 'malformed (projects/<n>/locations/global/workloadIdentityPools/<pool>/providers/<p>; <sa>@<project>.iam.gserviceaccount.com)')
  }
  return { provider, serviceAccount, queryProject }
}

// ── the requests (pure) ───────────────────────────────────────────────────────────────────────────────────────────

export function gcpExchangeRequest(provider: string, subjectToken: string): ConnectorRequest {
  return {
    vendor: 'gcp',
    method: 'POST',
    url: GCP_STS,
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      grantType: 'urn:ietf:params:oauth:grant-type:token-exchange',
      audience: `//iam.googleapis.com/${provider}`,
      scope: 'https://www.googleapis.com/auth/cloud-platform',
      requestedTokenType: 'urn:ietf:params:oauth:token-type:access_token',
      subjectToken,
      subjectTokenType: 'urn:ietf:params:oauth:token-type:jwt',
    }),
  }
}

export function gcpImpersonateRequest(serviceAccount: string, federated: string): ConnectorRequest {
  return {
    vendor: 'gcp',
    method: 'POST',
    url: `${GCP_IAM}/${serviceAccount}:generateAccessToken`,
    headers: { authorization: `Bearer ${federated}`, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ scope: [BIGQUERY_READONLY], lifetime: '900s' }),
  }
}

/** The daily Vertex lines of the window, net of credits. Two DATE parameters; the table is a checked identifier. */
export function gcpUsageSql(table: string): string {
  return [
    'SELECT FORMAT_DATE(\'%Y-%m-%d\', DATE(usage_start_time)) AS day, sku.id AS sku_id, sku.description AS sku,',
    '       project.id AS project, usage.unit AS unit, currency,',
    '       CAST(SUM(usage.amount) AS STRING) AS quantity,',
    '       CAST(SUM(cost) + SUM(IFNULL((SELECT SUM(c.amount) FROM UNNEST(credits) c), 0)) AS STRING) AS cost',
    `  FROM ${table}`,
    ` WHERE service.description = '${VERTEX_SERVICE}' AND DATE(usage_start_time) BETWEEN @from AND @to`,
    ' GROUP BY day, sku_id, sku, project, unit, currency',
    ' ORDER BY day, sku_id, project',
  ].join('\n')
}

export function gcpEarliestSql(table: string): string {
  return `SELECT FORMAT_DATE('%Y-%m-%d', MIN(_PARTITIONDATE)) AS earliest FROM ${table}`
}

export function gcpQueryRequest(queryProject: string, token: string, sql: string, params: { from?: IsoDate; to?: IsoDate } = {}): ConnectorRequest {
  const queryParameters = Object.entries(params).map(([name, value]) => ({ name, parameterType: { type: 'DATE' }, parameterValue: { value } }))
  return {
    vendor: 'gcp',
    method: 'POST',
    url: `${BIGQUERY}/${queryProject}/queries`,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ query: sql, useLegacySql: false, parameterMode: 'NAMED', queryParameters, timeoutMs: 20_000, maxResults: 10_000 }),
  }
}

export function gcpPageRequest(queryProject: string, token: string, job: { jobId: string; location: string | null }, pageToken: string | null): ConnectorRequest {
  const q = new URLSearchParams({ maxResults: '10000', timeoutMs: '20000' })
  if (job.location) q.set('location', job.location)
  if (pageToken) q.set('pageToken', pageToken)
  return { vendor: 'gcp', method: 'GET', url: `${BIGQUERY}/${queryProject}/queries/${encodeURIComponent(job.jobId)}?${q.toString()}`, headers: { authorization: `Bearer ${token}`, accept: 'application/json' } }
}

// ── the answers (pure) ────────────────────────────────────────────────────────────────────────────────────────────

/** A jobs.query / getQueryResults page → rows as name → value strings (BigQuery's `f[].v`, named by `schema.fields`). */
export function bigQueryRecords(page: unknown): Record<string, string | null>[] {
  const o = obj(page)
  const names = arr(obj(o.schema).fields).map((f) => str(obj(f).name) ?? '')
  return arr(o.rows).map((r) => {
    const cells = arr(obj(r).f)
    const out: Record<string, string | null> = {}
    names.forEach((n, i) => {
      const v = obj(cells[i]).v
      out[n] = typeof v === 'string' ? v : v === null || v === undefined ? null : String(v)
    })
    return out
  })
}

export function gcpSkuClass(sku: string, unit: string): BillingClass | null {
  const s = sku.toLowerCase()
  const countable = /^(count|tokens?|characters?|1k characters|1k tokens)$/i.test(unit.trim())
  if (!countable) return null
  if (/\b(cached|cache)\b/.test(s) && /\binput\b/.test(s)) return 'input_cache_read'
  if (/\binput\b/.test(s)) return 'input_uncached'
  if (/\boutput\b/.test(s)) return 'output_visible'
  return null
}

export function gcpRowsOf(pages: readonly unknown[], e: Export): CanonicalRow[] {
  const rows: CanonicalRow[] = []
  for (const page of pages) {
    for (const r of bigQueryRecords(page)) {
      const d = r.day
      const cost = num(r.cost)
      if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d) || cost === null) continue
      const sku = r.sku ?? 'unattributed'
      const unit = r.unit ?? ''
      const qty = num(r.quantity)
      const cls = gcpSkuClass(sku, unit)
      const tokens = cls && qty !== null && !qty.isNegative() ? qty : null
      const project = r.project ?? e.projectId
      rows.push({
        provider: 'google_vertex',
        model: sku,
        billingClass: tokens ? cls : null,
        quantity: tokens ?? cost,
        quantityUnit: tokens ? 'token' : 'usd',
        cost,
        currency: (r.currency ?? 'USD').toUpperCase(),
        occurredAt: `${d}T00:00:00Z`,
        sourceLineId: `gcp:${e.projectId}.${e.datasetId}.${e.tableId}:${d}:${project}:${r.sku_id ?? sku}:${unit}`,
        dimensions: { project_ref: project },
      })
    }
  }
  return rows
}

const jobOf = (page: unknown): { jobId: string; location: string | null } | null => {
  const ref = obj(obj(page).jobReference)
  const jobId = str(ref.jobId)
  return jobId ? { jobId, location: str(ref.location) } : null
}

// ── the connector ─────────────────────────────────────────────────────────────────────────────────────────────────

/** Stage A: refuse before the network. Stage H replaces this with `vendorSend` (./shared). */
const STAGE_H_SEND: ConnectorSend = notBuiltSend('ADAPTER_PROVIDERS')

export type GcpDeps = { env?: Env; today: () => IsoDate; send?: ConnectorSend; oidcToken?: () => string | null }

/** Vercel OIDC → Google STS → the connector service account's BigQuery read-only token. */
export async function gcpAccessToken(send: ConnectorSend, env: Env, oidcToken: () => string | null): Promise<{ token: string; queryProject: string }> {
  const id = gcpIdentity(env)
  const subject = oidcToken()
  if (!subject) throw new AdapterNotBuiltError('GCP_WORKLOAD_IDENTITY_PROVIDER', 'no Vercel OIDC token in this process (deployments and `vercel env pull` provide one)')
  const federated = str((await call(send, gcpExchangeRequest(id.provider, subject))).access_token)
  if (!federated) throw new VendorHttpError('gcp', 502, null, false)
  const token = str((await call(send, gcpImpersonateRequest(id.serviceAccount, federated))).accessToken)
  if (!token) throw new VendorHttpError('gcp', 502, null, false)
  return { token, queryProject: id.queryProject }
}

export function createGcpConnector(deps: GcpDeps): ProviderConnector {
  const send = deps.send ?? STAGE_H_SEND
  const env = deps.env ?? process.env
  const oidc = deps.oidcToken ?? (() => vercelOidcToken(env))

  /** One query, every page of it (a job not complete on the first answer is read through its pages). */
  async function query(auth: { token: string; queryProject: string }, sql: string, params: { from?: IsoDate; to?: IsoDate }): Promise<unknown[]> {
    const pages: unknown[] = []
    let page: unknown = await call(send, gcpQueryRequest(auth.queryProject, auth.token, sql, params))
    for (let i = 0; i < MAX_PAGES; i++) {
      const complete = obj(page).jobComplete !== false
      if (complete) pages.push(page)
      const token = complete ? str(obj(page).pageToken) : null
      const job = jobOf(page)
      if (complete && !token) break
      if (!job) break
      page = await call(send, gcpPageRequest(auth.queryProject, auth.token, job, token))
    }
    return pages
  }

  return {
    provider: 'google_vertex',
    adapter: 'gcp_billing_export',

    async probeScopes(_secretName, connection) {
      const e = connectionOf(connection, 'gcp_wif', 'gcp_billing_export')
      const auth = await gcpAccessToken(send, env, oidc)
      const day = addDaysToIsoDate(deps.today(), -1)
      const scopes: string[] = []
      try {
        await query(auth, gcpUsageSql(exportTable(e)), { from: day, to: day })
        scopes.push('bigquery.dataViewer')
      } catch (err) {
        if (!(err instanceof VendorHttpError && (err.status === 401 || err.status === 403 || err.status === 404))) throw err
      }
      return { scopes, writeCapable: 'unknown', requestPathKey: false, scopesVerified: false } satisfies ProbeResult
    },

    async fetchWindow(_secretName, from, to, connection): Promise<FetchWindow> {
      const e = connectionOf(connection, 'gcp_wif', 'gcp_billing_export')
      const table = exportTable(e)
      const auth = await gcpAccessToken(send, env, oidc)
      const pages = await query(auth, gcpUsageSql(table), { from, to })
      const earliest = bigQueryRecords((await query(auth, gcpEarliestSql(table), {}))[0])[0]?.earliest ?? null
      return { rows: gcpRowsOf(pages, e), statementVersion: 1, earliestAvailable: earliest && /^\d{4}-\d{2}-\d{2}$/.test(earliest) ? earliest : null }
    },

    async statedInvoiceTotal() {
      return null
    },
  }
}
