/* The desk area's scheduled work (ADR-17; `pnpm clock advance` runs due jobs in order;
   P5B-desk.md build items 1/3/4). Each job is a function of the business clock and the
   database, idempotent, returning a summary the runner writes to `ops.job_run.detail`.
   Registration with the runner (`lib/jobs/runner.ts`, P5-I) is that package's — this file
   does not import it, so neither package waits on the other, same convention as
   `lib/jobs/transfers.ts` (P5-E).

     realise_at_expiry   commitments whose term has ended, on a deal with a frozen baseline
                          and no realised_stranded yet → 05 §3 rule 2: the same model_version
                          that produced the baseline, actuals substituted for the forecast
                          (`domain/strand.realise`). PROXY NOTE: actual daily consumption is
                          read directly off `register.usage_line` filtered to the
                          commitment's tenant/provider/date window — the full
                          account+model+date-window attribution rules (`domain/attribution`,
                          owned by the register area) are not duplicated here. Flagged in
                          the report as a request to reconcile once that wiring exists.
     desk_handoff_leads   commitments with projected stranding strictly above $150k
                          (`domain/desk-fee.needsDeskHandoff`) and no open seller lead yet →
                          an auto-created `desk.lead` row (09 §6(a).7; source='auto_150k').
     desk_sla_breach      the register-ops clocks (15 bd scan, 10 bd first number — 14 §1) —
                          a tenant past either deadline with no successful ingest yet pages
                          `ops.internal_alert` (`ingest_stale`), once per tenant per day.

   WHICH CHAIN (SECURITY-R1 SEC-064). These three are the desk's own CRM facts about a
   customer — that the desk opened a lead on it with its projected stranding, measured its
   realised stranding, paged about its onboarding — and they used to be written into the
   CUSTOMER's audit chain, which the customer reads at /register/audit (and whose hashes it
   can confirm by guessing a detail). They go to the staff chain (`tenantId: null`), which
   row-level security keeps from every tenant, and name the organisation in the detail — the
   same move lib/jobs/compliance.ts made for the halt notice.

   A JOB THAT CANNOT READ FAILS (debt register #37, Round 4 · Part 2). `desk_handoff_leads` and
   `desk_sla_breach` once ended their candidate read in `.catch(() => [])`, so a failed read looked
   like "nothing to do" and `job_run` said `done`. They throw now (tests/perimeter/swallowed-reads.test.ts).

   The fourth desk job, `desk_weekly_snapshot` (Round 4 · Part 2, #66), lives in
   lib/jobs/desk-weekly-snapshot.ts. */
import { realise, STRAND_MODEL_VERSION } from '@/domain/strand'
import { needsDeskHandoff } from '@/domain/desk-fee'
import { addBusinessDays } from '@/domain/clock'
import { Decimal } from '@/domain/decimal'
import type { ProviderKind } from '@/domain/enums'
import { clock } from '@/lib/clock'
import { instrumentFor } from '@/lib/actions/market-seller/rules'
import { jobActor, systemCtx } from '@/lib/actions/transfers/actor'
import { writeAudit } from '@/lib/queries/auth/audit'
import { asDeskJob, raw, rows, toIso, toIsoDate } from '@/lib/queries/desk/sql'

export type DeskJobKind = 'realise_at_expiry' | 'desk_handoff_leads' | 'desk_sla_breach'

export interface DeskJobSummary {
  kind: DeskJobKind
  at: string
  examined: number
  changed: number
  detail: Record<string, string | number | boolean | null>
}

function summary(kind: DeskJobKind, examined: number, changed: number, detail: DeskJobSummary['detail'] = {}): DeskJobSummary {
  return { kind, at: clock().iso(), examined, changed, detail }
}

export async function realiseAtExpiry(): Promise<DeskJobSummary> {
  const today = clock().today()
  const ctx = systemCtx(jobActor('realise_at_expiry'))

  const candidates = await asDeskJob((tx) =>
    rows<{
      deal_id: string; tenant_id: string; baseline_stranded: string; baseline_currency: string
      commitment_id: string; provider: string; starts_on: unknown; ends_on: unknown
    }>(
      tx,
      raw`
        select d.id as deal_id, d.tenant_id, d.baseline_stranded::text, d.baseline_currency,
               c.id as commitment_id, c.provider::text, c.starts_on, c.ends_on
          from desk.deal d
          join register.commitment c on c.id = d.commitment_id
         where d.baseline_stranded is not null
           and d.realised_stranded is null
           and c.ends_on <= ${today}::date
      `,
    ),
  )

  let changed = 0
  for (const row of candidates) {
    const daily = await asDeskJob((tx) =>
      rows<{ occurred_on: unknown; cost: string }>(
        tx,
        raw`
          select occurred_on, sum(cost)::text as cost
            from register.usage_line
           where tenant_id = ${row.tenant_id}::uuid and provider = ${row.provider}::register.provider_kind
             and occurred_on >= ${row.starts_on}::date and occurred_on <= ${row.ends_on}::date
           group by occurred_on
        `,
      ),
    )
    const result = realise({ remaining: new Decimal(row.baseline_stranded), modelVersion: STRAND_MODEL_VERSION }, daily.map((d) => new Decimal(d.cost)), STRAND_MODEL_VERSION)

    await asDeskJob((tx) =>
      tx.execute(raw`
        update desk.deal
           set realised_stranded = ${result.realisedStranded.toString()}, realised_model_version = ${result.modelVersion}, measured_at = ops.now()
         where id = ${row.deal_id}::uuid
      `),
    )
    await writeAudit({ tenantId: null, actorUserId: null, action: 'desk.deal.realised', resource: `deal:${row.deal_id}`, meta: { tenantId: row.tenant_id, realisedStranded: result.realisedStranded.toString(), totalConsumed: result.totalConsumed.toString() } })
    changed++
  }
  void ctx
  return summary('realise_at_expiry', candidates.length, changed, { model_version: STRAND_MODEL_VERSION })
}

