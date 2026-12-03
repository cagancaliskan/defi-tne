/* Charts spec §2.2, §3.5 — the key a viewer's Technical layout is stored under: the first 16 hex
   of HMAC-SHA256(BETTER_AUTH_SECRET, 'te-chart:v1:' + userId). Stable for one person, different
   for another and under another secret, never the user id, and the exact shape
   lib/charts/layout-schema.ts `layoutKey` accepts. */
import { createHmac } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

const { viewerKey, VIEWER_KEY } = await import('@/lib/charts/viewer-key')
const { layoutKey } = await import('@/lib/charts/layout-schema')

const A = 'a'.repeat(64)
const B = 'b'.repeat(64)
const USER = '3f1c2a52-9f0e-4b44-9a86-5d1c7f3d2e10'

describe('viewerKey', () => {
  it('is the first 16 hex of HMAC-SHA256(secret, "te-chart:v1:" + userId)', () => {
    expect(viewerKey(USER, A)).toBe(createHmac('sha256', A).update(`te-chart:v1:${USER}`).digest('hex').slice(0, 16))
  })

  it('is 16 lowercase hex characters, and layoutKey accepts it', () => {
    const k = viewerKey(USER, A)
    expect(k).toMatch(VIEWER_KEY)
    expect(k).toMatch(/^[0-9a-f]{16}$/)
    expect(layoutKey(k, 'TE.openai_gc.us-east.D2.6-12')).toBe(`te-chart:v1:${k}:TE.openai_gc.us-east.D2.6-12`)
  })

  it('is stable for one person and one secret', () => {
    expect(viewerKey(USER, A)).toBe(viewerKey(USER, A))
  })

  it('differs by person and by secret, and never contains the user id', () => {
    expect(viewerKey(USER, A)).not.toBe(viewerKey('another-user', A))
    expect(viewerKey(USER, A)).not.toBe(viewerKey(USER, B))
    expect(viewerKey(USER, A)).not.toContain(USER.slice(0, 8))
  })

  it('uses the auth secret by default (a per-process one under test) and refuses no user', () => {
    expect(viewerKey(USER)).toMatch(VIEWER_KEY)
    expect(viewerKey(USER)).toBe(viewerKey(USER))
    expect(() => viewerKey('')).toThrow(/no user id/)
  })
})
