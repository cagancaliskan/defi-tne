/* One PDF on stdin → its text layer on stdout, via pdfjs-dist. A child process of
   pdf-text.test.ts, one per document, on purpose: @react-pdf names every font subset alike
   (BAZZZZ+Geist-Regular) and pdfjs keeps parsed fonts per process by that name, so a second
   document read in the same process borrowed the first one's glyph map (every Turkish ı came
   out as '+'). A fresh process per document cannot. Plain ESM, no TypeScript, no repo imports.

   Lines: items keep the order the document emitted them in; a new line starts when the baseline
   moves. Pages are marked. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = process.cwd()
const pdfjs = await import(pathToFileURL(join(root, 'node_modules', 'pdfjs-dist', 'legacy', 'build', 'pdf.mjs')).href)
const standardFontDataUrl = pathToFileURL(join(root, 'node_modules', 'pdfjs-dist', 'standard_fonts') + '/').href

const task = pdfjs.getDocument({ data: new Uint8Array(readFileSync(0)), standardFontDataUrl, useSystemFonts: false, isEvalSupported: false, verbosity: 0 })
const doc = await task.promise
const out = []
for (let n = 1; n <= doc.numPages; n++) {
  const page = await doc.getPage(n)
  const content = await page.getTextContent()
  out.push(`--- page ${n} of ${doc.numPages} ---`)
  let line = ''
  let y = null
  for (const item of content.items) {
    if (typeof item.str !== 'string') continue
    const base = Math.round(item.transform[5])
    if (y !== null && base !== y) {
      if (line.trim()) out.push(line.trimEnd())
      line = ''
    }
    y = base
    line += item.str
    if (item.hasEOL) {
      if (line.trim()) out.push(line.trimEnd())
      line = ''
      y = null
    }
  }
  if (line.trim()) out.push(line.trimEnd())
  page.cleanup()
}
await task.destroy()
process.stdout.write(out.join('\n') + '\n')
