/* The L state on every route (WAVE4 item 3; product.md §0 page states E0 / L / ERR / REF /
   SUPPRESSED; the plan's Page map names them as the states every route renders).

   In the App Router a segment has no interim UI unless a `loading.tsx` creates the Suspense
   boundary. WAVE4's convention is that the ghost frame follows the page (table rows, tiles, a
   form), so the rule is per route, and it is static. There is NO tree-wide fallback any more
   (21 Oct 2026): app/[locale]/loading.tsx was one Suspense boundary over the whole locale tree,
   and Next commits 200 when streaming starts, so the catch-all's notFound() — every mistyped
   address — answered 200 with the 404 page inside it (found on the live site, 20 Oct 2026). The
   last describe block keeps a boundary from coming back above the pages that must answer 404.

     1. every `page.tsx` under `app/` that renders data has a `loading.tsx` in the SAME directory;
     2. the only exemptions are the (auth) sign-in pages and the catch-all 404, each listed
        below with its reason — an exemption for a page that is not there fails, so the list
        cannot outlive the pages it excuses;
     3. a page that renders nothing (its whole body is a redirect or `notFound()`) has no
        data to wait for and needs no boundary — detected, not listed;
     4. every `loading.tsx` is a ghost frame: not async, no data import, no figure component,
        and any motion is `.shimmer` — which carries a prefers-reduced-motion escape — never
        a bare Tailwind `animate-*` that inherited a default.

   It does not render anything; `e2e/journeys/smoke.spec.ts` is where pages are opened. */
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { code, repoFiles, ROOT } from '../helpers/perimeter'

/** Pages that render data but carry no loading.tsx on purpose. Keyed by page path. */
const EXEMPT: Record<string, string> = {
  'app/[locale]/(auth)/login/page.tsx':
    'sign-in: renders messages and a form, reads no row; a ghost frame would flash in front of the one field the visitor came for',
  'app/[locale]/(auth)/signup/page.tsx':
    'sign-in: renders messages, the static country list and a form; reads no row',
  'app/[locale]/(auth)/forgot/page.tsx':
    'sign-in: renders messages and a form; reads no row',
  // Round 3 · Stage 6 (lane B; plan Part 5a): /contact, the no-account form beside sign-up.
  'app/[locale]/(auth)/contact/page.tsx':
    'signed out like sign-up: renders messages and a form; reads no row and no session',
  'app/[locale]/(auth)/reset/[token]/page.tsx':
    'sign-in: renders messages and a form; the token is checked by the action on submit, not while rendering',
  'app/[locale]/(auth)/verify/[token]/page.tsx':
    'sign-in: renders messages and one button; it never reads the token — the action spends it on submit (SEC-L2), so there is nothing to wait for',
  // Round 4 · Part 2 (L-PRICES): the weekly prices email's two links, the frame of /verify/<token>.
  'app/[locale]/(auth)/subscribe/[token]/page.tsx':
    'signed out like /verify/<token>: renders messages and one button; it never reads the token — confirmPricesAction spends it on submit, so a mail scanner confirms nothing — and there is nothing to wait for',
  'app/[locale]/(auth)/unsubscribe/[token]/page.tsx':
    'signed out like /verify/<token>: renders messages and one button; it never reads the token — unsubscribePricesAction deletes the address on submit — and there is nothing to wait for',
  'app/[locale]/(auth)/mfa/page.tsx':
    'sign-in: renders messages and the factor prompt; reads no row',
  'app/[locale]/[...rest]/page.tsx':
    'catch-all: calls notFound() and renders app/[locale]/not-found.tsx; there is nothing to wait for, and with no loading.tsx at or above it the answer is a real 404',
  'app/[locale]/dev/reference/page.tsx':
    'the reference wall: dev-only (notFound() in production), force-static, and it reads no row — it renders four 21st.dev components with their own demo data so a rebuilt page can be held against them. There is nothing to wait for.',
  // Round 4 · Part 3 · Stage A (lane L1): the mock vendor's hosted page.
  'app/[locale]/dev/mock-hosted/[purpose]/page.tsx':
    "the mock hosted page: dev, e2e and a staging walkthrough only (404 in production), it reads no row — it renders a vendor's form from its query string (the ref and the return URL). There is nothing to wait for.",
  // Round 4 · Part 3 · Stage A (lane L11; CONNECT LIST row 38): the four legal texts.
  'app/[locale]/legal/privacy/page.tsx':
    "a legal text: static prose from messages/*/legal.json on /method's frame. Its only read is the shell's own (the session, for the menu around it); there is no table, figure or row to wait for, and a ghost frame would flash in front of a page of sentences.",
  'app/[locale]/legal/terms/page.tsx':
    "a legal text: static prose from messages/*/legal.json on /method's frame. Its only read is the shell's own (the session, for the menu around it); there is no table, figure or row to wait for, and a ghost frame would flash in front of a page of sentences.",
  'app/[locale]/legal/cookies/page.tsx':
    "a legal text: static prose from messages/*/legal.json on /method's frame. Its only read is the shell's own (the session, for the menu around it); there is no table, figure or row to wait for, and a ghost frame would flash in front of a page of sentences.",
  'app/[locale]/legal/kvkk/page.tsx':
    "a legal text: static prose from messages/*/legal.json on /method's frame. Its only read is the shell's own (the session, for the menu around it); there is no table, figure or row to wait for, and a ghost frame would flash in front of a page of sentences.",
  'app/r/[id]/page.tsx':
    'signed report link: a loading.tsx is a Suspense boundary, and Next commits 200 when streaming starts — a revoked or expired token would answer 200 with a not-found body instead of 404. tests/unit/report/link-status.test.ts asserts the boundary stays absent, and the page renders in one pass after the token gate.',
}

