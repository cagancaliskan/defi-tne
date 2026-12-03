/* The Anthropic connector: the Admin API's usage and cost reports (Round 4 · Part 3 · Stage A, lane L10; CONNECT LIST
   row 25; plan "PART 3": "Anthropic admin key usage+cost"; founder F5, pending: "Anthropic/OpenAI admin keys under the
   GET-only allowlist").

   THE KEY. Anthropic has no read-only key for usage: the Admin API takes an ADMIN key (`sk-ant-admin01-…`), which can also
   manage the organisation. T&E accepts one only because it can reach Anthropic through nothing but GET on two paths
   (adapters/shared/http.ts `anthropic`: `/v1/organizations/usage_report/messages` and `/v1/organizations/cost_report`);
   the probe says so honestly — `writeCapable: true`, `egressGuard: 'get_only_allowlist'` — and the connect flow's F5
   rule admits it on that ground alone (lib/actions/register/connect-core.ts `writeRefused`). The key lives in the
   secret store under the account's `secret_name`; it is read inside `SecretStore.withSecret` and never leaves it.

   THE CALLS (all GET, `x-api-key` + `anthropic-version: 2023-06-01`):
     usage  /v1/organizations/usage_report/messages?starting_at&ending_at&bucket_width=1d&group_by[]=model&group_by[]=workspace_id
            → data[].{starting_at, results[].{model, workspace_id, uncached_input_tokens, cache_read_input_tokens,
              cache_creation.{ephemeral_5m_input_tokens, ephemeral_1h_input_tokens}, output_tokens}}; paged by `page`
     cost   /v1/organizations/cost_report?starting_at&ending_at&group_by[]=workspace_id&group_by[]=description
            → data[].{starting_at, results[].{amount (decimal string, CENTS), currency, model, token_type, cost_type,
              workspace_id, description}}; paged by `page`
   One canonical row per cost line (day × workspace × model × token type × description/tier/context/geo): the cost is
   the cost report's, the quantity the usage report's tokens for the same key — or, when the usage report has no such
   key (web search, code execution) or the key holds more than one cost line (standard vs batch, long context: the
   usage report cannot split its tokens between them), the cost in `usd` with a null class rather than an invented or
   repeated quantity.

   NO STATED INVOICE. Anthropic publishes no invoice through the Admin API, so `statedInvoiceTotal` answers null: summing
   the cost report again would compare the ingest with itself (the tautology Part 3 removes elsewhere). Check 10 for an
   Anthropic account comes from the customer's invoice CSV.

   STAGE A. Every request and mapping is built and unit-tested (tests/unit/connectors/admin-key-connectors.test.ts) and replayed
   from hand-written fixtures (tests/contract/anthropic/, source SYNTHETIC); the send is `notBuiltSend` until stage H
   (F24), which swaps `STAGE_H_SEND` for `vendorSend`. First drafts to confirm then: the cost `amount` unit (cents, per
   the reference), the token_type spellings, and the page cursor field (`next_page`). */
import { ConnectorRefusedError, VendorHttpError } from '@/adapters/errors'
import type { CanonicalRow, FetchWindow, IsoDate, ProbeResult, ProviderConnector, SecretStore } from '@/adapters/types'
import { READ_ONLY_SCOPES } from '@/adapters/shared/providers'
import { addDaysToIsoDate } from '@/adapters/shared/time'
import type { BillingClass } from '@/domain/enums'
import { arr, call, fromMinor, getOnlyEgress, nextDay, notBuiltSend, num, obj, str, type ConnectorRequest, type ConnectorSend } from './shared'

export const ANTHROPIC_API = 'https://api.anthropic.com'
export const ANTHROPIC_VERSION = '2023-06-01'
/** The admin-key prefix (Anthropic's documented shape). A request-path key is `sk-ant-api03-` and is refused unseen. */
export const ANTHROPIC_ADMIN_PREFIX = 'sk-ant-admin01-'
const REQUEST_PATH_PREFIX = 'sk-ant-api03-'
const PAGE_LIMIT = 31
const MAX_PAGES = 50

/** The token types the cost report names, and the class each is (16 §7). */
export const ANTHROPIC_TOKEN_CLASS: Record<string, BillingClass> = {
  uncached_input_tokens: 'input_uncached',
  cache_read_input_tokens: 'input_cache_read',
  'cache_creation.ephemeral_5m_input_tokens': 'input_cache_write_5m',
  'cache_creation.ephemeral_1h_input_tokens': 'input_cache_write_1h',
  output_tokens: 'output_visible',
}

// ── the requests (pure) ───────────────────────────────────────────────────────────────────────────────────────────

function headers(key: string): Record<string, string> {
  return { 'x-api-key': key, 'anthropic-version': ANTHROPIC_VERSION, accept: 'application/json' }
}

