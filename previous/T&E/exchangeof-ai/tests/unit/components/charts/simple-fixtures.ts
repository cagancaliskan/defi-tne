/* Shared by the simple-*.test.ts files (not a test file itself, so vitest does not collect it).

   The words come from the merged catalogue (.generated/messages/<locale>.json) exactly as the
   server's `getTranslations(...).raw` would hand them over; the payloads are the Technical
   chart's fixture story (tests/unit/charts/story.ts) — published days only, a methodology
   change, a run of assessment days in July, a revision — so both modes are tested on one data
   set. Nothing here is a figure anyone reads (CLAUDE.md rule 2). */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { simpleWords, type RawMessages, type SimpleWords } from '@/components/charts/simple/words'

const ROOT = join(__dirname, '..', '..', '..', '..')

export function messages(locale: 'en' | 'tr'): Record<string, unknown> {
  return JSON.parse(readFileSync(join(ROOT, '.generated', 'messages', `${locale}.json`), 'utf8')) as Record<string, unknown>
}

function at(tree: unknown, path: string): unknown {
  let cur: unknown = tree
  for (const k of path.split('.')) cur = cur && typeof cur === 'object' ? (cur as Record<string, unknown>)[k] : undefined
  return cur
}

export function rawOf(locale: 'en' | 'tr'): RawMessages {
  const m = messages(locale)
  return (ns, key) => at(m[ns], key)
}

export function words(locale: 'en' | 'tr' = 'en'): SimpleWords {
  return simpleWords(rawOf(locale))
}

// ── a static walker over React's markup (e2e/fixtures/figures.ts `bareDigits`, statically) ──

type Node = { tag: string; attrs: string }
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'])
const ALLOWED = (n: Node) =>
  /\bdata-(figure|figure-cell|stamp|money|rate|allow-digits)\b/.test(n.attrs) || ['code', 'kbd', 'pre', 'time', 'samp', 'script', 'style', 'svg'].includes(n.tag) || /class="[^"]*\b(tabular-nums|font-mono)\b/.test(n.attrs)

/** Every text run that is a number and nothing else (no letter) with no figure-family ancestor. */
export function bareDigits(html: string): string[] {
  const out: string[] = []
  const stack: Node[] = []
  const re = /<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>|([^<]+)/g
  for (const m of html.matchAll(re)) {
    if (m[5] !== undefined) {
      const text = m[5].replace(/&[a-z#0-9]+;/gi, ' ')
      if (/\d/.test(text) && !/\p{L}/u.test(text) && !stack.some(ALLOWED)) out.push(text.trim())
      continue
    }
    const [, close, tag, attrs, self] = m
    if (close) {
      const i = stack.map((n) => n.tag).lastIndexOf(tag!.toLowerCase())
      if (i >= 0) stack.length = i
      continue
    }
    if (self || VOID.has(tag!.toLowerCase())) continue
    stack.push({ tag: tag!.toLowerCase(), attrs: attrs ?? '' })
  }
  return out
}

/** The formatted values of every figure and figure cell, in document order (e2e `figureStrings`). */
export function figureStrings(html: string): string[] {
  const out: string[] = []
  for (const m of html.matchAll(/data-figure-value="?"?[^>]*>([^<]+)</g)) out.push(m[1]!.trim())
  for (const m of html.matchAll(/data-figure-cell="[^"]*"[^>]*><span>([^<]+)</g)) out.push(m[1]!.trim())
  return out
}
