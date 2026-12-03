/* The L state is a router state, so it is asserted over the route tree, not over a render.

   docs/design/panel/product.md §0 defines the five standard page states once and says
   "each page below names only its specifics"; the plan's Page map ("states E0 / L / ERR /
   REF / SUPPRESSED defined once") makes them the states every route under /[locale]/…
   renders. E0/ERR/REF/SUPPRESSED are components a page reaches for. L is not: in the App
   Router a segment shows no interim UI at all unless a `loading.tsx` at or above it creates
   the Suspense boundary.

   At the time this test was written 3 of 131 page.tsx routes had one (E-transfers'), and
   there was not a single <Suspense> in app/ — so ~128 routes silently had no L state.
   app/[locale]/loading.tsx was added as the boundary that covered them all.

   It is gone (21 Oct 2026). One Suspense boundary over the whole locale tree makes Next commit
   200 when streaming starts, so the catch-all's notFound() — every mistyped address — answered
   200 with the 404 page inside it (found on the live site, 20 Oct 2026). Every data page now has
   its own loading.tsx (tests/perimeter/loading-states.test.ts, rule 1), so the fallback covered
   only pages that are exempt on purpose. This test now holds the other side: no tree-wide
   boundary, and every page without one of its own is one that perimeter test names, or one that
   renders nothing. */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'

const APP = join(process.cwd(), 'app')
const LOCALE_ROOT = join(APP, '[locale]')

function walk(dir: string, hits: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, hits)
    else if (name === 'page.tsx') hits.push(p)
  }
  return hits
}

function hasFile(dir: string, name: string): boolean {
  try {
    return statSync(join(dir, name)).isFile()
  } catch {
    return false
  }
}

/** The nearest `loading.tsx` at or above this page's own segment, as Next resolves it. */
function nearestLoading(pagePath: string): string | null {
  let dir = pagePath.slice(0, pagePath.lastIndexOf(sep))
  for (;;) {
    if (hasFile(dir, 'loading.tsx')) return relative(process.cwd(), join(dir, 'loading.tsx'))
    if (dir === APP || dir.length <= APP.length) return null
    dir = dir.slice(0, dir.lastIndexOf(sep))
  }
}

describe('page states — L (product.md §0; plan Page map)', () => {
  const pages = walk(LOCALE_ROOT)

  it('there is a route tree to check', () => {
    // B1-R (26 Sep 2026) retired 28 customer pages into sheets, views and sections; Wave 5 retired
    // seven staff pages into sheets and added /desk/reports (the Weekly review); W6-R retired 47
    // staff pages into views and sheets.
    expect(pages.length).toBeGreaterThan(45)
  })

  it('every route without a loading.tsx is one the loading-states perimeter excuses by name, or renders nothing', () => {
    const perimeter = readFileSync(join(process.cwd(), 'tests', 'perimeter', 'loading-states.test.ts'), 'utf8')
    const rendersNothing = (src: string) => !/<[A-Za-z][\w.]*[\s/>]/.test(src) && /\b(redirect|notFound|permanentRedirect)\(/.test(src)
    const naked = pages
      .filter((p) => nearestLoading(p) === null)
      .map((p) => relative(process.cwd(), p).split(sep).join('/'))
      .filter((p) => !perimeter.includes(`'${p}'`) && !rendersNothing(readFileSync(join(process.cwd(), p), 'utf8')))
    expect(naked, `these routes render no L state — add a loading.tsx beside the page:\n${naked.join('\n')}`).toEqual([])
  })

  it('there is no tree-wide boundary: app/[locale]/loading.tsx would turn every 404 into a 200', () => {
    expect(hasFile(LOCALE_ROOT, 'loading.tsx')).toBe(false)
  })

  /* The evidence pack: its own boundary sits below the market workspace's (market/loading.tsx),
     so resolving to its own proves the nearer one wins. It was /market/invoices until M4
     (23 Sep 2026) deleted that page into the workspace's Money tab. */
  it('a package that wants a closer boundary still gets one (nearest wins)', () => {
    const evidence = pages.find((p) => p.includes(join('market', 'evidence', '[packId]')))
    expect(evidence).toBeDefined()
    expect(hasFile(join(LOCALE_ROOT, '(customer)', 'market'), 'loading.tsx')).toBe(true)
    expect(nearestLoading(evidence as string)).toContain(join('market', 'evidence', '[packId]', 'loading.tsx'))
  })
})
