/* View-model for `/compliance` — the queues overview (counts + SLA clocks). Corpus 08 §0
   (R1–R5), product.md §1.5. One row per queue this package owns; each count is a plain
   `AppObservation` (kind 'assessment', quality 'measured') since it is a live count, not a
   modelled figure — and one SLA-breach count where the corpus gives a clock (KYB 15 bd,
   amber hold 4 business hours, TM triage 2 business days, appeal 10 business days). */
import type { AppObservation } from '@/lib/fmt/figure'
import { clock } from '@/lib/clock'
import { needOf } from '@/lib/queries/staff-reads'
import { routes, withQuery } from '@/lib/routes'
import { raw, rows, readAsCompliance } from './sql'
import type { AppSession } from '@/lib/auth/session'

/* EACH QUEUE LINKS WHERE ITS WORK IS NOW (debt register #69, Round 4 · Part 2). The rows carried
   the retired queue paths (`/compliance/kyb`, `/compliance/holds` …), each answering 308 through
   `RETIRED` (lib/routes.ts). Since W5/W6 the queues are To do items and the logs are Records views,
   so each href is the page its `RETIRED` row lands on, built through lib/routes
   (tests/actions/compliance/overview-count.test.ts holds every href off `RETIRED`). */
const TODO = routes.compliance.root

function count(n: number, observedAt: string): AppObservation {
  return { value: String(n), unit: 'count', decimals: 0, observedAt, quality: 'measured', sourceKind: 'assessment', method: '#compliance-overview-v0' }
}

export interface QueueRow {
  key: string
  count: AppObservation
  breachedCount: AppObservation
  href: string
}

export interface ComplianceOverview {
  asOf: string
  queues: QueueRow[]
}

export async function complianceOverview(session: AppSession): Promise<ComplianceOverview> {
  const now = clock().iso()

  /* THE CASE COUNTS COME FROM A DEFINER (LP-6, 0907). The officers read this overview as
     app_staff, which no longer reads the sanctions screens, the TM alerts or the appeals; the
     five counts of those queues are `compliance.case_queue_counts()`, numbers only, for the seats
     that read /compliance (compliance, head_compliance, the officers; 42501 for any other). The
     other queues' counts read columns app_staff keeps, and stay here.

     `payouts_pending` COUNTS THE ROWS THE QUEUE CAN ACT ON (Wave 0 residual, 24 Sep 2026).
     It counted every request with `approved_at is null`, which took in requests another
     request has superseded and requests whose `from_ref` is no longer the account's
     reference — rows /compliance/payouts shows as "can no longer be applied", never as work.
     It is now `pendingPayoutChanges`' own filter (payouts.ts): the same join, the same
     unexecuted-and-unapproved rows, and NOT its `superseded` expression, word for word
     (tests/actions/compliance/overview-count.test.ts holds the two together). */
  return readAsCompliance(session, needOf('compliance/overview.complianceOverview'), async (tx) => {
    const agg = (
      await rows<{
        waitlist_open: string
        kyb_pending: string
        kyb_sla_breached: string
        reverify_due: string
        sanctions_open: string
        provenance_open: string
        holds_open: string
        holds_breached: string
        tm_open: string
        tm_breached: string
        appeals_open: string
        appeals_breached: string
        concentration_breached: string
        payouts_pending: string
        halts_open: string
      }>(
        tx,
        raw`
          select
            q.sanctions_open, q.tm_open, q.tm_breached, q.appeals_open, q.appeals_breached,
            (select count(*) from core.waitlist_entry where approved_at is null and rejected_at is null) as waitlist_open,
            (select count(*) from compliance.kyb_check where status = 'pending') as kyb_pending,
            (select count(*) from compliance.kyb_check where status = 'pending'
               and created_at < ops.add_business_days(ops.now(), -15)) as kyb_sla_breached,
            (select count(*) from compliance.kyb_check where status = 'cleared'
               and expires_at is not null and expires_at <= ops.now() + interval '30 days') as reverify_due,
            (select count(*) from compliance.provenance_declaration where manual_review and decision is null) as provenance_open,
            (select count(*) from compliance.screen_review where outcome is null) as holds_open,
            (select count(*) from compliance.screen_review where outcome is null and due_at < ops.now()) as holds_breached,
            (select count(*) from compliance.concentration_snapshot cs
               where cs.breached and cs.as_of = (select max(as_of) from compliance.concentration_snapshot)) as concentration_breached,
            (select count(*) from ops.four_eyes_action f
               join compliance.trusted_payout_account a on f.subject_ref = 'payout_account:' || a.id::text
              where f.kind = 'payout_destination_change' and f.executed_at is null and f.approved_at is null and f.returned_at is null
                and not (coalesce(f.payload ->> 'from_ref', '') <> a.processor_external_account_ref
                or exists (select 1 from ops.four_eyes_action g
                            where g.kind = 'payout_destination_change' and g.subject_ref = f.subject_ref and g.id <> f.id
                              and (g.payload -> 'supersedes') @> jsonb_build_array(f.id::text)))) as payouts_pending,
            (select count(*) from ops.halt where restored_at is null) as halts_open
          from compliance.case_queue_counts() q
        `,
      )
    )[0]

    const q = (key: string, n: string | undefined, breached: string | undefined, href: string): QueueRow => ({
      key,
      count: count(Number(n ?? 0), now), // lint-fmt-allow: integer count from a count(*) aggregate, not money
      breachedCount: count(Number(breached ?? 0), now), // lint-fmt-allow: integer count, not money
      href,
    })

    return {
      asOf: now,
      queues: [
        q('waitlist', agg?.waitlist_open, undefined, TODO),
        q('kyb', agg?.kyb_pending, agg?.kyb_sla_breached, TODO),
        q('reverification', agg?.reverify_due, undefined, TODO),
        q('sanctions', agg?.sanctions_open, undefined, withQuery(routes.compliance.records, { view: 'screening' })),
        q('provenance', agg?.provenance_open, undefined, TODO),
        q('holds', agg?.holds_open, agg?.holds_breached, TODO),
        q('tm', agg?.tm_open, agg?.tm_breached, TODO),
        q('appeals', agg?.appeals_open, agg?.appeals_breached, TODO),
        q('concentration', agg?.concentration_breached, undefined, withQuery(routes.compliance.records, { view: 'limits' })),
        q('payouts', agg?.payouts_pending, undefined, TODO),
        q('halts', agg?.halts_open, undefined, withQuery(routes.compliance.records, { view: 'halts' })),
      ],
    }
  })
}
