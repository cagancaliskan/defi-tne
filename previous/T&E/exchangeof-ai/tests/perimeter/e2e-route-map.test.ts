/* The e2e route map, checked without a browser (SECURITY-R1 hand-off, 25 Sep 2026).

   e2e/routes.ts is the page map the smoke sweep walks, and it refuses to load when one of its
   tables names a key lib/routes.ts no longer has — but it only loads under Playwright, which
   runs a production build and a database reset first. A stale key (a route whose page was
   deleted — `devClock` was one) or a skip whose reason stopped being true (the ERR lookup was
   skipped as "not built yet" long after it was built) then waits for the next full e2e run to
   be found. These are the same checks, at unit speed:

     1. the map builds — every DYNAMIC / SUPPRESSIBLE / HANDLERS key is a route, every params
        key reaches its path, every retired key lands on a page the sweep knows;
     2. every route key names something that exists: a `page.tsx` or `route.ts` under
        app/[locale] (route groups ignored) for a page, one under app/ for `outside`;
     3. the ERR reference lookup is swept (its handler exists), and no key names the deleted
        dev clock. */
import { readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'

import { buildRoutes, type RouteSpec } from '../../e2e/routes'

const ROOT = process.cwd()

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else out.push(relative(ROOT, p).split(sep).join('/'))
  }
  return out
}

/** A served file's URL pattern: route groups dropped, `[x]` one segment, `[...x]` one or more. */
function patternOf(file: string, base: string): RegExp {
  const segs = file
    .slice(base.length)
    .replace(/\/(page\.tsx|route\.ts)$/, '')
    .split('/')
    .filter((s) => s !== '' && !/^\(.*\)$/.test(s))
  const body = segs
    .map((s) => (/^\[\.\.\..+\]$/.test(s) ? '.+' : /^\[.+\]$/.test(s) ? '[^/]+' : s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    .join('/')
  return new RegExp(`^/${body}/?$`)
}

const served = walk(join(ROOT, 'app')).filter((f) => /\/(page\.tsx|route\.ts)$/.test(f))
/* The locale's catch-all (`app/[locale]/[...rest]/page.tsx`) is the not-found page: it would
   match every path, so it proves nothing about any of them. */
const LOCALE_PAGES = served
  .filter((f) => f.startsWith('app/[locale]/') && !f.startsWith('app/[locale]/[...rest]/'))
  .map((f) => patternOf(f, 'app/[locale]'))
const OUTSIDE = served.filter((f) => !f.startsWith('app/[locale]/')).map((f) => patternOf(f, 'app'))

/** The spec's path with every `:param` replaced by a sample segment, query dropped. */
function concrete(spec: RouteSpec): string {
  return spec.path.split('?')[0].replace(/:([A-Za-z_]\w*)/g, 'sample')
}

describe('the e2e route map (e2e/routes.ts)', () => {
  const specs = buildRoutes()
  const pages = specs.filter((s) => !s.variant)

  it('builds: no table names a key lib/routes.ts dropped, and every param reaches its path', () => {
    expect(specs.length).toBeGreaterThan(100)
  })

  it('the matcher has teeth (negative controls): a deleted page matches nothing, a live one matches', () => {
    expect(LOCALE_PAGES.some((re) => re.test('/dev/clock'))).toBe(false)
    // W6-R: the clock and one deal retired (a 308 into Test tools and the deal sheet).
    expect(LOCALE_PAGES.some((re) => re.test('/admin/clock'))).toBe(false)
    expect(LOCALE_PAGES.some((re) => re.test('/desk/deals/sample'))).toBe(false)
    expect(LOCALE_PAGES.some((re) => re.test('/admin/tools'))).toBe(true)
    expect(LOCALE_PAGES.some((re) => re.test('/index/series/sample'))).toBe(true)
    expect(OUTSIDE.some((re) => re.test('/api/dev/clock'))).toBe(false)
    expect(OUTSIDE.some((re) => re.test('/api/errors/sample'))).toBe(true)
  })

  it('every page key under the locale is served by a page or route handler', () => {
    const missing = pages
      .filter((s) => s.locale === 'both' && !s.retired)
      .filter((s) => !LOCALE_PAGES.some((re) => re.test(concrete(s))))
      .map((s) => `${s.key} → ${s.path}`)
    expect(missing, 'a route key whose page is gone — remove the key (lib/routes.ts) with its e2e/routes.ts entries').toEqual([])
  })

  it('every key outside the locale is served under app/ (the Better Auth root is its catch-all)', () => {
    const missing = pages
      .filter((s) => s.locale === 'none')
      .filter((s) => !OUTSIDE.some((re) => re.test(concrete(s))) && !OUTSIDE.some((re) => re.test(`${concrete(s)}/sample`)))
      .map((s) => `${s.key} → ${s.path}`)
    expect(missing).toEqual([])
  })

  it('the ERR reference lookup is swept now that its handler exists, and the deleted dev clock is gone', () => {
    const errors = specs.find((s) => s.key === 'outside.errorReference')
    expect(errors, 'outside.errorReference is in the map').toBeDefined()
    expect(errors?.skip, 'nothing skips the ERR lookup any more').toBeUndefined()
    expect(errors?.expectStatus ?? 200, 'an unknown digest answers 200 { reference: null }').toBe(200)
    expect(specs.filter((s) => /devclock/i.test(s.key) || /\/dev\/clock\b/.test(s.path)).map((s) => s.key)).toEqual([])
  })
})
