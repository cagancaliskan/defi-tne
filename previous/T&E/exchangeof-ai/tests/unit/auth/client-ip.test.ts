/* SECURITY-R1 SEC-013 / SEC-037: the client's address is read one way everywhere
   (lib/auth/client-ip.ts) — never the leftmost X-Forwarded-For hop, always canonical, and the
   audit chain keeps it coarsened. The Postgres half (the canonical string is exactly what
   `host(value::inet)` prints) is tests/db/session-security.test.ts. */
import { describe, expect, it } from 'vitest'

import { canonicalIp, clientIp, coarsenIp, trustedProxies } from '@/lib/auth/client-ip'

function h(values: Record<string, string>): { get(name: string): string | null } {
  const lower = Object.fromEntries(Object.entries(values).map(([k, v]) => [k.toLowerCase(), v]))
  return { get: (name: string) => lower[name.toLowerCase()] ?? null }
}

const SELF_HOSTED = {} as const

describe('clientIp — self-hosted (no Vercel)', () => {
  it('answers null for no header, an empty one, or a value that is not an address', () => {
    expect(clientIp(null, SELF_HOSTED)).toBeNull()
    expect(clientIp(h({}), SELF_HOSTED)).toBeNull()
    expect(clientIp(h({ 'x-forwarded-for': '' }), SELF_HOSTED)).toBeNull()
    expect(clientIp(h({ 'x-forwarded-for': 'x' }), SELF_HOSTED)).toBeNull()
    expect(clientIp(h({ 'x-forwarded-for': '203.0.113.7/24' }), SELF_HOSTED)).toBeNull()
  })

  it('takes the RIGHTMOST hop, never the one the client wrote on the left', () => {
    expect(clientIp(h({ 'x-forwarded-for': '6.6.6.6, 203.0.113.9' }), SELF_HOSTED)).toBe('203.0.113.9')
  })

  it('stops at a hop that is not an address instead of trusting what sits left of it', () => {
    expect(clientIp(h({ 'x-forwarded-for': '1.1.1.1, x' }), SELF_HOSTED)).toBeNull()
  })

  it('skips the trusted proxies, right to left', () => {
    const env = { TRUSTED_PROXIES: '10.0.0.0/8, 192.0.2.10' }
    expect(clientIp(h({ 'x-forwarded-for': '6.6.6.6, 203.0.113.9, 10.1.2.3, 192.0.2.10' }), env)).toBe('203.0.113.9')
    // Every hop a trusted proxy: the caller is internal, and the leftmost is inside a trusted range.
    expect(clientIp(h({ 'x-forwarded-for': '10.0.0.5, 10.0.0.1' }), env)).toBe('10.0.0.5')
  })

  it('ignores x-real-ip and x-vercel-forwarded-for when not on Vercel (a client can send either)', () => {
    expect(clientIp(h({ 'x-real-ip': '198.51.100.1', 'x-vercel-forwarded-for': '198.51.100.2' }), SELF_HOSTED)).toBeNull()
  })

  it('returns the canonical form', () => {
    expect(clientIp(h({ 'x-forwarded-for': '2001:DB8:0:0::1' }), SELF_HOSTED)).toBe('2001:db8::1')
    expect(clientIp(h({ 'x-forwarded-for': '::ffff:127.0.0.1' }), SELF_HOSTED)).toBe('127.0.0.1')
  })
})

describe('clientIp — on Vercel', () => {
  const VERCEL = { VERCEL: '1' }
  it('reads the platform header, then x-real-ip, and never X-Forwarded-For', () => {
    expect(clientIp(h({ 'x-vercel-forwarded-for': '198.51.100.2', 'x-forwarded-for': '6.6.6.6' }), VERCEL)).toBe('198.51.100.2')
    expect(clientIp(h({ 'x-real-ip': '198.51.100.1', 'x-forwarded-for': '6.6.6.6' }), VERCEL)).toBe('198.51.100.1')
    expect(clientIp(h({ 'x-forwarded-for': '6.6.6.6' }), VERCEL)).toBeNull()
    expect(clientIp(h({ 'x-vercel-forwarded-for': 'x' }), VERCEL)).toBeNull()
  })
})

describe('canonicalIp', () => {
  it.each([
    ['1.2.3.4', '1.2.3.4'],
    [' 1.2.3.4 ', '1.2.3.4'],
    ['2001:DB8:0:0::1', '2001:db8::1'],
    ['2001:db8:0:0:1:0:0:1', '2001:db8::1:0:0:1'],
    ['2001:db8:0:1:1:1:1:1', '2001:db8:0:1:1:1:1:1'],
    ['::1', '::1'],
    ['::', '::'],
    ['::ffff:1.2.3.4', '1.2.3.4'],
    ['::ffff:102:304', '1.2.3.4'],
    ['::1.2.3.4', '1.2.3.4'],
  ])('%s → %s', (input, expected) => {
    expect(canonicalIp(input)).toBe(expected)
  })

  it.each(['', 'x', '1.2.3', '01.2.3.4', '1.2.3.4/24', 'fe80::1%eth0', '2001:db8::1::1', 'a'.repeat(80)])('refuses %j', (input) => {
    expect(canonicalIp(input)).toBeNull()
  })
})

describe('coarsenIp (SEC-037: IPv4 /24, IPv6 /48)', () => {
  it('keeps the network and drops the host', () => {
    expect(coarsenIp('203.0.113.77')).toBe('203.0.113.0')
    expect(coarsenIp('2001:db8:1234:5678::1')).toBe('2001:db8:1234::')
    expect(coarsenIp('::ffff:198.51.100.9')).toBe('198.51.100.0')
    expect(coarsenIp('not an address')).toBeNull()
  })
})

describe('trustedProxies', () => {
  it('ignores an entry that is neither an address nor a CIDR rather than trusting it', () => {
    const list = trustedProxies('nonsense, 10.0.0.0/33, 10.0.0.0/x, 192.0.2.0/24')
    expect(list.check('192.0.2.9', 'ipv4')).toBe(true)
    expect(list.check('10.0.0.1', 'ipv4')).toBe(false)
  })
})
