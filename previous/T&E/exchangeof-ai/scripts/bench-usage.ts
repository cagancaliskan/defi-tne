#!/usr/bin/env tsx
/* `pnpm tsx scripts/bench-usage.ts` — how fast does the Register read `register.usage_line` when one
   tenant holds a million rows?  (debt-register row 6, Round 4 · Part 2, lane L-BENCH.)

   THE RULE (PART2-PLAN row 6): the worst p95 of a customer page read is under 1.5 s -> do NOT
   partition; otherwise monthly RANGE partitions on `occurred_on`. `decide()` is that rule and nothing
   else. Pages gate the verdict. Nightly jobs and the write path are timed and printed beside it,
   because a reader should see them, but they are not what a customer waits for.

   WHAT IT DOES (local mode, the default)
     1. makes its OWN scratch database, `exchangeof_ai_bench`, next to the others in the compose
        container (the same cluster, so the same roles), migrates it from db/migrations, and refuses
        any name that does not end in `_bench`, or any host that is not loopback. `.env` is only read.
     2. loads one big tenant (`--rows`, default 1,000,000) and four small ones (5,000 each, so the
        tenant policy has other people's rows to skip), SERVER-SIDE: `INSERT ... SELECT FROM
        generate_series`, 250,000 rows per statement. The Node process never holds the rows.
        Every 34th row is a restatement (statement_version 2) of the row before it, so
        `usage_line_current`'s "latest version" join has real work to do. Dates are spread evenly over
        `--days` (365), 80 % of rows carry a team, 90 % a project, 95 % a class, 85 % a dTok.
     3. reads it back AS app_tenant, through the same four lines `lib/db/withSession.ts` runs (SET
        LOCAL ROLE, the app.* GUCs), so the tenant policy and the `security_invoker` view are in the
        timing. The SQL is the application's own, copied statement for statement from the file and
        line named beside it in QUERIES (tests/unit/lib/bench-usage.test.ts keeps each cited file
        honest: the statement's marker text must still be in it).
     4. prints a markdown report (`--report <path>`) and a JSON file (`--json <path>`), then DROPs the
        scratch database (`--keep` leaves it; `--load-only` loads, prints the tenant id and stops, so a plan
        can be looked at by hand — it implies `--keep`, and the database is then yours to DROP).

   WHAT IT DOES NOT DO: it never touches `.env`, `exchangeof_ai`, `exchangeof_ai_e2e`, the template or
   a test clone; it starts nothing that outlives it; it sets no clock (the date is the database's own
   `current_date`).

   EXTERNAL MODE (the 50M run on a Neon branch is a CONNECT LIST row — docs/connect-list.md):
     BENCH_DATABASE_MIGRATOR_URL=... BENCH_DATABASE_URL=... \
       pnpm tsx scripts/bench-usage.ts --rows 50000000 --i-know-this-is-a-scratch-branch --report <path>
   The branch must already be migrated. The script creates and drops nothing; it loads the `bench-*`
   tenants and leaves them (delete the branch; `DELETE FROM core.tenant WHERE slug LIKE 'bench-%'`
   cascades but is slow at that size). The report names the host-less database it ran against. */

export const BENCH_DATABASE = 'exchangeof_ai_bench'
/** The rule's number (PART2-PLAN row 6). */
export const BENCH_THRESHOLD_MS = 1500
export const DEFAULT_ROWS = 1_000_000
export const DEFAULT_DAYS = 365
export const DEFAULT_RUNS = 20
export const DEFAULT_WARMUP = 1
export const SMALL_TENANTS = 4
export const SMALL_TENANT_ROWS = 5_000
export const LOAD_CHUNK = 250_000
/** Every RESTATE_EVERY-th row restates the one before it (statement_version 2). */
export const RESTATE_EVERY = 34
export const BIG_ACCOUNTS = 6

export type QueryClass = 'page' | 'job' | 'write'

export type Stmt = {
  label: string
  sql: string
  /** Positional parameters for `sql`, from the run's context. */
  args?: (c: { today: string }) => unknown[]
}

export type BenchQuery = {
  id: string
  class: QueryClass
  /** Who runs it in the application. */
  what: string
  /** File:line the statement was copied from (lines drift; `marker` is what the test checks). */
  source: string
  /** The file the statement lives in, and a normalised-whitespace fragment that must still be in it. */
  file: string
  marker: string
  statements: Stmt[]
  /** 'migrator' = run without a tenant session (a materialised-view refresh needs its owner). */
  as?: 'tenant' | 'migrator'
}

/* views.ts PRICE_AGG, verbatim. */
const PRICE_AGG = `sum(cost_usd_ref)::text as cost, sum(dtok)::text as dtok,
      sum(quantity) filter (where class = 'input_cache_read' and dtok is not null)::text as cache_read,
      sum(quantity) filter (where class = 'output_visible')::text as visible,
      sum(quantity) filter (where class = 'output_reasoning')::text as reasoning,
      round(100.0 * count(*) filter (where dtok is not null) / nullif(count(*), 0), 2)::text as completeness`

const today = (c: { today: string }) => [c.today]
const WINDOW_90 = `occurred_on >= ($1::date - 90::int)`

