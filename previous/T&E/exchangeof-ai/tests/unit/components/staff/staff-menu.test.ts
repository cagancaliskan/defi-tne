/* The staff rails: one distinct icon per entry, and every entry named as the reader knows it
   (Wave 5, W5-L1; Wave 6, W6-R, 26 Sep 2026; BUILD-SPEC-W3-7 V9, V36, §4.5; w5-staff-lists.md §2.2,
   §3.1; w6-staff-merges.md §4).

   V9  Staff menus get one distinct lucide icon per entry, and no icon repeats inside one area's
       rail (DESIGN-DIRECTION §2.8: "one distinct icon per menu entry"). The icon is resolved from
       the route (components/app/nav-icon.tsx), so a rail entry whose route the table does not
       know falls back to the neutral dot — which this counts as no icon at all.
   V36 Since W6 the desk's reports entry is "Reports" (Weekly review · Reconciliation · Renewals ·
       Customer registers); a seat that reads one view only is shown that view's name, which
       components/app/shell-data.ts decides per seat (tests/unit/shell/single-view-label.test.ts).
       The Weekly review is never "Friday" (Q-F1, V34).

   TWO HALVES. The first holds the W6 rails as A6 §4 draws them (THE_RAILS below) against the icon
   table; the second holds the LIVE registry (lib/nav/*.ts) to the same rule, and to A6 §4's shape:
   every page a rail entry, nothing `paletteOnly`, no heading, at most six entries. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CircleDot } from 'lucide-react'
import { describe, expect, it } from 'vitest'

import { navIcon } from '@/components/app/nav-icon'
import { NAV, type NavArea } from '@/lib/nav'
import { routes } from '@/lib/routes'

const ROOT = join(__dirname, '..', '..', '..', '..')
const messages = (locale: 'en' | 'tr', ns: string): Record<string, unknown> => JSON.parse(readFileSync(join(ROOT, 'messages', locale, `${ns}.json`), 'utf8'))
const at = (tree: Record<string, unknown>, path: string): unknown => path.split('.').reduce<unknown>((n, k) => (n && typeof n === 'object' ? (n as Record<string, unknown>)[k] : undefined), tree)

/** The icon's identity: the lucide component the element renders. */
const iconOf = (href: string): unknown => navIcon(href).type

/** A6 §4 — the rail of each staff area after Wave 6, in order. */
const THE_RAILS: Readonly<Record<string, readonly string[]>> = {
  desk: [routes.desk.root, routes.desk.transfers, routes.desk.deals, routes.desk.providers, routes.desk.rates, routes.desk.reports],
  compliance: [routes.compliance.root, routes.compliance.members, routes.compliance.records],
  admin: [routes.admin.root, routes.admin.orgs, routes.admin.rules, routes.admin.audit, routes.admin.tools],
  index: [routes.index.root, routes.index.seriesList, routes.index.inputs, routes.index.rules, routes.index.governance],
  provider: [routes.provider.root, routes.provider.briefing, routes.provider.record],
}

function iconFindings(area: string, hrefs: readonly string[]): string[] {
  const out: string[] = []
  const seen = new Map<unknown, string>()
  for (const href of hrefs) {
    const icon = iconOf(href)
    if (icon === CircleDot) out.push(`${area}: ${href} has no icon of its own (the fallback dot)`)
    const twin = seen.get(icon)
    if (twin !== undefined) out.push(`${area}: ${href} repeats the icon of ${twin}`)
    else seen.set(icon, href)
  }
  return out
}

describe('the W6 staff rails, as A6 §4 draws them (V9)', () => {
  it.each(Object.entries(THE_RAILS))('%s: every entry has its own icon, and none repeats', (area, hrefs) => {
    expect(iconFindings(area, hrefs)).toEqual([])
  })

  it('an area root carries its list icon, and a sheet or a series page inherits its entry by prefix', () => {
    expect(iconOf(routes.desk.root)).toBe(iconOf(routes.compliance.root))
    expect(iconOf(routes.desk.deal('x'))).toBe(iconOf(routes.desk.deals))
    expect(iconOf(routes.index.series('x'))).toBe(iconOf(routes.index.seriesList))
  })

  it('the same word gets the same icon across areas ("Rules")', () => {
    expect(iconOf(routes.admin.rules)).toBe(iconOf(routes.index.rules))
  })
})

describe('the Weekly review is named by what it is for (V36, V34)', () => {
  it('desk.reports.views.weekly reads "Weekly review" / "Haftalık değerlendirme", and never Friday', () => {
    const en = at(messages('en', 'desk'), 'reports.views.weekly')
    const tr = at(messages('tr', 'desk'), 'reports.views.weekly')
    expect(en).toBe('Weekly review')
    expect(tr).toBe('Haftalık değerlendirme')
    expect(`${String(en)} ${String(tr)}`).not.toMatch(/friday|cuma/i)
  })
})

/* ── the live registry ─────────────────────────────────────────────────────────────────────── */

const STAFF_AREAS = ['desk', 'compliance', 'admin', 'index', 'provider'] as const
const areaOf = (key: string): NavArea | undefined => NAV.find((a) => a.key === key)
const items = (area: NavArea) => area.groups.flatMap((g) => g.items)
const drawn = (area: NavArea) => items(area).filter((i) => !i.paletteOnly)

describe('the live staff registry (lib/nav) holds V9 and A6 §4', () => {
  it.each(STAFF_AREAS)('%s: every drawn entry has its own icon, and none repeats', (key) => {
    const area = areaOf(key)!
    expect(iconFindings(key, drawn(area).map((i) => i.href))).toEqual([])
  })

  it.each(STAFF_AREAS)('%s: the rail is A6 §4\'s, in order, with nothing off the rail', (key) => {
    const area = areaOf(key)!
    expect(items(area).map((i) => i.href)).toEqual(THE_RAILS[key])
    expect(items(area).filter((i) => i.paletteOnly)).toEqual([])
  })

  it.each(STAFF_AREAS)('%s: at most six entries, no heading', (key) => {
    const area = areaOf(key)!
    expect(drawn(area).length).toBeLessThanOrEqual(6)
    expect(area.groups.filter((g) => g.labelKey !== undefined)).toEqual([])
  })

  it('the desk entry for Reports is desk.nav.reports; Test tools is the one dev-only entry (404 in production)', () => {
    expect(drawn(areaOf('desk')!).find((i) => i.href === routes.desk.reports)?.labelKey).toBe('desk.nav.reports')
    const dev = STAFF_AREAS.flatMap((k) => items(areaOf(k)!).filter((i) => i.devOnly).map((i) => i.href))
    expect(dev).toEqual([routes.admin.tools])
  })
})
