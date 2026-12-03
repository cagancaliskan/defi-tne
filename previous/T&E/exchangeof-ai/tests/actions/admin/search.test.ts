/* The support search, sealed in the URL and hashed in the chain (SECURITY-R2 SEC2-020, SEC2-019;
   founder question 7's default). lib/actions/admin/search.ts:

     · `sealSearch` / `openSearch` — AES-256-GCM under an HKDF sub-key of the auth secret; the
       operator and the view are bound in (associated data); thirty minutes by the wall clock; a
       tampered, foreign, other-view, expired or malformed token opens to null (the page says
       `search_expired`); the token never carries the query in the clear;
     · `searchAuditFacts` — a keyed hash of the normalised query, its length and its shape, and
       never the text: the same search hashes the same, another does not;
     · the module is a helper, never a Server Action: an `openSearch` a browser could call would
       be a decryption oracle.

   Pure TypeScript: no database, no session. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => {
    throw new Error('tests/actions: no database in this suite')
  },
  authSql: () => {
    throw new Error('tests/actions: no database in this suite')
  },
  migratorSql: () => {
    throw new Error('tests/actions: no database in this suite')
  },
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))

const { FixedClock } = await import('@/lib/clock')
const { SEARCH_TTL_MS, openSearch, sealSearch, searchAuditFacts, searchShape } = await import('@/lib/actions/admin/search')

const OPS = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const T0 = '2026-09-26T10:00:00.000Z'
const at = (ms: number) => new FixedClock(new Date(Date.parse(T0) + ms).toISOString())
const people = { actor: OPS, scope: 'people' as const }

describe('sealSearch / openSearch', () => {
  it('opens for the operator and the view it was sealed for, inside thirty minutes', () => {
    const token = sealSearch('dana kaya', people, at(0))
    expect(openSearch(token, people, at(0))).toBe('dana kaya')
    expect(openSearch(token, people, at(SEARCH_TTL_MS - 1))).toBe('dana kaya')
    expect(SEARCH_TTL_MS).toBe(30 * 60 * 1000)
  })

  it('is null once thirty minutes have passed', () => {
    const token = sealSearch('dana kaya', people, at(0))
    expect(openSearch(token, people, at(SEARCH_TTL_MS))).toBeNull()
  })

  it('is null for another operator, and for the other view', () => {
    const token = sealSearch('dana kaya', people, at(0))
    expect(openSearch(token, { actor: OTHER, scope: 'people' }, at(0))).toBeNull()
    expect(openSearch(token, { actor: OPS, scope: 'orgs' }, at(0))).toBeNull()
  })

  it('carries no query in the clear, and two seals of one query differ (a fresh nonce each)', () => {
    const a = sealSearch('dana.kaya@northwind.example', people, at(0))
    const b = sealSearch('dana.kaya@northwind.example', people, at(0))
    expect(a).not.toBe(b)
    expect(a).toMatch(/^v1\.[A-Za-z0-9_-]+$/)
    expect(Buffer.from(a.slice(3), 'base64url').toString('latin1')).not.toMatch(/dana|northwind/i)
    expect(a).not.toMatch(/[?&=/+]/)
  })

  it('a tampered, truncated, foreign or malformed token opens to null — never throws', () => {
    const token = sealSearch('dana kaya', people, at(0))
    const body = Buffer.from(token.slice(3), 'base64url')
    body[body.length - 1] ^= 1
    expect(openSearch(`v1.${body.toString('base64url')}`, people, at(0))).toBeNull()
    expect(openSearch(token.slice(0, 20), people, at(0))).toBeNull()
    for (const bad of [undefined, null, 42, '', 'v1.', 'v2.abc', 'v1.$$$', `v1.${'A'.repeat(2000)}`, ['v1.x']]) {
      expect(openSearch(bad, people, at(0)), JSON.stringify(bad)).toBeNull()
    }
  })
})

describe('searchAuditFacts — the chain keeps a keyed hash, never the text', () => {
  it('hashes the normalised query: the same search the same, another differently', () => {
    const a = searchAuditFacts('  Dana Kaya ')
    expect(a).toEqual({ queryHash: expect.stringMatching(/^[0-9a-f]{32}$/), queryLength: 9, queryShape: 'text' })
    expect(searchAuditFacts('dana kaya').queryHash).toBe(a.queryHash)
    expect(searchAuditFacts('dana kayo').queryHash).not.toBe(a.queryHash)
    expect(JSON.stringify(a)).not.toMatch(/dana/i)
  })

  it('is keyed: not the plain sha256 of the query', async () => {
    const { createHash } = await import('node:crypto')
    expect(createHash('sha256').update('dana kaya').digest('hex').startsWith(searchAuditFacts('dana kaya').queryHash)).toBe(false)
  })

  it('names the shape: an address, digits, or text', () => {
    expect(searchShape('dana@northwind.example')).toBe('email')
    expect(searchShape('0123-4567')).toBe('digits')
    expect(searchShape('+90 212 000')).toBe('digits')
    expect(searchShape('Northwind 2')).toBe('text')
  })
})

describe('a helper, never a Server Action', () => {
  it('the module is not "use server"', () => {
    const src = readFileSync(join(process.cwd(), 'lib/actions/admin/search.ts'), 'utf8')
    expect(src).not.toMatch(/^\s*['"]use server['"]/m)
  })
})
