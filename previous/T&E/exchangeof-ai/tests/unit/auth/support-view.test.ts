/* #31 (Round 4 · Part 2): an ended support view is told apart from being signed out.

   An impersonation that lapsed used to read as a plain sign-out. Now `impersonateUserAction`
   parks our own signed httpOnly `te_support_view` marker, and when Better Auth answers no session
   while a valid marker is in the Cookie line, `getSession` (lib/auth/session.ts) writes ONE
   `auth.impersonate.stop` row — `reason: 'expired'` after the hour, `'session_gone'` before it —
   naming the operator and the person, on the platform chain, keyed once in the idempotency store.
   A forged or foreign marker writes nothing; an ordinary signed-out visit costs nothing. The
   sign-in card's sentence is components/auth/support-view-ended.tsx.

   Better Auth's instance is the real one (lib/auth/server.ts); only its `getSession` answers null
   here. The database URLs are never dialled. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.hoisted(() => {
  const nowhere = 'postgres://nobody:nothing@127.0.0.1:1/none'
  process.env.DATABASE_URL ??= nowhere
  process.env.DATABASE_AUTH_URL ??= nowhere
  process.env.DATABASE_MIGRATOR_URL ??= nowhere
})

const h = vi.hoisted(() => ({
  cookie: '',
  audited: [] as { action: string; actorUserId: string | null; actorRole?: string | null; tenantId: string | null; resource?: string; meta?: Record<string, unknown> }[],
  kept: new Set<string>(),
}))

vi.mock('next/headers', () => ({
  headers: async () => new Headers(h.cookie ? { cookie: h.cookie } : {}),
  cookies: async () => {
    throw new Error('`cookies` was called outside a request scope.')
  },
}))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: (typeof h.audited)[number]) => {
    h.audited.push(i)
    return `audit-${h.audited.length}`
  },
  writeAuditOnce: async () => null,
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(key: string, _a: string, fn: () => Promise<T>) => {
    if (h.kept.has(key)) return { replayed: true, value: null }
    const value = await fn()
    h.kept.add(key)
    return { replayed: false, value }
  },
}))

const server = await import('@/lib/auth/server')
;(server.auth.api as unknown as { getSession: () => Promise<null> }).getSession = async () => null
const { getSession } = await import('@/lib/auth/session')
const { SystemClock } = await import('@/lib/clock')

const OPERATOR = '00000000-0000-4000-8000-0000000000ad'
const TARGET = '00000000-0000-4000-8000-0000000000c1'
const marker = (startedAtMs: number) => server.signSupportView({ operatorUserId: OPERATOR, targetUserId: TARGET, startedAtMs })

beforeEach(() => {
  h.cookie = ''
  h.audited.length = 0
  h.kept.clear()
})

describe('#31: an ended support view', () => {
  it('an ordinary signed-out visit writes nothing', async () => {
    expect(await getSession()).toBeNull()
    h.cookie = 'theme=dark'
    expect(await getSession()).toBeNull()
    expect(h.audited).toEqual([])
  })

  it('a lapsed impersonation writes ONE auth.impersonate.stop row naming the operator and the person, however many pages follow', async () => {
    const started = new SystemClock().now().getTime() - (server.IMPERSONATION_SECONDS + 60) * 1000
    h.cookie = `theme=dark; ${server.SUPPORT_VIEW_COOKIE}=${encodeURIComponent(marker(started))}`
    expect(await getSession()).toBeNull()
    expect(await getSession()).toBeNull()
    expect(await getSession()).toBeNull()
    expect(h.audited).toHaveLength(1)
    expect(h.audited[0]).toMatchObject({
      action: 'auth.impersonate.stop',
      tenantId: null,
      actorUserId: OPERATOR,
      actorRole: 'staff_impersonation',
      resource: `user:${TARGET}`,
      meta: { outcome: 'ended', reason: 'expired', operator: OPERATOR, target: TARGET },
    })
  })

  it('one that ended before its hour says so', async () => {
    h.cookie = `${server.SUPPORT_VIEW_COOKIE}=${marker(new SystemClock().now().getTime() - 5 * 60 * 1000)}`
    await getSession()
    expect(h.audited[0]?.meta).toMatchObject({ reason: 'session_gone' })
  })

  it('a forged marker is nothing', async () => {
    const real = marker(new SystemClock().now().getTime())
    const forged = real.replace(OPERATOR, '00000000-0000-4000-8000-0000000000ee')
    h.cookie = `${server.SUPPORT_VIEW_COOKIE}=${forged}`
    expect(await getSession()).toBeNull()
    h.cookie = `${server.SUPPORT_VIEW_COOKIE}=not-a-marker`
    expect(await getSession()).toBeNull()
    expect(h.audited).toEqual([])
  })
})
