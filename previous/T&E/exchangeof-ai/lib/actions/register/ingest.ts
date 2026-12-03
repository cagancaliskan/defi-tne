/* The one ingest path. The nightly job (connectors), the CSV upload action and the seed all
   load usage through `loadIngestRun`, so a row in `register.usage_line` has exactly one way
   to get there and the seed is the product path (P5-A brief §5).

   16 §5.3 is the shape: validation is the gate, not a warning. Checks 1–10 run on the rows
   before anything is written; a hard failure on checks 1–9 refuses the load and records a
   `blocked` ingest run with the report. Check 10 (month total vs the stated invoice) is
   "hard at the report boundary" in the corpus's own table, so a month over the 2% band
   still loads — its run is marked `blocked`, and that is what refuses report generation
   (Invariant 22). The idempotency contract (check 7) is proved AFTER the load rather than
   asserted before it: the same window, replayed against the table, must find every line
   already present with the same cost — "0 new rows, 0 cost delta".

   NOT a `"use server"` module: it exports helpers and types for the job and the actions. */
import { createHash } from 'node:crypto'

import { Decimal, ZERO, dec } from '@/domain/decimal'
import { GRADE, dtok, type Grade } from '@/domain/dtok'
import type { BillingClass, ProviderKind } from '@/domain/enums'
import { CANONICAL_HEADER, naturalKey, validate, type AdapterSchema, type CanonicalRow, type RawCanonicalRow, type ValidationCheck } from '@/domain/ingest'
import { reconcileMonth } from '@/domain/reconcile'
import { one, raw, rows, toIsoDate, type Tx } from '@/lib/queries/register/sql'

/** A canonical row plus the provenance the idempotency key needs (16 §2.2.2 / §7:
 *  `(source_id, source_line_id, statement_version)`). */
export type IngestLine = CanonicalRow & {
  sourceLineId: string
  statementVersion: number
  servedProvider?: string | null
  qtyReference?: Decimal | null
}

export type AttributionRuleRow = {
  seq: number
  match: Record<string, string>
  team: string | null
  workloadKey: string | null
  workloadTeam: string | null
}

export type IngestContext = {
  tenantId: string
  /** `YYYY-MM-DD` from the clock — check 2's "no future dates". Never the ambient clock. */
  today: string
  grades: ReadonlyMap<string, Grade>
  /** Models that resolve to a rate path (check 8): posted `price_point` models ∪ graded models. */
  resolvableModels: ReadonlySet<string>
  /** USD→TRY by date, nearest prior. */
  fx: readonly { rateDate: string; rate: Decimal; id: string }[]
  rules: readonly AttributionRuleRow[]
}

export type IngestSource = {
  providerAccountId: string | null
  adapter: string
  /** `provider_account:<id>` for a connector, `csv:<adapter>:<account_ref>` for an upload. */
  sourceId: string
  /** The window's statement version (a restated month is served at the higher one). */
  statementVersion: number
  adapterSchema: AdapterSchema
  /** The header actually present (a CSV file's own header; the canonical header for a connector). */
  header: readonly string[]
  /** A file's sha256 when there is a file; otherwise the canonical rows' hash. */
  inputSha256?: string
}

export type IngestRunResult = {
  id: string | null
  status: 'ok' | 'blocked' | 'failed'
  /** True when a hard check other than 10 refused the load: nothing was written. */
  refused: boolean
  rowsIn: number
  rowsNew: number
  costDelta: Decimal
  currency: string
  statedInvoiceTotal: Decimal | null
  reconDeltaPct: Decimal | null
  reconVerdict: 'pass' | 'warn' | 'block' | null
  periodStart: string | null
  periodEnd: string | null
  checks: ValidationCheck[]
}

/** The ten-column string row `domain/ingest.validate` gates on. */
export function toRaw(l: IngestLine): RawCanonicalRow {
  return {
    occurred_on: l.occurredOn,
    provider: l.provider,
    account_ref: l.accountRef,
    project_ref: l.projectRef,
    model: l.model,
    billing_class: l.billingClass,
    quantity: l.quantity.toString(),
    unit: l.unit,
    cost: l.cost.toString(),
    currency: l.currency,
  }
}

/** `YYYY-MM` of an ISO date. */
export function monthOf(isoDate: string): string {
  return isoDate.slice(0, 7)
}

