/* A failed signed link answers a real HTTP 404, not a 200 carrying the not-found page
   (16 §8: revoked/expired ⇒ 404; `e2e/journeys/report.spec.ts` "revoked, expired and
   wrong-token links all answer 404"; `register.spec.ts` asserts the same after a revoke).

   Next's HTTP contract (node_modules/next/dist/docs/01-app/02-guides/streaming.md, "The HTTP
   contract"): once a Suspense fallback renders — and a `loading.tsx` IS a Suspense boundary
   around the page — the server has committed to `200 OK`; a `notFound()` thrown after that
   only swaps the streamed body. The report page awaits the token check, so any boundary at or
   above `app/r/[id]/page.tsx` turns every refused link into a 200. That is exactly what the
   wave-4 L-state `app/r/[id]/loading.tsx` did (curl on :3000: 200 for revoked, expired and
   `/r/not-a-uuid`; 404 again once the file was removed).

   Rendering is not available to a unit test, so the invariant is asserted on the route tree:
   no `loading.tsx` and no `<Suspense>` between the root of `/r/[id]` and the gate, and the
   page calls `notFound()` before it returns any markup. */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = process.cwd()
const DIRS = ['app', 'app/r', 'app/r/[id]']

describe('/r/[id] refuses with a real 404 status', () => {
  it.each(DIRS)('no loading.tsx boundary in %s (it would commit 200 before the token check)', (dir) => {
    expect(existsSync(join(ROOT, dir, 'loading.tsx'))).toBe(false)
  })

  it.each(['layout.tsx', 'page.tsx'])('app/r/[id]/%s opens no Suspense boundary', (file) => {
    expect(readFileSync(join(ROOT, 'app/r/[id]', file), 'utf8')).not.toMatch(/<Suspense\b|from 'react'.*Suspense/)
  })

  /* 21 Sep 2026 — the assertion is now "no report CONTENT before the gate", not "no markup".
     `rate_limited` returns its own bilingual page ABOVE the gate, deliberately: the throttle
     bucket is keyed on the report id and taken before the row is read, so a perfectly valid
     link that is merely busy used to get the 404 that says it is dead. That return renders
     no `vm` and cannot leak a report. Everything the 404 rule is actually about — revoked,
     expired, wrong token, unknown id (16 §8) — still goes through `notFound()` below it. */
  it('renders no report content before the verdict gate', () => {
    const src = readFileSync(join(ROOT, 'app/r/[id]/page.tsx'), 'utf8')
    const gate = src.search(/if \(verdict !== 'ok' \|\| !vm\) notFound\(\)/)
    expect(gate, 'the verdict gate is present').toBeGreaterThan(-1)
    expect(src.search(/<ReportDocument\b/), 'the report itself renders after the gate').toBeGreaterThan(gate)
  })

  it('the only thing returned before the gate is the throttle page, and it carries no report', () => {
    const src = readFileSync(join(ROOT, 'app/r/[id]/page.tsx'), 'utf8')
    const gate = src.search(/if \(verdict !== 'ok' \|\| !vm\) notFound\(\)/)
    const before = src.slice(0, gate)
    /* The throttle's own return sits one level in, inside its `if`; the `.map` callback
       below it is deeper still. Anchoring on that depth is what makes this count the page's
       early exits rather than every `return (` in the file. */
    const returns = [...before.matchAll(/\n {4}return \(/g)]
    expect(returns.length, 'exactly one early return from the page itself').toBe(1)
    expect(before).toMatch(/verdict === 'rate_limited'/)
    // it must not reach into the view model — there is none to reach into
    expect(before).not.toMatch(/\bvm\./)
  })
})
