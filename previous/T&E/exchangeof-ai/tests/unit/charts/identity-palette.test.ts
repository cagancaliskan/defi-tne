/* Spec §5.3 / C13 — no new colour token: a compared series takes its provider's identity hue, and
   that is only honest while no identity hue can be mistaken for amber (transacted) or for up and
   down (direction). This re-runs the dataviz validator's checks (palette-check.ts) on the values
   app/globals.css actually declares, in the light theme and the dark theme:

     · each identity hue vs --signal, --up, --down: CVD ΔE ≥ 8 (protan and deutan) and normal ΔE
       ≥ 15 — a hard gate;
     · each identity hue vs its page surface: contrast ≥ 3:1 (a chart mark must read).

   Identity hues among THEMSELVES do not all separate (spec: 6 of 15 pairs fail in light), which is
   why a compared line also gets a line style by order and a direct end label; that is asserted
   where compare is built (C-M2), not here. A retune of globals.css that breaks compare fails here. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { INSTRUMENT_KIND } from '@/domain/enums'
import { CONTRAST_MIN, CVD_TARGET, NORMAL_FLOOR, contrast, cvdDeltaE, deltaE, oklchToRgb, type Rgb } from './palette-check'

const CSS = readFileSync(join(__dirname, '..', '..', '..', 'app', 'globals.css'), 'utf8')

/** The first block that opens with `selector {`, as text. */
function block(selector: string): string {
  const at = CSS.indexOf(`${selector} {`)
  if (at < 0) throw new Error(`globals.css has no ${selector} block`)
  let depth = 0
  for (let i = CSS.indexOf('{', at); i < CSS.length; i++) {
    if (CSS[i] === '{') depth++
    else if (CSS[i] === '}' && --depth === 0) return CSS.slice(at, i)
  }
  throw new Error(`unclosed ${selector}`)
}

function token(css: string, name: string): Rgb {
  const m = new RegExp(`--${name}:\\s*oklch\\(\\s*([\\d.]+)\\s+([\\d.]+)\\s+([\\d.]+)\\s*\\)`).exec(css)
  if (!m) throw new Error(`no oklch --${name}`)
  return oklchToRgb(Number(m[1]), Number(m[2]), Number(m[3]))
}

const THEMES = { light: block(':root'), dark: block('[data-theme="dark"]') }

describe('identity hues vs the truth inks (C13, §5.3)', () => {
  for (const [mode, css] of Object.entries(THEMES)) {
    const fixed = { signal: token(css, 'signal'), up: token(css, 'up'), down: token(css, 'down') }
    const surface = token(css, 'background')

    it(`${mode}: no identity hue can be taken for amber, up or down`, () => {
      const bad: string[] = []
      for (const id of INSTRUMENT_KIND) {
        const c = token(css, `identity-${id}`)
        for (const [name, f] of Object.entries(fixed)) {
          const cvd = cvdDeltaE(c, f)
          const nv = deltaE(c, f)
          if (cvd < CVD_TARGET || nv < NORMAL_FLOOR) bad.push(`${id} ~ ${name}: CVD ΔE ${cvd.toFixed(1)}, normal ΔE ${nv.toFixed(1)}`)
        }
      }
      expect(bad).toEqual([])
    })

    it(`${mode}: every identity hue reads against the page (≥ 3:1)`, () => {
      const low = INSTRUMENT_KIND.map((id) => [id, contrast(token(css, `identity-${id}`), surface)] as const).filter(([, r]) => r < CONTRAST_MIN)
      expect(low).toEqual([])
    })
  }

  it('globals.css declares no --plot- token (no new colour, §5.3)', () => {
    expect(CSS).not.toMatch(/--plot-/)
  })
})
