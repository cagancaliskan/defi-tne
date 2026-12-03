/* THE STAFF SIDE IS QUIET (W6-R, 26 Sep 2026; w6-staff-merges.md §0.1, §9.1; plan rule 8).

   After Wave 6 no staff, index or provider page draws a number box (`StatTile`, `StatStrip`), a
   Kanban or a chart — except the one place a chart is the point: a series (`/index/series/[id]`).
   Provider › Briefing is the one page W6 leaves as it was (A6 §2 row 23, T6: shown only when the
   anonymity rule is met); its four boxes count toward W7's in-code budget of five, not here.
   And no page there hands a message to a page intro (`lede=`): tests/perimeter/quiet-pass.test.ts
   keeps the allowlist, which names no staff page but the regulator's one read-only line.

   "SHOWN ONLY WHEN THE ANONYMITY RULE IS MET" NOW HOLDS FOR THE MENU TOO (Round 4 · Part 2, debt
   #67). The page drew its boxes only once the rule cleared, but its rail entry was drawn always, so a
   provider whose market is thin was sent to a page with one sentence on it. The entry now waits for
   the same fact (`visibleIf: 'provider.briefingCleared'`, lib/nav/predicates.ts), read through the
   same `briefing()` the page calls — the last block holds that wiring; the shell's behaviour is
   tests/unit/shell/nav-predicates.test.ts. */
import { describe, expect, it } from 'vitest'

import { NAV } from '@/lib/nav'
import { NAV_PREDICATE_READERS } from '@/lib/nav/predicates'
import { routes } from '@/lib/routes'
import { code, repoFiles } from '../helpers/perimeter'

const FILES = ['app/[locale]/(staff)', 'app/[locale]/(index)', 'app/[locale]/(provider)'].flatMap((d) => repoFiles([d]))
const SERIES = 'app/[locale]/(index)/index/series/[id]/page.tsx'
const BRIEFING = 'app/[locale]/(provider)/provider/briefing/page.tsx'

describe('no number boxes, no Kanban, one chart (A6 §0.1)', () => {
  it('finds the staff files at all', () => {
    expect(FILES.length).toBeGreaterThan(60)
    expect(FILES).toContain(SERIES)
  })

  it('no file imports StatTile, StatStrip or the Kanban, but the unchanged Briefing', () => {
    const hits = FILES.filter((f) => /\b(StatTile|StatStrip|Kanban)\b/.test(code(f)) || /components\/app\/(stat-tile|kanban)['"]/.test(code(f)))
    expect(hits).toEqual([BRIEFING])
  })

  it('only the series page imports a chart', () => {
    const charts = FILES.filter((f) => /from ['"]@\/components\/charts\//.test(code(f)))
    expect(charts).toEqual([SERIES])
  })

  it('no page intro, but the regulator\'s one read-only line', () => {
    const ledes = FILES.filter((f) => /\blede=\{(?!lede\})/.test(code(f)))
    expect(ledes.filter((f) => f !== 'app/[locale]/(staff)/regulator/page.tsx')).toEqual([])
  })
})

describe('the Briefing entry waits for the rule its boxes wait for (#67)', () => {
  const items = NAV.find((a) => a.key === 'provider')!.groups.flatMap((g) => g.items)

  it('the provider rail draws Briefing only when provider.briefingCleared holds; Requests and Your record always', () => {
    expect(items.find((i) => i.href === routes.provider.briefing)?.visibleIf).toBe('provider.briefingCleared')
    for (const href of [routes.provider.root, routes.provider.record]) expect(items.find((i) => i.href === href)?.visibleIf, href).toBeUndefined()
  })

  it('the predicate reads the page\'s own answer — briefing(session).ok — never a second rule', () => {
    expect(Object.keys(NAV_PREDICATE_READERS)).toContain('provider.briefingCleared')
    expect(code('lib/nav/predicates.ts')).toMatch(/import\('@\/lib\/queries\/provider\/briefing'\)/)
    expect(code('lib/queries/provider/briefing.ts')).toMatch(/return \(await briefing\(session\)\)\.ok/)
    expect(code(BRIEFING)).toMatch(/await briefing\(access\.session\)/)
  })

  it('the shell resolves visibleIf for the rail and the palette through one `visible`', () => {
    const shell = code('components/app/shell-data.ts')
    expect(shell).toMatch(/navPredicatesForRequest\(/)
    expect(shell).toMatch(/if \(!shownBy\(i, holding\)\) return false/)
  })
})
