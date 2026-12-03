/* THE LANDING PAGE TELLS NO NUMBER, LOADS NOTHING FROM ANYONE ELSE, AND DOES NOT ANIMATE ITSELF
   (Round 3 · Stage 10, lane B, 10 Oct 2026; LANDING-PLAN.md §4–§6, STAGE10-SPEC lane B item 3).

   The front door's claim is the published record and the four real states, so its prose carries no
   figure of its own (a number in a sentence is a promise the page cannot keep: the values are
   `[data-landing-data]`, drawn by the figure cells from the published series). Held in the source:

     (a) `messages/{en,tr}/landing.json` contain no digit in any string;
     (b) in the `.tsx` files under components/landing no JSX text node, and no string / numeric / template literal
         that is itself a JSX child (or a branch of a conditional, `&&`, `??`, `+` or template that is
         one), contains a digit. Class names and props are not children; a call's argument is a message
         KEY, not a child, and is not read;
     (c) no file under `components/landing/**` imports `motion`, `motion/react` or `framer-motion`.
         House code never does (tests/perimeter/house-style.test.ts rule 2: "only catalog files import
         it"), and catalog files live in `components/ui/**` — outside this tree — so a catalog wrapper
         here imports the catalog FILE, never the library. `CATALOG_IN_LANDING` is the (empty) list of
         files recorded as catalog inside this tree; a stale entry fails;
     (d) nothing under `components/landing/**` asks a third party for anything: no `fetch(`,
         `sendBeacon(` or `XMLHttpRequest` to an absolute or protocol-relative URL, no `src`, `srcSet`
         or `poster` that starts `http(s)://` or `//` (the CSP is strict: no CDN image, font or
         script), no `<link>` / `<script>` pointing off-origin, no `url(http…)` in a style string.

     (e) the weekly prices email's field (Round 4 · Part 2, L-PRICES; founder, 11 Oct 2026: built
         now) asks no one else: <PricesSubscribe> posts to this app's own Server Action
         (`subscribePricesAction`), with the honeypot inside an `aria-hidden` box out of the tab
         order, and nothing loaded from anywhere (rule (d) covers its file like every other). Since
         17 Oct 2026 (landing part 5f; the founder, shown the row: "remove that") the landing draws
         NO form: `closing.tsx` no longer imports it and nothing on the landing renders a <form>;
         the file stays for its two link pages and a later entry point (CONNECT LIST row 34).

   The AST walk is TypeScript's; the negative controls at the foot prove each rule reports. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

import { code, read, repoFiles, ROOT } from '../helpers/perimeter'

const TREE = 'components/landing'
const SOURCES = repoFiles([TREE], ['.ts', '.tsx'])
const TSX = SOURCES.filter((f) => f.endsWith('.tsx'))

/** Files under components/landing/** recorded as catalog (installed unmodified, rule 16). The catalog
 *  convention puts them in components/ui/**, so this is empty; a file listed here may import `motion`. */
export const CATALOG_IN_LANDING: readonly string[] = []

type Hit = { file: string; line: number; text: string }

function parse(file: string, src: string): ts.SourceFile {
  return ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
}

const lineOf = (sf: ts.SourceFile, node: ts.Node): number => sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1
const DIGIT = /\p{Nd}/u
/** A character reference (`&nbsp;`, `&#8212;`) is not a digit the reader sees. */
const withoutEntities = (s: string): string => s.replace(/&#?[A-Za-z0-9]+;/g, '')

/* ── (a) the messages ─────────────────────────────────────────────────────────────────────── */

export function digitsInMessages(json: unknown, path = ''): string[] {
  if (typeof json === 'string') return DIGIT.test(json) ? [`${path}: ${json.slice(0, 80)}`] : []
  if (Array.isArray(json)) return json.flatMap((v, i) => digitsInMessages(v, `${path}[${i}]`))
  if (json && typeof json === 'object') return Object.entries(json).flatMap(([k, v]) => digitsInMessages(v, path ? `${path}.${k}` : k))
  return []
}

/* ── (b) JSX children ─────────────────────────────────────────────────────────────────────── */

/** The literal text a JSX-child expression would draw itself (not what a call returns). */
function drawnLiterals(e: ts.Expression): { node: ts.Node; text: string }[] {
  if (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isNonNullExpression(e) || ts.isSatisfiesExpression(e)) return drawnLiterals(e.expression)
  if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) return [{ node: e, text: e.text }]
  if (ts.isNumericLiteral(e)) return [{ node: e, text: e.text }]
  if (ts.isTemplateExpression(e)) {
    return [{ node: e, text: e.head.text + e.templateSpans.map((s) => s.literal.text).join('') }, ...e.templateSpans.flatMap((s) => drawnLiterals(s.expression))]
  }
  if (ts.isConditionalExpression(e)) return [...drawnLiterals(e.whenTrue), ...drawnLiterals(e.whenFalse)]
  if (ts.isBinaryExpression(e)) {
    const op = e.operatorToken.kind
    if (op === ts.SyntaxKind.AmpersandAmpersandToken) return drawnLiterals(e.right)
    if (op === ts.SyntaxKind.BarBarToken || op === ts.SyntaxKind.QuestionQuestionToken || op === ts.SyntaxKind.PlusToken) return [...drawnLiterals(e.left), ...drawnLiterals(e.right)]
  }
  return []
}

