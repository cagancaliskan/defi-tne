/* THE STAFF PAGES AFTER WAVE 6 (W6-R, 26 Sep 2026; w6-staff-merges.md §2, §9.1; BUILD-SPEC-W3-7 V25,
   §6). Sixty-eight staff page files became twenty-four: desk 6, compliance 3, admin 5, index 6,
   provider 3, the regulator 1. Twenty-three are served in production — Admin › Test tools answers
   404 there, and is the only staff page that does. A page added here without a place in the plan
   fails this list first; one deleted without its `RETIRED` row fails tests/unit/lib/retired-staff. */
import { describe, expect, it } from 'vitest'

import { code, repoFiles } from '../helpers/perimeter'

const GROUPS = ['app/[locale]/(staff)', 'app/[locale]/(index)', 'app/[locale]/(provider)']
const PAGES = GROUPS.flatMap((g) => repoFiles([g])).filter((f) => f.endsWith('/page.tsx')).sort()
const url = (f: string) => `/${f.replace(/^app\/\[locale\]\/\([a-z]+\)\//, '').replace(/\/?page\.tsx$/, '')}`

describe('the 24 staff pages (A6 §2)', () => {
  it('are exactly the plan\'s pages', () => {
    expect(PAGES.map(url).sort()).toEqual([
      '/index', '/index/governance', '/index/inputs', '/index/rules', '/index/series', '/index/series/[id]',
      '/provider', '/provider/briefing', '/provider/record',
      '/admin', '/admin/audit', '/admin/orgs', '/admin/rules', '/admin/tools',
      '/compliance', '/compliance/members', '/compliance/records',
      '/desk', '/desk/deals', '/desk/providers', '/desk/rates', '/desk/reports', '/desk/transfers',
      '/regulator',
    ].sort())
    expect(PAGES).toHaveLength(24)
  })

  it('only Admin › Test tools answers 404 in production (23 served)', () => {
    const prod404 = PAGES.filter((f) => /isProductionEnv\(\)\)\s*notFound\(\)/.test(code(f)))
    expect(prod404).toEqual(['app/[locale]/(staff)/admin/tools/page.tsx'])
  })
})