export const QUERIES: readonly BenchQuery[] = [
  {
    id: 'price',
    class: 'page',
    what: 'Prices page (priceView): four aggregates over the last 90 days',
    source: 'lib/queries/register/views.ts:273-278',
    file: 'lib/queries/register/views.ts',
    marker: 'from register.usage_line_current where ${where} group by 1 order by 1',
    statements: [
      { label: 'by provider', sql: `select provider::text as key, ${PRICE_AGG} from register.usage_line_current where ${WINDOW_90} group by 1 order by 1`, args: today },
      { label: 'by model', sql: `select coalesce(model, '(unclassified)') as key, ${PRICE_AGG} from register.usage_line_current where ${WINDOW_90} group by 1 order by 1`, args: today },
      { label: 'by team', sql: `select coalesce(team_ref, '(unattributed)') as key, ${PRICE_AGG} from register.usage_line_current where ${WINDOW_90} group by 1 order by 1`, args: today },
      { label: 'blended', sql: `select ${PRICE_AGG} from register.usage_line_current where ${WINDOW_90}`, args: today },
    ],
  },
  {
    id: 'spend',
    class: 'page',
    what: 'Spend page (spendView): the team table plus the attribution arithmetic',
    source: 'lib/queries/register/spend.ts:145 + views.ts:189',
    file: 'lib/queries/register/views.ts',
    marker: 'from register.usage_line_current where occurred_on >= ${since} group by 1, 2, 3, 4, 5',
    statements: [
      { label: 'by team', sql: `select team_ref as key, ${PRICE_AGG} from register.usage_line_current where ${WINDOW_90} and true group by 1`, args: today },
      {
        label: 'attribution rows',
        sql: `select provider_account_id::text, occurred_on::text, model, project_ref, workload_ref, sum(cost_usd_ref)::text as cost
          from register.usage_line_current where occurred_on >= ($1::date - 90::int) group by 1, 2, 3, 4, 5`,
        args: today,
      },
    ],
  },
  {
    id: 'spend_group',
    class: 'page',
    what: "Spend page, one group's sheet (spendGroup): self, all, split",
    source: 'lib/queries/register/spend.ts:186-189',
    file: 'lib/queries/register/spend.ts',
    marker: 'select sum(cost_usd_ref)::text as cost from register.usage_line_current where ${since(today)}',
    statements: [
      { label: 'self', sql: `select ${PRICE_AGG} from register.usage_line_current where ${WINDOW_90} and team_ref = 'team-3' and true`, args: today },
      { label: 'all', sql: `select sum(cost_usd_ref)::text as cost from register.usage_line_current where ${WINDOW_90}`, args: today },
      { label: 'split by model', sql: `select model as key, ${PRICE_AGG} from register.usage_line_current where ${WINDOW_90} and team_ref = 'team-3' and true group by 1`, args: today },
    ],
  },
  {
    id: 'sources',
    class: 'page',
    what: 'Sources page: each account\'s 30-day completeness and share of spend (two lateral reads per account)',
    source: 'lib/queries/register/sources.ts:106-118',
    file: 'lib/queries/register/sources.ts',
    marker: 'select sum(u.cost_usd_ref) filter (where u.provider_account_id = pa.id) / nullif(sum(u.cost_usd_ref), 0) as share',
    statements: [
      {
        label: 'accounts',
        sql: `select pa.id::text, cp.completeness_pct::text, sp.share::text
          from register.provider_account pa
          left join lateral (
            select round(100.0 * count(*) filter (where u.class is not null) / nullif(count(*), 0), 2) as completeness_pct
              from register.usage_line_current u
             where u.provider_account_id = pa.id and u.occurred_on >= $1::date - 30
          ) cp on true
          left join lateral (
            select sum(u.cost_usd_ref) filter (where u.provider_account_id = pa.id) / nullif(sum(u.cost_usd_ref), 0) as share
              from register.usage_line_current u
             where u.occurred_on >= $1::date - 30
          ) sp on true
         order by pa.revoked_at nulls first, pa.provider, pa.display_name`,
        args: today,
      },
    ],
  },
  {
    id: 'governance',
    class: 'page',
    what: 'Attribution rules page: the twenty largest unmapped projects in 90 days',
    source: 'lib/queries/register/governance.ts:183-187',
    file: 'lib/queries/register/governance.ts',
    marker: 'where workload_ref is null and occurred_on >= ops.today() - 90',
    statements: [
      {
        label: 'unmapped projects',
        sql: `select coalesce(project_ref, '(none)') as project_ref, sum(cost_usd_ref)::text as cost
            from register.usage_line_current
           where workload_ref is null and occurred_on >= $1::date - 90
           group by 1 order by sum(cost_usd_ref) desc nulls last limit 20`,
        args: today,
      },
    ],
  },
  {
    id: 'report',
    class: 'page',
    what: 'Report generation: coverage window over ALL history, gap islands, committed share',
    source: 'lib/report/generate.ts:152-166 + 255-262',
    file: 'lib/report/generate.ts',
    marker: 'select min(occurred_on)::text as "from", max(occurred_on)::text as "to"',
    statements: [
      {
        label: 'coverage window',
        sql: `select min(occurred_on)::text as "from", max(occurred_on)::text as "to",
               round(100.0 * count(*) filter (where class is not null) / nullif(count(*), 0), 2)::text as completeness
          from register.usage_line_current where occurred_on <= $1::date`,
        args: today,
      },
      {
        label: 'missing days',
        sql: `with span as (
          select provider, min(occurred_on) as lo, max(occurred_on) as hi from register.usage_line_current
           where occurred_on <= $1::date group by provider
        ), days as (
          select s.provider, g::date as d from span s cross join lateral generate_series(s.lo, s.hi, interval '1 day') g
        ), gaps as (
          select d.provider, d.d from days d
           where not exists (select 1 from register.usage_line_current u where u.provider = d.provider and u.occurred_on = d.d)
        ), islands as (
          select provider, d, d - (row_number() over (partition by provider order by d))::int as grp from gaps
        )
        select provider::text as provider, min(d)::text as "from", max(d)::text as "to", count(*)::text as days
          from islands group by provider, grp order by provider, min(d)`,
        args: today,
      },
      {
        label: 'committed share',
        sql: `select sum(u.cost_usd_ref) filter (where exists (
                 select 1 from register.commitment c where c.provider_account_id = u.provider_account_id
                    and u.occurred_on between c.starts_on and c.ends_on))::text as committed,
               sum(u.cost_usd_ref)::text as total
          from register.usage_line_current u
         where u.occurred_on > ($1::date - 90::int) and u.occurred_on <= $1::date`,
        args: today,
      },
    ],
  },
  {
    id: 'alerts_run_rate',
    class: 'job',
    what: 'Alerts job (per tenant): seven-day run rate per account',
    source: 'lib/jobs/alerts.ts:70-73',
    file: 'lib/jobs/alerts.ts',
    marker: 'select provider_account_id::text as provider_account_id, (sum(cost_usd_ref) / 7)::text as rate',
    statements: [
      {
        label: 'run rate',
        sql: `select provider_account_id::text as provider_account_id, (sum(cost_usd_ref) / 7)::text as rate
          from register.usage_line_current where occurred_on > $1::date - 7 and occurred_on <= $1::date and provider_account_id is not null
         group by 1`,
        args: today,
      },
    ],
  },
  {
    id: 'alerts_share',
    class: 'job',
    what: 'Alerts job: thirty-day share of spend per account, and per model',
    source: 'lib/jobs/alerts.ts:113-116 + 146-148',
    file: 'lib/jobs/alerts.ts',
    marker: 'with spend as (select provider_account_id, sum(cost_usd_ref) as cost from register.usage_line_current',
    statements: [
      {
        label: 'per account',
        sql: `with spend as (select provider_account_id, sum(cost_usd_ref) as cost from register.usage_line_current
                        where occurred_on > $1::date - 30 and occurred_on <= $1::date group by 1),
             total as (select sum(cost) as t from spend)
        select pa.id::text, (coalesce(s.cost, 0) / nullif((select t from total), 0))::text as share
          from register.provider_account pa left join spend s on s.provider_account_id = pa.id
         where pa.revoked_at is null and pa.ingest_enabled`,
        args: today,
      },
      {
        label: 'per model',
        sql: `with spend as (select provider::text as provider, model, sum(cost_usd_ref) as cost from register.usage_line_current
                        where occurred_on > $1::date - 30 and occurred_on <= $1::date group by 1, 2),
             total as (select sum(cost) as t from spend)
        select provider, model, cost::text, (select t from total)::text as total from spend`,
        args: today,
      },
    ],
  },
  {
    id: 'alerts_substitution',
    class: 'job',
    what: 'Alerts job: tokenizer drift and served-provider divergence per model, seven days',
    source: 'lib/jobs/alerts.ts:132-137',
    file: 'lib/jobs/alerts.ts',
    marker: "select model, provider::text as provider, (avg(tokenizer_delta_pct) / 100)::text as drift",
    statements: [
      {
        label: 'drift',
        sql: `select model, provider::text as provider, (avg(tokenizer_delta_pct) / 100)::text as drift,
               max(served_provider) filter (where served_provider is not null and served_provider <> provider::text) as served
          from register.usage_line_current
         where occurred_on > $1::date - 7 and occurred_on <= $1::date and model is not null
         group by 1, 2`,
        args: today,
      },
    ],
  },
  {
    id: 'digest',
    class: 'job',
    what: 'Monday digest (per tenant): this week and last week, cache-read movers',
    source: 'lib/jobs/digest.ts:66-87',
    file: 'lib/jobs/digest.ts',
    marker: 'from register.usage_line_current where model is not null and occurred_on between',
    statements: [
      {
        label: 'two weeks',
        sql: `select sum(cost_usd_ref)::text as cost, sum(dtok)::text as dtok,
                 sum(quantity) filter (where class = 'input_cache_read')::text as cache_read,
                 sum(quantity) filter (where class in ('input_uncached', 'input_cache_read', 'input_cache_write_5m', 'input_cache_write_1h'))::text as input_all,
                 sum(quantity) filter (where class = 'output_visible')::text as visible,
                 sum(quantity) filter (where class = 'output_reasoning')::text as reasoning,
                 round(100.0 * count(*) filter (where dtok is not null) / nullif(count(*), 0), 2)::text as completeness
            from register.usage_line_current where occurred_on between $1::date - 13 and $1::date - 7`,
        args: today,
      },
      {
        label: 'movers',
        sql: `select model,
               (sum(quantity) filter (where class = 'input_cache_read' and occurred_on between $1::date - 6 and $1::date)
                / nullif(sum(quantity) filter (where class::text like 'input%' and occurred_on between $1::date - 6 and $1::date), 0))::text as cur,
               (sum(quantity) filter (where class = 'input_cache_read' and occurred_on between $1::date - 13 and $1::date - 7)
                / nullif(sum(quantity) filter (where class::text like 'input%' and occurred_on between $1::date - 13 and $1::date - 7), 0))::text as prev
          from register.usage_line_current where model is not null and occurred_on between $1::date - 13 and $1::date
         group by model`,
        args: today,
      },
    ],
  },
  {
    id: 'nightly_usage_agg',
    class: 'job',
    what: 'Nightly register job (per tenant): every day x account x model x project, ALL history',
    source: 'lib/jobs/register.ts:377-383',
    file: 'lib/jobs/register.ts',
    marker: 'workload_ref, currency, sum(cost)::text as cost, sum(cost_usd_ref)::text as cost_usd, sum(dtok)::text as dtok',
    statements: [
      {
        label: 'whole history',
        sql: `select provider_account_id::text as provider_account_id, occurred_on::text as occurred_on, model, project_ref,
               workload_ref, currency, sum(cost)::text as cost, sum(cost_usd_ref)::text as cost_usd, sum(dtok)::text as dtok
          from register.usage_line_current
         group by 1, 2, 3, 4, 5, 6`,
      },
    ],
  },
  {
    id: 'refresh_consumption_path',
    class: 'job',
    what: 'REFRESH MATERIALIZED VIEW register.mv_consumption_path (all tenants)',
    source: 'db/migrations/0014_views_rules.sql:34-45',
    file: 'db/migrations/0014_views_rules.sql',
    marker: 'CREATE MATERIALIZED VIEW register.mv_consumption_path AS',
    as: 'migrator',
    statements: [{ label: 'refresh', sql: 'refresh materialized view register.mv_consumption_path' }],
  },
  {
    id: 'refresh_effective_price',
    class: 'job',
    what: 'REFRESH MATERIALIZED VIEW register.mv_effective_price (all tenants)',
    source: 'db/migrations/0014_views_rules.sql:60-75',
    file: 'db/migrations/0014_views_rules.sql',
    marker: 'CREATE MATERIALIZED VIEW register.mv_effective_price AS',
    as: 'migrator',
    statements: [{ label: 'refresh', sql: 'refresh materialized view register.mv_effective_price' }],
  },
]

