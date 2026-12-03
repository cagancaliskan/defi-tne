/* Every audit action a writer passes is in the catalogue (P5-I#4, P5-J#3).

   `writeAudit({ action })` takes a plain string and `ops.audit_event.action` is plain text,
   so neither tsc nor the database refuses an uncatalogued name. This test is the refusal:
   it reads lib/, app/ and components/ and collects every string literal in an audit
   position —

     - `action: …` / `auditAction: …` (the guard options, the registry rows, writeAudit's
       input, operation specs), including every literal inside the expression, so a
       ternary `d.suppressed ? 'alert.suppress' : 'alert.fire'` yields both;
     - the first argument of the per-action `audit(…)` helper the guards hand to handlers;
     - the members of any `*_AUDIT_ACTIONS*` array an area declares.

   A dotted literal must be a catalogue member. A template literal (`${input.kind}.transition.expired`)
   is a family: its `${…}` holes match `[a-z_]+`, and every family must match at least one
   catalogue member — enumerable families are templated in domain/audit/actions.ts. */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { AUDIT_ACTIONS } from '@/domain/audit'

const ROOT = join(__dirname, '..', '..', '..', '..')
const SCANNED = ['lib', 'app', 'components']

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(ts|tsx)$/.test(name)) out.push(p)
  }
  return out
}

/** The source text of the expression starting at `i`, up to its top-level terminator. */
function expressionAt(src: string, i: number): string {
  let depth = 0
  let j = i
  for (; j < src.length; j++) {
    const c = src[j]
    if (c === "'" || c === '"') {
      const q = c
      for (j++; j < src.length && src[j] !== q; j++) if (src[j] === '\\') j++
      continue
    }
    if (c === '`') {
      let holes = 0
      for (j++; j < src.length && !(src[j] === '`' && holes === 0); j++) {
        if (src[j] === '\\') j++
        else if (src[j] === '$' && src[j + 1] === '{') {
          holes++
          j++
        } else if (src[j] === '}' && holes > 0) holes--
      }
      continue
    }
    if (c === '(' || c === '[' || c === '{') depth++
    else if (c === ')' || c === ']' || c === '}') {
      if (depth === 0) break
      depth--
    } else if ((c === ',' || c === '\n' || c === ';') && depth === 0) break
  }
  return src.slice(i, j)
}

function literalsIn(expr: string): string[] {
  const out: string[] = []
  for (const m of expr.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)) out.push(m[1] ?? m[2] ?? m[3])
  return out
}

/** `a.b`, `a.b_c.d`, and families with `${…}` in place of a segment. */
const ACTION_SHAPE = /^(?:[a-z][a-z0-9_]*|\$\{[^}]+\})(?:\.(?:[a-z0-9_]+|\$\{[^}]+\}))+$/

/** A work row's `action: { labelKey, href }` (lib/queries/staff/work-queue.ts, lib/queries/work-actions.ts)
 *  is a button — a message key and a link — and never an audit action, so the values of those two
 *  fields are cut out before the expression is read. Nothing else is: an audit action is a string,
 *  never the value of a `labelKey` or an `href`. */
function withoutRowActionFields(expr: string): string {
  let out = expr
  for (const m of [...expr.matchAll(/\b(?:labelKey|href)\s*:\s*/g)].reverse()) {
    const start = m.index! + m[0].length
    out = out.slice(0, m.index!) + out.slice(start + expressionAt(out, start).length)
  }
  return out
}

function auditLiterals(src: string): string[] {
  const out = new Set<string>()
  for (const m of src.matchAll(/\b(?:auditAction|action)\s*:\s*/g)) {
    for (const l of literalsIn(withoutRowActionFields(expressionAt(src, m.index! + m[0].length)))) if (ACTION_SHAPE.test(l)) out.add(l)
  }
  for (const m of src.matchAll(/\baudit\(\s*/g)) {
    for (const l of literalsIn(expressionAt(src, m.index! + m[0].length))) if (ACTION_SHAPE.test(l)) out.add(l)
  }
  for (const m of src.matchAll(/\b[A-Z_]*AUDIT_ACTIONS[A-Z_]*\s*(?::[^=]+)?=\s*\[/g)) {
    const start = m.index! + m[0].length
    for (const l of literalsIn(src.slice(start, src.indexOf(']', start)))) out.add(l)
  }
  return [...out]
}

function covered(action: string, catalogue: ReadonlySet<string>): boolean {
  if (!action.includes('${')) return catalogue.has(action)
  const family = new RegExp(`^${action.split(/\$\{[^}]+\}/).map((p) => p.replace(/[.*+?^()|[\]\\]/g, '\\$&')).join('[a-z_]+')}$`)
  return [...catalogue].some((a) => family.test(a))
}

describe('domain/audit catalogue covers every audit writer', () => {
  const catalogue = new Set<string>(AUDIT_ACTIONS)

  it('finds audit literals in each shape the writers use (the scanner is not vacuous)', () => {
    const src = [
      "await writeAudit({ tenantId: null, action: 'x.one', resource: 'r' })",
      "guarded({ action: 'x.two', permission: 'p' }, fn)",
      "{ name: 'n', permission: 'p', auditAction: 'x.three' }",
      "action: d.suppressed ? 'x.four' : 'x.five',",
      "await audit('x.six', `deal:${id}`)",
      "operation({ action: `${input.kind}.transition.x`, actor })",
      "export const THING_AUDIT_ACTIONS = ['x.seven', 'x.eight'] as const",
      "log.error('x.not_an_action', { action: opts.action })",
      "template: 'consent.request',",
      "action: { labelKey: 'common.work.action.review', href: routes.compliance.sheet('halt.x', id) },",
      "action: { labelKey: `${A}.publish`, href: withQuery(routes.index.governance, { open: 'x.y' }) },",
      "action: kind === 'a' ? 'x.nine' : null, labelKey: 'x.not_an_action',",
    ].join('\n')
    expect(auditLiterals(src).sort()).toEqual(
      ['${input.kind}.transition.x', 'x.eight', 'x.five', 'x.four', 'x.nine', 'x.one', 'x.seven', 'x.six', 'x.three', 'x.two'].sort(),
    )
    expect(covered('listing.transition.${to}', catalogue)).toBe(true)
    expect(covered('nothing.${x}.here', catalogue)).toBe(false)
  })

  it('has no uncatalogued audit action in lib/, app/ or components/', () => {
    const problems: string[] = []
    let seen = 0
    for (const dir of SCANNED) {
      for (const file of walk(join(ROOT, dir))) {
        for (const action of auditLiterals(readFileSync(file, 'utf8'))) {
          seen++
          if (!covered(action, catalogue)) problems.push(`${relative(ROOT, file)}: '${action}' is not in domain/audit/actions.ts`)
        }
      }
    }
    expect(seen).toBeGreaterThan(150)
    expect(problems).toEqual([])
  })

  it('templates one slice.transition.<to> per SLICE_STATE value', async () => {
    const { SLICE_STATE } = await import('@/domain/enums')
    for (const s of SLICE_STATE) expect(catalogue.has(`slice.transition.${s}`)).toBe(true)
  })
})
