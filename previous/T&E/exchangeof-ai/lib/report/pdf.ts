/* The report as a PDF (@react-pdf/renderer), rendered from the SAME presentation as the web
   page (lib/report/present.ts) — the plan's recorded deviation from WeasyPrint, keeping
   one view-model for both human surfaces. Figure cells print through `cellString()`
   exactly as `flatten()` does, which is what the golden test diffs. Charts are the shared
   geometry in <Svg>. U+2212 renders in Geist (tests/unit/report/pdf.test.ts).

   The renderer module is loaded with a dynamic import (lib/documents/render.ts `loadPdf`),
   so the element tree is built with createElement against that module. */
import { createElement as h, type ReactElement } from 'react'

import { baseStyles, forPdf, loadPdf, PDF_MONO, printPalette, registerPdfFonts, renderPdfSerially, type Pdf } from '@/lib/documents/render'
import type { ChartGeometry, ChartTone } from './charts'
import type { T } from './i18n'
import { cellString, type Block, type Presentation, type Table } from './present'

type S = ReturnType<typeof baseStyles>

function tone(t: ChartTone): string {
  const c = printPalette()
  return t === 'accent' ? c.accent : t === 'critical' ? c.critical : t === 'mut' ? c.mut : t === 'line' ? c.line : c.fg
}

function chart(R: Pdf, g: ChartGeometry): ReactElement | null {
  const { G, Line, Path, Rect, Svg, Text } = R
  const c = printPalette()
  if (g.empty) return null
  const scale = 500 / g.width
  const label = { fontSize: 7, fontFamily: PDF_MONO }
  return h(
    Svg,
    { width: 500, height: g.height * scale, viewBox: `0 0 ${g.width} ${g.height}` },
    ...g.yTicks.map((t, i) =>
      h(G, { key: `y${i}` }, h(Line, { x1: 64, x2: g.width - 12, y1: t.y, y2: t.y, stroke: c.hair, strokeWidth: 0.6 }), h(Text, { x: 58, y: t.y + 3, style: label, fill: c.mut, textAnchor: 'end' } as never, t.label)),
    ),
    ...g.xTicks.map((t, i) => h(Text, { key: `x${i}`, x: t.x, y: g.height - 6, style: label, fill: c.mut, textAnchor: 'middle' } as never, t.label)),
    ...g.rects.map((r, i) => h(Rect, { key: `r${i}`, x: r.x, y: r.y, width: r.w, height: Math.max(0, r.h), fill: tone(r.tone) })),
    ...g.paths.map((p, i) => h(Path, { key: `p${i}`, d: p.d, stroke: tone(p.tone), strokeWidth: 1.4, fill: 'none', strokeDasharray: p.dashed ? '4 3' : undefined })),
    ...g.markers.map((m, i) =>
      h(G, { key: `m${i}` }, h(Line, { x1: m.x, x2: m.x, y1: 8, y2: g.height - 26, stroke: tone(m.tone), strokeWidth: 0.8, strokeDasharray: '2 2' }), h(Text, { x: m.x + 4, y: 16, style: label, fill: tone(m.tone) } as never, m.label)),
    ),
  )
}

function table(R: Pdf, tb: Table, s: S): ReactElement {
  const { Text, View } = R
  const c = printPalette()
  const right = (i: number) => (tb.numeric[i] ? { textAlign: 'right' as const } : {})
  return h(
    View,
    { key: tb.key, style: { marginTop: 6 } },
    tb.caption ? h(Text, { style: { fontWeight: 500, marginBottom: 2 } }, tb.caption) : null,
    tb.rows.length === 0
      ? h(Text, { style: [s.mut, { borderWidth: 0.5, borderStyle: 'dashed', borderColor: c.ghost, padding: 5 }] }, tb.empty ?? '')
      : h(
          View,
          null,
          h(View, { style: s.row, minPresenceAhead: 40 } as never, ...tb.head.map((x, i) => h(Text, { key: `h${i}`, style: [s.cell, s.th, right(i)] }, x))),
          ...tb.rows.map((r, ri) =>
            h(View, { key: `r${ri}`, style: s.row, wrap: false }, ...r.map((cell, i) => h(Text, { key: `c${i}`, style: [s.cell, { fontSize: 8 }, tb.numeric[i] ? { textAlign: 'right', fontFamily: PDF_MONO } : {}] }, cellString(cell)))),
          ),
        ),
  )
}

/* Method notes, paragraphs, lists and code pass through forPdf(): the one formula that carries
   Σ and ρ is spelled, because Geist has no Greek (lib/documents/render.ts PDF_SPELLED). */