/** The write path: one 1,000-row chunk of an upload (lib/actions/register/ingest.ts:295-318), inside a
 *  transaction that is rolled back, so the table does not grow between runs. */
export const INGEST_QUERY = {
  id: 'ingest_chunk',
  class: 'write' as QueryClass,
  what: 'CSV upload: one 1,000-row chunk through jsonb_to_recordset, ON CONFLICT DO NOTHING (rolled back)',
  source: 'lib/actions/register/ingest.ts:295-318',
  file: 'lib/actions/register/ingest.ts',
  marker: 'from jsonb_to_recordset(${chunk}::jsonb) as x(',
}

export const INGEST_SQL = `with x as (
            select * from jsonb_to_recordset($3::text::jsonb) as x(
              source_line_id text, statement_version int, occurred_on date, provider text, served_provider text,
              account_ref text, project_ref text, team_ref text, workload_ref text, model text, class text,
              quantity numeric, qty_reference numeric, unit text, cost numeric, currency text,
              cost_usd_ref numeric, fx_rate_id uuid, dtok numeric)
          ), ins as (
            insert into register.usage_line
              (tenant_id, ingest_run_id, provider_account_id, source_id, source_line_id, statement_version,
               occurred_on, provider, served_provider, account_ref, project_ref, team_ref, workload_ref, model,
               class, quantity, qty_reference, unit, cost, currency, cost_usd_ref, fx_rate_id, dtok)
            select $1::uuid, null::uuid, $2::uuid, 'bench-upload',
                   x.source_line_id, x.statement_version, x.occurred_on, x.provider::register.provider_kind,
                   x.served_provider, x.account_ref, x.project_ref, x.team_ref, x.workload_ref, x.model,
                   x.class::register.billing_class, x.quantity, x.qty_reference, x.unit, x.cost, x.currency,
                   x.cost_usd_ref, x.fx_rate_id, x.dtok
              from x
            on conflict do nothing
            returning cost
          )
          select count(*)::text as n, coalesce(sum(cost), 0)::text as cost from ins`