export async function deskHandoffLeads(): Promise<DeskJobSummary> {
  // The candidate read has no `.catch` (debt register #37, Round 4 · Part 2): a read that fails is
  // not "no candidates". It throws, the runner records `ops.job_run` as `failed`, and the desk hears
  // that no lead was looked for — the job used to report success having examined nothing.
  // The $150k gate reads `stranding_forecast.stranded_p50` (register.stranding_forecast has
  // the figure; register.commitment_spread does not carry a comparable USD projection) —
  // the newest forecast per commitment, assumed USD-denominated for the threshold compare.
  const candidates = await asDeskJob((tx) =>
    rows<{ commitment_id: string; tenant_id: string; provider: ProviderKind; projected_stranding_usd: string | null; currency: string }>(
      tx,
      raw`
        select distinct on (c.id)
               c.id as commitment_id, c.tenant_id, c.provider::text as provider, f.stranded_p50::text as projected_stranding_usd, f.currency
          from register.commitment c
          join register.stranding_forecast f on f.commitment_id = c.id
         where f.currency = 'USD'
           and not exists (select 1 from desk.lead l where l.commitment_id = c.id and l.side = 'seller')
         order by c.id, f.computed_at desc
      `,
    ),
  )

  let changed = 0
  for (const row of candidates) {
    if (!row.projected_stranding_usd || !needsDeskHandoff(row.projected_stranding_usd)) continue
    // The market instrument follows the PROVIDER (the commitment's `kind` is a different enum);
    // a provider the market does not list leaves it null — the desk still gets the lead.
    const instrument = instrumentFor(row.provider)
    await asDeskJob((tx) =>
      tx.execute(raw`
        insert into desk.lead (tenant_id, side, commitment_id, instrument, projected_stranding_usd, currency, source)
        values (${row.tenant_id}::uuid, 'seller', ${row.commitment_id}::uuid, ${instrument}::market.instrument_kind, ${row.projected_stranding_usd}, ${row.currency}, 'auto_150k')
      `),
    )
    await writeAudit({ tenantId: null, actorUserId: null, action: 'desk.lead.auto_created', resource: `commitment:${row.commitment_id}`, meta: { tenantId: row.tenant_id, projectedStrandingUsd: row.projected_stranding_usd } })
    changed++
  }
  return summary('desk_handoff_leads', candidates.length, changed)
}

export async function deskSlaBreach(): Promise<DeskJobSummary> {
  // Same rule as `deskHandoffLeads` (debt #37): the tenant read throws on failure, so a breached
  // onboarding clock is never missed under a job that said it ran clean.
  const today = clock().today()
  const rowsOut = await asDeskJob((tx) =>
    rows<{ tenant_id: string; tenant_name: string; first_run: unknown; last_success: unknown }>(
      tx,
      raw`
        select t.id as tenant_id, t.display_name as tenant_name, min(r.started_at) as first_run, max(r.finished_at) filter (where r.status = 'ok') as last_success
          from core.tenant t
          left join register.ingest_run r on r.tenant_id = t.id
         where t.org_type = 'customer'
         group by t.id, t.display_name
      `,
    ),
  )

  let changed = 0
  for (const r of rowsOut) {
    const firstRunIso = toIso(r.first_run as never)
    if (!firstRunIso) continue
    const firstRunDate = toIsoDate(r.first_run as never) as string
    const scanDeadline = addBusinessDays(firstRunDate, 15, 'US')
    const firstNumberDeadline = addBusinessDays(firstRunDate, 10, 'US')
    const breached = !r.last_success && (today > scanDeadline || today > firstNumberDeadline)
    if (!breached) continue

    const already = await asDeskJob((tx) =>
      rows<{ id: string }>(tx, raw`select id::text from ops.internal_alert where subject_ref = ${r.tenant_id} and title = 'ingest_stale' and acknowledged_at is null and paged_at::date = ${today}::date`),
    )
    if (already.length > 0) continue

    await asDeskJob((tx) =>
      tx.execute(raw`
        insert into ops.internal_alert (severity, title, body, subject_ref)
        values (2, 'ingest_stale', ${`${r.tenant_name} has no successful ingest run past its scan/first-number SLA`}, ${r.tenant_id})
      `),
    )
    await writeAudit({ tenantId: null, actorUserId: null, action: 'desk.register_ops.sla_breached', resource: `tenant:${r.tenant_id}`, meta: { tenantId: r.tenant_id, scanDeadline, firstNumberDeadline } })
    changed++
  }
  return summary('desk_sla_breach', rowsOut.length, changed)
}
