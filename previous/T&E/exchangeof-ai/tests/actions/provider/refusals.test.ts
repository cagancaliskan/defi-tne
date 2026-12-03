/* components/provider/refusals.ts — this package's own six codes, plus the fallback to
   P5-E's REASON_RULES catalogue for every consent/execution refusal the portal renders but
   does not own. Pure, no database. */
import { describe, expect, it } from 'vitest'
import { PROVIDER_REFUSALS, providerRefusalRule, type ProviderRefusalCode } from '@/components/provider/refusals'
import { REASON_RULES } from '@/lib/actions/lifecycle/types'

describe('PROVIDER_REFUSALS — every code this package owns has a real rule', () => {
  it.each(Object.keys(PROVIDER_REFUSALS) as ProviderRefusalCode[])('%s', (code) => {
    const rule = providerRefusalRule(code)
    expect(rule.length).toBeGreaterThan(0)
    expect(rule).toBe(PROVIDER_REFUSALS[code])
  })

  it('the four codes unique to this package (never a code the lifecycle catalogue also defines)', () => {
    // `permission_denied` and `not_party` ARE also in REASON_RULES — this package restates
    // them locally, the same way components/desk/refusals.ts's own DESK_REFUSALS does, so a
    // refusal thrown by this package's OWN code (lib/actions/provider/carve-outs.ts, which
    // never touches the lifecycle transition service) still resolves without depending on
    // import order. Only the codes this package alone raises need to be absent there.
    for (const code of ['provider_kind_unresolved', 'carve_out_cap_pair', 'no_active_authority', 'proposal_not_signable']) {
      expect(code in REASON_RULES).toBe(false)
    }
  })
})

describe('providerRefusalRule — falls back to corpusRule for a code this package does not own', () => {
  it('a transfers/lifecycle code (e.g. actor_not_authority) resolves through the fallback, not the generic default', () => {
    expect(providerRefusalRule('actor_not_authority')).toBe(REASON_RULES.actor_not_authority)
  })
  it('an unknown code falls all the way to the generic transition-guard rule', () => {
    expect(providerRefusalRule('not_a_real_code')).toBe('integrity.md §1.12 — the transition guards')
  })
})
