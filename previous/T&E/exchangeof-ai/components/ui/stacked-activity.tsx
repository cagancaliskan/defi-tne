/* INSTALLED FROM 21st.dev — "Stacked Activity Bars", demo id 29474 (component 15783), by
   eugeneshilow (vizcn by vibecoding.tech). Source: https://21st.dev/r/eugeneshilow/stacked-activity
   Pulled through the authenticated 21st MCP (get_component 29474) on 23 Sep 2026 and written
   verbatim (docs/ui-rules.md §5 "Installing needs a working key"), then edited ONLY as rule 16
   allows. Markup, classes, spacing, colours (the `var(--vz-*)` custom properties and their light
   fallbacks) and motion are the author's. Every edit, and nothing else:

     E1  `type ReactNode` added to the react import (for E2).
     E2  `StackSegment.display?: ReactNode[]` — a pre-formatted value per day. Numbers arrive
         through <Rate>/<Money> (CLAUDE.md rule 1), not through the internal `fmt` (a toFixed).
     E3  `MONTHS`, `fmtDay` and `fmtTick` removed — hard-coded English month names. The dates
         arrive pre-formatted (fmt-v0 `dateOnly`, identical in EN and TR) as `dayLabels` and
         `tickLabels`, aligned with `days`.
     E4  four props: `dayLabels`, `tickLabels`, `yTick` (the y-axis tick label — fmt-v0
         `count()` — in place of `{t}{unit}`) and `ariaLabel` (from messages).
     E5  the svg's `aria-label` is `ariaLabel` (was the segment labels joined with " + ").
     E6  the y tick text is `yTick(t)` (was `{t}{unit}`).
     E7  the x tick text is `tickLabels[i]` (was `fmtTick(day)`).
     E8  the legend's date is `dayLabels[focusIndex]` (was `fmtDay(days[focusIndex])`).
     E9  the legend's value is `s.display?.[focusIndex]` when given, else the author's `fmt`.

   The house wrapper is components/app/activity-chart.tsx: it sets the `--vz-*` properties to
   theme tokens on its own element (dark mode) and carries `.catalog` (ADR-0007). Recorded in
   docs/ui-rules.md §5. */
'use client'

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'

/**
 * StackedActivityBars — interactive stacked daily columns in the
 * OpenRouter-Activity genre: what makes up each day's volume, and how it
 * breathes day to day. Each column is a stack of segments (e.g. prompt /
 * completion); on the right sits a live legend: hovering a day shows its
 * date and per-segment values, and with no hover the legend holds the last
 * day. With `partialLast` the final column is hatched — the day is not
 * complete yet (data honesty). No tooltip needed: the legend IS the tooltip.
 *
 * Motion: stacks grow from the baseline with a stagger on viewport entry
 * (IntersectionObserver adds vsb-enter); the hovered day gets a track band
 * highlight. Everything is disabled under prefers-reduced-motion. Structural
 * tones come through var(--vz-*); no glow — column mass is not a signal.
 *
 * Props:
 * - days: string[] — ISO dates, one per day (needs >= 5)
 * - segments: StackSegment[] — stack segments bottom-up; each carries its
 *   own color (color follows the entity) and a values[] aligned with days
 * - unit?: string — value unit shown in legend and ticks: 'B', 'M', 'K'
 * - note?: string — explanatory line under the legend
 * - partialLast?: boolean — hatch the last column as an incomplete day
 * - partialNote?: string — label next to the date for the partial day
 *
 * Client component: serializable props only; all coordinates through r2().
 */

const r2 = (v: number) => Math.round(v * 100) / 100

export type StackSegment = {
  key: string
  /** legend name: 'Prompt' */
  label: string
  color: string
  /** value for each day, in display units (e.g. billions) */
  values: number[]
  /** E2 · pre-formatted value for each day (a <Rate>/<Money> node), aligned with days */
  display?: ReactNode[]
}

/** clean tick step from {1, 2, 2.5, 5}×10^k, <= maxTicks divisions */
function niceStep(max: number, maxTicks = 5): number {
  if (max <= 0) return 1
  const bases = [1, 2, 2.5, 5]
  for (let exp = -2; exp <= 12; exp++) {
    for (const b of bases) {
      const step = b * 10 ** exp
      if (max / step <= maxTicks) return step
    }
  }
  return max
}

