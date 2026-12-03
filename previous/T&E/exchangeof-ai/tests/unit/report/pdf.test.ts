/* The PDF surface (critic F42; debt #19, 12 Oct 2026): the document is set in Geist and Geist Mono
   from STATIC TTFs vendored under public/fonts/pdf (never read from node_modules), the minus sign
   U+2212 and the Turkish letters ş ğ ı İ exist in the registered faces, every character the report
   prints exists in them (or is spelled by forPdf), the generic document renderer and the report
   renderer both produce a PDF, and the print palette is read from app/globals.css (the only place
   a colour value may exist). The text-layer golden is tests/golden/report/pdf-text.test.ts. */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { forPdf, loadPdf, printPalette, registerPdfFonts, renderDocumentPdf, PDF_MONO, PDF_SANS } from '@/lib/documents/render'
import { reportT } from '@/lib/report/i18n'
import { toViewModel } from '@/lib/report/model'
import { renderReportPdf } from '@/lib/report/pdf'
import { flatten, present } from '@/lib/report/present'
import { LEGACY, RUN, SUPPRESSED } from '../../golden/report/fixture'

type FontFace = { load: () => Promise<void>; data: { postscriptName: string; hasGlyphForCodePoint: (c: number) => boolean } }
async function face(family: string, weight: number): Promise<FontFace> {
  const R = await loadPdf()
  registerPdfFonts(R)
  const font = (R.Font as unknown as { getFont: (d: { fontFamily: string; fontWeight: number }) => FontFace }).getFont({ fontFamily: family, fontWeight: weight })
  await font.load()
  return font
}

describe('pdf', () => {
  it('the registered Geist faces carry U+2212 and the Turkish letters', async () => {
    for (const [family, weight, name] of [
      [PDF_SANS, 400, 'Geist-Regular'],
      [PDF_SANS, 500, 'Geist-Medium'],
      [PDF_MONO, 400, 'GeistMono-Regular'],
      [PDF_MONO, 500, 'GeistMono-Medium'],
    ] as const) {
      const font = await face(family, weight)
      expect(font.data.postscriptName).toBe(name)
      for (const ch of ['−', 'ş', 'ğ', 'ı', 'İ', 'ö', 'ü', 'ç', 'Ş', 'Ğ', '$']) expect(font.data.hasGlyphForCodePoint(ch.codePointAt(0) as number), `${name} ${ch}`).toBe(true)
    }
  }, 30_000)

  it('the faces are vendored TTFs under public/fonts/pdf with the OFL, and render.ts never reads node_modules or Newsreader', () => {
    for (const f of ['Geist-Regular.ttf', 'Geist-Medium.ttf', 'GeistMono-Regular.ttf', 'GeistMono-Medium.ttf', 'OFL.txt']) expect(existsSync(join(process.cwd(), 'public', 'fonts', 'pdf', f)), f).toBe(true)
    const code = readFileSync(join(process.cwd(), 'lib', 'documents', 'render.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(code).not.toMatch(/node_modules/)
    expect(code).not.toMatch(/@ibm|plex/i)
    expect(existsSync(join(process.cwd(), 'public', 'fonts', 'newsreader-latin-wght-normal.woff2'))).toBe(false)
    expect(existsSync(join(process.cwd(), 'public', 'fonts', 'NEWSREADER-LICENSE.txt'))).toBe(false)
  })

  it('every character the report prints exists in Geist (a missing one falls back to Helvetica and prints another letter)', async () => {
    const faces = await Promise.all([face(PDF_SANS, 400), face(PDF_SANS, 500), face(PDF_MONO, 400)])
    for (const lang of ['en', 'tr'] as const) {
      const t = reportT(lang)
      for (const fixture of [RUN(lang), SUPPRESSED(lang), LEGACY(lang)]) {
        const text = forPdf(flatten(present(toViewModel(fixture), t)).join('\n'))
        const missing = new Set<string>()
        for (const ch of text) if (ch !== '\n' && ch.trim() !== '' && !faces.every((f) => f.data.hasGlyphForCodePoint(ch.codePointAt(0) as number))) missing.add(ch)
        expect([...missing], `${lang}: characters Geist lacks`).toEqual([])
      }
    }
    expect(forPdf('L = 1 + 2·Σ(k=1..14) ρ_k')).toBe('L = 1 + 2·sum(k=1..14) rho_k')
  }, 30_000)

  it('the print palette comes from the @media print rule in app/globals.css, not the screen', () => {
    const c = printPalette()
    expect(c.bg).toMatch(/^#/)
    expect(Object.keys(c)).toHaveLength(11)
    /* Pinned to the PRINT values (23 Sep 2026). Until then the lookup missed the four-scope
       print rule and every PDF took the screen palette — critical #e7000b, hairlines #e5e5e5,
       muted #737373 — so these pins fail if the lookup ever misses again. */
    expect(c.critical).toBe('#b3000b') // --destructive oklch(0.48 0.2 27.325), the print red
    expect(c.line).toBe('#c4c4c4') // --border oklch(0.82 0 0)
    expect(c.mut).toBe('#525252') // --muted-foreground oklch(0.44 0 0)
    expect(c.signal).toBe('#784a00') // --signal oklch(0.45 0.11 75)
  })

  it('renders the generic document (evidence packs, briefings)', async () => {
    const buf = await renderDocumentPdf({ title: 'Evidence pack', lang: 'en', meta: [{ label: 'slice', value: 'SL-1' }], sections: [{ title: 'Items', table: { head: ['item', 'sha256'], rows: [['consent', 'ab'.repeat(32)]] } }], hashes: [{ label: 'pack', sha256: 'cd'.repeat(32) }], footer: 'Exchange of AI' })
    expect(buf.subarray(0, 5).toString('latin1')).toBe('%PDF-')
  }, 30_000)

  it('a Turkish report rendered after an English one, or beside one, keeps its ı in the text layer', async () => {
    /* The font registry is process-wide and fontkit caches a glyph with the code points of the
       first text that reached it: Turkish after English once wrote U+FFFD for every ı into the
       PDF (drawn right, extracted wrong). The faces are registered afresh and documents queue. */
    const render = (lang: 'en' | 'tr') => {
      const t = reportT(lang)
      return renderReportPdf(present(toViewModel(RUN(lang)), t), t)
    }
    const [en, tr] = await Promise.all([render('en'), render('tr')])
    expect(en.subarray(0, 5).toString('latin1')).toBe('%PDF-')
    expect(tr.length).toBeGreaterThan(10_000)
    expect(en.toString('latin1')).toContain('Geist')
    expect(tr.toString('latin1')).not.toMatch(/IBMPlex/)
    // Read the Turkish one back through pdfjs (a child process: tests/golden/report/pdf-text-extract.mjs).
    const text = execFileSync(process.execPath, [join(process.cwd(), 'tests', 'golden', 'report', 'pdf-text-extract.mjs')], { input: tr, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })
    expect(text).toContain('Bağlantının')
    expect(text).not.toContain('\uFFFD')
  }, 60_000)

  it('renders the suppressed report in Turkish', async () => {
    const t = reportT('tr')
    const buf = await renderReportPdf(present(toViewModel(SUPPRESSED('tr')), t), t)
    expect(buf.length).toBeGreaterThan(10_000)
  }, 30_000)
})
