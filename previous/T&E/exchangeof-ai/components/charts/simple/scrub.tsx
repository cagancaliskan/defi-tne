'use client'
/* The Simple chart's one client island (charts spec §3.2.3): a SLIDER over the server SVG, and the
   headline and table that read the same days.

   A SLIDER, NOT A GROUP. NVDA and JAWS in browse mode swallow arrow keys on a `role="group"`
   (critique 2 E1), so the stepping element is `role="slider"` with `aria-valuetext` "{date},
   {value}, {kind}" — the value formatted by fmt-v0, the same bytes the table prints. There is no
   live region: the value text announces itself.

     ← → (and ↓ ↑)     one published day
     Home / End        the first / the latest day in the range
     PageDown / PageUp one calendar week back / forward
     Esc, or leaving   the resting day (the latest)

   A pointer move, or a horizontal touch drag (`touch-action: pan-y` leaves vertical swipes to the
   page), moves the picture and the headline and NEVER `aria-valuenow`: only a key changes the
   slider's value, so a screen reader is not flooded by a mouse crossing the plot (critique 1 D1).

   What moves is a 1px solid hairline at 40% foreground and a ring on the day — both SVG marks, not
   a thin box (tests/perimeter/no-underlines.test.ts) — and the headline's four lines. The SVG
   below stays `role="img"` and is never re-rendered: the server drew it.

   Three consumers share the state through one provider: the headline (line 1–4), the layer over
   the plot, and the table in the fold. The days arrive once, as the provider's props — only the
   range, never the whole history (§7.2). No clock, no timer, no storage. */
import { createContext, useContext, useId, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { fill } from '@/components/figure/labels'
import { dateOnly, display } from '@/lib/fmt/fmt-v0'
import type { IsoDate } from '@/lib/charts/types'
import { HeadlineBlock, type HeadlineWords } from './headline'
import { Mark } from './marks'
import type { ScrubPoint } from './model'
import { kindWord, type SimpleWords } from './words'

type State = {
  points: readonly ScrubPoint[]
  resting: number
  /** The day drawn: the pointer's, else the keyboard's, else the resting day. */
  shown: number
  /** The slider's value: the keyboard's day, else the resting day. */
  value: number
  /** A pointer or the keyboard is on the plot. */
  active: boolean
  hover: (i: number | null) => void
  step: (i: number | null) => void
  focus: (on: boolean) => void
}

const Ctx = createContext<State | null>(null)
/* The days alone, in their own context: its value is the provider's prop, the same array on every
   render, so the table in the fold does not re-render each time a pointer crosses the plot. */
const DaysCtx = createContext<readonly ScrubPoint[] | null>(null)

function useScrub(): State {
  const s = useContext(Ctx)
  if (!s) throw new Error('charts/simple: a scrub part is rendered outside <ScrubProvider>')
  return s
}

/** The days in the range, for a part of the chart that lists them (the table). */
export function useScrubPoints(): readonly ScrubPoint[] {
  const days = useContext(DaysCtx)
  if (!days) throw new Error('charts/simple: a scrub part is rendered outside <ScrubProvider>')
  return days
}

export function ScrubProvider({ points, resting, children }: { points: ScrubPoint[]; resting: number; children: ReactNode }) {
  const [hovered, setHovered] = useState<number | null>(null)
  const [keyed, setKeyed] = useState<number | null>(null)
  const [focused, setFocused] = useState(false)
  const clamp = (i: number | null) => (i === null ? null : Math.min(points.length - 1, Math.max(0, i)))
  const value = keyed ?? resting
  const state: State = {
    points,
    resting,
    shown: hovered ?? value,
    value,
    active: hovered !== null || keyed !== null || focused,
    hover: (i) => setHovered(clamp(i)),
    step: (i) => setKeyed(clamp(i)),
    focus: setFocused,
  }
  return (
    <DaysCtx.Provider value={points}>
      <Ctx.Provider value={state}>{children}</Ctx.Provider>
    </DaysCtx.Provider>
  )
}

/** The headline for the day the slider shows (at rest, and with JavaScript off: the latest). */
export function ScrubHeadline({ since, words, methodHref, listRate, twoKinds }: { since: IsoDate; words: HeadlineWords; methodHref: string; listRate?: ReactNode; twoKinds?: boolean }) {
  const s = useScrub()
  return <HeadlineBlock p={s.points[s.shown]!} since={since} words={words} methodHref={methodHref} listRate={listRate} listRateHidden={s.shown !== s.resting} twoKinds={twoKinds} />
}

/** The day nearest to `fx` (0–1 across the plot): the days are in ascending order. */
export function nearestDay(points: readonly { x: number }[], fx: number): number {
  let lo = 0
  let hi = points.length - 1
  if (hi <= 0) return 0
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (points[mid]!.x < fx) lo = mid
    else hi = mid
  }
  return Math.abs(points[lo]!.x - fx) <= Math.abs(points[hi]!.x - fx) ? lo : hi
}

