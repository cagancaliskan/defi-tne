/* Ownership (P6 build item 5; COMMON.md rule 1; docs/ownership.json).

   Every file changed since P0's last commit must be owned by exactly one package's globs (or
   be a generated file). Git history here is per wave, not per package, so the sweep checks the
   two things the history CAN prove: a changed file nobody owns, and a file two packages both
   claim. Violations are REPORTED (printed, and attached to the test output), never a failure:
   the orchestrator decides what to do with them (brief). The test fails only if the map
   itself cannot be read or matches nothing at all — or, under STRICT_OWNERSHIP=1, if any
   changed file is unowned (see the end of the test). */
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { read, ROOT } from '../helpers/perimeter'

/** P0's last commit — "P0 fix: stable DndContext id …". */
const P0_COMMIT = '33098d7'

/** ownership.json globs → RegExp. `**` any depth, `*` one segment, `{a,b}` alternation,
 *  `[0-9]` a character class; a bracket with no range (`[locale]`) is the literal Next segment. */
export function globToRegExp(glob: string): RegExp {
  let re = ''
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i]
    if (c === '*' && glob[i + 1] === '*') {
      re += '.*'
      i++
      if (glob[i + 1] === '/') i++
    } else if (c === '*') re += '[^/]*'
    else if (c === '{') {
      const end = glob.indexOf('}', i)
      re += `(${glob.slice(i + 1, end).split(',').map((p) => p.replace(/[.+^$()|\\]/g, '\\$&').replace(/\*/g, '[^/]*')).join('|')})`
      i = end
    } else if (c === '[') {
      const end = glob.indexOf(']', i)
      const body = glob.slice(i + 1, end)
      re += body.includes('-') ? `[${body}]` : `\\[${body}\\]`
      i = end
    } else re += c.replace(/[.+^$()|\\?]/g, '\\$&')
  }
  return new RegExp(`^${re}$`)
}

describe('ownership — every changed file has exactly one owner (reported; enforced for unowned files under STRICT_OWNERSHIP=1)', () => {
  it('sweeps the tree against docs/ownership.json', () => {
    const map = JSON.parse(read('docs/ownership.json')) as Record<string, string[] | string>
    const packages = Object.entries(map).filter(([k, v]) => k !== '$comment' && Array.isArray(v)) as [string, string[]][]
    const generated = (map.generated as unknown as string[]).map(globToRegExp)
    const owners = packages.filter(([k]) => k !== 'generated').map(([k, globs]) => [k, globs.map(globToRegExp)] as const)

    let changed: string[] = []
    try {
      const committed = execFileSync('git', ['diff', '--name-only', `${P0_COMMIT}..HEAD`], { cwd: ROOT, encoding: 'utf8' })
      const working = execFileSync('git', ['status', '--porcelain', '--untracked-files=all'], { cwd: ROOT, encoding: 'utf8' })
        .split('\n').filter(Boolean).map((l) => l.slice(3).replace(/^.* -> /, '').replace(/^"|"$/g, ''))
      changed = [...new Set([...committed.split('\n').filter(Boolean), ...working])]
    } catch {
      return // not a git checkout (a tarball): nothing to sweep
    }
    changed = changed.filter((f) => !f.startsWith('docs/build/') && !/^\.pw-|^\.p6tmp\//.test(f))
    /* A path the diff names but the tree no longer has was deleted: there is nothing left for a
       package to own, and a deletion's row is dropped with the file (the demo switch, 25 Sep
       2026: DECISIONS-SPEC §2.1 removes `lib/auth/demo.ts` from the map, and
       tests/perimeter/no-demo-switch.test.ts keeps it gone). Every file that exists still needs
       its owner. (A staged rename's `old -> new` line is read as its new path, above.) */
    changed = changed.filter((f) => existsSync(join(ROOT, f)))

    const unowned: string[] = []
    const shared: string[] = []
    for (const f of changed) {
      if (generated.some((g) => g.test(f))) continue
      const claim = owners.filter(([, globs]) => globs.some((g) => g.test(f))).map(([k]) => k)
      if (claim.length === 0) unowned.push(f)
      else if (claim.length > 1) shared.push(`${f} ← ${claim.join(', ')}`)
    }
    const report = [`ownership sweep: ${changed.length} changed files since ${P0_COMMIT}`, `unowned (${unowned.length}):`, ...unowned.map((f) => `  ${f}`), `claimed by more than one package (${shared.length}):`, ...shared.map((f) => `  ${f}`)].join('\n')
    console.log(report)
    expect(owners.length).toBeGreaterThan(10)
    expect(changed.length).toBeGreaterThan(0)
    /* STRICT_OWNERSHIP=1 (plan v4.1 §3.5; 22 Sep 2026): the workspace build adds ~40 paths
       across seven packages, and a report nobody fails on is how an unowned file reaches a
       merge. Every gate line of the build runs with it set, so there an unowned file FAILS.
       The default stays report-only — the brief this test was written to (header) — so a
       plain `pnpm test` on a branch mid-way through a move still prints the list instead of
       stopping on it. Shared claims stay a report in both modes: `register/**` and
       `register/alerts/**` (A-register, J-report) overlap by design. */
    if (process.env.STRICT_OWNERSHIP === '1') expect(unowned, 'give every changed file a row in docs/ownership.json').toEqual([])
  })
})