const W = 960
const H = 360
const PAD = { top: 24, right: 14, bottom: 34, left: 48 }
const PLOT_W = W - PAD.left - PAD.right
const PLOT_H = H - PAD.top - PAD.bottom

const MOTION_CSS = `
.vsb-col { transition: opacity .15s ease; }
.vsb-band { transition: opacity .15s ease; }
.vsb-enter .vsb-col { transform-box: fill-box; transform-origin: center bottom; animation: vsb-grow .7s cubic-bezier(.2,.7,.3,1) both; animation-delay: var(--vsb-d, 0ms); }
@keyframes vsb-grow { from { transform: scaleY(0); } }
@media (prefers-reduced-motion: reduce) {
  .vsb-enter .vsb-col { animation: none !important; }
  .vsb-col, .vsb-band { transition: none !important; }
}
`

export function StackedActivityBars({
  days,
  segments,
  unit = '',
  note,
  partialLast = true,
  partialNote = 'partial day',
  dayLabels,
  tickLabels,
  yTick,
  ariaLabel,
}: {
  /** ISO dates, one per day */
  days: string[]
  /** stack segments bottom-up; values aligned with days */
  segments: StackSegment[]
  /** value unit in legend and ticks: 'B', 'M', 'K' */
  unit?: string
  /** explanatory line under the legend: what each segment means */
  note?: string
  /** last column is an incomplete day: hatch + label */
  partialLast?: boolean
  partialNote?: string
  /** E4 · the legend's date for each day, pre-formatted (fmt-v0) */
  dayLabels: string[]
  /** E4 · the x-axis label for each day, pre-formatted (fmt-v0) */
  tickLabels: string[]
  /** E4 · the y-axis tick label, pre-formatted (fmt-v0 count()) */
  yTick: (t: number) => string
  /** E4 · the chart's accessible name, from messages */
  ariaLabel: string
}) {
  const [hover, setHover] = useState<number | null>(null)
  const [entered, setEntered] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const patternId = useId()

  useEffect(() => {
    const node = rootRef.current
    if (!node || typeof IntersectionObserver === 'undefined') {
      setEntered(true)
      return
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setEntered(true)
          io.disconnect()
        }
      },
      { threshold: 0.25 }
    )
    io.observe(node)
    return () => io.disconnect()
  }, [])

  const n = days.length
  const geometry = useMemo(() => {
    const totals = days.map((_, i) => segments.reduce((a, s) => a + (s.values[i] ?? 0), 0))
    const rawMax = Math.max(...totals, 1)
    const step = niceStep(rawMax * 1.04)
    const yMax = step * Math.ceil((rawMax * 1.04) / step)
    const ticks: number[] = []
    for (let t = step; t <= yMax; t += step) ticks.push(r2(t))
    return { totals, yMax, ticks }
  }, [days, segments])

  if (n < 5 || !segments.length) return null
  const { yMax, ticks } = geometry

  const slot = PLOT_W / n
  const barW = r2(Math.min(slot * 0.74, 26))
  const cx = (i: number) => r2(PAD.left + slot * i + slot / 2)
  const sy = (v: number) => r2(PAD.top + (1 - v / yMax) * PLOT_H)
  const hMul = (v: number) => r2((v / yMax) * PLOT_H)
  const fmt = (v: number) =>
    `${v >= 100 ? Math.round(v) : v >= 10 ? r2(v).toFixed(1) : r2(v).toFixed(2)}${unit}`

  const xTickEvery = Math.max(1, Math.round(n / 6))
  const focusIndex = hover ?? n - 1

  return (
    <div ref={rootRef} className={entered ? 'vsb-enter' : ''}>
      <style>{MOTION_CSS}</style>
      <div className="flex flex-wrap items-start gap-x-8 gap-y-4">
        <div className="min-w-[380px] flex-1">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="w-full"
            role="img"
            aria-label={ariaLabel}
            onPointerLeave={() => setHover(null)}
          >
            <defs>
              <pattern
                id={patternId}
                width="7"
                height="7"
                patternTransform="rotate(45)"
                patternUnits="userSpaceOnUse"
              >
                <line x1="0" y1="0" x2="0" y2="7" stroke="var(--vz-axis,#D9D9D9)" strokeWidth="3" />
              </pattern>
            </defs>

            {/* grid + Y ticks */}
            {ticks.map((t) => (
              <g key={t}>
                <line
                  x1={PAD.left}
                  y1={sy(t)}
                  x2={W - PAD.right}
                  y2={sy(t)}
                  stroke="var(--vz-grid,#EDEDED)"
                  strokeWidth="1"
                />
                <text
                  x={PAD.left - 8}
                  y={sy(t) + 4}
                  textAnchor="end"
                  fontSize="12"
                  fill="var(--vz-muted,#8A8A8A)"
                >
                  {yTick(t)}
                </text>
              </g>
            ))}
            <line
              x1={PAD.left}
              y1={sy(0)}
              x2={W - PAD.right}
              y2={sy(0)}
              stroke="var(--vz-axis,#D9D9D9)"
              strokeWidth="1"
            />

            {/* hovered-day highlight band */}
            {hover !== null ? (
              <rect
                className="vsb-band"
                x={r2(cx(hover) - slot / 2 + 1)}
                y={PAD.top}
                width={r2(slot - 2)}
                height={PLOT_H}
                fill="var(--vz-track,#F5F5F4)"
              />
            ) : null}

            {/* stacks */}
            {days.map((day, i) => {
              let acc = 0
              const isPartial = partialLast && i === n - 1
              return (
                <g
                  key={day}
                  className="vsb-col"
                  style={{ ['--vsb-d' as string]: `${i * 14}ms` }}
                  opacity={isPartial ? 0.6 : 1}
                >
                  {segments.map((s) => {
                    const v = s.values[i] ?? 0
                    acc += v
                    const h = hMul(v)
                    if (h <= 0) return null
                    return (
                      <rect
                        key={s.key}
                        x={r2(cx(i) - barW / 2)}
                        y={sy(acc)}
                        width={barW}
                        height={h}
                        fill={s.color}
                      />
                    )
                  })}
                  {isPartial ? (
                    <rect
                      x={r2(cx(i) - barW / 2)}
                      y={sy(acc)}
                      width={barW}
                      height={hMul(acc)}
                      fill={`url(#${patternId})`}
                      opacity="0.55"
                    />
                  ) : null}
                </g>
              )
            })}

            {/* X ticks */}
            {days.map((day, i) =>
              i % xTickEvery === 0 && i <= n - 2 ? (
                <text
                  key={`t${day}`}
                  x={cx(i)}
                  y={H - PAD.bottom + 22}
                  textAnchor="middle"
                  fontSize="12"
                  fill="var(--vz-muted,#8A8A8A)"
                >
                  {tickLabels[i]}
                </text>
              ) : null
            )}

            {/* invisible per-day hover zones */}
            {days.map((day, i) => (
              <rect
                key={`h${day}`}
                x={r2(PAD.left + slot * i)}
                y={PAD.top}
                width={r2(slot)}
                height={PLOT_H}
                fill="transparent"
                onPointerEnter={() => setHover(i)}
              />
            ))}
          </svg>
        </div>

        {/* live legend: it is the tooltip */}
        <div className="w-[220px] shrink-0 [font-variant-numeric:tabular-nums]">
          <p className="flex items-center gap-2 text-[13.5px] font-semibold text-[var(--vz-ink,#111)]">
            {dayLabels[focusIndex]}
            {partialLast && focusIndex === n - 1 ? (
              <span className="text-[11px] font-normal text-[var(--vz-muted,#8A8A8A)]">
                · {partialNote}
              </span>
            ) : null}
          </p>
          <div className="mt-3 space-y-2.5">
            {segments.map((s) => (
              <p key={s.key} className="flex items-center gap-2.5 text-[13.5px]">
                <span
                  aria-hidden
                  className="inline-block h-[10px] w-[10px] rounded-full"
                  style={{ backgroundColor: s.color }}
                />
                <span className="text-[var(--vz-text2,#3A3A3A)]">{s.label}</span>
                <span className="ml-auto font-semibold text-[var(--vz-ink,#111)]">
                  {s.display?.[focusIndex] ?? fmt(s.values[focusIndex] ?? 0)}
                </span>
              </p>
            ))}
          </div>
          {note ? (
            <p className="mt-5 text-[12.5px] leading-5 text-[var(--vz-text3,#5C5C5C)]">{note}</p>
          ) : null}
        </div>
      </div>
    </div>
  )
}
