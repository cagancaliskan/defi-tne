/* The QR encoder (components/account/qr.ts) against the standard's own numbers, and against a
   decoder written here from the standard's reading order.

   The encoder is in the repository because the two-step wizard may not fetch a QR image from
   anyone (house rule 8 — the code carries the TOTP secret) and no library is installed. So it
   is held to what ISO/IEC 18004 publishes rather than to itself:

     · the data capacity of every version the otpauth link can need, at all four levels;
     · the format words (BCH(15,5) ⊕ 0x5412) and the version words (BCH(18,6)) from its tables;
     · the alignment-pattern centres, including version 32's irregular step;
     · a published Reed–Solomon vector (the "HELLO WORLD" 1-M example);
     · and a ROUND TRIP: every symbol it draws is read back — format bits from both copies,
       version bits from both blocks, the codewords in zigzag order, the blocks de-interleaved,
       each block's syndromes checked zero, the byte segment parsed — to exactly the input.

   The browser check that a real scanner reads it is in the lane report (BarcodeDetector). */
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import {
  alignmentPositions,
  codewordPositions,
  dataCodewords,
  ECC,
  encodeQr,
  formatWord,
  functionPatterns,
  gfMultiply,
  maskAt,
  rawDataModules,
  rsDivisor,
  rsRemainder,
  versionWord,
  type EccLevel,
  type QrMatrix,
} from '@/components/account/qr'
import { QrCode } from '@/components/account/qr-svg'

// ── a decoder, from the standard's reading order ──────────────────────────

const LEVELS: EccLevel[] = ['L', 'M', 'Q', 'H']

/** ISO 18004 table 9: error-correction codewords per block and block count — only what the
 *  round trips below need, restated from the standard rather than imported from the encoder. */
const BLOCKS: Record<string, { eccPerBlock: number; blocks: number }> = {
  '1M': { eccPerBlock: 10, blocks: 1 },
  '2M': { eccPerBlock: 16, blocks: 1 },
  '3M': { eccPerBlock: 26, blocks: 1 },
  '4M': { eccPerBlock: 18, blocks: 2 },
  '5M': { eccPerBlock: 24, blocks: 2 },
  '6M': { eccPerBlock: 16, blocks: 4 },
  '7M': { eccPerBlock: 18, blocks: 4 },
  '8M': { eccPerBlock: 22, blocks: 4 },
  '9M': { eccPerBlock: 22, blocks: 5 },
  '10M': { eccPerBlock: 26, blocks: 5 },
  '11M': { eccPerBlock: 30, blocks: 5 },
  '12M': { eccPerBlock: 22, blocks: 8 },
  '13M': { eccPerBlock: 22, blocks: 9 },
  '3L': { eccPerBlock: 15, blocks: 1 },
  '4Q': { eccPerBlock: 26, blocks: 2 },
  '5H': { eccPerBlock: 22, blocks: 4 },
}

function readFormat(m: boolean[][]): { first: number; second: number } {
  const size = m.length
  const at = (x: number, y: number) => (m[y][x] ? 1 : 0)
  let first = 0
  const one: [number, number][] = []
  for (let i = 0; i <= 5; i++) one.push([8, i])
  one.push([8, 7], [8, 8], [7, 8])
  for (let i = 9; i < 15; i++) one.push([14 - i, 8])
  one.forEach(([x, y], i) => (first |= at(x, y) << i))
  let second = 0
  for (let i = 0; i < 8; i++) second |= at(size - 1 - i, 8) << i
  for (let i = 8; i < 15; i++) second |= at(8, size - 15 + i) << i
  return { first, second }
}

function readVersionBlocks(m: boolean[][]): [number, number] {
  const size = m.length
  let a = 0
  let b = 0
  for (let i = 0; i < 18; i++) {
    const p = size - 11 + (i % 3)
    const q = Math.floor(i / 3)
    a |= (m[q][p] ? 1 : 0) << i // (x = p, y = q)
    b |= (m[p][q] ? 1 : 0) << i // (x = q, y = p)
  }
  return [a, b]
}

/** Horner at α^power over GF(2⁸); zero for every power below the ecc length when the block is a
 *  codeword of the generator ∏(x − αⁱ). */
