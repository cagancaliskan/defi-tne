/* COMPLIANCE'S PAGER (SECURITY-R2 SEC2-014; lens LP2-02).

   `ops.internal_alert` is one table for every pager in the building. The nightly sanctions
   re-screen and the amber-review SLA page compliance there (lib/jobs/compliance.ts:
   `sanctions_hit`, `sla_breach`) — and the only reader was the desk's register-ops board
   (lib/queries/desk/ops.ts `internalAlerts`) and IT's mock panel. A desk salesperson read "a
   nightly sanctions re-screen returned a hit" at 02:15, and the same morning Northwind's match was
   refused `party_suspended`: the neutral code was meant to say "not now", never "why" (the
   tipping-off class F6 removed the desk from). The analyst the alert was for never saw it.

   So a pager row whose title is in `COMPLIANCE_ALERT_TITLES` is compliance's alone:
     · `internalAlerts` (the desk) and `mockPanel` (IT) leave these titles out;
     · migration 0911 holds the same line for every app_staff session — a RESTRICTIVE SELECT
       policy that lets a compliance-titled row through only to `app_compliance` (compliance and
       head_compliance seats and the compliance jobs). tests/perimeter/compliance-alerts.test.ts
       holds this list and 0911's equal;
     · `complianceAlerts` is the reader W5's Compliance › To do draws (V18).

   The titles are matched, not the subjects: `sla_breach`'s subject is a bare review id.
     sanctions_hit            a nightly re-screen's raw vendor hit (lib/jobs/compliance.ts)
     sla_breach               an amber-hold review past its SLA (lib/jobs/compliance.ts)
     registration_collision   a registration number that collides at profile save (SEC2-010, L1)
     desk_mode1_red           a red Mode 1 price the desk chose (SEC2-008, L4)
     reveal_burst             an operator past the whole-address reveal budget (SEC2-015, L6)
     search_burst             an operator past the people/organisation search budget (SEC2-019, L6)

   A lane that adds a title adds it here AND in a migration that recreates 0911's policy; the
   perimeter test fails until both agree. */
import type { AppSession } from '@/lib/auth/session'
import { needOf } from '@/lib/queries/staff-reads'
import { raw, readAsCompliance, rows, toIso, type Tx } from './sql'

export const COMPLIANCE_ALERT_TITLES = [
  'sanctions_hit',
  'sla_breach',
  'registration_collision',
  'desk_mode1_red',
  'reveal_burst',
  'search_burst',
] as const

export type ComplianceAlertTitle = (typeof COMPLIANCE_ALERT_TITLES)[number]

const TITLES: ReadonlySet<string> = new Set(COMPLIANCE_ALERT_TITLES)

/** True for a pager title only compliance reads. */
export function isComplianceAlertTitle(title: string): boolean {
  return TITLES.has(title)
}

export interface ComplianceAlertRow {
  id: string
  severity: number
  title: ComplianceAlertTitle
  body: string
  subjectRef: string | null
  pagedAt: string
  acknowledgedAt: string | null
}

/** Compliance's pager, newest first, at most a hundred rows (V18: Compliance › To do). Runs as
 *  `app_compliance` for a compliance seat — the one role 0911 shows these rows to. */
export async function complianceAlerts(session: AppSession): Promise<ComplianceAlertRow[]> {
  return readAsCompliance(session, needOf('compliance/alerts.complianceAlerts'), (tx) =>
    rows<{ id: string; severity: number; title: string; body: string; subject_ref: string | null; paged_at: unknown; acknowledged_at: unknown }>(
      tx,
      raw`select id::text as id, severity, title, body, subject_ref, paged_at, acknowledged_at
            from ops.internal_alert
           where title in ${[...COMPLIANCE_ALERT_TITLES]}
           order by paged_at desc
           limit 100`,
    ).then((r) =>
      r
        .filter((x) => isComplianceAlertTitle(x.title))
        .map((x) => ({
          id: x.id,
          severity: x.severity,
          title: x.title as ComplianceAlertTitle,
          body: x.body,
          subjectRef: x.subject_ref,
          pagedAt: toIso(x.paged_at as never) ?? '',
          acknowledgedAt: toIso(x.acknowledged_at as never),
        })),
    ),
  )
}

/** Pages compliance inside the caller's transaction (an action that already passed its guard, or
 *  a job). The body names what happened and never a customer's value; the subject is a reference
 *  (`user:<id>`, `sanctions_screen:<id>`). An INSERT without RETURNING: the writer need not be able
 *  to read the row back, which under 0911 only compliance can. */
export async function raiseComplianceAlert(
  tx: Tx,
  alert: { title: ComplianceAlertTitle; body: string; subjectRef: string | null; severity?: number },
): Promise<void> {
  await tx.execute(raw`
    insert into ops.internal_alert (severity, title, body, subject_ref)
    values (${alert.severity ?? 2}, ${alert.title}, ${alert.body}, ${alert.subjectRef})
  `)
}
