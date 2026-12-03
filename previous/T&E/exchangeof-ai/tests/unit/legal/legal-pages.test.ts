/* The four legal pages' words and sections (Round 4 · Part 3 · Stage A, lane L11; CONNECT LIST row 38).

   app/[locale]/legal/_parts/sections.ts lists each document's sections; messages/{en,tr}/legal.json carries their
   words. A section that the list declares but the messages lack would render as its own key path (inv-24 reads
   `t(...)` call sites, but these keys are built from the list), so this test holds the two together:

     · every declared section has its title, and its `p1 .. pn` (drafted) or its `covers` (pending), in BOTH locales —
       and the messages carry nothing the list does not declare;
     · every sentence is at most fifteen words and no value carries a digit (the house rule for customer copy; the
       `legal` namespace is outside the customer lists in plain-words.ts, so it is held here);
     · a document with no pending section is a deliberate change: counsel approving a text changes this file too;
     · each route key opens the page file that renders that document, and the footer has its four labels. */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { LEGAL_KINDS, LEGAL_SECTIONS, isPending } from '@/app/[locale]/legal/_parts/sections'
import { routes } from '@/lib/routes'
import { sentences, wordCount } from '../messages/sentences'

type Tree = { [k: string]: string | Tree }
type Locale = 'en' | 'tr'
const ROOT = process.cwd()
const load = (l: Locale): Tree => JSON.parse(readFileSync(join(ROOT, 'messages', l, 'legal.json'), 'utf8')) as Tree
const leaves = (t: Tree, p = ''): [string, string][] =>
  Object.entries(t).flatMap(([k, v]) => (typeof v === 'string' ? [[`${p}${k}`, v] as [string, string]] : leaves(v, `${p}${k}.`)))
const sectionOf = (tree: Tree, kind: string, id: string) => ((tree[kind] as Tree).sections as Tree)[id] as Tree | undefined

describe.each([['en'], ['tr']] as const)('legal.json · %s', (locale) => {
  const tree = load(locale)

  it.each(LEGAL_KINDS.map((k) => [k]))('%s: every declared section has its words, and nothing else is there', (kind) => {
    const expected = new Set<string>([`${kind}.title`])
    for (const s of LEGAL_SECTIONS[kind]) {
      expected.add(`${kind}.sections.${s.id}.title`)
      if (isPending(s)) expected.add(`${kind}.sections.${s.id}.covers`)
      else for (let i = 1; i <= s.paragraphs; i++) expected.add(`${kind}.sections.${s.id}.p${i}`)
    }
    const actual = new Set(leaves(tree[kind] as Tree, `${kind}.`).map(([k]) => k))
    expect([...expected].filter((k) => !actual.has(k)), 'declared but missing').toEqual([])
    expect([...actual].filter((k) => !expected.has(k)), 'written but never declared').toEqual([])
    for (const s of LEGAL_SECTIONS[kind]) expect(sectionOf(tree, kind, s.id), s.id).toBeDefined()
  })

  it('every sentence is at most fifteen words and no value carries a digit', () => {
    const long: string[] = []
    const digits: string[] = []
    for (const [key, value] of leaves(tree)) {
      if (/\d/.test(value)) digits.push(key)
      for (const sentence of sentences(value)) if (wordCount(sentence) > 15) long.push(`${key} (${wordCount(sentence)})`)
    }
    expect(long).toEqual([])
    expect(digits).toEqual([])
  })

  it('the footer and the shared words are all there', () => {
    const keys = new Set(leaves(tree).map(([k]) => k))
    for (const k of LEGAL_KINDS) {
      expect(keys.has(`footer.${k}`), `footer.${k}`).toBe(true)
      expect(keys.has(`shared.names.${k}`), `shared.names.${k}`).toBe(true)
    }
    for (const k of ['contents', 'draftNote', 'pending', 'pendingLine', 'covers', 'others', 'questionsTitle', 'questions', 'questionsLink']) {
      expect(keys.has(`shared.${k}`), `shared.${k}`).toBe(true)
    }
  })
})

describe('the documents', () => {
  it('EN and TR carry the same keys', () => {
    expect(leaves(load('tr')).map(([k]) => k).sort()).toEqual(leaves(load('en')).map(([k]) => k).sort())
  })

  it.each(LEGAL_KINDS.map((k) => [k]))('%s: section ids are unique, and at least one section waits for counsel', (kind) => {
    const ids = LEGAL_SECTIONS[kind].map((s) => s.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(LEGAL_SECTIONS[kind].some(isPending), 'a text with no pending section means counsel approved it: change this test with the connect list row').toBe(true)
  })

  it.each(LEGAL_KINDS.map((k) => [k]))('%s: the route key opens the page that renders this document', (kind) => {
    expect(routes.legal[kind]).toBe(`/legal/${kind}`)
    const file = join(ROOT, 'app', '[locale]', 'legal', kind, 'page.tsx')
    expect(existsSync(file)).toBe(true)
    expect(readFileSync(file, 'utf8')).toContain(`kind="${kind}"`)
  })

  it('the route group holds exactly the four documents', () => {
    expect(Object.keys(routes.legal)).toEqual([...LEGAL_KINDS])
  })
})
