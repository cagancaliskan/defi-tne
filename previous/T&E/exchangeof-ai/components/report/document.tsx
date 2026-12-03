/* <ReportDocument> — the ten blocks of 16 §8, in order, as a document a CFO forwards: one
   column, serif headings, hairline rules, no chrome. Every figure through <Figure> or
   <FigureCell>; every enum code through <StateChip>. Rendered by `/r/[id]` and, byte for
   byte, by the golden test (renderToStaticMarkup). Server component; no hooks, no clock.

   No marker lines (founder, 24 Sep 2026: underlines and rails are banned "in any place of
   design"): the list items carry no left rail, the headline's rule is the same 1px hairline
   as every other section's, a download chip's hover is a neutral fill, and a contents link
   is marked the way <InlineLink> marks one — weight and a ↓, both visible at rest, never
   colour alone. Every <FigureCell> here is `density="full"` and the headline <Figure>
   passes `glyph`, because paper cannot be hovered: this is the one document that keeps the
   quality glyph. */
import { Figure } from '@/components/figure/figure'
import { FigureCell } from '@/components/figure/figure-cell'
import { StateChip } from '@/components/figure/state-chip'
import { figureLabels, type T } from '@/lib/report/i18n'
import type { Block, Cell, Presentation, Table } from '@/lib/report/present'
import { ReportChart } from './chart'

type Labels = ReturnType<typeof figureLabels>

function CellView({ c, labels }: { c: Cell; labels: Labels }) {
  if (typeof c === 'string') return <>{c}</>
  if ('o' in c) {
    /* `density="full"`: the printed cell keeps its quality glyph — paper cannot be hovered
       (24 Sep 2026; on screen a cell is its value alone). */
    const cell = <FigureCell o={c.o} column={{ unit: c.o.unit, decimals: c.o.decimals }} where={c.where} labels={labels} density="full" />
    return c.grey ? <span data-greyed className="[&_[data-tone]]:text-muted-foreground">{cell}</span> : cell
  }
  /* `density="full"` prints `code · gloss`. The chip leads with the gloss on screen now
     (CLAUDE.md rule 10, 19 Sep 2026), but a printed report is the document a regulator
     quotes back, and the code is what they quote — a title attribute is not a rendering. */
  return c.gloss ? <StateChip code={c.code} gloss={c.gloss} density="full" /> : <code className="font-mono text-[12px]">{c.code}</code>
}

