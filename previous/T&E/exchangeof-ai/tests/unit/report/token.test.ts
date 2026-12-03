/* The signed report link (16 §10.8): 32 bytes, stored hashed with a pepper, constant-time
   comparison, 14-day expiry against the business clock, revocation, rate limit first. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  REPORT_LINK_DAYS,
  REPORT_TOKEN_BYTES,
  hashReportToken,
  hashesMatch,
  isExpired,
  isWellFormedToken,
  newReportToken,
  seedReportToken,
  statusOf,
  verifyLink,
  type LinkRow,
} from '@/lib/report/token'

const GENERATED = '2026-09-14T09:00:00.000Z'
const EXPIRES = '2026-09-28T09:00:00.000Z'

describe('report link token', () => {
  const saved = process.env.REPORT_TOKEN_PEPPER
  beforeEach(() => {
    process.env.REPORT_TOKEN_PEPPER = 'test-pepper'
  })
  afterEach(() => {
    process.env.REPORT_TOKEN_PEPPER = saved
  })

  const token = newReportToken()
  const row = (over: Partial<LinkRow> = {}): LinkRow => ({ id: 'r1', tenantId: 't1', urlTokenSha256: hashReportToken(token), expiresAt: EXPIRES, revokedAt: null, ...over })

  it('is 32 random bytes, base64url, and two tokens differ', () => {
    expect(REPORT_TOKEN_BYTES).toBe(32)
    expect(Buffer.from(token, 'base64url')).toHaveLength(32)
    expect(isWellFormedToken(token)).toBe(true)
    expect(newReportToken()).not.toBe(token)
  })

  it('stores only a peppered sha256: the pepper changes the hash, the token never appears in it', () => {
    const h = hashReportToken(token)
    expect(h).toMatch(/^[0-9a-f]{64}$/)
    expect(h).not.toContain(token)
    expect(hashReportToken(token, 'other-pepper')).not.toBe(h)
  })

  it('valid token, before expiry, not revoked ⇒ ok (200)', () => {
    const v = verifyLink({ row: row(), token, nowIso: '2026-09-27T09:00:00.000Z', allowed: true })
    expect(v).toBe('ok')
    expect(statusOf(v)).toBe(200)
  })

  it('expires at exactly 14 days (the instant, not a millisecond after)', () => {
    expect(REPORT_LINK_DAYS).toBe(14)
    expect(isExpired(EXPIRES, '2026-09-28T08:59:59.999Z')).toBe(false)
    expect(isExpired(EXPIRES, EXPIRES)).toBe(true)
    expect(verifyLink({ row: row(), token, nowIso: '2026-09-29T09:00:00.000Z', allowed: true })).toBe('expired')
    expect(statusOf('expired')).toBe(404)
  })

  it('clock advance of 15 days ⇒ expired ⇒ 404', () => {
    expect(verifyLink({ row: row(), token, nowIso: '2026-09-29T09:00:00.000Z', allowed: true })).toBe('expired')
    void GENERATED
  })

  it('revoked ⇒ 404 even with the right token and inside the window', () => {
    const v = verifyLink({ row: row({ revokedAt: '2026-09-15T09:00:00.000Z' }), token, nowIso: '2026-09-16T09:00:00.000Z', allowed: true })
    expect(v).toBe('revoked')
    expect(statusOf(v)).toBe(404)
  })

  it('wrong, malformed or missing token ⇒ 404; the same verdict as an unknown id to the caller', () => {
    expect(verifyLink({ row: row(), token: newReportToken(), nowIso: GENERATED, allowed: true })).toBe('wrong_token')
    expect(verifyLink({ row: row(), token: 'short', nowIso: GENERATED, allowed: true })).toBe('wrong_token')
    expect(verifyLink({ row: row(), token: null, nowIso: GENERATED, allowed: true })).toBe('wrong_token')
    expect(verifyLink({ row: null, token, nowIso: GENERATED, allowed: true })).toBe('not_found')
    expect(statusOf('wrong_token')).toBe(statusOf('not_found'))
  })

  it('a revoked link with a WRONG token reads as a wrong token (revocation is not disclosed)', () => {
    expect(verifyLink({ row: row({ revokedAt: GENERATED }), token: newReportToken(), nowIso: GENERATED, allowed: true })).toBe('wrong_token')
  })

  it('rate limit is checked first ⇒ 429, whatever the token', () => {
    expect(verifyLink({ row: row(), token, nowIso: GENERATED, allowed: false })).toBe('rate_limited')
    expect(statusOf('rate_limited')).toBe(429)
  })

  it('a null or malformed stored hash never matches', () => {
    expect(hashesMatch(null, hashReportToken(token))).toBe(false)
    expect(hashesMatch('abc', hashReportToken(token))).toBe(false)
    expect(verifyLink({ row: row({ urlTokenSha256: null }), token, nowIso: GENERATED, allowed: true })).toBe('wrong_token')
  })

  it('seed tokens are deterministic per row, well formed, and different per row', () => {
    expect(seedReportToken('a', '1')).toBe(seedReportToken('a', '1'))
    expect(seedReportToken('a', '1')).not.toBe(seedReportToken('b', '1'))
    expect(isWellFormedToken(seedReportToken('a', '1'))).toBe(true)
  })
})
