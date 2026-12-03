/* Charts spec §3.5 and §7.5 — browser storage is untrusted, and touched in one place only.

   A Technical layout is kept on the device (C9, Q5). `localStorage` throws in a private window,
   with storage blocked, or over quota, and whatever it returns may have been written by another
   tab, an extension or an older build. So:
     · every `localStorage` access under components/charts/** and lib/charts/** is in ONE file,
       components/charts/technical/layout-store.ts (lane C), and each access sits inside the
       `try` block of a try statement;
     · `sessionStorage`, `indexedDB` and `document.cookie` appear nowhere in those trees except the
       one cookie write the mode link makes (components/charts/chart-mode-memory.tsx, spec §3.2);
     · what is read back is parsed by lib/charts/layout-schema.ts, whose own test pins the limits.
   The AST walk is TypeScript's; the negative controls at the foot prove it reports. */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..', '..')
const TREES = ['components/charts', 'lib/charts']
const STORE = 'components/charts/technical/layout-store.ts'
const COOKIE_WRITER = 'components/charts/chart-mode-memory.tsx'

function walk(dir: string, out: string[] = []): string[] {
  const abs = join(ROOT, dir)
  if (!existsSync(abs)) return out
  for (const e of readdirSync(abs)) {
    const rel = `${dir}/${e}`
    if (statSync(join(ROOT, rel)).isDirectory()) walk(rel, out)
    else if (/\.(ts|tsx)$/.test(e)) out.push(rel)
  }
  return out
}

export type Access = { name: string; line: number; inTry: boolean }

/** Every reference to a storage global in a source, and whether it sits inside a `try` block. */
export function storageAccesses(file: string, src: string): Access[] {
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const out: Access[] = []
  const inTry = (node: ts.Node): boolean => {
    for (let n: ts.Node | undefined = node; n; n = n.parent) {
      const p: ts.Node | undefined = n.parent
      if (p && ts.isTryStatement(p) && p.tryBlock === n) return true
      if (ts.isFunctionLike(n) && n !== node) return false
    }
    return false
  }
  const visit = (node: ts.Node) => {
    if (ts.isIdentifier(node) && ['localStorage', 'sessionStorage', 'indexedDB'].includes(node.text)) {
      const parent = node.parent
      // `window.localStorage` and `localStorage` both count; a property or binding NAMED
      // localStorage on our own object does not (`o.localStorage`, `{ localStorage: 1 }`).
      const namesIt = (p: ts.Node) => 'name' in p && (p as { name?: ts.Node }).name === node
      let isGlobal = true
      if (parent && ts.isPropertyAccessExpression(parent) && parent.name === node) {
        isGlobal = ts.isIdentifier(parent.expression) && ['window', 'globalThis', 'self'].includes(parent.expression.text)
      } else if (parent && !ts.isShorthandPropertyAssignment(parent) && namesIt(parent)) isGlobal = false
      if (isGlobal) out.push({ name: node.text, line: sf.getLineAndCharacterOfPosition(node.getStart()).line + 1, inTry: inTry(node) })
    }
    if (ts.isPropertyAccessExpression(node) && node.name.text === 'cookie' && ts.isIdentifier(node.expression) && node.expression.text === 'document') {
      out.push({ name: 'document.cookie', line: sf.getLineAndCharacterOfPosition(node.getStart()).line + 1, inTry: inTry(node) })
    }
    node.forEachChild(visit)
  }
  visit(sf)
  return out
}

/** The findings for one file under the rules above. */
export function findings(file: string, src: string): string[] {
  return storageAccesses(file, src).flatMap((a) => {
    const at = `${file}:${a.line} ${a.name}`
    if (a.name === 'document.cookie') return file === COOKIE_WRITER ? [] : [`${at} — only the mode link's memory writes the te-chart cookie`]
    if (a.name !== 'localStorage') return [`${at} — the chart keeps nothing in ${a.name}`]
    if (file !== STORE) return [`${at} — every localStorage access lives in ${STORE}`]
    return a.inTry ? [] : [`${at} — outside a try block: localStorage throws in a private window and over quota`]
  })
}

const FILES = TREES.flatMap((d) => walk(d))

describe('Charts §3.5 · browser storage: one file, every access inside try', () => {
  it('no chart file touches storage outside the layout store, and the store only inside try', () => {
    const all = FILES.flatMap((f) => findings(f, readFileSync(join(ROOT, f), 'utf8')))
    expect(all, all.join('\n')).toEqual([])
  })

  it('scans the chart trees', () => {
    expect(FILES.some((f) => f.startsWith('lib/charts/'))).toBe(true)
  })

  it('negative controls: an access outside try, outside the store, or in sessionStorage is reported', () => {
    const inside = `export function read(k: string) { try { return JSON.parse(window.localStorage.getItem(k) ?? 'null') } catch { return null } }`
    expect(findings(STORE, inside)).toEqual([])
    expect(findings(STORE, `export const read = (k: string) => localStorage.getItem(k)`)).toHaveLength(1)
    expect(findings(STORE, `try { setTimeout(() => localStorage.setItem('k', 'v'), 400) } catch {}`)).toHaveLength(1)
    expect(findings('components/charts/technical/legend.tsx', `try { localStorage.getItem('k') } catch {}`)).toHaveLength(1)
    expect(findings('lib/charts/x.ts', `try { sessionStorage.getItem('k') } catch {}`)).toHaveLength(1)
    expect(findings('components/charts/technical/x.tsx', `document.cookie = 'te-chart=technical'`)).toHaveLength(1)
    expect(findings(COOKIE_WRITER, `document.cookie = 'te-chart=technical; path=/'`)).toEqual([])
    expect(findings('lib/charts/x.ts', `const o = { localStorage: 1 }; o.localStorage`)).toEqual([])
  })
})
