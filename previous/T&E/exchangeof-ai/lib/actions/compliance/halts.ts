'use server'
/* `/compliance/halts` — 08 §11 circuit breakers. Any officer holding the scope's
   permission (`halt.<scope>`) may HALT alone; restoring is four-eyes, and the two
   approvers may not include the affected `revenue_owner`. CB4's four-hour mark is the
   `halt_notices` job (lib/jobs/compliance.ts), not this file: it stamps a halt row's
   `disclosed_to_members_at` once, four hours after the halt opened, and writes one row in
   the staff chain. It notifies no member — the stamp records that the four hours ran out,
   not that anyone was told. */
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { HALT_SCOPE } from '@/domain/enums'
import { routes } from '@/lib/routes'
// The scope → verb map moved to its own module: a 'use server' file may export only async
// functions, and the /compliance/halts page needs the map to render the scopes the seat
// actually holds instead of all seven.
import { HALT_PERMISSION } from './halt-scopes'
import { asCompliance, raw, rows } from '@/lib/queries/compliance/sql'
import {
  applyHaltRestore,
  approveAndApplyHandler,
  requestFourEyesHandler,
  returnFourEyesHandler,
  ApproveAndApplyFourEyesInput,
  RequestFourEyesInput,
  ReturnFourEyesInput,
} from './four-eyes'
import { blank } from './input'
import { guarded, ok, Refused, type Handler } from './guard'
import type { ComplianceActionState } from '@/components/compliance/action-state'

const HaltInput = z.object({
  scope: z.enum(HALT_SCOPE),
  scopeRef: blank(z.string().max(300)),
  trigger: z.string().min(3).max(1000),
  idempotencyKey: z.string().min(8),
})

// The permission required depends on `scope` (form input) — `halt.seller` and
// `halt.settlement_run` sit with `compliance`/`head_compliance`, the wider scopes with
// `head_compliance` and the three officers (lib/auth/roles.ts PERMS) — so `guarded()` is
// called with `permission: null` below and this handler asserts the scope-specific verb
// itself, the one place a dynamic-by-row permission is genuinely needed.
const haltHandler: Handler<z.output<typeof HaltInput>, ComplianceActionState> = async ({ session, input, audit }) => {
  const required = HALT_PERMISSION[input.scope]
  const { assert, permissionRefusal } = await import('@/lib/auth/access')
  const { NotPermitted } = await import('@/lib/auth/session')
  try {
    assert(session, required)
  } catch (e) {
    // `permission_denied` for a seat without the scope's verb, `impersonation_refused` for one
    // that holds it in an impersonated session (lib/auth/access.ts) — the guard audits either,
    // stamped with the administrator (Wave 0 round 4, verdict3-0 #6).
    if (e instanceof NotPermitted) {
      const r = permissionRefusal(session, e.code, required)
      throw new Refused(r.code, r.detail)
    }
    throw e
  }
  const inserted = await asCompliance(session, (tx) =>
    rows<{ id: string }>(
      tx,
      raw`
        insert into ops.halt (scope, scope_ref, halted_by, trigger)
        values (${input.scope}::ops.halt_scope, ${input.scopeRef ?? null}, ${session.userId}::uuid, ${input.trigger})
        returning id::text
      `,
    ),
  )
  await audit('compliance.halts.halted', `halt:${inserted[0]?.id}`, { scope: input.scope, scopeRef: input.scopeRef ?? null })
  revalidatePath(routes.compliance.records)
  return ok('halted', inserted[0]?.id)
}
export async function haltAction(_prev: ComplianceActionState, form: FormData): Promise<ComplianceActionState> {
  return guarded({ action: 'compliance.halts.halted', permission: null, schema: HaltInput, form }, haltHandler)
}

export async function requestHaltRestoreAction(_prev: ComplianceActionState, form: FormData): Promise<ComplianceActionState> {
  const state = await guarded(
    { action: 'compliance.four_eyes.requested', permission: 'halt.restore', schema: RequestFourEyesInput, form },
    requestFourEyesHandler('halt_restore', 'halt.restore'),
  )
  revalidatePath(routes.compliance.records)
  return state
}

/* WAVE 5 (W5-S; w5-staff-lists.md §3.4, §5.5, W5-14): the halt sheet's two-person check.
   "Approve and apply" approves the restore request and restores the halt it names in ONE
   transaction (four-eyes.ts `approveAndApplyHandler`: step-up first, never the requester, never
   the revenue owner, the approval spent by this one restore); "Return…" closes the request with
   a reason (migration 0912), and the halt stays in force until someone asks again. The separate
   approve and apply exports are deleted (debt register #63, Round 4 · Part 2): this one press is
   the only way a restore is approved and applied. */
export async function approveAndApplyHaltRestoreAction(_prev: ComplianceActionState, form: FormData): Promise<ComplianceActionState> {
  const state = await guarded(
    { action: 'compliance.halts.restored', permission: 'halt.restore', schema: ApproveAndApplyFourEyesInput, form },
    approveAndApplyHandler('halt_restore', applyHaltRestore),
  )
  revalidatePath(routes.compliance.records)
  revalidatePath(routes.compliance.root)
  return state
}

export async function returnHaltRestoreAction(_prev: ComplianceActionState, form: FormData): Promise<ComplianceActionState> {
  const state = await guarded(
    { action: 'compliance.four_eyes.returned', permission: 'halt.restore', schema: ReturnFourEyesInput, form },
    returnFourEyesHandler('halt_restore', 'halt.restore'),
  )
  revalidatePath(routes.compliance.records)
  revalidatePath(routes.compliance.root)
  return state
}
