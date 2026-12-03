/* View-model for `/desk/register-ops`, `/desk/reconciliation`, `/desk/renewals`
   (P5B-desk.md build items 2 and 6). */
import { addBusinessDays } from '@/domain/clock'
import { clock } from '@/lib/clock'
import { raw, readAsDesk, readOrNull, rows, toIso, toIsoDate } from './sql'
import { COMPLIANCE_ALERT_TITLES } from '@/lib/queries/compliance/alerts'
import { needOf } from '@/lib/queries/staff-reads'
import type { AppSession } from '@/lib/auth/session'

// ── register-ops ────────────────────────────────────────────────────────────────────────
export interface TenantIngestHealth {
  tenantId: string
  tenantName: string
  lastIngestAt: string | null
  scanSlaDeadline: string | null
  scanSlaBreached: boolean
  firstNumberSlaDeadline: string | null
  firstNumberSlaBreached: boolean
  blockedMonthsPct: number | null
}

export async function registerOpsHealth(session: AppSession): Promise<TenantIngestHealth[]> {
  const today = clock().today()
  return readAsDesk(session, needOf('desk/ops.registerOpsHealth'), async (tx) => {
    /* A FAILED READ IS NOT AN EMPTY QUEUE (21 Sep 2026). `.catch(() => [])` here rendered
       "No tenant has an open ingest issue." on /desk/register-ops — a desk seat closing the
       board on a read that never happened. `readOrNull` tolerates a pending migration WITH a
       log and rethrows everything else, so the page fails loudly instead of lying quietly. */
    const runs = (await readOrNull('desk.ingestHealth', () => rows<{ tenant_id: string; tenant_name: string; last_ingest: unknown; first_run: unknown; blocked_pct: string | null }>(
      tx,
      raw`
        select t.id as tenant_id, t.display_name as tenant_name,
               max(r.finished_at) as last_ingest,
               min(r.started_at) as first_run,
               round(100.0 * count(*) filter (where r.recon_delta_pct > 2.0) / nullif(count(*), 0), 2) as blocked_pct
          from core.tenant t
          left join register.ingest_run r on r.tenant_id = t.id
         where t.org_type = 'customer'
         group by t.id, t.display_name
         order by t.display_name
      `,
      ))) ?? []

    return runs.map((r) => {
      const firstRunIso = toIso(r.first_run as never)
      const scanDeadline = firstRunIso ? addBusinessDays(firstRunIso.slice(0, 10), 15, 'US') : null
      const firstNumberDeadline = firstRunIso ? addBusinessDays(firstRunIso.slice(0, 10), 10, 'US') : null
      return {
        tenantId: r.tenant_id, tenantName: r.tenant_name, lastIngestAt: toIso(r.last_ingest as never),
        scanSlaDeadline: scanDeadline, scanSlaBreached: scanDeadline !== null && scanDeadline < today && !r.last_ingest,
        firstNumberSlaDeadline: firstNumberDeadline, firstNumberSlaBreached: firstNumberDeadline !== null && firstNumberDeadline < today && !r.last_ingest,
        blockedMonthsPct: r.blocked_pct === null ? null : Number(r.blocked_pct), // lint-fmt-allow: a percentage of months, not money
      }
    })
  })
}

export interface InternalAlertRow {
  id: string
  severity: number
  title: string
  body: string
  subjectRef: string | null
  pagedAt: string
  acknowledgedAt: string | null
}

/* THE INDEX'S PAGES STAY ON THE INDEX SIDE (SECURITY-R1 SEC-018). `ops.internal_alert` is one
   table for every pager in the building, and the index jobs page into it too: the quarterly
   review names each panel contributor (`index_quarterly_review:contributor:…`), a recompute
   divergence carries values and counts — exactly what 0013 says staff must not see. Every
   te_staff seat opens /desk/register-ops, so this read takes no alert whose subject is the
   index's (`index…`), except the one the index sends the desk on purpose: an evidence pack
   returned from intake (`index_intake:<slice>`), which is desk work. An alert with no subject
   is the desk's own. The database holds the same line for app_staff (0705, SEC-L5);
   `starts_with` is exact where a LIKE pattern would read `_` as any character.

   NOR COMPLIANCE'S PAGES (SECURITY-R2 SEC2-014). A sanctions hit, an amber review past its SLA,
   a registration collision, a red Mode 1 price, a reveal or search burst page compliance
   (`COMPLIANCE_ALERT_TITLES`, lib/queries/compliance/alerts.ts). The desk reading "a nightly
   sanctions re-screen returned a hit" beside the refusal that followed was the tipping-off the
   neutral code exists to prevent, so those titles are left out here, and 0911 refuses them to
   every app_staff session but app_compliance. */
