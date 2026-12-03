/* Every `method: '#…'` anchor used anywhere in the app resolves on /[locale]/method
   (critic B18), and every anchor the page carries has copy in both locales. */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import enMethod from '@/messages/en/method.json'
import trMethod from '@/messages/tr/method.json'
import { METHOD_ANCHORS, METHOD_NOTES } from '@/lib/report/method-anchors'

function walk(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    if (f === 'node_modules' || f.startsWith('.')) continue
    const p = join(dir, f)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(ts|tsx)$/.test(f)) out.push(p)
  }
  return out
}

describe('/method anchors', () => {
  it('resolve every Figure.method anchor used in app, components, lib, content', () => {
    const used = new Set<string>()
    for (const root of ['app', 'components', 'lib', 'content']) {
      for (const f of walk(join(process.cwd(), root))) {
        const src = readFileSync(f, 'utf8')
        for (const m of src.matchAll(/method:\s*['"`]#([A-Za-z0-9._-]+)['"`]/g)) used.add(m[1])
      }
    }
    const anchors: readonly string[] = METHOD_ANCHORS // a tuple since 22 Sep 2026; `includes` on it takes only its members
    const missing = [...used].filter((a) => !anchors.includes(a))
    expect(missing, `anchors used but not on /method: ${missing.join(', ')}`).toEqual([])
  })

  it('every reference note has copy in both locales', () => {
    for (const id of METHOD_NOTES) {
      expect((enMethod.anchor as Record<string, string>)[id], `en ${id}`).toBeTruthy()
      expect((trMethod.anchor as Record<string, string>)[id], `tr ${id}`).toBeTruthy()
    }
  })

  /* The workspace's activity chart links its figures to `/method#market-activity-v0`
     (plan §2.5). A note in METHOD_NOTES is what the page renders as an element with that
     id, and it is in METHOD_ANCHORS, so `DataTable`'s `provenance.method` (typed by
     `MethodAnchor`) accepts it — the compiler and this test make the same promise. */
  it('carries the market activity note, as a reference note the page renders', () => {
    expect(METHOD_NOTES).toContain('market-activity-v0')
    const anchors: readonly string[] = METHOD_ANCHORS
    expect(anchors).toContain('market-activity-v0')
    expect(anchors.filter((a) => a === 'market-activity-v0')).toHaveLength(1)
    expect(new Set(anchors).size, 'an id rendered twice is not an anchor').toBe(anchors.length)
  })

  it('carries the words the corpus requires', () => {
    expect(enMethod.strand.unbacktested).toMatch(/unbacktested/)
    expect(enMethod.ref.assessment).toMatch(/assessment/)
  })
})
