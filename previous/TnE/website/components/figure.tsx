import { type Observation, assertObservation, figureTone } from '@/lib/observation'
import { value as fmtValue, stamp, pct } from '@/lib/fmt'

/* The rendering BUILD.md §7 specifies:

     $2.19 – $11.06 /GPU-hr
     posted · n = 11 · 12 Sep 2026 09:00 UTC · method ↗

   Now set in the display face, framed by corner brackets. The brackets are the visual form
   of the <Figure> contract itself: they say this value has been measured and framed, and
   they are the reason a figure on this site cannot be mistaken for a number in a paragraph.

   Colour still follows source kind and nothing else. Only 'transacted' is amber, so the
   ONE amber moment on this site is a figure that does not exist yet. */

type Size = 'display' | 'inline'

export function Figure({
  o,
  size = 'inline',
  where,
  className,
}: {
  o: Observation
  size?: Size
  /** Where this figure lives, so a build failure names the page and not just the type. */
  where: string
  className?: string
}) {
  assertObservation(o, where)

  const kind = o.unit === '×' || o.unit === '%' ? 'plain' : 'money'
  const lo = fmtValue(o.value, o.decimals, kind)
  const hi = o.valueHigh !== undefined ? fmtValue(o.valueHigh, o.decimals, kind) : null
  const shown = hi ? `${lo} – ${hi}` : lo
  const tone = figureTone(o)

  const chip: string[] = [o.sourceKind]
  chip.push(o.nLabel ? o.nLabel.replace('{n}', String(o.n)) : `n = ${o.n}`)
  // BUILD.md §8 calls providers who publish no rate "the finding closest to the thesis",
  // then §9.2 renders only "n providers" and drops them. Reported here instead.
  if (o.panelSize !== undefined && o.panelSize !== o.n) chip.push(`${o.panelSize} in panel`)
  if (o.quoteOnly) chip.push(`${o.quoteOnly} with no posted rate`)
  chip.push(stamp(o.observedAt))
  if (o.completeness !== undefined) chip.push(`${pct(o.completeness * 100, 0)} complete`)
  if (o.assessment) chip.push('assessment')
  if (o.provenance === 'SECONDARY') chip.push(`as reported by ${o.attribution}`)
  if (o.provenance === 'ESTIMATE') chip.push('estimate')
  if (o.note) chip.push(o.note)

  const display = size === 'display'

  return (
    <div
      className={`brackets ${tone === 'signal' ? 'brackets-signal' : ''} ${
        display ? 'px-[clamp(20px,4vw,56px)] py-[clamp(28px,5vw,64px)] text-center' : 'px-5 py-4'
      } ${className ?? ''}`}
    >
      <div
        data-tone={tone}
        className={
          display
            ? 'font-[family-name:var(--font-display)] text-[clamp(52px,13vw,168px)] leading-[0.9] tracking-[-0.02em]'
            : 'font-[family-name:var(--font-display)] text-[clamp(22px,3.4vw,44px)] leading-[1] tracking-[-0.01em]'
        }
      >
        {shown}
        {o.value !== null && (
          <span
            className={`ml-3 align-baseline font-[family-name:var(--font-data)] text-[var(--color-mut)] ${
              display ? 'text-[0.16em]' : 'text-[0.3em]'
            }`}
          >
            {o.unit}
          </span>
        )}
      </div>

      <div
        className={`mt-[clamp(12px,1.6vw,22px)] font-[family-name:var(--font-data)] text-[11px] leading-[1.6] text-[var(--color-mut)] ${
          display ? '' : ''
        }`}
      >
        <span className="uppercase tracking-[0.13em] text-[var(--color-accent)]">{chip[0]}</span>
        {chip.slice(1).map((c) => (
          <span key={c}>
            {' · '}
            {c}
          </span>
        ))}
        {' · '}
        <a
          href={o.method}
          className="border-b-0 underline decoration-[var(--color-line)] underline-offset-2 hover:decoration-[var(--color-accent)]"
        >
          method&nbsp;↗
        </a>
        {o.source && (
          <>
            {' · '}
            <a
              href={o.source.href}
              rel="noreferrer"
              className="border-b-0 underline decoration-[var(--color-line)] underline-offset-2 hover:decoration-[var(--color-accent)]"
            >
              {o.source.label}&nbsp;↗
            </a>
          </>
        )}
      </div>
    </div>
  )
}