// ── pure helpers (tests/unit/lib/bench-usage.test.ts) ───────────────────────────────────────

export type Summary = { n: number; min: number; p50: number; p95: number; max: number; mean: number }

/** Nearest-rank percentile of unsorted samples: the smallest value with at least p % of the samples
 *  at or below it. With 20 samples p95 is the 2nd largest. Throws on no samples or p outside 0-100. */
export function percentile(samples: readonly number[], p: number): number {
  if (samples.length === 0) throw new Error('percentile: no samples')
  if (!(p >= 0 && p <= 100)) throw new Error(`percentile: p must be 0-100, got ${p}`)
  const sorted = [...samples].sort((a, b) => a - b)
  const rank = Math.max(1, Math.ceil((p / 100) * sorted.length))
  return sorted[rank - 1]
}

export function summarise(samples: readonly number[]): Summary {
  if (samples.length === 0) throw new Error('summarise: no samples')
  const sum = samples.reduce((a, b) => a + b, 0)
  return {
    n: samples.length,
    min: Math.min(...samples),
    p50: percentile(samples, 50),
    p95: percentile(samples, 95),
    max: Math.max(...samples),
    mean: sum / samples.length,
  }
}

export type Measured = { id: string; class: QueryClass; p95: number }

export type Verdict = {
  partition: boolean
  /** The page whose p95 decided it (the slowest page); null only when `measured` has no page. */
  worstId: string | null
  worstP95: number | null
  thresholdMs: number
  text: string
}

/** The rule: the slowest page's p95 under the threshold -> no partitioning; at or over -> monthly
 *  range partitions on occurred_on. Jobs and writes do not decide it. */
export function decide(measured: readonly Measured[], thresholdMs: number = BENCH_THRESHOLD_MS): Verdict {
  const pages = measured.filter((m) => m.class === 'page')
  if (pages.length === 0) throw new Error('decide: no page was measured, so there is nothing to decide on')
  const worst = pages.reduce((a, b) => (b.p95 > a.p95 ? b : a))
  const partition = !(worst.p95 < thresholdMs)
  const text = partition
    ? `Partition: the slowest page read (${worst.id}) has p95 ${fmtMs(worst.p95)}, not under ${fmtMs(thresholdMs)}. Monthly range partitions on occurred_on.`
    : `Do not partition: the slowest page read (${worst.id}) has p95 ${fmtMs(worst.p95)}, under ${fmtMs(thresholdMs)}.`
  return { partition, worstId: worst.id, worstP95: worst.p95, thresholdMs, text }
}

/** 1234.5 -> "1.23 s", 87.04 -> "87 ms". */
export function fmtMs(ms: number): string {
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : `${ms >= 100 ? ms.toFixed(0) : ms.toFixed(1)} ms`
}

export function fmtInt(n: number): string {
  return String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

export function fmtBytes(n: number): string {
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(2)} GiB`
  if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(0)} MiB`
  return `${Math.round(n / 1024)} KiB`
}

export type Options = {
  rows: number
  days: number
  runs: number
  warmup: number
  thresholdMs: number
  database: string
  keep: boolean
  report: string | null
  json: string | null
  external: boolean
  scratchBranch: boolean
  /** Load the rows, ANALYZE, print where they are and stop (implies --keep): for looking at a plan by hand. */
  loadOnly: boolean
}

const INT_FLAGS: Record<string, keyof Pick<Options, 'rows' | 'days' | 'runs' | 'warmup' | 'thresholdMs'>> = {
  '--rows': 'rows',
  '--days': 'days',
  '--runs': 'runs',
  '--warmup': 'warmup',
  '--threshold-ms': 'thresholdMs',
}

/** Argument parsing with limits: rows 1,000-200,000,000; days 30-3,650; runs 3-200; warm-up 0-10. */
export function parseArgs(argv: readonly string[], env: Record<string, string | undefined> = {}): Options {
  const o: Options = {
    rows: DEFAULT_ROWS,
    days: DEFAULT_DAYS,
    runs: DEFAULT_RUNS,
    warmup: DEFAULT_WARMUP,
    thresholdMs: BENCH_THRESHOLD_MS,
    database: BENCH_DATABASE,
    keep: false,
    report: null,
    json: null,
    external: Boolean(env.BENCH_DATABASE_URL || env.BENCH_DATABASE_MIGRATOR_URL),
    scratchBranch: false,
    loadOnly: false,
  }
  const limits: Record<string, [number, number]> = { rows: [1_000, 200_000_000], days: [30, 3_650], runs: [3, 200], warmup: [0, 10], thresholdMs: [1, 600_000] }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const key = INT_FLAGS[a]
    if (key) {
      const raw = argv[++i]
      if (raw === undefined || !/^\d{1,12}$/.test(raw.replace(/_/g, ''))) throw new Error(`bench-usage: ${a} needs a whole number`)
      const v = Number.parseInt(raw.replace(/_/g, ''), 10)
      const [lo, hi] = limits[key]
      if (v < lo || v > hi) throw new Error(`bench-usage: ${a} must be ${fmtInt(lo)} to ${fmtInt(hi)}, got ${fmtInt(v)}`)
      o[key] = v
    } else if (a === '--database') {
      const v = argv[++i]
      if (!v) throw new Error('bench-usage: --database needs a name')
      o.database = v
    } else if (a === '--report') {
      const v = argv[++i]
      if (!v) throw new Error('bench-usage: --report needs a path')
      o.report = v
    } else if (a === '--json') {
      const v = argv[++i]
      if (!v) throw new Error('bench-usage: --json needs a path')
      o.json = v
    } else if (a === '--keep') o.keep = true
    else if (a === '--i-know-this-is-a-scratch-branch') o.scratchBranch = true
    else if (a === '--load-only') {
      o.loadOnly = true
      o.keep = true
    }
    else throw new Error(`bench-usage: unknown argument ${a}`)
  }
  return o
}

/** A scratch database name: lowercase letters, digits and underscores, ending in `_bench`. It is
 *  interpolated into CREATE/DROP DATABASE, so nothing else gets through. */
export function assertBenchName(name: string): void {
  if (!/^[a-z][a-z0-9_]{0,40}_bench$/.test(name)) {
    throw new Error(`bench-usage: refusing database "${name}": a scratch database is lowercase letters, digits and underscores and its name ends in _bench.`)
  }
}

