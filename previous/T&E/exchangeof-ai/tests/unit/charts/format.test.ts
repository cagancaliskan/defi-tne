/* lib/fmt/plot.ts — charts spec §5.1 and §8.1: the canvas and axis strings are fmt-v0's bytes,
   U+2212 for a minus, a string for EVERY tick-mark type, and byte-identical under en_US and tr_TR.

   THE LOCALE HALF. The spec asks for this file to run under `LC_ALL=tr_TR.UTF-8` in
   `pnpm test:golden`; that script is package.json's (P0) and lists its files explicitly. So the
   proof is made here instead: the same vector (./format-vector.ts) is computed in this process and
   in two child processes started with LC_ALL=en_US.UTF-8 and LC_ALL=tr_TR.UTF-8, and all three
   must agree byte for byte. Each child also reports how its ambient locale groups 1234.5, which
   proves the Turkish run really was Turkish ("1.234,5") — otherwise the comparison would be two
   English runs agreeing with each other. */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { MINUS } from '@/lib/fmt/fmt-v0'
import { TICK_MARK, isoOfTime, plotDate, plotLabel, plotTick, plotY } from '@/lib/fmt/plot'
import { formatVector } from './format-vector'

const ROOT = join(__dirname, '..', '..', '..')

const EXPECTED: Record<string, string> = {
  'label $/PTU-mo': '$118.40',
  'label negative': `${MINUS}$4.80`,
  'label USD grouped': '$1,250,000.50',
  'label TRY rate': 'TRY 71.23',
  'label half-even': '$2.18',
  'label %': '29.0%',
  'label ×': '1.20×',
  'label dTPM': '1,200',
  'label per unit': '12.2900',
  'label count': '1,234',
  'label negative zero': '$0.00',
  'label NaN': '—',
  'num RSI': '61.4',
  'num indexed': '104.2',
  'num negative': `${MINUS}1,234.57`,
  'num Infinity': '—',
  'pct up': '+4.2%',
  'pct down': `${MINUS}3.1%`,
  'pct zero': '0.0%',
  'pct rounds to zero': '0.0%',
  'pct large': '+12,345.7%',
  count: '1,234',
  'count between': '4',
  'count half-even': '2',
  date: '2 Sep 2026',
  'tick Year': '2026',
  'tick Month': 'Sep',
  'tick DayOfMonth': '2 Sep',
  'tick Time': '2 Sep',
  'tick TimeWithSeconds': '2 Sep',
  'tick unknown': '2 Sep',
  'time string': '2026-09-02',
  'time business day': '2026-09-02',
  'time seconds': '2026-09-02',
  y: '118.4',
}

function childRun(locale: string): { probe: string; vector: [string, string][] } {
  const out = execFileSync(join(ROOT, 'node_modules', '.bin', 'tsx'), [join(__dirname, 'format-vector.ts')], {
    cwd: ROOT,
    env: { ...process.env, LC_ALL: locale, LANG: locale },
    encoding: 'utf8',
    timeout: 60_000,
  })
  return JSON.parse(out) as { probe: string; vector: [string, string][] }
}

describe('plot strings are fmt-v0 bytes', () => {
  it('every entry of the vector prints exactly what fmt-v0 prints', () => {
    expect(Object.fromEntries(formatVector())).toEqual(EXPECTED)
  })

  it('a minus is U+2212, never a hyphen, and never parentheses', () => {
    for (const [name, s] of formatVector()) {
      expect(s, name).not.toMatch(/^-|\(/)
    }
    expect(plotLabel(-4.8, 'USD', 2).startsWith('−')).toBe(true)
  })

  it('plotTick returns a string for EVERY tick-mark type', () => {
    for (const type of [...Object.values(TICK_MARK), -1, 5, 1.5]) {
      const s = plotTick('2026-12-31', type)
      expect(typeof s, String(type)).toBe('string')
      expect(s.length, String(type)).toBeGreaterThan(0)
    }
    expect(plotTick('2027-01-01', TICK_MARK.Year)).toBe('2027')
  })

  it('a malformed value or date throws; a non-finite number never does', () => {
    expect(() => plotY('abc')).toThrow()
    expect(() => plotY('Infinity')).toThrow()
    expect(() => plotDate('2026-9-2')).toThrow()
    for (const bad of ['2026-02-30', '2026-13-01', 'x', null, undefined, Number.NaN, { year: 2026, month: 13, day: 1 }, { year: '2026', month: 9, day: 2 }]) {
      expect(() => isoOfTime(bad), JSON.stringify(bad)).toThrow()
    }
    expect(plotLabel(Number.NEGATIVE_INFINITY, '%', 1)).toBe('—')
  })
})

describe('EN and TR render identical strings', () => {
  it('the vector is byte-identical in this process, under en_US.UTF-8 and under tr_TR.UTF-8', () => {
    const here = JSON.stringify(formatVector())
    const en = childRun('en_US.UTF-8')
    const tr = childRun('tr_TR.UTF-8')
    expect(en.probe).toBe('1,234.5')
    expect(tr.probe).toBe('1.234,5')
    expect(JSON.stringify(en.vector)).toBe(here)
    expect(JSON.stringify(tr.vector)).toBe(here)
  }, 120_000)

  it('the module reads no ambient locale and never imports the engine', () => {
    const src = readFileSync(join(ROOT, 'lib', 'fmt', 'plot.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
    expect(src).not.toMatch(/\bIntl\b|toLocale|localeCompare/)
    expect(src).not.toMatch(/from\s+['"]lightweight-charts/)
    expect(src).not.toMatch(/\bnew\s+Date\b|Date\.now/)
  })
})