function syndrome(block: readonly number[], power: number): number {
  let alpha = 1
  for (let i = 0; i < power; i++) alpha = gfMultiply(alpha, 2)
  let acc = 0
  for (const c of block) acc = gfMultiply(acc, alpha) ^ c
  return acc
}

function decode(qr: QrMatrix): { text: string; ecc: EccLevel; mask: number } {
  const m = qr.modules
  const size = m.length
  const version = (size - 17) / 4
  const { first, second } = readFormat(m)
  expect(second, 'both copies of the format word agree').toBe(first)
  let found: { ecc: EccLevel; mask: number } | null = null
  for (const ecc of LEVELS) for (let mask = 0; mask < 8; mask++) if (formatWord(ecc, mask) === first) found = { ecc, mask }
  if (!found) throw new Error('format word matches no level and mask')
  if (version >= 7) {
    const [a, b] = readVersionBlocks(m)
    expect(a).toBe(versionWord(version))
    expect(b).toBe(versionWord(version))
  }

  const { isFunction } = functionPatterns(version, found.ecc)
  const positions = codewordPositions(size, isFunction)
  expect(positions.length, 'every data module is visited once').toBe(rawDataModules(version))
  const rawCodewords = Math.floor(rawDataModules(version) / 8)
  const read = positions.map(([x, y]) => (m[y][x] !== maskAt(found!.mask, x, y) ? 1 : 0))
  const codewords: number[] = []
  for (let i = 0; i < rawCodewords; i++) {
    let byte = 0
    for (let j = 0; j < 8; j++) byte = (byte << 1) | read[i * 8 + j]
    codewords.push(byte)
  }

  const spec = BLOCKS[`${version}${found.ecc}`]
  if (!spec) throw new Error(`no block table for ${version}${found.ecc} in this test`)
  const numShort = spec.blocks - (rawCodewords % spec.blocks)
  const shortLen = Math.floor(rawCodewords / spec.blocks)
  const blocks = Array.from({ length: spec.blocks }, () => new Array<number>(shortLen + 1).fill(-1))
  let k = 0
  for (let i = 0; i <= shortLen; i++) {
    for (let j = 0; j < spec.blocks; j++) {
      if (i === shortLen - spec.eccPerBlock && j < numShort) continue
      blocks[j][i] = codewords[k++]
    }
  }
  expect(k).toBe(rawCodewords)
  const data: number[] = []
  blocks.forEach((block, j) => {
    const full = j < numShort ? block.filter((_, i) => i !== shortLen - spec.eccPerBlock) : block
    for (let p = 0; p < spec.eccPerBlock; p++) expect(syndrome(full, p), `block ${j} syndrome ${p}`).toBe(0)
    data.push(...full.slice(0, full.length - spec.eccPerBlock))
  })

  const bits = data.flatMap((b) => [7, 6, 5, 4, 3, 2, 1, 0].map((s) => (b >>> s) & 1))
  const take = (n: number, from: number) => bits.slice(from, from + n).reduce((acc, b) => (acc << 1) | b, 0)
  expect(take(4, 0), 'byte mode').toBe(4)
  const countLen = version <= 9 ? 8 : 16
  const count = take(countLen, 4)
  const bytes: number[] = []
  for (let i = 0; i < count; i++) bytes.push(take(8, 4 + countLen + i * 8))
  return { text: Buffer.from(bytes).toString('utf8'), ...found }
}

// ── the standard's numbers ────────────────────────────────────────────────

