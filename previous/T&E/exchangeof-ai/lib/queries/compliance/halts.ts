/* View-model for `/compliance/halts` — 08 §11 circuit breakers. CB4 (provider C&D → halt
   that provider's listings + 4h member notice), CB6 (processor notice → halt new trades
   within 24h), CB7 (credential compromise → secret_reads halt + ingest disabled), CB8
   (counsel perimeter breach → same-day halt), CB9 (index point, owned by index, shown
   here for visibility only). CB1–CB3 are 2·2-venue-gated and rendered as hooks — the app
   never opens the standardised venue this wave, so those scopes can exist on the enum
   without ever being triggerable here. Halt by any officer holding the scope's permission;
   restore requires two approvers, neither carrying the affected `revenue_owner` tag
   (`lib/auth/access.ts#requireFourEyes`, kind `halt_restore`).

   EVERY HALT IS LISTED; NOT EVERY HALT IS EXPLAINED (25 Sep 2026, founder answer 5; ADR-0012).
   A stop affects everyone's work, so every seat that opens this page sees every halt's scope
   and times. What a halt is ABOUT — the organisation or listing it names (`scopeRef`), the
   trigger narrative (a seller halt's reads `sanctions_hit`) and who called it — is selected
   only for a scope the seat could have called itself (`halt.<scope>`), or for a seat holding
   `halt.all` or the case read. In practice that withholds one seat's view: ops_admin reads its
   own `secret_reads` halts in full and every other halt as scope and times. The withheld
   columns are not selected (a SQL `case when` on the seat's scopes) and the keys are absent
   from the row, so no client component can be handed them. The restore chain is withheld with
   them: it names people, and a seat that may not see the halt holds no `halt.restore`. */
import { HALT_SCOPE, type HaltScope } from '@/domain/enums'
import { HALT_PERMISSION } from '@/lib/actions/compliance/halt-scopes'
import type { AppSession } from '@/lib/auth/session'
import { clock } from '@/lib/clock'
import { holdsVerb } from '@/lib/queries/read-refused'
import { needOf } from '@/lib/queries/staff-reads'
import { raw, rows, toIso, readAsCompliance } from './sql'

export interface HaltRow {
  id: string
  scope: string
  /** False when the seat may see the halt's scope and times only (`haltScopesSeen`): then
   *  `scopeRef`, `trigger`, `haltedByName` and the restore chain's keys are absent. */
  seen: boolean
  scopeRef?: string | null
  haltedByName?: string | null
  trigger?: string
  haltedAt: string
  restoredAt: string | null
  disclosedToMembersAt: string | null
  restoreFourEyesActionId: string | null
  /* WHO asked for the restore, as a user id and not only as a name.

     08 §6 wants a second pair of eyes, and `requireFourEyes` rejects an approver who is the
     requester — but the panel rendered "Approve restore" to that same person, one line
     under their own name, and taught the rule by refusing `four_eyes_same_person` on click.
     The page compares this to `session.userId` and puts the waiting sentence there instead. */
  restoreRequestedById: string | null
  restoreRequestedByName: string | null
  restoreApprovedByName: string | null
  /** When the restore was asked for, and the requester's reason (Wave 5: the halt sheet's
   *  two-person check shows both). Absent with the rest of the chain when not `seen`. */
  restoreRequestedAt?: string | null
  restoreNote?: string | null
  /** The organisation a `seller` or `settlement_run` halt names, by name (Wave 5, A5 §4.2) — only
   *  on a halt the seat `seen`, and only when `scopeRef` is an organisation's id. */
  scopeName?: string | null
}

/** An organisation a halt can name (the Halt… sheet's "Which organisation", case readers only). */
export interface HaltTarget {
  id: string
  name: string
}

/** The scopes whose halts this seat reads in full: every scope for a case reader or a holder
 *  of `halt.all`, else the scopes it could call itself. */
export function haltScopesSeen(session: AppSession): readonly HaltScope[] {
  if (holdsVerb(session, 'compliance.case.read') || holdsVerb(session, 'halt.all')) return HALT_SCOPE
  return HALT_SCOPE.filter((s) => holdsVerb(session, HALT_PERMISSION[s]))
}