function TableView({ tb, labels }: { tb: Table; labels: Labels }) {
  if (tb.rows.length === 0) {
    return (
      <div className="my-3">
        {tb.caption && <p className="m-0 mb-1 text-[13px] font-medium">{tb.caption}</p>}
        <p data-empty={tb.key} className="m-0 border border-dashed border-border px-3 py-3 text-[13px] text-muted-foreground">
          {tb.empty}
        </p>
      </div>
    )
  }
  return (
    // A region that scrolls must be reachable by keyboard (WCAG 2.1.1; axe
    // `scrollable-region-focusable`): block 2's nine columns overflow 880px, and without a
    // tab stop the overflowing columns are unreachable without a pointer. `tabIndex={0}`
    // makes the scroller itself the stop; globals.css rings `[tabindex]:focus-visible`.
    <div className="my-3 overflow-x-auto" tabIndex={0}>
      <table data-report-table={tb.key} className="w-full border-collapse text-[13px]">
        {tb.caption && <caption className="mb-1 text-left text-[13px] font-medium">{tb.caption}</caption>}
        <thead>
          <tr>
            {tb.head.map((h, i) => (
              <th key={h} scope="col" className={`border-b border-border px-2 py-1.5 font-mono text-[10.5px] font-normal uppercase tracking-[0.08em] text-muted-foreground ${tb.numeric[i] ? 'text-right' : 'text-left'}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tb.rows.map((r, ri) => (
            <tr key={ri} className="break-inside-avoid">
              {r.map((c, ci) => (
                <td key={ci} className={`border-b border-border px-2 py-1.5 align-top ${tb.numeric[ci] ? 'text-right' : 'text-left'}`}>
                  <CellView c={c} labels={labels} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function BlockView({ b, labels, emptyChart }: { b: Block; labels: Labels; emptyChart: string }) {
  return (
    <section id={b.anchor} data-block={b.n} className="break-inside-avoid-page border-t border-border py-6">
      <h2 className="m-0 font-sans text-[22px] font-normal leading-tight">
        <span className="mr-3 font-mono text-[13px] text-muted-foreground">{b.n}</span>
        {b.title}
      </h2>
      {b.lede && <p className="m-0 mt-2 max-w-[68ch] text-[14px] text-muted-foreground">{b.lede}</p>}
      {b.paras.map((p) => (
        <p key={p} className="m-0 mt-3 max-w-[68ch] text-[14px]">
          {p}
        </p>
      ))}
      {b.facts.length > 0 && (
        <dl className="m-0 mt-3 grid grid-cols-1 gap-x-6 gap-y-2 md:grid-cols-[minmax(180px,260px)_1fr]">
          {b.facts.map((f) => (
            <div key={f.label} className="contents">
              <dt className="font-mono text-[12px] uppercase tracking-[0.08em] text-muted-foreground">{f.label}</dt>
              <dd className="m-0 text-[13px]">
                <CellView c={f.value} labels={labels} />
              </dd>
            </div>
          ))}
        </dl>
      )}
      {b.charts.map((g, i) => (
        <div key={`${g.title}${i}`} className="mt-4">
          <p className="m-0 mb-1 text-[13px] font-medium">{g.title}</p>
          <ReportChart g={g} emptyLabel={emptyChart} />
        </div>
      ))}
      {b.tables.map((tb) => (
        <TableView key={tb.key} tb={tb} labels={labels} />
      ))}
      {b.code.length > 0 && (
        <pre tabIndex={0} className="m-0 mt-3 overflow-x-auto border border-border bg-card px-3 py-2 font-mono text-[12px] leading-[1.6]">
          <code>{b.code.join('\n')}</code>
        </pre>
      )}
      {b.list.length > 0 && (
        <ul data-list={b.anchor} className="m-0 mt-3 list-none space-y-1.5 p-0 text-[13px]">
          {b.list.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      )}
      {b.notes.map((n) => (
        <p key={n} className="m-0 mt-3 max-w-[68ch] text-[13px] text-muted-foreground">
          {n}
        </p>
      ))}
    </section>
  )
}

export function ReportDocument({ p, t, downloads, methodHref }: { p: Presentation; t: T; downloads?: { pdf: string; csv: string; json: string }; methodHref: string }) {
  const labels = figureLabels(t)
  const emptyChart = t('common.none')
  const h = p.headline
  return (
    <article lang={p.lang} data-report className="mx-auto max-w-[880px] px-6 py-10 print:max-w-none print:px-0 print:py-0">
      <header className="pb-6">
        <p className="m-0 font-mono text-[12px] uppercase tracking-[0.13em] text-muted-foreground">{p.docTitle}</p>
        <dl className="m-0 mt-2 flex flex-wrap gap-x-5 gap-y-1 font-mono text-[12px] text-muted-foreground">
          {p.meta.map((m) => (
            <div key={m.label} className="flex gap-1.5">
              <dt>{m.label}</dt>
              <dd className="m-0 text-foreground">{m.value}</dd>
            </div>
          ))}
        </dl>
        {downloads && (
          <nav aria-label={t('doc.downloads')} className="mt-3 flex gap-3 font-mono text-[12px] uppercase tracking-[0.1em] print:hidden">
            <a data-download="pdf" href={downloads.pdf} className="border border-primary px-2 py-1 text-primary transition-colors hover:bg-primary hover:text-background">{t('doc.pdf')}</a>
            <a data-download="csv" href={downloads.csv} className="border border-border px-2 py-1 transition-colors hover:bg-muted">{t('doc.csv')}</a>
            <a data-download="json" href={downloads.json} className="border border-border px-2 py-1 transition-colors hover:bg-muted">{t('doc.json')}</a>
          </nav>
        )}
        {p.legacy && <p data-legacy className="m-0 mt-3 border border-border px-3 py-2 text-[13px] text-muted-foreground">{p.legacy}</p>}
      </header>

      <section id="block-0" data-block={0} className="border-t border-foreground py-8">
        <h1 className="sr-only">{h.title}</h1>
        <p className="m-0 font-mono text-[12px] uppercase tracking-[0.13em] text-muted-foreground">
          <code className="mr-3">0</code>
          {h.title}
        </p>
        {/* Withheld: the sentence says so, and the red is the mark beside it — never the
            box's edge (founder, 23 Sep 2026: no coloured edge on any container). The PDF
            draws the same mark (lib/report/pdf.ts). */}
        {h.suppressed && (
          <p data-suppressed-headline className="m-0 mt-4 flex items-start gap-2 border border-border px-3 py-2 text-[14px] text-foreground">
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden focusable="false" className="mt-[3px] shrink-0 text-destructive">
              <circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" strokeWidth="1.25" />
              <path d="M7 4v3.5M7 9.6v.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <span>{h.suppressed}</span>
          </p>
        )}
        <div className="mt-4">
          <Figure o={h.value.o} where={h.value.where} size="display" labels={labels} methodHref={methodHref} density="full" glyph />
        </div>
        <p className="m-0 mt-3 max-w-[40ch] font-sans text-[26px] leading-[1.15]">{h.after}</p>
        <div className="mt-4 flex flex-wrap items-baseline gap-3 text-[14px]">
          <span>{h.bandLabel}</span>
          <FigureCell o={h.band.o} column={{ unit: h.band.o.unit, decimals: h.band.o.decimals }} where={h.band.where} labels={labels} density="full" />
        </div>
        <p data-lock className="m-0 mt-3 max-w-[60ch] text-[15px]">{h.lock}</p>
        <p className="m-0 mt-4 font-mono text-[12px] text-muted-foreground">{h.stamp}</p>
      </section>

      <nav aria-label={t('doc.contents')} className="border-t border-border py-4 print:hidden">
        <ol className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 font-mono text-[12px]">
          {p.blocks.map((b) => (
            <li key={b.anchor}>
              {/* <InlineLink native arrow="↓">'s markup, written out: this file renders outside
                  Next (lib/report/html.tsx, tests/golden, vitest), where importing
                  components/app/inline-link.tsx drags in `@/i18n/navigation` and fails to
                  load. An in-page anchor, not a route, so rule 11 does not apply. */}
              <a href={`#${b.anchor}`} className="rounded-sm font-medium text-foreground box-decoration-clone transition-colors hover:bg-muted">
                <code>{b.n}</code> {b.title}&nbsp;<span aria-hidden="true">↓</span>
              </a>
            </li>
          ))}
        </ol>
      </nav>

      {p.blocks.map((b) => (
        <BlockView key={b.anchor} b={b} labels={labels} emptyChart={emptyChart} />
      ))}

      <section data-routes className="break-inside-avoid border-t border-border py-6">
        <h2 className="m-0 font-sans text-[20px] font-normal">{p.routes.title}</h2>
        <ul className="m-0 mt-3 list-none space-y-1 p-0 text-[14px]">
          {p.routes.items.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
        <p className="m-0 mt-3 text-[13px] text-muted-foreground">{p.routes.note}</p>
      </section>

      <footer className="border-t border-border pt-4 font-mono text-[10.5px] text-muted-foreground">
        <p className="m-0 break-all">{p.footer}</p>
        <p className="m-0 mt-1 print:hidden">{t('doc.confidential')}</p>
      </footer>
    </article>
  )
}
