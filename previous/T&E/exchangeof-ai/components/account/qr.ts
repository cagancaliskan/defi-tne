/* A QR code, encoded here (SECURITY-R1 SEC-011, SEC-L8).

   The two-step wizard shows the authenticator app's `otpauth://` link as a QR code. The link
   carries the TOTP SECRET, so where it is drawn matters more than how it looks:

     · NO NETWORK (house rule 8). Every 2FA card in the 21st.dev catalog draws its QR code as an
       <img> from a CDN or a QR API — a third-party request that would also hand the secret to
       whoever serves the image. That is not a styling choice; it is the exact leak two-step
       sign-in exists to prevent.
     · NO DEPENDENCY. No QR library is installed and this lane may not add one (a `pnpm add`
       is package.json's owner's call). So the encoder is here: byte mode, one error-correction
       level, the smallest version that fits — which is all an `otpauth://` link needs.

   The algorithm is the ISO/IEC 18004 one, in the shape of Project Nayuki's reference
   implementation (MIT): data codewords → Reed–Solomon over GF(2⁸) mod 0x11D → blocks
   interleaved → function patterns (finders, timing, alignment, format and version bits) →
   the codeword zigzag → the mask with the lowest penalty. It is pure: a string in, a square
   of booleans out, the same answer every time, no clock and no I/O. <QrCode>
   (components/account/qr-svg.tsx) draws the square as one inline SVG path.

   tests/unit/components/account/qr.test.ts holds it to the standard's own numbers (the data
   capacity per version, the format and version BCH words, a published Reed–Solomon vector) and
   decodes what it drew back to the input. */

/** The four levels, in the order the capacity tables below are indexed. `formatBits` is what
 *  the format information carries for the level (ISO 18004 table 25): L=01, M=00, Q=11, H=10. */
export const ECC = {
  L: { ordinal: 0, formatBits: 1 },
  M: { ordinal: 1, formatBits: 0 },
  Q: { ordinal: 2, formatBits: 3 },
  H: { ordinal: 3, formatBits: 2 },
} as const
export type EccLevel = keyof typeof ECC

export const MIN_VERSION = 1
export const MAX_VERSION = 40

/** Error-correction codewords per block, by level then version (index 0 unused). */
const ECC_CODEWORDS_PER_BLOCK: readonly (readonly number[])[] = [
  [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
  [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
]

/** Error-correction blocks, by level then version (index 0 unused). */
const NUM_ERROR_CORRECTION_BLOCKS: readonly (readonly number[])[] = [
  [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
]

const PENALTY_N1 = 3
const PENALTY_N2 = 3
const PENALTY_N3 = 40
const PENALTY_N4 = 10

// ── capacity ──────────────────────────────────────────────────────────────

/** Modules left for data and error correction once every function pattern is drawn. */
export function rawDataModules(version: number): number {
  let result = (16 * version + 128) * version + 64
  if (version >= 2) {
    const numAlign = Math.floor(version / 7) + 2
    result -= (25 * numAlign - 10) * numAlign - 55
    if (version >= 7) result -= 36
  }
  return result
}

/** Codewords that carry data (not error correction) at this version and level. */
export function dataCodewords(version: number, ecc: EccLevel): number {
  const o = ECC[ecc].ordinal
  return Math.floor(rawDataModules(version) / 8) - ECC_CODEWORDS_PER_BLOCK[o][version] * NUM_ERROR_CORRECTION_BLOCKS[o][version]
}

/** Bits of the byte-mode character count at this version. */
function countBits(version: number): number {
  return version <= 9 ? 8 : 16
}

// ── GF(2⁸) and Reed–Solomon ──────────────────────────────────────────────

/** Multiply in GF(2⁸) modulo x⁸ + x⁴ + x³ + x² + 1 (0x11D). */
export function gfMultiply(x: number, y: number): number {
  let z = 0
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d)
    z ^= ((y >>> i) & 1) * x
  }
  return z & 0xff
}

/** The generator polynomial of this degree, highest coefficient first, the leading 1 dropped. */
export function rsDivisor(degree: number): number[] {
  const result = new Array<number>(degree).fill(0)
  result[degree - 1] = 1
  let root = 1
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < result.length; j++) {
      result[j] = gfMultiply(result[j], root)
      if (j + 1 < result.length) result[j] ^= result[j + 1]
    }
    root = gfMultiply(root, 0x02)
  }
  return result
}

