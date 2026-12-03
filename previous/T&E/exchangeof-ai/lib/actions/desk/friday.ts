'use server'
/* `/desk` Friday sheet — editing one manual roadmap row (P5B-desk.md build item 1). */
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { clock } from '@/lib/clock'
import { routes } from '@/lib/routes'
import { asDesk, raw } from '@/lib/queries/desk/sql'
import { MANUAL_METRIC_CODES, mondayOf } from '@/lib/queries/desk/friday'
import { guarded, ok, type Handler } from './guard'
import type { DeskActionState } from '@/components/desk/action-state'

const SaveManualMetricInput = z.object({
  code: z.enum(MANUAL_METRIC_CODES),
  reading: z.coerce.number().min(0),
  note: z.string().max(500).optional(),
  idempotencyKey: z.string().min(8),
})

const handler: Handler<z.output<typeof SaveManualMetricInput>, DeskActionState> = async ({ session, input, audit }) => {
  const weekStart = mondayOf(clock().iso())
  await asDesk(session, (tx) =>
    tx.execute(raw`
      insert into desk.manual_metric (metric_code, week_start, reading, note, updated_by)
      values (${input.code}, ${weekStart}::date, ${input.reading}, ${input.note ?? null}, ${session.userId}::uuid)
      on conflict (metric_code, week_start) do update
        set reading = excluded.reading, note = excluded.note, updated_by = excluded.updated_by, updated_at = ops.now()
    `),
  )
  await audit('desk.friday.manual_metric_saved', `manual_metric:${input.code}:${weekStart}`, { code: input.code, weekStart, reading: input.reading })
  revalidatePath(routes.desk.root)
  return ok('saved')
}

export async function saveManualMetricAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded({ action: 'desk.friday.manual_metric_saved', permission: 'desk.lead.write', schema: SaveManualMetricInput, form }, handler)
}
