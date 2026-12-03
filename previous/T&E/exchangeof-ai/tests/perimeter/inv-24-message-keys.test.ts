/* Invariant 24 — every translation key a call site asks for exists, in BOTH locales.
   SOURCE  a scan of every `t(...)` in app/**, components/** and lib/**, resolved against
           `.generated/messages/{en,tr}.json`.

   WHY THIS EXISTS. next-intl was configured with no `getMessageFallback`
   (`i18n/request.ts`), so its default applied: a missing key was logged and then RENDERED
   AS ITS OWN KEY PATH. The reader did not get an empty string or a crash — they got the
   literal text `auth.guard.areaTitle` where a sentence should be. (Since debt register #30,
   Round 4 · Part 2, `i18n/request.ts` throws on a miss outside production and
   `i18n/missing-message.ts` renders the English text, or nothing, in production. That is the
   run-time net; this file is still the static half that catches the miss before either.)

   That is exactly what shipped. `components/auth/customer-gate.tsx` builds its heading as
   ``t(`guard.${opts.key}Title`)``, `opts.key` is `'customerOnly' | 'area'`, and neither
   `guard.customerOnlyTitle` nor `guard.areaTitle` had ever been written. Both call sites
   pass `heading: true`, so every access refusal in the product rendered
   `<h1>auth.guard.areaTitle</h1>` — in both languages, on a page whose whole job is to
   explain a refusal.

   NOTHING CAUGHT IT. TypeScript sees a string. `lint:copy` reads `messages/**`, not the
   call sites. The e2e suite walks both refusals and asserts the refusal CODE and the audit
   id — never the heading — so 550 tests passed over a page titled with a key path. It was
   found by reading the WebServer log during an unrelated run, which is not a gate.

   A KEY BUILT AT RUNTIME IS THE HAZARD. A static `t('foo.bar')` is greppable and shows up
   in review; ``t(`foo.${x}.bar`)`` is invisible to every tool in the repo, and there are
   143 of them. So both halves are checked, and the dynamic half is the reason for the file.

   A TRANSLATOR BOUND WITHOUT A NAMESPACE (23 Sep 2026). `getTranslations()`,
   `useTranslations()` and the object form with no `namespace` (`getTranslations({ locale })`)
   hand back a translator whose keys are ABSOLUTE paths: `t('dev.stateGroups.legend')`.
   BINDING used to require a namespace string, so a file bound that way was never scanned at
   all. The dev gallery (app/[locale]/dev/components/page.tsx) rendered five state-group labels
   as raw key paths until OPS.json was merged, and the shell's labels
   (components/app/shell-data.ts, on every page) had no gate at all. Such a binding now maps
   to namespace '' and its keys resolve as written. A namespace given as a VARIABLE
   (`getTranslations({ locale, namespace })`) is still skipped: it is unknowable here, and
   treating it as '' would report keys that exist. A translator bound by destructuring
   `Promise.all([...])` was invisible for the same reason and is read now too (DESTRUCTURED).
   The negative control at the foot of the file proves the widened scan REPORTS a missing
   absolute key; otherwise it would only prove that the scan compiles. */
import { describe, expect, it } from 'vitest'

import { read, repoFiles } from '../helpers/perimeter'

const TITLE =
  'Inv 24 · Every t() key resolves in en and tr; a runtime-built key (`t(`a.${x}.b`)`) matches at least one real message, because next-intl renders a missing key as its own key path'

const LOCALES = ['en', 'tr'] as const
type Locale = (typeof LOCALES)[number]

/** Every leaf path in a message tree — `auth.guard.area`, never `auth.guard`. */
function leaves(node: unknown, prefix = '', out = new Set<string>()): Set<string> {
  if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      const path = prefix ? `${prefix}.${k}` : k
      if (typeof v === 'string') out.add(path)
      else leaves(v, path, out)
    }
  }
  return out
}

const KEYS: Record<Locale, Set<string>> = Object.fromEntries(
  LOCALES.map((l) => [l, leaves(JSON.parse(read(`.generated/messages/${l}.json`)))]),
) as Record<Locale, Set<string>>

