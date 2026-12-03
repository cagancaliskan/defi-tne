/* ⌘K "PRICE CHARTS" (DECISIONS-SPEC D1, J18, A-CA3; W2-L2).

   "Every verified customer" includes the engineer, the viewer, finance and the signing officer,
   who have no Market capacity region and so no "Price chart →" link anywhere they work. So the
   palette carries one group, `common.shell.commandCharts` "Price charts", with one row per
   published series — "Price chart · {series}" → `/series/<code>` — for every seat a chart link
   may be drawn for (`chartLinkable`, the same rule the Market and the commitment page ask).

   The series list is the public headline read (`publishedSeries`, `asPublicReader`): the same
   rows a stranger's front door lists, codes and names only, and `cache()`d per request so a
   page that renders the shell twice reads it once. The viewer is `viewerOf` (cached per request
   too). A read that fails costs the palette its charts group, never the page its shell.

   Loaded by `authedShellData` (lib/queries/auth/shell.ts) through a dynamic import: this module
   is server-only and reaches lib/auth/access, which imports the shell module back. */
import 'server-only'

import { cache } from 'react'

import type { PaletteItem } from '@/components/app/command-palette'
import type { AppSession } from '@/lib/auth/session'
import { chartLinkable, viewerOf, type Viewer } from '@/lib/charts/entitlement'
import { log } from '@/lib/log'
import { publishedSeries, type PublicPoint } from '@/lib/queries/index/public'
import { routes } from '@/lib/routes'

export type ChartPaletteLabels = {
  /** `common.shell.commandCharts`. */
  group: string
  /** `charts.link.paletteItem` filled with the series' name. */
  item: (series: string) => string
}

/** Pure: one row per published series for a viewer a chart link may be drawn for, and none for
 *  anyone else. The code rides as the hint — it is what a reader who knows the series types. */
export function chartPaletteRows(v: Viewer, series: readonly Pick<PublicPoint, 'code' | 'displayName'>[], labels: ChartPaletteLabels): PaletteItem[] {
  if (!chartLinkable(v)) return []
  return series.map((s) => ({ label: labels.item(s.displayName || s.code), href: routes.series(s.code), group: labels.group, hint: s.code }))
}

const publishedOnce = cache(() => publishedSeries())

export async function chartPaletteItems(session: AppSession | null, labels: ChartPaletteLabels): Promise<PaletteItem[]> {
  try {
    const v = await viewerOf(session)
    if (!chartLinkable(v)) return []
    return chartPaletteRows(v, await publishedOnce(), labels)
  } catch (error) {
    log.error('shell.chart_palette_unreadable', { error })
    return []
  }
}
