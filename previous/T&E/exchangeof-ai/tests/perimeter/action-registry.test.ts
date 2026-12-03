/* The action registry sweep (P6 build item 5; COMMON.md rule 9; integrity.md §2.3).

     1. Every exported Server Action (`export async function <name>Action` in a "use server"
        file under lib/actions) has a row in its area's registry fragment
        (lib/actions/<area>/registry.ts), with a permission (or an explicit `null` for the
        signed-out/self-service auth actions) and an audit action — and every row names an
        action that exists.
     2. Every module the generated barrel (lib/actions/registry.ts) lists exists on disk, and every
        "use server" module is in the barrel.
     3. Every registry permission is a verb in lib/auth/roles.ts; every audit action is in the
        audit catalogue (domain/audit/actions.ts).
     4. The regulator's role holds no mutating verb.
     5. No file in lib/actions writes a `state` column of market.listing or market.slice except
        the transition service (lib/actions/lifecycle/transition.ts). */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { AUDIT_ACTIONS, AUDIT_ACTIONS_AREA } from '@/domain/audit/actions'
import { PERMISSIONS, PERMS } from '@/lib/auth/roles'
import { code, read, repoFiles, ROOT } from '../helpers/perimeter'

type Spec = { name: string; permission: string | null; auditAction: string; file: string }

function registrySpecs(): Spec[] {
  const out: Spec[] = []
  for (const file of repoFiles(['lib/actions']).filter((f) => /\/registry\.ts$/.test(f) && f !== 'lib/actions/registry.ts')) {
    const src = code(file)
    for (const m of src.matchAll(/\{\s*name:\s*'([^']+)'\s*,\s*permission:\s*(null|'[^']+')[^}]*?auditAction:\s*'([^']+)'/g)) {
      out.push({ name: m[1], permission: m[2] === 'null' ? null : m[2].slice(1, -1), auditAction: m[3], file })
    }
  }
  return out
}

function serverActions(): { name: string; file: string }[] {
  const out: { name: string; file: string }[] = []
  for (const file of repoFiles(['lib/actions'])) {
    if (!/^\s*['"]use server['"]/m.test(read(file))) continue
    const mod = file.replace(/^lib\/actions\//, '').replace(/\.ts$/, '')
    for (const m of code(file).matchAll(/export async function (\w+)\b/g)) out.push({ name: `${mod}.${m[1]}`, file })
  }
  return out
}

const specs = registrySpecs()
const actions = serverActions()

describe('action registry — every Server Action → a permission → an audit action', () => {
  it('the sweep has something to sweep', () => {
    expect(actions.length).toBeGreaterThan(100)
    expect(specs.length).toBeGreaterThan(100)
  })

  it('every exported Server Action has a registry row', () => {
    const registered = new Set(specs.map((s) => s.name))
    expect(actions.filter((a) => !registered.has(a.name)).map((a) => a.name)).toEqual([])
  })

  it('every registry row names an action that exists', () => {
    const exported = new Set(actions.map((a) => a.name))
    expect(specs.filter((s) => !exported.has(s.name)).map((s) => `${s.file}: ${s.name}`)).toEqual([])
  })

  it('every registry permission is a verb in lib/auth/roles.ts; null only in the auth fragment', () => {
    const verbs = new Set<string>(PERMISSIONS)
    expect(specs.filter((s) => s.permission !== null && !verbs.has(s.permission)).map((s) => `${s.name}: ${s.permission}`)).toEqual([])
    expect(specs.filter((s) => s.permission === null && !/lib\/actions\/(auth|onboarding)\//.test(s.file)).map((s) => s.name)).toEqual([])
  })

  it('every audit action is in the audit catalogue', () => {
    const catalogue = new Set<string>([...AUDIT_ACTIONS, ...Object.values(AUDIT_ACTIONS_AREA).flat()] as string[])
    expect(specs.filter((s) => !catalogue.has(s.auditAction)).map((s) => `${s.name}: ${s.auditAction}`)).toEqual([])
  })

  it('the generated barrel lists exactly the "use server" and registry modules on disk', () => {
    const barrel = read('lib/actions/registry.ts')
    const listed = [...barrel.matchAll(/'([a-z-]+\/[a-z-]+)': \(\) => import\('\.\/([a-z-]+\/[a-z-]+)'\)/g)].map((m) => m[2])
    expect(listed.filter((m) => !existsSync(join(ROOT, 'lib', 'actions', `${m}.ts`)))).toEqual([])
    const serverModules = [...new Set(actions.map((a) => a.name.split('.')[0]))]
    expect(serverModules.filter((m) => !listed.includes(m))).toEqual([])
  })

  it('the regulator holds no mutating verb', () => {
    expect(PERMS.reader.filter((p) => !/\.read$/.test(p))).toEqual([])
  })

  it('no action writes a listing or slice state column except the transition service', () => {
    const writes = /update\s+market\.(listing|slice)\b[\s\S]{0,400}?\bset\b[^;`]*?\bstate\s*=|\.update\(\s*(listing|slice)\w*\s*\)\s*\.set\(\s*\{[^}]*\bstate\s*:/i
    const offenders = repoFiles(['lib/actions', 'lib/jobs', 'lib/queries', 'app'])
      .filter((f) => f !== 'lib/actions/lifecycle/transition.ts')
      .filter((f) => writes.test(code(f)))
    expect(offenders).toEqual([])
  })
})
