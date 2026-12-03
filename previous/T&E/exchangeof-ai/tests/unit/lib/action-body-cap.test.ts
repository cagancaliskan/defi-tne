/* SECURITY-R1 SEC-061 (fix round, verifier 3 #7): the proxy refuses a signed-out Server Action
   post over 2 MB (or with no declared length); a server-signed session cookie lifts the cap to
   Next's own 26 MB. A cookie merely named like the session cookie lifts nothing. */
import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'

import { hasSignedSessionCookie, isSignedByServer, oversizedSignedOutAction, SIGNED_OUT_ACTION_BODY_LIMIT } from '@/lib/http/action-body-cap'

const SECRET = 'a'.repeat(64)
const signed = (token: string, secret = SECRET) => encodeURIComponent(`${token}.${createHmac('sha256', secret).update(token).digest('base64')}`)
const req = (h: Record<string, string>, method = 'POST') => ({ method, headers: new Headers(h) })
const BIG = String(SIGNED_OUT_ACTION_BODY_LIMIT + 1)

describe('the signed-out Server Action body cap', () => {
  it('lets a small action post through, signed in or not', () => {
    expect(oversizedSignedOutAction(req({ 'next-action': 'x', 'content-length': '1024' }), SECRET)).toBeNull()
  })

  it('refuses a big or undeclared signed-out action post with 413', () => {
    expect(oversizedSignedOutAction(req({ 'next-action': 'x', 'content-length': BIG }), SECRET)?.status).toBe(413)
    expect(oversizedSignedOutAction(req({ 'next-action': 'x' }), SECRET)?.status).toBe(413)
    expect(oversizedSignedOutAction(req({ 'next-action': 'x', 'content-length': '1e9' }), SECRET)?.status).toBe(413)
  })

  it('lets a big post through with a server-signed session cookie, either cookie name', () => {
    for (const name of ['better-auth.session_token', '__Secure-better-auth.session_token']) {
      expect(oversizedSignedOutAction(req({ 'next-action': 'x', 'content-length': BIG, cookie: `a=b; ${name}=${signed('tok123')}` }), SECRET)).toBeNull()
    }
  })

  it('a cookie named like the session cookie but not signed by this server lifts nothing', () => {
    for (const value of ['x', 'tok.notasignature', signed('tok123', 'b'.repeat(64)), `${signed('tok123')}A`]) {
      expect(oversizedSignedOutAction(req({ 'next-action': 'x', 'content-length': BIG, cookie: `better-auth.session_token=${value}` }), SECRET)?.status).toBe(413)
    }
    expect(hasSignedSessionCookie(null, SECRET)).toBe(false)
    expect(isSignedByServer('%E0%A4%A', SECRET)).toBe(false)
  })

  it('ignores everything that is not a Server Action post', () => {
    expect(oversizedSignedOutAction(req({ 'content-length': BIG }), SECRET)).toBeNull()
    expect(oversizedSignedOutAction(req({ 'next-action': 'x', 'content-length': BIG }, 'GET'), SECRET)).toBeNull()
  })
})