/** Lines grouped by calendar month, months in order. Reconciliation is monthly (16 §5.3 check 10). */
export function groupByMonth<T extends { occurredOn: string }>(lines: readonly T[]): [string, T[]][] {
  const m = new Map<string, T[]>()
  for (const l of lines) {
    const k = monthOf(l.occurredOn)
    const bucket = m.get(k)
    if (bucket) bucket.push(l)
    else m.set(k, [l])
  }
  return [...m.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
}

/** The hash of the canonical rows, when there is no file to hash. Order-independent. */
export function canonicalSha256(lines: readonly IngestLine[]): string {
  const keys = lines.map((l) => `${naturalKey(l)}|${l.sourceLineId}|${l.statementVersion}|${l.quantity.toString()}|${l.cost.toString()}|${l.currency}`).sort()
  return createHash('sha256').update(keys.join('\n'), 'utf8').digest('hex')
}

export const CONNECTOR_SCHEMA = (adapter: string): AdapterSchema => ({ name: adapter, header: CANONICAL_HEADER, timezone: 'UTC' })

/** First matching active rule, in `seq` order: `match` keys must all equal the line's. */
export function attributeLine(line: IngestLine, rules: readonly AttributionRuleRow[]): { team: string | null; workload: string | null } {
  const fields: Record<string, string | null> = {
    project_ref: line.projectRef,
    model: line.model,
    account_ref: line.accountRef,
    provider: line.provider,
  }
  for (const r of rules) {
    const entries = Object.entries(r.match)
    if (entries.length === 0) continue
    if (entries.every(([k, v]) => fields[k] !== undefined && fields[k] === v)) {
      return { team: r.team ?? r.workloadTeam, workload: r.workloadKey }
    }
  }
  return { team: null, workload: null }
}

/** USD reference for a non-USD cost, from the nearest prior `fx_rate` (05 §6). */
export function usdRef(cost: Decimal, currency: string, onDate: string, fx: IngestContext['fx']): { usd: Decimal | null; fxRateId: string | null } {
  if (currency === 'USD') return { usd: cost, fxRateId: null }
  if (currency !== 'TRY') return { usd: null, fxRateId: null }
  let best: IngestContext['fx'][number] | null = null
  for (const r of fx) {
    if (r.rateDate <= onDate && (!best || r.rateDate > best.rateDate)) best = r
  }
  if (!best) return { usd: null, fxRateId: null }
  return { usd: cost.dividedBy(best.rate).toDecimalPlaces(6), fxRateId: best.id }
}

/** dtok-v0 for one line, or null when the line carries no dTok (unclassified, unmetered
 *  unit, or a model with no grade — 16 §6.1: an unresolved grade blocks the computation
 *  that needs it rather than guessing G2). */
export function lineDtok(line: IngestLine, grades: ReadonlyMap<string, Grade>): Decimal | null {
  if (!line.billingClass || !line.model) return null
  if (line.unit !== 'token' && line.billingClass !== 'tool_call_metered') return null
  const grade = grades.get(line.model)
  if (!grade || !GRADE.includes(grade)) return null
  return dtok(line.billingClass as BillingClass, line.quantity, grade).toDecimalPlaces(6)
}

/** Everything the loader reads once per tenant. */
export async function loadIngestContext(tx: Tx, tenantId: string, today: string): Promise<IngestContext> {
  const gradeRows = await rows<{ model_slug: string; grade: string }>(tx, raw`select model_slug, grade from register.model_grade_map`)
  const priceModels = await rows<{ model: string }>(tx, raw`select distinct model from register.price_point`)
  const fxRows = await rows<{ id: string; rate_date: string; rate: string }>(
    tx,
    raw`select id::text, rate_date::text as rate_date, rate::text as rate from register.fx_rate where base = 'USD' and quote = 'TRY' order by rate_date`,
  )
  const ruleRows = await rows<{ seq: number; match: Record<string, string>; team: string | null; workload_key: string | null; workload_team: string | null }>(
    tx,
    raw`select r.seq, r.match, r.team, w.key as workload_key, w.team as workload_team
          from register.attribution_rule r
          left join register.workload w on w.id = r.workload_id
         where r.active
         order by r.seq`,
  )
  const grades = new Map<string, Grade>()
  for (const g of gradeRows) if ((GRADE as readonly string[]).includes(g.grade)) grades.set(g.model_slug, g.grade as Grade)
  return {
    tenantId,
    today,
    grades,
    resolvableModels: new Set([...priceModels.map((p) => p.model), ...grades.keys()]),
    fx: fxRows.map((r) => ({ id: r.id, rateDate: toIsoDate(r.rate_date) ?? r.rate_date, rate: dec(r.rate) })),
    rules: ruleRows.map((r) => ({
      seq: Number.parseInt(String(r.seq), 10),
      match: r.match ?? {},
      team: r.team,
      workloadKey: r.workload_key,
      workloadTeam: r.workload_team,
    })),
  }
}

function minMax(lines: readonly IngestLine[]): { start: string | null; end: string | null } {
  let start: string | null = null
  let end: string | null = null
  for (const l of lines) {
    if (start === null || l.occurredOn < start) start = l.occurredOn
    if (end === null || l.occurredOn > end) end = l.occurredOn
  }
  return { start, end }
}

function sumCost(lines: readonly IngestLine[]): Decimal {
  return lines.reduce((a, l) => a.plus(l.cost), ZERO)
}

/**
 * Validate → (refuse | load) → prove idempotency → close the run. One `ingest_run` row per
 * call, written as the tenant (RLS), append-only apart from the columns 0012 opens.
 */
export async function loadIngestRun(
  tx: Tx,
  ctx: IngestContext,
  source: IngestSource,
  lines: readonly IngestLine[],
  statedInvoice: { total: Decimal; currency: string } | null,
): Promise<IngestRunResult> {
  const report = validate(lines.map(toRaw), source.adapterSchema, {
    today: ctx.today,
    header: source.header,
    pricePoints: ctx.resolvableModels,
    statedInvoice: statedInvoice ?? undefined,
  })
  const checks = report.checks.map((c) => ({ ...c }))
  const hardOtherThanTen = checks.some((c) => c.level === 'hard' && !c.passed && c.n !== 10)
  const total = sumCost(lines)
  const recon = statedInvoice ? reconcileMonth(total, statedInvoice.total) : null
  const { start, end } = minMax(lines)
  const currency = lines[0]?.currency ?? statedInvoice?.currency ?? 'USD'
  const status: IngestRunResult['status'] = hardOtherThanTen || recon?.verdict === 'block' ? 'blocked' : 'ok'
  const sha = source.inputSha256 ?? canonicalSha256(lines)

  const opened = await one<{ id: string }>(
    tx,
    raw`insert into register.ingest_run
          (tenant_id, provider_account_id, adapter, statement_version, period_start, period_end,
           status, rows_in, rows_new, cost_delta, currency, stated_invoice_total, recon_delta_pct,
           validation_report, input_sha256)
        values (${ctx.tenantId}::uuid, ${source.providerAccountId}::uuid, ${source.adapter}, ${source.statementVersion},
                ${start}::date, ${end}::date, ${status}, ${lines.length}, 0, 0, ${currency},
                ${statedInvoice ? statedInvoice.total.toString() : null}::numeric,
                ${recon ? recon.deltaPct.toDecimalPlaces(4).toString() : null}::numeric,
                ${JSON.stringify(checks)}::jsonb, ${sha})
        returning id::text`,
  )
  const runId = opened?.id ?? null

  if (hardOtherThanTen) {
    const seven = checks.find((c) => c.n === 7)
    if (seven) Object.assign(seven, { passed: true, detail: 'not run — a hard check refused the load, so nothing was written' })
    await tx.execute(raw`update register.ingest_run set finished_at = ops.now(), validation_report = ${JSON.stringify(checks)}::jsonb where id = ${runId}::uuid`)
    return {
      id: runId, status, refused: true, rowsIn: lines.length, rowsNew: 0, costDelta: ZERO, currency,
      statedInvoiceTotal: statedInvoice?.total ?? null, reconDeltaPct: recon?.deltaPct ?? null, reconVerdict: recon?.verdict ?? null,
      periodStart: start, periodEnd: end, checks,
    }
  }

  const payload = lines.map((l) => {
    const attr = attributeLine(l, ctx.rules)
    const ref = usdRef(l.cost, l.currency, l.occurredOn, ctx.fx)
    const d = lineDtok(l, ctx.grades)
    return {
      source_line_id: l.sourceLineId,
      statement_version: l.statementVersion,
      occurred_on: l.occurredOn,
      provider: l.provider as ProviderKind,
      served_provider: l.servedProvider ?? null,
      account_ref: l.accountRef,
      project_ref: l.projectRef,
      team_ref: attr.team,
      workload_ref: attr.workload,
      model: l.model,
      class: l.billingClass,
      quantity: l.quantity.toString(),
      qty_reference: l.qtyReference ? l.qtyReference.toString() : null,
      unit: l.unit,
      cost: l.cost.toString(),
      currency: l.currency,
      cost_usd_ref: ref.usd ? ref.usd.toString() : null,
      fx_rate_id: ref.fxRateId,
      dtok: d ? d.toString() : null,
    }
  })

  let rowsNew = 0
  let costDelta = ZERO
  const CHUNK = 1000
  for (let i = 0; i < payload.length; i += CHUNK) {
    const chunk = JSON.stringify(payload.slice(i, i + CHUNK))
    const r = await one<{ n: string; cost: string }>(
      tx,
      raw`with x as (
            select * from jsonb_to_recordset(${chunk}::jsonb) as x(
              source_line_id text, statement_version int, occurred_on date, provider text, served_provider text,
              account_ref text, project_ref text, team_ref text, workload_ref text, model text, class text,
              quantity numeric, qty_reference numeric, unit text, cost numeric, currency text,
              cost_usd_ref numeric, fx_rate_id uuid, dtok numeric)
          ), ins as (
            insert into register.usage_line
              (tenant_id, ingest_run_id, provider_account_id, source_id, source_line_id, statement_version,
               occurred_on, provider, served_provider, account_ref, project_ref, team_ref, workload_ref, model,
               class, quantity, qty_reference, unit, cost, currency, cost_usd_ref, fx_rate_id, dtok)
            select ${ctx.tenantId}::uuid, ${runId}::uuid, ${source.providerAccountId}::uuid, ${source.sourceId},
                   x.source_line_id, x.statement_version, x.occurred_on, x.provider::register.provider_kind,
                   x.served_provider, x.account_ref, x.project_ref, x.team_ref, x.workload_ref, x.model,
                   x.class::register.billing_class, x.quantity, x.qty_reference, x.unit, x.cost, x.currency,
                   x.cost_usd_ref, x.fx_rate_id, x.dtok
              from x
            on conflict do nothing
            returning cost
          )
          select count(*)::text as n, coalesce(sum(cost), 0)::text as cost from ins`,
    )
    rowsNew += Number.parseInt(r?.n ?? '0', 10)
    costDelta = costDelta.plus(dec(r?.cost ?? '0'))
  }

  // Check 7, proved against the table: the same window replayed finds every line present
  // with the same cost (16 §5.3; Invariant 22 "chaos replay").
  let missing = 0
  let replayDelta = ZERO
  for (let i = 0; i < payload.length; i += CHUNK) {
    const chunk = JSON.stringify(payload.slice(i, i + CHUNK).map((p) => ({ source_line_id: p.source_line_id, statement_version: p.statement_version, class: p.class, cost: p.cost })))
    const r = await one<{ missing: string; delta: string }>(
      tx,
      raw`with x as (
            select * from jsonb_to_recordset(${chunk}::jsonb) as x(source_line_id text, statement_version int, class text, cost numeric)
          )
          select count(*) filter (where u.id is null)::text as missing,
                 (coalesce(sum(x.cost), 0) - coalesce(sum(u.cost), 0))::text as delta
            from x
            left join register.usage_line u
              on u.source_id = ${source.sourceId}
             and u.source_line_id = x.source_line_id
             and u.statement_version = x.statement_version
             and coalesce(u.class::text, '') = coalesce(x.class, '')`,
    )
    missing += Number.parseInt(r?.missing ?? '0', 10)
    replayDelta = replayDelta.plus(dec(r?.delta ?? '0'))
  }
  const seven = checks.find((c) => c.n === 7)
  if (seven) {
    Object.assign(seven, {
      passed: missing === 0 && replayDelta.isZero(),
      detail: `loaded ${rowsNew} new row(s), cost delta ${costDelta.toString()}; replaying the window now finds ${missing} missing row(s), cost delta ${replayDelta.toString()}`,
    })
  }

  const finalStatus: IngestRunResult['status'] = seven && !seven.passed ? 'failed' : status
  await tx.execute(
    raw`update register.ingest_run
           set finished_at = ops.now(), status = ${finalStatus}, rows_new = ${rowsNew},
               cost_delta = ${costDelta.toString()}::numeric, validation_report = ${JSON.stringify(checks)}::jsonb
         where id = ${runId}::uuid`,
  )

  return {
    id: runId, status: finalStatus, refused: false, rowsIn: lines.length, rowsNew, costDelta, currency,
    statedInvoiceTotal: statedInvoice?.total ?? null, reconDeltaPct: recon?.deltaPct ?? null, reconVerdict: recon?.verdict ?? null,
    periodStart: start, periodEnd: end, checks,
  }
}
