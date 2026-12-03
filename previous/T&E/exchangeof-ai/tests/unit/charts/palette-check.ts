/* The measurable colour checks, vendored from the dataviz skill's validator
   (scripts/validate_palette.js, the version spec §5.3 ran through scratchpad/charts/work/idcheck.mjs):
   OKLab ΔE ×100 under normal vision and under the Machado–Oliveira–Fernandes (2009) protan and
   deutan simulations at severity 1.0, and the WCAG contrast ratio. Colours are handled as sRGB
   triples in 0…1, converted from the theme's own oklch() — no hex, no rounding to 8 bits beyond the
   encode step. Not a *.test.ts file. */

export type Rgb = [number, number, number]

export const CVD_TARGET = 8.0
export const NORMAL_FLOOR = 15.0
export const CONTRAST_MIN = 3.0

const MACHADO = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
} as const

/** `oklch(L C H)` → gamma-encoded sRGB, clamped and quantised to 8 bits as a hex would be. */
export function oklchToRgb(L: number, C: number, H: number): Rgb {
  const h = (H * Math.PI) / 180
  const a = C * Math.cos(h)
  const b = C * Math.sin(h)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  const lin: Rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
  const enc = (x: number) => {
    const c = Math.min(1, Math.max(0, x))
    return Math.round((c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055) * 255) / 255
  }
  return [enc(lin[0]), enc(lin[1]), enc(lin[2])]
}

const s2lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const lin = (c: Rgb): Rgb => [s2lin(c[0]), s2lin(c[1]), s2lin(c[2])]

function oklabFromLin([r, g, b]: Rgb): Rgb {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}

function simulate(c: Rgb, kind: keyof typeof MACHADO): Rgb {
  const [r, g, b] = lin(c)
  const M = MACHADO[kind]
  const clamp = (x: number) => Math.max(0, Math.min(1, x))
  return [clamp(M[0][0] * r + M[0][1] * g + M[0][2] * b), clamp(M[1][0] * r + M[1][1] * g + M[1][2] * b), clamp(M[2][0] * r + M[2][1] * g + M[2][2] * b)]
}

/** OKLab ΔE ×100; no kind → normal vision. */
export function deltaE(a: Rgb, b: Rgb, kind?: keyof typeof MACHADO): number {
  const x = oklabFromLin(kind ? simulate(a, kind) : lin(a))
  const y = oklabFromLin(kind ? simulate(b, kind) : lin(b))
  return 100 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2])
}

/** The worst of protan and deutan: what a dichromat reader sees. */
export const cvdDeltaE = (a: Rgb, b: Rgb) => Math.min(deltaE(a, b, 'protan'), deltaE(a, b, 'deutan'))

const relLum = (c: Rgb) => {
  const [r, g, b] = lin(c)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [relLum(a), relLum(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}
