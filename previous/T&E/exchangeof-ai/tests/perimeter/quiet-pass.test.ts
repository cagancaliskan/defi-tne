/* The quiet pass (Wave 1, 24 Sep 2026) — BUILD-SPEC §2.2 item 18, DESIGN-DIRECTION AM-W1-8 and
   AM-W1-9; the founder: "we should not show every single info on a single screen".

   A static scan of the house source (app/**, components/** but ui/ and report/) for the five
   things the quiet pass removes and that must not come back:

     1. A PAGE INTRO. `lede=` handed a message to <PageHeader>, an area frame, <AuthCard> or a
        <Section> — or `lede:` in a page's frame object — is allowed only from ALLOW below:
        the front door, /method, /series, and a handful of one-sentence instructions and rule
        statements (§8), each of which must read as sentences of fifteen words at most in
        English. A pass-through (`lede={lede}` inside a frame) is not a caller and is not a hit.
     2. UPPERCASE WITH TRACKING in one class string — the "micro-label in uppercase mono" the
        never list names — outside <kbd>, ISO inputs and the figure internals the report
        prints (golden-pinned).
     3. TEXT UNDER 12 PX (`text-[9px]` … `text-[11.5px]`), outside <kbd>: the type floor
        (DESIGN-DIRECTION §2.1).
     4. A SEAT NOTE: <SeatNote>, <GatedNote> or <StepNotForThisSeat> — a control that told a
        reader what they could not do, which the quiet pass replaces by not drawing the control.
     5. THE STOCK EMPTY FAMILY (`@/components/ui/empty`) in house code: one empty state, the
        house <EmptyState> (DESIGN-DIRECTION §0.14 — its icon tile and its link underline are
        both on the never list).

   ONE BLOCK PER LANE. Wave 1 is built by six lanes in parallel, over disjoint files, and this
   test lands first with the helpers (W1-L1). Each lane's block names only its own files, so a
   lane is done when its block is green; the closing gate is done when every block is. The
   exempt surfaces — the report, the dev pages, the catch-all, the catalog — are not scanned.

   WAVE 7 (W7-L1, 26 Sep 2026; w7-hold-line.md §6.7). The files Wave 2 rewrote are scanned now:
   the Market's pages and components (L4), `components/app/blotter.tsx` (L1), Home (L2) and the
   listing wizard (L4). `W2_APP_FILES` went — seven of its eight files no longer exist. And the
   allowlist is RATCHETED: its ceiling is the row count at W7 start (ALLOW_AT_W7), no longer 34.

   Comments are blanked before scanning, so a rule quoted in prose is not a hit. */
import { describe, expect, it } from 'vitest'

import { read, repoFiles } from '../helpers/perimeter'

type Lane = 'L1' | 'L2' | 'L3' | 'L4' | 'L5' | 'L6'

/* ---- who owns what (BUILD-SPEC §2.1) ------------------------------------------------------ */

const L4_APP_FILES = ['instrument-select', 'activity-chart', 'activity-value', 'identity', 'remember-instrument'].map((n) => `components/app/${n}.tsx`)
const MARKET = 'app/[locale]/(customer)/market/'

/** The lane whose block scans `file`, or null when it is exempt (the catalog, the printed report,
 *  the dev pages, the catch-all). Since W7 every file Wave 2 rewrote is scanned. */