/** The error-correction codewords of `data` for this divisor. */
export function rsRemainder(data: readonly number[], divisor: readonly number[]): number[] {
  const result = divisor.map(() => 0)
  for (const b of data) {
    const factor = b ^ (result.shift() as number)
    result.push(0)
    divisor.forEach((coef, i) => {
      result[i] ^= gfMultiply(coef, factor)
    })
  }
  return result
}

// ── the symbol ───────────────────────────────────────────────────────────

export type QrMatrix = {
  version: number
  ecc: EccLevel
  mask: number
  size: number
  /** `modules[y][x]`, true = dark. */
  modules: boolean[][]
}

function bit(x: number, i: number): boolean {
  return ((x >>> i) & 1) !== 0
}

/** The 15 format bits for a level and a mask: BCH(15,5), then XOR 0x5412. */
export function formatWord(ecc: EccLevel, mask: number): number {
  const data = (ECC[ecc].formatBits << 3) | mask
  let rem = data
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537)
  return ((data << 10) | rem) ^ 0x5412
}

/** The 18 version bits (versions 7 and up): BCH(18,6). */
export function versionWord(version: number): number {
  let rem = version
  for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25)
  return (version << 12) | rem
}

/** Where the alignment patterns' centres sit on each axis. */
export function alignmentPositions(version: number): number[] {
  if (version === 1) return []
  const size = version * 4 + 17
  const numAlign = Math.floor(version / 7) + 2
  const step = version === 32 ? 26 : Math.ceil((size - 13) / (numAlign * 2 - 2)) * 2
  const result = [6]
  for (let pos = size - 7; result.length < numAlign; pos -= step) result.splice(1, 0, pos)
  return result
}

/** A blank symbol with every function pattern drawn, and the map of which modules are
 *  function modules. Exported so the test's decoder reads the same map the encoder skipped. */
export function functionPatterns(version: number, ecc: EccLevel): { modules: boolean[][]; isFunction: boolean[][]; size: number } {
  const size = version * 4 + 17
  const modules = Array.from({ length: size }, () => new Array<boolean>(size).fill(false))
  const isFunction = Array.from({ length: size }, () => new Array<boolean>(size).fill(false))
  const set = (x: number, y: number, dark: boolean) => {
    modules[y][x] = dark
    isFunction[y][x] = true
  }

  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0)
    set(i, 6, i % 2 === 0)
  }

  const finder = (cx: number, cy: number) => {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const dist = Math.max(Math.abs(dx), Math.abs(dy))
        const x = cx + dx
        const y = cy + dy
        if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, dist !== 2 && dist !== 4)
      }
    }
  }
  finder(3, 3)
  finder(size - 4, 3)
  finder(3, size - 4)

  const align = alignmentPositions(version)
  const n = align.length
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) continue
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) set(align[i] + dx, align[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
      }
    }
  }

  drawFormat(modules, isFunction, size, formatWord(ecc, 0))

  if (version >= 7) {
    const bits = versionWord(version)
    for (let i = 0; i < 18; i++) {
      const dark = bit(bits, i)
      const a = size - 11 + (i % 3)
      const b = Math.floor(i / 3)
      set(a, b, dark)
      set(b, a, dark)
    }
  }
  return { modules, isFunction, size }
}