/** Data pages that still lack their loading.tsx, each with the package that owns the page.
 *  A ratchet, not an exemption: the list may only shrink — an entry that gains its
 *  loading.tsx fails until it is removed from here, and a page not on it fails outright. */
const PENDING: Record<string, string> = {
  'app/[locale]/dev/components/page.tsx': 'P0-scaffold — the dev gallery (notFound() in production) renders charts and figures',
}

/** Pages that must answer a real 404 in production: no loading.tsx may sit in their directory or any directory above
 *  them, or Next commits 200 before their notFound() runs. The catch-all is every mistyped address; the dev pages
 *  call notFound() in production. */
const MUST_404 = [
  'app/[locale]/[...rest]/page.tsx',
  'app/[locale]/dev/components/page.tsx',
  'app/[locale]/dev/reference/page.tsx',
  'app/[locale]/dev/mock-hosted/[purpose]/page.tsx',
]

/** A page that renders no element at all: its body only redirects or 404s. */
function rendersNothing(src: string): boolean {
  return !/<[A-Za-z][\w.]*[\s/>]/.test(src) && /\b(redirect|notFound|permanentRedirect)\(/.test(src)
}

const PAGES = repoFiles(['app'], ['.tsx']).filter((f) => f.endsWith('/page.tsx'))
const LOADINGS = repoFiles(['app'], ['.tsx']).filter((f) => f.endsWith('/loading.tsx'))
const hasLoading = (page: string) => existsSync(join(ROOT, dirname(page), 'loading.tsx'))

describe('L — every page that renders data has a loading.tsx beside it (product.md §0)', () => {
  it('finds the route tree', () => {
    // 124 page files before batch 1; B1-R retired 28 into sheets, views and sections (W3, W4); W5
    // and W6-R retired 51 staff pages (53 remain).
    expect(PAGES.length).toBeGreaterThan(45)
  })

  it('every data page has a loading.tsx in its own directory', () => {
    const missing = PAGES.filter((p) => !EXEMPT[p] && !PENDING[p] && !rendersNothing(code(p)) && !hasLoading(p))
    expect(missing, 'add a static ghost frame shaped like the page (components/app/page-skeleton.tsx)').toEqual([])
  })

  it('the pending list only shrinks: every entry is a data page that still lacks its loading.tsx', () => {
    for (const [page, owner] of Object.entries(PENDING)) {
      expect(PAGES, `pending entry for a page that is gone: ${page}`).toContain(page)
      expect(owner, `${page}: a pending entry names its owner`).toMatch(/^P\d|^[A-J]-/)
      expect(hasLoading(page), `${page} now has a loading.tsx; remove it from PENDING`).toBe(false)
    }
  })

  it('every exemption names a page that exists, renders something, and still has no loading.tsx', () => {
    for (const [page, reason] of Object.entries(EXEMPT)) {
      expect(PAGES, `exemption for a page that is gone: ${page}`).toContain(page)
      expect(reason.length, `${page}: an exemption carries its reason`).toBeGreaterThan(20)
      if (!page.includes('[...rest]')) expect(rendersNothing(code(page)), `${page} renders nothing; it needs no exemption`).toBe(false)
      expect(hasLoading(page), `${page} now has a loading.tsx; drop the exemption`).toBe(false)
    }
  })

  it('the sign-in exemptions read no row while rendering (no query import, no session read)', () => {
    for (const page of Object.keys(EXEMPT).filter((p) => p.includes('/(auth)/'))) {
      expect(code(page), `${page}: an exempt sign-in page must not query`).not.toMatch(/from '@\/lib\/(queries|db)\//)
      expect(code(page), `${page}: an exempt sign-in page must not read the session`).not.toMatch(/\bgetSession\(/)
    }
  })

  it('a page detected as rendering nothing only redirects or 404s', () => {
    const empty = PAGES.filter((p) => rendersNothing(code(p)))
    // The catch-all 404s (the onboarding redirect page went with its steps at B1-R).
    for (const p of empty) expect(code(p), p).not.toMatch(/from '@\/lib\/queries\//)
  })
})

describe('L — every loading.tsx is a ghost frame with a reduced-motion escape', () => {
  it.each(LOADINGS)('%s', (file) => {
    const src = code(file)
    expect(src, 'exports a default component').toMatch(/export default function/)
    expect(src, 'not async: the fallback must render before any data exists').not.toMatch(/\basync\b|\bawait\b/)
    expect(src, 'imports no data source').not.toMatch(/from '@\/lib\/(queries|db|actions)\/|from '@\/lib\/auth\/session'/)
    expect(src, 'renders no figure: no number, no zero').not.toMatch(/<(Figure|FigureCell|Money|Rate|Stamp)\b/)
    /* REPLACED 18 Sep 2026. This used to be `not.toMatch(/\banimate-|shimmer|\bpulse\b/)` —
       a blanket ban, under the rule "motion is hover and focus only". A loading frame that
       does not move reads as a broken page, so the founder's direction is the opposite, and
       what actually mattered in the old rule is kept: motion must have an escape.

       `.shimmer` (app/globals.css) is the sanctioned one, and the prefers-reduced-motion
       block at the end of globals.css collapses animation-duration globally. A skeleton
       that reaches for a bare Tailwind `animate-*` instead has NOT been through that
       collapse deliberately — it just inherited a default — so it is still refused. */
    const motion = src.match(/\banimate-[\w[\]/.%-]+/g) ?? []
    expect(motion, 'motion in a skeleton is `.shimmer`, which has a reduced-motion escape').toEqual([])
  })
})

/* ── nested fallbacks (plan v4.1 §3.2, §3.5; 22 Sep 2026) ─────────────────────────────────

   The workspaces add Suspense boundaries INSIDE a page: the blotter tab under
   `<Suspense key={`${tab}:${view}:${page}`} fallback={<GhostTable …/>}>`, a sheet body under
   `fallback={<GhostRecord/>}`. A `loading.tsx` is held to the four ghost rules above; a
   nested fallback was held to nothing, so the first one written as an inline
   `<div className="animate-pulse">` would have walked straight past the reduced-motion rule
   and the "no figure while loading" rule — the two this file exists for.

   So a nested fallback must NAME a ghost frame, and the ghost frames live in two files the
   four rules now run over too: components/app/skeleton.tsx (GhostTable, GhostRecord — new
   in step 0, another lane's file) and components/app/page-skeleton.tsx (PageSkeleton).

   Scope, stated because the literal brief was wider: `fallback={` is also an ordinary
   string-label prop in this tree (`fallback={b('fallback')}` on the market's
   VerifyButton/Outcome, market/{browse,nda,payment-method}/**), which is a sentence for a
   refusal with no rule, not a Suspense fallback. The rule reads every `fallback={` whose
   value is a JSX ELEMENT, and every `<Suspense` — a boundary with no fallback, or one whose
   fallback is a variable, fails, because neither can be checked. */

/** Where a ghost frame may come from. */
const GHOST_MODULES = ['@/components/app/skeleton', '@/components/app/page-skeleton']
const GHOST_FILES = ['components/app/skeleton.tsx', 'components/app/page-skeleton.tsx']
const GHOST_NAME = /^(Ghost[A-Z]\w*|PageSkeleton)$/

/** The names a file imports from the two ghost modules. */
function ghostImports(src: string): Set<string> {
  const names = new Set<string>()
  for (const m of src.matchAll(/import\s*\{([^}]*)\}\s*from\s*'([^']+)'/g)) {
    if (!GHOST_MODULES.includes(m[2])) continue
    for (const part of m[1].split(',')) {
      const local = part.trim().split(/\s+as\s+/).pop()?.trim()
      if (local) names.add(local)
    }
  }
  return names
}

/** Every `<Suspense …>` opening tag in a file (attributes may span lines; `>` inside a
 *  `{…}` expression — the fallback element itself — is skipped by brace depth). */
function suspenseTags(src: string): string[] {
  const out: string[] = []
  for (let at = src.indexOf('<Suspense'); at !== -1; at = src.indexOf('<Suspense', at + 1)) {
    if (!/[\s/>]/.test(src[at + '<Suspense'.length] ?? '')) continue
    let depth = 0
    let end = at
    for (; end < src.length; end++) {
      const c = src[end]
      if (c === '{') depth++
      else if (c === '}') depth--
      else if (c === '>' && depth === 0) break
    }
    out.push(src.slice(at, end + 1))
  }
  return out
}

/** What a `fallback={…}` holds when it is a JSX element: its element name. */
const FALLBACK_ELEMENT = /\bfallback=\{\s*<([A-Za-z][\w.]*)/g

describe('L — nested fallbacks are ghost frames (plan v4.1 §3.5)', () => {
  const TSX = repoFiles(['app'], ['.tsx'])

  it('every JSX fallback in app/** names a Ghost*/PageSkeleton imported from the ghost modules', () => {
    const wrong: string[] = []
    for (const file of TSX) {
      const src = code(file)
      const imported = ghostImports(src)
      for (const m of src.matchAll(FALLBACK_ELEMENT)) {
        const name = m[1]
        if (!GHOST_NAME.test(name)) wrong.push(`${file}: fallback={<${name}…>} is not a ghost frame`)
        else if (!imported.has(name)) wrong.push(`${file}: <${name}> is not imported from ${GHOST_MODULES.join(' or ')}`)
      }
    }
    expect(wrong, 'a nested fallback renders a ghost frame from components/app/skeleton.tsx or page-skeleton.tsx').toEqual([])
  })

  it('every <Suspense> in app/** carries a fallback that is one of those elements', () => {
    const wrong: string[] = []
    for (const file of TSX) {
      for (const tag of suspenseTags(code(file))) {
        if (!/\bfallback=\{\s*<(Ghost[A-Z]\w*|PageSkeleton)\b/.test(tag)) wrong.push(`${file}: ${tag.replace(/\s+/g, ' ').slice(0, 120)}`)
      }
    }
    expect(wrong, 'an unkeyed or fallback-less boundary shows nothing, or an unchecked frame, while its data loads').toEqual([])
  })

  it('the element scan is live: it finds a fallback and a boundary in a synthetic page', () => {
    /* Negative control. Both checks above pass on a tree with no nested boundary at all
       (today's app/**), so without this they would be indistinguishable from a regex that
       never matches. */
    const bad = `import { Suspense } from 'react'\nexport default function P() { return <Suspense key={k} fallback={<div className="animate-pulse" />}><Body /></Suspense> }`
    expect([...bad.matchAll(FALLBACK_ELEMENT)].map((m) => m[1])).toEqual(['div'])
    expect(suspenseTags(bad)).toHaveLength(1)
    const good = `import { GhostTable } from '@/components/app/skeleton'\nconst x = <Suspense key={\`\${tab}:\${page}\`} fallback={<GhostTable rows={10} cols={6} toolbar />}>`
    expect(ghostImports(good).has('GhostTable')).toBe(true)
    expect(suspenseTags(good)[0]).toMatch(/fallback=\{<GhostTable rows=\{10\} cols=\{6\} toolbar \/>\}>$/)
  })

  /* The four ghost rules of the loading.tsx describe above (not async, no data import, no
     figure, motion only as `.shimmer`) — WITHOUT its "exports a default component" line,
     which is a Next file convention for loading.tsx and not a property of a ghost frame
     (both files export named components). components/app/skeleton.tsx is being created in
     the same step by another lane; while it is absent it is skipped BY NAME, and only it. */
  it.each(GHOST_FILES)('%s is a ghost frame by the same four rules as a loading.tsx', (file) => {
    if (!existsSync(join(ROOT, file))) {
      expect(file, 'only the step-0 skeleton file may be absent').toBe('components/app/skeleton.tsx')
      return
    }
    const src = code(file)
    expect(src, 'not async: the fallback must render before any data exists').not.toMatch(/\basync\b|\bawait\b/)
    expect(src, 'imports no data source').not.toMatch(/from '@\/lib\/(queries|db|actions)\/|from '@\/lib\/auth\/session'/)
    expect(src, 'renders no figure: no number, no zero').not.toMatch(/<(Figure|FigureCell|Money|Rate|Stamp)\b/)
    const motion = src.match(/\banimate-[\w[\]/.%-]+/g) ?? []
    expect(motion, 'motion in a skeleton is `.shimmer`, which has a reduced-motion escape').toEqual([])
  })
})

describe('404 — no loading boundary above a page that must answer 404 (21 Oct 2026)', () => {
  it.each(MUST_404)('%s has no loading.tsx in its directory or any directory above it', (page) => {
    expect(PAGES, `${page} is gone; update MUST_404`).toContain(page)
    const above: string[] = []
    for (let dir = dirname(page); dir !== '.' && dir !== ''; dir = dirname(dir)) {
      if (existsSync(join(ROOT, dir, 'loading.tsx'))) above.push(`${dir}/loading.tsx`)
    }
    expect(above, 'a loading.tsx here is a Suspense boundary: Next would commit 200 before notFound() runs').toEqual([])
  })
})