export function laneOf(file: string): Lane | null {
  if (file.startsWith('components/ui/') || file.startsWith('components/report/') || file.startsWith('app/r/')) return null
  if (file.startsWith('app/[locale]/dev/') || file.startsWith('app/[locale]/[...rest]/')) return null
  if (file.startsWith(MARKET)) return 'L4'
  if (L4_APP_FILES.includes(file)) return 'L4'
  if (/^components\/(app|figure|charts)\//.test(file) || file === 'components/theme-switch.tsx') return 'L1'
  if (file === 'app/[locale]/error.tsx' || file === 'app/[locale]/not-found.tsx') return 'L1'
  if (file.startsWith('app/[locale]/(customer)/register/') || file.startsWith('components/register/')) return 'L2'
  if (file === 'app/[locale]/(landing)/page.tsx' || /^app\/\[locale\]\/(series|method|onboarding)\//.test(file)) return 'L3'
  if (file.startsWith('app/[locale]/(auth)/') || file.startsWith('app/[locale]/(customer)/settings/') || file.startsWith('components/auth/')) return 'L3'
  if (file.startsWith('app/[locale]/(provider)/') || /^components\/(market|transfers|provider)\//.test(file)) return 'L4'
  if (file.startsWith('app/[locale]/(staff)/desk/') || file.startsWith('app/[locale]/(index)/') || /^components\/(desk|index)\//.test(file)) return 'L5'
  if (/^app\/\[locale\]\/\(staff\)\/(compliance|admin|regulator)\//.test(file) || /^components\/(compliance|admin)\//.test(file)) return 'L6'
  // Shared files no lane names (the root layout, the root loading shell): the closing gate's.
  return 'L1'
}

/* ---- the intros that stay (BUILD-SPEC §2.2 item 18, §2.3; ratcheted at W7) ------------------ */

/** The allowlist's ceiling: its row count at W7 start (26 Sep 2026; w7-hold-line.md §6.7). It was
 *  34. A row that goes lowers this in the same change; it is never raised for a new intro.
 *  15 since 9 Oct 2026 — founder line, 9 Oct 2026: "charts reachable in ≤2 clicks" (Round 3 plan,
 *  Part 1; Stage 2 spec: "title Prices, one-sentence lede"): the Prices page (`/series`) took back
 *  the '/series' row rule 1 and ui-rules "No page intros" always named — `/`, `/method`, `/series`
 *  — which W4 had dropped with the series page's refused-branch intro. Not a new intro page.
 *  16 since 10 Oct 2026 — founder, 10 Oct 2026: "providers join through this same form", and
 *  `/contact?about=provider` says in ONE sentence that joining here is how an AI provider enrols and
 *  that T&E follows up (Round 3 · Stage 6 spec, lane B). An instruction of ≤ 15 words, drawn only
 *  for that title; "Contact us" and "Join the waitlist" draw none. */
export const ALLOW_AT_W7 = 16

type Reason = '/' | '/method' | '/series' | 'instruction' | '§8 rule'
/** `key` is the full message key, `<namespace>.<path>`; a lede matches a row when its file is
 *  the row's file and the lede's expression reads the row's path. */
export const ALLOW: { file: string; key: string; reason: Reason }[] = [
  // The pages that keep an intro (plan §2 rule 1). /series drew one only on its refused branch,
  // and W4's layout of that branch (w4-settings-front.md §6.6, built at B1-R) draws none: the
  // title names the instrument, the region and the class, and the code under it the tenor.
  { file: 'app/[locale]/(landing)/page.tsx', key: 'landing.lede', reason: '/' },
  { file: 'app/[locale]/method/page.tsx', key: 'method.lede', reason: '/method' },
  // Round 3 · Stage 2 (9 Oct 2026): /series is the Prices list now; its one sentence is the
  // instruction the page exists for ("Open a row to see its price chart"), drawn only with rows.
  { file: 'app/[locale]/series/page.tsx', key: 'index.prices.note', reason: '/series' },
  // W1-L2 Register: one instruction, and the rules a reader must see (§8).
  // W3-L3 (A3 §4.4): the form opens on the Order Form — its one instruction is `form.start`.
  // B1-R (26 Sep 2026): the rows of the ten register pages W3 retired and the two sources pages
  // W4 retired are deleted with their pages.
  { file: 'app/[locale]/(customer)/register/commitments/new/page.tsx', key: 'register.form.start', reason: 'instruction' },
  { file: 'app/[locale]/(customer)/register/commitments/[id]/page.tsx', key: 'register.detail.alertsSuppressed', reason: '§8 rule' },
  { file: 'app/[locale]/(customer)/register/reports/page.tsx', key: 'register.reports.generateNote', reason: '§8 rule' },
  // W2-L2 Home: the one headline sentence (BUILD-SPEC §3.2; ≤ 25 words, the only prose on Home).
  { file: 'app/[locale]/(customer)/register/page.tsx', key: 'register.home.likelyUnused', reason: '§8 rule' },
  { file: 'app/[locale]/(customer)/register/page.tsx', key: 'register.home.notEnoughHistory', reason: '§8 rule' },
  // W1-L3 sign-in: one instruction per card; the waitlist's one status sentence (Wave 0).
  { file: 'app/[locale]/(auth)/login/page.tsx', key: 'auth.login.lede', reason: 'instruction' },
  { file: 'app/[locale]/(auth)/signup/page.tsx', key: 'auth.signup.lede', reason: 'instruction' },
  { file: 'app/[locale]/(auth)/waitlist/page.tsx', key: 'auth.waitlist.lede', reason: '§8 rule' },
  // Round 3 · Stage 6 (founder, 10 Oct 2026): /contact?about=provider — how a provider enrols.
  { file: 'app/[locale]/(auth)/contact/page.tsx', key: 'auth.contact.providerLede', reason: 'instruction' },
  // W1-L5 Index: the rule intros that stay (§2.3). W6-R (26 Sep 2026) deleted the rows of the seven
  // index pages Wave 6 retired into Inputs, Rules, Governance and the day sheet (their rule
  // sentences are fold and sheet lines there, not page intros), and W6-L4's `controlsLede`.
  { file: 'app/[locale]/(index)/index/series/[id]/page.tsx', key: 'index.series.windowLede', reason: '§8 rule' },
  { file: 'app/[locale]/(index)/index/series/[id]/page.tsx', key: 'index.series.draftFlagged', reason: '§8 rule' },
  { file: 'app/[locale]/(index)/index/series/[id]/page.tsx', key: 'index.series.draftUnflagged', reason: '§8 rule' },
  // W1-L6 Regulator: what the page is (read-only).
  { file: 'app/[locale]/(staff)/regulator/page.tsx', key: 'admin.regulator.lede', reason: '§8 rule' },
]

/* ---- the scanners --------------------------------------------------------------------------- */

type Finding = { file: string; line: number; rule: string; detail: string }

const lineAt = (src: string, index: number) => src.slice(0, index).split('\n').length

/** The expression inside the braces that open at `start` (the index of `{`), balanced over
 *  (), [], {} and skipping string and template literals. */
export function braced(src: string, start: number): string {
  let depth = 0
  for (let i = start; i < src.length; i++) {
    const c = src[i]!
    if (c === "'" || c === '"' || c === '`') {
      const q = c
      for (i++; i < src.length && src[i] !== q; i++) {
        if (src[i] === '\\') i++
        else if (q === '`' && src[i] === '$' && src[i + 1] === '{') {
          const inner = braced(src, i + 1)
          i += inner.length + 2
        }
      }
      continue
    }
    if (c === '{' || c === '(' || c === '[') depth++
    else if (c === '}' || c === ')' || c === ']') {
      depth--
      if (depth === 0) return src.slice(start + 1, i)
    }
  }
  return src.slice(start + 1)
}

/** An object property's value: from `start` to the first `,` or closing bracket at depth 0. */
function propertyValue(src: string, start: number): string {
  let depth = 0
  for (let i = start; i < src.length; i++) {
    const c = src[i]!
    if (c === "'" || c === '"' || c === '`') {
      const q = c
      for (i++; i < src.length && src[i] !== q; i++) if (src[i] === '\\') i++
      continue
    }
    if (c === '{' || c === '(' || c === '[') depth++
    else if (c === '}' || c === ')' || c === ']') {
      if (depth === 0) return src.slice(start, i)
      depth--
    } else if ((c === ',' || c === '\n') && depth === 0) return src.slice(start, i)
  }
  return src.slice(start)
}

/** The message paths a lede expression reads: every quoted first argument of a call. */
export function messagePaths(expr: string): string[] {
  return [...expr.matchAll(/\b[\w$]+(?:\.raw)?\(\s*['"`]([\w.-]+)['"`]/g)].map((m) => m[1]!)
}

const isAllowed = (file: string, path: string) => ALLOW.some((a) => a.file === file && (a.key === path || a.key.endsWith(`.${path}`)))

/** Rule 1 — page intros handed a message outside the allowlist. */
export function ledeFindings(file: string, src: string): Finding[] {
  const out: Finding[] = []
  for (const m of src.matchAll(/\blede=/g)) {
    const at = m.index! + m[0].length
    const line = lineAt(src, m.index!)
    if (src[at] === '"' || src[at] === "'") {
      out.push({ file, line, rule: 'intro', detail: 'a lede written as a literal string' })
      continue
    }
    if (src[at] !== '{') continue
    const paths = messagePaths(braced(src, at))
    for (const p of paths) if (!isAllowed(file, p)) out.push({ file, line, rule: 'intro', detail: `lede reads '${p}' — not in the quiet-pass allowlist` })
  }
  // A page's frame object (`const frame = { …, lede: t('x.lede') }`): pages only, so a type
  // declaration or a form's error summary (`invalid: { lede: … }`) in a component is not one.
  if (file.startsWith('app/')) {
    for (const m of src.matchAll(/\blede:\s*/g)) {
      const paths = messagePaths(propertyValue(src, m.index! + m[0].length))
      for (const p of paths) if (!isAllowed(file, p)) out.push({ file, line: lineAt(src, m.index!), rule: 'intro', detail: `frame lede reads '${p}' — not in the quiet-pass allowlist` })
    }
  }
  return out
}

/** Figure internals the printed report draws (golden-pinned; the report keeps its register). */
const UPPER_ALLOW = [{ file: 'components/figure/figure.tsx', why: 'the founder-input badge and the full provenance row, which the report prints (tests/golden/report)' }]

/** Rule 2 — `uppercase` and `tracking-` in one class string, outside <kbd> and the allowlist. */
export function upperFindings(file: string, src: string): Finding[] {
  if (UPPER_ALLOW.some((a) => a.file === file)) return []
  const out: Finding[] = []
  for (const m of src.matchAll(/(["'`])((?:(?!\1)[^\\]|\\.)*?)\1/g)) {
    const body = m[2]!
    if (!/(^|[\s:])uppercase(\s|$)/.test(body) || !/(^|[\s:])tracking-/.test(body)) continue
    const line = lineAt(src, m.index!)
    if (src.split('\n')[line - 1]!.includes('<kbd')) continue
    out.push({ file, line, rule: 'uppercase', detail: body.trim().slice(0, 90) })
  }
  return out
}

/** Rule 3 — text under the 12 px floor, outside <kbd>. */
export function smallTextFindings(file: string, src: string): Finding[] {
  const out: Finding[] = []
  const lines = src.split('\n')
  for (const m of src.matchAll(/\btext-\[(\d+(?:\.\d+)?)px\]/g)) {
    if (Number(m[1]) >= 12) continue
    const line = lineAt(src, m.index!)
    if (lines[line - 1]!.includes('<kbd')) continue
    out.push({ file, line, rule: 'under 12px', detail: m[0] })
  }
  return out
}

/** Rule 4 — a seat note. */
export function seatFindings(file: string, src: string): Finding[] {
  return [...src.matchAll(/<(SeatNote|GatedNote|StepNotForThisSeat)\b/g)].map((m) => ({ file, line: lineAt(src, m.index!), rule: 'seat note', detail: `<${m[1]}>` }))
}

/** Rule 5 — the stock Empty family in house code. */
export function emptyFindings(file: string, src: string): Finding[] {
  return [...src.matchAll(/from\s+['"]@\/components\/ui\/empty['"]/g)].map((m) => ({ file, line: lineAt(src, m.index!), rule: 'stock Empty', detail: 'use the house <EmptyState>' }))
}

/** Source with comments blanked to spaces — newlines kept, so a finding's line is the file's. */
function code(file: string): string {
  return read(file)
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"`\\])(\/\/.*)$/gm, (_m, a: string, b: string) => a + ' '.repeat(b.length))
}

const FILES = repoFiles(['app', 'components'], ['.ts', '.tsx'])
const SCANNED = FILES.map((f) => ({ file: f, lane: laneOf(f) })).filter((x): x is { file: string; lane: Lane } => x.lane !== null)

function findingsFor(lane: Lane): Finding[] {
  const out: Finding[] = []
  for (const { file } of SCANNED.filter((x) => x.lane === lane)) {
    const src = code(file)
    out.push(...ledeFindings(file, src), ...upperFindings(file, src), ...smallTextFindings(file, src), ...seatFindings(file, src), ...emptyFindings(file, src))
  }
  return out
}

/* ---- the fifteen-word rule, read from the English messages --------------------------------- */

type Tree = { [k: string]: string | Tree }
const messages = new Map<string, Tree>()
function enValue(key: string): string | undefined {
  const [ns, ...path] = key.split('.')
  if (!messages.has(ns!)) {
    try {
      messages.set(ns!, JSON.parse(read(`messages/en/${ns}.json`)) as Tree)
    } catch {
      return undefined
    }
  }
  let cur: string | Tree | undefined = messages.get(ns!)
  for (const p of path) cur = typeof cur === 'object' ? cur[p] : undefined
  return typeof cur === 'string' ? cur : undefined
}

/** The word count of each sentence in `text` (a `{placeholder}` is one word). */
export function sentenceLengths(text: string): number[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}{]/u.test(w)).length)
}

function wordFindings(lane: Lane): Finding[] {
  const out: Finding[] = []
  for (const a of ALLOW) {
    if (laneOf(a.file) !== lane || (a.reason !== 'instruction' && a.reason !== '§8 rule')) continue
    const v = enValue(a.key)
    if (v === undefined) {
      out.push({ file: a.file, line: 0, rule: 'allowlist', detail: `${a.key} is not in messages/en` })
      continue
    }
    const long = sentenceLengths(v).filter((n) => n > 15)
    if (long.length) out.push({ file: a.file, line: 0, rule: 'fifteen words', detail: `${a.key}: a sentence of ${long.join(', ')} words — "${v.slice(0, 80)}"` })
  }
  return out
}

const report = (fs: Finding[]) => fs.map((f) => `${f.file}${f.line ? `:${f.line}` : ''}  [${f.rule}] ${f.detail}`)

describe('the quiet pass (Wave 1): no intros, no micro-labels, nothing under 12px, no seat notes, one empty state', () => {
  it('the allowlist holds at most ALLOW_AT_W7 intros (ratcheted from 34), each with one of the five reasons', () => {
    expect(ALLOW.length).toBeLessThanOrEqual(ALLOW_AT_W7)
    for (const a of ALLOW) expect(['/', '/method', '/series', 'instruction', '§8 rule'], `${a.file} ${a.key}`).toContain(a.reason)
    expect(new Set(ALLOW.map((a) => `${a.file}#${a.key}`)).size, 'no row twice').toBe(ALLOW.length)
  })

  it('the scanners are live (negative controls)', () => {
    const page = 'app/[locale]/(customer)/register/sources/page.tsx'
    expect(ledeFindings(page, `<RegisterFrame title={t('x')} lede={t('sources.lede')}>`)).toHaveLength(1)
    expect(ledeFindings(page, `const frame = { page, title: t('x'), lede: t('sources.lede') }`)).toHaveLength(1)
    expect(ledeFindings(page, `<PageHeader title={title} lede={lede} />`), 'a pass-through is not a caller').toHaveLength(0)
    expect(ledeFindings('components/register/frame.tsx', `invalid: { lede: r('form.invalid.lede') }`), 'a component object is not a frame').toHaveLength(0)
    expect(ledeFindings('app/[locale]/(customer)/register/commitments/new/page.tsx', `const frame = { lede: t('form.start') }`), 'an allowlisted instruction').toHaveLength(0)
    expect(ledeFindings('app/[locale]/(customer)/register/reports/page.tsx', 'lede={ok ? t(\'reports.generateNote\') : `${t(\'reports.generateNote\')} ${t(\'reports.needsRole\')}`}'), 'every key in the expression is checked').toHaveLength(1)
    expect(upperFindings('components/app/x.tsx', `<span className="font-mono text-[12px] uppercase tracking-[0.1em]">`)).toHaveLength(1)
    expect(upperFindings('components/app/x.tsx', `<span className="uppercase">`), 'uppercase alone is not this rule').toHaveLength(0)
    expect(upperFindings('components/app/x.tsx', `<kbd className="uppercase tracking-[0.06em]">⌘K</kbd>`)).toHaveLength(0)
    expect(smallTextFindings('components/app/x.tsx', `<span className="text-[10.5px]">`)).toHaveLength(1)
    expect(smallTextFindings('components/app/x.tsx', `<span className="text-[11px]">`)).toHaveLength(1)
    expect(smallTextFindings('components/app/x.tsx', `<span className="text-[12px]">`)).toHaveLength(0)
    expect(seatFindings('components/app/x.tsx', `<SeatNote seat="x" />`)).toHaveLength(1)
    expect(emptyFindings('components/app/x.tsx', `import { Empty } from '@/components/ui/empty'`)).toHaveLength(1)
    expect(sentenceLengths('Check every term against the Order Form.')).toEqual([7])
    expect(sentenceLengths('Last {days} days.')).toEqual([3])
  })

  it('the lane map: the files Wave 2 rewrote are scanned (W7), the exempt surfaces are not', () => {
    expect(laneOf('components/app/refusal.tsx')).toBe('L1')
    expect(laneOf('components/app/blotter.tsx')).toBe('L1')
    expect(laneOf('components/app/activity-chart.tsx')).toBe('L4')
    expect(laneOf('app/[locale]/(customer)/market/page.tsx')).toBe('L4')
    expect(laneOf('app/[locale]/(customer)/market/_sheets/transfer.tsx')).toBe('L4')
    expect(laneOf('components/market/listing-wizard.tsx')).toBe('L4')
    expect(laneOf('app/[locale]/(customer)/register/page.tsx')).toBe('L2')
    expect(laneOf('app/[locale]/(customer)/register/loading.tsx')).toBe('L2')
    expect(laneOf('app/[locale]/(customer)/register/lease/page.tsx')).toBe('L2')
    // Round 4 · Part 2 (L-PRICES): the weekly prices email's two link pages are sign-in's (one
    // sentence in the card, never a `lede`); its landing form is the front door's shared tree.
    expect(laneOf('app/[locale]/(auth)/subscribe/[token]/page.tsx')).toBe('L3')
    expect(laneOf('app/[locale]/(auth)/unsubscribe/[token]/page.tsx')).toBe('L3')
    expect(laneOf('components/landing/prices-subscribe.tsx')).toBe('L1')
    expect(SCANNED.map((x) => x.file), 'the new pages are scanned').toEqual(expect.arrayContaining(['app/[locale]/(auth)/subscribe/[token]/page.tsx', 'app/[locale]/(auth)/unsubscribe/[token]/page.tsx', 'components/landing/prices-subscribe.tsx']))
    expect(laneOf('components/report/document.tsx')).toBeNull()
    expect(laneOf('components/ui/button.tsx')).toBeNull()
    expect(laneOf('app/[locale]/dev/components/page.tsx')).toBeNull()
    expect(SCANNED.length, 'the scan reads the tree').toBeGreaterThan(300)
  })

  const LANES: [Lane, string][] = [
    ['L1', 'Core: components/app, figure, charts, the shell, error and 404'],
    ['L2', 'Register'],
    ['L3', 'Front door, sign-in, onboarding, settings'],
    ['L4', 'Market (surviving), provider, transfers'],
    ['L5', 'Desk and Index'],
    ['L6', 'Compliance, admin, regulator'],
  ]
  for (const [lane, name] of LANES) {
    it(`${lane} ${name}: clean`, () => {
      expect(report([...findingsFor(lane), ...wordFindings(lane)]), `W1-${lane}: the quiet pass`).toEqual([])
    })
  }

  it('every allowlisted intro is still one (closing gate: remove a row whose lede is gone)', () => {
    const stale = ALLOW.filter((a) => {
      const path = a.key.slice(a.key.indexOf('.') + 1)
      let src: string
      try {
        src = code(a.file)
      } catch {
        return true
      }
      return !new RegExp(`['"\`](?:[\\w-]+\\.)?${path.replace(/[.]/g, '\\.')}['"\`]`).test(src)
    })
    expect(stale.map((a) => `${a.file} ${a.key}`)).toEqual([])
  })
})
