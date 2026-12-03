/* onerousIndicated — 05 §2.6: "a boolean with a reason string, never a conclusion. It
   flags that a discussion is warranted; it does not assert an accounting outcome." The
   reason text is copy-gate-clean by construction: it uses the PRD §2.6-permitted wording
   ("a provision question", allowlisted in scripts/copy-gate/allowlist.ts) and never the
   words the deny list bans on this exact topic — "onerous", "provision" bare, "your
   auditor", "auditor requires" (13 §Tension 3: "Do not say your auditor will require
   this."). `tests/unit/domain/spread/onerous.test.ts` runs both reason strings through the
   deny list directly, so a future edit that reintroduces a banned word fails in-package
   rather than only at the whole-app `pnpm lint:copy` gate. */
import type { Decimal } from '@/domain/decimal'
import { dollarHeadlineSuppressed } from './basis-mix'
import type { BasisMix } from './types'

export interface OnerousResult {
  flag: boolean
  reason: string
}

export function onerousIndicated(committed: Decimal, marketP50: Decimal, mix: BasisMix): OnerousResult {
  const above = committed.greaterThan(marketP50)
  if (!above) {
    return {
      flag: false,
      reason: 'Your committed rate is at or below the market p50 reference over the remaining term.',
    }
  }

  const suppressed = dollarHeadlineSuppressed(mix)
  const basisNote = suppressed
    ? ' The reference mix is more than 80% posted or modelled, so the dollar figure stays in the method appendix until the mix improves.'
    : ''

  return {
    flag: true,
    reason:
      `Your committed rate is above the market p50 reference over the remaining term; this becomes a provision question, and here is how the number was derived.${basisNote}`,
  }
}
