/* The Register's action register, refusal catalogue and copy, asserted as data (COMMON.md
   §9: every action → permission → audit action). The perimeter sweep (P6) reads the same
   registry; this file fails first, on the package's own save.

   Server Actions are found by reading the source rather than importing it: a `"use server"`
   module opens the database pool at import, and the claim under test is about the files. */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { PERMISSIONS, PERMS, type Role } from '@/lib/auth/roles'
import { REGISTER_ACTIONS, REGISTER_AUDIT_ACTIONS } from '@/lib/actions/register/registry'
import { REGISTER_REFUSALS, isRegisterRefusalCode, registerRefusalRule } from '@/components/register/refusals'

const ROOT = join(__dirname, '..', '..', '..')
const DIR = join(ROOT, 'lib', 'actions', 'register')

/** True when the first statement of the file (after comments) is the "use server" directive. */
function isServerModule(src: string): boolean {
  const body = src.replace(/^\s*(\/\*[\s\S]*?\*\/\s*|\/\/[^\n]*\n\s*)*/, '')
  return /^['"]use server['"]/.test(body)
}

const serverActions: string[] = []
for (const f of readdirSync(DIR).filter((x) => x.endsWith('.ts'))) {
  const src = readFileSync(join(DIR, f), 'utf8')
  if (!isServerModule(src)) continue
  for (const m of src.matchAll(/export async function (\w+)\s*\(/g)) serverActions.push(`register/${f.replace(/\.ts$/, '')}.${m[1]}`)
}

const CUSTOMER_ROLES: Role[] = ['owner', 'admin', 'finops', 'finance', 'engineer', 'viewer', 'signing_officer', 'buyer_officer', 'trader']
const NON_CUSTOMER_ROLES = (Object.keys(PERMS) as Role[]).filter((r) => !CUSTOMER_ROLES.includes(r))

describe('register action registry', () => {
  it('finds the Server Actions on disk (the scan itself works)', () => {
    expect(serverActions.length).toBeGreaterThanOrEqual(10)
    expect(serverActions).toContain('register/sources.connectSourceAction')
  })

  it('every exported Server Action is registered, and every registry row exists on disk', () => {
    const registered = REGISTER_ACTIONS.map((a) => a.name).sort()
    expect(registered).toEqual([...serverActions].sort())
  })

  it('every action asserts a permission from the closed catalogue that some customer role holds', () => {
    for (const a of REGISTER_ACTIONS) {
      expect(a.permission, a.name).not.toBeNull()
      expect((PERMISSIONS as readonly string[]).includes(a.permission as string), a.name).toBe(true)
      expect(CUSTOMER_ROLES.some((r) => PERMS[r].includes(a.permission as never)), `${a.name} → ${a.permission}`).toBe(true)
    }
  })

  it('verify is a different seat from entry: the roles that write terms cannot verify them (16 §4.4)', () => {
    const writers = CUSTOMER_ROLES.filter((r) => PERMS[r].includes('register.commitment.write'))
    const verifiers = CUSTOMER_ROLES.filter((r) => PERMS[r].includes('register.commitment.verify'))
    expect(verifiers.length).toBeGreaterThan(0)
    for (const v of verifiers) expect(writers).not.toContain(v)
  })

  it('no staff, provider, index or regulator role holds a Register mutation', () => {
    const mutations = new Set(REGISTER_ACTIONS.map((a) => a.permission).filter((p) => p !== 'register.read'))
    for (const role of NON_CUSTOMER_ROLES) {
      for (const p of PERMS[role]) expect(mutations.has(p as never), `${role} → ${p}`).toBe(false)
    }
  })

  it('every audit action is dotted, namespaced to the area, and listed', () => {
    for (const a of REGISTER_ACTIONS) {
      expect(a.auditAction).toMatch(/^(register|settings)\.[a-z_]+(\.[a-z_]+)*$/)
      expect((REGISTER_AUDIT_ACTIONS as readonly string[]).includes(a.auditAction), a.auditAction).toBe(true)
    }
  })
})

describe('the Register refusal catalogue', () => {
  it('every code carries a corpus rule, and the rule is not translated copy', () => {
    for (const code of Object.keys(REGISTER_REFUSALS)) {
      expect(isRegisterRefusalCode(code)).toBe(true)
      expect(registerRefusalRule(code as keyof typeof REGISTER_REFUSALS)).toMatch(/§|Invariant|integrity/)
    }
    expect(isRegisterRefusalCode('not_a_code')).toBe(false)
  })

  it('every code has a sentence in both locales, and the two locales carry the same keys', () => {
    const en = JSON.parse(readFileSync(join(ROOT, 'messages', 'en', 'register.json'), 'utf8')) as Record<string, Record<string, unknown>>
    const tr = JSON.parse(readFileSync(join(ROOT, 'messages', 'tr', 'register.json'), 'utf8')) as Record<string, Record<string, unknown>>
    for (const code of Object.keys(REGISTER_REFUSALS)) {
      expect(en.refusals?.[code], `en.refusals.${code}`).toBeTruthy()
      expect(tr.refusals?.[code], `tr.refusals.${code}`).toBeTruthy()
    }
    const keys = (o: unknown, p = ''): string[] =>
      o && typeof o === 'object' && !Array.isArray(o) ? Object.entries(o).flatMap(([k, v]) => keys(v, p ? `${p}.${k}` : k)) : [p]
    expect(keys(tr).sort()).toEqual(keys(en).sort())
  })
})
