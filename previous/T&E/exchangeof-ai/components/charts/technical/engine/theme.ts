/* engine/theme.ts — the house tokens, resolved for a canvas (spec §3.4.3).

   Lightweight Charts paints on a canvas and parses colours itself, and our tokens are written in
   `oklch()` (app/globals.css, shadcn's stock neutral plus the four exceptions). So the tokens
   are READ from the page — `getComputedStyle` on the workspace host, which inherits the theme
   and the font variables — and converted here, oklch → oklab → linear sRGB → sRGB, clamped, to
   plain `rgba()` strings. Nothing here names a colour: every value comes from a token, so a
   retune of the theme retunes the chart, and there is no new colour token (C13, §5.3).

   THE PRODUCTION BUILD HANDS BACK `lab()`, NOT `oklch()`. Tailwind's Lightning CSS pass rewrites
   every oklch() token of app/globals.css into a hex fallback plus a `lab()` behind
   `@supports (color: lab(0% 0 0))`, and a current browser's computed custom property is that
   lab() string. Lightweight Charts resolves a colour through the browser and accepts only what
   comes back as rgb()/rgba(); lab() does not, so it threw "Failed to parse color: lab(…)" on the
   price-axis label and on every Save image (e2e charts 12 and 19). A token is therefore read as
   oklch() OR lab() (`parseTokenColour`), and both spellings of one token resolve to one rgba().

   `oklchToRgba` is pure and pinned by tests/unit/charts/theme.test.ts on the spec's vectors. */
import { INSTRUMENT_KIND, type InstrumentKind } from '@/domain/enums'
import { oklchToRgba, parseTokenColour } from '@/lib/ui/oklch'

export { oklchToRgba, parseLab, parseOklch, parseTokenColour } from '@/lib/ui/oklch'
export type { Oklch } from '@/lib/ui/oklch'

export type Theme = {
  background: string
  foreground: string
  muted: string
  mutedForeground: string
  border: string
  /** Amber: a transacted value, and nothing else (rule 7). */
  signal: string
  /** Direction, and nothing else (ADR-0008). */
  up: string
  down: string
  flat: string
  /** Candle and bar bodies: `--up`/`--down` on a light ground; on a dark ground
   *  `color-mix(in oklch, var(--up|--down) 80%, var(--background))` (spec §3.4.3), because the
   *  dark `--up` (L 0.79, C 0.21) glares as a filled body. Derived from the tokens: no new hue. */
  candleUp: string
  candleDown: string
  /** The provider identity hues: a compared series' marks only (C13). */
  identity: Record<InstrumentKind, string>
  /** The crosshair: foreground at 40 %, solid (§5.2). */
  crosshair: string
  mono: string
  sans: string
}

/** `color-mix(in oklch, a p, b)` for two tokens (`oklch()` or `lab()`), as an `oklch()` string.
 *  An achromatic side has no hue of its own (CSS Color 4: a powerless hue), so the other side's
 *  is kept. Any other input returns `a` unchanged. */
export function mixOklch(a: string, b: string, p: number): string {
  const x = parseTokenColour(a)
  const y = parseTokenColour(b)
  if (!x || !y) return a.trim()
  const q = 1 - p
  const hue = x.C < 1e-4 ? y.H : y.C < 1e-4 ? x.H : (() => {
    let d = y.H - x.H
    if (d > 180) d -= 360
    if (d < -180) d += 360
    return (x.H + q * d + 360) % 360
  })()
  // A colour coordinate for a canvas, never a figure: four places keep float noise out of the string.
  const r = (n: number) => Math.round(n * 1e4) / 1e4
  return `oklch(${r(x.L * p + y.L * q)} ${r(x.C * p + y.C * q)} ${r(hue)} / ${r(x.A * p + y.A * q)})`
}

/** A dark ground, by its lightness (the dark theme's `--background` is L 0.145). */
export function isDarkGround(background: string): boolean {
  const g = parseTokenColour(background)
  return g !== null && g.L < 0.5
}

/** The same colour at `alpha` × its own alpha (a partial candle at 50 %, the crosshair at 40 %). */
export function withAlpha(rgba: string, alpha: number): string {
  const m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(rgba)
  if (!m) return rgba
  const a = (m[4] === undefined ? 1 : parseFloat(m[4])) * alpha
  return `rgba(${m[1]},${m[2]},${m[3]},${+a.toPrecision(4)})`
}

/** Every token the chart reads, from the element's computed style. */
export function resolveTokens(el: Element): Theme {
  const cs = getComputedStyle(el)
  const raw = (name: string) => cs.getPropertyValue(name)
  const read = (name: string) => oklchToRgba(raw(name))
  const foreground = read('--foreground')
  const dark = isDarkGround(raw('--background'))
  const body = (name: '--up' | '--down') => (dark ? oklchToRgba(mixOklch(raw(name), raw('--background'), 0.8)) : read(name))
  const identity = Object.fromEntries(INSTRUMENT_KIND.map((k) => [k, read(`--identity-${k}`)])) as Record<InstrumentKind, string>
  return {
    background: read('--background'),
    foreground,
    muted: read('--muted'),
    mutedForeground: read('--muted-foreground'),
    border: read('--border'),
    signal: read('--signal'),
    up: read('--up'),
    down: read('--down'),
    flat: read('--flat'),
    candleUp: body('--up'),
    candleDown: body('--down'),
    identity,
    crosshair: withAlpha(foreground, 0.4),
    mono: cs.getPropertyValue('--font-mono').trim() || 'ui-monospace, monospace',
    sans: cs.getPropertyValue('--font-sans').trim() || 'system-ui, sans-serif',
  }
}

/** What decides whether the resolved theme is stale: the stamp on <html> and the system scheme. */
export function themeKey(): string {
  const stamp = document.documentElement.getAttribute('data-theme') ?? ''
  const dark = typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches
  return `${stamp}|${dark ? 'dark' : 'light'}`
}

/** Calls `onChange` when the theme may have changed: `data-theme` on <html>, or the system
 *  scheme. Returns the unsubscribe. */
export function watchTheme(onChange: () => void): () => void {
  const mo = new MutationObserver(onChange)
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null
  mq?.addEventListener('change', onChange)
  return () => {
    mo.disconnect()
    mq?.removeEventListener('change', onChange)
  }
}
