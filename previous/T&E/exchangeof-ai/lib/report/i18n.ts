/* The report's translator. A report renders in `report_run.report_lang` — fixed at
   generation — not in the viewer's locale, and it renders in three runtimes that do not all
   have next-intl's request context (the locale-less `/r/[id]` page, the PDF route, the
   golden test under `node --test`). So the report reads its two message files directly:
   `messages/<lang>/report.json` and `messages/<lang>/method.json` (the weaknesses and
   simplifications are the method page's copy, printed again in block 9).

   Keys are dotted paths; `method:` prefixes a method key. A missing key throws: an
   untranslated report line is a defect, never a silent English fallback. Values reach a
   template only as `{placeholders}` already formatted by fmt-v0 (ADR-19). */
import { fill, type FigureKindWords, type FigureLabelsWithKinds } from '@/components/figure/labels'
import { SOURCE_KIND } from '@/domain/enums'
import enMethod from '@/messages/en/method.json'
import enReport from '@/messages/en/report.json'
import trMethod from '@/messages/tr/method.json'
import trReport from '@/messages/tr/report.json'
import type { ReportLang } from './model'

type Tree = { [k: string]: string | Tree }

const BUNDLES: Record<ReportLang, { report: Tree; method: Tree }> = {
  en: { report: enReport as Tree, method: enMethod as Tree },
  tr: { report: trReport as Tree, method: trMethod as Tree },
}

export type T = (key: string, vars?: Record<string, string>) => string

function lookup(tree: Tree, path: string): string | Tree | undefined {
  let cur: string | Tree | undefined = tree
  for (const part of path.split('.')) {
    if (cur === undefined || typeof cur === 'string') return undefined
    cur = cur[part]
  }
  return cur
}

export function reportT(lang: ReportLang): T {
  const b = BUNDLES[lang]
  return (key, vars) => {
    const [ns, path] = key.startsWith('method:') ? (['method', key.slice(7)] as const) : (['report', key] as const)
    const v = lookup(b[ns], path)
    if (typeof v !== 'string') throw new Error(`report i18n: missing ${lang}/${ns}.json key ${JSON.stringify(path)}`)
    return vars ? fill(v, vars) : v
  }
}

/** True when the key exists (optional copy, e.g. a gloss for an enum code the corpus added). */
export function hasKey(lang: ReportLang, key: string): boolean {
  const [ns, path] = key.startsWith('method:') ? (['method', key.slice(7)] as const) : (['report', key] as const)
  return typeof lookup(BUNDLES[lang][ns], path) === 'string'
}

/** The figure-chip words in the report language (components/figure/labels.ts shape), with the
 *  source kind as a word in that language (`figure.sourceKind.*`): the full row prints it, on
 *  paper in capitals via `print:uppercase`. The method page passes the `common` translator,
 *  whose `figure.sourceKind` group has the same keys. */
export function figureLabels(t: T): FigureLabelsWithKinds {
  const sourceKinds = Object.fromEntries(SOURCE_KIND.map((k) => [k, t(`figure.sourceKind.${k}`)])) as FigureKindWords
  return {
    n: t('figure.n'),
    pairs: t('figure.pairs'),
    complete: t('figure.complete'),
    method: t('figure.method'),
    draft: t('figure.draft'),
    suppressed: t('figure.suppressed'),
    founderInput: t('figure.founderInput'),
    usdRef: t('figure.usdRef'),
    provenance: t('figure.provenance'),
    sourceKinds,
  }
}
