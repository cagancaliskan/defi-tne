/* The email confirmation link's pure half (SEC-L2; lib/queries/auth/email-verify.ts): the token's
   shape, the hash the database keeps instead of it, the one-day expiry on the business clock, and
   the link the mail carries. The database half — issue, spend, single use, expiry against a moved
   clock — is tests/actions/auth/email-verify.test.ts. */
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'

import {
  EMAIL_VERIFY_PREFIX,
  EMAIL_VERIFY_TOKEN_SHAPE,
  EMAIL_VERIFY_TTL_HOURS,
  emailVerifyExpiresAt,
  emailVerifyHash,
  emailVerifyIdentifier,
  emailVerifyLive,
  emailVerifyMailKey,
  emailVerifyUrl,
  newEmailVerifyToken,
} from '@/lib/queries/auth/email-verify'

describe('the email confirmation token', () => {
  it('is 32 random bytes as unpadded base64url — 43 URL-safe characters — and never repeats', () => {
    const seen = new Set<string>()
    for (let i = 0; i < 200; i += 1) {
      const t = newEmailVerifyToken()
      expect(t).toMatch(EMAIL_VERIFY_TOKEN_SHAPE)
      expect(Buffer.from(t, 'base64url')).toHaveLength(32)
      seen.add(t)
    }
    expect(seen.size).toBe(200)
  })

  it('is stored only as its SHA-256: the identifier holds the hash, never the token', () => {
    const t = newEmailVerifyToken()
    const hex = createHash('sha256').update(t).digest('hex')
    expect(emailVerifyHash(t)).toBe(hex)
    expect(emailVerifyIdentifier(t)).toBe(`${EMAIL_VERIFY_PREFIX}${hex}`)
    expect(emailVerifyIdentifier(t)).not.toContain(t)
    // Better Auth's own rows are another namespace.
    expect(EMAIL_VERIFY_PREFIX).not.toBe('reset-password:')
  })

  it('works for one day from the business instant it was issued, and not a millisecond longer', () => {
    expect(EMAIL_VERIFY_TTL_HOURS).toBe(24)
    const issued = '2026-09-14T09:00:00.000Z'
    const expires = emailVerifyExpiresAt(issued)
    expect(expires).toBe('2026-09-15T09:00:00.000Z')
    expect(emailVerifyLive(expires, '2026-09-15T08:59:59.999Z')).toBe(true)
    expect(emailVerifyLive(expires, expires)).toBe(false)
    expect(emailVerifyLive(expires, '2026-09-16T09:00:00.000Z')).toBe(false)
  })

  it('travels as the app’s own page in the reader’s language, keyed per link in the outbox', () => {
    const t = newEmailVerifyToken()
    expect(emailVerifyUrl('http://localhost:3000', 'tr', t)).toBe(`http://localhost:3000/tr/verify/${t}`)
    const a = emailVerifyMailKey('u1', t)
    expect(a).toMatch(/^verify_email:u1:[0-9a-f]{16}$/)
    expect(a).not.toContain(t)
    expect(emailVerifyMailKey('u1', newEmailVerifyToken())).not.toBe(a)
  })
})
