/* SEC-019 — the browser receives the messages client components read, and nothing else.

   The root layout used to render `<NextIntlClientProvider>` with no `messages`, which ships the
   WHOLE catalogue in every page's RSC payload, signed-out pages included: the transaction-
   monitoring rules (`compliance.states.tmRule`), the sanctions workflow and every staff
   procedure. `i18n/client-messages.ts` now picks what the client may have. This file keeps
   that pick honest in both directions, from the source rather than from a list someone
   remembered to update:

     1. every `useTranslations(<ns>)` in a file that runs in the browser, and every key it
        asks for, is covered by the pick (otherwise the component throws MISSING_MESSAGE
        outside production and renders a key path in production);
     2. no staff namespace is shipped whole, and only the named sub-trees of one are;
     3. the picked catalogue, built from the real `messages/{en,tr}/*.json`, carries no TM
        rule and is a small fraction of the whole;
     4. the root layout passes the pick, and nothing renders a bare provider.

   Scope of "runs in the browser": any module that imports `useTranslations` / `useMessages`
   from next-intl. Server components translate with `getTranslations` (the full catalogue, on
   the server), so a hook import is the signal. A server component that ever uses the hook form
   goes in SERVER_HOOK_USERS with its reason. */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

import {
  CLIENT_NAMESPACES,
  CLIENT_SUBTREES,
  DEV_NAMESPACES,
  STAFF_NAMESPACES,
  pickClientMessages,
} from '@/i18n/client-messages'

const ROOT = process.cwd()
const SCAN = ['app', 'components', 'hooks', 'lib', 'i18n']

/** Modules that import the hook but render on the server only (none today). */
const SERVER_HOOK_USERS: Record<string, string> = {}

function walk(dir: string, out: string[] = []): string[] {
  let entries: string[]
  try {
    entries = readdirSync(dir)
  } catch {
    return out
  }
  for (const e of entries) {
    if (e === 'node_modules' || e.startsWith('.')) continue
    const p = join(dir, e)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(ts|tsx)$/.test(e) && !e.endsWith('.d.ts')) out.push(p)
  }
  return out
}

type Usage = { file: string; ns: string | null; keys: { key: string; exact: boolean }[]; unresolved: string[] }

/** Strip comments so an example in prose is not read as a call. */
function code(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
}

function importsHook(src: string): boolean {
  return /import\s*\{[^}]*\b(useTranslations|useMessages)\b[^}]*\}\s*from\s*['"]next-intl['"]/.test(src)
}

