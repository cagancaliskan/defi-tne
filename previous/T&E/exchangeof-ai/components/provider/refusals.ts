/* The refusal catalogue for the provider area, for the handful of codes this package's own
   actions raise (`lib/actions/provider/carve-outs.ts`). Every consent/execution refusal a
   provider page can show comes from P5-E's own catalogue (`lib/actions/lifecycle/
   types.ts#REASON_RULES`, ~96 codes covering `actor_not_authority`, `consent_already_
   answered`, `execution_three_operations`, …) — `providerRefusalRule` falls back to
   `corpusRule` for every one of those, so this file never re-states a rule P5-E already
   owns (mirrors `components/desk/refusals.ts`'s own `anyRefusalRule` shape). */
import { corpusRule } from '@/lib/actions/lifecycle/types'

export const PROVIDER_REFUSALS = {
  /** integrity §2.3 — the static permission matrix; here, `provider.carve_out.write` (account_owner only). */
  permission_denied: 'integrity §2.3 — the static permission matrix',
  /** Invariant 14 — a carve-out is authorised precisely in TypeScript, not by RLS (0800_provider_carveout.sql). */
  not_party: 'Invariant 14 — a provider tenant session is required',
  /** market.carve_out_proposal has no tenant_id; a session's own consent_authority rows resolve it to one provider. */
  provider_kind_unresolved: '19 §5 — a carve-out is proposed for the one provider the session is the register for',
  /** the cap and its currency are a pair, or both are absent (0800's own CHECK). */
  carve_out_cap_pair: '0800_provider_carveout.sql — a per-quarter cap and its currency travel together',
  /** 19 §5 — the register: a consent from a name not on it is nothing, and neither is a signature. */
  no_active_authority: '19 §5 — the consent authority register; an unlisted signer is treated as nothing',
  /** the proposal does not exist, belongs to another tenant, or already carries a signature. */
  proposal_not_signable: '19 §3 — a standing carve-out is signed once, by the provider that proposed it',
  /** SECURITY-R1 SEC-031 — the signer is a verified consent authority other than the proposer
   *  (four eyes on a standing consent). */
  signer_is_proposer: '19 §5 — a standing carve-out is signed by a second consent authority, never by the person who proposed it',
} as const

export type ProviderRefusalCode = keyof typeof PROVIDER_REFUSALS

export function providerRefusalRule(code: string): string {
  if (code in PROVIDER_REFUSALS) return PROVIDER_REFUSALS[code as ProviderRefusalCode]
  return corpusRule(code)
}
