/* leaseScreen — 05 §2.7: token-rate/PTU/GSU/prepaid/spend-minimum/GC/priority-tier are
   service contracts (IFRS 16.B20: a capacity share that is not physically distinct is not
   an identified asset unless it represents substantially all of the asset's capacity — a
   share of a shared GPU fleet expressed as tokens-per-minute fails that test). The
   supporting precedent is the March 2019 IFRIC agenda decision on cloud-hosted software:
   a SaaS arrangement is a service contract because the customer does not control the
   software and cannot direct its use — the same reasoning that puts a token-rate
   reservation on the service side of the line. `dedicated_hardware` — named racks,
   dedicated cages, reserved physical GPUs — frequently IS a lease, but the full test
   (identified asset, physically distinct or substantially all capacity, substantially all
   economic benefits, right to direct use) needs the node-by-node B9-B31 tree with clause
   references, which is a later package's `lease_assessment` row. This fast screen returns
   `judgement_required` rather than guessing, and NEVER returns `lease` itself. */
import type { CommitmentInstrumentKind, CommitmentTerms, LeaseAssessment } from './types'

const SERVICE_KINDS: ReadonlySet<CommitmentInstrumentKind> = new Set([
  'token_rate',
  'ptu',
  'gsu',
  'prepaid_credit',
  'spend_minimum',
  'guaranteed_capacity',
  'priority_tier',
])

export const LEASE_SCREEN_PRECEDENT = ['IFRS16.B20', 'IFRIC-2019-03-saas'] as const

export function leaseScreen(c: CommitmentTerms): LeaseAssessment {
  if (SERVICE_KINDS.has(c.instrumentKind)) {
    return {
      verdict: 'service',
      framework: c.framework,
      precedent: LEASE_SCREEN_PRECEDENT,
      rationale:
        `A ${c.instrumentKind} reservation is a share of shared capacity expressed as a rate, not a physically distinct identified asset (IFRS 16.B20). The March 2019 IFRIC agenda decision on cloud-hosted software applies the same reasoning: the customer does not control the underlying hardware and cannot direct its use.`,
      draft: true,
    }
  }

  return {
    verdict: 'judgement_required',
    framework: c.framework,
    precedent: LEASE_SCREEN_PRECEDENT,
    rationale:
      'A named rack, dedicated cage or reserved physical GPU frequently satisfies both the identified-asset and the right-to-direct-use tests, but not always. This fast screen does not run the full node-by-node B9-B31 test, so the verdict is judgement_required rather than a guess — the third verdict is a first-class output, not a failure mode.',
    draft: true,
  }
}
