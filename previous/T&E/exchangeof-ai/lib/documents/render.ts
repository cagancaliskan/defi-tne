/* A small document → PDF renderer (@react-pdf/renderer), shared by the report PDF
   (lib/report/pdf.tsx), the evidence pack and the provider briefing.

   What it settles once, so no caller does it twice (critic F42):
     · fonts — Geist and Geist Mono, the same family the screen sets (app/fonts.ts), as STATIC
       TTFs vendored under public/fonts/pdf (Regular and Medium of each, plus the OFL). @react-pdf
       reads TTF/WOFF, not WOFF2, and not a variable font, so the screen's variable WOFF2 cannot
       be reused. They are read from the repo's own public/ directory, never from node_modules:
       a build that prunes dev dependencies, or a serverless bundle that traces only what it
       imports, must not lose the document's typeface. Hyphenation is off (a figure must never
       break).
     · palette — the PRINT tokens, read from `app/tokens.css`'s `@media print` block at
       runtime: that file stays the only place a colour value exists.
     · the generic document: a title, meta lines, sections of paragraphs / key-value rows /
       tables, a list of sha256 hashes, and a footer. Numbers arrive pre-formatted by fmt-v0.

   Node runtime only (`serverExternalPackages` in next.config.ts). */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement as h, type ReactElement } from 'react'
import type * as ReactPdf from '@react-pdf/renderer'

/** @react-pdf/renderer is ESM-only with import-only subpath exports; loading it through a
 *  dynamic import keeps it a native ESM import under Next (serverExternalPackages), under
 *  vitest and under tsx's CJS mode alike. */
export type Pdf = typeof ReactPdf
let pdfModule: Pdf | null = null
export async function loadPdf(): Promise<Pdf> {
  pdfModule ??= (await import('@react-pdf/renderer')) as unknown as Pdf
  return pdfModule
}

export const PDF_SANS = 'Geist'
export const PDF_MONO = 'Geist Mono'

/* Geist covers Latin, Latin Extended (Turkish), the minus U+2212 and the usual punctuation; it has
   no Greek. A character the face lacks does not render as a box in @react-pdf: it falls back to the
   built-in Helvetica through the wrong code page (Σ came out as £, ρ as Á). The report's method
   note carries one formula with both, so the document spells them (the screen keeps the Greek,
   where the browser has a face for it). Add a pair here before a new string with a letter Geist
   lacks reaches a PDF; tests/unit/report/pdf.test.ts fails on any character the faces lack. */
const PDF_SPELLED: Record<string, string> = { Σ: 'sum', ρ: 'rho' }

/** Text as the PDF sets it: letters Geist lacks spelled out (see PDF_SPELLED). */
export function forPdf(text: string): string {
  return text.replace(/[Σρ]/g, (ch) => PDF_SPELLED[ch])
}

/** A vendored static face under public/fonts/pdf (see public/fonts/README.md). */
function fontPath(file: string): string {
  return join(process.cwd(), 'public', 'fonts', 'pdf', file)
}

/* THE FACES ARE REGISTERED AFRESH FOR EVERY DOCUMENT, and documents are rendered one at a time
   (renderPdfSerially). @react-pdf keeps the parsed fontkit face on the registered source, and
   fontkit caches each glyph with the code points of the FIRST text that reached it. A face
   reused across documents therefore carried the first document's map into the next: a Turkish
   report rendered after an English one drew every ı correctly but wrote U+FFFD for it into the
   text layer, so search, copy and a screen reader lost the letter (found by
   tests/golden/report/pdf-text.test.ts, 12 Oct 2026: English then Turkish in one process
   extracted 'Bağlantının' as 'Bağlant?n?n'). A server renders many documents in one process.
   Only our two families are dropped; the built-in Helvetica the renderer needs stays. */
export function registerPdfFonts(R: Pdf): void {
  const { Font } = R
  const registry = (Font as unknown as { getRegisteredFonts: () => Record<string, unknown> }).getRegisteredFonts()
  delete registry[PDF_SANS]
  delete registry[PDF_MONO]
  Font.register({
    family: PDF_SANS,
    fonts: [
      { src: fontPath('Geist-Regular.ttf'), fontWeight: 400 },
      { src: fontPath('Geist-Medium.ttf'), fontWeight: 500 },
    ],
  })
  Font.register({
    family: PDF_MONO,
    fonts: [
      { src: fontPath('GeistMono-Regular.ttf'), fontWeight: 400 },
      { src: fontPath('GeistMono-Medium.ttf'), fontWeight: 500 },
    ],
  })
  Font.registerHyphenationCallback((word) => [word])
}

