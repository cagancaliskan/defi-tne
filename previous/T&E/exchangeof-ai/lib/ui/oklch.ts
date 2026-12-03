/* lib/ui/oklch.ts — the house tokens as colours a canvas can paint: `oklch()` (as written in
   app/globals.css) or the `lab()` a production build rewrites them into → `rgba()`. Pure; no DOM.
   Moved out of components/charts/technical/engine/theme.ts on 16 Oct 2026 so the landing's hero
   chart can share it without reaching into the Technical island (tests/perimeter/charts-engine-
   imports.test.ts); the engine re-exports these names, so its callers and tests are unchanged. */
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const encode = (x: number) => {
  const c = clamp01(x)
  return Math.round((c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055) * 255)
}

/** `oklch(L C H)` or `oklch(L C H / A)` → `rgba(r,g,b,a)`. L may be a number or a percentage;
 *  A a number or a percentage. The `lab()` the production build ships for the same token is
 *  converted too (`parseTokenColour`). Any other colour string is returned as it stands (a
 *  browser that already resolved the token to rgb() needs nothing done). */
export function oklchToRgba(value: string): string {
  const o = parseTokenColour(value)
  if (!o) return value.trim()
  const { L, C, A: alpha } = o
  const h = (o.H * Math.PI) / 180
  const a = C * Math.cos(h)
  const b = C * Math.sin(h)
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b
  const s_ = L - 0.0894841775 * a - 1.291485548 * b
  const l = l_ ** 3
  const mm = m_ ** 3
  const s = s_ ** 3
  const r = 4.0767416621 * l - 3.3077115913 * mm + 0.2309699292 * s
  const g = -1.2684380046 * l + 2.6097574011 * mm - 0.3413193965 * s
  const bl = -0.0041960863 * l - 0.7034186147 * mm + 1.707614701 * s
  return `rgba(${encode(r)},${encode(g)},${encode(bl)},${+alpha.toPrecision(4)})`
}

export type Oklch = { L: number; C: number; H: number; A: number }

/** An `oklch()` string's parts (L as 0–1, H in degrees, A as 0–1), or null for any other colour. */
export function parseOklch(value: string): Oklch | null {
  const m = /^\s*oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)(?:deg)?\s*(?:\/\s*([\d.]+)(%?)\s*)?\)\s*$/i.exec(value)
  if (!m) return null
  return { L: parseFloat(m[1]!) / (m[2] ? 100 : 1), C: parseFloat(m[3]!), H: parseFloat(m[4]!), A: m[5] === undefined ? 1 : clamp01(parseFloat(m[5]) / (m[6] ? 100 : 1)) }
}

/** A CSS number as Lightning CSS and a computed style print it: signed, `.5`, `-.0000298023`. */
const NUM = String.raw`([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)`
const LAB = new RegExp(String.raw`^\s*lab\(\s*${NUM}(%?)\s+${NUM}\s+${NUM}\s*(?:\/\s*${NUM}(%?)\s*)?\)\s*$`, 'i')

/** `lab(L a b)` or `lab(L a b / A)` — CIE Lab under D50, as CSS Color 4 defines it — as OKLCH,
 *  or null for any other colour. Lab → XYZ (D50) → Bradford → XYZ (D65) → OKLab → OKLCH, with
 *  CSS Color 4's matrices. `lab(75%…)` and `lab(75…)` are the same lightness (100% = 100). */
export function parseLab(value: string): Oklch | null {
  const m = LAB.exec(value)
  if (!m) return null
  const L = parseFloat(m[1]!)
  const fy = (L + 16) / 116
  const fx = fy + parseFloat(m[3]!) / 500
  const fz = fy - parseFloat(m[4]!) / 200
  const K = 24389 / 27
  const E = 216 / 24389
  const x = (fx ** 3 > E ? fx ** 3 : (116 * fx - 16) / K) * (0.3457 / 0.3585)
  const y = L > K * E ? fy ** 3 : L / K
  const z = (fz ** 3 > E ? fz ** 3 : (116 * fz - 16) / K) * ((1 - 0.3457 - 0.3585) / 0.3585)
  const X = 0.955473421488075 * x - 0.02309845494876471 * y + 0.06325924320057072 * z
  const Y = -0.0283697093338637 * x + 1.0099953980813041 * y + 0.021041441191917323 * z
  const Z = 0.012314014864481998 * x - 0.020507649298898964 * y + 1.330365926242124 * z
  const l = Math.cbrt(0.819022437996703 * X + 0.3619062600528904 * Y - 0.1288737815209879 * Z)
  const mm = Math.cbrt(0.0329836539323885 * X + 0.9292868615863434 * Y + 0.0361446663506424 * Z)
  const s = Math.cbrt(0.0481771893596242 * X + 0.2642395317527308 * Y + 0.6335478284694309 * Z)
  const oa = 1.977998532431168 * l - 2.42859224204858 * mm + 0.450593709617411 * s
  const ob = 0.0259040424655478 * l + 0.7827717124575296 * mm - 0.8086757549230774 * s
  const C = Math.hypot(oa, ob)
  return {
    L: 0.210454268309314 * l + 0.7936177747023054 * mm - 0.0040720430116193 * s,
    // Below this chroma the hue is noise (a grey printed as `-.0000298023`): powerless, 0.
    C: C < 1e-4 ? 0 : C,
    H: C < 1e-4 ? 0 : ((Math.atan2(ob, oa) * 180) / Math.PI + 360) % 360,
    A: m[5] === undefined ? 1 : clamp01(parseFloat(m[5]) / (m[6] ? 100 : 1)),
  }
}

/** A theme token as the page hands it back: `oklch()` as written, or the `lab()` the production
 *  build rewrites it into (see the header). Null for any other colour. */
export function parseTokenColour(value: string): Oklch | null {
  return parseOklch(value) ?? parseLab(value)
}
