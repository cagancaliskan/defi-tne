/* View-model for `/compliance/tm` — transaction-monitoring alerts (08 §5, TM1–TM9), the
   2-business-day triage SLA, disposition, false-positive flag; and `/compliance/tm/tuning-log`
   (quarterly tuning entries). */
import type { TmRule } from '@/domain/enums'
import { clock } from '@/lib/clock'
import { needOf } from '@/lib/queries/staff-reads'
import { raw, rows, toIso, readAsCompliance } from './sql'
import type { AppSession } from '@/lib/auth/session'

export interface TmAlertRow {
  id: string
  rule: TmRule
  tenantId: string | null
  tenantName: string | null
  openedAt: string
  triageDueAt: string
  ownerName: string | null
  disposition: string | null
  falsePositive: boolean | null
  caseRef: string | null
}

export interface TmTuningRow {
  id: string
  rule: TmRule
  rationale: string
  changedByName: string | null
  at: string
  /** What the rule was and what it became, as stored (`before` / `after jsonb NOT NULL`), in their
   *  JSON text: a threshold object, or `{ "note": … }` when the officer typed prose (Wave 6,
   *  W6-L2: Records › Rule changes shows Was and Now — the log could never read them back). */
  before: string
  after: string
}

export async function tmAlerts(session: AppSession): Promise<{ asOf: string; open: TmAlertRow[]; disposed: TmAlertRow[] }> {
  const now = clock().iso()
  return readAsCompliance(session, needOf('compliance/tm.tmAlerts'), async (tx) => {
    const base = raw`
      select a.id, a.rule, a.subject_tenant_id as tenant_id, t.display_name as tenant_name, a.opened_at, a.triage_due_at,
             u.name as owner_name, a.disposition, a.false_positive, a.case_ref
        from compliance.tm_alert a
        left join core.tenant t on t.id = a.subject_tenant_id
        left join auth."user" u on u.id = a.owner_user_id
    `
    const open = await rows<{
      id: string; rule: TmRule; tenant_id: string | null; tenant_name: string | null; opened_at: unknown; triage_due_at: unknown
      owner_name: string | null; disposition: string | null; false_positive: boolean | null; case_ref: string | null
    }>(tx, raw`${base} where a.disposition is null order by a.triage_due_at asc`)
    const disposed = await rows<typeof open[number]>(tx, raw`${base} where a.disposition is not null order by a.disposed_at desc limit 30`)

    const toRow = (r: (typeof open)[number]): TmAlertRow => ({
      id: r.id, rule: r.rule, tenantId: r.tenant_id, tenantName: r.tenant_name,
      openedAt: toIso(r.opened_at as never) as string, triageDueAt: toIso(r.triage_due_at as never) as string,
      ownerName: r.owner_name, disposition: r.disposition, falsePositive: r.false_positive, caseRef: r.case_ref,
    })
    return { asOf: now, open: open.map(toRow), disposed: disposed.map(toRow) }
  })
}

export async function tmTuningLog(session: AppSession): Promise<TmTuningRow[]> {
  const out = await readAsCompliance(session, needOf('compliance/tm.tmTuningLog'), (tx) =>
    rows<{ id: string; rule: TmRule; rationale: string; changed_by_name: string | null; at: unknown; before: string; after: string }>(
      tx,
      raw`
        select l.id, l.rule, l.rationale, u.name as changed_by_name, l.at, l.before::text as before, l.after::text as after
          from compliance.tm_tuning_log l
          left join auth."user" u on u.id = l.changed_by
         order by l.at desc
      `,
    ),
  )
  return out.map((r) => ({ id: r.id, rule: r.rule, rationale: r.rationale, changedByName: r.changed_by_name, at: toIso(r.at as never) as string, before: r.before, after: r.after }))
}
