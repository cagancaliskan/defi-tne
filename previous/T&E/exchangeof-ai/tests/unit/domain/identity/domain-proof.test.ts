/* domain/identity/domain-proof.ts and components/auth/domain-proof.ts — the one domain-proof
   scheme (SECURITY-R1 SEC-040, SEC-048; crypto C15): bound to the entry, the domain and a
   14-day window; keyed by a sub-key derived from the auth secret, never the secret itself. */
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'

import { domainChallenge } from '@/components/auth/domain-proof'
import {
  DOMAIN_PROOF_PREFIX,
  domainProofHost,
  domainProofKey,
  domainProofRecord,
  domainProofWindow,
} from '@/domain/identity/domain-proof'

const SECRET = 's'.repeat(40)
const KEY = domainProofKey(SECRET)
const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'

describe('the value', () => {
  const rec = (entryId: string, domain: string, issuedOn: string) => domainProofRecord({ entryId, domain, issuedOn }, KEY)

  it('is bound to the entry, the domain and the issue date', () => {
    const base = rec(A, 'cartwright.example', '2026-09-11')
    expect(base).toMatch(new RegExp(`^${DOMAIN_PROOF_PREFIX}[0-9a-f]{32}$`))
    expect(rec(B, 'cartwright.example', '2026-09-11')).not.toBe(base)
    expect(rec(A, 'other.example', '2026-09-11')).not.toBe(base)
    expect(rec(A, 'cartwright.example', '2026-09-25')).not.toBe(base)
  })

  it('reads the domain case- and dot-insensitively', () => {
    expect(rec(A, 'Cartwright.Example.', '2026-09-11')).toBe(rec(A, 'cartwright.example', '2026-09-11'))
    expect(domainProofHost('Cartwright.Example')).toBe('_exchangeofai.cartwright.example')
  })

  it('is keyed by a derived sub-key, not the auth secret, and is not the old sha256(domain|secret)', () => {
    expect(KEY.toString('hex')).not.toBe(Buffer.from(SECRET).toString('hex'))
    expect(KEY).toHaveLength(32)
    const old = createHash('sha256').update(`cartwright.example|${SECRET}`).digest('hex').slice(0, 32)
    expect(rec(A, 'cartwright.example', '2026-09-11')).not.toBe(`${DOMAIN_PROOF_PREFIX}${old}`)
    expect(domainProofRecord({ entryId: A, domain: 'cartwright.example', issuedOn: '2026-09-11' }, domainProofKey('t'.repeat(40)))).not.toBe(
      rec(A, 'cartwright.example', '2026-09-11'),
    )
  })
})

describe('the 14-day window', () => {
  it('starts on the filing day and rolls every fourteen days', () => {
    expect(domainProofWindow('2026-09-11', '2026-09-11')).toEqual({ issuedOn: '2026-09-11', expiresOn: '2026-09-25' })
    expect(domainProofWindow('2026-09-11', '2026-09-24')).toEqual({ issuedOn: '2026-09-11', expiresOn: '2026-09-25' })
    expect(domainProofWindow('2026-09-11', '2026-09-25')).toEqual({ issuedOn: '2026-09-25', expiresOn: '2026-10-09' })
  })

  it('treats a clock set before the filing day as the first window', () => {
    expect(domainProofWindow('2026-09-11', '2026-09-01').issuedOn).toBe('2026-09-11')
  })
})

describe('components/auth/domain-proof.ts', () => {
  it('gives the page and the action the same value for one entry, and another entry another value', () => {
    const at = { domain: 'cartwright.example', requestedAt: '2026-09-11T09:00:00.000Z', now: '2026-09-14T09:00:00.000Z' }
    const a = domainChallenge({ entryId: A, ...at })
    expect(domainChallenge({ entryId: A, ...at })).toEqual(a)
    expect(domainChallenge({ entryId: B, ...at }).value).not.toBe(a.value)
    expect(a).toMatchObject({ host: '_exchangeofai.cartwright.example', issuedOn: '2026-09-11', expiresOn: '2026-09-25' })
    expect(a.value.startsWith(DOMAIN_PROOF_PREFIX)).toBe(true)
  })

  it('changes value when the window rolls', () => {
    const at = { entryId: A, domain: 'cartwright.example', requestedAt: '2026-09-11T09:00:00.000Z' }
    expect(domainChallenge({ ...at, now: '2026-09-26T00:00:00.000Z' }).value).not.toBe(domainChallenge({ ...at, now: '2026-09-12T00:00:00.000Z' }).value)
  })
})
