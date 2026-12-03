/* The one colour rule axe can fail us on: small text must reach 4.5:1 against the surface
   it sits on (WCAG 2.2 AA 1.4.3).

   REWRITTEN 19 Sep 2026. app/tokens.css is deleted and the palette is shadcn's stock
   `neutral` base, light and dark, in app/globals.css (founder decision). This test does not
   choose those values and cannot: its whole job is to MEASURE what shadcn ships and what we
   added, so the two rules below have a stated reason instead of a habit — and so that a
   future retune cannot quietly make the product less readable than it is today.

   The one colour here that is not shadcn's is `--signal`: amber, meaning
   `sourceKind === 'transacted'` and nothing else (ADR-07). It is ours, so it is the one we
   are obliged to have measured rather than eyeballed. It clears 4.5:1 on every surface in
   every palette — 5.15:1 at its worst, muted text on a muted surface in light.

   The two stock pairs that do NOT clear are named and pinned below rather than rounded up.
   They are shadcn's, we took the theme as shipped, and pretending otherwise in a test would
   be the tautology ui-rules §8 forbids. `pnpm test:a11y` runs axe over the real pages and is
   what catches an actual instance.

   WIDENED 22 Sep 2026 (ADR-0008). `--up` / `--down` / `--flat` mean direction and nothing
   else, and they are ours, so they are measured here the way `--signal` is: every ink on
   every surface in every palette, one pinned miss (`--flat` IS `--muted-foreground`, so it
   inherits that pair's 4.34), the guard that keeps `--down` from quietly becoming
   `--destructive`, and the tints components/ui/badge-delta.tsx paints behind each ink —
   composited over the page and the card, because a tint that is readable on its own is not
   the same claim as an ink that is readable on the tint.

   WIDENED 23 Sep 2026 (founder, option a; ADR-0010 §7). "Colour the state chips by group: in
   progress · needs you · done · refused." The four groups are `--state-<group>` (the chip's
   FILL) and `--state-<group>-foreground` (its INK), painted by <StateChip> alone through its
   STATE_PAINT map, which this file reads out of components/figure/state-chip.tsx. They are ours,
   so they are measured like --signal and the direction inks: AA text on their own fill, a fill
   you can see on every surface, separation from the truth colours, the identities, each other,
   the grey chip and the active accent — and plain ink on paper. Nothing is pinned as a miss.
   The impersonation strip (debt #38: the page's ink as its ground) is measured here too.

   WIDENED AGAIN 23 Sep 2026 (the chip build's re-verification #2, #3, #9, #10). The state red
   is measured where house code puts it: the stock destructive Button's label on its own tint
   (3.99:1 in light — the catalog's, pinned like the two stock pairs, never put on a further
   tint), the refusal's remedy link on the refusal's tint (foreground now), red or muted text
   inside a muted surface (never), and --destructive on paper (the print block's own step).

   WIDENED 24 Sep 2026 (debt #41 closed; the founder on the red confirm button: "do what's
   logical"). That stock destructive Button misses AA on almost every ground, in light AND in
   dark, at rest and on hover — the pins below are the reason, and house code never renders it
   (a source scan with negative controls). The confirming submit inside <ConfirmSubmit> is the
   stock `default` Button: 17.16:1 in light and 14.22:1 in dark at rest, at least 9.12:1 on
   hover on every ground. The red lives in the trigger (at least 4.5:1 on every ground a
   confirmation sits on — which is why none sits inside a muted surface), the mark and the
   words.

   CHANGED 11 Oct 2026 (Round 4 · D2, D5). `--accent-ui` is the light LOCATION fill (measured in
   "the location fill"; its 3:1 mark pairs left `pairs()`), and in progress is the grey chip, so
   three groups are painted, not four. */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { STATE_PAINT } from '@/components/figure/state-chip'
import { INSTRUMENT_KIND } from '@/domain/enums'

const ROOT = join(__dirname, '..', '..', '..')
const CSS = readFileSync(join(ROOT, 'app', 'globals.css'), 'utf8')

type Rgb = [number, number, number]

/** oklch → sRGB (CSS Color 4 §oklab, the same matrices browsers use). */
export function oklch(l: number, c: number, h: number): Rgb {
  const hr = (h * Math.PI) / 180
  const a = c * Math.cos(hr)
  const b = c * Math.sin(hr)
  const lp = l + 0.3963377774 * a + 0.2158037573 * b
  const mp = l - 0.1055613458 * a - 0.0638541728 * b
  const sp = l - 0.0894841775 * a - 1.291485548 * b
  const [L, M, S] = [lp ** 3, mp ** 3, sp ** 3]
  const lin = [
    4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
  ]
  return lin.map((x) => {
    const v = x <= 0.0031308 ? 12.92 * x : 1.055 * Math.max(x, 0) ** (1 / 2.4) - 0.055
    return Math.min(1, Math.max(0, v))
  }) as Rgb
}

/** sRGB relative luminance (WCAG 2.2 §relative luminance). */
function luminance([r, g, b]: Rgb): number {
  const ch = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)
}

export function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

type Lch = { l: number; c: number; h: number }

/* THE STYLESHEET, READ AS RULES (rewritten 23 Sep 2026, ADR-0010).

   This file used to find a block by the first `indexOf` of its selector text and read to the
   next `}`. That broke the moment three palette sets shared one file: `[data-theme="dark"] {`
   is also the tail of `:root[data-palette="b"][data-theme="dark"] {`, and palette C writes
   its light selector twice (its contract block and its stock-surface block). So globals.css
   is parsed once into rules — each with its EXACT selector text and the @media it sits in —
   and a block is every rule with that selector in that media context, merged in source order
   (a later declaration wins, as it does in the browser). Comments are blanked first. */
type Rule = { media: string; selector: string; body: string }

function parseRules(css: string): Rule[] {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const out: Rule[] = []
  const stack: { prelude: string; body: string }[] = []
  let buf = ''
  for (const ch of src) {
    if (ch === '{') {
      stack.push({ prelude: buf.trim().replace(/\s+/g, ' '), body: '' })
      buf = ''
    } else if (ch === '}') {
      const frame = stack.pop()
      if (!frame) throw new Error('tests/unit/lib/contrast: unbalanced } in app/globals.css')
      frame.body += buf
      buf = ''
      const media = stack.filter((f) => f.prelude.startsWith('@media')).map((f) => f.prelude).join(' ')
      out.push({ media, selector: frame.prelude, body: frame.body })
    } else if (ch === ';') {
      if (stack.length) stack[stack.length - 1].body += buf + ';'
      buf = ''
    } else {
      buf += ch
    }
  }
  return out
}

const RULES = parseRules(CSS)
const norm = (sel: string) => sel.trim().replace(/\s+/g, ' ')

/** Every `--name: oklch(l c h)` in the rules with exactly this selector inside exactly this
 *  @media ('' for none), merged in source order, AS WRITTEN — the lightness and hue the guards
 *  below need, which the sRGB conversion throws away. `_` is in the name class: the identity
 *  tokens are `--identity-<enum code>`, and the enum codes carry underscores. */
function rawPalette(selector: string, media = ''): Record<string, Lch> {
  const hits = RULES.filter((r) => r.selector === norm(selector) && r.media === media)
  if (!hits.length) throw new Error(`tests/unit/lib/contrast: app/globals.css has no rule ${JSON.stringify(selector)} in ${JSON.stringify(media || 'no @media')}`)
  const out: Record<string, Lch> = {}
  for (const r of hits) {
    for (const m of r.body.matchAll(/--([a-z0-9_-]+):\s*oklch\(([\d.]+)\s+([\d.]+)\s+([\d.]+)\)/g)) {
      out[m[1]] = { l: Number(m[2]), c: Number(m[3]), h: Number(m[4]) }
    }
  }
  return out
}

const toRgb = (raw: Record<string, Lch>): Record<string, Rgb> => Object.fromEntries(Object.entries(raw).map(([k, { l, c, h }]) => [k, oklch(l, c, h)]))

/** The same block converted to sRGB, which is what a contrast ratio is taken on. */
function palette(selector: string, media = ''): Record<string, Rgb> {
  return toRgb(rawPalette(selector, media))
}

const DARK_MEDIA = '@media (prefers-color-scheme: dark)'
const PRINT_MEDIA = '@media print'
const LIGHT_SEL = ':root'
const DARK_SEL = '[data-theme="dark"]'
/** `system` under an operating system that asked for dark: the third copy, duplicated rather
 *  than aliased (globals.css says why), so it is the copy most likely to drift. */
const SYSTEM_DARK_SEL = ':root:not([data-theme="light"]):not([data-theme="dark"])'
const PRINT_SEL = ':root, :root[data-theme="dark"], :root[data-theme="light"], :root:not([data-theme="light"]):not([data-theme="dark"])'
/** [selector, media] for each of the four default blocks. */
const BLOCKS: [string, string][] = [
  [LIGHT_SEL, ''],
  [DARK_SEL, ''],
  [SYSTEM_DARK_SEL, DARK_MEDIA],
  [PRINT_SEL, PRINT_MEDIA],
]

const LIGHT = palette(LIGHT_SEL)
const DARK = palette(DARK_SEL)
const PRINT = palette(PRINT_SEL, PRINT_MEDIA)
const PALETTES = [
  ['light', LIGHT],
  ['dark', DARK],
  ['print', PRINT],
] as const

/** The surfaces a text colour is drawn on. */
const SURFACES = ['background', 'card', 'muted'] as const

/* shadcn's stock neutral, measured. Both are muted text on a muted surface in the LIGHT
   palette, both are shadcn's own values, and both are pinned to two decimals: a retune that
   makes either worse fails this file instead of shipping. */
const STOCK_EXCEPTIONS: [keyof typeof LIGHT, keyof typeof LIGHT, number][] = [
  ['muted-foreground', 'muted', 4.34],
  ['destructive', 'muted', 4.37],
]

