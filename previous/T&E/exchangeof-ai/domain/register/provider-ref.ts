/* The provider's own id for a commitment (Round 4 · Part 3 · Stage A; migration 0213, lane L10; the commitment form's
   two fields, the SEAMS lane, item 15). The real attestation (adapters/real/attestation.ts) asks the provider about THIS
   id through the seller's own grant; the first three kinds have a read surface (strong), the rest are recorded only.
   0213's CHECKs hold the same list and shapes in the database. Pure. */

/** 0213 (Round 4 · Part 3): the provider's own id kinds; the first three have a read surface the real attestation asks
 *  (strong), the rest are recorded only. The order is the select's. */
export const PROVIDER_COMMITMENT_KINDS = [
  'azure_reservation', 'azure_deployment', 'bedrock_provisioned_model',
  'vertex_reservation', 'openai_scale_tier', 'anthropic_priority_tier', 'other',
] as const
export type ProviderCommitmentKind = (typeof PROVIDER_COMMITMENT_KINDS)[number]

/** 0213's `commitment_provider_ref_shape`, in TypeScript, so a mistyped id is a field error and never a database
 *  refusal: printable and bounded, and the strong kinds in the provider's own shape. Pure. */
export function providerRefShapeOk(kind: ProviderCommitmentKind, ref: string): boolean {
  if (ref.length < 1 || ref.length > 512 || !/^[A-Za-z0-9:/._()@=+,-]+$/.test(ref)) return false
  if (kind === 'azure_reservation') return /^\/providers\/Microsoft\.Capacity\/reservationOrders\/[0-9a-f-]{36}\/reservations\/[0-9a-f-]{36}$/i.test(ref)
  if (kind === 'azure_deployment') return /^\/subscriptions\/[0-9a-f-]{36}\/resourceGroups\/[A-Za-z0-9_.()-]+\/providers\/Microsoft\.CognitiveServices\/accounts\/[A-Za-z0-9_-]+\/deployments\/[A-Za-z0-9_.-]+$/i.test(ref)
  if (kind === 'bedrock_provisioned_model') return /^arn:aws:bedrock:[a-z0-9-]+:[0-9]{12}:provisioned-model\/[a-z0-9]+$/.test(ref)
  return true
}
