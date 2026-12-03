/* THE DEBT REGISTER IS AT ITS END SHAPE (Round 4 · Part 2, W3, lane L-DOCS, 12 Oct 2026;
   docs/debt-register.md; docs/adr/0017-round4.md §2).

   The register used to be prose a person had to trust. It is a table this test parses:

     1. The table is whole. Every number from 1 to 91 appears exactly once, in order; the rows
        after 91 are debt found while closing a row ("found while closing #n", or a numbered
        ADR-0017 decision "Dn" when no register row held it). Nothing that looks like a row sits after the table (the
        "wall clock" paragraph once split it in two).
     2. A row ends one of three ways, and no other:
          · struck      `~~title~~ *Closed DD Mon 2026 …*`, with a date and a citation;
          · Vendor stage `**Vendor stage → Part 3 · <section>; connect-list row n.**`;
          · Counsel stage `**Counsel stage.**` — row 10 only.
        No row is left open: debt found while closing is struck with its question inside, or
        folded into the row it came from as a "pending the founder's line" note.
     3. A citation is a path that exists today (code type), an ADR, or the founder. Every path in
        the closing note of a row closed in Round 4, and every path in a Vendor-stage, Counsel-stage
        or found row, must exist on disk — a stale citation fails. A
        file that was deleted is named in plain type, never in code type.
     4. Every connect-list row the register names exists in docs/connect-list.md, and a
        connect-list row that names a debt row is named back by that row.
     5. The machinery that used to hold debt is empty: BUDGET_DEBT, MENU_DEBT, SHEET_DEBT,
        SENTENCE_DEBT, DEBT_CEILING, the `debt` allowances of MONO_ALLOW and of the plain-words
        list, and the C3 question is answered.

   MENU_DEBT, SENTENCE_DEBT, SHEET_DEBT and MONO_ALLOW live in other tests, which register their
   own cases when imported; they are read from source here, so nothing runs twice. */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { BUDGET_DEBT } from '@/e2e/budgets'
import { read, ROOT } from '../helpers/perimeter'
import { C3_STATUS, DEBT_CEILING, PLAIN_WORDS } from '../unit/messages/plain-words'
import { PLAIN_WORDS_ALLOW } from '../unit/messages/plain-words-allow'

/** The rows 1–91 are the register; 92 onwards are debt found while closing. */
export const REGISTER_ROWS = 91

export type Row = { n: number; deferred: string; trigger: string; where: string; raw: string }

const HEADER = '| # | Deferred | Trigger | Where it is stubbed |'

/** The register's table, and any line after it that still looks like a row. */
export function parseRegister(md: string): { rows: Row[]; header: boolean; strays: string[] } {
  const lines = md.split('\n')
  const at = lines.indexOf(HEADER)
  if (at < 0) return { rows: [], header: false, strays: [] }
  const rows: Row[] = []
  let i = at + 2 // the header and its separator
  for (; i < lines.length && lines[i]!.startsWith('|'); i++) {
    const raw = lines[i]!
    const cells = raw.replace(/^\| /, '').replace(/ \|$/, '').split(' | ')
    rows.push({ n: Number(cells[0]), deferred: cells[1] ?? '', trigger: cells[2] ?? '', where: cells[3] ?? '', raw })
    if (cells.length !== 4) rows[rows.length - 1]!.n = Number.NaN
  }
  const strays = lines.slice(i).filter((l) => /^\|\s*\d+\s*\|/.test(l))
  return { rows, header: true, strays }
}

/** The closing note of a struck row: from `*Closed` to the end of the note (the original text a
 *  struck row keeps follows "original row.*"). Null when the row is not struck. */
export function closureNote(deferred: string): string | null {
  if (!deferred.includes('~~')) return null
  const i = deferred.search(/\*(?:Closed|CLOSED)\b/)
  if (i < 0) return null
  const rest = deferred.slice(i)
  const tail = 'original row.*'
  const end = rest.indexOf(tail)
  return end >= 0 ? rest.slice(0, end + tail.length) : rest
}

