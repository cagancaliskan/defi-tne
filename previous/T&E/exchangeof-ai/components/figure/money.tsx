/* <Money> — an inline money amount in the data face. For amounts that are not
   observations (a fee line, an invoice total, a threshold) and therefore carry no chip;
   anything measured goes through <Figure>.

   Props
     v         Decimal | decimal string | null ('—') | 'unmeasurable' ('n/a')
     currency  'USD' | 'TRY' (ADR-06: $ vs the ISO code)
     decimals  column precision, default 2
     signed    show + on a positive value (corridor / transfer prices); negatives always U+2212
     usdRef    a USD reference shown beside a TRY amount where 03 §4 / 20 §7 require
     density   'quiet' (default, every screen: Geist Sans, tabular figures) | 'full' (the
               printed report: mono, byte for byte what it always was) — AM-W1-1 */
import { money, value, type Currency, type Value } from '@/lib/fmt/fmt-v0'

export function Money({
  v,
  currency,
  decimals = 2,
  signed = false,
  usdRef,
  className,
  density = 'quiet',
}: {
  v: Value
  currency: Currency
  decimals?: number
  signed?: boolean
  usdRef?: string
  className?: string
  density?: 'quiet' | 'full'
}) {
  let text: string
  if (v === null || v === 'unmeasurable') text = value(v, decimals, 'money', currency)
  else {
    text = money(v, currency, decimals)
    if (signed && !text.startsWith('−') && !/^\$0(\.0+)?$|^TRY 0(\.0+)?$/.test(text)) text = '+' + text
  }
  return (
    <span className={`${density === 'full' ? 'font-mono ' : ''}tabular-nums ${className ?? ''}`}>
      {text}
      {usdRef && currency !== 'USD' && (
        <span className="ml-2 text-[0.85em] text-muted-foreground">{money(usdRef, 'USD', decimals)}</span>
      )}
    </span>
  )
}
