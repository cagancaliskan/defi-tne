/* Sources: the provider accounts, their ingest history, and the refusals.

   PRD §2.2 (connect in under thirty minutes, read-only scope, the per-provider scoping
   instructions), §2.2.3 (the honest data-quality labels), §2.9 (one-click revoke, the
   180-day rotation reminder). Invariant 1 runs through every row: there is no credential
   column, only a `secret_name` pointer and, on a refusal, the prefix. */
import type { TenantContext } from '@/lib/auth/session'
import { asRegisterTenant, one, raw, rows, toIso, toIsoDate, type Num } from './sql'

export type SourceRow = {
  id: string
  provider: string
  displayName: string
  externalAccountId: string
  adapter: string
  secretName: string | null
  grantedScopes: string[]
  ingestEnabled: boolean
  earliestAvailable: string | null
  lastSuccessAt: string | null
  lastErrorCode: string | null
  credentialRotatedAt: string | null
  /** 05 §2.9: the reminder counts down from the last rotation. Null ⇒ never rotated. */
  rotationDueInDays: number | null
  revokedAt: string | null
  createdAt: string
  /** The latest ingest run for this account, which is what "health" means here. */
  lastRunAt: string | null
  lastRunStatus: string | null
  lastRunCompletenessPct: Num
  lastReconDeltaPct: Num
  /** PRD §2.8: no successful window for more than the stale window. */
  ingestStale: boolean
}

export type RefusalRow = {
  id: string
  provider: string | null
  reason: string
  keyPrefixDetected: string | null
  at: string
}

export type IngestRunRow = {
  id: string
  adapter: string
  providerAccountId: string | null
  periodStart: string | null
  periodEnd: string | null
  startedAt: string
  finishedAt: string | null
  status: string
  rowsIn: number
  rowsNew: number
  costDelta: Num
  currency: string
  statedInvoiceTotal: Num
  reconDeltaPct: Num
  statementVersion: number
  validationReport: { n: number; name: string; level: 'hard' | 'soft'; passed: boolean; detail: string }[]
  inputSha256: string | null
}

/** PRD §2.8 `ingest_stale`: "a provider_account contributing >5% of spend has no successful
 *  run in 48h". */
export const STALE_HOURS = 48
export const STALE_SPEND_SHARE = '0.05'
/** 05 §2.9: "rotate every 180 days" is the reminder, not an expiry. */
export const ROTATION_DAYS = 180

export async function listSources(ctx: TenantContext): Promise<SourceRow[]> {
  return asRegisterTenant(ctx, async (tx) => {
    const r = await rows<Record<string, unknown>>(
      tx,
      raw`
        select pa.id::text,
               pa.provider::text                        as provider,
               pa.display_name,
               pa.external_account_id,
               pa.adapter,
               pa.secret_name,
               pa.granted_scopes,
               pa.ingest_enabled,
               pa.earliest_available::text as earliest_available,
               pa.last_success_at,
               pa.last_error ->> 'code'                 as last_error_code,
               pa.credential_rotated_at,
               case when pa.credential_rotated_at is null then null
                    else ${ROTATION_DAYS} - (ops.today() - (pa.credential_rotated_at at time zone 'UTC')::date) end as rotation_due_in_days,
               pa.revoked_at,
               pa.created_at,
               (pa.revoked_at is null
                 and (pa.last_success_at is null
                      or pa.last_success_at < ops.now() - make_interval(hours => ${STALE_HOURS}))
                 and coalesce(sp.share, 1) > ${STALE_SPEND_SHARE}::numeric) as ingest_stale,
               lr.started_at                            as last_run_at,
               lr.status                                as last_run_status,
               lr.recon_delta_pct::text                 as last_recon_delta_pct,
               cp.completeness_pct::text                as last_run_completeness_pct
          from register.provider_account pa
          left join lateral (
            select ir.started_at, ir.status, ir.recon_delta_pct
              from register.ingest_run ir
             where ir.provider_account_id = pa.id and ir.recon_delta_pct is not null
             order by ir.period_start desc nulls last, ir.started_at desc
             limit 1
          ) lr on true
          left join lateral (
            select round(100.0 * count(*) filter (where u.class is not null) / nullif(count(*), 0), 2) as completeness_pct
              from register.usage_line_current u
             where u.provider_account_id = pa.id and u.occurred_on >= ops.today() - 30
          ) cp on true
          left join lateral (
            select sum(u.cost_usd_ref) filter (where u.provider_account_id = pa.id) / nullif(sum(u.cost_usd_ref), 0) as share
              from register.usage_line_current u
             where u.occurred_on >= ops.today() - 30
          ) sp on true
         order by pa.revoked_at nulls first, pa.provider, pa.display_name
      `,
    )
    return r.map((x) => ({
      id: String(x.id),
      provider: String(x.provider),
      displayName: String(x.display_name),
      externalAccountId: String(x.external_account_id),
      adapter: String(x.adapter),
      secretName: (x.secret_name as string | null) ?? null,
      grantedScopes: (x.granted_scopes as string[] | null) ?? [],
      ingestEnabled: Boolean(x.ingest_enabled),
      earliestAvailable: toIsoDate(x.earliest_available as string | null),
      lastSuccessAt: toIso(x.last_success_at as string | null),
      lastErrorCode: (x.last_error_code as string | null) ?? null,
      credentialRotatedAt: toIso(x.credential_rotated_at as string | null),
      rotationDueInDays: x.rotation_due_in_days === null || x.rotation_due_in_days === undefined ? null : Number.parseInt(String(x.rotation_due_in_days), 10),
      revokedAt: toIso(x.revoked_at as string | null),
      createdAt: toIso(x.created_at as string | null) ?? '',
      lastRunAt: toIso(x.last_run_at as string | null),
      lastRunStatus: (x.last_run_status as string | null) ?? null,
      lastRunCompletenessPct: (x.last_run_completeness_pct as Num) ?? null,
      lastReconDeltaPct: (x.last_recon_delta_pct as Num) ?? null,
      ingestStale: Boolean(x.ingest_stale),
    }))
  })
}

