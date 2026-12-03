/* The `/provider/briefing` PDF (P5G-provider.md build item 5: "PDF via P5-J's document
   renderer"). Pure: a cleared briefing (`BriefingResult` with `ok: true`) → the generic
   document `lib/documents/render.ts#renderDocumentPdf` prints — the same renderer and fonts
   and print palette the register report and the evidence pack use.

   It takes ONLY the k-anonymised aggregate the page already renders (19 §4 rung 1; 05 §6):
   no tenant id, no party name and no per-tenant figure is in its input, so none can reach
   the PDF. A briefing that has not cleared the rule has no document (the route answers 409
   before calling this). Every figure is formatted by fmt-v0 and carries its unit, its
   data-quality label, its method version and its `n` (tenants) beside it (COMMON §7).

   SECURITY-R1 SEC-022 (25 Sep 2026): no largest-share row — share × total named the largest
   customer's value. The rule notes say instead that no organisation is above the share cap,
   and that the month values are rounded to ten thousand US dollars (they arrive rounded,
   ./briefing.ts). */
import type { GenericDocument } from '@/lib/documents/render'
import { count, dateOnly, money, stamp } from '@/lib/fmt/fmt-v0'
import type { BriefingResult } from './briefing'

export type ClearedBriefing = Extract<BriefingResult, { ok: true }>
export type BriefingT = (key: string, values?: Record<string, string>) => string

export const BRIEFING_METHOD_VERSION = 'strand-v0.1'

export function briefingDocument(b: ClearedBriefing, t: BriefingT, lang: 'en' | 'tr'): GenericDocument {
  const meta = [
    { label: t('briefing.pdf.instrument'), value: b.instrument },
    { label: t('briefing.pdf.asOf'), value: stamp(b.asOf) },
    { label: t('briefing.contributors'), value: count(b.tenantCount) },
    { label: t('briefing.pdf.quality'), value: `estimated · ${BRIEFING_METHOD_VERSION}` },
  ]
  if (b.fxRateDate) meta.push({ label: t('briefing.pdf.fxRateDate'), value: dateOnly(b.fxRateDate) })

  const notes: string[] = [t('briefing.kAnonNote'), t('briefing.shareCap'), t('briefing.rounded')]
  if (b.fxRateDate) notes.push(`${t('briefing.fxConverted')} ${dateOnly(b.fxRateDate)}`)
  if (b.withheldMonths > 0) notes.push(t('briefing.withheldMonths', { count: count(b.withheldMonths) }))
  if (b.excludedNoFx > 0) notes.push(t('briefing.excludedNoFx', { count: count(b.excludedNoFx) }))

  return {
    title: t('briefing.title'),
    subtitle: t('briefing.lede'),
    lang,
    meta,
    sections: [
      b.byMonth.length === 0
        ? { title: t('briefing.pdf.byMonth'), paragraphs: [t('briefing.allWithheld')] }
        : {
            title: t('briefing.pdf.byMonth'),
            table: {
              head: [t('briefing.expiryMonth'), t('briefing.pdf.strandedP50Usd'), t('briefing.pdf.tenants')],
              rows: b.byMonth.map((m) => [dateOnly(`${m.month}-01`), money(m.strandedP50Usd, 'USD', 0), count(m.tenantCount)]),
              numeric: [false, true, true],
            },
          },
      { title: t('briefing.pdf.rule'), paragraphs: notes },
    ],
    footer: t('briefing.pdf.footer'),
  }
}
