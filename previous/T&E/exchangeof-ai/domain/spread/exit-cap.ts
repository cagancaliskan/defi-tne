/* provisionRelevant — 05 §2.6: "LEAST(spread_total, termination_fee) — explicitly
   labelled as the IAS 37.68 ceiling, with both components shown. If the exit cost is
   unknown, the figure is suppressed and the gap named, exactly as §2.2.3 handles
   unmeasurable usage." */
import { Decimal } from '@/domain/decimal'

export function provisionRelevant(spreadTotal: Decimal, terminationFee: Decimal | null): Decimal | null {
  if (terminationFee === null) return null
  return Decimal.min(spreadTotal, terminationFee)
}
