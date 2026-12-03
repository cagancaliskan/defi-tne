/* THE BANNED WORDS, HELD (Wave 7, W7-L1, 26 Sep 2026; w7-hold-line.md §7.1–7.2).

   For every row of plain-words.ts, in both locales, over every namespace in its scope: the hits
   minus plain-words-allow.ts are empty — or, for a `debt` row, exactly its capped allow rows. The
   founder's three bans are here: "demo" everywhere, "Friday" everywhere (the staff page is
   "Weekly review", the customer's "Weekly summary"), and an officer word in anything a customer —
   a one-person company, a personal account — reads, their mail included.

   Also held here:
     · every allowance still names a key that exists and still carries its word (no stale hole),
       and a `legal` one is a key legal-keys.ts calls legal;
     · the glossary cannot lose a row: plan §6's table is parsed from the plan and every row maps
       to a registry row or to a reason it is kept;
     · legal-keys.ts covers every `legal` row of glossary-allow.ts and every LEGAL pattern of
       w2-sentence-length.test.ts, and each of its patterns still names a key;
     · negative controls: one string per row. */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { GLOSSARY_ALLOW } from './glossary-allow'
import { isLegal, LEGAL_KEYS, PROVISIONAL_LEGAL_KEYS } from './legal-keys'
import { C3_STATUS, CUSTOMER_NS, DEBT_CEILING, GLOSSARY_MAP, PLAIN_WORDS, STAFF_NS, type Scope, type WordRow } from './plain-words'
import { PLAIN_WORDS_ALLOW } from './plain-words-allow'
import { sentences, wordCount } from './sentences'

const ROOT = process.cwd()
type Tree = { [k: string]: string | Tree }
type Locale = 'en' | 'tr'
const load = (locale: Locale, ns: string): Tree => JSON.parse(readFileSync(join(ROOT, 'messages', locale, `${ns}.json`), 'utf8')) as Tree
const leaves = (t: Tree, p = ''): [string, string][] =>
  Object.entries(t).flatMap(([k, v]) => (typeof v === 'string' ? [[`${p}${k}`, v] as [string, string]] : leaves(v, `${p}${k}.`)))

const ALL_NS = readdirSync(join(ROOT, 'messages', 'en'))
  .filter((f) => f.endsWith('.json'))
  .map((f) => f.replace(/\.json$/, ''))
  .filter((ns) => ns !== 'dev')
/** Golden-pinned namespaces: only the founder bans reach them. */
const PINNED = ['method', 'report']

/** The namespaces a row reads. */
export function namespacesOf(row: Pick<WordRow, 'id' | 'scope'>): string[] {
  const by: Record<Scope, readonly string[]> = {
    customer: CUSTOMER_NS,
    'customer+mail': [...CUSTOMER_NS, 'mail'],
    staff: STAFF_NS,
    'staff+provider': [...STAFF_NS, 'provider'],
    everywhere: ALL_NS,
  }
  return by[row.scope].filter((ns) => row.id.startsWith('F-') || !PINNED.includes(ns))
}

/** What a word check reads: placeholders and empty tags become `W`, an ICU plural's head and
 *  selectors go (the words in its branches stay), and a tag's own markers go. */