export async function sourceById(ctx: TenantContext, id: string): Promise<SourceRow | null> {
  const all = await listSources(ctx)
  return all.find((s) => s.id === id) ?? null
}

export async function listRefusals(ctx: TenantContext): Promise<RefusalRow[]> {
  return asRegisterTenant(ctx, async (tx) => {
    const r = await rows<Record<string, unknown>>(
      tx,
      raw`select id::text, provider::text as provider, reason, key_prefix_detected, at
            from register.connector_refusal order by at desc limit 50`,
    )
    return r.map((x) => ({
      id: String(x.id),
      provider: (x.provider as string | null) ?? null,
      reason: String(x.reason),
      keyPrefixDetected: (x.key_prefix_detected as string | null) ?? null,
      at: toIso(x.at as string | null) ?? '',
    }))
  })
}

export async function listIngestRuns(ctx: TenantContext, limit = 25): Promise<IngestRunRow[]> {
  return asRegisterTenant(ctx, (tx) => ingestRunsIn(tx, limit))
}

async function ingestRunsIn(tx: Parameters<typeof rows>[0], limit: number): Promise<IngestRunRow[]> {
  const r = await rows<Record<string, unknown>>(
    tx,
    raw`select id::text, adapter, provider_account_id::text, period_start::text as period_start, period_end::text as period_end,
               started_at, finished_at, status, rows_in, rows_new, cost_delta::text as cost_delta, currency,
               stated_invoice_total::text as stated_invoice_total, recon_delta_pct::text as recon_delta_pct, statement_version, validation_report, input_sha256
          from register.ingest_run order by started_at desc limit ${limit}`,
  )
  return r.map(mapIngestRun)
}

export function mapIngestRun(x: Record<string, unknown>): IngestRunRow {
  return {
    id: String(x.id),
    adapter: String(x.adapter),
    providerAccountId: (x.provider_account_id as string | null) ?? null,
    periodStart: toIsoDate(x.period_start as string | null),
    periodEnd: toIsoDate(x.period_end as string | null),
    startedAt: toIso(x.started_at as string | null) ?? '',
    finishedAt: toIso(x.finished_at as string | null),
    status: String(x.status),
    rowsIn: Number.parseInt(String(x.rows_in ?? '0'), 10),
    rowsNew: Number.parseInt(String(x.rows_new ?? '0'), 10),
    costDelta: (x.cost_delta as Num) ?? null,
    currency: String(x.currency ?? 'USD'),
    statedInvoiceTotal: (x.stated_invoice_total as Num) ?? null,
    reconDeltaPct: (x.recon_delta_pct as Num) ?? null,
    statementVersion: Number.parseInt(String(x.statement_version ?? '1'), 10),
    validationReport: Array.isArray(x.validation_report) ? (x.validation_report as IngestRunRow['validationReport']) : [],
    inputSha256: (x.input_sha256 as string | null) ?? null,
  }
}

export async function ingestRunById(ctx: TenantContext, id: string): Promise<IngestRunRow | null> {
  return asRegisterTenant(ctx, async (tx) => {
    const x = await one<Record<string, unknown>>(
      tx,
      raw`select id::text, adapter, provider_account_id::text, period_start::text as period_start, period_end::text as period_end,
                 started_at, finished_at, status, rows_in, rows_new, cost_delta::text as cost_delta, currency,
                 stated_invoice_total::text as stated_invoice_total, recon_delta_pct::text as recon_delta_pct, statement_version, validation_report, input_sha256
            from register.ingest_run where id = ${id}::uuid`,
    )
    return x ? mapIngestRun(x) : null
  })
}

/** The overview's ingest-health line: how many sources, how many stale, the worst month. */
export type IngestHealth = {
  sources: number
  stale: number
  revoked: number
  lastSuccessAt: string | null
  worstReconDeltaPct: Num
  blockedMonths: number
}

export async function ingestHealth(ctx: TenantContext): Promise<IngestHealth> {
  return asRegisterTenant(ctx, async (tx) => {
    const x = await one<Record<string, unknown>>(
      tx,
      raw`
        select (select count(*) from register.provider_account where revoked_at is null)::int as sources,
               (select count(*) from register.provider_account
                 where revoked_at is null
                   and (last_success_at is null or last_success_at < ops.now() - make_interval(hours => ${STALE_HOURS})))::int as stale,
               (select count(*) from register.provider_account where revoked_at is not null)::int as revoked,
               (select max(last_success_at) from register.provider_account) as last_success_at,
               (select max(abs(recon_delta_pct))::text from register.ingest_run
                 where to_char(period_start, 'YYYY-MM') = to_char(ops.today() - interval '1 month', 'YYYY-MM')) as worst_recon,
               (select count(*) from register.ingest_run where status = 'blocked')::int as blocked_months
      `,
    )
    return {
      sources: Number.parseInt(String(x?.sources ?? '0'), 10),
      stale: Number.parseInt(String(x?.stale ?? '0'), 10),
      revoked: Number.parseInt(String(x?.revoked ?? '0'), 10),
      lastSuccessAt: toIso((x?.last_success_at as string | null) ?? null),
      worstReconDeltaPct: (x?.worst_recon as Num) ?? null,
      blockedMonths: Number.parseInt(String(x?.blocked_months ?? '0'), 10),
    }
  })
}