/** One calendar week from day `i` in direction `dir`: the first day at least seven days later, or
 *  the last day at least seven days earlier; the end of the range when there is none. */
export function weekFrom(points: readonly { d: number }[], i: number, dir: 1 | -1): number {
  const target = points[i]!.d + 7 * dir
  if (dir > 0) {
    for (let j = i + 1; j < points.length; j++) if (points[j]!.d >= target) return j
    return points.length - 1
  }
  for (let j = i - 1; j >= 0; j--) if (points[j]!.d <= target) return j
  return 0
}

/** The next slider value for a key, or null when the key is not the slider's. `undefined` = Esc. */
export function keyStep(key: string, at: number, points: readonly { d: number }[]): number | null | undefined {
  const last = points.length - 1
  switch (key) {
    case 'ArrowLeft':
    case 'ArrowDown':
      return Math.max(0, at - 1)
    case 'ArrowRight':
    case 'ArrowUp':
      return Math.min(last, at + 1)
    case 'Home':
      return 0
    case 'End':
      return last
    case 'PageUp':
      return weekFrom(points, at, 1)
    case 'PageDown':
      return weekFrom(points, at, -1)
    case 'Escape':
      return undefined
    default:
      return null
  }
}

export type ScrubWords = Pick<SimpleWords, 'sliderLabel' | 'valueText' | 'scrubHint' | 'kindIndex' | 'kindAssessment'>

/** "23 Sep 2026, $118.40, Index" — the slider's value text, in fmt-v0's bytes. */
export function valueTextOf(p: ScrubPoint, words: ScrubWords): string {
  return fill(words.valueText, { date: dateOnly(p.t), value: display(p.o), kind: kindWord(words, p.kind) })
}

/** The layer over the plot box: the slider, and — while a pointer or the keyboard is on it — the
 *  hairline and the ring on the shown day. */
export function ScrubLayer({ words }: { words: ScrubWords }) {
  const s = useScrub()
  const hint = useId()
  const p = s.points[s.shown]!
  const at = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    if (!box.width) return
    s.hover(nearestDay(s.points, (e.clientX - box.left) / box.width))
  }
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const next = keyStep(e.key, s.shown, s.points)
    if (next === null) return
    e.preventDefault()
    s.hover(null)
    s.step(next === undefined ? null : next)
  }
  return (
    <>
      {s.active ? (
        <>
          <svg aria-hidden viewBox="0 0 1000 1000" preserveAspectRatio="none" data-scrub-rule className="pointer-events-none absolute inset-0 block size-full overflow-visible">
            <line x1={p.x * 1000} x2={p.x * 1000} y1={0} y2={1000} stroke="var(--foreground)" strokeOpacity={0.4} strokeWidth={1} vectorEffect="non-scaling-stroke" />
          </svg>
          <Mark x={p.x} y={p.y} kind={p.kind} ring data-scrub-mark />
        </>
      ) : null}
      <div
        role="slider"
        tabIndex={0}
        aria-label={words.sliderLabel}
        aria-describedby={hint}
        aria-orientation="horizontal"
        aria-valuemin={0}
        aria-valuemax={s.points.length - 1}
        aria-valuenow={s.value}
        aria-valuetext={valueTextOf(s.points[s.value]!, words)}
        data-chart-slider
        className="absolute inset-0 cursor-crosshair rounded-sm"
        style={{ touchAction: 'pan-y' }}
        onKeyDown={onKeyDown}
        onFocus={() => s.focus(true)}
        onBlur={() => {
          s.focus(false)
          s.step(null)
          s.hover(null)
        }}
        onPointerDown={at}
        onPointerMove={at}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') s.hover(null)
        }}
        onPointerUp={(e) => {
          if (e.pointerType !== 'mouse') s.hover(null)
        }}
        onPointerCancel={() => s.hover(null)}
      />
      <span id={hint} className="sr-only">
        {words.scrubHint}
      </span>
    </>
  )
}