function drawFormat(modules: boolean[][], isFunction: boolean[][], size: number, bits: number): void {
  const set = (x: number, y: number, dark: boolean) => {
    modules[y][x] = dark
    isFunction[y][x] = true
  }
  // First copy, around the top-left finder.
  for (let i = 0; i <= 5; i++) set(8, i, bit(bits, i))
  set(8, 7, bit(bits, 6))
  set(8, 8, bit(bits, 7))
  set(7, 8, bit(bits, 8))
  for (let i = 9; i < 15; i++) set(14 - i, 8, bit(bits, i))
  // Second copy, split between the other two finders.
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(bits, i))
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(bits, i))
  set(8, size - 8, true) // the dark module
}

/** The data codewords for `bytes`: mode, count, data, terminator, padding. */
function dataCodewordsFor(bytes: readonly number[], version: number, ecc: EccLevel): number[] {
  const capacityBits = dataCodewords(version, ecc) * 8
  const bits: number[] = []
  const append = (value: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((value >>> i) & 1)
  }
  append(0x4, 4) // byte mode
  append(bytes.length, countBits(version))
  for (const b of bytes) append(b, 8)
  append(0, Math.min(4, capacityBits - bits.length))
  append(0, (8 - (bits.length % 8)) % 8)
  for (let pad = 0xec; bits.length < capacityBits; pad ^= 0xec ^ 0x11) append(pad, 8)
  const out: number[] = []
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0
    for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j]
    out.push(byte)
  }
  return out
}

/** Split into blocks, append each block's error correction, and interleave. */
export function withErrorCorrection(data: readonly number[], version: number, ecc: EccLevel): number[] {
  const o = ECC[ecc].ordinal
  const numBlocks = NUM_ERROR_CORRECTION_BLOCKS[o][version]
  const blockEccLen = ECC_CODEWORDS_PER_BLOCK[o][version]
  const rawCodewords = Math.floor(rawDataModules(version) / 8)
  const numShortBlocks = numBlocks - (rawCodewords % numBlocks)
  const shortBlockLen = Math.floor(rawCodewords / numBlocks)
  const divisor = rsDivisor(blockEccLen)
  const blocks: number[][] = []
  for (let i = 0, k = 0; i < numBlocks; i++) {
    const dat = data.slice(k, k + shortBlockLen - blockEccLen + (i < numShortBlocks ? 0 : 1))
    k += dat.length
    const ecc2 = rsRemainder(dat, divisor)
    if (i < numShortBlocks) dat.push(0)
    blocks.push(dat.concat(ecc2))
  }
  const result: number[] = []
  for (let i = 0; i < blocks[0].length; i++) {
    blocks.forEach((block, j) => {
      if (i !== shortBlockLen - blockEccLen || j >= numShortBlocks) result.push(block[i])
    })
  }
  return result
}

/** The order the codeword bits are placed in: pairs of columns, right to left, zigzagging up
 *  and down, skipping the vertical timing column and every function module. */
export function codewordPositions(size: number, isFunction: readonly (readonly boolean[])[]): [number, number][] {
  const out: [number, number][] = []
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j
        const upward = ((right + 1) & 2) === 0
        const y = upward ? size - 1 - vert : vert
        if (!isFunction[y][x]) out.push([x, y])
      }
    }
  }
  return out
}

/** True where mask `mask` inverts the module at (x, y) (ISO 18004 table 10). */
export function maskAt(mask: number, x: number, y: number): boolean {
  switch (mask) {
    case 0: return (x + y) % 2 === 0
    case 1: return y % 2 === 0
    case 2: return x % 3 === 0
    case 3: return (x + y) % 3 === 0
    case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0
    case 5: return ((x * y) % 2) + ((x * y) % 3) === 0
    case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0
    case 7: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0
    default: throw new Error(`qr: no mask ${mask}`)
  }
}

function applyMask(modules: boolean[][], isFunction: boolean[][], mask: number): void {
  const size = modules.length
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!isFunction[y][x] && maskAt(mask, x, y)) modules[y][x] = !modules[y][x]
    }
  }
}

