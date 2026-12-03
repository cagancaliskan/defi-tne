# Fonts

Self-hosted. Zero third-party requests is a hard rule (app CLAUDE.md).

## The screen (`app/fonts.ts`)

| file | face | source | coverage |
|---|---|---|---|
| `geist-sans-variable.woff2` | Geist Sans variable (body) | `geist` 1.7.2, `dist/fonts/geist-sans/Geist-Variable.woff2` | latin, latin-ext (incl. Turkish) |
| `geist-mono-variable.woff2` | Geist Mono variable (data) | `geist` 1.7.2, `dist/fonts/geist-mono/GeistMono-Variable.woff2` | latin, latin-ext (incl. Turkish) |

## The PDF (`lib/documents/render.ts`)

`pdf/` holds STATIC TTFs, because `@react-pdf/renderer` reads TTF/WOFF and not WOFF2, and
not a variable font. They are the same Geist family as the screen, copied out of the `geist`
package (`dist/fonts/`) so the document never reads `node_modules` at run time.

| file | face | registered as |
|---|---|---|
| `pdf/Geist-Regular.ttf`, `pdf/Geist-Medium.ttf` | Geist Sans 400 / 500 | `Geist` |
| `pdf/GeistMono-Regular.ttf`, `pdf/GeistMono-Medium.ttf` | Geist Mono 400 / 500 | `Geist Mono` |
| `pdf/OFL.txt` | SIL Open Font License 1.1, as shipped with the package | |

`tests/unit/report/pdf.test.ts` checks that the registered face carries U+2212 and the
Turkish letters; `tests/golden/report/pdf-text.test.ts` extracts the rendered text back out
of the PDF (pdfjs-dist) and diffs it, EN and TR. To refresh a TTF, copy it from the
package at the version above and record the version here.

The serverless bundle must include `public/fonts/pdf/**` for the routes that render a PDF
(next.config.ts `outputFileTracingIncludes`).
