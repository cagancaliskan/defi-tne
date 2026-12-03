'use server'
/* /index/methodology — propose a version (05 §5 methodology versioning; 04 §8.4.1 (2)).

   A proposal is a signed document, not a methodology row: `index.methodology` is append-only
   and holds only versions an accepted oversight decision approved (ADR-16). The proposal
   carries the full parameter object, the version it replaces, the rationale and the
   material-change flag; its sha256 is what the committee decides on and what the accepted
   row's `signed_sha256` will quote. Material changes carry the 60-day public consultation. */
import { z } from 'zod'

import type { IndexActionState } from '@/components/index/action-state'
import { methodologies } from '@/lib/queries/index/read'
import { asIndex } from '@/lib/queries/index/sql'
import { storeIndexDocument } from '@/lib/queries/index/write'
import { guarded, ok, Refused } from './guard'

const Propose = z.object({
  idempotencyKey: z.string().min(8),
  version: z.string().trim().regex(/^[a-z][a-z0-9.-]{1,31}$/),
  baseVersion: z.string().trim().min(1),
  params: z.string().trim().min(2).max(20000),
  rationale: z.string().trim().min(10).max(5000),
  material: z.enum(['on']).optional(),
})

export type MethodologyProposal = {
  version: string
  base_version: string
  params: Record<string, unknown>
  rationale: string
  material: boolean
  proposed_by: string
}

export async function proposeMethodologyAction(_prev: IndexActionState, form: FormData): Promise<IndexActionState> {
  return guarded({ action: 'methodology.propose', permission: 'index.methodology.propose', schema: Propose, form, resource: `methodology:${String(form.get('version') ?? '')}` }, async ({ session, input }) => {
    let params: Record<string, unknown>
    try {
      const parsed: unknown = JSON.parse(input.params)
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error('not an object')
      params = parsed as Record<string, unknown>
    } catch {
      throw new Refused('invalid_params', 'the parameters must be one JSON object')
    }
    const doc = await asIndex(session.userId, async (tx) => {
      const all = await methodologies(tx)
      if (all.some((m) => m.version === input.version)) throw new Refused('version_exists')
      if (!all.some((m) => m.version === input.baseVersion)) throw new Refused('not_found', `base version ${input.baseVersion}`)
      const body: MethodologyProposal = {
        version: input.version,
        base_version: input.baseVersion,
        params,
        rationale: input.rationale,
        material: input.material === 'on',
        proposed_by: session.userId,
      }
      return storeIndexDocument(tx, { kind: 'index.methodology_proposal', body: JSON.stringify(body), mime: 'application/json', uploadedBy: session.userId })
    }, session.role)
    return ok('proposed', doc.id)
  })
}
