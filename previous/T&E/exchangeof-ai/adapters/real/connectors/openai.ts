/* The OpenAI connector: the organization Usage and Costs API (Round 4 · Part 3 · Stage A, lane L10; CONNECT LIST row 26;
   plan "PART 3": "OpenAI admin key"; founder F5, pending).

   THE KEY. Like Anthropic, OpenAI reads usage and cost only with an ADMIN key (`sk-admin-…`), which can also manage the
   organisation; T&E reaches OpenAI through GET on two paths only (adapters/shared/http.ts `openai`:
   `/v1/organization/usage/<kind>` and `/v1/organization/costs`), and the probe says so: `writeCapable: true`,
   `egressGuard: 'get_only_allowlist'`. A project key (`sk-proj-…`) or a service-account key (`sk-svcacct-…`) is a request-path key: refused before any call.
   Any other key that is not the admin shape and reads nothing (a legacy `sk-…` user key) is reported as a request-path
   key too: the admin-key exception is for a key that proved a read, never for one that could not.

   THE CALLS (all GET, `Authorization: Bearer <admin key>`; times are unix seconds, `end_time` exclusive):
     usage  /v1/organization/usage/completions?start_time&end_time&bucket_width=1d&group_by=model&group_by=project_id
            → data[].{start_time, results[].{model, project_id, input_tokens, input_cached_tokens, output_tokens}}
     costs  /v1/organization/costs?start_time&end_time&bucket_width=1d&group_by=line_item&group_by=project_id
            → data[].{start_time, results[].{amount.{value, currency}, line_item ("<model>, input|output|cached input"),
              project_id}}
   One canonical row per cost line; its quantity is the usage report's tokens for the same day × project × model × side
   (uncached input = input − cached), else the cost in `usd` with a null class.

   NO STATED INVOICE: the Costs API is what is ingested; an invoice total from the same API would compare the ingest with
   itself. `statedInvoiceTotal` answers null.

   STAGE A. Requests and mappings are unit-tested (tests/unit/connectors/admin-key-connectors.test.ts) and replayed from SYNTHETIC
   fixtures (tests/contract/openai/); the send is `notBuiltSend` until stage H (F24). First drafts to confirm then: the
   repeated `group_by` spelling, the `line_item` text per side, and whether `amount.value` arrives as a number or a
   string (both are read through the decimal reader). */
import { ConnectorRefusedError, VendorHttpError } from '@/adapters/errors'
import { READ_ONLY_SCOPES } from '@/adapters/shared/providers'
import { addDaysToIsoDate } from '@/adapters/shared/time'
import type { CanonicalRow, FetchWindow, IsoDate, ProbeResult, ProviderConnector, SecretStore } from '@/adapters/types'
import type { BillingClass } from '@/domain/enums'
import { ZERO } from '@/domain/decimal'
import { arr, call, getOnlyEgress, isoDayOfUnix, nextDay, notBuiltSend, num, obj, str, unixSecondsOf, type ConnectorRequest, type ConnectorSend } from './shared'

export const OPENAI_API = 'https://api.openai.com'
export const OPENAI_ADMIN_PREFIX = 'sk-admin-'
/** Request-path shapes: a project key and a service-account key both call the models. Refused unseen. */
const REQUEST_PATH_PREFIXES = ['sk-proj-', 'sk-svcacct-'] as const
const isRequestPath = (k: string) => REQUEST_PATH_PREFIXES.some((p) => k.startsWith(p))
const PAGE_LIMIT = 31
const MAX_PAGES = 50

/** The side a cost line names after the model ("gpt-4o-2024-08-06, input"), and the class it is. */
export const OPENAI_SIDE_CLASS: Record<string, BillingClass> = {
  input: 'input_uncached',
  'cached input': 'input_cache_read',
  output: 'output_visible',
}

// ── the requests (pure) ───────────────────────────────────────────────────────────────────────────────────────────

const headers = (key: string) => ({ authorization: `Bearer ${key}`, accept: 'application/json' })

function windowQuery(w: { from: IsoDate; to: IsoDate; page?: string | null }, groupBy: readonly string[]): URLSearchParams {
  const q = new URLSearchParams({ start_time: String(unixSecondsOf(w.from)), end_time: String(unixSecondsOf(nextDay(w.to))), bucket_width: '1d', limit: String(PAGE_LIMIT) })
  for (const g of groupBy) q.append('group_by', g)
  if (w.page) q.set('page', w.page)
  return q
}

export function openaiUsageRequest(key: string, w: { from: IsoDate; to: IsoDate; page?: string | null }): ConnectorRequest {
  return { vendor: 'openai', method: 'GET', url: `${OPENAI_API}/v1/organization/usage/completions?${windowQuery(w, ['model', 'project_id']).toString()}`, headers: headers(key) }
}

export function openaiCostsRequest(key: string, w: { from: IsoDate; to: IsoDate; page?: string | null }): ConnectorRequest {
  return { vendor: 'openai', method: 'GET', url: `${OPENAI_API}/v1/organization/costs?${windowQuery(w, ['line_item', 'project_id']).toString()}`, headers: headers(key) }
}

// ── the answers (pure) ────────────────────────────────────────────────────────────────────────────────────────────

const bucketDay = (b: unknown): string | null => {
  const t = obj(b).start_time
  return typeof t === 'number' && Number.isFinite(t) ? isoDayOfUnix(t).slice(0, 10) : null
}
const keyOf = (d: string, project: string, model: string, side: string) => `${d}|${project}|${model}|${side}`

