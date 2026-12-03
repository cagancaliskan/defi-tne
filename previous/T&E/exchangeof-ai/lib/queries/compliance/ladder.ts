/* View-model for `/compliance/ladder` — 08 §3.4: per-member sanction ladder events
   (warning → suspended → delisted is the 2·1 subset the app enforces; the full enum is
   shown as hooks — `SANCTION_STEP` also carries `observation`/`provisional`/`deranked`/
   `clawback` for the 2·2 venue), the public flag, the authority who applied it, and the
   red-counter (three red screens in 30 days → re-audit task, five → suspend — ADR-02
   Invariant 5, computed from `market.listing.screen_band`). */
import type { SanctionStep } from '@/domain/enums'
import { needOf } from '@/lib/queries/staff-reads'
import { raw, rows, toIso, readAsCompliance } from './sql'
import type { AppSession } from '@/lib/auth/session'

export interface LadderEventRow {
  id: string
  tenantId: string
  tenantName: string
  step: SanctionStep
  trigger: string
  public: boolean
  authorityName: string | null
  at: string
  liftedAt: string | null
  /* The OUTSTANDING `lift_suspension` four-eyes action for this event, if any — the same
     lateral join lib/queries/compliance/halts.ts uses for `halt_restore`.

     Without it the page had nothing to stage on, so it rendered Request, Approve and Apply
     at once and handed `sanction_event.id` to the approve form as its `fourEyesActionId`.
     That id was looked up in `ops.four_eyes_action` (today by `approveAndApplyHandler`,
     lib/actions/compliance/four-eyes.ts), where a sanction_event id can never appear, so
     Approve refused `not_found` for every user in every state and a suspended member could
     never be lifted here at all. */
  liftFourEyesActionId: string | null
  liftRequestedById: string | null
  liftRequestedByName: string | null
  liftApprovedByName: string | null
}

export interface RedCounterRow {
  tenantId: string
  tenantName: string
  redCount30d: number
  currentStep: SanctionStep | null
}

export async function ladderEvents(session: AppSession): Promise<LadderEventRow[]> {
  const out = await readAsCompliance(session, needOf('compliance/ladder.ladderEvents'), (tx) =>
    rows<{
      id: string; tenant_id: string; tenant_name: string; step: SanctionStep; trigger: string; public: boolean
      authority_name: string | null; at: unknown; lifted_at: unknown
      lift_four_eyes_action_id: string | null; lift_requested_by: string | null
      lift_requested_by_name: string | null; lift_approved_by_name: string | null
    }>(
      tx,
      raw`
        select e.id, e.tenant_id, t.display_name as tenant_name, e.step, e.trigger, e.public, u.name as authority_name, e.at, e.lifted_at,
               f.id as lift_four_eyes_action_id, f.requested_by as lift_requested_by,
               rq.name as lift_requested_by_name, ap.name as lift_approved_by_name
          from compliance.sanction_event e
          join core.tenant t on t.id = e.tenant_id
          left join auth."user" u on u.id = e.authority_user_id
          left join lateral (
            select id, requested_by, approved_by
              from ops.four_eyes_action
             where kind = 'lift_suspension'::ops.four_eyes_kind
               and subject_ref = 'sanction_event:' || e.id::text
               and executed_at is null and returned_at is null
             order by requested_at desc
             limit 1
          ) f on true
          left join auth."user" rq on rq.id = f.requested_by
          left join auth."user" ap on ap.id = f.approved_by
         order by e.at desc
         limit 100
      `,
    ),
  )
  return out.map((r) => ({
    id: r.id, tenantId: r.tenant_id, tenantName: r.tenant_name, step: r.step, trigger: r.trigger, public: r.public,
    authorityName: r.authority_name, at: toIso(r.at as never) as string, liftedAt: toIso(r.lifted_at as never),
    liftFourEyesActionId: r.lift_four_eyes_action_id,
    liftRequestedById: r.lift_requested_by,
    liftRequestedByName: r.lift_requested_by_name,
    liftApprovedByName: r.lift_approved_by_name,
  }))
}

export async function redCounters(session: AppSession): Promise<RedCounterRow[]> {
  const out = await readAsCompliance(session, needOf('compliance/ladder.redCounters'), (tx) =>
    rows<{ tenant_id: string; tenant_name: string; red_count: string; current_step: SanctionStep | null }>(
      tx,
      raw`
        select t.id as tenant_id, t.display_name as tenant_name,
               (select count(*) from market.listing l where l.tenant_id = t.id and l.screen_band = 'red' and l.screened_at > ops.now() - interval '30 days') as red_count,
               (select e.step from compliance.sanction_event e where e.tenant_id = t.id and e.lifted_at is null order by e.at desc limit 1) as current_step
          from core.tenant t
         where t.org_type = 'customer'
         order by red_count desc, t.display_name asc
      `,
    ),
  )
  return out.map((r) => ({ tenantId: r.tenant_id, tenantName: r.tenant_name, redCount30d: Number(r.red_count), currentStep: r.current_step })) // lint-fmt-allow: integer count, not money
}
