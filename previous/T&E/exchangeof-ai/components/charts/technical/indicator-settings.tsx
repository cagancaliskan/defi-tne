'use client'
/* An indicator's settings (spec §3.3.6): its parameters as number inputs, its line width (1/2/3)
   and nothing else — colours are fixed, and the popover says why (`indicators.colorsFixed`).

   Every entry goes through `clampParams` (the same bounds the URL and the stored layout obey):
   a number out of bounds is clamped, a MACD with fast ≥ slow or a non-number keeps the last valid
   value. The label on the legend is regenerated from the params the maths receives, so the words
   can never say one period while the line computes another. */
import { useState } from 'react'
import { Chip } from '@/components/app/toolbar'
import { Input } from '@/components/ui/input'
import { INDICATORS, PARAM_ORDER, clampParams, labelOf, type IndicatorRef } from '@/domain/indicators'
import type { IndicatorSpec } from '@/lib/charts/layout-schema'
import { useWorkspace } from './context'
import { Count } from './text'
import { IndicatorText } from './words'

const PARAM_WORD: Record<string, string> = { length: 'ind.length', width: 'ind.width', fast: 'ind.fast', slow: 'ind.slow', signal: 'ind.signal' }

export function IndicatorSettings({ spec }: { spec: IndicatorSpec }) {
  const { t, dispatch, model } = useWorkspace()
  const ind = model.indicators.find((i) => i.spec.uid === spec.uid)
  const params = spec.params as Record<string, number | string>
  // What the reader is typing, per field; the committed value is the spec's.
  const [draft, setDraft] = useState<Record<string, string>>({})
  const names = PARAM_ORDER[spec.kind] as readonly string[]
  const bounds = INDICATORS[spec.kind].bounds as Record<string, { min: number | string; max: number | string; step?: string }>

  const commit = (name: string, raw: string) => {
    const next = clampParams(spec.kind, { ...params, [name]: raw.trim() === '' ? String(params[name]) : raw.trim() })
    setDraft((d) => {
      const rest = { ...d }
      delete rest[name]
      return rest
    })
    if (next === null) return
    dispatch({ type: 'updateIndicator', uid: spec.uid, ref: { kind: spec.kind, params: next } as IndicatorRef })
  }

  return (
    <div data-indicator-settings={spec.uid} className="flex flex-col gap-3 text-footnote">
      <p className="m-0 font-medium">
        <IndicatorText parts={ind ? ind.parts : labelOf(spec.kind, spec.params as never, model.interval)} t={t} />
      </p>
      {names.map((name) => {
        const b = bounds[name]!
        const id = `ind-${spec.uid}-${name}`
        return (
          <div key={name} className="flex items-center justify-between gap-3">
            <label htmlFor={id} className="text-muted-foreground">
              {t(PARAM_WORD[name]!)}
            </label>
            <Input
              id={id}
              inputMode={name === 'width' ? 'decimal' : 'numeric'}
              className="h-8 w-24 text-right tabular-nums"
              value={draft[name] ?? String(params[name])}
              min={String(b.min)}
              max={String(b.max)}
              onChange={(e) => setDraft((d) => ({ ...d, [name]: e.target.value }))}
              onBlur={(e) => commit(name, e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commit(name, e.currentTarget.value)
              }}
            />
          </div>
        )
      })}
      <div role="group" aria-label={t('indicators.lineWidth')} className="flex items-center justify-between gap-3">
        <span className="text-muted-foreground">{t('indicators.lineWidth')}</span>
        <span className="flex gap-1">
          {([1, 2, 3] as const).map((w) => (
            <Chip key={w} pressed={spec.width === w} onClick={() => dispatch({ type: 'setIndicatorWidth', uid: spec.uid, width: w })}>
              <Count n={w} />
            </Chip>
          ))}
        </span>
      </div>
      <p className="m-0 text-caption text-muted-foreground">{t('indicators.colorsFixed')}</p>
    </div>
  )
}
