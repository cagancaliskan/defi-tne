/* THE CONNECT LIST AND THE ADAPTER LIST ARE ONE LIST (Round 4 · Part 2, W3, lane L-DOCS,
   12 Oct 2026; docs/connect-list.md; the plan's Part 3 "CONNECT LIST … keeps the table and the
   adapter list in step").

   docs/connect-list.md says which front still waits on a real backend. The adapters say which
   fronts exist. If they drift, a front goes live (or stays mock) with nobody's row saying so:

     1. Every adapter switch in `MOCK_ADAPTER_FLAGS` (adapters/types.ts) is named by a row's
        "Switch / env names" cell, and that row also names the `ADAPTER_<NAME>` Part 3 chooses
        it with.
     2. A `MOCK_*` or `ADAPTER_*` name in the table that no adapter has is a typo or a ghost.
     3. The env names the table gives for a built feature are in `.env.example` (the passkey
        relying party, row 44).

   The table's own shape (ten cells, four statuses, a date) and its links to the debt register are
   held by tests/perimeter/debt-register.test.ts. */
import { describe, expect, it } from 'vitest'

import { MOCK_ADAPTER_FLAGS } from '@/adapters/types'
import { read } from '../helpers/perimeter'

/** Part 3 names the fourteen adapters `ADAPTER_<NAME>`; the one that is not simply the flag's suffix. */
const ADAPTER_NAME: Readonly<Record<string, string>> = { MOCK_SECRET_STORE: 'ADAPTER_SECRETS' }
const adapterNameOf = (flag: string) => ADAPTER_NAME[flag] ?? flag.replace(/^MOCK_/, 'ADAPTER_')

const HEADER = '| # | Front | Switch / env names | Vendor + account holder | Sandbox proof | Live proof | Legal prerequisite | Status | Owner lane | Date |'
/** The table's rows as cell lists (debt-register.test.ts holds its shape; importing it would run its cases twice). */
function parseConnect(md: string): { n: number; cells: string[] }[] {
  const lines = md.split('\n')
  const at = lines.indexOf(HEADER)
  const rows: { n: number; cells: string[] }[] = []
  for (let i = at + 2; at >= 0 && i < lines.length && lines[i]!.startsWith('|'); i++) {
    const cells = lines[i]!.replace(/^\| /, '').replace(/ \|$/, '').split(' | ')
    rows.push({ n: Number(cells[0]), cells })
  }
  return rows
}

const ROWS = parseConnect(read('docs/connect-list.md'))
const SWITCH = (cells: string[]) => cells[2] ?? ''
const NAMES = (text: string, re: RegExp) => [...new Set([...text.matchAll(re)].map((m) => m[0]))]

describe('the connect list and the adapter list', () => {
  it('reads a table (the fourteen adapters are not vacuous)', () => {
    expect(ROWS.length).toBeGreaterThanOrEqual(46)
    expect(MOCK_ADAPTER_FLAGS).toHaveLength(14)
  })

  it.each(MOCK_ADAPTER_FLAGS.map((f) => [f]))('%s has a row, and the row names its ADAPTER_ choice', (flag) => {
    const rows = ROWS.filter((r) => new RegExp(`\\b${flag}\\b`).test(SWITCH(r.cells)))
    expect(rows.length, `a connect-list row names ${flag}`).toBeGreaterThan(0)
    const choice = adapterNameOf(flag)
    expect(
      rows.some((r) => new RegExp(`\\b${choice}\\b`).test(SWITCH(r.cells))),
      `${flag}: a row that names it also names ${choice}`,
    ).toBe(true)
  })

  it('no row names a MOCK_ or ADAPTER_ switch that no adapter has', () => {
    const text = ROWS.map((r) => SWITCH(r.cells)).join(' ')
    const mocks = NAMES(text, /\bMOCK_[A-Z_]+\b/g)
    const adapters = NAMES(text, /\bADAPTER_[A-Z_]+\b/g)
    const knownMocks = new Set<string>([...MOCK_ADAPTER_FLAGS, 'MOCK_CLOCK'])
    const knownAdapters = new Set(MOCK_ADAPTER_FLAGS.map(adapterNameOf))
    expect(mocks.filter((m) => !knownMocks.has(m))).toEqual([])
    expect(adapters.filter((a) => !knownAdapters.has(a))).toEqual([])
  })

  it('the env names the table gives for the passkey relying party are in .env.example', () => {
    const row = ROWS.find((r) => r.n === 44)
    expect(row, 'row 44').toBeDefined()
    const env = read('.env.example')
    for (const name of NAMES(SWITCH(row!.cells), /\bPASSKEY_[A-Z_]+\b/g)) expect(env, name).toMatch(new RegExp(`^${name}=`, 'm'))
    expect(NAMES(SWITCH(row!.cells), /\bPASSKEY_[A-Z_]+\b/g).sort()).toEqual(['PASSKEY_ORIGIN', 'PASSKEY_RP_ID'])
  })

  it('the scan bites (negative control)', () => {
    expect(adapterNameOf('MOCK_SECRET_STORE')).toBe('ADAPTER_SECRETS')
    expect(adapterNameOf('MOCK_PAYMENTS')).toBe('ADAPTER_PAYMENTS')
    expect(NAMES('MOCK_FX today; ADAPTER_FX, ADAPTER_NOPE', /\bADAPTER_[A-Z_]+\b/g)).toEqual(['ADAPTER_FX', 'ADAPTER_NOPE'])
  })
})
