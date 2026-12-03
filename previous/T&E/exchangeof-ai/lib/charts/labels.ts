/* lib/charts/labels.ts — an indicator's legend words, from `labelOf` to a string (spec §3.3.6).

   `labelOf` (domain/indicators.ts) returns message KEYS and raw numbers, generated from the same
   params object the maths receives. This composes them: every number goes through fmt-v0 (`count()`
   for a count of bars, `num()` for the Bollinger width), and every word through the caller's
   translator bound to the `charts` namespace. So "Moving average · 20 published days" can only be
   printed for a line computed over 20 published days, and the digits are identical in EN and TR.

   `t` is next-intl's `useTranslations('charts')` / `getTranslations('charts')`, typed loosely so
   this module stays free of next-intl and testable against the JSON files directly. */
import { dec } from '@/domain/decimal'
import type { LabelParts, Period } from '@/domain/indicators'
import { count, num } from '@/lib/fmt/fmt-v0'

export type ChartsT = (key: string, values?: Record<string, string>) => string

const periodText = (t: ChartsT, p: Period): string => t(p.key, { n: count(p.n) })

/** A width as it is spelled in bounds: `2`, `2.5`, `0.5` — one decimal only when it has one. */
function widthText(k: string): string {
  const d = dec(k)
  return num(d, d.isInteger() ? 0 : 1)
}

/** The legend label ("Moving average · 20 published days"), the warm-up line
 *  ("… · needs 20 published days") and the end label ("MA 20"). */
export function indicatorLabel(parts: LabelParts, t: ChartsT): { label: string; needs: string; end: string } {
  const name = t(parts.name)
  let label: string
  let end: string
  switch (parts.template) {
    case 'ind.labelBb':
      label = t(parts.template, { name, period: periodText(t, parts.period), k: widthText(parts.k) })
      end = `${parts.code} ${count(parts.period.n)}`
      break
    case 'ind.labelMacd':
      label = t(parts.template, { name, fast: count(parts.fast), slow: count(parts.slow), signal: count(parts.signal), unit: t(parts.unit) })
      end = `${parts.code} ${count(parts.fast)} ${count(parts.slow)} ${count(parts.signal)}`
      break
    case 'ind.labelPlain':
      label = t(parts.template, { name })
      end = parts.code
      break
    default:
      label = t(parts.template, { name, period: periodText(t, parts.period) })
      end = `${parts.code} ${count(parts.period.n)}`
  }
  return { label, needs: t('ind.needs', { label, period: periodText(t, parts.needs) }), end }
}
