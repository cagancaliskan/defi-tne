'use server'
/* /index/oversight — minuted decisions (04 §8.4; 04 §8.4.1 (2); ADR-16).

   Every decision has minutes (`minutes_document_id NOT NULL`) — "a documented right to reject
   a methodology change, exercised in writing, minuted, with the rejection recorded whether or
   not management agrees". The committee's composition is checked by the database trigger on
   every insert (0008 `index.assert_oversight_composition`); a committee that is not
   constituted cannot decide, and the page shows that as a REF, not an error.

   Accepting a methodology proposal inserts the version: params from the signed proposal,
   `signed_sha256` = the proposal's hash, `approved_decision_id` = this decision, and
   `effective_from` pushed out by the consultation period when the change is material
   (05 §5: 60 days). */
import { z } from 'zod'

import type { IndexActionState } from '@/components/index/action-state'
import { methodologyParams } from '@/lib/index/assessment'
import { currentMethodology, methodologyProposals } from '@/lib/queries/index/read'
import { asIndex, raw, rows } from '@/lib/queries/index/sql'
import { readDocumentText, storeIndexDocument } from '@/lib/queries/index/write'
import type { MethodologyProposal } from './methodology'
import { guarded, ok, Refused } from './guard'

const Decide = z.object({
  idempotencyKey: z.string().min(8),
  kind: z.enum(['methodology_change', 'exclusion', 'expert_judgment']),
  subjectRef: z.string().trim().regex(/^(methodology_proposal|market_reference|series_point_input):[0-9a-f-]{36}$/),
  outcome: z.enum(['accepted', 'rejected']),
  minutes: z.string().trim().min(10).max(20000),
  note: z.string().trim().max(1000).optional(),
})

export async function decideOversightAction(_prev: IndexActionState, form: FormData): Promise<IndexActionState> {
  return guarded({ action: 'index.oversight.decide', permission: 'index.oversight.decide', schema: Decide, form, resource: String(form.get('subjectRef') ?? '') }, async ({ session, input, audit }) => {
    const [subjectKind, subjectId] = input.subjectRef.split(':') as [string, string]
    const result = await asIndex(session.userId, async (tx) => {
      const already = await rows<{ id: string }>(tx, raw`select id::text from index.oversight_decision where subject_ref = ${input.subjectRef} limit 1`)
      if (already[0]) throw new Refused('already_decided')
      const minutes = await storeIndexDocument(tx, { kind: 'index.minutes', body: input.minutes, uploadedBy: session.userId })
      const inserted = await rows<{ id: string }>(
        tx,
        raw`insert into index.oversight_decision (kind, subject_ref, outcome, minutes_document_id, rejected_by, note)
            values (${input.kind}::index.oversight_decision_kind, ${input.subjectRef}, ${input.outcome}, ${minutes.id}::uuid,
                    ${input.outcome === 'rejected' ? `{${session.userId}}` : '{}'}::uuid[], ${input.note ?? null})
            returning id::text`,
      )
      const decisionId = inserted[0]!.id

      let version: string | null = null
      if (subjectKind === 'methodology_proposal' && input.outcome === 'accepted') {
        const proposal = (await methodologyProposals(tx)).find((p) => p.documentId === subjectId)
        if (!proposal) throw new Refused('not_found')
        const text = await readDocumentText(proposal.storageKey)
        if (!text) throw new Refused('not_found', 'the proposal document body is not in the blob store')
        const body = JSON.parse(text) as MethodologyProposal
        const current = await currentMethodology(tx)
        const consultation = methodologyParams(current?.version ?? 'ref-v0', current?.params ?? null).consultationDays
        await rows(
          tx,
          raw`insert into index.methodology (version, params, document_id, signed_sha256, approved_decision_id, effective_from, consultation_days)
              values (${body.version}, ${JSON.stringify(body.params)}::jsonb, ${proposal.documentId}::uuid, ${proposal.sha256}, ${decisionId}::uuid,
                      ops.now() + make_interval(days => ${body.material ? consultation : 0}), ${consultation})`,
        )
        version = body.version
      }
      if (subjectKind === 'market_reference' && input.outcome === 'accepted') {
        // Accepting a held reference as an input releases the hold (the committee's call, minuted).
        await rows(tx, raw`update index.market_reference set held_for_review = false, hold_reason = ${`released by oversight decision ${decisionId}`} where id = ${subjectId}::uuid`)
      }
      return { decisionId, version }
    }, session.role)
    if (subjectKind === 'methodology_proposal') {
      await audit(input.outcome === 'accepted' ? 'methodology.accept' : 'methodology.reject', input.subjectRef, { decision: result.decisionId, version: result.version })
    }
    return ok(input.outcome, result.decisionId)
  })
}