/** Documents queue here: the font registry is process-wide, and the registration for one
 *  document must not be replaced under another that is still laying out. */
let renderQueue: Promise<unknown> = Promise.resolve()
export function renderPdfSerially<T>(job: () => Promise<T>): Promise<T> {
  const run = renderQueue.then(job, job)
  renderQueue = run.catch(() => undefined)
  return run
}

export type PrintPalette = Record<'bg' | 'fg' | 'mut' | 'faint' | 'line' | 'hair' | 'accent' | 'signal' | 'critical' | 'ok' | 'ghost', string>

let palette: PrintPalette | null = null

/* oklch → `#rrggbb` (CSS Color 4 §oklab, the matrices browsers use).

   THE PDF NEEDS A CONCRETE COLOUR. app/tokens.css is deleted (19 Sep 2026, ADR-0006) and
   the theme is shadcn's stock neutral, written in `oklch()`, which @react-pdf cannot parse.
   Converting here keeps ONE source of truth — the print block in app/globals.css, the same
   block the screen uses when a finance signatory prints the page — instead of a second hand
   -maintained palette for the document, which is what the deleted file had become.
   tests/unit/lib/contrast.test.ts runs the same conversion to measure the theme. */
function oklchToHex(l: number, c: number, h: number): string {
  const hr = (h * Math.PI) / 180
  const a = c * Math.cos(hr)
  const b = c * Math.sin(hr)
  const lp = l + 0.3963377774 * a + 0.2158037573 * b
  const mp = l - 0.1055613458 * a - 0.0638541728 * b
  const sp = l - 0.0894841775 * a - 1.291485548 * b
  const [L, M, S] = [lp ** 3, mp ** 3, sp ** 3]
  const lin = [
    4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
  ]
  const hex = lin
    .map((x) => {
      const v = x <= 0.0031308 ? 12.92 * x : 1.055 * Math.max(x, 0) ** (1 / 2.4) - 0.055
      return Math.round(Math.min(1, Math.max(0, v)) * 255)
        .toString(16)
        .padStart(2, '0')
    })
    .join('')
  return `#${hex}`
}

/** Every `--name: oklch(l c h)` in one block of globals.css, as hex. */
function readBlock(css: string, from: number): Record<string, string> {
  if (from === -1) return {}
  const block = css.slice(from, css.indexOf('}', from))
  const out: Record<string, string> = {}
  for (const m of block.matchAll(/--([a-z0-9-]+):\s*oklch\(([\d.]+)\s+([\d.]+)\s+([\d.]+)\)/g)) {
    if (!(m[1] in out)) out[m[1]] = oklchToHex(Number(m[2]), Number(m[3]), Number(m[4]))
  }
  return out
}

/* The print palette, in the names the document styles already use. The screen's theme has
   no green and no second grey tier any more (ADR-0006), so `ok` is the foreground and
   `faint` is the muted foreground: on paper a settled state is an ordinary word, and the
   de-emphasis tier that could not carry a sentence has nothing left to say. */
const PRINT_KEYS: Record<keyof PrintPalette, string> = {
  bg: 'background',
  fg: 'foreground',
  mut: 'muted-foreground',
  faint: 'muted-foreground',
  line: 'border',
  hair: 'border',
  accent: 'primary',
  signal: 'signal',
  critical: 'destructive',
  ok: 'foreground',
  ghost: 'border',
}

export function printPalette(): PrintPalette {
  if (palette) return palette
  const css = readFileSync(join(process.cwd(), 'app', 'globals.css'), 'utf8')
  // The light `:root` is the base; the `@media print` block overrides what paper needs.
  const base = readBlock(css, css.indexOf(':root {'))
  /* The print rule is found by its selector's stable head. It used to be matched by the whole
     selector through its `{`, and when the block gained a fourth scope (`:root:not(...)`, the
     system theme) the lookup returned -1, readBlock answered {}, and every PDF quietly took the
     SCREEN palette (the critical red came out #e7000b, the hairlines the screen grey). A miss
     now throws rather than printing the wrong colours. */
  const printAt = css.indexOf(':root, :root[data-theme="dark"], :root[data-theme="light"]', css.lastIndexOf('@media print'))
  if (printAt === -1) throw new Error('lib/documents/render: app/globals.css has no print palette rule under @media print')
  const print = readBlock(css, printAt)
  const merged = { ...base, ...print }
  const out = {} as PrintPalette
  for (const [key, name] of Object.entries(PRINT_KEYS) as [keyof PrintPalette, string][]) {
    const value = merged[name]
    if (!value) throw new Error(`lib/documents/render: app/globals.css has no --${name} (for the document's "${key}")`)
    out[key] = value
  }
  palette = out
  return palette
}

