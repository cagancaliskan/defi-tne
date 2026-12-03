/* Report runs: the list and the reconciliation gate.

   The interim row-writer that lived here (`insertReportRunIn` / `buildReportResultsIn`, with
   their own `hashReportToken` and `newReportToken`) was deleted by SECURITY-R1 SEC-048: nothing
   had called it since P5-J's `generateReport()` (`lib/report/generate.ts`) landed, and its
   token hash fell back to an EMPTY pepper. Links are minted and hashed only by
   `lib/report/token.ts` now; the scheme is unchanged, so every stored row still verifies.

   16 §7–§8 and Invariant 18 decide two things here, before any renderer runs:
     · GENERATION is refused when the latest closed month of any source is over the 2% band
       (check 10 "blocks report generation", 16 §5.3). The refusal names the month.
     · the DOLLAR HEADLINE is suppressed when `recon_delta_pct` is NULL or above 0.5%, and
       the delta is printed instead. `recon_delta_pct` is stamped on the row at generation so
       the renderer never re-derives it.

   `report_run` is append-only (0012): the only column that moves is `revoked_at`. The
   signed link is 32 random bytes; only its sha256 (peppered) is stored (16 §10.8).

   WAVE 3 (W3-L5, 26 Sep 2026; w3-register.md §4.7, §5.5; BUILD-SPEC-W3-7 §3.0). Reports is one
   table of reports and weekly summaries, each opening its own sheet, so this page query also
   reads what those sheets need, under the reader's tenant session and nothing wider:
     · `reportRunOf` — one run, for the report sheet (`?sheet=report&id=`);
     · `weeklySummary` — one stored weekly summary, for the weekly sheet (`?sheet=weekly&week=`):
       the SQL /register/alerts/digest/[week] ran, moved here, plus the one commitment its
       recommended action names, so the sheet's button opens that record;
     · `digestPreference` — whether "Email me weekly" is on for THIS person: their own row in
       `register.digest_preference` (0207, RLS: own row only), else the role default the digest
       job uses (`DIGEST_ROLES`). The switch writes through `setDigestPreferenceAction`. */
import { Decimal, dec } from '@/domain/decimal'
import type { TenantContext } from '@/lib/auth/session'
import { DIGEST_ROLES, type DigestBody } from '@/lib/report/digest-plan'
import { isDigestBody } from '@/lib/report/digest-view'
import { asRegisterTenant, one, raw, rows, toIso, type Num, type Tx } from './sql'

/** 16 §8 / PRD §2.10: no dollar headline above this reconciliation delta. */
export const HEADLINE_MAX_RECON_PCT = new Decimal('0.5')
/** 16 §5.3 check 10: above this the month blocks report generation. */
export const GENERATION_MAX_RECON_PCT = new Decimal('2')

export type ReportRunRow = {
  id: string
  kind: string
  reportLang: string
  generatedAt: string
  expiresAt: string
  revokedAt: string | null
  reconDeltaPct: Num
  inputHash: string | null
  generatedByName: string | null
  results: ReportResults
  state: 'valid' | 'expired' | 'revoked'
}

export type ReportResults = {
  as_of?: string
  versions?: Record<string, string>
  headline?: {
    expected_stranded?: string | null
    p10?: string | null
    p90?: string | null
    currency?: string
    lock_date?: string | null
    suppressed?: boolean
    suppressed_reason?: string | null
  }
  completeness_pct?: string | null
  commitments?: number
  sources?: number
  gaps?: string[]
}

/* One select for the list and for one run: the state is the database's (`ops.now()`, the
   business clock), never recomputed at render. */
const RUN_COLUMNS = raw`rr.id::text, rr.kind::text as kind, rr.report_lang, rr.generated_at, rr.expires_at, rr.revoked_at,
                 rr.recon_delta_pct::text as recon_delta_pct, rr.input_hash, register.member_name(rr.generated_by) as generated_by_name, rr.results,
                 case when rr.revoked_at is not null then 'revoked'
                      when rr.expires_at <= ops.now() then 'expired'
                      else 'valid' end as state`

