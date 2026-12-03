'use server'
/* /index/publications/[series]/[date] — Revise (04 §8.5; Invariant 20).

   "An index point may be revised once, within 48 hours, only for a data error, with the
   reason published. No revision after a contract has settled against it, ever."

   The rule is checked three times, and it is meant to be: `domain/index.revisionAllowed`
   here (so the refusal names the precise reason), the `series_point` CHECKs in 0008
   (`revision_no <= 1`, `revised_at <= published_at + 48h`, `locked_at IS NULL`) as the
   authority, and the page, which hides the form once the window has closed.

   A revision is a second row (`revision_no = 1`) carrying the original `published_at`, and an
   `index.revision` row with old value, new value and the reason — the restatement feed. */
import { z } from 'zod'

import { revisionAllowed } from '@/domain/index'
import { diffHours } from '@/domain/lifecycle/time'
import type { IndexActionState } from '@/components/index/action-state'
import { dbNow, pointById } from '@/lib/queries/index/read'
import { asIndex, raw, rows } from '@/lib/queries/index/sql'
import { normaliseValue } from '@/lib/queries/index/write'
import { guarded, ok, Refused } from './guard'

const DECIMAL = /^-?\d{1,10}(\.\d{1,10})?$/

const Revise = z.object({
  idempotencyKey: z.string().min(8),
  pointId: z.uuid(),
  newValue: z.string().trim().regex(DECIMAL),
  reason: z.string().trim().min(10).max(2000),
  dataError: z.literal('on'),
})

export async function revisePointAction(_prev: IndexActionState, form: FormData): Promise<IndexActionState> {
  return guarded({ action: 'index.point.revise', permission: 'index.point.revise', schema: Revise, form, resource: `series_point:${String(form.get('pointId') ?? '')}` }, async ({ session, input }) => {
    const id = await asIndex(session.userId, async (tx) => {
      const p = await pointById(tx, input.pointId)
      if (!p) throw new Refused('not_found')
      if (!p.publishedAt) throw new Refused('not_published')
      const { now } = await dbNow(tx)
      const later = await rows<{ n: number }>(
        tx,
        raw`select count(*)::int as n from index.series_point where series_id = ${p.seriesId}::uuid and as_of = ${p.asOf}::date and revision_no > ${p.revisionNo}`,
      )
      if (p.revisionNo !== 0 || (later[0]?.n ?? 0) > 0) throw new Refused('revision_limit')
      if (p.lockedAt) throw new Refused('revision_after_settlement')
      if (!revisionAllowed({ revisionNo: p.revisionNo, publishedAt: p.publishedAt }, now, false)) {
        throw new Refused('revision_window_closed', `${Math.floor(diffHours(p.publishedAt, now))} whole hours since publication`)
      }
      const newValue = normaliseValue(input.newValue)
      const inserted = await rows<{ id: string }>(
        tx,
        raw`insert into index.series_point (
              series_id, as_of, revision_no, value, value_p10, value_p90, currency, n_tx, n_pairs, max_pair_share, max_contributor_share,
              basis_composition, flagged, flag_reason, attribution, methodology_version, published_at, revised_at, revision_reason
            )
            select series_id, as_of, 1, ${newValue}::numeric, value_p10, value_p90, currency, n_tx, n_pairs, max_pair_share, max_contributor_share,
                   basis_composition, flagged, flag_reason, attribution, methodology_version, published_at, ops.now(), ${input.reason}
              from index.series_point where id = ${p.id}::uuid
            returning id::text`,
      )
      const newId = inserted[0]!.id
      // The trail follows the point: the revised row carries the same inputs.
      await rows(
        tx,
        raw`insert into index.series_point_input (series_point_id, market_reference_id, weight, included, exclusion_reason, decided_by)
            select ${newId}::uuid, market_reference_id, weight, included, exclusion_reason, ${session.userId}::uuid
              from index.series_point_input where series_point_id = ${p.id}::uuid`,
      )
      await rows(
        tx,
        raw`insert into index.revision (series_point_id, old_value, new_value, currency, reason)
            values (${newId}::uuid, ${p.value}::numeric, ${newValue}::numeric, ${p.currency}, ${input.reason})`,
      )
      return newId
    }, session.role)
    return ok('revised', id)
  })
}