export function digitsInJsxChildren(file: string, src: string): Hit[] {
  const sf = parse(file, src)
  const out: Hit[] = []
  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node)) {
      const t = withoutEntities(node.text)
      if (DIGIT.test(t)) out.push({ file, line: lineOf(sf, node), text: node.text.trim().slice(0, 80) })
    } else if (ts.isJsxExpression(node) && node.expression && (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent))) {
      for (const lit of drawnLiterals(node.expression)) {
        if (DIGIT.test(lit.text)) out.push({ file, line: lineOf(sf, lit.node), text: lit.text.slice(0, 80) })
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return out
}

/* ── (c) motion ───────────────────────────────────────────────────────────────────────────── */

const MOTION = /^(motion|motion\/.+|framer-motion(\/.+)?)$/

export function motionImports(file: string, src: string): Hit[] {
  const sf = parse(file, src)
  const out: Hit[] = []
  const visit = (node: ts.Node) => {
    let spec: string | null = null
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) spec = node.moduleSpecifier.text
    else if (ts.isCallExpression(node)) {
      const callee = node.expression
      const arg = node.arguments[0]
      const isImport = callee.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(callee) && callee.text === 'require')
      if (isImport && arg && (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg))) spec = arg.text
    } else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference) && ts.isStringLiteral(node.moduleReference.expression)) {
      spec = node.moduleReference.expression.text
    }
    if (spec !== null && MOTION.test(spec)) out.push({ file, line: lineOf(sf, node), text: spec })
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return out
}

/* ── (d) off-origin requests ──────────────────────────────────────────────────────────────── */

/** `http://…`, `https://…`, `//host/…` (a protocol-relative URL), or `ws(s)://`. Not `/path`. */
const OFF_ORIGIN = /^\s*(?:(?:https?|wss?):)?\/\/\S/i

const strOf = (e: ts.Expression | undefined): string | null => {
  if (!e) return null
  if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) return e.text
  if (ts.isTemplateExpression(e)) return e.head.text
  return null
}

