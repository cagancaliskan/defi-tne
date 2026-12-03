/* Compliance › Records › Decisions (Wave 6, W6-C0, 26 Sep 2026; w6-staff-merges.md §5.3, §6.7):
   every decision compliance has recorded, newest first, as one list — the examiner's view of
   what was decided, about whom, and by whom. W6-C0 lands the read (lease L-reads, reviewed by the
   security-round owner); W6-L2 draws it.

   ONE ROW PER DECIDED CASE, from the case tables themselves — never from the audit chain, which
   the Admin › Audit view verifies — so a row is exactly the decision the table holds:

     waitlist    a sign-up approved or declined (`core.waitlist_entry`)
     kyb         a business or identity check cleared or failed (`compliance.kyb_check`; the row
                 does not record who decided — the audit chain does — so `byName` is null)
     sanctions   a name match disposed (`compliance.sanctions_screen`)
     holds       a low-price hold reviewed (`compliance.screen_review`)
     provenance  a provenance declaration reviewed by hand (`compliance.provenance_declaration`)
     tm          an unusual-activity alert disposed (`compliance.tm_alert`; `byName` is its owner)
     appeals     an appeal decided (`compliance.appeal`)
     terms       a customer's commitment terms verified or returned (`register.verification_request`)

   A row carries the organisation's NAME, never an email, an address or an account number, and
   its outcome as the table's own code — the page words it. The member file's History part reads
   the same list for one organisation (`decisionRows(tx, tenantId, …)`, lib/queries/compliance/
   members.ts), so the two can never disagree. Runs as `app_compliance`, through the belt:
   `compliance.case.read` (lib/queries/staff-reads.ts). */
import type { AppSession } from '@/lib/auth/session'
import { needOf } from '@/lib/queries/staff-reads'
import { raw, readAsCompliance, rows, toIso, type Tx } from './sql'

export const DECISION_KINDS = ['waitlist', 'kyb', 'sanctions', 'holds', 'provenance', 'tm', 'appeals', 'terms'] as const
export type DecisionKind = (typeof DECISION_KINDS)[number]

export interface DecisionRow {
  /** The decided row's own id in its table (unique within its kind). */
  id: string
  kind: DecisionKind
  /** When it was decided (UTC ISO). */
  at: string
  /** The organisation it is about; null for a declined sign-up that never became one. */
  tenantId: string | null
  /** The organisation's name — or, for a sign-up, the company it named; null when it named none. */
  subject: string | null
  /** The table's own outcome code (`approved` or `rejected`, `cleared`, `false_positive`, `upheld`, `verified` …). */
  outcome: string
  /** Who decided, by name; null where the table does not record it. */
  byName: string | null
}

/** The most rows one read answers. */
export const DECISIONS_MAX = 500

type DecisionSqlRow = { id: string; kind: DecisionKind; at: unknown; tenant_id: string | null; subject: string | null; outcome: string; by_name: string | null }

/** Decided rows across the case tables, newest first — all of them, or one organisation's
 *  (`tenantId`). Runs inside a caller's compliance transaction that already passed the belt
 *  (`decisions` below, `memberFile`). */
export async function decisionRows(tx: Tx, tenantId: string | null, limit: number): Promise<DecisionRow[]> {
  const cap = Math.min(Math.max(1, Math.floor(limit)), DECISIONS_MAX)
  const found = await rows<DecisionSqlRow>(
    tx,
    raw`
      select d.id, d.kind, d.at, d.tenant_id, d.subject, d.outcome, d.by_name
        from (
          select w.id::text as id, 'waitlist'::text as kind, coalesce(w.approved_at, w.rejected_at) as at,
                 w.created_org_id::text as tenant_id, coalesce(t.display_name, w.registry_legal_name, w.company) as subject,
                 case when w.approved_at is not null then 'approved' else 'rejected' end as outcome, u.name as by_name
            from core.waitlist_entry w
            left join core.tenant t on t.id = w.created_org_id
            left join auth."user" u on u.id = w.approved_by
           where w.approved_at is not null or w.rejected_at is not null
          union all
          select k.id::text, 'kyb', k.checked_at, k.tenant_id::text, t.display_name, k.status::text, null
            from compliance.kyb_check k
            join core.tenant t on t.id = k.tenant_id
           where k.status in ('cleared', 'failed') and k.checked_at is not null
          union all
          select s.id::text, 'sanctions', coalesce(s.disposed_at, s.screened_at), s.tenant_id::text, t.display_name,
                 coalesce(s.disposition_outcome, s.disposition), u.name
            from compliance.sanctions_screen s
            left join core.tenant t on t.id = s.tenant_id
            left join auth."user" u on u.id = s.disposed_by
           where s.disposition is not null
          union all
          select r.id::text, 'holds', r.reviewed_at, r.tenant_id::text, t.display_name, r.outcome, u.name
            from compliance.screen_review r
            join core.tenant t on t.id = r.tenant_id
            left join auth."user" u on u.id = r.reviewed_by
           where r.outcome is not null and r.reviewed_at is not null
          union all
          select p.id::text, 'provenance', p.reviewed_at, p.tenant_id::text, t.display_name, p.decision, u.name
            from compliance.provenance_declaration p
            join core.tenant t on t.id = p.tenant_id
            left join auth."user" u on u.id = p.reviewed_by
           where p.decision is not null and p.reviewed_at is not null
          union all
          select a.id::text, 'tm', a.disposed_at, a.subject_tenant_id::text, t.display_name, a.disposition, u.name
            from compliance.tm_alert a
            left join core.tenant t on t.id = a.subject_tenant_id
            left join auth."user" u on u.id = a.owner_user_id
           where a.disposition is not null and a.disposed_at is not null
          union all
          select a.id::text, 'appeals', a.decided_at, a.tenant_id::text, t.display_name, a.decision, u.name
            from compliance.appeal a
            join core.tenant t on t.id = a.tenant_id
            left join auth."user" u on u.id = a.decided_by
           where a.decision is not null and a.decided_at is not null
          union all
          select v.id::text, 'terms', v.decided_at, v.tenant_id::text, t.display_name, v.state::text, u.name
            from register.verification_request v
            join core.tenant t on t.id = v.tenant_id
            left join auth."user" u on u.id = v.decided_by
           where v.state in ('verified', 'returned') and v.decided_at is not null
        ) d
       where d.at is not null
         and (${tenantId}::uuid is null or d.tenant_id = (${tenantId}::uuid)::text)
       order by d.at desc, d.kind, d.id
       limit ${cap}
    `,
  )
  return found.map((r) => ({
    id: r.id,
    kind: r.kind,
    at: toIso(r.at as never) as string,
    tenantId: r.tenant_id,
    subject: r.subject,
    outcome: r.outcome,
    byName: r.by_name,
  }))
}

/** Records › Decisions: every recorded decision, newest first, at most `limit` (default 200). */
export async function decisions(session: AppSession, opts: { limit?: number } = {}): Promise<DecisionRow[]> {
  return readAsCompliance(session, needOf('compliance/records.decisions'), (tx) => decisionRows(tx, null, opts.limit ?? 200))
}