/** Local mode may not point at any database `.env` names, nor at a host that is not this machine. */
export function assertLocalTarget(name: string, env: Record<string, string | undefined>): void {
  assertBenchName(name)
  const urls = ['DATABASE_URL', 'DATABASE_MIGRATOR_URL', 'DATABASE_SUPERUSER_URL', 'DATABASE_AUTH_URL']
  for (const k of urls) {
    const v = env[k]
    if (!v) continue
    const u = new URL(v)
    if (decodeURIComponent(u.pathname.slice(1)) === name) throw new Error(`bench-usage: ${k} names "${name}"; the scratch database must be a different one.`)
    if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(u.hostname)) {
      throw new Error(`bench-usage: ${k} points at ${u.hostname}, not this machine. Local mode only runs on loopback; use the external mode for a branch.`)
    }
  }
}

/** External mode: both doors are given, and the database either ends in _bench or the person said so. */
export function assertExternalTarget(env: Record<string, string | undefined>, scratchBranch: boolean): { migratorUrl: string; loginUrl: string; database: string } {
  const migratorUrl = env.BENCH_DATABASE_MIGRATOR_URL
  const loginUrl = env.BENCH_DATABASE_URL
  if (!migratorUrl || !loginUrl) throw new Error('bench-usage: external mode needs BOTH BENCH_DATABASE_MIGRATOR_URL and BENCH_DATABASE_URL.')
  const database = decodeURIComponent(new URL(migratorUrl).pathname.slice(1))
  if (decodeURIComponent(new URL(loginUrl).pathname.slice(1)) !== database) throw new Error('bench-usage: BENCH_DATABASE_URL and BENCH_DATABASE_MIGRATOR_URL name different databases.')
  if (!/_bench$/.test(database) && !scratchBranch) {
    throw new Error(`bench-usage: external database "${database}" does not end in _bench; pass --i-know-this-is-a-scratch-branch if it is a branch made for this run.`)
  }
  return { migratorUrl, loginUrl, database }
}

const intArg = (n: number, what: string): string => {
  if (!Number.isInteger(n) || n < 0) throw new Error(`bench-usage: ${what} must be a whole number, got ${n}`)
  return String(n)
}

/** The server-side loader for rows `from`..`to` (inclusive, 1-based) of one tenant. Pure text; the only
 *  interpolated values are integers checked here, everything else is a parameter:
 *    $1 tenant uuid · $2 uuid[] account ids · $3 text[] account providers · $4 text today (date) · $5 int days.
 *  With an empty account array the rows carry no provider_account_id and cycle through $3 as given. */
export function loadSql(from: number, to: number): string {
  const f = intArg(from, 'from')
  const t = intArg(to, 'to')
  const E = intArg(RESTATE_EVERY, 'restate')
  const h = (salt: number) => `(hashint8(s.k + ${intArg(salt, 'salt')}) & 2147483647)::bigint`
  return `INSERT INTO register.usage_line
  (tenant_id, provider_account_id, source_id, source_line_id, statement_version, occurred_on, provider, served_provider,
   account_ref, project_ref, team_ref, workload_ref, model, class, quantity, unit, cost, currency, cost_usd_ref, dtok, data_quality)
SELECT $1::uuid,
       ($2::uuid[])[1 + (a.i % cardinality($2::uuid[]))],
       'bench-src-' || (a.i % cardinality($2::uuid[])),
       'L' || s.k,
       CASE WHEN s.g % ${E} = 0 THEN 2 ELSE 1 END,
       $4::date - (${h(11)} % $5::int)::int,
       ($3::text[])[1 + (a.i % cardinality($3::text[]))]::register.provider_kind,
       CASE WHEN ${h(12)} % 50 = 0 THEN 'litellm' END,
       'acct-' || (a.i % cardinality($2::uuid[])),
       CASE WHEN ${h(13)} % 10 = 0 THEN NULL ELSE 'proj-' || (${h(14)} % 200) END,
       CASE WHEN ${h(15)} % 5 = 0 AND ${h(16)} % 4 = 0 THEN NULL ELSE 'team-' || (${h(17)} % 25) END,
       CASE WHEN ${h(18)} % 5 = 0 THEN NULL ELSE 'wl-' || (${h(19)} % 60) END,
       'model-' || (${h(20)} % 40),
       CASE WHEN ${h(21)} % 20 = 0 THEN NULL
            ELSE (ARRAY['input_uncached','input_cache_read','output_visible','output_reasoning','input_cache_write_5m','embedding_input'])[1 + (${h(22)} % 6)]::register.billing_class END,
       (${h(23)} % 5000000 + 1000 + (s.g - s.k) * 13)::numeric,
       'token',
       ((${h(24)} % 900000 + 100) / 1000000.0 + (s.g - s.k) * 0.000001)::numeric(20,6),
       'USD',
       CASE WHEN ${h(25)} % 20 = 0 THEN NULL ELSE ((${h(24)} % 900000 + 100) / 1000000.0 + (s.g - s.k) * 0.000001)::numeric(20,6) END,
       CASE WHEN ${h(26)} % 100 < 15 THEN NULL ELSE ((${h(23)} % 5000000 + 1000) / 1000000.0 * 0.85)::numeric(20,6) END,
       'measured'
  FROM (SELECT g, CASE WHEN g % ${E} = 0 THEN g - 1 ELSE g END AS k FROM generate_series(${f}::bigint, ${t}::bigint) AS g) s
 CROSS JOIN LATERAL (SELECT (${h(10)} % GREATEST(cardinality($2::uuid[]), 1))::int AS i) a`
}

/** The row counts the loader is called with: [from, to] chunks of at most LOAD_CHUNK covering 1..rows. */
export function chunksOf(rows: number, chunk: number = LOAD_CHUNK): Array<[number, number]> {
  if (!Number.isInteger(rows) || rows < 1) throw new Error(`bench-usage: rows must be a positive whole number, got ${rows}`)
  const out: Array<[number, number]> = []
  for (let from = 1; from <= rows; from += chunk) out.push([from, Math.min(rows, from + chunk - 1)])
  return out
}

export type StmtResult = { label: string; summary: Summary }
export type QueryResult = {
  id: string
  class: QueryClass
  what: string
  source: string
  runs: number
  firstMs: number
  summary: Summary
  statements: StmtResult[]
}

export type BenchRun = {
  database: string
  mode: 'local' | 'external'
  rowsRequested: number
  rowsInBigTenant: number
  rowsTotal: number
  days: number
  today: string
  runs: number
  warmup: number
  loadSeconds: number
  loadRowsPerSecond: number
  sizes: { table: number; indexes: number; total: number }
  postgres: string
  peakNodeRssBytes: number
  results: QueryResult[]
  plan: { id: string; label: string; text: string } | null
  verdict: Verdict
}

const row = (cells: string[]) => `| ${cells.join(' | ')} |`

