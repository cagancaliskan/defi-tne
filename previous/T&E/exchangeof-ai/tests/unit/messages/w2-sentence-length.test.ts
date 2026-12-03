/* Wave 2's words are short (BUILD-SPEC §3.11 item 3, amended by DECISIONS-SPEC §3.4; W2 closing
   gate, 25 Sep 2026).

   The founder's rule is radical simplicity — "even a dumbass must be able to use it" — and the
   Wave 2 surfaces (Home, the Market by role, Sell, Buy, the sheets, the authority controls, the
   one-person and personal variants, the terms check, the buyer's confirmation) were written to one
   budget: every sentence at most FIFTEEN words, and none carrying a copy-gate word
   (scripts/copy-gate/deny.ts). `lint:copy` already reads every message for the deny list; this
   file pins the two together over the Wave 2 namespaces, so a later edit that grows a sentence
   fails here by name.

   Counting: a sentence ends at `.`, `!`, `?` or `…` followed by a space, or at a line break; a
   `{placeholder}` counts as one word, and so does a rich-text tag (`<cap></cap>` renders one
   number). Legal texts are excluded — their words are counsel's, not ours to shorten. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { DENY, PATTERNS } from '@/scripts/copy-gate/deny'
import { isAllowed } from '@/scripts/copy-gate/allowlist'
import { sentences, wordCount } from './sentences'

type Tree = { [k: string]: string | Tree }
const load = (locale: string, ns: string): Tree => JSON.parse(readFileSync(join(process.cwd(), 'messages', locale, `${ns}.json`), 'utf8')) as Tree
const leaves = (t: Tree, p = ''): [string, string][] =>
  Object.entries(t).flatMap(([k, v]) => (typeof v === 'string' ? [[`${p}${k}`, v] as [string, string]] : leaves(v, `${p}${k}.`)))

/** The Wave 2 scopes: a full key, or a prefix ending in `*` (`settings.members.solo*`). */
const SCOPES = [
  'common.work',
  'market-common.capacity',
  'market-common.offers',
  'market-common.whoActs',
  'market-common.header',
  'market-common.views',
  'market-common.rows',
  'market-common.money',
  'market-common.personalPending',
  'market-buyer.buy',
  'market-buyer.ask',
  'market-buyer.activitySheet',
  'market-buyer.request',
  'transfers.sheet',
  'transfers.documents',
  'transfers.buyerConfirm',
  'market-seller.sell',
  'register.home',
  'settings.members.authority',
  'settings.members.solo*',
  'settings.buyerConfirm',
  'compliance.terms',
  'charts.access',
  'charts.link',
  // Wave 5 (W5-C, 26 Sep 2026; w5-staff-lists.md §8, §9.1): the staff work lists and their sheets
  // are held to the same budget.
  'common.staff',
  'desk.today',
  'desk.nav',
  'compliance.todo',
  'admin.health',
  'index.today',
  'index.pack',
  'provider.requests',
] as const

/** Legal texts: the words a person signs. Counsel's, never shortened here. */
const LEGAL = [
  /^transfers\.buyerConfirm\.act\./,
  /^market-seller\.sell\.terms\.(confirm|confirmPersonal|finality|finalityPersonal)$/,
]

const inScope = (key: string): boolean =>
  SCOPES.some((s) => (s.endsWith('*') ? key.startsWith(s.slice(0, -1)) : key === s || key.startsWith(`${s}.`)))

function entries(locale: 'en' | 'tr'): [string, string][] {
  const namespaces = [...new Set(SCOPES.map((s) => s.split('.')[0]))]
  return namespaces.flatMap((ns) => leaves(load(locale, ns)).map(([k, v]) => [`${ns}.${k}`, v] as [string, string])).filter(([k]) => inScope(k) && !LEGAL.some((r) => r.test(k)))
}

// The counter lives in ./sentences (W7-L1), shared with customer-sentences.test.ts; re-exported
// here so an earlier import of it from this file keeps working.
export { sentences, wordCount }

const WORDY = /[\p{L}\p{N}_]/u

describe('Wave 2 copy: every sentence at most fifteen words, and no copy-gate word', () => {
  it.each([['en'], ['tr']] as const)('%s: finds the Wave 2 messages (the scan is not empty)', (locale) => {
    const found = entries(locale)
    expect(found.length).toBeGreaterThan(150)
    for (const scope of ['common.work', 'market-seller.sell', 'register.home', 'settings.members.authority', 'transfers.sheet', 'common.staff', 'desk.today', 'compliance.todo', 'admin.health', 'index.today', 'provider.requests']) {
      expect(found.some(([k]) => k.startsWith(scope)), scope).toBe(true)
    }
  })

  it.each([['en'], ['tr']] as const)('%s: no sentence runs past fifteen words', (locale) => {
    const long: string[] = []
    for (const [key, value] of entries(locale)) for (const s of sentences(value)) if (wordCount(s) > 15) long.push(`${key} (${wordCount(s)}): ${s}`)
    expect(long).toEqual([])
  })

  it.each([['en'], ['tr']] as const)('%s: no sentence carries a copy-gate word', (locale) => {
    const hits: string[] = []
    for (const [key, value] of entries(locale)) {
      const file = `messages/${locale}/${key.split('.')[0]}.json`
      const lower = value.toLowerCase()
      for (const { s } of DENY) {
        const needle = s.toLowerCase()
        for (let i = lower.indexOf(needle); i !== -1; i = lower.indexOf(needle, i + 1)) {
          const before = i === 0 ? ' ' : value[i - 1]!
          const after = value[i + s.length] ?? ' '
          const bounded = !WORDY.test(before) && (!WORDY.test(after) || !/\p{L}$/u.test(s))
          if (bounded && !isAllowed(file, value, i, s)) hits.push(`${key}: "${s}"`)
        }
      }
      for (const { re } of PATTERNS) {
        const m = new RegExp(re.source, re.flags.replace('g', '')).exec(value)
        if (m && !isAllowed(file, value, m.index, m[0])) hits.push(`${key}: ${re}`)
      }
    }
    expect(hits).toEqual([])
  })

  it('the counter is live: it counts a placeholder and a tag as one word each, and splits sentences', () => {
    expect(sentences('Done. We finish the rest.')).toEqual(['Done.', 'We finish the rest.'])
    expect(wordCount(sentences('Up to <cap></cap> are yours to sell, {name}.')[0]!)).toBe(8)
    const sixteen = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen.'
    expect(wordCount(sentences(sixteen)[0]!)).toBe(16)
  })
})
