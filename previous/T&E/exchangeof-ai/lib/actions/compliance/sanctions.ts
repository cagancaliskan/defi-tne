'use server'
/* `/compliance/sanctions` — the disposition log ("the log is what an examiner reads", 08 §5).

   A disposition is saved ONCE (0906 `staff_dispose_once`): the text, who, and when, written by
   one conditional UPDATE, so two analysts pressing Save cannot both dispose the same screen —
   the second is `already_decided`. Until 0906 this UPDATE could not be saved at all: 0012
   revokes UPDATE on the append-only screen and no column grant existed (SECURITY-R1 SEC-008,
   proven in tests/db/compliance-perimeter.test.ts).

   A disposed HIT freezes payouts TO THAT ORGANISATION, and only to it: `ops.halt(scope =
   'seller', scope_ref = <tenant>)`, the per-organisation CB4 halt that both enforcement points
   already honour (lib/actions/transfers/core/settlement.ts, 0007 market.assert_payout_allowed)
   and that four eyes restore on /compliance/halts. It used to open `scope = 'settlement_run'`
   believing the ref narrowed it — neither check reads the ref for that scope, so one
   disposition refused every payout in the venue and told every counterparty "a halt is open".
   The collection side (the organisation buying or being matched while under a hit) is
   `market.party_trading_blocked` (SEC-001, lane L3): an undisposed hit blocks it there, and
   once disposed the block has to stay while this seller halt is open — SECURITY-R1 L5's report
   asks L3's predicate to read the open `seller` halt for exactly that.

   The disposition and the halt happen in one transaction; the halt is taken under a
   per-organisation lock, so two dispositions of two hits on one organisation open one halt.

   Fix round (verifier 3 #11):
     · the analyst states the OUTCOME of a hit — `confirmed` (the halt opens) or `false_positive`
       (recorded with its reason; nothing opens). Absent, it is `confirmed`: a form that has not
       learned the field yet can only ever halt, never clear (UI hand-off: the disposition form
       posts `outcome`);
     · the `compliance.sanctions.dispose` row is written FIRST and `required` (SEC-033): a
       disposition that cannot be recorded does not happen. The header used to promise "one
       transaction" while the rows were written after commit and could be lost. */
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { routes } from '@/lib/routes'
import { writeAudit } from '@/lib/queries/auth/audit'
import { asCompliance, raw, rows } from '@/lib/queries/compliance/sql'
import { guarded, ok, Refused, type Handler } from './guard'
import type { ComplianceActionState } from '@/components/compliance/action-state'

const DisposeScreenInput = z.object({
  screenId: z.string().uuid(),
  disposition: z.string().min(3).max(1000),
  /** A hit's finding. Absent means `confirmed` — the safe reading of an older form. */
  outcome: z.preprocess((v) => (v === '' || v == null ? undefined : v), z.enum(['confirmed', 'false_positive']).default('confirmed')),
  idempotencyKey: z.string().min(8),
})

type Disposed = { tenantId: string | null; result: 'clear' | 'near_miss' | 'hit'; haltId: string | null }

const handler: Handler<z.output<typeof DisposeScreenInput>, ComplianceActionState> = async ({ session, input, audit }) => {
  // SEC-033: the row first, and required — no disposition that is not on the chain.
  await writeAudit({
    tenantId: session.organizationId,
    actorUserId: session.userId,
    actorRole: session.role,
    action: 'compliance.sanctions.dispose',
    resource: `sanctions_screen:${input.screenId}`,
    ip: session.ip,
    meta: { stage: 'intent', outcome: input.outcome },
    required: true,
  })
  const done = await asCompliance(session, async (tx): Promise<Disposed> => {
    // One statement decides "first disposition": the RESTRICTIVE policy and the WHERE agree. The
    // outcome is kept only on a hit — a clear or near-miss result has none to state.
    const written = await rows<{ tenant_id: string | null; result: Disposed['result'] }>(
      tx,
      raw`update compliance.sanctions_screen
             set disposition = ${input.disposition}, disposed_by = ${session.userId}::uuid, disposed_at = ops.now(),
                 disposition_outcome = case when result = 'hit' then ${input.outcome} else null end
           where id = ${input.screenId}::uuid and disposition is null
          returning tenant_id::text as tenant_id, result::text as result`,
    )
    const screen = written[0]
    if (!screen) {
      const exists = await rows<{ id: string }>(tx, raw`select id::text from compliance.sanctions_screen where id = ${input.screenId}::uuid`)
      throw new Refused(exists[0] ? 'already_decided' : 'not_found')
    }

    let haltId: string | null = null
    // Only an upheld hit halts the organisation's payouts (fix round, verifier 3 #11).
    if (screen.result === 'hit' && screen.tenant_id && input.outcome === 'confirmed') {
      await tx.execute(raw`select pg_advisory_xact_lock(hashtextextended(${`halt:seller:${screen.tenant_id}`}, 0))`)
      const opened = await rows<{ id: string }>(
        tx,
        raw`insert into ops.halt (scope, scope_ref, halted_by, trigger, evidence)
            select 'seller'::ops.halt_scope, ${screen.tenant_id}, ${session.userId}::uuid, 'sanctions_hit',
                   jsonb_build_object('sanctions_screen_id', ${input.screenId}::text)
             where not exists (select 1 from ops.halt h
                                where h.scope = 'seller' and h.scope_ref = ${screen.tenant_id} and h.restored_at is null)
            returning id::text`,
      )
      haltId = opened[0]?.id ?? null
    }
    return { tenantId: screen.tenant_id, result: screen.result, haltId }
  })

  await audit('compliance.sanctions.dispose', `sanctions_screen:${input.screenId}`, {
    result: done.result,
    outcome: done.result === 'hit' ? input.outcome : null,
    halted: done.haltId !== null,
  })
  if (done.haltId) await audit('compliance.halts.halted', `halt:${done.haltId}`, { scope: 'seller', scopeRef: done.tenantId, trigger: 'sanctions_hit' })
  revalidatePath(routes.compliance.records)
  if (done.haltId) revalidatePath(routes.compliance.root)
  return ok(done.result === 'hit' && input.outcome === 'confirmed' ? 'sanctions_hit_frozen' : 'sanctions_disposed')
}

export async function disposeScreenAction(_prev: ComplianceActionState, form: FormData): Promise<ComplianceActionState> {
  return guarded({ action: 'compliance.sanctions.dispose', permission: 'compliance.sanctions.review', schema: DisposeScreenInput, form }, handler)
}