function tableOf(results: readonly QueryResult[], klass: QueryClass, threshold: number): string[] {
  const rows = results.filter((r) => r.class === klass)
  if (rows.length === 0) return ['(none)']
  const out = [
    row(['Read', 'What it is', 'First run', 'p50', 'p95', 'Max', 'Source']),
    row(['---', '---', '---:', '---:', '---:', '---:', '---']),
  ]
  for (const r of rows) {
    const over = klass === 'page' && !(r.summary.p95 < threshold) ? ' **over**' : ''
    out.push(row([`\`${r.id}\``, r.what, fmtMs(r.firstMs), fmtMs(r.summary.p50), `${fmtMs(r.summary.p95)}${over}`, fmtMs(r.summary.max), `\`${r.source}\``]))
  }
  return out
}

/** The report, as markdown. Deterministic for one `BenchRun`. */
/** A report keeps what a person wrote under this line when the script is run again. */
export const NOTES_MARKER = '<!-- notes below are hand-written; bench-usage.ts keeps them when it rewrites this file -->'

/** The freshly generated report with the hand-written tail of the file it replaces (if it had one). */
export function keepNotes(generated: string, existing: string | null): string {
  if (!existing) return generated
  const at = existing.indexOf(NOTES_MARKER)
  if (at < 0) return generated
  return `${generated.trimEnd()}\n\n${existing.slice(at)}`
}

export function renderReport(run: BenchRun): string {
  const v = run.verdict
  const lines: string[] = []
  lines.push('# Usage-line benchmark', '')
  lines.push(`Debt-register row 6 (Round 4 · Part 2, lane L-BENCH). Script: \`scripts/bench-usage.ts\`. Rows in the busiest tenant: **${fmtInt(run.rowsInBigTenant)}**.`, '')
  lines.push('## Verdict', '')
  lines.push(`**${v.text}**`, '')
  lines.push(
    `The rule (PART2-PLAN row 6): the slowest customer page read has p95 under ${fmtMs(v.thresholdMs)} -> no partitioning; otherwise monthly range partitions on \`occurred_on\`. Pages decide it; the nightly jobs and the upload chunk are timed below and do not.`,
    '',
  )
  lines.push('## Setup', '')
  lines.push(row(['', '']), row(['---', '---']))
  const setup: Array<[string, string]> = [
    ['Database', `\`${run.database}\` (${run.mode}; ${run.postgres})`],
    ['Rows', `${fmtInt(run.rowsInBigTenant)} in the busiest tenant, ${fmtInt(run.rowsTotal)} in the table (${fmtInt(run.rowsTotal - run.rowsInBigTenant)} in ${SMALL_TENANTS} small tenants)`],
    ['Shape', `${run.days} days up to ${run.today}, ${BIG_ACCOUNTS} provider accounts, 40 models, 25 teams, 200 projects, 60 workloads; every ${RESTATE_EVERY}th row restates the one before it (version 2)`],
    ['Load', `${fmtInt(run.rowsTotal)} rows in ${run.loadSeconds.toFixed(1)} s (${fmtInt(run.loadRowsPerSecond)} rows/s), server-side, ${fmtInt(LOAD_CHUNK)} per statement`],
    ['Size', `table ${fmtBytes(run.sizes.table)}, indexes ${fmtBytes(run.sizes.indexes)}, together ${fmtBytes(run.sizes.total)}`],
    ['Method', `each read in its own transaction as \`app_tenant\` with the app.* GUCs (the \`withSession\` four lines), ${run.warmup} warm-up run(s) discarded, then ${run.runs} timed runs; p95 is the nearest rank (the 2nd slowest of 20)`],
    ['Node process', `peak resident ${fmtBytes(run.peakNodeRssBytes)}`],
  ]
  for (const [k, val] of setup) lines.push(row([k, val]))
  lines.push('')
  lines.push('## Customer page reads (these decide)', '', ...tableOf(run.results, 'page', v.thresholdMs), '')
  lines.push('## Nightly and weekly jobs (reported, not deciding)', '', ...tableOf(run.results, 'job', v.thresholdMs), '')
  lines.push('## Upload chunk', '', ...tableOf(run.results, 'write', v.thresholdMs), '')
  lines.push('## Statement by statement', '')
  lines.push(row(['Read', 'Statement', 'p50', 'p95']), row(['---', '---', '---:', '---:']))
  for (const r of run.results) {
    if (r.statements.length < 2) continue
    for (const s of r.statements) lines.push(row([`\`${r.id}\``, s.label, fmtMs(s.summary.p50), fmtMs(s.summary.p95)]))
  }
  lines.push('')
  if (run.plan) {
    lines.push(`## Plan of the slowest statement (\`${run.plan.id}\`, ${run.plan.label})`, '', '```', run.plan.text.trimEnd(), '```', '')
  }
  lines.push('## What this does not show', '')
  lines.push(
    '- Warm cache. The data fits in the operating system\'s page cache on this machine, so these are CPU-bound numbers. Fifty million rows will not fit; the 50M run on a Neon branch (CONNECT LIST) is where reads from disk start to count.',
    '- One busy tenant, even dates, no growth trend. Real usage is lumpier; the shape of the plan does not change with it.',
    '- The blast-radius read (views.ts:123) is left out: it needs commitments and a price move, and the bench database has neither.',
    '',
  )
  return lines.join('\n')
}

// ── the run ─────────────────────────────────────────────────────────────────────────────────

type Sql = ReturnType<typeof import('postgres')>

