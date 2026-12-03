'use client'
/* The workspace's words: the `charts` namespace (messages/{en,tr}/charts.json), and the few
   composed phrases — an indicator's legend label, a range chip — whose numbers must reach the DOM
   through the figure family (text.tsx) rather than as bare digits. Every count is fmt-v0's, so the
   digits are identical in EN and TR. */
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import type { LabelParts, Period } from '@/domain/indicators'
import { indicatorLabel } from '@/lib/charts/labels'
import type { Range } from '@/lib/charts/types'
import { count } from '@/lib/fmt/fmt-v0'
import { Count, S, Slots, Width } from './text'

export type ChartsT = (key: string, values?: Record<string, string>) => string

export function useChartsT(): ChartsT {
  const t = useTranslations('charts')
  return (key, values) => t(key, values)
}

/** A key's translation with each `{name}` in `nodes` replaced by that node. */
export function Phrase({ t, k, values = {}, nodes }: { t: ChartsT; k: string; values?: Record<string, string>; nodes: Record<string, ReactNode> }) {
  const names = Object.keys(nodes)
  const slots: Record<string, ReactNode> = {}
  const vals: Record<string, string> = { ...values }
  names.forEach((n, i) => {
    vals[n] = S[i]!
    slots[S[i]!] = nodes[n]
  })
  return <Slots text={t(k, vals)} slots={slots} />
}

/** An indicator's legend words ("Moving average · 20 published days"), or its warm-up line
 *  ("… · needs 20 published days"), with every count through <Count>. */
export function IndicatorText({ parts, t, needs = false }: { parts: LabelParts; t: ChartsT; needs?: boolean }) {
  const slots: Record<string, ReactNode> = {}
  const period = (p: Period, s: string) => {
    slots[s] = <Count n={p.n} />
    return t(p.key, { n: s })
  }
  const name = t(parts.name)
  let label: string
  switch (parts.template) {
    case 'ind.labelBb':
      slots[S[1]] = <Width k={parts.k} />
      label = t(parts.template, { name, period: period(parts.period, S[0]), k: S[1] })
      break
    case 'ind.labelMacd':
      slots[S[0]] = <Count n={parts.fast} />
      slots[S[1]] = <Count n={parts.slow} />
      slots[S[2]] = <Count n={parts.signal} />
      label = t(parts.template, { name, fast: S[0], slow: S[1], signal: S[2], unit: t(parts.unit) })
      break
    case 'ind.labelPlain':
      label = t(parts.template, { name })
      break
    default:
      label = t(parts.template, { name, period: period(parts.period, S[0]) })
  }
  const text = needs ? t('ind.needs', { label, period: period(parts.needs, S[5]) }) : label
  return <Slots text={text} slots={slots} />
}

/** The plain-string label (for an accessible name, a title, a notice), digits by fmt-v0. */
export function indicatorName(parts: LabelParts, t: ChartsT): string {
  return indicatorLabel(parts, t).label
}

const MONTHS: Partial<Record<Range, number>> = { '1m': 1, '3m': 3, '6m': 6 }
const YEARS: Partial<Record<Range, number>> = { '1y': 1, '5y': 5 }

/** A range chip's words: `3M` (TR `3A`), `1Y`, `This year`, `All`. One span, so a flex parent's
 *  gap never opens between the count and its letter ("3 M"). */
export function RangeText({ r, t }: { r: Range; t: ChartsT }) {
  if (r === 'ytd') return <span>{t('range.ytd')}</span>
  if (r === 'all') return <span>{t('range.all')}</span>
  const months = MONTHS[r]
  return <span>{months !== undefined ? <Phrase t={t} k="range.months" nodes={{ n: <Count n={months} /> }} /> : <Phrase t={t} k="range.years" nodes={{ n: <Count n={YEARS[r]!} /> }} />}</span>
}

/** The same, as a plain string (an accessible name, the Key facts heading's text). */
export function rangeName(r: Range, t: ChartsT): string {
  if (r === 'ytd') return t('range.ytd')
  if (r === 'all') return t('range.all')
  const months = MONTHS[r]
  return months !== undefined ? t('range.months', { n: count(months) }) : t('range.years', { n: count(YEARS[r]!) })
}

/** A list of what fills the price pane — indicators by their words, compared series by their
 *  codes — joined with commas, every count through <Count>. */
export function Names({ parts, codes = [], t }: { parts: readonly LabelParts[]; codes?: readonly string[]; t: ChartsT }) {
  const items: ReactNode[] = [...parts.map((p, i) => <IndicatorText key={`i${i}`} parts={p} t={t} />), ...codes.map((c) => <code key={`c${c}`} className="font-mono">{c}</code>)]
  return (
    <span>
      {items.map((node, i) => (
        <span key={i}>
          {i > 0 ? ', ' : null}
          {node}
        </span>
      ))}
    </span>
  )
}