/** `from`/`to` are inclusive days; the API's `ending_at` is exclusive. */
export function anthropicUsageRequest(key: string, w: { from: IsoDate; to: IsoDate; page?: string | null }): ConnectorRequest {
  const q = new URLSearchParams({ starting_at: `${w.from}T00:00:00Z`, ending_at: `${nextDay(w.to)}T00:00:00Z`, bucket_width: '1d', limit: String(PAGE_LIMIT) })
  q.append('group_by[]', 'model')
  q.append('group_by[]', 'workspace_id')
  if (w.page) q.set('page', w.page)
  return { vendor: 'anthropic', method: 'GET', url: `${ANTHROPIC_API}/v1/organizations/usage_report/messages?${q.toString()}`, headers: headers(key) }
}

export function anthropicCostRequest(key: string, w: { from: IsoDate; to: IsoDate; page?: string | null }): ConnectorRequest {
  const q = new URLSearchParams({ starting_at: `${w.from}T00:00:00Z`, ending_at: `${nextDay(w.to)}T00:00:00Z`, limit: String(PAGE_LIMIT) })
  q.append('group_by[]', 'workspace_id')
  q.append('group_by[]', 'description')
  if (w.page) q.set('page', w.page)
  return { vendor: 'anthropic', method: 'GET', url: `${ANTHROPIC_API}/v1/organizations/cost_report?${q.toString()}`, headers: headers(key) }
}

// ── the answers (pure) ────────────────────────────────────────────────────────────────────────────────────────────

const dayOf = (v: unknown): string | null => {
  const s = str(v)
  return s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null
}
const keyOf = (d: string, workspace: string, model: string, tokenType: string) => `${d}|${workspace}|${model}|${tokenType}`

/** Every usage bucket's tokens, keyed by day × workspace × model × token type. */
export function anthropicUsageTokens(pages: readonly unknown[]): Map<string, string> {
  const out = new Map<string, string>()
  for (const page of pages) {
    for (const bucket of arr(obj(page).data)) {
      const d = dayOf(obj(bucket).starting_at)
      if (!d) continue
      for (const r of arr(obj(bucket).results)) {
        const o = obj(r)
        const model = str(o.model) ?? ''
        const ws = str(o.workspace_id) ?? 'default'
        const cc = obj(o.cache_creation)
        const pairs: [string, unknown][] = [
          ['uncached_input_tokens', o.uncached_input_tokens],
          ['cache_read_input_tokens', o.cache_read_input_tokens],
          ['cache_creation.ephemeral_5m_input_tokens', cc.ephemeral_5m_input_tokens],
          ['cache_creation.ephemeral_1h_input_tokens', cc.ephemeral_1h_input_tokens],
          ['output_tokens', o.output_tokens],
        ]
        for (const [t, v] of pairs) {
          const n = num(v)
          if (n === null) continue
          const k = keyOf(d, ws, model, t)
          out.set(k, num(out.get(k))?.plus(n).toString() ?? n.toString())
        }
      }
    }
  }
  return out
}

/** What tells two cost lines on the same day × workspace × model × token type apart: the cost report is grouped by
 *  description, so a standard and a batch tier, a long context or another inference geo arrive as separate lines. */
function lineDistinguisher(o: Record<string, unknown>): string {
  return [str(o.description), str(o.service_tier), str(o.context_window), str(o.inference_geo)].filter((v): v is string => v !== null && v !== '').join('|')
}

/** The cost report's lines as canonical rows, each with the usage report's tokens when they share its key.
 *
 *  The usage report is grouped by model and workspace only, so its tokens belong to the KEY, not to a line. When one key
 *  holds several cost lines (tiers, long context, geo), copying the key's tokens onto each would count them more than once:
 *  those lines carry their cost in `usd` with a null class instead, and the lines are told apart in `sourceLineId`. */