describe('theme contrast (WCAG AA, small text)', () => {
  it('reads all three palettes out of app/globals.css', () => {
    for (const [name, p] of PALETTES) {
      expect(Object.keys(p), `${name}`).toEqual(
        expect.arrayContaining(['background', 'foreground', 'muted-foreground', 'signal', 'up', 'down', 'flat', 'destructive']),
      )
    }
  })

  it('--foreground carries text on every surface, in every palette', () => {
    for (const [name, p] of PALETTES) {
      for (const surface of SURFACES) {
        if (!p[surface]) continue
        expect(contrast(p.foreground, p[surface]), `${name}: --foreground on --${surface}`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('--signal — the one colour that is ours — clears AA on every surface in every palette', () => {
    /* It is the amber of ADR-07 and it carries a word ("TRANSACTED") and a glyph, so it is
       text and is held to the text threshold. Two values, light and dark, because one
       cannot clear 4.5:1 against both a white and a near-black ground. */
    for (const [name, p] of PALETTES) {
      for (const surface of SURFACES) {
        if (!p[surface]) continue
        expect(contrast(p.signal, p[surface]), `${name}: --signal on --${surface}`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('--muted-foreground clears AA on the page and on a card, in every palette', () => {
    for (const [name, p] of PALETTES) {
      for (const surface of ['background', 'card'] as const) {
        if (!p[surface]) continue
        expect(contrast(p['muted-foreground'], p[surface]), `${name}: --muted-foreground on --${surface}`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('names the two stock pairs that do not clear, at the value they actually measure', () => {
    /* Not a complaint and not a waiver. This is the rule these numbers justify: in the
       LIGHT palette, muted text and destructive text do not go on a muted surface. Keeping
       the measurement here means a future palette cannot make it worse without saying so. */
    for (const [ink, surface, measured] of STOCK_EXCEPTIONS) {
      const now = contrast(LIGHT[ink], LIGHT[surface])
      expect(now, `light: --${ink} on --${surface} was ${measured}:1`).toBeCloseTo(measured, 2)
      expect(now, 'still below AA — the rule above is why this pair is not used for text').toBeLessThan(4.5)
    }
  })
})

/* ---- direction (ADR-0008, 22 Sep 2026) ------------------------------------------------ */

const DIRECTIONS = ['up', 'down', 'flat'] as const

/* `--flat` is `--muted-foreground` written out, so it inherits that stock pair's miss on
   `--muted` in light. Pinned at the value this file's own maths measures, like
   STOCK_EXCEPTIONS: the rule it justifies is that a flat delta is never drawn on a muted
   surface — which is why badge-delta's neutral arm paints no surface at all. */
const DIRECTION_EXCEPTIONS: [palette: 'light', ink: (typeof DIRECTIONS)[number], surface: (typeof SURFACES)[number], measured: number][] = [
  ['light', 'flat', 'muted', 4.34],
]

/** `color-mix(in srgb, INK p%, transparent)` is INK at alpha p (CSS Color 5: premultiplied,
 *  and transparent contributes nothing), and a browser composites alpha over the surface
 *  per sRGB channel, gamma-encoded. So the tint a reader sees is this. */
function tintOver(ink: Rgb, surface: Rgb, pct: number): Rgb {
  const a = pct / 100
  return ink.map((v, i) => a * v + (1 - a) * surface[i]) as Rgb
}

describe('direction inks (ADR-0008)', () => {
  it('--up, --down and --flat clear AA on every surface in every palette, except the one pinned pair', () => {
    for (const [name, p] of PALETTES) {
      for (const ink of DIRECTIONS) {
        for (const surface of SURFACES) {
          if (DIRECTION_EXCEPTIONS.some(([pn, i, s]) => pn === name && i === ink && s === surface)) continue
          expect(contrast(p[ink], p[surface]), `${name}: --${ink} on --${surface}`).toBeGreaterThanOrEqual(4.5)
        }
      }
    }
  })

  it('names the direction pair that does not clear, at the value it actually measures', () => {
    for (const [, ink, surface, measured] of DIRECTION_EXCEPTIONS) {
      const now = contrast(LIGHT[ink], LIGHT[surface])
      expect(now, `light: --${ink} on --${surface} was ${measured}:1`).toBeCloseTo(measured, 2)
      expect(now, 'still below AA — the reason no flat delta sits on a muted surface').toBeLessThan(4.5)
    }
  })

  it('--flat is --muted-foreground, byte for byte, in every palette', () => {
    /* On purpose (plan §3.1): flat is "no movement", the quietest ink the theme has. It also
       means `--flat` cannot be told apart by colour in the rendered page, so the e2e gate
       probes it by attribute; this is the half of that claim a unit test can hold. */
    for (const [sel, media] of BLOCKS) {
      const raw = rawPalette(sel, media)
      expect(raw.flat, sel).toEqual(raw['muted-foreground'])
    }
  })

  it('the system-dark copy carries the same direction triples as the stamped dark copy', () => {
    const stamped = rawPalette(DARK_SEL)
    const system = rawPalette(SYSTEM_DARK_SEL, DARK_MEDIA)
    for (const ink of DIRECTIONS) expect(system[ink], `--${ink}`).toEqual(stamped[ink])
  })

  it('--down is not --destructive: a direction is not a state', () => {
    /* Same family of hue, deliberately different ink. If the two ever converge, a falling
       number and a refused action become the same claim on screen. The print block has its
       own --destructive since 23 Sep 2026 (re-verification #9), so it is compared too. */
    for (const [sel, media] of BLOCKS) {
      const raw = rawPalette(sel, media)
      expect(raw.down, `${sel}: --down`).toBeDefined()
      expect(raw.destructive, `${sel}: --destructive`).toBeDefined()
      expect(raw.down, `${sel}: --down must not be the --destructive triple`).not.toEqual(raw.destructive)
      expect(Math.abs(raw.down.l - raw.destructive.l), `${sel}: |ΔL| between --down and --destructive`).toBeGreaterThanOrEqual(0.02)
    }
  })

  it('up is green and signal is amber, in every palette', () => {
    /* Green-for-up is the convention a market reader brings (TradingView, Binance); amber is
       ADR-07's transacted. The hue windows keep a retune from sliding --up toward the amber
       or --signal toward the green, which is the one confusion this palette cannot afford. */
    for (const [sel, media] of BLOCKS) {
      const raw = rawPalette(sel, media)
      expect(raw.up.h, `${sel}: hue(--up)`).toBeGreaterThanOrEqual(130)
      expect(raw.up.h, `${sel}: hue(--up)`).toBeLessThanOrEqual(170)
      expect(raw.signal.h, `${sel}: hue(--signal)`).toBeGreaterThanOrEqual(70)
      expect(raw.signal.h, `${sel}: hue(--signal)`).toBeLessThanOrEqual(80)
    }
  })
})

/* THE BADGE. components/ui/badge-delta.tsx is a catalog component with one recorded edit
   (docs/ui-rules.md §5): its compound variants paint the direction inks, and the `solid` and
   `solidOutline` arms put a `color-mix` tint of the same ink behind the text. The ink is AA on
   the page; the question is whether it is still AA on its own tint. <StatTile> puts the badge
   in a CardFooter on `bg-background`, and a badge dropped into a card sits on `--card`, so
   both are measured.

   The tints are READ OUT OF THE FILE, not restated here — a percentage copied into a test is
   a second place for the value to live, and the first place is the one that ships. */
const BADGE = readFileSync(join(ROOT, 'components', 'ui', 'badge-delta.tsx'), 'utf8')
const COMPOUNDS = [...BADGE.matchAll(/\{\s*deltaType:\s*'(increase|decrease|neutral)',\s*variant:\s*'(\w+)',\s*className:\s*'([^']*)'/g)].map((m) => ({
  deltaType: m[1] as 'increase' | 'decrease' | 'neutral',
  variant: m[2],
  className: m[3],
}))
const INK_OF = { increase: 'up', decrease: 'down', neutral: 'flat' } as const

describe('components/ui/badge-delta.tsx keeps every direction ink at AA on its own tint', () => {
  it('reads all nine compound variants', () => {
    // three directions × outline / solid / solidOutline — a regex that matches nothing passes everything below
    expect(COMPOUNDS).toHaveLength(9)
  })

  it('paints each direction in its own ink, and a tint only in that same ink', () => {
    for (const { deltaType, variant, className } of COMPOUNDS) {
      const ink = INK_OF[deltaType]
      expect(className, `${deltaType}/${variant}`).toMatch(new RegExp(`(?:^|\\s)text-${ink}(?:\\s|$)`))
      const bgs = className.split(/\s+/).filter((c) => c.startsWith('bg-'))
      for (const bg of bgs) expect(bg, `${deltaType}/${variant}: a tint is the ink's own`).toMatch(new RegExp(`^bg-\\[color-mix\\(in_srgb,var\\(--${ink}\\)_\\d+%,transparent\\)\\]$`))
    }
  })

  it('neutral paints no surface: --flat on any tint of itself misses AA in light', () => {
    /* Measured, not assumed: even a 6% tint of --flat over white takes it from 4.73 to 4.40.
       So neutral is ink on whatever the badge sits on, which is AA (the case above). */
    for (const { variant, className } of COMPOUNDS.filter((c) => c.deltaType === 'neutral')) {
      expect(className.split(/\s+/).filter((c) => c.startsWith('bg-')), `neutral/${variant}`).toEqual([])
    }
    expect(contrast(LIGHT.flat, tintOver(LIGHT.flat, LIGHT.background, 6)), 'light: --flat on a 6% tint of itself').toBeLessThan(4.5)
  })

  it('every tint, composited over --background and over --card, leaves its ink at AA in every palette', () => {
    const tints = COMPOUNDS.flatMap(({ deltaType, variant, className }) =>
      [...className.matchAll(/bg-\[color-mix\(in_srgb,var\(--(up|down|flat)\)_(\d+)%,transparent\)\]/g)].map((m) => ({
        where: `${deltaType}/${variant}`,
        ink: m[1] as (typeof DIRECTIONS)[number],
        pct: Number(m[2]),
      })),
    )
    // increase and decrease each tint in `solid` and `solidOutline`
    expect(tints.length, 'tints found in badge-delta.tsx').toBe(4)
    for (const { where, ink, pct } of tints) {
      for (const [name, p] of PALETTES) {
        for (const surface of ['background', 'card'] as const) {
          const ratio = contrast(p[ink], tintOver(p[ink], p[surface], pct))
          expect(ratio, `${name}: ${where} --${ink} on its ${pct}% tint over --${surface}`).toBeGreaterThanOrEqual(4.5)
        }
      }
    }
  })

  it('pins the tightest pair at the value it measures today', () => {
    /* Light, --up on its 10% tint over white: 4.80:1. The plan's first draft said 18%, which
       measures 4.26 for up and 4.32 for down — both below AA — so the tint was cut to the
       strength that clears with margin. The third line is the tightest dark pair, --down on
       its tint over a card. A stronger tint has to move these numbers on purpose. */
    expect(contrast(LIGHT.up, tintOver(LIGHT.up, LIGHT.background, 10))).toBeCloseTo(4.8, 2)
    expect(contrast(LIGHT.down, tintOver(LIGHT.down, LIGHT.background, 10))).toBeCloseTo(4.96, 2)
    expect(contrast(DARK.down, tintOver(DARK.down, DARK.card, 10))).toBeCloseTo(5.85, 2)
  })
})

/* ---- surfaces, accent and identity (ADR-0010, proposed, 23 Sep 2026) -------------------

   ONE set since 23 Sep 2026: direction "a", carried by the stock scopes above. Directions B
   and C were removed that day — both put a chromatic accent on container edges (current
   chip, tab underline, row rail), which the founder rejected outright ("these colorful things
   around those things are AI-slope, dont use them anymore never"). Since 24 Sep 2026 the
   accent is a fill — the selected chip, tab and card code — never a rail, underline or ring.
   The machinery below still reads the set generically; it is measured in light, dark,
   system-dark and print.

   How a set resolves is the CASCADE, reproduced rather than assumed:
     light   :root (0-1-0)  <  :root[data-palette=x] (0-2-0)
     dark    …  <  [data-theme=dark] (0-1-0)  <  palette light (0-2-0)  <  palette dark (0-3-0)
     system  …  <  palette light (0-2-0)  <  stock system (0-3-0)  <  palette system (0-4-0)
     print   the screen dark set  <  base print  <  palette print
   So a palette's LIGHT block also applies under a dark stamp, and anything its dark blocks do
   not restate leaks into dark — which the structural cases below forbid.

   What is measured:
     TEXT, 4.5:1 — every ink that sets words (foreground, muted, the truth inks) on every new
       surface, and the accent's label on the accent (a primary CTA).
     UI MARKS, 3:1 (WCAG 1.4.11) — each identity on the surfaces an identity mark is drawn on
       (panel, band, raised). The accent left this list in Round 4 (D2, 11 Oct 2026): it is the
       light LOCATION fill now, and what tells a reader where they are is `aria-current`, the
       weight and the ink as well as the fill — measured below in "the location fill".
     SEPARATION — no identity sits near --signal, --up or --down (OKLab ΔE×100, normal vision
       and the worse of protan/deutan, Machado 2009 at full severity, on the 8-bit colour the
       browser paints — the dataviz skill's validate_palette.js maths), and neighbours in the
       fixed enum order stay apart.

   The pairs a set FAILS are listed in SET_EXCEPTIONS with the value they measure: a number
   that moves fails this file, and a pair that starts passing is reported so the entry goes.
   Nothing is skipped silently. */

const SETS = ['a'] as const
type SetName = (typeof SETS)[number]
const MODES = ['light', 'dark', 'system', 'print'] as const
type Mode = (typeof MODES)[number]

/** The validated order is the enum's (components/app/identity.tsx `IDENTITY_ORDER`). */
const IDENTITIES = INSTRUMENT_KIND.map((k) => `identity-${k}`)

/** The state groups (ADR-0010 §7), READ OUT OF THE CHIP — the map that ships, not a copy of it:
 *  each `group: { backgroundColor: 'var(--state-…)', color: 'var(--state-…-foreground)' }` in
 *  STATE_PAINT. A regex that matched nothing would pass every case below, which is why the
 *  first state case pins what it found. */
const CHIP = readFileSync(join(ROOT, 'components', 'figure', 'state-chip.tsx'), 'utf8')
const PAINT = [...CHIP.matchAll(/(\w+):\s*\{\s*backgroundColor:\s*'var\(--(state-[a-z]+)\)',\s*color:\s*'var\(--(state-[a-z]+-foreground)\)'\s*\}/g)].map((m) => ({
  group: m[1],
  fill: m[2],
  ink: m[3],
}))
const STATE_TOKENS = PAINT.flatMap((p) => [p.fill, p.ink])

const NEW_TOKENS = ['surface-plane', 'surface-panel', 'surface-band', 'surface-raised', 'panel-ring', 'accent-ui', 'accent-ui-foreground', 'accent-ui-soft', ...IDENTITIES, ...STATE_TOKENS]

/** The raw blocks one palette writes, by scope. */
function paletteBlocks() {
  return {
    light: rawPalette(LIGHT_SEL),
    dark: rawPalette(DARK_SEL),
    system: rawPalette(SYSTEM_DARK_SEL, DARK_MEDIA),
    print: rawPalette(PRINT_SEL, PRINT_MEDIA),
  }
}

const A = paletteBlocks()
/** What a reader's browser resolves, per set and mode (the cascade above). */
function resolved(_x: SetName, mode: Mode): Record<string, Lch> {
  switch (mode) {
    case 'light':
      return { ...A.light }
    case 'dark':
      return { ...A.light, ...A.dark }
    case 'system':
      return { ...A.light, ...A.system }
    case 'print':
      return { ...A.light, ...A.dark, ...A.print }
  }
}
const RESOLVED = Object.fromEntries(SETS.map((x) => [x, Object.fromEntries(MODES.map((m) => [m, toRgb(resolved(x, m))]))])) as Record<SetName, Record<Mode, Record<string, Rgb>>>

const TEXT_INKS = ['foreground', 'muted-foreground', 'signal', 'up', 'down', 'flat'] as const
const NEW_SURFACES = ['surface-plane', 'surface-panel', 'surface-band', 'surface-raised', 'accent-ui-soft'] as const
const MARK_SURFACES = ['surface-panel', 'surface-band', 'surface-raised'] as const

type PairKind = 'text' | 'mark'
/** Every pair the product draws with the new tokens, with its WCAG floor. */
function pairs(): { kind: PairKind; ink: string; surface: string; floor: number }[] {
  const out: { kind: PairKind; ink: string; surface: string; floor: number }[] = []
  for (const ink of TEXT_INKS) for (const surface of NEW_SURFACES) out.push({ kind: 'text', ink, surface, floor: 4.5 })
  out.push({ kind: 'text', ink: 'accent-ui-foreground', surface: 'accent-ui', floor: 4.5 })
  for (const ink of IDENTITIES) for (const surface of MARK_SURFACES) out.push({ kind: 'mark', ink, surface, floor: 3 })
  return out
}
const PAIRS = pairs()

/* THE PAIRS A SET DOES NOT CLEAR, at the value this file's maths measures (two decimals).
   `system` is not listed: the cases below prove it resolves identically to `dark`. Each line
   is a finding for the founder's pick, not a waiver — ADR-0010 carries the same list. */
const SET_EXCEPTIONS: [set: SetName, mode: Exclude<Mode, 'system'>, ink: string, surface: string, measured: number][] = [
  /* A · dark — iris and rose are the two deep dark identities; on the raised step (a hovered
     card or row) they fall under 3:1. Every mark is a dot beside its provider's name, so the
     name — not the hue — carries the identity there. */
  ['a', 'dark', 'identity-azure_ptu', 'surface-raised', 2.78],
  ['a', 'dark', 'identity-anthropic_pt', 'surface-raised', 2.78],
]
const isException = (x: SetName, mode: Mode, ink: string, surface: string) =>
  SET_EXCEPTIONS.some(([s, m, i, f]) => s === x && (m === mode || (mode === 'system' && m === 'dark')) && i === ink && f === surface)

describe('palette sets (ADR-0010): every token is defined, and nothing leaks between scopes', () => {
  it('each set resolves every new token in every mode', () => {
    for (const x of SETS) for (const mode of MODES) expect(Object.keys(RESOLVED[x][mode]), `${x}/${mode}`).toEqual(expect.arrayContaining(NEW_TOKENS))
  })

  it('each set writes every new token in each of its own blocks (light, dark, system, print)', () => {
    for (const x of SETS) {
      const b = paletteBlocks()
      for (const scope of ['light', 'dark', 'system', 'print'] as const) {
        expect(Object.keys(b[scope]), `${x}: ${scope} block`).toEqual(expect.arrayContaining(NEW_TOKENS))
      }
    }
  })


  it('there is one palette: no alternative [data-palette] block exists (B and C, removed 23 Sep 2026)', () => {
    expect(CSS).not.toMatch(/\[data-palette=/)
  })

  it('system-dark is the stamped dark, token for token, in every set', () => {
    for (const x of SETS) expect(resolved(x, 'system'), x).toEqual(resolved(x, 'dark'))
  })


})

describe('palette sets (ADR-0010): text and marks on the new surfaces', () => {
  for (const x of SETS) {
    for (const mode of MODES) {
      it(`${x} · ${mode}: text ≥ 4.5:1 and marks ≥ 3:1, except the pinned pairs`, () => {
        const p = RESOLVED[x][mode]
        for (const { kind, ink, surface, floor } of PAIRS) {
          if (isException(x, mode, ink, surface)) continue
          expect(contrast(p[ink], p[surface]), `${x}/${mode}: ${kind} --${ink} on --${surface}`).toBeGreaterThanOrEqual(floor)
        }
      })
    }
  }

  it('names every pair a set does not clear, at the value it measures', () => {
    for (const [x, mode, ink, surface, measured] of SET_EXCEPTIONS) {
      const pair = PAIRS.find((q) => q.ink === ink && q.surface === surface)
      expect(pair, `${x}/${mode}: --${ink} on --${surface} is a measured pair`).toBeDefined()
      const now = contrast(RESOLVED[x][mode][ink], RESOLVED[x][mode][surface])
      expect(now, `${x}/${mode}: --${ink} on --${surface} was ${measured}:1`).toBeCloseTo(measured, 2)
      expect(now, `${x}/${mode}: --${ink} on --${surface} now clears — remove it from SET_EXCEPTIONS and ADR-0010`).toBeLessThan(pair!.floor)
    }
  })

  it('the panel ring is a visible hairline: ≥ 1.3:1 against the panel it closes, on screen and on paper', () => {
    /* Not a WCAG floor — the ring is not what identifies a control — but the reason the ring
       exists: "the four regions read as four objects" (plan §9.1). Against the PLANE it is
       not required: set B separates panel from plane by the surface step itself (1.12:1),
       and its ring on the plane is 1.21. */
    for (const x of SETS) {
      for (const mode of ['light', 'dark', 'print'] as const) {
        const p = RESOLVED[x][mode]
        expect(contrast(p['panel-ring'], p['surface-panel']), `${x}/${mode}: ring on panel`).toBeGreaterThanOrEqual(1.3)
      }
    }
  })
})

/* OKLab ΔE×100 on the 8-bit colour a browser paints, and the same under simulated protanopia
   and deuteranopia (Machado, Oliveira & Fernandes 2009, severity 1.0) — the maths of the
   dataviz skill's validate_palette.js, so a number here is the number the designers
   validated against. */
const srgbLin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const quantise = (rgb: Rgb) => rgb.map((v) => Math.round(v * 255) / 255) as Rgb
function oklab([r, g, b]: Rgb): Rgb {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}
const MACHADO = {
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
} as const
function linOf(rgb: Rgb, cvd?: keyof typeof MACHADO): Rgb {
  const lin = quantise(rgb).map(srgbLin) as Rgb
  if (!cvd) return lin
  const M = MACHADO[cvd]
  return M.map((row) => Math.min(1, Math.max(0, row[0] * lin[0] + row[1] * lin[1] + row[2] * lin[2]))) as Rgb
}
export function deltaE(a: Rgb, b: Rgb, cvd?: keyof typeof MACHADO): number {
  const [p, q] = [oklab(linOf(a, cvd)), oklab(linOf(b, cvd))]
  return 100 * Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
}
const cvdDeltaE = (a: Rgb, b: Rgb) => Math.min(deltaE(a, b, 'protan'), deltaE(a, b, 'deutan'))

/** The contract's floors (plan §9.1, v4.2 contract §B): normal vision ≥ 15, CVD ≥ 8. */
const NORMAL_FLOOR = 15
const CVD_FLOOR = 8
const TRUTHS = ['signal', 'up', 'down'] as const

/* The separations a set does not clear, at the value measured (one decimal). Same rule as
   SET_EXCEPTIONS: a finding for the pick, pinned so it cannot silently get worse. */
const SEPARATION_EXCEPTIONS: [set: SetName, mode: 'light' | 'dark' | 'print', a: string, b: string, vision: 'normal' | 'cvd', measured: number][] = [
]
const isSepException = (x: SetName, mode: string, a: string, b: string, vision: 'normal' | 'cvd') =>
  SEPARATION_EXCEPTIONS.some(([s, m, p, q, v]) => s === x && m === mode && p === a && q === b && v === vision)

describe('palette sets (ADR-0010): identity never reads as a truth colour, and neighbours stay apart', () => {
  for (const x of SETS) {
    for (const mode of ['light', 'dark', 'print'] as const) {
      it(`${x} · ${mode}: every identity, and the accent, are ≥ ${NORMAL_FLOOR} (normal) and ≥ ${CVD_FLOOR} (protan/deutan) from --signal, --up and --down`, () => {
        const p = RESOLVED[x][mode]
        for (const ink of [...IDENTITIES, 'accent-ui']) {
          for (const truth of TRUTHS) {
            if (!isSepException(x, mode, ink, truth, 'normal')) expect(deltaE(p[ink], p[truth]), `${x}/${mode}: ΔE --${ink} vs --${truth}`).toBeGreaterThanOrEqual(NORMAL_FLOOR)
            if (!isSepException(x, mode, ink, truth, 'cvd')) expect(cvdDeltaE(p[ink], p[truth]), `${x}/${mode}: CVD ΔE --${ink} vs --${truth}`).toBeGreaterThanOrEqual(CVD_FLOOR)
          }
        }
      })

      it(`${x} · ${mode}: neighbours in the fixed enum order are ≥ ${NORMAL_FLOOR} apart (normal) and ≥ ${CVD_FLOOR} (protan/deutan)`, () => {
        const p = RESOLVED[x][mode]
        for (let k = 1; k < IDENTITIES.length; k++) {
          const [a, b] = [IDENTITIES[k - 1], IDENTITIES[k]]
          if (!isSepException(x, mode, a, b, 'normal')) expect(deltaE(p[a], p[b]), `${x}/${mode}: ΔE --${a} vs --${b}`).toBeGreaterThanOrEqual(NORMAL_FLOOR)
          if (!isSepException(x, mode, a, b, 'cvd')) expect(cvdDeltaE(p[a], p[b]), `${x}/${mode}: CVD ΔE --${a} vs --${b}`).toBeGreaterThanOrEqual(CVD_FLOOR)
        }
      })
    }
  }

  it('names every separation a set does not clear, at the value it measures', () => {
    for (const [x, mode, a, b, vision, measured] of SEPARATION_EXCEPTIONS) {
      const p = RESOLVED[x][mode]
      const now = vision === 'normal' ? deltaE(p[a], p[b]) : cvdDeltaE(p[a], p[b])
      expect(now, `${x}/${mode}: ${vision} ΔE --${a} vs --${b} was ${measured}`).toBeCloseTo(measured, 1)
      expect(now, `${x}/${mode}: --${a} vs --${b} now clears — remove it from SEPARATION_EXCEPTIONS and ADR-0010`).toBeLessThan(vision === 'normal' ? NORMAL_FLOOR : CVD_FLOOR)
    }
  })

  it('identity hues stay out of the truth colours’ sectors: ≥ 30° of hue from --signal, --up and --down, or ≥ 0.1 of lightness away', () => {
    /* The hue partition the three designs share: the warm half is taken. Where a set puts an
       identity near a truth hue anyway (B's clay by --down, moss by --up), the lightness step
       is what buys the distance — so either condition passes, and the ΔE cases above hold
       the result. */
    const hueGap = (p: number, q: number) => {
      const d = Math.abs(p - q) % 360
      return d > 180 ? 360 - d : d
    }
    for (const x of SETS) {
      for (const mode of ['light', 'dark', 'print'] as const) {
        const raw = resolved(x, mode)
        for (const ink of IDENTITIES) {
          for (const truth of TRUTHS) {
            const far = hueGap(raw[ink].h, raw[truth].h) >= 30 || Math.abs(raw[ink].l - raw[truth].l) >= 0.1
            expect(far, `${x}/${mode}: --${ink} (h ${raw[ink].h}, L ${raw[ink].l}) vs --${truth} (h ${raw[truth].h}, L ${raw[truth].l})`).toBe(true)
          }
        }
      }
    }
  })
})

/* ---- state groups (founder, 23 Sep 2026, option a; ADR-0010 §7) -------------------------

   A group is what THIS reader should do about a state now: in progress (open, someone else
   moves), needs you (open and this viewer holds the verb — the in-progress colour, solid),
   done, refused; everything else is the stock grey `secondary` chip. One hue per group — open
   330°, done 210°, refused 33° — carried by the deep half of the chip (the ink in light, the
   fill in dark). Every number below is measured by this file's own maths; the values in
   brackets in ADR-0010 §7 are these. The floors are the ADR-0010 contract's: text 4.5:1, a
   fill ΔE ≥ 5 from what it sits on, separation ΔE ≥ 15 normal and ≥ 8 protan/deutan. */

/** The PAINTED groups. In progress draws as the grey `secondary` chip since Round 4 · D5 (11 Oct
 *  2026): STATE_PAINT.progress is undefined, like neutral, so it is measured as the grey chip. */
const GROUP_ORDER = ['action', 'done', 'refused'] as const
/** A state token that carries hue — the only ones a separation floor is meaningful for. The
 *  near-greys (light needs-you ink 0.985 0 0, dark needs-you ink C 0.02, dark refused ink
 *  C 0.027) are held by the chip-to-chip case instead. */
const CARRIER_C = 0.03
const SCREEN_MODES = ['light', 'dark'] as const
const hueGapOf = (p: number, q: number) => {
  const d = Math.abs(p - q) % 360
  return d > 180 ? 360 - d : d
}
/** min(ΔE/15, CVD/8): ≥ 1 clears both floors; the pins below are the pairs closest to 1. */
const sepRatio = (a: Rgb, b: Rgb) => Math.min(deltaE(a, b) / NORMAL_FLOOR, cvdDeltaE(a, b) / CVD_FLOOR)

/** Each group's ink on its own fill, as measured (two decimals). A retune moves these on purpose. */
const TEXT_ON_FILL: Record<(typeof GROUP_ORDER)[number], { light: number; dark: number }> = {
  action: { light: 14.32, dark: 8.16 },
  done: { light: 7.94, dark: 6.21 },
  refused: { light: 7.7, dark: 5.86 },
}

describe('state groups (ADR-0010 §7): the chip reads its paint from the stylesheet', () => {
  it('reads STATE_PAINT out of components/figure/state-chip.tsx: three painted groups, each its own fill and ink; in progress and neutral unpainted (D5)', () => {
    // Negative control: the regex found the map, and the map it found is the one that ships.
    expect(PAINT.map((p) => p.group)).toEqual([...GROUP_ORDER])
    for (const p of PAINT) {
      expect(p.fill, p.group).toBe(`state-${p.group}`)
      expect(p.ink, p.group).toBe(`state-${p.group}-foreground`)
    }
    expect(CHIP).toMatch(/\bneutral:\s*undefined\b/)
    expect(STATE_PAINT.neutral).toBeUndefined()
    expect(CHIP).toMatch(/\bprogress:\s*undefined\b/)
    expect(STATE_PAINT.progress, 'in progress is the grey chip (Round 4 · D5)').toBeUndefined()
    for (const p of PAINT) expect(STATE_PAINT[p.group as keyof typeof STATE_PAINT], p.group).toEqual({ backgroundColor: `var(--${p.fill})`, color: `var(--${p.ink})` })
    expect(STATE_TOKENS).toHaveLength(6)
  })

  it('on paper a state is its word: every state token is chroma 0 in the print block and reads on the page', () => {
    for (const t of STATE_TOKENS) {
      expect(A.print[t], `print block writes --${t}`).toBeDefined()
      expect(A.print[t].c, `print: --${t} carries no hue`).toBe(0)
    }
    const p = RESOLVED.a.print
    for (const { group, fill, ink } of PAINT) {
      expect(contrast(p[ink], p.background), `print: ${group} ink on the page`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(p[ink], p[fill]), `print: ${group} ink on its fill`).toBeGreaterThanOrEqual(4.5)
    }
    expect(contrast(p['state-refused-foreground'], p.background)).toBeCloseTo(19.79, 2)
  })

  it('the grey chip prints: the print block lists --secondary and --secondary-foreground, and under a dark stamp the ink reads', () => {
    /* The bug this fixed: the print block did not restate the grey chip's pair, so under a dark
       stamp a neutral chip printed the dark ink (0.985) on white paper — 1.04:1. */
    expect(Object.keys(A.print)).toEqual(expect.arrayContaining(['secondary', 'secondary-foreground']))
    const p = RESOLVED.a.print
    const now = contrast(p['secondary-foreground'], p.background)
    expect(now, 'print (dark stamp): --secondary-foreground on --background').toBeGreaterThanOrEqual(4.5)
    expect(now).toBeCloseTo(17.91, 2)
    const without = contrast(oklch(A.dark['secondary-foreground'].l, A.dark['secondary-foreground'].c, A.dark['secondary-foreground'].h), p.background)
    expect(without, 'without the print pair it is the dark ink on paper').toBeLessThan(1.1)
  })

  for (const mode of ['light', 'dark', 'system'] as const) {
    it(`${mode}: each group's ink on its own fill is AA text (≥ 4.5:1)`, () => {
      const p = RESOLVED.a[mode]
      for (const { group, fill, ink } of PAINT) expect(contrast(p[ink], p[fill]), `${mode}: ${group} — --${ink} on --${fill}`).toBeGreaterThanOrEqual(4.5)
    })
  }

  it('pins each group’s text contrast at the value it measures — refused is the AA fix (the old critical chip was 3.67–3.99:1)', () => {
    for (const { group, fill, ink } of PAINT) {
      const want = TEXT_ON_FILL[group as keyof typeof TEXT_ON_FILL]
      for (const mode of SCREEN_MODES) expect(contrast(RESOLVED.a[mode][ink], RESOLVED.a[mode][fill]), `${mode}: ${group}`).toBeCloseTo(want[mode], 2)
    }
    expect(contrast(RESOLVED.a.light['state-refused-foreground'], RESOLVED.a.light['state-refused'])).toBeCloseTo(7.7, 2)
    expect(contrast(RESOLVED.a.dark['state-refused-foreground'], RESOLVED.a.dark['state-refused'])).toBeCloseTo(5.86, 2)
  })

  it('every hued fill is visible (ΔE ≥ 5) on every surface a chip sits on, the selected row and the hovered row included', () => {
    for (const mode of SCREEN_MODES) {
      const p = RESOLVED.a[mode]
      const raw = resolved('a', mode)
      const grounds: [string, Rgb][] = [
        ...(['background', 'card', 'surface-plane', 'surface-panel', 'surface-band', 'surface-raised', 'muted'] as const).map((s) => [s, p[s]] as [string, Rgb]),
        ['muted/50 over card (a hovered row)', tintOver(p.muted, p.card, 50)],
      ]
      for (const { fill } of PAINT) {
        if (!(raw[fill].c > 0)) continue
        for (const [name, ground] of grounds) expect(deltaE(p[fill], ground), `${mode}: --${fill} on ${name}`).toBeGreaterThanOrEqual(5)
      }
    }
    // The smallest: light done on --muted (the selected row), 6.70.
    expect(deltaE(RESOLVED.a.light['state-done'], RESOLVED.a.light.muted)).toBeCloseTo(6.7, 1)
  })
})

describe('state groups (ADR-0010 §7): never a truth colour, an identity, another group or the accent', () => {
  for (const mode of SCREEN_MODES) {
    it(`${mode}: every hued state token is ≥ ${NORMAL_FLOOR} (normal) and ≥ ${CVD_FLOOR} (protan/deutan) from --signal, --up, --down and the six identities (and, but for refused, --destructive)`, () => {
      const p = RESOLVED.a[mode]
      const raw = resolved('a', mode)
      for (const { group, fill, ink } of PAINT) {
        for (const t of [fill, ink]) {
          if (raw[t].c < CARRIER_C) continue
          for (const other of [...TRUTHS, ...IDENTITIES, ...(group === 'refused' ? [] : ['destructive'])]) {
            expect(deltaE(p[t], p[other]), `${mode}: ΔE --${t} vs --${other}`).toBeGreaterThanOrEqual(NORMAL_FLOOR)
            expect(cvdDeltaE(p[t], p[other]), `${mode}: CVD ΔE --${t} vs --${other}`).toBeGreaterThanOrEqual(CVD_FLOOR)
          }
        }
      }
    })

    it(`${mode}: every hued state token sits out of the truth colours' sectors — ≥ 30° of hue from --signal, --up and --down, or ≥ 0.1 of lightness away`, () => {
      const raw = resolved('a', mode)
      for (const t of STATE_TOKENS) {
        if (raw[t].c < CARRIER_C) continue
        for (const truth of TRUTHS) {
          const far = hueGapOf(raw[t].h, raw[truth].h) >= 30 || Math.abs(raw[t].l - raw[truth].l) >= 0.1
          expect(far, `${mode}: --${t} (h ${raw[t].h}, L ${raw[t].l}) vs --${truth} (h ${raw[truth].h}, L ${raw[truth].l})`).toBe(true)
        }
      }
    })

    it(`${mode}: every two groups, and each group against the grey chip, are apart on fill or on ink (≥ ${NORMAL_FLOOR} / ≥ ${CVD_FLOOR})`, () => {
      const p = RESOLVED.a[mode]
      const chips: { group: string; fill: Rgb; ink: Rgb }[] = [
        ...PAINT.map(({ group, fill, ink }) => ({ group, fill: p[fill], ink: p[ink] })),
        { group: 'neutral', fill: p.secondary, ink: p['secondary-foreground'] },
      ]
      // Three painted groups and the grey chip (which in progress now wears too).
      expect(chips).toHaveLength(4)
      for (let i = 0; i < chips.length; i++) {
        for (let j = i + 1; j < chips.length; j++) {
          const [a, b] = [chips[i], chips[j]]
          const best = Math.max(sepRatio(a.fill, b.fill), sepRatio(a.ink, b.ink))
          expect(best, `${mode}: ${a.group} vs ${b.group} — max(fill, ink) of min(ΔE/15, CVD/8)`).toBeGreaterThanOrEqual(1)
        }
      }
    })

    it(`${mode}: needs you is not the active accent — --state-action is ≥ ${NORMAL_FLOOR} / ≥ ${CVD_FLOOR} from --accent-ui`, () => {
      const p = RESOLVED.a[mode]
      expect(deltaE(p['state-action'], p['accent-ui']), `${mode}: ΔE`).toBeGreaterThanOrEqual(NORMAL_FLOOR)
      expect(cvdDeltaE(p['state-action'], p['accent-ui']), `${mode}: CVD ΔE`).toBeGreaterThanOrEqual(CVD_FLOOR)
    })
  }

  it('light: the hued inks read as colour, not as body text — ΔE ≥ 15 from --foreground and --muted-foreground', () => {
    const p = RESOLVED.a.light
    for (const g of ['progress', 'done', 'refused'] as const) {
      for (const text of ['foreground', 'muted-foreground'] as const) {
        expect(deltaE(p[`state-${g}-foreground`], p[text]), `light: --state-${g}-foreground vs --${text}`).toBeGreaterThanOrEqual(NORMAL_FLOOR)
      }
    }
  })

  it('refused is neither a direction nor the stock state red: its triples are never --down or --destructive, and in light its ink is ≥ 0.1 of lightness from --down', () => {
    for (const [sel, media] of BLOCKS) {
      const raw = rawPalette(sel, media)
      for (const t of ['state-refused', 'state-refused-foreground']) {
        expect(raw[t], `${sel}: --${t}`).toBeDefined()
        expect(raw[t], `${sel}: --${t} is not the --down triple`).not.toEqual(raw.down)
        if (raw.destructive) expect(raw[t], `${sel}: --${t} is not the --destructive triple`).not.toEqual(raw.destructive)
      }
    }
    const gap = Math.abs(A.light['state-refused-foreground'].l - A.light.down.l)
    expect(gap).toBeGreaterThanOrEqual(0.1)
    expect(gap).toBeCloseTo(0.155, 3)
  })

  it('pins the tightest pairs at the value they measure (one decimal) — a retune of an identity, a truth colour, --secondary or --accent-ui fails here, not in production', () => {
    /* Every pair with min(ΔE/15, CVD/8) under 1.10. Round 4 (11 Oct 2026): in progress is the
       grey chip (D5), so its ink is no longer drawn; the needs-you FILL is the same triple (the
       open hue, 0.29 0.13 330 in light and 0.8 0.13 330 in dark), so the pairs it was pinned in
       are pinned through the needs-you fill at the same values. "Needs you vs the accent" left
       the list: the accent is the light grey location fill (D2), ΔE 64.9 from it. */
    const L = RESOLVED.a.light
    const D = RESOLVED.a.dark
    const PINS: [what: string, a: Rgb, b: Rgb, normal: number, cvd: number][] = [
      ['light: done ink vs vertex', L['state-done-foreground'], L['identity-vertex_gsu'], 19.55, 8.51],
      ['light: the needs-you fill vs vertex', L['state-action'], L['identity-vertex_gsu'], 16.34, 16.06],
      ['dark: the needs-you fill vs --down', D['state-action'], D.down, 16.43, 15.62],
      ['light: the needs-you fill vs refused ink', L['state-action'], L['state-refused-foreground'], 16.44, 15.48],
    ]
    for (const [what, a, b, normal, cvd] of PINS) {
      expect(deltaE(a, b), `${what}: ΔE`).toBeCloseTo(normal, 1)
      expect(cvdDeltaE(a, b), `${what}: CVD ΔE`).toBeCloseTo(cvd, 1)
      expect(sepRatio(a, b), `${what}: still clears`).toBeGreaterThanOrEqual(1)
    }
  })
})

/* ---- the impersonation strip (debt #38, closed 23 Sep 2026) -----------------------------

   `bg-foreground text-background`: the page's own ink turned around, no hue (not amber —
   transacted; not red — a refusal). Inside it: the sentence and a `secondary` Button. Measured
   light / dark: sentence 19.79 / 18.96, the button's label 16.42 / 14.48, its shape on the
   strip 18.15 / 14.48.

   THE FOCUS INDICATOR, AS THE CATALOG BUTTON DRAWS IT (rewritten 23 Sep 2026). The Button's
   own `outline-none` (components/ui/button.tsx) cancels the global `:focus-visible` outline in
   app/globals.css, so no outline at an offset is drawn on this button and none is measured
   here. What IS drawn on focus is `focus-visible:border-ring` + `focus-visible:ring-3
   focus-visible:ring-ring/50`:
     · a 1px border in --ring, where the border is otherwise transparent — and with the
       Button's `bg-clip-padding` a transparent border shows the strip's ground, so --ring
       against --foreground IS the contrast of the change on those pixels: 7.63 / 4.53.
       Asserted ≥ 3:1 (WCAG 1.4.11, a state of a component).
     · a 3px halo outside it, --ring at 50% composited over the strip: 2.67 / 1.93 against the
       strip. UNDER 3:1 in both themes. It is the stock shadcn halo, the Button is not edited
       (rule 16), and the 1px border above is what identifies focus; the halo is pinned as
       measured so a retune that makes it fainter still fails here instead of shipping.
     · the border's inner neighbour is the button's own fill, --secondary: 2.38 / 3.19. Also
       pinned, not rounded up — in light the ring reads against the strip, not the pill.
   House-wide Button behaviour, not the strip's: this block measures it on the one ground the
   strip introduced. Only the 1px border is claimed to clear.

   THE REFUSAL CODE IS NOT RED. When Stop does not stop, the strip prints the code
   (components/app/session-actions.tsx <StopFailed>) in the strip's ink rather than in
   `text-destructive`, because --destructive on --foreground is 4.15 / 2.77 — under the 4.5:1
   a 12px code needs. Pinned, so the reason in that file stays a measurement. */
describe('the impersonation strip (debt #38): the page ink as the ground', () => {
  /** [mode, halo on the strip, border on the button fill, --destructive on the strip] */
  const MEASURED: [mode: 'light' | 'dark' | 'system', halo: number, borderOnFill: number, destructive: number][] = [
    ['light', 2.67, 2.38, 4.15],
    ['dark', 1.93, 3.19, 2.77],
    ['system', 1.93, 3.19, 2.77],
  ]
  for (const [mode, halo, borderOnFill, destructive] of MEASURED) {
    it(`${mode}: the sentence, the Stop button's label and its shape clear on the inverted strip`, () => {
      const p = RESOLVED.a[mode]
      expect(contrast(p.background, p.foreground), `${mode}: the sentence (--background on --foreground)`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(p['secondary-foreground'], p.secondary), `${mode}: the button label (1.4.3)`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(p.secondary, p.foreground), `${mode}: the button's shape on the strip (1.4.11)`).toBeGreaterThanOrEqual(3)
    })

    it(`${mode}: the focus indicator actually drawn — the 1px --ring border clears on the strip; the 50% halo and the border on the pill are pinned as measured`, () => {
      const p = RESOLVED.a[mode]
      expect(contrast(p.ring, p.foreground), `${mode}: the 1px focus border against the strip ground it replaces (1.4.11)`).toBeGreaterThanOrEqual(3)
      const drawnHalo = tintOver(p.ring, p.foreground, 50)
      expect(contrast(drawnHalo, p.foreground), `${mode}: the ring-3 ring-ring/50 halo on the strip (measured, under 3:1)`).toBeCloseTo(halo, 2)
      expect(contrast(p.ring, p.secondary), `${mode}: the 1px focus border against the button's own fill (measured)`).toBeCloseTo(borderOnFill, 2)
    })

    it(`${mode}: --destructive on the strip is below AA, which is why the refusal code keeps the strip's ink`, () => {
      const p = RESOLVED.a[mode]
      const red = contrast(p.destructive, p.foreground)
      expect(red, `${mode}: --destructive on --foreground`).toBeCloseTo(destructive, 2)
      expect(red, `${mode}: a 12px code in --destructive would miss 1.4.3`).toBeLessThan(4.5)
    })
  }
})

/* The surfaces the a11y sweep opens signed out and during onboarding. Each is read as text
   rather than rendered: a Tailwind class is a string in the source, and a string is what a
   reviewer greps for. */
const TEXT_SURFACES = [
  'app/[locale]/(auth)/login/page.tsx',
  'app/[locale]/(auth)/signup/page.tsx',
  'app/[locale]/(auth)/waitlist/page.tsx',
  'app/[locale]/(auth)/forgot/page.tsx',
  'app/[locale]/(auth)/invite/[token]/page.tsx',
  'components/auth/auth-card.tsx',
  // W4 (B1-R): the onboarding frame and the members and roles pages are Settings › People.
  'app/[locale]/(customer)/settings/_sections/people.tsx',
  'app/[locale]/(customer)/settings/_sheets/roles.tsx',
]

describe('muted text is never drawn on a muted surface on the signed-out and settings pages', () => {
  /* The light-palette pair measured above, as a source rule. `bg-muted` and
     `text-muted-foreground` on the same element is 4.34:1 — a serious axe `color-contrast`
     violation on every page a stranger can open. */
  for (const file of TEXT_SURFACES) {
    it(file, () => {
      let src: string
      try {
        src = readFileSync(join(ROOT, file), 'utf8')
      } catch {
        return // a surface this package has not built yet is not a violation
      }
      const hits = [...src.matchAll(/class[NM]ame="[^"]*\bbg-muted\b[^"]*\btext-muted-foreground\b[^"]*"/g)].map((m) => m[0])
      expect(hits, `${file}: ${contrast(LIGHT['muted-foreground'], LIGHT.muted).toFixed(2)}:1 in light`).toEqual([])
    })
  }
})

/* ---- the state red where house code puts it (23 Sep 2026, re-verification #2 #3 #9 #10) ---- */

/** Source with block and JSX comments blanked, and a `//` comment that starts its line. A
 *  trailing `//` is left in: blanking from a `//` inside a string would hide the rest of the
 *  line, and a rule that over-reads a comment fails loudly where one that under-reads passes. */
const uncommented = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/^([ \t]*)\/\/.*$/gm, '$1')

/** Every house .ts/.tsx file: app/, components/ (but the catalog's ui/), lib/. */
function houseFiles(): string[] {
  const out: string[] = []
  const walk = (rel: string) => {
    for (const name of readdirSync(join(ROOT, rel))) {
      if (name === 'node_modules' || name === '.next') continue
      const r = `${rel}/${name}`
      if (statSync(join(ROOT, r)).isDirectory()) walk(r)
      else if (/\.tsx?$/.test(name)) out.push(r)
    }
  }
  for (const d of ['app', 'components', 'lib']) walk(d)
  return out.filter((f) => !f.startsWith('components/ui/')).sort()
}
const HOUSE = houseFiles()
const houseSource = (f: string) => uncommented(readFileSync(join(ROOT, f), 'utf8'))

/* THE STOCK DESTRUCTIVE BUTTON (#2) — measured, and the reason house code never renders it
   (debt #41, closed 24 Sep 2026). components/ui/button.tsx's `destructive` variant is
   `bg-destructive/10 text-destructive` (`/20` on hover; dark `/20` and `/30`) — red words on a
   tint of the same red. It is the catalog's and is not restyled (rule 16), so like the two
   stock pairs above it is MEASURED and pinned, not waived. Its 14px label needs 4.5:1 and
   misses on nearly every ground a control is drawn on:
     light, at rest   3.99 on the page and a card · 3.81 on the plane · 3.83 on a hovered row ·
                      3.67 on muted
     light, on hover  3.31 on the page · 3.06 on muted
     dark, at rest    clears only on the page (5.30) and a card (4.63) · 3.99 on the raised
                      step · 3.89 on muted · 4.36 on the band · 4.25 on a hovered row
     dark, on hover   4.36 on the page · 3.83 on a card
   So the rule these numbers justify is not "never on a further tint" any more but "never at
   all": the confirming submit inside <ConfirmSubmit> is the stock `default` Button (measured
   below), and the red lives in the trigger, the mark and the words. The confirmation box once
   put an 8% wash of the red under the old submit (3.49:1); it paints no ground at all. The
   percentages are read out of the catalog file, not restated. */
const BUTTON = readFileSync(join(ROOT, 'components', 'ui', 'button.tsx'), 'utf8')
const DESTRUCTIVE_VARIANT = /\bdestructive:\s*"([^"]*)"/.exec(BUTTON)?.[1] ?? ''
const pctOf = (cls: string, re: RegExp) => Number(re.exec(cls)?.[1] ?? NaN)
const BUTTON_TINT = {
  light: pctOf(DESTRUCTIVE_VARIANT, /(?:^|\s)bg-destructive\/(\d+)(?=\s|$)/),
  lightHover: pctOf(DESTRUCTIVE_VARIANT, /(?:^|\s)hover:bg-destructive\/(\d+)(?=\s|$)/),
  dark: pctOf(DESTRUCTIVE_VARIANT, /(?:^|\s)dark:bg-destructive\/(\d+)(?=\s|$)/),
  darkHover: pctOf(DESTRUCTIVE_VARIANT, /(?:^|\s)dark:hover:bg-destructive\/(\d+)(?=\s|$)/),
}

/** The grounds a control is drawn on: the page, a card, the workspace plane, a panel, the band,
 *  the raised step (a hovered card), muted, and a hovered table row (muted at 50% over a card). */
const GROUNDS = ['background', 'card', 'surface-plane', 'surface-panel', 'surface-band', 'surface-raised', 'muted', 'hovered row'] as const
type Ground = (typeof GROUNDS)[number]
const groundOf = (p: Record<string, Rgb>, g: Ground): Rgb => (g === 'hovered row' ? tintOver(p.muted, p.card, 50) : p[g])

describe('the stock destructive Button (components/ui/button.tsx, rule 16): measured and pinned — the reason house code never renders it', () => {
  const stock = (p: Record<string, Rgb>, g: Ground, pct: number) => contrast(p.destructive, tintOver(p.destructive, groundOf(p, g), pct))

  it('reads the variant out of the catalog file: red ink on a 10% tint of itself (20% on hover), 20% in dark (30% on hover)', () => {
    // Negative control: a regex that found nothing would measure NaN below.
    expect(DESTRUCTIVE_VARIANT).toMatch(/(?:^|\s)text-destructive(?:\s|$)/)
    expect(BUTTON_TINT).toEqual({ light: 10, lightHover: 20, dark: 20, darkHover: 30 })
  })

  it('light, at rest: 3.99 on the page and a card, 3.81 on the plane, 3.83 on a hovered row, 3.67 on muted — under AA on every ground', () => {
    const L = RESOLVED.a.light
    const want: Partial<Record<Ground, number>> = { background: 3.99, card: 3.99, 'surface-plane': 3.81, 'hovered row': 3.83, muted: 3.67 }
    for (const [g, v] of Object.entries(want) as [Ground, number][]) expect(stock(L, g, BUTTON_TINT.light), `light: the stock label over --${g}`).toBeCloseTo(v, 2)
    for (const g of GROUNDS) expect(stock(L, g, BUTTON_TINT.light), `light: the stock label over ${g}`).toBeLessThan(4.5)
  })

  it('light, on hover: 3.31 on the page, 3.06 on muted', () => {
    const L = RESOLVED.a.light
    expect(stock(L, 'background', BUTTON_TINT.lightHover)).toBeCloseTo(3.31, 2)
    expect(stock(L, 'muted', BUTTON_TINT.lightHover)).toBeCloseTo(3.06, 2)
    for (const g of GROUNDS) expect(stock(L, g, BUTTON_TINT.lightHover), `light hover: the stock label over ${g}`).toBeLessThan(4.5)
  })

  for (const mode of ['dark', 'system'] as const) {
    it(`${mode}, at rest: 5.30 on the page and 4.63 on a card, but 3.99 on the raised step, 3.89 on muted, 4.36 on the band, 4.25 on a hovered row`, () => {
      const D = RESOLVED.a[mode]
      expect(stock(D, 'background', BUTTON_TINT.dark)).toBeCloseTo(5.3, 2)
      expect(stock(D, 'card', BUTTON_TINT.dark)).toBeCloseTo(4.63, 2)
      const misses: Partial<Record<Ground, number>> = { 'surface-raised': 3.99, muted: 3.89, 'surface-band': 4.36, 'hovered row': 4.25 }
      for (const [g, v] of Object.entries(misses) as [Ground, number][]) {
        expect(stock(D, g, BUTTON_TINT.dark), `${mode}: the stock label over ${g}`).toBeCloseTo(v, 2)
        expect(stock(D, g, BUTTON_TINT.dark), `${mode}: the stock label over ${g} is under AA`).toBeLessThan(4.5)
      }
    })

    it(`${mode}, on hover: 4.36 on the page, 3.83 on a card — under AA on every ground`, () => {
      const D = RESOLVED.a[mode]
      expect(stock(D, 'background', BUTTON_TINT.darkHover)).toBeCloseTo(4.36, 2)
      expect(stock(D, 'card', BUTTON_TINT.darkHover)).toBeCloseTo(3.83, 2)
      for (const g of GROUNDS) expect(stock(D, g, BUTTON_TINT.darkHover), `${mode} hover: the stock label over ${g}`).toBeLessThan(4.5)
    })
  }

  it('the confirmation box paints no ground under it (it was an 8% red wash: 3.49:1)', () => {
    const was = contrast(LIGHT.destructive, tintOver(LIGHT.destructive, tintOver(LIGHT.destructive, LIGHT.background, 8), BUTTON_TINT.light))
    expect(was, 'the label inside the old box, light').toBeCloseTo(3.49, 2)
    const src = houseSource('components/app/confirm-submit.tsx')
    const box = /<div\s+role="group"[^>]*>/.exec(src)?.[0]
    expect(box, 'the open question is found (negative control)').toBeDefined()
    expect(box, 'no background on the box').not.toMatch(/backgroundColor|\bbg-/)
    expect(src, 'no tint anywhere in the confirmation').not.toMatch(/color-mix\(/)
  })
})

/** The opening tag that starts at `at` (`<Button …>`), read to its real close: a `>` inside a
 *  `{…}` expression (an arrow function) or a string does not end it. */
function openingTag(src: string, at: number): string {
  let depth = 0
  let quote: string | null = null
  for (let i = at + 1; i < src.length; i++) {
    const ch = src[i]
    if (quote) {
      if (ch === '\\') i++
      else if (ch === quote) quote = null
      continue
    }
    if (ch === '"' || ch === "'" || ch === '`') quote = ch
    else if (ch === '{') depth++
    else if (ch === '}') depth--
    else if (ch === '>' && depth === 0) return src.slice(at, i + 1)
  }
  return src.slice(at)
}
const lineOf = (src: string, index: number) => src.slice(0, index).split('\n').length

describe('house code never renders the stock destructive variant (debt #41, 24 Sep 2026)', () => {
  /* The source rule the pins above justify. The four house wrappers (SubmitButton, the auth
     SubmitButton, the Register Submit, MarketSubmit) no longer offer `'destructive'` in their
     variant unions, and ActionButton and IndexActionForm take a `tone` instead — so `tsc`
     refuses it through them. What `tsc` cannot refuse is the catalog Button itself, which
     still offers the variant, or a new wrapper that offers it again. This scans for both. */
  const JSX_BUTTON = /<Button\b/g
  const JSX_DESTRUCTIVE = /\bvariant=(?:"destructive"|'destructive'|\{[^}]*['"`]destructive['"`])/
  /** The spec's three shapes, plus a union walked member by member (a multi-line union). */
  const SOURCE_DESTRUCTIVE = [/variant\??:\s*[^;\n)]*'destructive'/g, /variant:\s*['"`]destructive['"`]/g, /variant\??:\s*(?:\|\s*)?(?:['"`][\w-]+['"`]\s*\|\s*)*['"`]destructive['"`]/g]
  const destructiveUses = (src: string): number[] => {
    const lines = new Set<number>()
    for (const m of src.matchAll(JSX_BUTTON)) {
      const tag = openingTag(src, m.index)
      const hit = JSX_DESTRUCTIVE.exec(tag)
      if (hit) lines.add(lineOf(src, m.index + hit.index))
    }
    for (const re of SOURCE_DESTRUCTIVE) for (const m of src.matchAll(re)) lines.add(lineOf(src, m.index))
    return [...lines].sort((a, b) => a - b)
  }

  it('the rule is live: it fires on the catalog Button asked for the variant — plainly, through a multi-line ternary, after an arrow function — and on a union or an object that offers it', () => {
    expect(destructiveUses(`<Button variant="destructive">Suspend</Button>`)).toEqual([1])
    expect(destructiveUses(`<Button\n  size="sm"\n  variant={\n    gone\n      ? 'outline'\n      : 'destructive'\n  }\n>\n  x\n</Button>`)).toEqual([3])
    expect(destructiveUses(`<Button onClick={() => undo()} variant="destructive">x</Button>`)).toEqual([1])
    expect(destructiveUses(`variant?: 'default' | 'outline' | 'destructive'`)).toEqual([1])
    expect(destructiveUses(`type P = {\n  variant?:\n    | 'default'\n    | 'destructive'\n}`)).toEqual([2])
    expect(destructiveUses(`buttonVariants({ variant: 'destructive', size: 'sm' })`)).toEqual([1])
  })

  it('the rule is quiet on what house code does write: a wrapper submit, the default Button, the red as a token or a class', () => {
    expect(destructiveUses(`<SubmitButton label={t('orgs.suspend')} pendingLabel={t('shared.submitting')} />`)).toEqual([])
    expect(destructiveUses(`<SubmitButton label="x" pendingLabel="y" variant="outline" size="sm" />`)).toEqual([])
    expect(destructiveUses(`<Button variant="default">Suspend</Button>\n<p className="text-destructive">x</p>`)).toEqual([])
    expect(destructiveUses(`const PRINT_KEYS = { critical: 'destructive', ok: 'foreground' }`)).toEqual([])
    expect(destructiveUses(`<Button variant="outline" onClick={() => setTone('destructive')}>x</Button>`)).toEqual([])
  })

  it('no house file renders it, or offers it in a variant union', () => {
    const hits = HOUSE.flatMap((f) => destructiveUses(houseSource(f)).map((n) => `${f}:${n}`))
    expect(hits, 'the stock destructive label misses AA on nearly every ground — confirm through <ConfirmSubmit>; its submit is `default`').toEqual([])
  })
})

/* THE CONFIRMING SUBMIT (debt #41, closed 24 Sep 2026; the founder: "do what's logical"). The
   dark button always means "this happens now", whatever the tone: every submit inside a
   <ConfirmSubmit> is the stock `default` Button, read out of the catalog file here and
   measured on every ground. */
const DEFAULT_VARIANT = /variant:\s*\{\s*default:\s*"([^"]*)"/.exec(BUTTON)?.[1] ?? ''
const DEFAULT_HOVER = pctOf(DEFAULT_VARIANT, /(?:^|\s)hover:bg-primary\/(\d+)(?=\s|$)/)

/** Every `<ConfirmSubmit …>…</ConfirmSubmit>` in a source, the opening tag read brace-aware. */
function confirmBlocks(src: string): { at: number; body: string }[] {
  const out: { at: number; body: string }[] = []
  for (const m of src.matchAll(/<ConfirmSubmit\b/g)) {
    const tag = openingTag(src, m.index)
    if (tag.endsWith('/>')) continue
    const close = src.indexOf('</ConfirmSubmit>', m.index + tag.length)
    out.push({ at: m.index, body: src.slice(m.index + tag.length, close === -1 ? src.length : close) })
  }
  return out
}
/** Each `variant=` written inside a confirmation that is not the default. */
const nonDefaultSubmits = (src: string) =>
  confirmBlocks(src).flatMap(({ at, body }) => [...body.matchAll(/\bvariant=("[^"]*"|'[^']*'|\{[^}]*\})/g)].filter((v) => !/^(?:"default"|'default'|\{\s*['"`]default['"`]\s*\})$/.test(v[1]!)).map(() => lineOf(src, at)))

describe('the confirming submit is the stock default Button (debt #41, 24 Sep 2026)', () => {
  it('reads the variant out of the catalog file: bg-primary text-primary-foreground hover:bg-primary/80', () => {
    expect(DEFAULT_VARIANT.split(/\s+/), 'the default variant is found (negative control)').toEqual(expect.arrayContaining(['bg-primary', 'text-primary-foreground', 'hover:bg-primary/80']))
    expect(DEFAULT_HOVER).toBe(80)
  })

  it('at rest: --primary-foreground on --primary is 17.16:1 in light and 14.22:1 in dark', () => {
    for (const [mode, want] of [['light', 17.16], ['dark', 14.22], ['system', 14.22]] as const) {
      const p = RESOLVED.a[mode]
      expect(contrast(p['primary-foreground'], p.primary), `${mode}: the default label at rest`).toBeCloseTo(want, 2)
    }
  })

  it(`on hover (--primary at ${DEFAULT_HOVER}% over the ground) the label clears 9.12:1 in light and 9.15:1 in dark, on every ground`, () => {
    for (const [mode, floor] of [['light', 9.12], ['dark', 9.15], ['system', 9.15]] as const) {
      const p = RESOLVED.a[mode]
      const each = GROUNDS.map((g) => contrast(p['primary-foreground'], tintOver(p.primary, groundOf(p, g), DEFAULT_HOVER)))
      // At two decimals, the precision every pin in this file is read at (light's page is 9.116).
      for (const [i, g] of GROUNDS.entries()) expect(Number(each[i]!.toFixed(2)), `${mode}: the default label on hover over ${g}`).toBeGreaterThanOrEqual(floor)
      expect(Math.min(...each), `${mode}: the tightest hover`).toBeCloseTo(floor, 2)
    }
  })

  it('the reader is live: it finds every confirmation in house code, and fires on a submit inside one that is not the default', () => {
    expect(HOUSE.reduce((n, f) => n + confirmBlocks(houseSource(f)).length, 0), 'the confirmations are found (negative control)').toBeGreaterThan(20)
    expect(nonDefaultSubmits(`<ConfirmSubmit labels={l}>\n  <SubmitButton label="x" pendingLabel="y" variant="outline" />\n</ConfirmSubmit>`)).toEqual([1])
    expect(nonDefaultSubmits(`<ConfirmSubmit\n  labels={{ title: t('a'), consequence: t('b'), trigger: t('c'), cancel: t('d') }}\n>\n  <MarketSubmit label="x" pendingLabel="y" variant={gone ? 'outline' : 'secondary'} />\n</ConfirmSubmit>`)).toEqual([1])
    expect(nonDefaultSubmits(`<ConfirmSubmit labels={l} tone={tone}>\n  <Submit label="x" pendingLabel="y" variant="default" size="sm" />\n</ConfirmSubmit>`)).toEqual([])
  })

  it('no submit written inside a <ConfirmSubmit> asks for anything but the default', () => {
    const hits = HOUSE.flatMap((f) => nonDefaultSubmits(houseSource(f)).map((n) => `${f}:${n}`))
    expect(hits, 'the confirming submit is the dark button: "this happens now"').toEqual([])
  })
})

/* THE TRIGGER (components/app/confirm-submit.tsx). The red that the submit gave up lives here:
   the trigger is `--destructive` text — since Wave 1 (AM-W1-5, 24 Sep 2026) on a stock
   `outline` Button with a neutral edge, never a red one — so it is measured on every ground a
   confirmation is drawn on. Its tightest are the plane (4.55) and a hovered row (4.56) in
   light. On --muted it is 4.37 — which is why no <ConfirmSubmit> sits inside a muted surface
   (the scan below). The `default` tone's trigger is --foreground ink. */
const CONFIRM_SRC = houseSource('components/app/confirm-submit.tsx')
const TRIGGER_INKS = /const ink = tone === 'critical' \? 'text-([\w-]+)' : 'text-([\w-]+)'/.exec(CONFIRM_SRC)?.slice(1) ?? []

describe("the confirmation's trigger: its red is at least 4.5:1 on every ground a confirmation sits on", () => {
  it('reads the two trigger inks out of the component: --destructive for critical, --foreground for default', () => {
    expect(TRIGGER_INKS, 'the trigger colour is found (negative control)').toEqual(['destructive', 'foreground'])
  })

  for (const mode of ['light', 'dark', 'system'] as const) {
    it(`${mode}: both trigger inks clear AA on the page, a card, the plane, a panel, the band, the raised step and a hovered row`, () => {
      const p = RESOLVED.a[mode]
      for (const ink of TRIGGER_INKS) {
        for (const g of GROUNDS.filter((x) => x !== 'muted')) {
          expect(contrast(p[ink]!, groundOf(p, g)), `${mode}: --${ink} trigger over ${g}`).toBeGreaterThanOrEqual(4.5)
        }
      }
    })
  }

  it('pins the tightest in light: 4.55 on the plane, 4.56 on a hovered row; and 4.37 on muted — the reason no confirmation sits in a muted subtree', () => {
    const L = RESOLVED.a.light
    expect(contrast(L.destructive, groundOf(L, 'surface-plane'))).toBeCloseTo(4.55, 2)
    expect(contrast(L.destructive, groundOf(L, 'hovered row'))).toBeCloseTo(4.56, 2)
    const onMuted = contrast(L.destructive, L.muted)
    expect(onMuted).toBeCloseTo(4.37, 2)
    expect(onMuted, 'under AA: a red trigger on --muted').toBeLessThan(4.5)
  })
})

/* THE REFUSAL (#3). A refusal is a 10% --destructive tint on the neutral hairline; the red is
   its mark. Its label and rule were moved to foreground ink on 23 Sep 2026; the remedy link,
   which renders live (register/reports and every page with a refusal remedy), was still
   --destructive on the tint: 3.99:1 in light, 3.81:1 on the workspace plane. Then foreground
   ink in a red outline; since Wave 1 (R26, AM-W1-5, 24 Sep 2026) it is a stock `outline`
   Button — the Button's own ink and its neutral hairline, no red edge and no red hover fill.
   The tint's percentage is read out of the component. */
const REFUSAL = readFileSync(join(ROOT, 'components', 'app', 'refusal.tsx'), 'utf8')
const REFUSAL_TINT = Number(/role="alert"[\s\S]*?bg-\[color-mix\(in_srgb,var\(--destructive\)_(\d+)%,transparent\)\]/.exec(REFUSAL)?.[1] ?? NaN)
const REMEDY = /<Button\b[^>]*>\s*<Link\b/.exec(uncommented(REFUSAL))?.[0] ?? ''

describe('the refusal (components/app/refusal.tsx): every word on the red tint is foreground ink', () => {
  it('reads the tint and the remedy out of the component', () => {
    expect(REFUSAL_TINT, 'the refusal tint (negative control)').toBe(10)
    expect(REMEDY, 'the remedy is found (negative control)').not.toBe('')
  })

  it('the remedy is a stock outline Button: no red words, no red edge, no red hover fill', () => {
    expect(REMEDY).toMatch(/\bvariant="outline"/)
    expect(REMEDY).not.toMatch(/destructive/)
  })

  for (const mode of ['light', 'dark', 'system'] as const) {
    it(`${mode}: --foreground on the refusal tint clears AA on the page, a card, the workspace plane and a panel`, () => {
      const p = RESOLVED.a[mode]
      for (const surface of ['background', 'card', 'surface-plane', 'surface-panel'] as const) {
        expect(contrast(p.foreground, tintOver(p.destructive, p[surface], REFUSAL_TINT)), `${mode}: foreground on the ${REFUSAL_TINT}% tint over --${surface}`).toBeGreaterThanOrEqual(4.5)
      }
    })
  }

  it('pins the fix and the reason: foreground 16.56:1 on the tint in light; the red it replaced 3.99 (3.81 on the plane)', () => {
    const L = RESOLVED.a.light
    expect(contrast(L.foreground, tintOver(L.destructive, L.background, REFUSAL_TINT))).toBeCloseTo(16.56, 2)
    expect(contrast(L.destructive, tintOver(L.destructive, L.background, REFUSAL_TINT)), 'the old link ink').toBeCloseTo(3.99, 2)
    expect(contrast(L.destructive, tintOver(L.destructive, L['surface-plane'], REFUSAL_TINT)), 'the old link ink on the plane').toBeCloseTo(3.81, 2)
  })
})

describe('red text never sits on a red tint in house code', () => {
  /* The source rule the two pins above justify. A file that paints a --destructive tint (a
     `bg-destructive/N`, an arbitrary `color-mix(…var(--destructive)…)`, or a `color-mix(` over
     the red in a style) may use `text-destructive` only on an <svg> — the refusal's mark, a
     graphic held to 3:1, not text. Grep, not render: a class is a string in the source. */
  const TINT = /bg-destructive\/\d|bg-\(--destructive\)\/\d|var\(--destructive\)_\d+%|color-mix\([^)]*var\(--destructive\)/
  const offenders = (src: string) =>
    TINT.test(src)
      ? src
          .split('\n')
          .map((line, i) => [i + 1, line] as const)
          .filter(([, line]) => /(?:^|[\s"'`])text-destructive(?=[\s"'`]|$)/.test(line) && !/<svg\b/.test(line))
          .map(([n]) => n)
      : []

  it('the rule is live: it finds the refusal as a tint file and fires on red words inside a red tint', () => {
    expect(HOUSE.filter((f) => TINT.test(houseSource(f))), 'the refusal paints a red tint (negative control)').toContain('components/app/refusal.tsx')
    expect(offenders(`<div className="bg-destructive/10">\n  <p className="m-0 text-destructive">x</p>\n</div>`)).toEqual([2])
    expect(offenders(`<div className="bg-[color-mix(in_srgb,var(--destructive)_10%,transparent)]">\n  <svg className="shrink-0 text-destructive" />\n</div>`)).toEqual([])
  })

  it('no house file puts red text on its red tint', () => {
    const hits = HOUSE.flatMap((f) => offenders(houseSource(f)).map((n) => `${f}:${n}`))
    expect(hits, 'red words on a red tint measure 3.99:1 in light — use foreground ink; the red is the mark').toEqual([])
  })
})

describe('red and muted text never sit inside a muted surface', () => {
  /* STOCK_EXCEPTIONS above: in light, --destructive on --muted is 4.37:1 and --muted-foreground
     on --muted 4.34:1. The same-element rule (the signed-out pages, below) misses a child: the
     revision diff's header was `bg-muted` with the title in muted ink and the −N count in red
     (#10). So the element that paints `bg-muted` is read to its closing tag. Red is checked in
     every house file; muted ink in the files this pass owns (components/auth/auth-card.tsx's
     sign-up panel is `bg-muted` over muted list text — reported, not this file's to change).
     And since 24 Sep 2026 a <ConfirmSubmit> too: its trigger is --destructive text on no
     ground of its own, 4.37:1 on --muted in light (the trigger block above). */
  function mutedSubtrees(src: string): string[] {
    const out: string[] = []
    for (const m of src.matchAll(/<(\w+)\b[^>]*?className="([^"]*)"[^>]*?>/g)) {
      if (m[0].endsWith('/>') || !/(?:^|\s)bg-muted(?=\s|$)/.test(m[2]!)) continue
      const re = new RegExp(`<${m[1]}\\b[^>]*?(/?)>|</${m[1]}>`, 'g')
      re.lastIndex = m.index + m[0].length
      let depth = 1
      let end = src.length
      for (let e = re.exec(src); e; e = re.exec(src)) {
        if (e[0].startsWith('</')) depth--
        else if (!e[1]) depth++
        if (depth === 0) {
          end = e.index
          break
        }
      }
      out.push(src.slice(m.index, end))
    }
    return out
  }
  const has = (body: string, cls: string) => new RegExp(`(?:^|[\\s"'\`])${cls}(?=[\\s"'\`]|$)`).test(body)
  const holdsConfirm = (body: string) => /<ConfirmSubmit\b/.test(body)

  it('the reader is live: it reads a muted element to its close, nested tags included', () => {
    const body = mutedSubtrees(`<div className="bg-muted p-2"><div><span className="text-destructive">−1</span></div></div><p className="text-destructive">ok</p>`)
    expect(body).toHaveLength(1)
    expect(has(body[0]!, 'text-destructive')).toBe(true)
    expect(body[0]).not.toContain('ok')
    const held = mutedSubtrees(`<li className="rounded-md bg-muted px-3 py-2">\n  <ConfirmSubmit labels={l}>\n    <SubmitButton label="x" pendingLabel="y" />\n  </ConfirmSubmit>\n</li>`)
    expect(held.some(holdsConfirm), 'a confirmation inside a muted element is found').toBe(true)
    expect(mutedSubtrees(`<div className="bg-muted p-2">x</div>\n<ConfirmSubmit labels={l}>y</ConfirmSubmit>`).some(holdsConfirm), 'a confirmation beside it is not').toBe(false)
  })

  it('no house element painted bg-muted carries red text, on itself or a child', () => {
    const hits = HOUSE.filter((f) => mutedSubtrees(houseSource(f)).some((b) => has(b, 'text-destructive')))
    expect(hits, `--destructive on --muted is ${contrast(LIGHT.destructive, LIGHT.muted).toFixed(2)}:1 in light`).toEqual([])
  })

  it('no house element painted bg-muted holds a <ConfirmSubmit>, whose red trigger would sit on --muted', () => {
    const hits = HOUSE.filter((f) => mutedSubtrees(houseSource(f)).some(holdsConfirm))
    expect(hits, `the trigger's --destructive on --muted is ${contrast(LIGHT.destructive, LIGHT.muted).toFixed(2)}:1 in light`).toEqual([])
  })

  it("the revision diff's muted header is foreground ink: no red, no muted text inside it", () => {
    const bodies = mutedSubtrees(houseSource('components/register/revision-diff.tsx'))
    expect(bodies, 'the header is found (negative control)').toHaveLength(1)
    expect(has(bodies[0]!, 'text-destructive')).toBe(false)
    expect(has(bodies[0]!, 'text-muted-foreground')).toBe(false)
    expect(has(bodies[0]!, 'text-foreground')).toBe(true)
  })
})

describe('--destructive on paper (#9): the print block has its own red', () => {
  /* The print block restated every ink but the state red, so a reader with the dark theme
     stamped printed the dark --destructive (L 0.704) on white paper: 2.89:1. It is a print step
     now, like the other print inks, and |ΔL| from the print --down keeps a refusal from reading
     as a direction (the --down case above covers print too). */
  it('every palette reads --destructive text on the page and on a card at AA', () => {
    for (const [name, p] of PALETTES) {
      for (const surface of ['background', 'card'] as const) {
        expect(contrast(p.destructive, p[surface]), `${name}: --destructive on --${surface}`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('under a dark stamp, paper gets the print red — 7.16:1 on the page, 6.57:1 on --muted; without it, 2.89:1', () => {
    const p = RESOLVED.a.print
    expect(A.print.destructive, 'the print block writes --destructive').toBeDefined()
    expect(contrast(p.destructive, p.background)).toBeCloseTo(7.16, 2)
    expect(contrast(p.destructive, p.muted)).toBeCloseTo(6.57, 2)
    const d = A.dark.destructive
    const without = contrast(oklch(d.l, d.c, d.h), p.background)
    expect(without, 'the dark red on paper').toBeCloseTo(2.89, 2)
    expect(without).toBeLessThan(4.5)
  })
})

/* THE LOCATION FILL (Round 4 · D2, 11 Oct 2026; replaces AM-W1-4's dark selection fill).

   `--accent-ui` marks WHERE YOU ARE — the current rail item, page tab, settings section, step —
   as a light grey with the page's own ink on it: 0.925 under 0.145 in light (and on paper),
   0.34 under 0.985 in dark. A chosen VALUE keeps the solid `bg-primary`. The fill is no longer
   held to WCAG 1.4.11's 3:1 as a mark: the state is carried by `aria-current`, the weight (500)
   and the ink as well as the fill, and the 3:1 mark pairs left `pairs()` above. What IS held:
     · its words are AA text — 15.86:1 in light and on paper, 11.26:1 in dark;
     · it is a visible step from the hover fill beside it (--muted, and the rail's
       --sidebar-accent, which is the same grey): OKLab ΔE ≥ 4, pinned at 4.52 in light and
       7.21 in dark, so the item you are on and the item under the pointer never look alike.
   Pinned as measured, so a retune that closes either gap fails here. */
describe('the location fill (Round 4 · D2): a light grey under the page ink, a step from the hover fill', () => {
  const HOVER_FLOOR = 4
  for (const mode of ['light', 'dark', 'system', 'print'] as const) {
    it(`${mode}: its words ≥ 4.5:1; ≥ ΔE ${HOVER_FLOOR} from the hover fill (--muted, --sidebar-accent)`, () => {
      const p = RESOLVED.a[mode]
      expect(contrast(p['accent-ui-foreground']!, p['accent-ui']!), `${mode}: its words`).toBeGreaterThanOrEqual(4.5)
      expect(deltaE(p['accent-ui']!, p.muted!), `${mode}: beside a hovered item`).toBeGreaterThanOrEqual(HOVER_FLOOR)
      if (mode !== 'print') expect(deltaE(p['accent-ui']!, p['sidebar-accent']!), `${mode}: beside a hovered rail item`).toBeGreaterThanOrEqual(HOVER_FLOOR)
    })
  }

  it('the ink is the page’s own: --foreground in every mode', () => {
    for (const mode of ['light', 'dark', 'system', 'print'] as const) {
      const raw = resolved('a', mode)
      expect(raw['accent-ui-foreground'], mode).toEqual(raw.foreground)
      expect(raw['accent-ui'].c, `${mode}: no hue`).toBe(0)
    }
  })

  it('pins the values: words 15.86 (light) / 11.26 (dark); ΔE from the hover fill 4.52 (light) / 7.21 (dark); paper as light', () => {
    const L = RESOLVED.a.light
    const D = RESOLVED.a.dark
    const P = RESOLVED.a.print
    expect(contrast(L['accent-ui-foreground']!, L['accent-ui']!)).toBeCloseTo(15.86, 1)
    expect(contrast(D['accent-ui-foreground']!, D['accent-ui']!)).toBeCloseTo(11.26, 1)
    expect(deltaE(L['accent-ui']!, L.muted!)).toBeCloseTo(4.52, 1)
    expect(deltaE(L['accent-ui']!, L['sidebar-accent']!)).toBeCloseTo(4.52, 1)
    expect(deltaE(D['accent-ui']!, D.muted!)).toBeCloseTo(7.21, 1)
    expect(deltaE(D['accent-ui']!, D['sidebar-accent']!)).toBeCloseTo(7.21, 1)
    expect(P['accent-ui']).toEqual(L['accent-ui'])
    expect(P['accent-ui-foreground']).toEqual(L['accent-ui-foreground'])
  })

  it('is not a value: the solid primary fill is a different thing in every screen mode (ΔE ≥ 15)', () => {
    for (const mode of ['light', 'dark'] as const) {
      const p = RESOLVED.a[mode]
      expect(deltaE(p['accent-ui']!, p.primary!), mode).toBeGreaterThanOrEqual(NORMAL_FLOOR)
    }
  })
})