async function main(): Promise<void> {
  await import('dotenv/config')
  const { performance } = await import('node:perf_hooks')
  const { existsSync, mkdirSync, readFileSync, writeFileSync } = await import('node:fs')
  const { dirname, join } = await import('node:path')
  const { default: postgres } = await import('postgres')
  const { migrate, superuserUrl, withDatabase } = await import('../lib/db/migrate')

  const opts = parseArgs(process.argv.slice(2), process.env)
  const conn = (url: string, max = 2): Sql => postgres(url, { max, prepare: false, onnotice: () => {} })

  let migratorUrl: string
  let loginUrl: string
  let adminUrl: string | null = null
  let database: string
  if (opts.external) {
    const t = assertExternalTarget(process.env, opts.scratchBranch)
    migratorUrl = t.migratorUrl
    loginUrl = t.loginUrl
    database = t.database
  } else {
    assertLocalTarget(opts.database, process.env)
    database = opts.database
    const base = process.env.DATABASE_MIGRATOR_URL
    const login = process.env.DATABASE_URL
    if (!base || !login) throw new Error('bench-usage: DATABASE_MIGRATOR_URL and DATABASE_URL must be set (copy .env.example to .env).')
    migratorUrl = withDatabase(base, database)
    loginUrl = withDatabase(login, database)
    adminUrl = superuserUrl()
  }

  let peakRss = 0
  const sampler = setInterval(() => {
    peakRss = Math.max(peakRss, process.memoryUsage().rss)
  }, 500)
  sampler.unref()

  let created = false
  const admin = adminUrl ? conn(withDatabase(adminUrl, 'postgres'), 1) : null
  let sup: Sql | null = null
  let mig: Sql | null = null
  let login: Sql | null = null
  try {
    if (admin && adminUrl) {
      await admin.unsafe(`DROP DATABASE IF EXISTS "${database}" WITH (FORCE)`)
      await admin.unsafe(`CREATE DATABASE "${database}" TEMPLATE template0 ENCODING 'UTF8' LOCALE 'C.UTF-8'`)
      created = true
      sup = conn(withDatabase(adminUrl, database), 1)
      await sup.unsafe(`CREATE EXTENSION IF NOT EXISTS btree_gist; CREATE EXTENSION IF NOT EXISTS pgcrypto; CREATE COLLATION IF NOT EXISTS tr_tr (provider = icu, locale = 'tr-TR');`)
      console.log(`  bench: created ${database}; migrating`)
      await migrate({ migrationsDir: join(process.cwd(), 'db', 'migrations'), rolesPath: join(process.cwd(), 'db', 'roles.sql'), migratorUrl, log: () => {} })
      // The same database grants a test clone gets (tests/helpers/db.ts CLONE_DATABASE_GRANTS).
      await sup.unsafe(`REVOKE TEMPORARY ON DATABASE "${database}" FROM PUBLIC`)
      await sup.unsafe(`GRANT CREATE, CONNECT, TEMPORARY ON DATABASE "${database}" TO app_migrator`)
      await sup.unsafe(`GRANT CONNECT ON DATABASE "${database}" TO app_login, app_auth`)
    }
    mig = conn(migratorUrl, 2)
    login = conn(loginUrl, 2)
    const ready = await mig<{ r: string | null }[]>`SELECT to_regclass('register.usage_line')::text AS r`
    if (!ready[0].r) throw new Error('bench-usage: register.usage_line does not exist in the target; migrate it first.')

    // ── tenants and accounts ──────────────────────────────────────────────────────────────
    const [{ today }] = await mig<{ today: string }[]>`SELECT current_date::text AS today`
    const [{ version }] = await mig<{ version: string }[]>`SELECT split_part(version(), ' on ', 1) AS version`
    const PROVIDERS = ['anthropic', 'openai', 'google_vertex', 'aws_bedrock', 'azure_foundry', 'mistral']
    const suffix = (await mig<{ s: string }[]>`SELECT substr(md5(random()::text), 1, 8) AS s`)[0].s
    const makeTenant = async (name: string): Promise<string> => {
      const slug = `bench-${name}-${suffix}`
      const [r] = await mig!<{ id: string }[]>`
        WITH org AS (INSERT INTO auth.organization (name, slug) VALUES (${slug}, ${slug}) RETURNING id)
        INSERT INTO core.tenant (id, slug, display_name, org_type, kyb_tier, jurisdiction, tax_residency, registered_address)
        SELECT org.id, ${slug}, ${slug}, 'customer'::core.org_type, 'T0'::core.kyb_tier, 'US', 'US', '{"line1":"1 Bench Way","city":"Benchville"}'::jsonb FROM org
        RETURNING id`
      return r.id
    }
    const makeAccounts = async (tenantId: string, n: number): Promise<{ ids: string[]; providers: string[] }> => {
      const ids: string[] = []
      const providers: string[] = []
      for (let i = 0; i < n; i++) {
        const provider = PROVIDERS[i % PROVIDERS.length]
        const [r] = await mig!<{ id: string }[]>`
          INSERT INTO register.provider_account (tenant_id, provider, external_account_id, display_name, adapter)
          VALUES (${tenantId}, ${provider}::register.provider_kind, ${`bench-${i}`}, ${`Bench account ${i}`}, 'manual_csv')
          RETURNING id`
        ids.push(r.id)
        providers.push(provider)
      }
      return { ids, providers }
    }
    const bigTenant = await makeTenant('big')
    const bigAccounts = await makeAccounts(bigTenant, BIG_ACCOUNTS)
    const smalls: Array<{ id: string; accounts: { ids: string[]; providers: string[] } }> = []
    for (let i = 0; i < SMALL_TENANTS; i++) {
      const id = await makeTenant(`small${i}`)
      smalls.push({ id, accounts: await makeAccounts(id, 1) })
    }

    // ── load ─────────────────────────────────────────────────────────────────────────────
    const load = async (tenantId: string, accounts: { ids: string[]; providers: string[] }, total: number): Promise<void> => {
      for (const [from, to] of chunksOf(total)) {
        await mig!.unsafe(loadSql(from, to), [tenantId, accounts.ids, accounts.providers, today, opts.days] as never[])
        if (total >= 500_000) console.log(`  bench: loaded ${fmtInt(to)} / ${fmtInt(total)}`)
      }
    }
    const t0 = performance.now()
    for (const s of smalls) await load(s.id, s.accounts, SMALL_TENANT_ROWS)
    await load(bigTenant, bigAccounts, opts.rows)
    const loadSeconds = (performance.now() - t0) / 1000
    await mig.unsafe('ANALYZE register.usage_line')
    const [counts] = await mig<{ big: string; total: string }[]>`
      SELECT count(*) FILTER (WHERE tenant_id = ${bigTenant})::text AS big, count(*)::text AS total FROM register.usage_line
       WHERE tenant_id IN (SELECT id FROM core.tenant WHERE slug LIKE ${`bench-%-${suffix}`})`
    const rowsInBig = Number.parseInt(counts.big, 10)
    const rowsTotal = Number.parseInt(counts.total, 10)
    const [sz] = await mig<{ t: string; i: string; a: string }[]>`
      SELECT pg_table_size('register.usage_line')::text AS t, pg_indexes_size('register.usage_line')::text AS i, pg_total_relation_size('register.usage_line')::text AS a`
    if (opts.loadOnly) {
      console.log(`  bench: ${fmtInt(rowsTotal)} rows in ${loadSeconds.toFixed(1)} s in ${database}; big tenant ${bigTenant}; stopping (--load-only)`)
      return
    }
    console.log(`  bench: ${fmtInt(rowsTotal)} rows in ${loadSeconds.toFixed(1)} s; measuring`)

    // ── measure ──────────────────────────────────────────────────────────────────────────
    const asTenant = async <T>(tenantId: string, fn: (tx: Sql) => Promise<T>): Promise<T> =>
      login!.begin(async (tx) => {
        await tx.unsafe('SET LOCAL ROLE app_tenant')
        await tx`SELECT set_config('app.tenant_id', ${tenantId}, true), set_config('app.user_id', '', true),
                        set_config('app.role', 'owner', true), set_config('app.org_type', 'customer', true), set_config('app.env', 'test', true)`
        return fn(tx as unknown as Sql)
      }) as Promise<T>

    const ctx = { today }
    const timeQuery = async (q: BenchQuery): Promise<QueryResult> => {
      const total: number[] = []
      const per: number[][] = q.statements.map(() => [])
      let first = 0
      for (let run = 0; run < opts.warmup + opts.runs; run++) {
        const t = performance.now()
        const body = async (tx: Sql): Promise<void> => {
          for (let i = 0; i < q.statements.length; i++) {
            const s = q.statements[i]
            const ts = performance.now()
            await tx.unsafe(s.sql, (s.args ? s.args(ctx) : []) as never[])
            if (run >= opts.warmup) per[i].push(performance.now() - ts)
          }
        }
        if (q.as === 'migrator') await mig!.begin(async (tx) => body(tx as unknown as Sql))
        else await asTenant(bigTenant, body)
        const ms = performance.now() - t
        if (run === 0) first = ms
        if (run >= opts.warmup) total.push(ms)
      }
      return {
        id: q.id,
        class: q.class,
        what: q.what,
        source: q.source,
        runs: total.length,
        firstMs: first,
        summary: summarise(total),
        statements: q.statements.map((s, i) => ({ label: s.label, summary: summarise(per[i]) })),
      }
    }

    const results: QueryResult[] = []
    for (const q of QUERIES) {
      const r = await timeQuery(q)
      results.push(r)
      console.log(`  bench: ${q.class.padEnd(5)} ${q.id.padEnd(26)} p50 ${fmtMs(r.summary.p50).padStart(9)}  p95 ${fmtMs(r.summary.p95).padStart(9)}`)
    }

    // The upload chunk: fresh keys, rolled back so the table stays the size it was measured at.
    {
      const samples: number[] = []
      let first = 0
      const sentinel = new Error('bench-rollback')
      for (let run = 0; run < opts.warmup + opts.runs; run++) {
        const payload = JSON.stringify(
          Array.from({ length: 1000 }, (_, i) => ({
            source_line_id: `W${run}-${i}`, statement_version: 1, occurred_on: today, provider: 'anthropic', served_provider: null,
            account_ref: 'acct-0', project_ref: `proj-${i % 200}`, team_ref: `team-${i % 25}`, workload_ref: null, model: `model-${i % 40}`,
            class: 'input_uncached', quantity: 1000 + i, qty_reference: null, unit: 'token', cost: 0.01, currency: 'USD', cost_usd_ref: 0.01, fx_rate_id: null, dtok: 0.001,
          })),
        )
        const t = performance.now()
        let ms = 0
        try {
          await asTenant(bigTenant, async (tx) => {
            await tx.unsafe(INGEST_SQL, [bigTenant, bigAccounts.ids[0], payload] as never[])
            ms = performance.now() - t
            throw sentinel
          })
        } catch (e) {
          if (e !== sentinel) throw e
        }
        if (run === 0) first = ms
        if (run >= opts.warmup) samples.push(ms)
      }
      const r: QueryResult = {
        id: INGEST_QUERY.id, class: 'write', what: INGEST_QUERY.what, source: INGEST_QUERY.source, runs: samples.length, firstMs: first,
        summary: summarise(samples), statements: [{ label: 'chunk', summary: summarise(samples) }],
      }
      results.push(r)
      console.log(`  bench: write ${r.id.padEnd(26)} p50 ${fmtMs(r.summary.p50).padStart(9)}  p95 ${fmtMs(r.summary.p95).padStart(9)}`)
    }

    // ── the plan of the slowest page statement ───────────────────────────────────────────
    const verdict = decide(results.map((r) => ({ id: r.id, class: r.class, p95: r.summary.p95 })), opts.thresholdMs)
    let plan: BenchRun['plan'] = null
    const worstQuery = QUERIES.find((q) => q.id === verdict.worstId)
    if (worstQuery) {
      const wr = results.find((r) => r.id === worstQuery.id)
      const slowest = wr ? wr.statements.reduce((a, b) => (b.summary.p50 > a.summary.p50 ? b : a)) : null
      const stmt = slowest ? worstQuery.statements.find((s) => s.label === slowest.label) : null
      if (stmt) {
        const text = await asTenant(bigTenant, async (tx) => {
          const out = await tx.unsafe(`EXPLAIN (ANALYZE, BUFFERS, COSTS OFF, TIMING OFF) ${stmt.sql}`, (stmt.args ? stmt.args(ctx) : []) as never[])
          return (out as unknown as Array<Record<string, string>>).map((o) => o['QUERY PLAN']).join('\n')
        })
        plan = { id: worstQuery.id, label: stmt.label, text }
      }
    }

    const run: BenchRun = {
      database,
      mode: opts.external ? 'external' : 'local',
      rowsRequested: opts.rows,
      rowsInBigTenant: rowsInBig,
      rowsTotal,
      days: opts.days,
      today,
      runs: opts.runs,
      warmup: opts.warmup,
      loadSeconds,
      loadRowsPerSecond: Math.round(rowsTotal / loadSeconds),
      sizes: { table: Number(sz.t), indexes: Number(sz.i), total: Number(sz.a) },
      postgres: version,
      peakNodeRssBytes: peakRss,
      results,
      plan,
      verdict,
    }
    const md = renderReport(run)
    if (opts.report) {
      mkdirSync(dirname(opts.report), { recursive: true })
      const existing = existsSync(opts.report) ? readFileSync(opts.report, 'utf8') : null
      writeFileSync(opts.report, keepNotes(md, existing))
      console.log(`  bench: report -> ${opts.report}`)
    }
    if (opts.json) {
      mkdirSync(dirname(opts.json), { recursive: true })
      writeFileSync(opts.json, JSON.stringify(run, null, 2))
    }
    console.log(`\n  bench: ${verdict.text}`)
    if (opts.external) console.log(`  bench: external mode leaves the bench-*-${suffix} tenants in place; delete the branch.`)
  } finally {
    clearInterval(sampler)
    await Promise.allSettled([login?.end({ timeout: 5 }), mig?.end({ timeout: 5 }), sup?.end({ timeout: 5 })])
    if (admin) {
      if (created && !opts.keep) {
        await admin.unsafe(`DROP DATABASE IF EXISTS "${database}" WITH (FORCE)`)
        console.log(`  bench: dropped ${database}`)
      } else if (created) console.log(`  bench: kept ${database} (drop it with: DROP DATABASE "${database}")`)
      await admin.end({ timeout: 5 })
    }
  }
}

if (process.argv[1] && /bench-usage\.[cm]?[jt]s$/.test(process.argv[1])) {
  main().then(
    () => process.exit(0),
    (err: unknown) => {
      console.error(`\n  bench-usage failed: ${err instanceof Error ? err.message : String(err)}\n`)
      process.exit(1)
    },
  )
}
