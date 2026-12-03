/* The index action register names real exports, real permission verbs, and every refusal a
   page can show has a sentence in both locales (COMMON.md §8–9; P6's perimeter sweep reads
   the register). */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { INDEX_REFUSALS } from '@/components/index/refusals'
import { INDEX_ACTIONS } from '@/lib/actions/index/registry'
import { PERMISSIONS } from '@/lib/auth/roles'

const FILES = ['intake', 'reference', 'series', 'publication', 'methodology', 'oversight', 'governance']

describe('lib/actions/index/registry.ts', () => {
  it('every entry is an exported async function in a "use server" module', () => {
    for (const a of INDEX_ACTIONS) {
      const [modPath, fn] = a.name.split('.')
      const src = readFileSync(join(process.cwd(), 'lib/actions', `${modPath}.ts`), 'utf8')
      expect(src.startsWith("'use server'"), a.name).toBe(true)
      expect(src, a.name).toMatch(new RegExp(`export async function ${fn}\\(`))
    }
  })

  it('every permission is a verb in the static matrix', () => {
    for (const a of INDEX_ACTIONS) expect(PERMISSIONS, a.name).toContain(a.permission)
  })

  it('every "use server" export in the package is registered, and each names its audit action', () => {
    const registered = new Set(INDEX_ACTIONS.map((a) => a.name))
    for (const f of FILES) {
      const src = readFileSync(join(process.cwd(), 'lib/actions/index', `${f}.ts`), 'utf8')
      for (const m of src.matchAll(/export async function (\w+)\(/g)) expect(registered, `${f}.${m[1]}`).toContain(`index/${f}.${m[1]}`)
    }
    for (const a of INDEX_ACTIONS) expect(a.auditAction, a.name).toMatch(/^[a-z_]+(\.[a-z_]+)+$/)
  })

  it('every refusal code has a corpus rule and a sentence in en and tr', () => {
    const en = JSON.parse(readFileSync(join(process.cwd(), 'messages/en/index.json'), 'utf8')) as { refusal: Record<string, string> }
    const tr = JSON.parse(readFileSync(join(process.cwd(), 'messages/tr/index.json'), 'utf8')) as { refusal: Record<string, string> }
    for (const [code, rule] of Object.entries(INDEX_REFUSALS)) {
      expect(rule.length, code).toBeGreaterThan(0)
      expect(en.refusal[code], `en ${code}`).toBeTruthy()
      expect(tr.refusal[code], `tr ${code}`).toBeTruthy()
    }
  })
})