function runOf(x: Record<string, unknown>): ReportRunRow {
  return {
    id: String(x.id),
    kind: String(x.kind),
    reportLang: String(x.report_lang),
    generatedAt: toIso(x.generated_at as string) ?? '',
    expiresAt: toIso(x.expires_at as string) ?? '',
    revokedAt: toIso((x.revoked_at as string | null) ?? null),
    reconDeltaPct: (x.recon_delta_pct as string | null) ?? null,
    inputHash: (x.input_hash as string | null) ?? null,
    generatedByName: (x.generated_by_name as string | null) ?? null,
    results: (x.results as ReportResults | null) ?? {},
    state: x.state as ReportRunRow['state'],
  }
}

export async function listReportRuns(ctx: TenantContext): Promise<ReportRunRow[]> {
  return asRegisterTenant(ctx, async (tx) => {
    const r = await rows<Record<string, unknown>>(tx, raw`select ${RUN_COLUMNS} from register.report_run rr order by rr.generated_at desc`)
    return r.map(runOf)
  })
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** A `?id=` that could name a report. Anything else never reaches SQL (a cast would throw). */
export function isRunId(v: string | undefined | null): v is string {
  return typeof v === 'string' && UUID.test(v)
}

/** One run of this organisation's, or null: an id from another organisation is not found (RLS),
 *  exactly like an id that does not exist — the sheet cannot tell them apart, and says nothing. */
export async function reportRunOf(ctx: TenantContext, id: string): Promise<ReportRunRow | null> {
  if (!isRunId(id)) return null
  return asRegisterTenant(ctx, async (tx) => {
    const x = await one<Record<string, unknown>>(tx, raw`select ${RUN_COLUMNS} from register.report_run rr where rr.id = ${id}::uuid`)
    return x ? runOf(x) : null
  })
}

// ── the weekly summary (05 §2.8; w3-register.md §4.7 "Weekly summary sheet") ──────────────

/** A `?week=` that could name a stored summary: a Monday's date, `YYYY-MM-DD`. The sheet reads
 *  nothing for any other shape — the RETIRED row's own constraint (`\d{4}-\d{2}-\d{2}`). */
export function isWeek(v: string | undefined | null): v is string {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
}

export type WeeklySummary = {
  weekStart: string
  scheduledFor: string
  sentAt: string | null
  /** The stored body, AS BUILT AND SENT — or null when the row holds a shape this build cannot
   *  read (the sheet then says it has nothing to show, never a recomputed figure). */
  body: DigestBody | null
  /** The commitment the recommended action names, when exactly one of this organisation's
   *  commitments carries that label: its own listed id first, else a unique label match. Null
   *  sends the reader to Commitments. */
  subjectCommitmentId: string | null
}

/** Which record the recommended action's button opens (w3-register.md §4.7: "the commitment of
 *  that exact label, else Commitments"). Pure: the summary's own top list is searched first,
 *  because it carries the id the job read; a label the list does not hold is looked up by the
 *  caller. `fix_ingest` names a source and `none` names nothing. */
export function subjectFromBody(body: DigestBody): { commitmentId: string | null; lookUp: string | null } {
  const a = body.recommendedAction
  if ((a.code !== 'lock_imminent' && a.code !== 'review_stranding') || !a.subject) return { commitmentId: null, lookUp: null }
  const listed = body.topCommitments.filter((t) => t.label === a.subject)
  if (listed.length === 1) return { commitmentId: listed[0].commitmentId, lookUp: null }
  return { commitmentId: null, lookUp: listed.length === 0 ? a.subject : null }
}

export async function weeklySummary(ctx: TenantContext, week: string): Promise<WeeklySummary | null> {
  if (!isWeek(week)) return null
  return asRegisterTenant(ctx, async (tx) => {
    const row = await one<{ week_start: string; scheduled_for: string; sent_at: string | null; body: unknown }>(
      tx,
      raw`select week_start::text as week_start, scheduled_for, sent_at, body from register.weekly_digest where week_start = ${week}::date`,
    )
    if (!row) return null
    const body = isDigestBody(row.body) ? row.body : null
    let subjectCommitmentId: string | null = null
    if (body) {
      const s = subjectFromBody(body)
      subjectCommitmentId = s.commitmentId
      if (!subjectCommitmentId && s.lookUp) {
        const hits = await rows<{ id: string }>(tx, raw`select c.id::text as id from register.commitment c where c.label = ${s.lookUp} limit 2`)
        subjectCommitmentId = hits.length === 1 ? hits[0].id : null
      }
    }
    return {
      weekStart: String(row.week_start),
      scheduledFor: toIso(row.scheduled_for) ?? body?.observedAt ?? '',
      sentAt: toIso(row.sent_at),
      body,
      subjectCommitmentId,
    }
  })
}

// ── "Email me weekly" (0207; A3 W3-D10) ─────────────────────────────────────────────────

/** Whether the weekly mail goes to a seat that never touched the switch: the digest job's role
 *  rule (lib/report/digest-plan.ts `DIGEST_ROLES`) — on for owner, admin, finops and finance. */
export function digestDefault(role: string | null): boolean {
  return role !== null && (DIGEST_ROLES as readonly string[]).includes(role)
}

/** This person's switch in this organisation: their own row, else the role default. The
 *  predicate names the person as well as the tenant, so the answer is theirs even for a reader
 *  whose policies were wider than 0207's own-row rule. */
export async function digestPreference(ctx: TenantContext): Promise<boolean> {
  const row = await asRegisterTenant(ctx, (tx) =>
    one<{ subscribed: boolean }>(
      tx,
      raw`select subscribed from register.digest_preference where tenant_id = ${ctx.tenantId}::uuid and user_id = ${ctx.userId}::uuid`,
    ),
  )
  return row ? Boolean(row.subscribed) : digestDefault(ctx.role)
}

export type ReconGate = {
  /** The latest closed month the gate looked at (`YYYY-MM`), or null when nothing is reconciled. */
  month: string | null
  /** The largest absolute delta across every source in that month, as a percentage. */
  worstDeltaPct: Decimal | null
  blocked: boolean
  blockedSources: { providerAccountId: string | null; adapter: string; deltaPct: string | null }[]
}

/** Check 10 at the report boundary (16 §5.3; Invariant 22). */
export async function reconGateIn(tx: Tx, asOf: string): Promise<ReconGate> {
  const latest = await rows<{ provider_account_id: string | null; adapter: string; month: string; recon_delta_pct: string | null; status: string }>(
    tx,
    raw`select distinct on (coalesce(provider_account_id::text, adapter), to_char(period_start, 'YYYY-MM'))
               provider_account_id::text, adapter, to_char(period_start, 'YYYY-MM') as month,
               recon_delta_pct::text as recon_delta_pct, status
          from register.ingest_run
         where period_start is not null and recon_delta_pct is not null
           and to_char(period_start, 'YYYY-MM') < to_char(${asOf}::date, 'YYYY-MM')
         order by coalesce(provider_account_id::text, adapter), to_char(period_start, 'YYYY-MM'), started_at desc`,
  )
  if (latest.length === 0) return { month: null, worstDeltaPct: null, blocked: false, blockedSources: [] }
  const month = latest.map((l) => l.month).sort().at(-1) as string
  const inMonth = latest.filter((l) => l.month === month)
  let worst: Decimal | null = null
  for (const l of inMonth) {
    if (l.recon_delta_pct === null) continue
    const d = dec(l.recon_delta_pct).abs()
    if (!worst || d.greaterThan(worst)) worst = d
  }
  const blockedSources = inMonth
    .filter((l) => l.recon_delta_pct !== null && dec(l.recon_delta_pct).abs().greaterThan(GENERATION_MAX_RECON_PCT))
    .map((l) => ({ providerAccountId: l.provider_account_id, adapter: l.adapter, deltaPct: l.recon_delta_pct }))
  return { month, worstDeltaPct: worst, blocked: blockedSources.length > 0, blockedSources }
}
