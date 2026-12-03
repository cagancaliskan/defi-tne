/* /[locale]/method renders the figure-chip words in the page locale (wave-3 critic: the
   founder-input badge — "Not final" since 24 Sep 2026 — showed in English on /tr/method because the page never passed
   translated labels to <FigureCell>, which then fell back to DEFAULT_FIGURE_LABELS). */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { FigureCell } from '@/components/figure/figure-cell'
import { factFigure } from '@/content/facts'
import { figureLabels } from '@/lib/report/i18n'
import enCommon from '@/messages/en/common.json'
import trCommon from '@/messages/tr/common.json'

type Tree = { [k: string]: string | Tree }
const raw = (bundle: Tree) => (key: string) => key.split('.').reduce<string | Tree>((cur, k) => (cur as Tree)[k], bundle) as string

describe('/method figure labels', () => {
  it('every <FigureCell> on the method page receives labels', () => {
    const src = readFileSync(join(process.cwd(), 'app/[locale]/method/page.tsx'), 'utf8')
    const cells = src.match(/<FigureCell\b[^>]*\/>/g) ?? []
    expect(cells.length).toBeGreaterThan(0)
    expect(cells.filter((c) => !/\blabels=\{/.test(c))).toEqual([])
    expect((src.match(/<Params\b[\s\S]*?rows=/g) ?? []).filter((p) => !/\blabels=\{labels\}/.test(p))).toEqual([])
    expect(src).toMatch(/getTranslations\('common'\)/)
  })

  /* On a screen the founder-input mark is two words since 24 Sep 2026 (F4, ADR-0003
     amendment): `common.figure.founderInput`, no brackets. The printed report keeps its own
     bracketed badge from report.json. */
  for (const [lang, bundle, badge, other] of [
    ['tr', trCommon, '>Kesin değil<', 'Not final'],
    ['en', enCommon, '>Not final<', 'Kesin değil'],
  ] as const) {
    it(`a founder-input parameter renders its mark in ${lang}`, () => {
      const o = factFigure('fee.face_value.seller_rate', '2026-09-17T00:00:00Z')
      expect(o.founderInput).toBe(true)
      const html = renderToStaticMarkup(
        createElement(FigureCell, { o, column: { unit: o.unit, decimals: o.decimals }, where: 'method:test', labels: figureLabels(raw(bundle as unknown as Tree)) }),
      )
      expect(html).toContain(badge)
      expect(html).not.toContain(other)
      expect(html).toContain('data-founder-input="true"')
    })
  }
})