function penalty(modules: boolean[][]): number {
  const size = modules.length
  let result = 0

  const addHistory = (run: number, history: number[]) => {
    if (history[0] === 0) run += size // the light border before the first run
    history.pop()
    history.unshift(run)
  }
  const countPatterns = (h: number[]) => {
    const n = h[1]
    const core = n > 0 && h[2] === n && h[3] === n * 3 && h[4] === n && h[5] === n
    return (core && h[0] >= n * 4 && h[6] >= n ? 1 : 0) + (core && h[6] >= n * 4 && h[0] >= n ? 1 : 0)
  }
  const terminate = (dark: boolean, run: number, history: number[]) => {
    if (dark) {
      addHistory(run, history)
      run = 0
    }
    run += size // the light border after the last run
    addHistory(run, history)
    return countPatterns(history)
  }

  for (let pass = 0; pass < 2; pass++) {
    for (let a = 0; a < size; a++) {
      let runDark = false
      let run = 0
      const history = [0, 0, 0, 0, 0, 0, 0]
      for (let b = 0; b < size; b++) {
        const dark = pass === 0 ? modules[a][b] : modules[b][a]
        if (dark === runDark) {
          run++
          if (run === 5) result += PENALTY_N1
          else if (run > 5) result++
        } else {
          addHistory(run, history)
          if (!runDark) result += countPatterns(history) * PENALTY_N3
          runDark = dark
          run = 1
        }
      }
      result += terminate(runDark, run, history) * PENALTY_N3
    }
  }

  for (let y = 0; y < size - 1; y++) {
    for (let x = 0; x < size - 1; x++) {
      const c = modules[y][x]
      if (c === modules[y][x + 1] && c === modules[y + 1][x] && c === modules[y + 1][x + 1]) result += PENALTY_N2
    }
  }

  let dark = 0
  for (const row of modules) for (const m of row) if (m) dark++
  const total = size * size
  const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1
  result += k * PENALTY_N4
  return result
}

/** UTF-8 bytes of a string, without TextEncoder so the module runs anywhere unchanged. */
export function utf8(text: string): number[] {
  const out: number[] = []
  for (const ch of text) {
    const cp = ch.codePointAt(0) as number
    if (cp < 0x80) out.push(cp)
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f))
    else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f))
    else out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f))
  }
  return out
}

/** Encode `text` as a QR code in byte mode at level `ecc` (M by default: a phone camera reads
 *  it off a screen, and M keeps a two-hundred-character link at a size a card can hold), the
 *  smallest version that fits. `mask` forces a mask (for tests); otherwise the lowest penalty. */
export function encodeQr(text: string, ecc: EccLevel = 'M', mask?: number): QrMatrix {
  const bytes = utf8(text)
  let version = MIN_VERSION
  for (; ; version++) {
    if (version > MAX_VERSION) throw new Error('qr: the text does not fit in a QR code')
    const used = 4 + countBits(version) + bytes.length * 8
    if (bytes.length < 1 << countBits(version) && used <= dataCodewords(version, ecc) * 8) break
  }

  const { modules, isFunction, size } = functionPatterns(version, ecc)
  const codewords = withErrorCorrection(dataCodewordsFor(bytes, version, ecc), version, ecc)
  const positions = codewordPositions(size, isFunction)
  for (let i = 0; i < positions.length; i++) {
    const [x, y] = positions[i]
    // Past the last codeword the few remainder bits stay light.
    modules[y][x] = i < codewords.length * 8 ? bit(codewords[i >>> 3], 7 - (i & 7)) : false
  }

  let chosen = mask ?? -1
  if (chosen === -1) {
    let best = Number.POSITIVE_INFINITY
    for (let m = 0; m < 8; m++) {
      applyMask(modules, isFunction, m)
      drawFormat(modules, isFunction, size, formatWord(ecc, m))
      const score = penalty(modules)
      if (score < best) {
        best = score
        chosen = m
      }
      applyMask(modules, isFunction, m) // XOR undoes it
    }
  }
  applyMask(modules, isFunction, chosen)
  drawFormat(modules, isFunction, size, formatWord(ecc, chosen))
  return { version, ecc, mask: chosen, size, modules }
}