describe('QR capacity, format and version words (ISO/IEC 18004 tables)', () => {
  it('data codewords per version and level', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map((v) => dataCodewords(v, 'M'))).toEqual([16, 28, 44, 64, 86, 108, 124, 154, 182, 216, 254, 290, 334, 365, 415])
    expect([1, 2, 3, 4, 5].map((v) => dataCodewords(v, 'L'))).toEqual([19, 34, 55, 80, 108])
    expect([1, 2, 3, 4, 5].map((v) => dataCodewords(v, 'Q'))).toEqual([13, 22, 34, 48, 62])
    expect([1, 2, 3, 4, 5].map((v) => dataCodewords(v, 'H'))).toEqual([9, 16, 26, 36, 46])
  })

  it('total codewords', () => {
    expect([1, 2, 7, 10, 40].map((v) => Math.floor(rawDataModules(v) / 8))).toEqual([26, 44, 196, 346, 3706])
  })

  it('format words', () => {
    expect(formatWord('L', 0)).toBe(0b111011111000100)
    expect(formatWord('M', 0)).toBe(0b101010000010010)
    expect(formatWord('Q', 0)).toBe(0b011010101011111)
    expect(formatWord('H', 0)).toBe(0b001011010001001)
    expect(formatWord('L', 1)).toBe(0b111001011110011)
    expect(ECC.M.formatBits).toBe(0)
  })

  it('version words', () => {
    expect(versionWord(7)).toBe(0x07c94)
    expect(versionWord(8)).toBe(0x085bc)
    expect(versionWord(10)).toBe(0x0a4d3)
    expect(versionWord(40)).toBe(0x28c69)
  })

  it('alignment pattern centres', () => {
    expect(alignmentPositions(1)).toEqual([])
    expect(alignmentPositions(2)).toEqual([6, 18])
    expect(alignmentPositions(7)).toEqual([6, 22, 38])
    expect(alignmentPositions(32)).toEqual([6, 34, 60, 86, 112, 138])
    expect(alignmentPositions(40)).toEqual([6, 30, 58, 86, 114, 142, 170])
  })

  it('Reed–Solomon: the published HELLO WORLD 1-M vector', () => {
    const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17]
    expect(rsRemainder(data, rsDivisor(10))).toEqual([196, 35, 39, 119, 235, 215, 231, 226, 93, 23])
  })
})

// ── round trips ──────────────────────────────────────────────────────────

const OTPAUTH =
  'otpauth://totp/Exchange%20of%20AI:northwind-engineer%40northwind.example?secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXPJBSW&issuer=Exchange%20of%20AI&digits=6&period=30'

describe('QR round trip: what is drawn reads back as the input', () => {
  it.each([
    ['a short string', 'Exchange of AI'],
    ['an otpauth link', OTPAUTH],
    ['Turkish, as UTF-8', 'İki adımlı giriş · Güvenlik'],
    ['a version-7+ string (version bits)', `${OTPAUTH}&x=${'A'.repeat(40)}`],
    ['a multi-block, mixed-length string', `${OTPAUTH}${'z'.repeat(120)}`],
  ])('%s', (_name, text) => {
    const qr = encodeQr(text)
    expect(qr.size).toBe(qr.version * 4 + 17)
    const out = decode(qr)
    expect(out.text).toBe(text)
    expect(out.ecc).toBe('M')
    expect(out.mask).toBe(qr.mask)
  })

  it('every mask decodes', () => {
    for (let mask = 0; mask < 8; mask++) expect(decode(encodeQr(OTPAUTH, 'M', mask)).mask).toBe(mask)
  })

  it('every level decodes', () => {
    const text = 'x'.repeat(40)
    const versions: Record<EccLevel, number> = { L: 3, M: 3, Q: 4, H: 5 }
    for (const ecc of LEVELS) {
      const qr = encodeQr(text, ecc)
      expect(qr.version).toBe(versions[ecc])
      const out = decode(qr)
      expect(out.text).toBe(text)
      expect(out.ecc).toBe(ecc)
    }
  })

  it('the otpauth link fits a version a card can hold', () => {
    expect(encodeQr(OTPAUTH).version).toBeLessThanOrEqual(10)
  })
})

describe('<QrCode>: one inline SVG, nothing fetched', () => {
  it('draws a labelled image from a path, with a quiet zone, and no URL of any kind', () => {
    const html = renderToStaticMarkup(h(QrCode, { value: OTPAUTH, label: 'QR code for your authenticator app' }))
    const qr = encodeQr(OTPAUTH)
    expect(html).toMatch(/^<svg role="img" aria-label="QR code for your authenticator app"/)
    expect(html).toContain(`viewBox="0 0 ${qr.size + 8} ${qr.size + 8}"`)
    expect(html).not.toMatch(/<img|href=|src=|url\(/)
    expect(html, 'the secret is not written into the markup as text').not.toContain('JBSWY3DP')
    expect((html.match(/M\d+ \d+h1v1h-1z/g) ?? []).length).toBe(qr.modules.flat().filter(Boolean).length)
  })
})
