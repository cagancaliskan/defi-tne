/* A label a component fills itself must reach it RAW.

   `components/{app,figure}/*` take some labels as templates and fill them with
   `fill(labels.x, { … })` — `<Timeline>`'s `band` ("{days}-day band"), `<Stepper>`'s `step`
   ("Step {n}"), `<Kanban>`'s `cards`/`refused`, `<DataTable>`'s `rowsShown`/`page`,
   `<Figure>`'s `n`/`pairs`/`complete`/`usdRef`. The number inside them is a figure the
   component formats through fmt-v0 (CLAUDE.md rule 1), so the page cannot format it.

   next-intl's `t('key')` FORMATS the message, and a message whose placeholder has no value
   throws `FORMATTING_ERROR: The intl string context variable "days" was not provided`. The
   page must therefore pass `t.raw('key')`. It happened twice — `/register/timeline` (the
   band label, seen in the dev overlay) and `/register/sources/new` (the stepper) — so this
   test reads both sides and fails on any call site that formats a template label.

   It derives the prop list from the components themselves, so a new filled label is covered
   the moment it is written. */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = process.cwd()

function walk(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(join(ROOT, dir))) {
    const rel = `${dir}/${e}`
    if (statSync(join(ROOT, rel)).isDirectory()) walk(rel, out)
    else if (rel.endsWith('.tsx') || rel.endsWith('.ts')) out.push(rel)
  }
  return out
}

const FILES = [...walk('app'), ...walk('components')]
const read = (f: string) => readFileSync(join(ROOT, f), 'utf8')

/** Props a component fills itself: `fill(labels.<prop>, …)`. */
const filledProps = (): Set<string> => {
  const props = new Set<string>()
  for (const f of FILES.filter((f) => f.startsWith('components/'))) {
    for (const m of read(f).matchAll(/fill\(labels\.([A-Za-z0-9_]+)/g)) props.add(m[1])
  }
  return props
}

/** Every message key (namespace-qualified) whose English string carries a {placeholder}. */
const placeholderKeys = (): Set<string> => {
  const keys = new Set<string>()
  const visit = (node: unknown, prefix: string) => {
    if (typeof node === 'string') {
      if (/\{\s*[A-Za-z0-9_]+\s*\}/.test(node)) keys.add(prefix)
      return
    }
    if (node && typeof node === 'object') {
      for (const [k, v] of Object.entries(node as Record<string, unknown>)) visit(v, prefix ? `${prefix}.${k}` : k)
    }
  }
  for (const file of readdirSync(join(ROOT, 'messages/en'))) {
    if (!file.endsWith('.json')) continue
    visit(JSON.parse(readFileSync(join(ROOT, 'messages/en', file), 'utf8')), file.slice(0, -5))
  }
  return keys
}

describe('a template label reaches its component raw (next-intl would throw FORMATTING_ERROR)', () => {
  const props = filledProps()
  const templates = placeholderKeys()

  it('the component set is non-empty — the derivation still works', () => {
    expect(props.size).toBeGreaterThan(4)
    expect([...props]).toContain('band')
    expect(templates.size).toBeGreaterThan(20)
  })

  it('no call site formats a label its component fills', () => {
    const offenders: string[] = []
    for (const f of FILES) {
      const src = read(f)
      // `prop: t('key')` / `prop: c('key')` — any translator call that is not `.raw(`
      for (const m of src.matchAll(/\b([A-Za-z0-9_]+):\s*([A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z0-9_]+)?)\((['"])([^'"]+)\3\)/g)) {
        const [, prop, fn, , key] = m
        if (!props.has(prop)) continue
        if (fn.endsWith('.raw')) continue
        if (![...templates].some((t) => t === key || t.endsWith(`.${key}`))) continue
        offenders.push(`${f}: ${prop}: ${fn}('${key}') — the message has a placeholder the component fills; use ${fn}.raw('${key}')`)
      }
    }
    expect(offenders, offenders.join('\n')).toEqual([])
  })
})

/* THE SAME MISTAKE WITHOUT A COMPONENT IN BETWEEN (24 Sep 2026, Wave 0 T9).

   `/desk/deals/[id]` printed the literal key `desk.deals.handoffNotice` in its header: it
   formatted the message with `t('deals.handoffNotice')` and filled `{value}` afterwards with
   `fill(…)`. By then next-intl had already thrown FORMATTING_ERROR on the missing value and
   fallen back to the key (and the dev overlay counted it as the page's "1 Issue"). The prop
   check above could not see it — there is no `prop:` and no component, just `fill` wrapped
   around a translator call.

   So: `fill`'s template argument is never a FORMATTING translator call. Either pass the values
   to `t('key', { value })`, or hand `fill` the raw template with `t.raw('key')`. Comments are
   stripped first so a file may describe the mistake without committing it. */
const stripComments = (src: string): string => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')

/** `fill(t('key'` / `fill(c('key'` / `fill(x.y('key'` — any call whose callee does not end in
 *  `.raw`, with a literal key, as fill's first argument. Whitespace and newlines between the
 *  parts are allowed, since a formatter may break the call over lines. */
function formattedFillCalls(src: string): string[] {
  const out: string[] = []
  const re = /\bfill\(\s*([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\(\s*(['"`])([^'"`]*)\2/g
  for (const m of stripComments(src).matchAll(re)) {
    const [, callee, , key] = m
    if (callee === 'raw' || callee.endsWith('.raw')) continue
    out.push(`${callee}('${key}')`)
  }
  return out
}

describe('fill() is never handed a message t() has already formatted', () => {
  it('the pattern catches the three shapes it exists for, and lets .raw through', () => {
    expect(formattedFillCalls(`fill(t('deals.handoffNotice'), { value })`)).toEqual([`t('deals.handoffNotice')`])
    expect(formattedFillCalls(`fill(\n  x("a.b"),\n  {})`)).toEqual([`x('a.b')`])
    expect(formattedFillCalls('fill(c(`inbox.${k}`), {})')).toEqual(['c(\'inbox.${k}\')'])
    expect(formattedFillCalls(`fill(c.raw('inbox.repeats'), {}) fill(labels.band, {})`)).toEqual([])
    expect(formattedFillCalls(`/* fill(t('in.a.comment'), {}) */ const a = 1`)).toEqual([])
  })

  it('no file in app/** or components/** wraps a formatted message in fill()', () => {
    const offenders: string[] = []
    for (const f of FILES) {
      for (const call of formattedFillCalls(read(f))) {
        offenders.push(`${f}: fill(${call}, …) — t() formats first and throws on the placeholder; pass the values to t('key', { … }) or use .raw`)
      }
    }
    expect(offenders, offenders.join('\n')).toEqual([])
  })
})
