/* Spec §3.4.3 / §8.1 — the canvas's colours come from the theme's oklch() tokens
   (components/charts/technical/engine/theme.ts). The spec's unit vectors, exactly. */
import { describe, expect, it } from 'vitest'
import { oklchToRgba, withAlpha } from '@/components/charts/technical/engine/theme'

describe('oklchToRgba', () => {
  it('matches the spec vectors', () => {
    expect(oklchToRgba('oklch(1 0 0)')).toBe('rgba(255,255,255,1)')
    expect(oklchToRgba('oklch(0.145 0 0)')).toBe('rgba(10,10,10,1)')
    expect(oklchToRgba('oklch(0.556 0 0)')).toBe('rgba(115,115,115,1)')
    expect(oklchToRgba('oklch(0.52 0.12 75)')).toBe('rgba(144,93,0,1)')
    expect(oklchToRgba('oklch(0.79 0.13 78)')).toBe('rgba(232,175,79,1)')
    expect(oklchToRgba('oklch(1 0 0 / 10%)')).toBe('rgba(255,255,255,0.1)')
  })

  it('accepts the spellings a computed style may hand back, and leaves any other colour alone', () => {
    expect(oklchToRgba('  oklch(0.52 0.12 75deg) ')).toBe('rgba(144,93,0,1)')
    expect(oklchToRgba('oklch(52% 0.12 75)')).toBe('rgba(144,93,0,1)')
    expect(oklchToRgba('oklch(1 0 0 / 0.5)')).toBe('rgba(255,255,255,0.5)')
    expect(oklchToRgba('rgb(1, 2, 3)')).toBe('rgb(1, 2, 3)')
  })

  it('withAlpha multiplies the alpha (a partial candle at 50 %, the crosshair at 40 %)', () => {
    expect(withAlpha('rgba(10,10,10,1)', 0.4)).toBe('rgba(10,10,10,0.4)')
    expect(withAlpha('rgba(255,255,255,0.1)', 0.5)).toBe('rgba(255,255,255,0.05)')
    expect(withAlpha('rgb(1,2,3)', 0.5)).toBe('rgba(1,2,3,0.5)')
  })
})

/* The production build (Tailwind's Lightning CSS pass) ships every oklch() token as a lab()
   behind `@supports (color: lab(0% 0 0))`, and that lab() is what a computed style hands back.
   Lightweight Charts cannot parse lab() and threw on the price label and on Save image (e2e
   charts 12 and 19). The pairs below are app/globals.css's token and the lab() the build wrote
   for it, copied from the built stylesheet: both spellings must reach the canvas as one rgba(). */
describe('the lab() the production build ships for a token', () => {
  const PAIRS = [
    ['oklch(0.79 0.13 78)', 'lab(75.6523% 14.3418 56.0864)'], // --signal, dark
    ['oklch(0.52 0.12 75)', 'lab(44.15% 16.9677 60.948)'], // --signal, light
    ['oklch(0.50 0.15 150)', 'lab(43.8463% -45.8172 30.856)'], // --up, light
    ['oklch(0.792 0.209 152)', 'lab(78.5079% -65.1648 39.3241)'], // --up, dark
    ['oklch(0.53 0.20 27)', 'lab(43.4764% 63.0288 44.9792)'], // --down, light
    ['oklch(0.145 0 0)', 'lab(2.75381% 0 0)'], // --background, dark
    ['oklch(1 0 0)', 'lab(100% 0 0)'], // --background, light
    ['oklch(0.922 0 0)', 'lab(90.952% 0 -.0000119209)'], // --border, light (a grey printed with noise)
    ['oklch(1 0 0 / 10%)', 'lab(100% 0 0/.1)'], // --border, dark (no space around the slash)
  ] as const

  it('resolves to the same rgba() as the oklch() it was built from', () => {
    for (const [oklch, lab] of PAIRS) expect(oklchToRgba(lab), lab).toBe(oklchToRgba(oklch))
    // …and never hands a lab() through to the engine.
    for (const [, lab] of PAIRS) expect(oklchToRgba(lab)).toMatch(/^rgba\(\d+,\d+,\d+,[\d.]+\)$/)
  })

  it('reads the same ground and mixes the same candle body', async () => {
    const { isDarkGround, mixOklch, parseTokenColour } = await import('@/components/charts/technical/engine/theme')
    expect(isDarkGround('lab(2.75381% 0 0)')).toBe(true)
    expect(isDarkGround('lab(100% 0 0)')).toBe(false)
    const fromLab = parseTokenColour(mixOklch('lab(78.5079% -65.1648 39.3241)', 'lab(2.75381% 0 0)', 0.8))!
    const fromOklch = parseTokenColour(mixOklch('oklch(0.792 0.209 152)', 'oklch(0.145 0 0)', 0.8))!
    expect(fromLab.L).toBeCloseTo(fromOklch.L, 3)
    expect(fromLab.C).toBeCloseTo(fromOklch.C, 3)
    expect(fromLab.H).toBeCloseTo(fromOklch.H, 0)
    // A grey keeps no hue of its own, so the chromatic side's survives the mix.
    expect(parseTokenColour('lab(90.952% 0 -.0000119209)')!.C).toBe(0)
  })
})

describe('dark candle bodies (spec §3.4.3): the tokens mixed in oklch, no new hue', () => {
  it('mixOklch is color-mix(in oklch, a p, b), keeping the chromatic side\'s hue', async () => {
    const { mixOklch, parseOklch, isDarkGround } = await import('@/components/charts/technical/engine/theme')
    // Dark --up 80 % with the dark --background (achromatic: its hue is powerless).
    expect(mixOklch('oklch(0.792 0.209 152)', 'oklch(0.145 0 0)', 0.8)).toBe('oklch(0.6626 0.1672 152 / 1)')
    expect(mixOklch('oklch(0.73 0.18 25)', 'oklch(0.145 0 0)', 0.8)).toBe('oklch(0.613 0.144 25 / 1)')
    // Two chromatic sides take the shorter way round the hue circle.
    expect(parseOklch(mixOklch('oklch(0.5 0.1 350)', 'oklch(0.5 0.1 10)', 0.5))!.H).toBe(0)
    // Anything that is not oklch() is handed back.
    expect(mixOklch('rgb(1,2,3)', 'oklch(0.145 0 0)', 0.8)).toBe('rgb(1,2,3)')
    expect(isDarkGround('oklch(0.145 0 0)')).toBe(true)
    expect(isDarkGround('oklch(1 0 0)')).toBe(false)
  })
})
