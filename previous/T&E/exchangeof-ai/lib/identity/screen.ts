/* A sanctions screen's answer, written down (Round 4 · Part 3 · Stage A, lane L4; migration 0916; ADR-0017 §3
   decision 6).

   ONE WRITER for every screen the app records — the onboarding owner and person screens (lib/actions/onboarding/
   kyb.ts), the vendor-reported owners (lib/identity/record.ts), the nightly and monthly reconciliations
   (lib/jobs/compliance.ts) and the completion of a screen that waited (`completeScreenRequests`). It replaces the
   substring checks the onboarding actions used to run on a name (`screenOf()`): the result is the SanctionsScreen
   adapter's, always.

     · COMPLETE: one `compliance.sanctions_screen` row per hit (its list, its score, hit or near miss), or — when the
       caller records clears — one `clear` row over every list. Each row names its `source` and the vendor's case for
       the subject (`vendor_ref`, Sumsub's monitored applicant). The row the owner points at is the worst one.
     · PENDING: one open `compliance.screen_request` per subject (the partial unique index keeps a second one out), which
       `completeScreenRequests` turns into the rows above once the vendor answers.

   The caller holds the transaction (the owner row and its screen commit together, Wave 0 round 3) and has already made
   the vendor call OUTSIDE it ("a vendor call happens outside a transaction"). Nothing here is read back to the person
   screened (tipping off, 0904): app_staff writes these rows and reads back only their ids. */
import type { ScreenComplete, ScreenOutcome } from '@/adapters/types'
import { raw, rows, type Tx } from '@/lib/queries/auth/sql'

import { worstResult } from './policy'
import type { IdentitySource } from './vendor-ref'

export type ScreenReason = 'onboarding' | 'delta' | 'monthly' | 'manual'

/** Who a screen is about. `subjectRef` is never a name: a keyed name hash (an owner), `person:<tenant>` (a person) or
 *  the organisation's id. */
export type ScreenTarget = {
  tenantId: string
  subjectType: 'org' | 'ubo' | 'person'
  subjectRef: string
  reason: ScreenReason
  kybCheckId?: string | null
  kybUboId?: string | null
}

export type WrittenScreen = {
  /** The row an owner points at (the worst result), or null when nothing was written (a clear the caller does not keep). */
  screenId: string | null
  /** The open request, for a screen that waits. */
  requestId: string | null
  result: 'clear' | 'near_miss' | 'hit' | 'pending'
  /** The ids of the hit rows (an analyst is paged for a reconciliation hit). */
  hitIds: string[]
}

/** Every list the screen covers, the same set the onboarding rows always named (domain/enums.ts SANCTIONS_LIST). */
const ALL_LISTS = raw`ARRAY['OFAC','EU','UK','UN','TR_6415','TR_7262','BIS']::compliance.sanctions_list[]`
/** Held equal to the enum by tests/unit/identity/policy.test.ts. */
export const ALL_SCREEN_LISTS: readonly string[] = ['OFAC', 'EU', 'UK', 'UN', 'TR_6415', 'TR_7262', 'BIS']

/** The rows for a complete answer (see the header). `recordClear`: the nightly delta keeps no clear row (it re-screens
 *  every day), onboarding and the monthly screen keep one. */
export async function insertScreenRows(
  tx: Tx,
  target: ScreenTarget,
  outcome: ScreenComplete,
  source: IdentitySource,
  o: { recordClear: boolean; deltaRun?: boolean },
): Promise<WrittenScreen> {
  const delta = o.deltaRun ?? false
  const vendorRef = outcome.caseRef ?? null
  const hitIds: string[] = []
  let worst: { id: string; result: 'hit' | 'near_miss' } | null = null
  for (const h of outcome.hits) {
    const [row] = await rows<{ id: string }>(
      tx,
      raw`insert into compliance.sanctions_screen (tenant_id, subject_type, subject_ref, lists, result, score, screened_at, delta_run, source, vendor_ref)
          values (${target.tenantId}::uuid, ${target.subjectType}, ${target.subjectRef}, array[${h.list}]::compliance.sanctions_list[],
                  ${h.result}::compliance.screen_result, ${h.matchScore.toString()}, ${outcome.screenedAt}::timestamptz, ${delta}, ${source}, ${vendorRef})
          returning id::text as id`,
    )
    if (!row) continue
    if (h.result === 'hit') hitIds.push(row.id)
    if (!worst || (worst.result === 'near_miss' && h.result === 'hit')) worst = { id: row.id, result: h.result }
  }
  if (worst) return { screenId: worst.id, requestId: null, result: worstResult(outcome.hits), hitIds }
  if (!o.recordClear) return { screenId: null, requestId: null, result: 'clear', hitIds }
  const [clear] = await rows<{ id: string }>(
    tx,
    raw`insert into compliance.sanctions_screen (tenant_id, subject_type, subject_ref, lists, result, screened_at, delta_run, source, vendor_ref)
        values (${target.tenantId}::uuid, ${target.subjectType}, ${target.subjectRef}, ${ALL_LISTS},
                'clear'::compliance.screen_result, ${outcome.screenedAt}::timestamptz, ${delta}, ${source}, ${vendorRef})
        returning id::text as id`,
  )
  return { screenId: clear?.id ?? null, requestId: null, result: 'clear', hitIds }
}

/** The open request for a screen that waits; the subject's open request when one exists already. */
export async function insertScreenRequest(tx: Tx, target: ScreenTarget, caseRef: string, source: IdentitySource): Promise<WrittenScreen> {
  const inserted = await rows<{ id: string }>(
    tx,
    raw`insert into compliance.screen_request (tenant_id, subject_type, subject_ref, kyb_check_id, kyb_ubo_id, source, vendor_ref, reason)
        values (${target.tenantId}::uuid, ${target.subjectType}, ${target.subjectRef}, ${target.kybCheckId ?? null}::uuid,
                ${target.kybUboId ?? null}::uuid, ${source}, ${caseRef}, ${target.reason})
        on conflict (tenant_id, subject_type, subject_ref) where completed_at is null do nothing
        returning id::text as id`,
  )
  if (inserted[0]) return { screenId: null, requestId: inserted[0].id, result: 'pending', hitIds: [] }
  const [open] = await rows<{ id: string }>(
    tx,
    raw`select id::text as id from compliance.screen_request
         where tenant_id = ${target.tenantId}::uuid and subject_type = ${target.subjectType} and subject_ref = ${target.subjectRef}
           and completed_at is null`,
  )
  return { screenId: null, requestId: open?.id ?? null, result: 'pending', hitIds: [] }
}

/** Either of the two, by the outcome. */
export async function writeScreenOutcome(
  tx: Tx,
  target: ScreenTarget,
  outcome: ScreenOutcome,
  source: IdentitySource,
  o: { recordClear: boolean; deltaRun?: boolean },
): Promise<WrittenScreen> {
  return outcome.status === 'pending' ? insertScreenRequest(tx, target, outcome.caseRef, source) : insertScreenRows(tx, target, outcome, source, o)
}
