'use server'
/* `/compliance/tm` — TM alert triage (08 §5, 2-business-day SLA) and the quarterly tuning
   log entry (`/compliance/tm/tuning-log`). */
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { TM_RULE } from '@/domain/enums'
import { routes } from '@/lib/routes'
import { asCompliance, raw, rows } from '@/lib/queries/compliance/sql'
import { blank } from './input'
import { guarded, ok, Refused, type Handler } from './guard'
import type { ComplianceActionState } from '@/components/compliance/action-state'

const TriageInput = z.object({
  alertId: z.string().uuid(),
  disposition: z.string().min(3).max(1000),
  falsePositive: z.coerce.boolean(),
  caseRef: blank(z.string().max(200)),
  idempotencyKey: z.string().min(8),
})

const triageHandler: Handler<z.output<typeof TriageInput>, ComplianceActionState> = async ({ session, input, audit }) => {
  const found = await asCompliance(session, (tx) => rows<{ disposition: string | null }>(tx, raw`select disposition from compliance.tm_alert where id = ${input.alertId}::uuid`))
  if (!found[0]) throw new Refused('not_found')
  if (found[0].disposition !== null) throw new Refused('tm_alert_already_disposed')

  await asCompliance(session, (tx) =>
    tx.execute(raw`
      update compliance.tm_alert
         set disposition = ${input.disposition}, disposed_at = ops.now(), false_positive = ${input.falsePositive},
             case_ref = ${input.caseRef ?? null}, owner_user_id = coalesce(owner_user_id, ${session.userId}::uuid)
       where id = ${input.alertId}::uuid
    `),
  )
  await audit('compliance.tm.triaged', `tm_alert:${input.alertId}`, { falsePositive: input.falsePositive })
  revalidatePath(routes.compliance.root)
  return ok('tm_alert_triaged')
}
export async function triageTmAlertAction(_prev: ComplianceActionState, form: FormData): Promise<ComplianceActionState> {
  return guarded({ action: 'compliance.tm.triaged', permission: 'compliance.tm.tune', schema: TriageInput, form }, triageHandler)
}

const TuneInput = z.object({
  rule: z.enum(TM_RULE),
  before: z.string().min(1).max(2000),
  after: z.string().min(1).max(2000),
  rationale: z.string().min(3).max(2000),
  idempotencyKey: z.string().min(8),
})

function asJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return { note: text }
  }
}

const tuneHandler: Handler<z.output<typeof TuneInput>, ComplianceActionState> = async ({ session, input, audit }) => {
  await asCompliance(session, (tx) =>
    tx.execute(raw`
      insert into compliance.tm_tuning_log (rule, before, after, rationale, changed_by)
      values (${input.rule}::compliance.tm_rule, ${JSON.stringify(asJson(input.before))}::jsonb, ${JSON.stringify(asJson(input.after))}::jsonb, ${input.rationale}, ${session.userId}::uuid)
    `),
  )
  await audit('compliance.tm.rule_tuned', `tm_rule:${input.rule}`, { rule: input.rule })
  revalidatePath(routes.compliance.records)
  return ok('tm_rule_tuned')
}
export async function tuneTmRuleAction(_prev: ComplianceActionState, form: FormData): Promise<ComplianceActionState> {
  return guarded({ action: 'compliance.tm.rule_tuned', permission: 'compliance.tm.tune', schema: TuneInput, form }, tuneHandler)
}
