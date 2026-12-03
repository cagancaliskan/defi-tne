/* EVERY CUSTOMER SENTENCE IS SHORT (Wave 7, W7-L1, 26 Sep 2026; w7-hold-line.md §7.2, plan §10
   "Customer strings with a sentence over 15 words: 262 → 0").

   The founder's rule is radical simplicity — "even a dumbass must be able to use it". Wave 2 held
   its own scopes to fifteen words a sentence (w2-sentence-length.test.ts); this holds EVERY
   namespace a customer or a provider reads, in both locales, with the same counter
   (./sentences). Legal texts are excluded (legal-keys.ts): their words are counsel's.

   What is still long at W7 start is SENTENCE_DEBT, key by key and locale by locale: a new long
   sentence fails, and so does a debt key that is now short (or gone) until it is deleted here.
   The debt can only shrink; plan §10's target is zero, reached on 12 Oct 2026 (docs/debt-register.md
   #75), so the list is empty and a long sentence anywhere in a customer namespace fails outright. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { isLegal } from './legal-keys'
import { CUSTOMER_NS } from './plain-words'
import { sentences, wordCount } from './sentences'

type Tree = { [k: string]: string | Tree }
type Locale = 'en' | 'tr'
const load = (locale: Locale, ns: string): Tree => JSON.parse(readFileSync(join(process.cwd(), 'messages', locale, `${ns}.json`), 'utf8')) as Tree
const leaves = (t: Tree, p = ''): [string, string][] =>
  Object.entries(t).flatMap(([k, v]) => (typeof v === 'string' ? [[`${p}${k}`, v] as [string, string]] : leaves(v, `${p}${k}.`)))

const MAX = 15

/** The keys with a sentence over fifteen words: EMPTY since 12 Oct 2026 (Round 4 · Part 2, debt #75).
 *  At W7 start there were EN 65, TR 24; the 64 EN and 23 TR keys left were rewritten in that round,
 *  EN and TR together, keys unchanged. A new long sentence fails; a key listed here must still be long. */
const SENTENCE_DEBT: Readonly<Record<Locale, readonly string[]>> = { en: [], tr: [] }

/** Every customer key, in one locale, legal texts aside. */
function entries(locale: Locale): [string, string][] {
  return CUSTOMER_NS.flatMap((ns) => leaves(load(locale, ns)).map(([k, v]) => [`${ns}.${k}`, v] as [string, string])).filter(([k]) => !isLegal(k))
}

/** The keys with a sentence over fifteen words, and the longest sentence of each. */
export function longKeys(locale: Locale): Map<string, number> {
  const out = new Map<string, number>()
  for (const [key, value] of entries(locale)) {
    const n = Math.max(0, ...sentences(value).map(wordCount))
    if (n > MAX) out.set(key, n)
  }
  return out
}

describe('every customer sentence is at most fifteen words (plan §10)', () => {
  it.each([['en'], ['tr']] as const)('%s: reads every customer namespace (the scan is not empty)', (locale) => {
    expect(entries(locale).length).toBeGreaterThan(1500)
  })

  it.each([['en'], ['tr']] as const)('%s: no sentence over fifteen words outside the debt', (locale) => {
    const debt = new Set(SENTENCE_DEBT[locale])
    const over = [...longKeys(locale)].filter(([k]) => !debt.has(k)).map(([k, n]) => `${k} (${n} words)`)
    expect(over).toEqual([])
  })

  it.each([['en'], ['tr']] as const)('%s: the debt only shrinks — every debt key is still long (a rewritten one is deleted here)', (locale) => {
    const long = longKeys(locale)
    expect(SENTENCE_DEBT[locale].filter((k) => !long.has(k))).toEqual([])
    expect(new Set(SENTENCE_DEBT[locale]).size).toBe(SENTENCE_DEBT[locale].length)
  })

  it('the debt is zero (debt-register #75): the list stays empty', () => {
    expect(SENTENCE_DEBT.en).toEqual([])
    expect(SENTENCE_DEBT.tr).toEqual([])
  })

  it('the counter is the shared one, and a legal text is not counted', () => {
    const sixteen = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen.'
    expect(wordCount(sentences(sixteen)[0]!)).toBe(16)
    expect(isLegal('market-buyer.nda.body')).toBe(true)
    expect(entries('en').some(([k]) => k === 'market-buyer.nda.body')).toBe(false)
  })
})