export async function internalAlerts(session: AppSession): Promise<InternalAlertRow[]> {
  return readAsDesk(session, needOf('desk/ops.internalAlerts'), (tx) =>
    rows<{ id: string; severity: number; title: string; body: string; subject_ref: string | null; paged_at: unknown; acknowledged_at: unknown }>(
      tx,
      raw`select id, severity, title, body, subject_ref, paged_at, acknowledged_at
            from ops.internal_alert
           where (subject_ref is null
                  or not starts_with(subject_ref, 'index')
                  or starts_with(subject_ref, 'index_intake:'))
             and title not in ${[...COMPLIANCE_ALERT_TITLES]}
           order by paged_at desc
           limit 100`,
    ).then((r) => r.map((x) => ({ id: x.id, severity: x.severity, title: x.title, body: x.body, subjectRef: x.subject_ref, pagedAt: toIso(x.paged_at as never) ?? '', acknowledgedAt: toIso(x.acknowledged_at as never) }))),
  )
}

// ── reconciliation ──────────────────────────────────────────────────────────────────────
export interface ReconciliationRunRow {
  id: string
  kind: string
  ranAt: string
  scopeRef: string | null
  breakCount: number
  maxBreakAbs: string
  currency: string
  status: string
  sev: number | null
  blocksCounterpartyId: string | null
  blocksCounterpartyName: string | null
  resolvedAt: string | null
}

export async function reconciliationRuns(session: AppSession): Promise<ReconciliationRunRow[]> {
  return readAsDesk(session, needOf('desk/ops.reconciliationRuns'), (tx) =>
    rows<{
      id: string; kind: string; ran_at: unknown; scope_ref: string | null; break_count: number; max_break_abs: string
      currency: string; status: string; sev: number | null; blocks_id: string | null; blocks_name: string | null; resolved_at: unknown
    }>(
      tx,
      raw`
        select r.id, r.kind::text, r.ran_at, r.scope_ref, r.break_count, r.max_break_abs::text, r.currency, r.status,
               r.sev, r.blocks_counterparty_tenant_id as blocks_id, t.display_name as blocks_name, r.resolved_at
          from ops.reconciliation_run r
          left join core.tenant t on t.id = r.blocks_counterparty_tenant_id
         order by r.ran_at desc
         limit 100
      `,
    ).then((r) => r.map((x) => ({
      id: x.id, kind: x.kind, ranAt: toIso(x.ran_at as never) ?? '', scopeRef: x.scope_ref, breakCount: x.break_count,
      maxBreakAbs: x.max_break_abs, currency: x.currency, status: x.status, sev: x.sev,
      blocksCounterpartyId: x.blocks_id, blocksCounterpartyName: x.blocks_name, resolvedAt: toIso(x.resolved_at as never),
    }))),
  )
}

// ── renewals ─────────────────────────────────────────────────────────────────────────────
export interface RenewalObservationRow {
  id: string
  provider: string
  cohort: string
  asOf: string
  treatedRenewalRate: string | null
  controlRenewalRate: string | null
  deltaPp: string | null
  nTreated: number
  nControl: number
}

export async function renewalObservations(session: AppSession): Promise<RenewalObservationRow[]> {
  return readAsDesk(session, needOf('desk/ops.renewalObservations'), (tx) =>
    rows<{
      id: string; provider: string; cohort: string; as_of: unknown; treated_renewal_rate: string | null
      control_renewal_rate: string | null; delta_pp: string | null; n_treated: number; n_control: number
    }>(
      tx,
      raw`select id, provider::text, cohort, as_of, treated_renewal_rate::text, control_renewal_rate::text, delta_pp::text, n_treated, n_control
            from register.renewal_observation order by as_of desc limit 100`,
    ).then((r) => r.map((x) => ({
      id: x.id, provider: x.provider, cohort: x.cohort, asOf: toIsoDate(x.as_of as never) ?? '',
      treatedRenewalRate: x.treated_renewal_rate, controlRenewalRate: x.control_renewal_rate, deltaPp: x.delta_pp,
      nTreated: x.n_treated, nControl: x.n_control,
    }))),
  )
}