/** Every translator a file creates, with the keys it is called with. */
function usagesOf(file: string, raw: string): Usage[] {
  const src = code(raw)
  const out: Usage[] = []
  const decl = /(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*useTranslations\(\s*(?:(['"`])([^'"`]*)\2)?\s*\)/g
  for (const m of src.matchAll(decl)) {
    const name = m[1]
    const ns = m[3] ?? null
    const keys: Usage['keys'] = []
    const unresolved: string[] = []
    const call = new RegExp(`\\b${name.replace(/\$/g, '\\$')}(?:\\.(?:has|raw|rich|markup))?\\(\\s*([^,)]+)`, 'g')
    for (const c of src.matchAll(call)) {
      const arg = c[1].trim().replace(/\s+as\s+never$/, '')
      const lit = /^(['"])([^'"]*)\1$/.exec(arg)
      if (lit) {
        keys.push({ key: lit[2], exact: true })
        continue
      }
      const tpl = /^`([^`$]*)(\$\{[\s\S]*)?`$/.exec(arg)
      if (tpl) {
        keys.push({ key: tpl[1], exact: !tpl[2] })
        continue
      }
      const ident = /^[A-Za-z_$][\w$]*$/.exec(arg)
      if (ident) {
        // `const key = \`shared.refused.${code}\`` in the same file.
        const bound = new RegExp(`(?:const|let)\\s+${arg.replace(/\$/g, '\\$')}\\s*=\\s*(?:\`([^\`$]*)(\\$\\{[^\`]*)?\`|(['"])([^'"]*)\\3)`).exec(src)
        if (bound) {
          if (bound[4] !== undefined) keys.push({ key: bound[4], exact: true })
          else keys.push({ key: bound[1], exact: !bound[2] })
          continue
        }
      }
      unresolved.push(arg)
    }
    out.push({ file, ns, keys, unresolved })
  }
  if (/\buseMessages\s*\(/.test(src)) out.push({ file, ns: '*useMessages*', keys: [], unresolved: ['useMessages()'] })
  return out
}

const WHOLE = [...CLIENT_NAMESPACES, ...DEV_NAMESPACES] as readonly string[]

/** Is the dotted path (a full key, or the static prefix of a template key) inside the pick? */
function covered(full: string, exact: boolean): boolean {
  for (const ns of WHOLE) if (full === ns || full.startsWith(`${ns}.`)) return true
  for (const sub of CLIENT_SUBTREES) {
    if (exact ? full.startsWith(`${sub}.`) || full === sub : full.startsWith(`${sub}.`)) return true
  }
  return false
}

const files = SCAN.flatMap((d) => walk(join(ROOT, d)))
const users = files
  .map((f) => ({ f, src: readFileSync(f, 'utf8') }))
  .filter(({ src }) => importsHook(src))
  .filter(({ f }) => !(relative(ROOT, f) in SERVER_HOOK_USERS))
const usages = users.flatMap(({ f, src }) => usagesOf(relative(ROOT, f), src))

function catalogue(locale: 'en' | 'tr'): Record<string, unknown> {
  const dir = join(ROOT, 'messages', locale)
  const out: Record<string, unknown> = {}
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) out[basename(f, '.json')] = JSON.parse(readFileSync(join(dir, f), 'utf8'))
  return out
}

function hasKeyDeep(tree: unknown, key: string): boolean {
  if (typeof tree !== 'object' || tree === null) return false
  for (const [k, v] of Object.entries(tree)) {
    if (k === key) return true
    if (hasKeyDeep(v, key)) return true
  }
  return false
}

function strings(tree: unknown, out: string[] = []): string[] {
  if (typeof tree === 'string') out.push(tree)
  else if (typeof tree === 'object' && tree !== null) for (const v of Object.values(tree)) strings(v, out)
  return out
}

describe('SEC-019: the client catalogue is derived from the client code', () => {
  it('finds the client translators (the scan is not silently empty)', () => {
    expect(usages.length).toBeGreaterThan(3)
  })

  it('every client translator names a namespace', () => {
    const bare = usages.filter((u) => u.ns === null || u.ns === '*useMessages*').map((u) => `${u.file}: ${u.ns ?? 'useTranslations()'}`)
    expect(bare, 'a client translator with no namespace reads the whole catalogue — name the namespace').toEqual([])
  })

  it('every namespace and key a client component reads is in the pick', () => {
    const missing: string[] = []
    for (const u of usages) {
      if (!u.ns || u.ns === '*useMessages*') continue
      if (WHOLE.some((ns) => u.ns === ns || u.ns!.startsWith(`${ns}.`))) continue
      // A staff (or otherwise narrowed) namespace: every key must resolve into a listed sub-tree.
      for (const k of u.keys) if (!covered(`${u.ns}.${k.key}`, k.exact)) missing.push(`${u.file}: ${u.ns}.${k.key}${k.exact ? '' : '…'}`)
      for (const r of u.unresolved) missing.push(`${u.file}: ${u.ns}.<${r}> (unresolvable key into a namespace that is not shipped whole)`)
      if (u.keys.length === 0 && u.unresolved.length === 0) missing.push(`${u.file}: ${u.ns} (no key read, yet the namespace is not in CLIENT_NAMESPACES)`)
    }
    expect(missing, 'add the namespace to CLIENT_NAMESPACES in i18n/client-messages.ts — or, for a staff namespace, the narrowest sub-tree to CLIENT_SUBTREES').toEqual([])
  })

  it('never ships a staff namespace whole, and only sub-trees of one', () => {
    for (const ns of STAFF_NAMESPACES) expect(WHOLE).not.toContain(ns)
    // A sub-tree is below a namespace, never the namespace itself.
    for (const sub of CLIENT_SUBTREES) expect(sub.split('.').length).toBeGreaterThanOrEqual(2)
  })

  it('lists no namespace nobody reads (the pick shrinks when a client component goes)', () => {
    const read = new Set(usages.map((u) => (u.ns ?? '').split('.')[0]))
    for (const ns of CLIENT_NAMESPACES) expect(read.has(ns), `${ns} is in CLIENT_NAMESPACES but no client file reads it`).toBe(true)
    for (const sub of CLIENT_SUBTREES) expect(read.has(sub.split('.')[0]), `${sub} is in CLIENT_SUBTREES but no client file reads it`).toBe(true)
  })
})

describe.each(['en', 'tr'] as const)('SEC-019: the picked %s catalogue', (locale) => {
  const all = catalogue(locale)
  const prod = pickClientMessages(all, { production: true })
  const dev = pickClientMessages(all, { production: false })

  it('carries no transaction-monitoring rule, by key or by text', () => {
    expect(hasKeyDeep(prod, 'tmRule')).toBe(false)
    expect(hasKeyDeep(dev, 'tmRule')).toBe(false)
    const tm = ((all.compliance as { states?: { tmRule?: Record<string, string> } } | undefined)?.states?.tmRule ?? {}) as Record<string, string>
    const shipped = strings(dev)
    for (const rule of Object.values(tm)) expect(shipped).not.toContain(rule)
  })

  it('ships no staff namespace beyond the named sub-trees', () => {
    for (const ns of STAFF_NAMESPACES) {
      const allowed = CLIENT_SUBTREES.filter((s) => s.startsWith(`${ns}.`))
      const got = prod[ns]
      if (allowed.length === 0) expect(got, ns).toBeUndefined()
      else {
        // Only the path down to each allowed sub-tree exists.
        const top = Object.keys((got ?? {}) as object)
        expect(top.sort()).toEqual([...new Set(allowed.map((s) => s.split('.')[1]))].sort())
      }
    }
  })

  it('keeps the dev gallery out of production and is a fraction of the whole', () => {
    expect(prod.dev).toBeUndefined()
    expect(dev.dev).toBeDefined()
    expect(JSON.stringify(prod).length).toBeLessThan(JSON.stringify(all).length / 3)
  })
})

describe('SEC-019: the root layout passes the pick', () => {
  it('app/[locale]/layout.tsx gives the provider pickClientMessages(...)', () => {
    const src = readFileSync(join(ROOT, 'app/[locale]/layout.tsx'), 'utf8')
    expect(src).toMatch(/pickClientMessages\(await getMessages\(\)\)/)
    // #30: the provider is the client wrapper (components/app/intl-client-provider.tsx), which
    // hands the same messages straight to next-intl's provider and adds nothing to them.
    expect(src).toMatch(/<IntlClientProvider\b[^>]*\smessages=\{clientMessages\}/)
    expect(src).not.toMatch(/<NextIntlClientProvider\b/)
    const wrapper = readFileSync(join(ROOT, 'components/app/intl-client-provider.tsx'), 'utf8')
    expect(wrapper).toMatch(/<NextIntlClientProvider\b[^>]*\smessages=\{messages\}/)
  })

  it('no file renders a NextIntlClientProvider without messages (it would ship everything)', () => {
    const bare = files
      .filter((f) => /\.tsx$/.test(f))
      .filter((f) => /<NextIntlClientProvider(\s*>|\s+(?![^>]*\bmessages=)[^>]*>)/.test(readFileSync(f, 'utf8')))
      .map((f) => relative(ROOT, f))
    expect(bare).toEqual([])
  })
})