function block(R: Pdf, b: Block, s: S): ReactElement {
  const { Text, View } = R
  return h(
    View,
    { key: b.anchor },
    h(Text, { style: s.h2, minPresenceAhead: 60 }, `${b.n}  ${b.title}`),
    b.lede ? h(Text, { style: [s.para, s.mut] }, forPdf(b.lede)) : null,
    ...b.paras.map((p, i) => h(Text, { key: `p${i}`, style: s.para }, forPdf(p))),
    ...b.facts.map((f, i) => h(View, { key: `f${i}`, style: s.row }, h(Text, { style: [s.cell, s.mut] }, f.label), h(Text, { style: [s.cell, s.mono] }, cellString(f.value)))),
    ...b.charts.map((g, i) => h(View, { key: `g${i}`, style: { marginTop: 6 }, wrap: false }, h(Text, { style: { fontWeight: 500 } }, g.title), chart(R, g))),
    ...b.tables.map((tb) => table(R, tb, s)),
    b.code.length > 0 ? h(Text, { style: [s.mono, { marginTop: 6 }] }, forPdf(b.code.join('\n'))) : null,
    ...b.list.map((l, i) => h(Text, { key: `l${i}`, style: [s.para, { paddingLeft: 6 }] }, `· ${forPdf(l)}`)),
    ...b.notes.map((n, i) => h(Text, { key: `n${i}`, style: [s.para, s.mut, { fontSize: 8.5 }] }, forPdf(n))),
  )
}

export function reportPdfElement(R: Pdf, p: Presentation, t: T): ReactElement {
  const { Circle, Document, Page, Path, Svg, Text, View } = R
  registerPdfFonts(R)
  const s = baseStyles(R)
  const c = printPalette()
  const hd = p.headline
  return h(
    Document,
    { title: p.docTitle, language: p.lang, creator: 'Exchange of AI', producer: 'Exchange of AI' },
    h(
      Page,
      { size: 'A4', style: s.page },
      h(Text, { style: s.kicker }, p.docTitle),
      h(View, { style: { marginTop: 4 } }, ...p.meta.map((m, i) => h(Text, { key: `m${i}`, style: [s.mono, s.mut] }, `${m.label}: ${m.value}`))),
      p.legacy ? h(Text, { style: [s.para, s.mut, { borderWidth: 0.5, borderColor: c.ghost, padding: 5, marginTop: 6 }] }, p.legacy) : null,
      /* The headline's rule is a hairline like every other (founder, 24 Sep 2026: no heavy
         rule as emphasis) — the web report's `border-t` (components/report/document.tsx). */
      h(
        View,
        { style: { marginTop: 18, paddingTop: 10, borderTopWidth: 0.6, borderTopColor: c.fg } },
        h(Text, { style: s.kicker }, `0  ${hd.title}`),
        /* Withheld: the red is the mark beside the sentence, the box is the neutral hairline —
           never a red edge (founder, 23 Sep 2026). The same mark the web report draws
           (components/report/document.tsx). */
        hd.suppressed
          ? h(
              View,
              { style: { flexDirection: 'row', alignItems: 'flex-start', borderWidth: 0.8, borderColor: c.line, padding: 6, marginTop: 6 } },
              h(
                Svg,
                { width: 9, height: 9, viewBox: '0 0 14 14', style: { marginRight: 5, marginTop: 2 } },
                h(Circle, { cx: 7, cy: 7, r: 6, fill: 'none', stroke: c.critical, strokeWidth: 1.25 }),
                h(Path, { d: 'M7 4v3.5M7 9.6v.2', stroke: c.critical, strokeWidth: 1.5, strokeLinecap: 'round' }),
              ),
              h(Text, { style: [s.para, { marginTop: 0, flex: 1 }] }, hd.suppressed),
            )
          : null,
        h(Text, { style: { fontSize: 30, lineHeight: 1.25, fontWeight: 500, marginTop: 8, marginBottom: 4, color: hd.value.o.suppressed || hd.value.o.value === null ? c.mut : c.accent } }, cellString(hd.value)),
        h(Text, { style: { fontSize: 15, lineHeight: 1.3, marginTop: 4 } }, hd.after),
        h(Text, { style: { marginTop: 6 } }, `${hd.bandLabel} ${cellString(hd.band)}`),
        h(Text, { style: { marginTop: 4 } }, hd.lock),
        h(Text, { style: [s.mono, s.mut, { marginTop: 6 }] }, hd.stamp),
      ),
      ...p.blocks.map((b) => block(R, b, s)),
      h(View, { wrap: false }, h(Text, { style: s.h2 }, p.routes.title), ...p.routes.items.map((r, i) => h(Text, { key: `r${i}`, style: s.para }, `· ${r}`)), h(Text, { style: [s.para, s.mut] }, p.routes.note)),
      h(Text, { style: [s.mono, s.mut, { marginTop: 10 }] }, p.footer),
      h(View, { style: s.footer, fixed: true }, h(Text, null, t('doc.confidential')), h(Text, { render: ({ pageNumber, totalPages }: { pageNumber: number; totalPages: number }) => `${pageNumber} / ${totalPages}` })),
    ),
  )
}

/** One report at a time: the font registry is process-wide (renderPdfSerially). */
export async function renderReportPdf(p: Presentation, t: T): Promise<Buffer> {
  const R = await loadPdf()
  return renderPdfSerially(() => R.renderToBuffer(reportPdfElement(R, p, t) as Parameters<Pdf['renderToBuffer']>[0]))
}
