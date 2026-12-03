/* The action register names real exports, real permission verbs and audit actions. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PERMISSIONS } from '@/lib/auth/roles'
import { TRANSFERS_ACTIONS } from '@/lib/actions/transfers/registry'

describe('lib/actions/transfers/registry.ts', () => {
  it('every entry is an exported async function in a "use server" module', () => {
    for (const a of TRANSFERS_ACTIONS) {
      const [modPath, fn] = a.name.split('.')
      const src = readFileSync(join(process.cwd(), 'lib/actions', `${modPath}.ts`), 'utf8')
      expect(src.startsWith("'use server'"), a.name).toBe(true)
      expect(src, a.name).toMatch(new RegExp(`export async function ${fn}\\(`))
    }
  })
  it('every permission is a verb in the static matrix', () => {
    for (const a of TRANSFERS_ACTIONS) {
      expect(PERMISSIONS, a.name).toContain(a.permission)
      for (const p of a.alsoPermits ?? []) expect(PERMISSIONS, `${a.name} ${p}`).toContain(p)
    }
  })
  it('every "use server" export in the package is registered', () => {
    const files = ['match', 'consent', 'execution', 'settlement', 'evidence', 'exits']
    const registered = new Set(TRANSFERS_ACTIONS.map((a) => a.name))
    for (const f of files) {
      const src = readFileSync(join(process.cwd(), 'lib/actions/transfers', `${f}.ts`), 'utf8')
      for (const m of src.matchAll(/export async function (\w+)\(/g)) expect(registered, `${f}.${m[1]}`).toContain(`transfers/${f}.${m[1]}`)
    }
  })
})