export async function halts(session: AppSession): Promise<{ asOf: string; open: HaltRow[]; restored: HaltRow[] }> {
  const now = clock().iso()
  /* One text parameter, split in SQL: Drizzle expands a JS array into a row `($1, $2)`, not
     an array. An empty string splits to an empty array, which matches no scope. */
  const seen = haltScopesSeen(session).join(',')
  return readAsCompliance(session, needOf('compliance/halts.halts'), async (tx) => {
    // The pending restore request/approval is read from the OUTSTANDING `halt_restore`
    // four-eyes action for this halt (subject_ref = 'halt:<id>', kind='halt_restore',
    // executed_at is null) — the same pattern payouts.ts (payout_destination_change) and
    // appeals.ts (lift_suspension) use. `ops.halt.restore_four_eyes_id` is a DIFFERENT
    // thing: it is stamped only once the restore is actually APPLIED
    // (lib/actions/compliance/halts.ts#applyRestoreHandler), so joining on it here left the
    // request/approve buttons unable to ever see a pending or approved-but-unapplied
    // restore (WAVE4 E9 fix: the halt/restore journey step never advanced past "Request
    // restore" because of this).
    const base = raw`
      select h.id, h.scope::text as scope, v.seen,
             case when v.seen then h.scope_ref end as scope_ref,
             case when v.seen then hb.name end as halted_by_name,
             case when v.seen then h.trigger end as trigger,
             h.halted_at, h.restored_at, h.disclosed_to_members_at,
             case when v.seen then f.id end as restore_four_eyes_action_id,
             case when v.seen then f.requested_by end as restore_requested_by,
             case when v.seen then rq.name end as restore_requested_by_name,
             case when v.seen then ap.name end as restore_approved_by_name,
             case when v.seen then f.requested_at end as restore_requested_at,
             case when v.seen then f.note end as restore_note,
             case when v.seen and h.scope::text in ('seller', 'settlement_run') then st.display_name end as scope_name
        from ops.halt h
        cross join lateral (select h.scope::text = any(string_to_array(${seen}::text, ',')) as seen) v
        left join auth."user" hb on hb.id = h.halted_by
        left join lateral (
          select id, requested_by, approved_by, requested_at, note
            from ops.four_eyes_action
           where kind = 'halt_restore'::ops.four_eyes_kind and subject_ref = 'halt:' || h.id::text and executed_at is null and returned_at is null
           order by requested_at desc
           limit 1
        ) f on true
        left join auth."user" rq on rq.id = f.requested_by
        left join auth."user" ap on ap.id = f.approved_by
        left join core.tenant st on st.id::text = h.scope_ref
    `
    const open = await rows<{
      id: string; scope: string; seen: boolean; scope_ref: string | null; halted_by_name: string | null; trigger: string | null
      halted_at: unknown; restored_at: unknown; disclosed_to_members_at: unknown; restore_four_eyes_action_id: string | null
      restore_requested_by: string | null
      restore_requested_by_name: string | null; restore_approved_by_name: string | null
      restore_requested_at: unknown; restore_note: string | null; scope_name: string | null
    }>(tx, raw`${base} where h.restored_at is null order by h.halted_at desc`)
    const restored = await rows<typeof open[number]>(tx, raw`${base} where h.restored_at is not null order by h.restored_at desc limit 20`)

    const toRow = (r: (typeof open)[number]): HaltRow => ({
      id: r.id, scope: r.scope, seen: r.seen === true,
      ...(r.seen === true ? { scopeRef: r.scope_ref, haltedByName: r.halted_by_name, trigger: r.trigger ?? '' } : {}),
      haltedAt: toIso(r.halted_at as never) as string, restoredAt: toIso(r.restored_at as never),
      disclosedToMembersAt: toIso(r.disclosed_to_members_at as never),
      restoreFourEyesActionId: r.seen === true ? r.restore_four_eyes_action_id : null,
      restoreRequestedById: r.seen === true ? r.restore_requested_by : null,
      restoreRequestedByName: r.seen === true ? r.restore_requested_by_name : null,
      restoreApprovedByName: r.seen === true ? r.restore_approved_by_name : null,
      ...(r.seen === true
        ? { restoreRequestedAt: toIso(r.restore_requested_at as never), restoreNote: r.restore_note, scopeName: r.scope_name }
        : {}),
    })
    return { asOf: now, open: open.map(toRow), restored: restored.map(toRow) }
  })
}

/** The organisations a halt can name, by name (A5 §4.2): the customer organisations, for the
 *  Halt… sheet's "Which organisation". Case readers only (`compliance.case.read`): picking a
 *  seller means reading seller names, which the officers do not (W5-5, founder answer 5). */
export async function haltTargets(session: AppSession): Promise<HaltTarget[]> {
  return readAsCompliance(session, needOf('compliance/halts.haltTargets'), (tx) =>
    rows<{ id: string; name: string }>(
      tx,
      raw`select t.id::text as id, t.display_name as name
            from core.tenant t
           where t.org_type = 'customer'
           order by t.display_name, t.id
           limit 500`,
    ),
  )
}
