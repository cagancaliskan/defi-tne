'use server'
/* `/desk/renewals` — record a renewal observation vs. its control (P5B-desk.md item 6; 19 §4 rung 2 / §7). */
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { routes } from '@/lib/routes'
import { asDesk, raw } from '@/lib/queries/desk/sql'
import { guarded, ok, type Handler } from './guard'
import type { DeskActionState } from '@/components/desk/action-state'

const Input = z.object({
  provider: z.string().min(1), cohort: z.string().min(1).max(200), asOf: z.iso.date(),
  treatedRenewalRate: z.coerce.number().min(0).max(1).optional(), controlRenewalRate: z.coerce.number().min(0).max(1).optional(),
  nTreated: z.coerce.number().int().min(0), nControl: z.coerce.number().int().min(0), idempotencyKey: z.string().min(8),
})

const handler: Handler<z.output<typeof Input>, DeskActionState> = async ({ session, input, audit }) => {
  const deltaPp = input.treatedRenewalRate !== undefined && input.controlRenewalRate !== undefined
    ? (input.treatedRenewalRate - input.controlRenewalRate) * 100
    : null
  await asDesk(session, (tx) =>
    tx.execute(raw`
      insert into register.renewal_observation (provider, cohort, as_of, treated_renewal_rate, control_renewal_rate, delta_pp, n_treated, n_control)
      values (${input.provider}::register.provider_kind, ${input.cohort}, ${input.asOf}::date, ${input.treatedRenewalRate ?? null}, ${input.controlRenewalRate ?? null}, ${deltaPp}, ${input.nTreated}, ${input.nControl})
    `),
  )
  await audit('desk.renewals.observation_recorded', `renewal_observation:${input.provider}:${input.asOf}`)
  revalidatePath(routes.desk.reports)
  return ok('recorded')
}

export async function recordRenewalObservationAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded({ action: 'desk.renewals.observation_recorded', permission: 'desk.lead.write', schema: Input, form }, handler)
}