export function normalise(value: string): string {
  return value
    .replace(/<(\w+)><\/\1>/g, ' W ')
    .replace(/<\/?\w+>/g, ' ')
    .replace(/\{\s*[\w.]+\s*,\s*(plural|select|selectordinal)\s*,/g, ' W ')
    .replace(/(=\d+|\b(zero|one|two|few|many|other))\s*\{/g, ' ')
    .replace(/\{[^{}]*\}/g, ' W ')
    .replace(/[{}]/g, ' ')
}

const entries = new Map<string, [string, string][]>()
function entriesOf(locale: Locale, ns: string): [string, string][] {
  const id = `${locale}:${ns}`
  if (!entries.has(id)) entries.set(id, leaves(load(locale, ns)).map(([k, v]) => [`${ns}.${k}`, v]))
  return entries.get(id)!
}

/** Every key a row hits in one locale, before any allowance. */
export function hitsOf(row: WordRow, locale: Locale): string[] {
  const pats = locale === 'en' ? row.en : row.tr
  if (!pats.length) return []
  const out: string[] = []
  for (const ns of namespacesOf(row)) {
    for (const [key, value] of entriesOf(locale, ns)) {
      if (row.exempt?.some((r) => r.test(key))) continue
      const text = normalise(value)
      if (pats.some((re) => re.test(text))) out.push(key)
    }
  }
  return out
}

const allowedFor = (id: string, locale: Locale) => PLAIN_WORDS_ALLOW.filter((a) => a.id === id && a.locale === locale)
const SCANNED = PLAIN_WORDS.filter((r) => r.heldBy !== 'glossary.test')
const LOCALES: Locale[] = ['en', 'tr']

describe('the banned words (plain-words.ts)', () => {
  it('the registry is well formed: one row per id, a replacement each, a ceiling for every debt row', () => {
    expect(new Set(PLAIN_WORDS.map((r) => r.id)).size).toBe(PLAIN_WORDS.length)
    for (const r of PLAIN_WORDS) {
      expect(r.instead.length, r.id).toBeGreaterThan(0)
      expect(r.en.length + r.tr.length, `${r.id}: a row with no pattern`).toBeGreaterThan(0)
      if (r.status === 'debt') expect(DEBT_CEILING[r.id], `${r.id}: a debt row needs its ceiling`).toBeTypeOf('number')
      if (r.status === 'counsel') expect(r.id.startsWith('C3-'), `${r.id}: only the C3 words wait for counsel`).toBe(true)
    }
    for (const id of Object.keys(DEBT_CEILING)) expect(PLAIN_WORDS.find((r) => r.id === id)?.status, `${id}: a ceiling for a row that is not debt`).toBe('debt')
    expect(PLAIN_WORDS.map((r) => r.id)).toEqual(expect.arrayContaining(['F-demo', 'F-friday', 'F-officer']))
  })

  for (const row of SCANNED) {
    it.each(LOCALES)(`${row.id} (${row.status}, ${row.scope}): %s`, (locale) => {
      const allowed = new Set(allowedFor(row.id, locale).map((a) => a.key))
      const left = hitsOf(row, locale).filter((k) => !allowed.has(k))
      if (row.status === 'counsel' && C3_STATUS === 'pending') {
        // Reported, not failed, until counsel answers (§7.1): the three C3 words stay.
        if (left.length) console.info(`plain-words · ${row.id} · ${locale}: ${left.length} key(s) held for counsel`)
        return
      }
      expect(left).toEqual([])
    })
  }

  it('a debt row holds exactly its ceiling: a new hit fails, a fixed one lowers the ceiling', () => {
    for (const [id, ceiling] of Object.entries(DEBT_CEILING)) {
      const debt = PLAIN_WORDS_ALLOW.filter((a) => a.id === id && a.reason === 'debt').length
      expect(debt, `${id}: ${debt} debt rows against a ceiling of ${ceiling} — lower DEBT_CEILING`).toBe(ceiling)
    }
    for (const a of PLAIN_WORDS_ALLOW.filter((x) => x.reason === 'debt')) {
      expect(PLAIN_WORDS.find((r) => r.id === a.id)?.status, `${a.key}: debt only on a debt row`).toBe('debt')
    }
  })

  it('every allowance names a key that exists, in its row\'s scope, and still carries the word — no stale hole', () => {
    const reasons = ['legal', 'sense', 'name', 'audience', 'debt']
    expect(new Set(PLAIN_WORDS_ALLOW.map((a) => `${a.id}|${a.locale}|${a.key}`)).size, 'no row twice').toBe(PLAIN_WORDS_ALLOW.length)
    for (const a of PLAIN_WORDS_ALLOW) {
      const row = PLAIN_WORDS.find((r) => r.id === a.id)
      expect(row, `${a.key}: names no registry row`).toBeDefined()
      expect(reasons).toContain(a.reason)
      expect(a.why.length, a.key).toBeGreaterThan(0)
      const ns = a.key.slice(0, a.key.indexOf('.'))
      expect(namespacesOf(row!), `${a.key}: outside ${a.id}'s scope`).toContain(ns)
      const value = new Map(entriesOf(a.locale, ns)).get(a.key)
      expect(value, `${a.locale}:${a.key} no longer exists`).toBeTypeOf('string')
      expect(hitsOf(row!, a.locale), `${a.locale}:${a.key} no longer carries ${a.id} — delete the allowance`).toContain(a.key)
      if (a.reason === 'legal') expect(isLegal(a.key), `${a.key}: 'legal' only for a legal-keys.ts key`).toBe(true)
    }
  })

  it('the glossary cannot lose a row: plan §6, parsed from the plan, maps row by row', () => {
    const plan = readFileSync(join(ROOT, 'docs', 'design', '2026-09-24-radical-simplification-plan.md'), 'utf8')
    const section = plan.slice(plan.indexOf('## 6. Language'), plan.indexOf('## 7. Templates'))
    const rows = section
      .split('\n')
      .filter((l) => l.startsWith('| ') && !l.startsWith('| Internal') && !l.startsWith('|---'))
      .map((l) => l.split('|')[1]!.trim())
    expect(rows.length, 'the plan §6 table').toBeGreaterThanOrEqual(38)
    const ids = new Set(PLAIN_WORDS.map((r) => r.id))
    for (const r of rows) {
      const m = GLOSSARY_MAP[r]
      expect(m, `plan §6 row "${r}": map it to a registry row or say why it is kept`).toBeDefined()
      expect((m!.ids?.length ?? 0) > 0 || !!m!.kept, r).toBe(true)
      for (const id of m!.ids ?? []) expect(ids.has(id), `${r}: ${id} is not a registry row`).toBe(true)
    }
    expect(Object.keys(GLOSSARY_MAP).filter((k) => !rows.includes(k)), 'a map row the plan no longer has').toEqual([])
  })

  it('the Wave 1 glossary rows are held by glossary.test.ts, which still exists', () => {
    expect(readFileSync(join(ROOT, 'tests', 'unit', 'messages', 'glossary.test.ts'), 'utf8')).toContain('the glossary holds in every customer and provider namespace')
    expect(PLAIN_WORDS.filter((r) => r.heldBy === 'glossary.test').map((r) => r.id)).toEqual(['G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7', 'G8'])
  })

  it('legal-keys.ts is the one list: it covers the glossary\'s legal rows and Wave 2\'s LEGAL patterns, and every pattern names a key', () => {
    for (const a of GLOSSARY_ALLOW.filter((x) => x.reason === 'legal')) expect(isLegal(a.key), `glossary-allow ${a.key}`).toBe(true)
    const w2 = readFileSync(join(ROOT, 'tests', 'unit', 'messages', 'w2-sentence-length.test.ts'), 'utf8')
    const start = w2.indexOf('const LEGAL = [')
    const block = w2.slice(start, w2.indexOf('\n]', start))
    const patterns = [...block.matchAll(/^\s*\/(.+)\/,?\s*$/gm)].map((m) => new RegExp(m[1]!))
    expect(patterns.length, 'W2 LEGAL patterns read').toBeGreaterThanOrEqual(2)
    const keys = ALL_NS.flatMap((ns) => entriesOf('en', ns).map(([k]) => k))
    for (const re of patterns) for (const k of keys.filter((x) => re.test(x))) expect(isLegal(k), `W2 LEGAL ${re}: ${k}`).toBe(true)
    for (const l of LEGAL_KEYS) expect(keys.some((k) => l.re.test(k)), `${l.re}: names no key any more`).toBe(true)
  })

  /* The provisional personal texts (Round 4 · Part 2, Q1) are exempt from every word check because
     they are legal keys; their own rule is the spec's: present in both locales, plain words (no
     banned word, no digit), a sentence at most fifteen words. Nothing else tests them, and counsel
     or L-AUTHORITY will edit them. */
  it('the provisional personal legal texts stay plain: both locales, no banned word, no digit, at most fifteen words a sentence', () => {
    for (const re of PROVISIONAL_LEGAL_KEYS) {
      for (const locale of LOCALES) {
        const hits = ALL_NS.flatMap((ns) => entriesOf(locale, ns)).filter(([k]) => re.test(k))
        expect(hits.length, `${locale}: ${re} names no key`).toBeGreaterThan(0)
        for (const [key, value] of hits) {
          expect(isLegal(key), `${key}: a provisional text is also a legal key`).toBe(true)
          expect(value, `${locale}:${key}: no digit`).not.toMatch(/\d/)
          for (const sentence of sentences(value)) {
            expect(wordCount(sentence), `${locale}:${key}: over fifteen words: ${sentence}`).toBeLessThanOrEqual(15)
          }
          for (const row of PLAIN_WORDS) {
            const pats = locale === 'en' ? row.en : row.tr
            expect(pats.some((p) => p.test(normalise(value))), `${locale}:${key}: carries ${row.id}`).toBe(false)
          }
        }
      }
      // Present in both locales under the same keys.
      const keysOf = (locale: Locale) => ALL_NS.flatMap((ns) => entriesOf(locale, ns)).map(([k]) => k).filter((k) => re.test(k)).sort()
      expect(keysOf('tr'), `${re}: the same keys in EN and TR`).toEqual(keysOf('en'))
    }
    // A key left off the provisional list is not skipped silently: every entry is in LEGAL_KEYS.
    expect(PROVISIONAL_LEGAL_KEYS.length).toBeGreaterThan(0)
  })

  it('the patterns bite (negative controls, one string per row)', () => {
    const SAMPLES: Record<string, { en?: string; tr?: string }> = {
      'F-demo': { en: 'Switch to the demo seat', tr: 'Demo hesabına geç' },
      'F-friday': { en: 'Open the Friday sheet', tr: 'Cuma tablosunu aç' },
      'F-officer': { en: 'Only your buyer officers open requests.', tr: 'İmza yetkilileriniz okur.' },
      'S-dashboards': { en: 'The Provider five' },
      G1: { en: 'a slice', tr: 'bir dilim' },
      G2: { en: 'lift the offer' },
      G3: { en: 'your seat', tr: 'koltuk' },
      G4: { en: 'stranded capacity', tr: 'atıl kapasite' },
      G5: { en: 'attested' },
      G6: { en: 'unbacktested' },
      G7: { en: 'an RFQ' },
      G8: { en: 'KYB', tr: 'KYB' },
      'G-print': { en: 'once printed', tr: 'baskıya çevir' },
      'G-listing': { en: 'your listings' },
      'G-allin': { en: 'the all-in price' },
      'G-evidence': { en: 'the evidence pack', tr: 'kanıt paketi' },
      'G-tranche': { en: 'the lock date is near' },
      'G-dtok': { en: 'per dTok' },
      'G-lease': { en: 'the lease screen' },
      'G-blast': { en: 'the blast radius' },
      'G-umbrella': { en: 'an umbrella commitment' },
      'G-ingest': { en: 'ingest runs', tr: 'veri alımı' },
      'G-venue': { en: 'the venue' },
      'G-tier': { en: 'your tier' },
      'G-cliff': { en: 'the Azure cliff' },
      'G-palette': { en: 'the command palette', tr: 'komut paleti' },
      'G-founder': { en: '[FOUNDER INPUT]', tr: '[FOUNDER INPUT]' },
      'C3-corridor': { en: 'the corridor', tr: 'koridor' },
      'C3-desk': { en: 'desk-brokered' },
      'C3-mirror': { en: 'mirror-intermediation' },
      'S-amber': { en: 'an amber hold', tr: 'kehribar' },
      'S-ladder': { en: 'the sanction ladder', tr: 'yaptırım merdiveni' },
      'S-tm': { en: 'TM alerts' },
      'S-tuning': { en: 'the tuning log' },
      'S-authority': { en: 'a consent authority' },
    }
    for (const r of PLAIN_WORDS) {
      const s = SAMPLES[r.id]
      expect(s, `${r.id}: a negative control`).toBeDefined()
      if (r.en.length) expect(r.en.some((re) => re.test(normalise(s!.en ?? ''))), `${r.id} en`).toBe(true)
      if (r.tr.length) expect(r.tr.some((re) => re.test(normalise(s!.tr ?? ''))), `${r.id} tr`).toBe(true)
    }
    const tier = PLAIN_WORDS.find((r) => r.id === 'G-tier')!
    expect(tier.en.some((re) => re.test(normalise('Your {tier} is set.'))), 'a placeholder is not the word').toBe(false)
    expect(normalise('{count, plural, one {# listing} other {# listings}}')).toContain('listings')
    expect(normalise('Up to <cap></cap> units')).toBe('Up to  W  units')
  })
})