const FILES = repoFiles(['app', 'components', 'lib'])

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** `code()` from tests/helpers/perimeter.ts, except that a comment keeps its NEWLINES. `code()`
 *  drops a block comment whole, so every line number after one was off by its height, and a
 *  reported `file:line` pointed at the wrong line. Matching is unchanged: every pattern below
 *  allows whitespace wherever a comment could have stood. */
const source = (file: string): string =>
  read(file)
    .replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ''))
    .replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')

/* A translator binding, in one of two shapes. The namespace is what every key in that file is
   relative to.
     NAMED     `const t = await getTranslations('auth')`, `useTranslations('x')`, or the object
               form `getTranslations({ locale, namespace: 'auth' })` → group 2 is the namespace.
     ABSOLUTE  `getTranslations()`, `useTranslations()`, or the object form with no
               `namespace` key (`getTranslations({ locale })`) → group 2 is absent, and the
               namespace is '': each key is a full path from the root of the messages.
   `namespace` spelled as a bare variable matches neither, on purpose (see the header). */
const BINDING =
  /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:await\s+)?(?:get|use)Translations\s*\(\s*(?:(?:\{[^})]*?namespace\s*:\s*)?['"`]([^'"`]+)['"`]|(?:\{(?![^}]*\bnamespace\b)[^}]*\}\s*)?\))/g

/* The destructured form: `const [t, c] = await Promise.all([getTranslations('auth'),
   getTranslations('common')])`. BINDING needs `const t =`, so it never saw one of these, and
   24 translators are bound this way (the market sheets, the inbox bell, customer-gate.tsx, the
   desk's table labels). Each element of the array is read at the top level, so the commas of
   a nested call are not taken for the array's. An element that is a translator call on its own
   binds the name in the same position. Any other element (`glosses()`,
   `activeTenantRow(session)`) binds nothing. */
const DESTRUCTURED = /(?:const|let|var)\s*\[([^\]]*)\]\s*=\s*(?:await\s+)?Promise\.all\s*\(\s*\[/g
/** One whole array element that is a translator call: group 1 is the namespace, absent when it is absolute. */
const TRANSLATOR =
  /^\s*(?:get|use)Translations\s*\(\s*(?:(?:\{[^})]*?namespace\s*:\s*)?['"`]([^'"`]+)['"`]\s*\}?|(?:\{(?![^}]*\bnamespace\b)[^}]*\})?)\s*\)\s*$/

/** The top-level elements of the array literal whose body starts at `from` (just past its `[`). */
function elements(src: string, from: number): string[] {
  const out: string[] = []
  let depth = 0
  let quote: string | null = null
  let start = from
  for (let i = from; i < src.length; i++) {
    const ch = src[i]
    if (quote) {
      if (ch === '\\') i++
      else if (ch === quote) quote = null
    } else if (ch === "'" || ch === '"' || ch === '`') quote = ch
    else if (ch === '(' || ch === '[' || ch === '{') depth++
    else if (ch === ')' || ch === ']' || ch === '}') {
      if (depth === 0) return [...out, src.slice(start, i)]
      depth--
    } else if (ch === ',' && depth === 0) {
      out.push(src.slice(start, i))
      start = i + 1
    }
  }
  return out
}

type Site = { file: string; line: number; ns: string; text: string }
type Scan = { statics: (Site & { raw: boolean })[]; dynamics: Site[] }

/** The full path a key names under its translator: relative to the namespace, or as written. */
const qualify = (ns: string, key: string) => (ns ? `${ns}.${key}` : key)

/** Every `t(...)` call site in one source text, tagged with its translator's namespace. */
function scan(file: string, src: string, into: Scan = { statics: [], dynamics: [] }): Scan {
  const bindings: Record<string, string> = {}
  BINDING.lastIndex = 0
  for (let m = BINDING.exec(src); m; m = BINDING.exec(src)) bindings[m[1]] = m[2] ?? ''
  DESTRUCTURED.lastIndex = 0
  for (let m = DESTRUCTURED.exec(src); m; m = DESTRUCTURED.exec(src)) {
    const names = m[1].split(',').map((n) => n.trim())
    elements(src, DESTRUCTURED.lastIndex).forEach((element, i) => {
      const call = TRANSLATOR.exec(element)
      // A hole, a rest element or a default is not a plain name, and binds nothing.
      if (call && /^[A-Za-z_$][\w$]*$/.test(names[i] ?? '')) bindings[names[i]] = call[1] ?? ''
    })
  }

  const lineOf = (i: number) => src.slice(0, i).split('\n').length
  for (const [name, ns] of Object.entries(bindings)) {
    const n = escape(name)

    // t(`a.${x}.b`) — the invisible half.
    const dyn = new RegExp(`(?<![\\w$.])${n}(?:\\.rich|\\.markup|\\.raw)?\\(\\s*\`([^\`]*)\``, 'g')
    for (let m = dyn.exec(src); m; m = dyn.exec(src)) into.dynamics.push({ file, line: lineOf(m.index), ns, text: m[1] })

    // t('a.b') — the greppable half.
    const stat = new RegExp(`(?<![\\w$.])${n}(\\.rich|\\.markup|\\.raw)?\\(\\s*['"]([^'"]+)['"]`, 'g')
    for (let m = stat.exec(src); m; m = stat.exec(src))
      into.statics.push({ file, line: lineOf(m.index), ns, text: m[2], raw: m[1] === '.raw' })
  }
  return into
}

/** `[locale] file:line key` for every static site whose key is not a message in that locale. */
function missingStatic(sites: Scan['statics']): string[] {
  const missing: string[] = []
  for (const s of sites) {
    const full = qualify(s.ns, s.text)
    for (const loc of LOCALES) {
      const leaf = KEYS[loc].has(full)
      /* `.raw()` is allowed to name an OBJECT — a whole block of templates handed to a
         client component — so a node with children counts as resolved for it. */
      const node = s.raw && [...KEYS[loc]].some((k) => k.startsWith(`${full}.`))
      if (!leaf && !node) missing.push(`[${loc}] ${s.file}:${s.line} ${full}`)
    }
  }
  return missing
}

/** `[locale] file:line key` for every runtime-built key that matches no message in that locale. */
function missingDynamic(sites: Scan['dynamics']): string[] {
  const missing: string[] = []
  for (const d of sites) {
    /* `guard.${opts.key}Title` becomes /^auth\.guard\.[^.]+Title$/ — each interpolation
       is one path segment, so a key that exists under a DIFFERENT parent cannot satisfy
       it by accident. Under an absolute translator there is no namespace to anchor on, and
       the pattern starts at the root. */
    const literal = d.text.split(/\$\{[^}]*\}/g).map(escape)
    const pattern = new RegExp(`^${d.ns ? `${escape(d.ns)}\\.` : ''}${literal.join('[^.]+')}$`)
    for (const loc of LOCALES) {
      if (![...KEYS[loc]].some((k) => pattern.test(k))) missing.push(`[${loc}] ${d.file}:${d.line} ${qualify(d.ns, d.text)}`)
    }
  }
  return missing
}

const SCAN: Scan = { statics: [], dynamics: [] }
for (const file of FILES) scan(file, source(file), SCAN)
const staticSites = SCAN.statics
const dynamicSites = SCAN.dynamics

describe(TITLE, () => {
  it('finds the call sites at all — the scan is not silently matching nothing', () => {
    // Without this, every assertion below passes on an empty list and says nothing.
    expect(FILES.length).toBeGreaterThan(500)
    expect(staticSites.length).toBeGreaterThan(2000)
    expect(dynamicSites.length).toBeGreaterThan(50)
  })

  it('reaches the translators bound without a namespace — the two files the gap was found in', () => {
    /* Pinned by file, so a BINDING that stops matching `getTranslations()` fails here by name
       instead of shrinking the scan by a few dozen sites that the floor above would absorb. */
    for (const file of ['app/[locale]/dev/components/page.tsx', 'components/app/shell-data.ts']) {
      const statics = staticSites.filter((s) => s.file === file && s.ns === '')
      const dynamics = dynamicSites.filter((s) => s.file === file && s.ns === '')
      expect(statics.length, `${file}: static keys under an absolute translator`).toBeGreaterThan(20)
      expect(dynamics.length, `${file}: runtime-built keys under an absolute translator`).toBeGreaterThan(0)
    }
  })

  it('reaches the translators bound by destructuring `Promise.all([...])`', () => {
    // Each of these binds its translators ONLY that way: without DESTRUCTURED, none is scanned.
    const only: Record<string, string[]> = {
      // W2 F2: the bell's needs are Home's rows (components/app/work-rows.tsx); it binds these three
      // for "What changed", and an absolute translator for the rows' words.
      'components/app/inbox-bell.tsx': ['common', 'market-common', 'states'],
      'app/[locale]/(customer)/market/_sheets/transfer.tsx': ['transfers', 'common', 'market-common'],
      'components/desk/table-labels.ts': ['desk', 'common'],
    }
    const sites = [...staticSites, ...dynamicSites]
    for (const [file, namespaces] of Object.entries(only)) {
      for (const ns of namespaces) {
        expect(sites.some((s) => s.file === file && s.ns === ns), `${file}: a key under '${ns}'`).toBe(true)
      }
    }
  })

  it('every static key resolves in both locales', () => {
    expect(missingStatic(staticSites), 'a missing key renders as its own key path, not as nothing').toEqual([])
  })

  it('every runtime-built key matches at least one real message, in both locales', () => {
    expect(missingDynamic(dynamicSites), 'this is the 20 Sep 2026 auth.guard.areaTitle defect').toEqual([])
  })

  it('the two guard headings this invariant was written for are real sentences', () => {
    // The specific regression, pinned by name so a rename cannot quietly drop it.
    for (const loc of LOCALES) {
      for (const key of ['auth.guard.areaTitle', 'auth.guard.customerOnlyTitle']) {
        expect(KEYS[loc].has(key), `${key} (${loc})`).toBe(true)
      }
    }
  })

  it('negative control: a missing ABSOLUTE key under a namespace-less translator is reported', () => {
    /* The same scan and the same resolution as the tree, over a fixture of known answers. Each
       binding shape is present once. `inv24.*` is a namespace no message file has. A scan that
       ignored `getTranslations()` would return nothing for t/u/v/d, and a resolver that still
       prefixed '.' would miss `auth.guard.areaTitle` as `.auth.guard.areaTitle`: both fail here. */
    const fixture = [
      'const t = await getTranslations()', //                                         1  absolute
      'const u = useTranslations()', //                                               2  absolute
      'const v = await getTranslations({ locale })', //                               3  absolute, object form
      "const w = await getTranslations('auth')", //                                   4  named: keys stay relative
      'const x = await getTranslations({ locale, namespace })', //                    5  unknowable: never bound
      "const [d, notT, e] = await Promise.all([getTranslations(), glosses(a, [b, c]), getTranslations('auth')])", // 6
      "t('auth.guard.areaTitle')", //                                                 7  real → resolves
      "t('inv24.control.absent')", //                                                 8  missing → reported
      'u(`inv24.${kind}.absentTitle`)', //                                            9  missing, runtime-built → reported
      'u(`auth.guard.${key}Title`)', //                                              10  real, runtime-built → resolves
      "v.raw('inv24.control.objectForm')", //                                        11  missing → reported
      "w('guard.areaTitle')", //                                                     12  auth.guard.areaTitle → resolves
      "w('auth.guard.areaTitle')", //                                                13  auth.auth.guard.areaTitle → reported
      "x('inv24.control.unknowable')", //                                            14  x is not a translator here → not scanned
      "d('inv24.control.destructured')", //                                          15  destructured, absolute, missing → reported
      "e('guard.customerOnlyTitle')", //                                             16  destructured, auth → resolves
      "notT('inv24.control.notATranslator')", //                                     17  glosses() is not a translator → not scanned
    ].join('\n')
    const found = scan('fixture.tsx', fixture)

    expect(found.statics.map((s) => `${s.line}:${s.ns || '(absolute)'}`).sort()).toEqual(
      ['7:(absolute)', '8:(absolute)', '11:(absolute)', '12:auth', '13:auth', '15:(absolute)', '16:auth'].sort(),
    )
    const both = (line: number, key: string) => LOCALES.map((loc) => `[${loc}] fixture.tsx:${line} ${key}`)
    expect(missingStatic(found.statics).sort()).toEqual(
      [
        ...both(8, 'inv24.control.absent'),
        ...both(11, 'inv24.control.objectForm'),
        ...both(13, 'auth.auth.guard.areaTitle'),
        ...both(15, 'inv24.control.destructured'),
      ].sort(),
    )
    expect(missingDynamic(found.dynamics).sort()).toEqual(both(9, 'inv24.${kind}.absentTitle').sort())
  })
})