export type DocSection = {
  title: string
  paragraphs?: string[]
  rows?: { label: string; value: string }[]
  table?: { head: string[]; rows: string[][]; numeric?: boolean[] }
}

export type GenericDocument = {
  title: string
  subtitle?: string
  meta: { label: string; value: string }[]
  sections: DocSection[]
  hashes?: { label: string; sha256: string }[]
  footer: string
  lang: 'en' | 'tr'
}

export function baseStyles(R: Pdf) {
  const c = printPalette()
  return R.StyleSheet.create({
    page: { paddingTop: 40, paddingBottom: 48, paddingHorizontal: 44, fontFamily: PDF_SANS, fontSize: 9.5, color: c.fg, backgroundColor: c.bg, lineHeight: 1.4 },
    kicker: { fontFamily: PDF_MONO, fontSize: 7.5, color: c.mut, textTransform: 'uppercase', letterSpacing: 0.8 },
    h1: { fontSize: 20, fontWeight: 500, marginTop: 6 },
    h2: { fontSize: 13, fontWeight: 500, marginTop: 14, marginBottom: 4, paddingTop: 8, borderTopWidth: 0.6, borderTopColor: c.line },
    para: { marginTop: 3 },
    mut: { color: c.mut },
    mono: { fontFamily: PDF_MONO, fontSize: 8 },
    row: { flexDirection: 'row', borderBottomWidth: 0.4, borderBottomColor: c.hair, paddingVertical: 2.5 },
    th: { fontFamily: PDF_MONO, fontSize: 6.8, color: c.mut, textTransform: 'uppercase' },
    cell: { flex: 1, paddingRight: 4 },
    footer: { position: 'absolute', bottom: 22, left: 44, right: 44, fontFamily: PDF_MONO, fontSize: 6.5, color: c.mut, flexDirection: 'row', justifyContent: 'space-between' },
  })
}

export function tableView(R: Pdf, table: { head: string[]; rows: string[][]; numeric?: boolean[] }, s: ReturnType<typeof baseStyles>): ReactElement {
  const { Text, View } = R
  const align = (i: number) => (table.numeric?.[i] ? { textAlign: 'right' as const } : {})
  return h(
    View,
    null,
    h(View, { style: s.row, fixed: false }, ...table.head.map((x, i) => h(Text, { key: `h${i}`, style: [s.cell, s.th, align(i)] }, x))),
    ...table.rows.map((r, ri) => h(View, { key: `r${ri}`, style: s.row, wrap: false }, ...r.map((x, i) => h(Text, { key: `c${i}`, style: [s.cell, align(i)] }, x)))),
  )
}

/** Render a generic document to PDF bytes. */
export async function renderDocumentPdf(doc: GenericDocument): Promise<Buffer> {
  const R = await loadPdf()
  const { Document, Page, Text, View, renderToBuffer } = R
  return renderPdfSerially(() => {
    registerPdfFonts(R)
    const s = baseStyles(R)
    const page = h(
      Page,
      { size: 'A4', style: s.page },
      h(Text, { style: s.kicker }, doc.subtitle ?? ''),
      h(Text, { style: s.h1 }, doc.title),
      h(View, { style: { marginTop: 6 } }, ...doc.meta.map((m, i) => h(Text, { key: i, style: [s.mono, s.mut] }, `${m.label}: ${m.value}`))),
      ...doc.sections.map((sec, i) =>
        h(
          View,
          { key: `s${i}` },
          h(Text, { style: s.h2 }, sec.title),
          ...(sec.paragraphs ?? []).map((p, j) => h(Text, { key: `p${j}`, style: s.para }, p)),
          ...(sec.rows ?? []).map((r, j) => h(View, { key: `k${j}`, style: s.row }, h(Text, { style: [s.cell, s.mut] }, r.label), h(Text, { style: s.cell }, r.value))),
          sec.table ? tableView(R, sec.table, s) : null,
        ),
      ),
      doc.hashes && doc.hashes.length > 0
        ? h(View, { style: { marginTop: 12 } }, ...doc.hashes.map((x, i) => h(Text, { key: i, style: s.mono }, `${x.label}  sha256:${x.sha256}`)))
        : null,
      h(View, { style: s.footer, fixed: true }, h(Text, null, doc.footer), h(Text, { render: ({ pageNumber, totalPages }: { pageNumber: number; totalPages: number }) => `${pageNumber} / ${totalPages}` })),
    )
    return renderToBuffer(h(Document, { title: doc.title, language: doc.lang }, page) as Parameters<typeof renderToBuffer>[0])
  })
}