export function anthropicRowsOf(costPages: readonly unknown[], usagePages: readonly unknown[]): CanonicalRow[] {
  const tokens = anthropicUsageTokens(usagePages)
  const lines: { d: string; o: Record<string, unknown>; cost: NonNullable<ReturnType<typeof fromMinor>>; key: string }[] = []
  const perKey = new Map<string, number>()
  for (const page of costPages) {
    for (const bucket of arr(obj(page).data)) {
      const d = dayOf(obj(bucket).starting_at)
      if (!d) continue
      for (const r of arr(obj(bucket).results)) {
        const o = obj(r)
        const cost = fromMinor(o.amount)
        if (cost === null) continue
        const key = keyOf(d, str(o.workspace_id) ?? 'default', str(o.model) ?? '', str(o.token_type) ?? '')
        perKey.set(key, (perKey.get(key) ?? 0) + 1)
        lines.push({ d, o, cost, key })
      }
    }
  }
  const rows: CanonicalRow[] = []
  const seen = new Map<string, number>()
  for (const { d, o, cost, key } of lines) {
    const model = str(o.model) ?? ''
    const ws = str(o.workspace_id) ?? 'default'
    const tokenType = str(o.token_type) ?? ''
    const cls = ANTHROPIC_TOKEN_CLASS[tokenType] ?? null
    const qty = cls && perKey.get(key) === 1 ? num(tokens.get(key)) : null
    const extra = lineDistinguisher(o)
    const base = `anthropic:${d}:${ws}:${model}:${tokenType || (str(o.cost_type) ?? 'other')}${extra ? `:${extra}` : ''}`
    // Identical lines in every field we can see would collide at ingest (one silently dropped): number them.
    const n = (seen.get(base) ?? 0) + 1
    seen.set(base, n)
    rows.push({
      provider: 'anthropic',
      model: model || (str(o.description) ?? 'unattributed'),
      billingClass: qty ? cls : null,
      quantity: qty ?? cost,
      quantityUnit: qty ? 'token' : 'usd',
      cost,
      currency: (str(o.currency) ?? 'USD').toUpperCase(),
      occurredAt: `${d}T00:00:00Z`,
      sourceLineId: n === 1 ? base : `${base}#${n}`,
      dimensions: { project_ref: ws, ...(str(o.description) ? { description: str(o.description)! } : {}) },
    })
  }
  return rows
}

export const nextPageOf = (page: unknown): string | null => (obj(page).has_more === true ? str(obj(page).next_page) : null)

// ── the connector ─────────────────────────────────────────────────────────────────────────────────────────────────

/** Stage A: refuse before the network. Stage H replaces this with `vendorSend` (./shared). */
const STAGE_H_SEND: ConnectorSend = notBuiltSend('ADAPTER_PROVIDERS')

/** `today` is the business day the probe's one-day window ends on (injected: nothing under adapters/ reads the clock). */
export type AnthropicDeps = { secrets: SecretStore; today: () => IsoDate; send?: ConnectorSend }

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

export function createAnthropicConnector(deps: AnthropicDeps): ProviderConnector {
  const send = deps.send ?? STAGE_H_SEND
  return {
    provider: 'anthropic',
    adapter: 'anthropic_admin_api',

    /** Honest: the key's shape says what it can do (an admin key administers); the two reads say what works here. */
    async probeScopes(secretName) {
      return deps.secrets.withSecret(secretName, async (key) => {
        const k = key.trim()
        if (k.startsWith(REQUEST_PATH_PREFIX)) return { scopes: [], writeCapable: false, requestPathKey: true, scopesVerified: false } satisfies ProbeResult
        // The probe asks for yesterday only: it proves each read works and fetches almost nothing.
        const day = addDaysToIsoDate(deps.today(), -1)
        const scopes: string[] = []
        const [usageScope, costScope] = READ_ONLY_SCOPES.anthropic as readonly [string, string]
        for (const [scope, req] of [
          [usageScope, anthropicUsageRequest(k, { from: day, to: day })],
          [costScope, anthropicCostRequest(k, { from: day, to: day })],
        ] as const) {
          try {
            await call(send, req)
            scopes.push(scope)
          } catch (e) {
            // 401/403: this read is not granted. Anything else (unreachable, not built) is the probe's failure.
            if (!(e instanceof VendorHttpError && (e.status === 401 || e.status === 403))) throw e
          }
        }
        const admin = k.startsWith(ANTHROPIC_ADMIN_PREFIX)
        const result: ProbeResult = {
          scopes,
          writeCapable: admin ? true : 'unknown',
          // Not the admin shape and neither read worked (a session key, a console key): refuse and discard it.
          requestPathKey: !admin && scopes.length === 0,
          scopesVerified: false,
          ...(getOnlyEgress('anthropic') ? { egressGuard: 'get_only_allowlist' as const } : {}),
        }
        return result
      })
    },

    async fetchWindow(secretName, from, to): Promise<FetchWindow> {
      return deps.secrets.withSecret(secretName, async (key) => {
        const k = key.trim()
        if (k.startsWith(REQUEST_PATH_PREFIX)) throw new ConnectorRefusedError('request_path_key', secretName)
        const usage = await allPages(send, (page) => anthropicUsageRequest(k, { from, to, page }))
        const cost = await allPages(send, (page) => anthropicCostRequest(k, { from, to, page }))
        // Anthropic restates by re-answering the same window: one version per fetch, the ingest's natural key decides.
        return { rows: anthropicRowsOf(cost, usage), statementVersion: 1, earliestAvailable: null }
      })
    },

    async statedInvoiceTotal() {
      return null
    },
  }
}
