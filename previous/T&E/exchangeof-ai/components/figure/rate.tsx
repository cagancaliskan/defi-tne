/* <Rate> — an inline rate / ratio / percentage in the data face, unit attached.
   For values that are not observations (a fee rate from content/facts.ts, a threshold).

   Props
     v         Decimal | decimal string | null | 'unmeasurable'
     unit      any fmt-v0 Unit ('$/M dTok', '%', '×', 'days', 'count', …)
     decimals  column precision
     signed    show + on a positive value
     density   'quiet' (default: Geist Sans, tabular figures) | 'full' (mono, the report) — AM-W1-1 */
import { withUnit, type Unit, type Value } from '@/lib/fmt/fmt-v0'

export function Rate({ v, unit, decimals, signed = false, className, density = 'quiet' }: { v: Value; unit: Unit; decimals: number; signed?: boolean; className?: string; density?: 'quiet' | 'full' }) {
  return <span className={`${density === 'full' ? 'font-mono ' : ''}tabular-nums ${className ?? ''}`}>{withUnit(v, unit, decimals, signed)}</span>
}
