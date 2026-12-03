/* The provider's own id for a commitment (0213; the SEAMS lane, item 15): the commitment form's two fields are held to
   the database's shape in TypeScript, so a mistyped id is a field error — and the save clears both or neither.
   `dotenv/config`: commitment-core's module builds its (lazy) database handle at import; no query is sent. */
import 'dotenv/config'
import { describe, expect, it } from 'vitest'

import { PROVIDER_COMMITMENT_KINDS, providerRefShapeOk } from '@/domain/register/provider-ref'
import { CommitmentBasicsSchema } from '@/lib/actions/register/commitment-core'

const RES = '/providers/Microsoft.Capacity/reservationOrders/11111111-1111-1111-1111-111111111111/reservations/22222222-2222-2222-2222-222222222222'
const ARN = 'arn:aws:bedrock:us-east-1:123456789012:provisioned-model/abc123'
const BASE = { label: 'Azure 2026', provider: 'azure_foundry', kind: 'reserved_throughput', amount: '1000', currency: 'USD', startsOn: '2026-01-01', endsOn: '2026-12-31' }

describe('providerRefShapeOk — 0213 commitment_provider_ref_shape', () => {
  it('holds the strong kinds to the provider\'s own shape', () => {
    expect(providerRefShapeOk('azure_reservation', RES)).toBe(true)
    expect(providerRefShapeOk('azure_reservation', ARN)).toBe(false)
    expect(providerRefShapeOk('bedrock_provisioned_model', ARN)).toBe(true)
    expect(providerRefShapeOk('bedrock_provisioned_model', 'arn:aws:bedrock:us-east-1:1234:provisioned-model/x')).toBe(false)
    expect(providerRefShapeOk('azure_deployment', '/subscriptions/33333333-3333-3333-3333-333333333333/resourceGroups/rg-1/providers/Microsoft.CognitiveServices/accounts/acct/deployments/gpt-4o')).toBe(true)
  })
  it('takes any printable bounded id for the kinds without a read surface', () => {
    expect(providerRefShapeOk('other', 'scale-tier-42')).toBe(true)
    expect(providerRefShapeOk('other', 'has space')).toBe(false)
    expect(providerRefShapeOk('other', '')).toBe(false)
    expect(PROVIDER_COMMITMENT_KINDS).toHaveLength(7)
  })
})

describe('the commitment form\'s pair (CommitmentBasicsSchema)', () => {
  it('both, or an empty id clears both, or absent leaves both alone', () => {
    const both = CommitmentBasicsSchema.parse({ ...BASE, providerCommitmentRef: RES, providerCommitmentKind: 'azure_reservation' })
    expect([both.providerCommitmentRef, both.providerCommitmentKind]).toEqual([RES, 'azure_reservation'])
    const cleared = CommitmentBasicsSchema.parse({ ...BASE, providerCommitmentRef: '', providerCommitmentKind: 'azure_reservation' })
    expect([cleared.providerCommitmentRef, cleared.providerCommitmentKind]).toEqual([null, null])
    const absent = CommitmentBasicsSchema.parse(BASE)
    expect([absent.providerCommitmentRef, absent.providerCommitmentKind]).toEqual([undefined, undefined])
  })
  it('refuses an id without its kind, and an id that is not its kind\'s shape, at the field', () => {
    const noKind = CommitmentBasicsSchema.safeParse({ ...BASE, providerCommitmentRef: RES })
    expect(noKind.success).toBe(false)
    expect(noKind.error?.issues.map((i) => i.path.join('.'))).toContain('providerCommitmentKind')
    const badShape = CommitmentBasicsSchema.safeParse({ ...BASE, providerCommitmentRef: ARN, providerCommitmentKind: 'azure_reservation' })
    expect(badShape.error?.issues.map((i) => i.path.join('.'))).toContain('providerCommitmentRef')
  })
})
