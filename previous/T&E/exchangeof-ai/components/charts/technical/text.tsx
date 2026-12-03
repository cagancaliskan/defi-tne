/* Words with numbers in them, without a bare digit in the DOM (CLAUDE.md rule 1).

   A message holds no digit (messages/**, lint:copy); a count reaches it as a placeholder. But a
   formatted count interpolated as plain text ("20 published days") would put a bare digit on
   the page, outside the figure family the e2e gate allows. So the placeholder is filled with a
   private-use SENTINEL, the translated sentence is split at the sentinels, and each one is
   replaced by its node — a <Rate unit="count"> for a count, a <Stamp> for a date. The sentence
   stays whole in both locales (word order is the translation's), and the digits are fmt-v0's.

   Client-safe; no hooks. */
import type { ReactNode } from 'react'
import { Rate } from '@/components/figure/rate'
import { Stamp } from '@/components/figure/stamp'
import { dec } from '@/domain/decimal'

/** Sentinel characters from the Private Use Area: never in a message, never typed. */
export const S = ['', '', '', '', '', ''] as const

/** `text` with each sentinel in `slots` replaced by its node, as ONE span: inside a flex parent
 *  (a toolbar button, a menu item) loose text and nodes would each become a flex item, and the
 *  parent's gap would open inside the sentence ("20  published days"). */
export function Slots({ text, slots }: { text: string; slots: Partial<Record<string, ReactNode>> }) {
  const out: ReactNode[] = []
  let run = ''
  let k = 0
  for (const ch of text) {
    if (ch in slots) {
      if (run) out.push(run)
      run = ''
      out.push(<span key={k++}>{slots[ch]}</span>)
    } else run += ch
  }
  if (run) out.push(run)
  return <span>{out}</span>
}

/** A whole count, through the figure family (fmt-v0 `count()` via <Rate unit="count">). */
export function Count({ n }: { n: number }) {
  return <Rate v={dec(n)} unit="count" decimals={0} />
}

/** A published day as `<time>`: `2 Sep 2026`. */
export function Day({ t }: { t: string }) {
  return <Stamp iso={t} mode="dateOnly" />
}

/** A Bollinger width as the multiplier it is (`2×`, `2.5×`): σ times k. */
export function Width({ k }: { k: string }) {
  const d = dec(k)
  return <Rate v={d} unit="×" decimals={d.isInteger() ? 0 : 1} />
}