export function offOriginRequests(file: string, src: string): Hit[] {
  const sf = parse(file, src)
  const out: Hit[] = []
  const hit = (node: ts.Node, text: string) => out.push({ file, line: lineOf(sf, node), text: text.slice(0, 80) })
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node)) {
      const callee = node.expression
      const name = ts.isIdentifier(callee) ? callee.text : ts.isPropertyAccessExpression(callee) ? callee.name.text : ''
      if (name === 'fetch' || name === 'sendBeacon' || name === 'open' /* XMLHttpRequest.open(method, url) */) {
        const arg = name === 'open' ? node.arguments[1] : node.arguments[0]
        const s = strOf(arg)
        if (s !== null && OFF_ORIGIN.test(s)) hit(node, `${name}(${s})`)
      }
    } else if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && ['WebSocket', 'EventSource', 'Worker', 'SharedWorker'].includes(node.expression.text)) {
      const s = strOf(node.arguments?.[0])
      if (s !== null && OFF_ORIGIN.test(s)) hit(node, `new ${node.expression.text}(${s})`)
    } else if (ts.isJsxAttribute(node) && node.initializer) {
      const attr = node.name.getText(sf)
      const init = node.initializer
      const value = ts.isStringLiteral(init) ? init.text : ts.isJsxExpression(init) ? strOf(init.expression) : null
      if (value !== null) {
        const el = node.parent.parent
        const tag = ts.isJsxOpeningElement(el) || ts.isJsxSelfClosingElement(el) ? el.tagName.getText(sf) : ''
        const loads = /^(src|srcSet|srcset|poster)$/.test(attr) || (attr === 'href' && /^(link)$/i.test(tag)) || (attr === 'data' && /^object$/i.test(tag))
        if (loads && value.split(',').some((part) => OFF_ORIGIN.test(part))) hit(node, `<${tag} ${attr}="${value}">`)
      }
    } else if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node)) {
      const text = ts.isTemplateHead(node) ? node.text : node.text
      if (/url\(\s*['"]?\s*(?:https?:)?\/\//i.test(text) || /@import\s+(?:url\()?\s*['"]?\s*(?:https?:)?\/\//i.test(text)) hit(node, text)
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return out
}

const show = (hits: Hit[]): string[] => hits.map((h) => `${h.file}:${h.line}  ${h.text}`)

/* ── the rules ────────────────────────────────────────────────────────────────────────────── */

describe('the landing page — no number in a sentence, nothing from anyone else, no motion of its own', () => {
  it('(a) the landing messages (EN and TR) contain no digit', () => {
    for (const locale of ['en', 'tr']) {
      const json = JSON.parse(readFileSync(join(ROOT, 'messages', locale, 'landing.json'), 'utf8')) as unknown
      expect(digitsInMessages(json), `messages/${locale}/landing.json: a figure belongs in a [data-landing-data] cell, not in a sentence`).toEqual([])
    }
  })

  it('the scan sees the landing components (the rules below are not vacuous)', () => {
    expect(TSX.length, `${TREE}/**/*.tsx`).toBeGreaterThan(0)
    expect(SOURCES.some((f) => f === `${TREE}/beacon.tsx`), 'components/landing/beacon.tsx is the first-party beacon').toBe(true)
  })

  it('(b) no JSX text node or string literal child in components/landing/** contains a digit', () => {
    const hits = TSX.flatMap((f) => digitsInJsxChildren(f, read(f)))
    expect(show(hits), 'move the figure into a [data-landing-data] cell, or say it in words').toEqual([])
  })

  it('(c) no file under components/landing/** imports motion or framer-motion (catalog wrappers import the catalog file)', () => {
    const hits = SOURCES.filter((f) => !CATALOG_IN_LANDING.includes(f)).flatMap((f) => motionImports(f, read(f)))
    expect(show(hits), 'house code never imports motion (house-style rule 2); a catalog file lives in components/ui/**').toEqual([])
    for (const f of CATALOG_IN_LANDING) expect(SOURCES, `${f} is listed as catalog but no longer exists`).toContain(f)
    for (const f of CATALOG_IN_LANDING) expect(motionImports(f, read(f)), `${f} is listed as catalog but imports no motion: delete the entry`).not.toEqual([])
  })

  it('(d) nothing under components/landing/** requests a third party: no off-origin fetch, beacon, image, font, script or stylesheet', () => {
    const hits = SOURCES.flatMap((f) => offOriginRequests(f, read(f)))
    expect(show(hits), 'the CSP is strict (connect-src, img-src, font-src, script-src \'self\'): same origin only').toEqual([])
  })
})

/* ── (e) the weekly prices email's field ─────────────────────────────────────────────────── */

describe('the weekly prices email, off the landing since part 5f (Round 4 · Part 2)', () => {
  it('(e) the landing draws no form; the field still posts to the app\'s own action, with the honeypot out of reach', () => {
    const closing = read(`${TREE}/closing.tsx`)
    expect(closing, 'the founder, 17 Oct 2026: "remove that"').not.toMatch(/<PricesSubscribe\b/)
    expect(closing).not.toMatch(/from '@\/components\/landing\/prices-subscribe'/)
    const landing = SOURCES.filter((f) => !f.endsWith('/prices-subscribe.tsx')).filter((f) => /<form\b|<PricesSubscribe\b|<AuthForm\b/.test(code(f)))
    expect(landing, 'no form anywhere else on the landing either').toEqual([])
    const form = read(`${TREE}/prices-subscribe.tsx`)
    expect(form).toMatch(/import \{[^}]*subscribePricesAction[^}]*\} from '@\/lib\/actions\/public\/prices'/)
    expect(form).toMatch(/action=\{subscribePricesAction\}/)
    expect(form).toMatch(/<div aria-hidden="true"[^>]*data-honeypot="">\s*<input[^>]*name="website"[^>]*tabIndex=\{-1\}[^>]*autoComplete="off"/)
    expect(form).toMatch(/variant="outline"/)
    expect(offOriginRequests(`${TREE}/prices-subscribe.tsx`, form)).toEqual([])
    expect(digitsInJsxChildren(`${TREE}/prices-subscribe.tsx`, form)).toEqual([])
  })
})

/* ── negative controls: each scanner reports what it is for ────────────────────────────────── */

describe('negative controls', () => {
  const tsx = (body: string) => `export function X() { return (${body}) }`

  it('(a) a digit in a message is reported, a plain sentence and a placeholder are not', () => {
    expect(digitsInMessages({ a: { b: 'Save 20 percent' } })).toHaveLength(1)
    expect(digitsInMessages({ a: ['one', 'No 3 here'] })).toHaveLength(1)
    expect(digitsInMessages({ a: 'Published {date}', b: 'Offer it, then someone buys it.' })).toEqual([])
  })

  it('(b) JSX text and literal children with a digit are reported', () => {
    expect(digitsInJsxChildren('x.tsx', tsx('<p>Step 1 of the flow</p>'))).toHaveLength(1)
    expect(digitsInJsxChildren('x.tsx', tsx("<p>{'Step 2'}</p>"))).toHaveLength(1)
    expect(digitsInJsxChildren('x.tsx', tsx('<p>{`Step ${n} of 4`}</p>'))).toHaveLength(1)
    expect(digitsInJsxChildren('x.tsx', tsx("<p>{open ? 'Hide' : 'Show 3'}</p>"))).toHaveLength(1)
    expect(digitsInJsxChildren('x.tsx', tsx('<p>{3}</p>'))).toHaveLength(1)
    expect(digitsInJsxChildren('x.tsx', tsx('<><b>ok</b>{cond && <i>4 things</i>}</>'))).toHaveLength(1)
  })

  it('(b) class names, props, message keys, entities and plain words are not children', () => {
    expect(digitsInJsxChildren('x.tsx', tsx('<p className="mt-4 w-[68ch] gap-12" data-n="3" aria-label="Step 1">Plain words</p>'))).toEqual([])
    expect(digitsInJsxChildren('x.tsx', tsx("<p>{t('step1.title')}</p>"))).toEqual([])
    expect(digitsInJsxChildren('x.tsx', tsx('<p>Wait&nbsp;a moment &#8212; then go</p>'))).toEqual([])
    expect(digitsInJsxChildren('x.tsx', tsx('<p>{items.map((i) => <b key={i.id}>{i.name}</b>)}</p>'))).toEqual([])
  })

  it('(c) every way of importing motion is reported; other imports are not', () => {
    expect(motionImports('x.ts', "import { motion } from 'motion/react'")).toHaveLength(1)
    expect(motionImports('x.ts', "import { motion } from 'framer-motion'")).toHaveLength(1)
    expect(motionImports('x.ts', "import { animate } from 'motion'")).toHaveLength(1)
    expect(motionImports('x.ts', "export { motion } from 'motion/react'")).toHaveLength(1)
    expect(motionImports('x.ts', "const m = await import('motion/react')")).toHaveLength(1)
    expect(motionImports('x.ts', "const m = require('framer-motion')")).toHaveLength(1)
    expect(motionImports('x.ts', "import { cn } from '@/lib/utils'\nimport { Marquee } from '@/components/ui/marquee'\nimport motionless from './motionless'")).toEqual([])
  })

  it('(d) an off-origin fetch, beacon, image, stylesheet or font is reported; a same-origin one is not', () => {
    expect(offOriginRequests('x.ts', "fetch('https://example.com/x')")).toHaveLength(1)
    expect(offOriginRequests('x.ts', "fetch('//cdn.example.com/x')")).toHaveLength(1)
    expect(offOriginRequests('x.ts', "navigator.sendBeacon('http://t.example/b', '{}')")).toHaveLength(1)
    expect(offOriginRequests('x.ts', "new WebSocket('wss://live.example/feed')")).toHaveLength(1)
    expect(offOriginRequests('x.tsx', tsx('<img src="https://images.example/a.png" alt="" />'))).toHaveLength(1)
    expect(offOriginRequests('x.tsx', tsx('<img srcSet="/a.png 1x, https://images.example/a2.png 2x" alt="" />'))).toHaveLength(1)
    expect(offOriginRequests('x.tsx', tsx('<video poster="//cdn.example/p.jpg" />'))).toHaveLength(1)
    expect(offOriginRequests('x.tsx', tsx('<link rel="stylesheet" href="https://fonts.googleapis.com/css" />'))).toHaveLength(1)
    expect(offOriginRequests('x.ts', "const css = `@import url('https://fonts.googleapis.com/css')`")).toHaveLength(1)
    expect(offOriginRequests('x.ts', "const bg = 'url(https://images.example/a.png)'")).toHaveLength(1)
    expect(offOriginRequests('x.ts', "navigator.sendBeacon('/api/v1/landing/beacon', body)\nfetch('/api/v1/landing/beacon', { method: 'POST' })")).toEqual([])
    expect(offOriginRequests('x.tsx', tsx('<img src="/brand/mark.svg" alt="" /><a href="https://example.com/terms">Terms</a>'))).toEqual([])
  })
})