export function openaiUsageTokens(pages: readonly unknown[]): Map<string, string> {
  const out = new Map<string, string>()
  const add = (k: string, v: ReturnType<typeof num>) => {
    if (v === null || v.isNegative()) return
    out.set(k, (num(out.get(k)) ?? ZERO).plus(v).toString())
  }
  for (const page of pages) {
    for (const b of arr(obj(page).data)) {
      const d = bucketDay(b)
      if (!d) continue
      for (const r of arr(obj(b).results)) {
        const o = obj(r)
        const model = str(o.model) ?? ''
        const project = str(o.project_id) ?? 'default'
        const input = num(o.input_tokens)
        const cached = num(o.input_cached_tokens)
        if (input !== null) add(keyOf(d, project, model, 'input'), cached !== null ? input.minus(cached) : input)
        add(keyOf(d, project, model, 'cached input'), cached)
        add(keyOf(d, project, model, 'output'), num(o.output_tokens))
      }
    }
  }
  return out
}

/** "gpt-4o-2024-08-06, cached input" → { model, side }; a line with no side keeps its whole text as the model. */
export function openaiLineItem(lineItem: string): { model: string; side: string | null } {
  const i = lineItem.lastIndexOf(', ')
  if (i < 0) return { model: lineItem, side: null }
  return { model: lineItem.slice(0, i), side: lineItem.slice(i + 2).trim().toLowerCase() }
}

export function openaiRowsOf(costPages: readonly unknown[], usagePages: readonly unknown[]): CanonicalRow[] {
  const tokens = openaiUsageTokens(usagePages)
  const rows: CanonicalRow[] = []
  for (const page of costPages) {
    for (const b of arr(obj(page).data)) {
      const d = bucketDay(b)
      if (!d) continue
      for (const r of arr(obj(b).results)) {
        const o = obj(r)
        const amount = obj(o.amount)
        const cost = num(amount.value)
        if (cost === null) continue
        const project = str(o.project_id) ?? 'default'
        const item = str(o.line_item) ?? 'unattributed'
        const { model, side } = openaiLineItem(item)
        const cls = side ? (OPENAI_SIDE_CLASS[side] ?? null) : null
        const qty = cls && side ? num(tokens.get(keyOf(d, project, model, side))) : null
        rows.push({
          provider: 'openai',
          model,
          billingClass: qty ? cls : null,
          quantity: qty ?? cost,
          quantityUnit: qty ? 'token' : 'usd',
          cost,
          currency: (str(amount.currency) ?? 'usd').toUpperCase(),
          occurredAt: `${d}T00:00:00Z`,
          sourceLineId: `openai:${d}:${project}:${item}`,
          dimensions: { project_ref: project },
        })
      }
    }
  }
  return rows
}

export const nextPageOf = (page: unknown): string | null => (obj(page).has_more === true ? str(obj(page).next_page) : null)

// ── the connector ─────────────────────────────────────────────────────────────────────────────────────────────────

/** Stage A: refuse before the network. Stage H replaces this with `vendorSend` (./shared). */
const STAGE_H_SEND: ConnectorSend = notBuiltSend('ADAPTER_PROVIDERS')

export type OpenAiDeps = { secrets: SecretStore; today: () => IsoDate; send?: ConnectorSend }

async function allPages(send: ConnectorSend, build: (page: string | null) => ConnectorRequest): Promise<unknown[]> {
  const pages: unknown[] = []
  let page: string | null = null
  for (let i = 0; i < MAX_PAGES; i++) {
    const p = await call(send, build(page))
    pages.push(p)
    page = nextPageOf(p)
    if (!page) break
  }
  return pages
}

export function createOpenAiConnector(deps: OpenAiDeps): ProviderConnector {
  const send = deps.send ?? STAGE_H_SEND
  return {
    provider: 'openai',
    adapter: 'openai_admin_api',

    async probeScopes(secretName) {
      return deps.secrets.withSecret(secretName, async (key) => {
        const k = key.trim()
        if (isRequestPath(k)) return { scopes: [], writeCapable: false, requestPathKey: true, scopesVerified: false } satisfies ProbeResult
        const day = addDaysToIsoDate(deps.today(), -1)
        const [usageScope, costScope] = READ_ONLY_SCOPES.openai as readonly [string, string]
        const scopes: string[] = []
        for (const [scope, req] of [
          [usageScope, openaiUsageRequest(k, { from: day, to: day })],
          [costScope, openaiCostsRequest(k, { from: day, to: day })],
        ] as const) {
          try {
            await call(send, req)
            scopes.push(scope)
          } catch (e) {
            if (!(e instanceof VendorHttpError && (e.status === 401 || e.status === 403))) throw e
          }
        }
        const admin = k.startsWith(OPENAI_ADMIN_PREFIX)
        const result: ProbeResult = {
          scopes,
          writeCapable: admin ? true : 'unknown',
          // Not the admin shape and neither read worked: it is some other (inference) key. Refuse and discard it.
          requestPathKey: !admin && scopes.length === 0,
          scopesVerified: false,
          ...(getOnlyEgress('openai') ? { egressGuard: 'get_only_allowlist' as const } : {}),
        }
        return result
      })
    },

    async fetchWindow(secretName, from, to): Promise<FetchWindow> {
      return deps.secrets.withSecret(secretName, async (key) => {
        const k = key.trim()
        if (isRequestPath(k)) throw new ConnectorRefusedError('request_path_key', secretName)
        const usage = await allPages(send, (page) => openaiUsageRequest(k, { from, to, page }))
        const costs = await allPages(send, (page) => openaiCostsRequest(k, { from, to, page }))
        return { rows: openaiRowsOf(costs, usage), statementVersion: 1, earliestAvailable: null }
      })
    },

    async statedInvoiceTotal() {
      return null
    },
  }
}
