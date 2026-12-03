/* The report PDF read back as TEXT — what a person or a screen reader gets out of the file,
   not the presentation strings the PDF is built from (golden.test.ts diffs those). The PDF is
   rendered with @react-pdf/renderer from the golden fixture, then pdfjs-dist extracts the text
   layer page by page; the extraction is byte-diffed against pdf-text.{en,tr}.txt. It catches
   what the strings cannot: a glyph the face lacks (U+2212 or ş ğ ı İ coming out as a
   replacement or dropping out), a font that failed to embed, a line that no longer fits.

   Each PDF is read in a child process (pdf-text-extract.mjs). Run twice, like the rest of tests/golden (pnpm test:golden): the second time under
   LC_ALL=tr_TR.UTF-8, where a locale-sensitive case or sort in the pipeline would show.
   PDF bytes carry a creation date, so the BYTES are not diffed — only the extracted text.

   Refresh: UPDATE_GOLDEN=1 pnpm tsx --test tests/golden/report/pdf-text.test.ts — read the
   diff before keeping it. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { reportT } from '@/lib/report/i18n'
import { toViewModel } from '@/lib/report/model'
import { renderReportPdf } from '@/lib/report/pdf'
import { present } from '@/lib/report/present'
import { RUN } from './fixture'

const DIR = join(process.cwd(), 'tests', 'golden', 'report')
const UPDATE = process.env.UPDATE_GOLDEN === '1'

/** The text layer of a PDF, in a child process of its own (see pdf-text-extract.mjs for why). */
function pdfText(bytes: Buffer): string {
  return execFileSync(process.execPath, [join(DIR, 'pdf-text-extract.mjs')], { input: bytes, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, cwd: process.cwd() })
}

for (const lang of ['en', 'tr'] as const) {
  test(`pdf text layer — full report (${lang})`, async () => {
    const t = reportT(lang)
    const bytes = await renderReportPdf(present(toViewModel(RUN(lang)), t), t)
    assert.equal(bytes.subarray(0, 5).toString('latin1'), '%PDF-')
    const text = pdfText(bytes)

    // The face is Geist, embedded; nothing falls back, and nothing came from node_modules' Plex.
    const raw = bytes.toString('latin1')
    assert.ok(/Geist/.test(raw), 'the Geist faces are embedded in the PDF')
    assert.ok(!/Plex/i.test(raw), 'no IBM Plex face in the PDF')
    assert.ok(!/�|\u0000/.test(text), 'no replacement character in the extracted text')
    assert.ok(text.includes('−'), 'U+2212 (a real minus) survives into the text layer')
    if (lang === 'tr') for (const ch of ['ş', 'ğ', 'ı', 'İ']) assert.ok(text.includes(ch), `${ch} survives into the Turkish text layer`)

    const p = join(DIR, `pdf-text.${lang}.txt`)
    if (UPDATE || !existsSync(p)) {
      writeFileSync(p, text)
      if (!UPDATE) console.log(`  golden: wrote pdf-text.${lang}.txt (first run)`)
      return
    }
    assert.equal(text, readFileSync(p, 'utf8'), `pdf-text.${lang}.txt differs from the committed expectation`)
  })
}