const MONTHS = 'Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec'
/** `*Closed 12 Oct 2026`, `*Closed, recorded 10 Oct 2026`, `*CLOSED 24 Sep 2026`, `*Closed 22 Sep 2026, the same day`. */
export const CLOSED_DATE = new RegExp(`^\\*(?:Closed|CLOSED)(?:, recorded)?\\s+(\\d{1,2}) (${MONTHS}) 2026\\b`)

/** `a/{b,c}.ts` → `a/b.ts`, `a/c.ts`. */
export function expandBraces(p: string): string[] {
  const m = /\{([^{}]*)\}/.exec(p)
  if (!m) return [p]
  return m[1]!.split(',').flatMap((alt) => expandBraces(p.slice(0, m.index) + alt + p.slice(m.index + m[0].length)))
}

/** A backtick token that is a repository path: it has a slash inside, no leading slash (that is a
 *  URL) and no `@` (that is a package), no space, and ends in an extension or a slash. `file:line` loses the line. */
const PATH_TOKEN = /^[A-Za-z0-9_@.\-[\]()/{},*]+?(?::\d+(?:-\d+)?)?$/
export function pathsIn(text: string): string[] {
  const out: string[] = []
  for (const m of text.matchAll(/`([^`\n]+)`/g)) {
    const tok = m[1]!
    if (tok.startsWith('/') || tok.startsWith('@') || !tok.includes('/') || !PATH_TOKEN.test(tok)) continue
    const bare = tok.replace(/:\d+(?:-\d+)?$/, '')
    if (!/(\.[A-Za-z0-9]+|\/|\/\*\*?)$/.test(bare)) continue
    out.push(bare)
  }
  return out
}

/** Does a path from a note exist? A glob (`dir/**`) needs only its directory. */
export function pathExists(p: string, root = ROOT): boolean {
  return expandBraces(p).every((q) => {
    const dir = q.replace(/\/\*\*?$/, '')
    return existsSync(join(root, dir))
  })
}

/** The connect-list rows a text names: "connect-list row 5", "connect-list rows 25–29", "rows 12–15 and 23". */
export function connectRowsNamed(text: string): number[] {
  const out: number[] = []
  for (const m of text.matchAll(/connect-list rows?\s+([0-9][0-9,\s–\-and]*)/gi)) {
    for (const part of m[1]!.split(/,|\band\b/)) {
      const r = /(\d+)\s*[–-]\s*(\d+)/.exec(part)
      if (r) for (let k = Number(r[1]); k <= Number(r[2]); k++) out.push(k)
      else {
        const s = /(\d+)/.exec(part)
        if (s) out.push(Number(s[1]))
      }
    }
  }
  return [...new Set(out)]
}

export type ConnectRow = { n: number; cells: string[] }
const CONNECT_HEADER = '| # | Front | Switch / env names | Vendor + account holder | Sandbox proof | Live proof | Legal prerequisite | Status | Owner lane | Date |'
export function parseConnect(md: string): ConnectRow[] {
  const lines = md.split('\n')
  const at = lines.indexOf(CONNECT_HEADER)
  if (at < 0) return []
  const rows: ConnectRow[] = []
  for (let i = at + 2; i < lines.length && lines[i]!.startsWith('|'); i++) {
    const cells = lines[i]!.replace(/^\| /, '').replace(/ \|$/, '').split(' | ')
    rows.push({ n: cells.length === 10 ? Number(cells[0]) : Number.NaN, cells })
  }
  return rows
}

/** The initializer of `const NAME … = <initializer>` in a source text, balanced on its first
 *  bracket; null when the declaration is absent. */
export function initializerOf(src: string, name: string): string | null {
  const m = new RegExp(`\\bconst\\s+${name}\\b[^=]*=\\s*`).exec(src)
  if (!m) return null
  const start = m.index + m[0].length
  const open = src[start]
  const close = open === '[' ? ']' : open === '{' ? '}' : null
  if (!close) return null
  let depth = 0
  for (let i = start; i < src.length; i++) {
    const c = src[i]
    if (c === open) depth++
    else if (c === close && --depth === 0) return src.slice(start, i + 1)
  }
  return null
}

const REGISTER_MD = read('docs/debt-register.md')
const CONNECT_MD = read('docs/connect-list.md')
const REG = parseRegister(REGISTER_MD)
const CONNECT = parseConnect(CONNECT_MD)
const byNumber = new Map(REG.rows.map((r) => [r.n, r]))

const isStruck = (r: Row) => closureNote(r.deferred) !== null
const isVendor = (r: Row) => r.deferred.includes('**Vendor stage → Part 3 · ')
const isCounsel = (r: Row) => r.deferred.includes('**Counsel stage.**')
const isFound = (r: Row) => /found while closing/i.test(r.deferred)
const closedInRound4 = (r: Row) => (closureNote(r.deferred) ?? '').includes('Round 4')

describe('the register is a whole table', () => {
  it('has the header, and every row has four cells', () => {
    expect(REG.header, `the table header "${HEADER}"`).toBe(true)
    expect(REG.rows.filter((r) => Number.isNaN(r.n)).map((r) => r.raw.slice(0, 60))).toEqual([])
  })

  it('numbers 1 to 91 appear exactly once and in order, and the found rows follow without a gap', () => {
    const numbers = REG.rows.map((r) => r.n)
    expect(numbers.slice(0, REGISTER_ROWS)).toEqual(Array.from({ length: REGISTER_ROWS }, (_, i) => i + 1))
    const after = numbers.slice(REGISTER_ROWS)
    expect(after, 'rows after 91 are consecutive').toEqual(after.map((_, i) => REGISTER_ROWS + 1 + i))
    expect(new Set(numbers).size).toBe(numbers.length)
  })

  it('nothing that looks like a row sits after the table (the wall-clock paragraph is out of it)', () => {
    expect(REG.strays).toEqual([])
    expect(REGISTER_MD).toMatch(/^## The e2e sweep's wall clock$/m)
    expect(REGISTER_MD).toMatch(/526 passed in 28\.8 min/)
  })

  it('every row beyond 91 says which row (#n) or which ADR-0017 decision (Dn) it was found while closing', () => {
    for (const r of REG.rows.filter((x) => x.n > REGISTER_ROWS)) expect(r.deferred, `row ${r.n}`).toMatch(/found while closing (#\d+|D\d+ of ADR-0017)/)
  })
})

describe('every row ends one of three ways', () => {
  const closedRows = REG.rows.filter((r) => isStruck(r) || isVendor(r) || isCounsel(r))

  it('is struck, Vendor stage or Counsel stage: no row is left open', () => {
    expect(REG.rows.filter((r) => !closedRows.includes(r)).map((r) => r.n)).toEqual([])
  })

  it('the Counsel stage is row 10 and only row 10', () => {
    expect(REG.rows.filter(isCounsel).map((r) => r.n)).toEqual([10])
    expect(byNumber.get(10)!.deferred.trimEnd().includes('**Counsel stage.**')).toBe(true)
  })

  it('a struck row names a date and a citation', () => {
    const problems: string[] = []
    for (const r of REG.rows.filter(isStruck)) {
      const note = closureNote(r.deferred)!
      if (!CLOSED_DATE.test(note)) problems.push(`row ${r.n}: no "Closed DD Mon 2026" date`)
      const cited = pathsIn(note).length > 0 || /\bADR-\d|docs\/adr\/|\bfounder\b/i.test(note)
      if (!cited) problems.push(`row ${r.n}: no citation (a path, an ADR or the founder)`)
    }
    expect(problems).toEqual([])
  })

  it('every path in the closing note of a row closed in Round 4 exists on disk', () => {
    const missing: string[] = []
    for (const r of REG.rows.filter(closedInRound4)) {
      for (const p of pathsIn(closureNote(r.deferred)!)) if (!pathExists(p)) missing.push(`row ${r.n}: ${p}`)
    }
    expect(missing).toEqual([])
  })

  it('every path a Vendor-stage, Counsel-stage or found row puts in code type exists too', () => {
    const missing: string[] = []
    for (const r of REG.rows.filter((x) => (isVendor(x) || isCounsel(x) || isFound(x)) && !isStruck(x))) {
      for (const p of pathsIn(`${r.deferred} ${r.where}`)) if (!pathExists(p)) missing.push(`row ${r.n}: ${p}`)
    }
    expect(missing).toEqual([])
  })

  it('a decision still waiting for the founder sits inside its row, written the same way', () => {
    for (const r of REG.rows.filter((x) => /pending the founder/i.test(x.deferred))) {
      expect(r.deferred, `row ${r.n}`).toMatch(/Decision: orchestrator|orchestrator decision|Pending the founder's line|Decision: the orchestrator/i)
    }
    // The three the plan named inside rows, not as open rows.
    for (const n of [6, 91]) expect(byNumber.get(n)!.deferred, `row ${n}`).toMatch(/pending the founder's line/i)
    expect(byNumber.get(47)!.deferred).toMatch(/REGULATOR_BLIND/)
    expect(byNumber.get(59)!.deferred).toMatch(/pending the founder's line/i)
  })
})

describe('the connect list', () => {
  it('has its header and ten cells a row, numbers 1 to 49 once each', () => {
    expect(CONNECT.length).toBeGreaterThan(0)
    expect(CONNECT.filter((r) => Number.isNaN(r.n)).map((r) => r.cells[0])).toEqual([])
    expect(CONNECT.map((r) => r.n)).toEqual(Array.from({ length: CONNECT.length }, (_, i) => i + 1))
    expect(CONNECT.length, 'rows 1–38 are Part 3, 39 onwards are Part 2').toBeGreaterThanOrEqual(46)
  })

  it('each row has a status from the four, a date, and its columns filled', () => {
    const STATUS = ['mock', 'sandbox-proven', 'live-ready', 'live']
    for (const r of CONNECT) {
      const [n, front, sw, vendor, sandbox, live, , status, owner, date] = r.cells
      expect(STATUS, `row ${n} status`).toContain(status)
      for (const [name, v] of Object.entries({ front, sw, vendor, sandbox, live, owner })) expect(v!.trim().length, `row ${n} ${name}`).toBeGreaterThan(1)
      expect(date, `row ${n} date`).toMatch(/^\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) 2026$/)
    }
  })

  it('every connect-list row the register names exists', () => {
    const have = new Set(CONNECT.map((r) => r.n))
    const missing: string[] = []
    for (const r of REG.rows) for (const k of connectRowsNamed(`${r.deferred} ${r.trigger} ${r.where}`)) if (!have.has(k)) missing.push(`row ${r.n} names connect-list row ${k}`)
    expect(missing).toEqual([])
  })

  it('a Vendor-stage row names at least one connect-list row', () => {
    for (const r of REG.rows.filter(isVendor)) {
      const marker = r.deferred.slice(r.deferred.indexOf('**Vendor stage → Part 3 · '))
      expect(connectRowsNamed(marker).length, `row ${r.n}`).toBeGreaterThan(0)
    }
  })

  it('a connect-list row that names a debt row is named back by that row', () => {
    const problems: string[] = []
    for (const c of CONNECT) {
      for (const m of c.cells.join(' ').matchAll(/debt rows? (\d+)/gi)) {
        const debt = byNumber.get(Number(m[1]))
        if (!debt) problems.push(`connect-list row ${c.n} names debt row ${m[1]}, which does not exist`)
        else if (!connectRowsNamed(`${debt.deferred} ${debt.trigger} ${debt.where}`).includes(c.n)) problems.push(`connect-list row ${c.n} names debt row ${m[1]}, which does not name it back`)
      }
    }
    expect(problems).toEqual([])
  })

  it('every vendor-stage debt row is closed from the connect list (rows 1, 2, 4, 5, 7, 12, 13, 14, 79, 80, 3, 6)', () => {
    for (const n of [1, 2, 3, 4, 5, 6, 7, 12, 13, 14, 79, 80]) expect(isVendor(byNumber.get(n)!), `row ${n}`).toBe(true)
  })
})

describe('the machinery that held debt is empty', () => {
  it('BUDGET_DEBT is empty (e2e/budgets.ts)', () => {
    expect(BUDGET_DEBT).toEqual([])
  })

  it('MENU_DEBT is empty (tests/perimeter/menu-budget.test.ts)', () => {
    const src = read('tests/perimeter/menu-budget.test.ts')
    expect(initializerOf(src, 'MENU_DEBT')?.replace(/\s+/g, '')).toBe('[]')
  })

  it('SHEET_DEBT is empty (tests/perimeter/sheets-swept.test.ts)', () => {
    const src = read('tests/perimeter/sheets-swept.test.ts')
    expect(initializerOf(src, 'SHEET_DEBT')?.replace(/\s+/g, '')).toBe('[]')
  })

  it('SENTENCE_DEBT is empty in both locales (tests/unit/messages/customer-sentences.test.ts)', () => {
    const src = read('tests/unit/messages/customer-sentences.test.ts')
    expect(initializerOf(src, 'SENTENCE_DEBT')?.replace(/\s+/g, '')).toBe('{en:[],tr:[]}')
  })

  it('DEBT_CEILING is empty, no plain-words row is debt or waits on counsel, and no allowance has the reason debt', () => {
    expect(Object.keys(DEBT_CEILING)).toEqual([])
    expect(PLAIN_WORDS.filter((r) => r.status !== 'zero').map((r) => `${r.id}: ${r.status}`)).toEqual([])
    expect(PLAIN_WORDS_ALLOW.filter((a) => a.reason === 'debt').map((a) => a.key)).toEqual([])
  })

  it('the C3 question is answered', () => {
    expect(C3_STATUS).toBe('answered')
  })

  it('MONO_ALLOW holds no debt row, and house-style has no DEBT list (tests/perimeter/house-style.test.ts)', () => {
    const src = read('tests/perimeter/house-style.test.ts')
    const body = initializerOf(src, 'MONO_ALLOW')
    expect(body, 'MONO_ALLOW is declared').not.toBeNull()
    expect(body!.match(/why:\s*[`'"]\s*debt/gi) ?? []).toEqual([])
    expect(body!).not.toMatch(/\bDEBT\b/)
    expect(src).not.toMatch(/\bconst\s+DEBT\b/)
  })
})

describe('the scans bite (negative controls)', () => {
  const GOOD = [
    HEADER,
    '|---|---|---|---|',
    '| 1 | ~~a~~ *Closed 12 Oct 2026 (Round 4 · Part 2): `docs/debt-register.md`.* | — | — |',
    '| 2 | b **Vendor stage → Part 3 · Platform; connect-list row 1.** | t | w |',
    '',
    'prose',
  ].join('\n')

  it('parses a table and finds a stray row after it', () => {
    expect(parseRegister(GOOD).rows.map((r) => r.n)).toEqual([1, 2])
    expect(parseRegister(`${GOOD}\n| 3 | x | y | z |`).strays).toHaveLength(1)
  })

  it('reads a closing note, a date, and a path that does not exist', () => {
    const note = closureNote(parseRegister(GOOD).rows[0]!.deferred)!
    expect(CLOSED_DATE.test(note)).toBe(true)
    expect(CLOSED_DATE.test('*Closed the same day (x)')).toBe(false)
    expect(pathsIn('`lib/a/b.ts:12-14` `/mfa?x=1` `pnpm db:migrate` `ops.job_run` `components/ui/**`')).toEqual(['lib/a/b.ts', 'components/ui/**'])
    expect(pathExists('lib/routes.ts')).toBe(true)
    expect(pathExists('lib/does-not-exist.ts')).toBe(false)
    expect(pathExists('tests/unit/{adapters,seed}')).toBe(true)
    expect(pathExists('tests/unit/{adapters,nope}')).toBe(false)
  })

  it('reads connect-list references', () => {
    expect(connectRowsNamed('connect-list row 5.')).toEqual([5])
    expect(connectRowsNamed('connect-list rows 25–29.')).toEqual([25, 26, 27, 28, 29])
    expect(connectRowsNamed('connect-list rows 12–15 and 23.')).toEqual([12, 13, 14, 15, 23])
    expect(connectRowsNamed('connect-list rows 1–2; the row after')).toEqual([1, 2])
  })

  it('reads a declaration balanced on its first bracket', () => {
    expect(initializerOf('export const X: readonly { a: string }[] = [] // y', 'X')).toBe('[]')
    expect(initializerOf('const S: Readonly<Record<L, readonly string[]>> = { en: [], tr: [] }', 'S')).toBe('{ en: [], tr: [] }')
    expect(initializerOf('const Z = [ { a: [1] } ]\nconst W = []', 'Z')).toBe('[ { a: [1] } ]')
    expect(initializerOf('const Q = 1', 'Q')).toBeNull()
  })
})
