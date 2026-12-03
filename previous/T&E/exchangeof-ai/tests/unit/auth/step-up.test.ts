/* SECURITY-R1 SEC-011: step-up — the password (and code) confirmed in the last ten minutes,
   by the WALL clock, and never for an impersonated session. lib/auth/step-up.ts.

   lib/auth/session is replaced: the real one loads Better Auth and the database client.
   `NotPermitted` is declared here the way lib/auth/session.ts declares it — step-up builds its
   `StepUpRequired` on top of whichever one the module sees. */
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/auth/session', () => {
  class NotPermitted extends Error {
    readonly code: string
    constructor(code: string) {
      super(code)
      this.name = 'NotPermitted'
      this.code = code
    }
  }
  return { NotPermitted }
})

const { FixedClock } = await import('@/lib/clock')
const { NotPermitted } = await import('@/lib/auth/session')
const { STEP_UP_REQUIRED, STEP_UP_WINDOW_MS, isStepUpRequired, requireStepUp, safeNextPath, stepUpFresh } = await import(
  '@/lib/auth/step-up'
)

const NOW = new FixedClock('2026-09-24T12:00:00.000Z')
const own = (stepUpAt: string | null | undefined) => ({ impersonatedBy: null, stepUpAt })

describe('stepUpFresh / requireStepUp', () => {
  it('is ten minutes', () => {
    expect(STEP_UP_WINDOW_MS).toBe(600_000)
  })

  it('accepts a confirmation inside the window', () => {
    expect(stepUpFresh(own('2026-09-24T11:50:00.001Z'), NOW)).toBe(true)
    expect(stepUpFresh(own('2026-09-24T12:00:00.000Z'), NOW)).toBe(true)
    expect(() => requireStepUp(own('2026-09-24T11:55:00.000Z'), NOW)).not.toThrow()
  })

  it('refuses one older than ten minutes, a missing one, and one in the future', () => {
    expect(stepUpFresh(own('2026-09-24T11:50:00.000Z'), NOW)).toBe(false)
    expect(stepUpFresh(own(null), NOW)).toBe(false)
    expect(stepUpFresh(own(undefined), NOW)).toBe(false)
    expect(stepUpFresh({ impersonatedBy: null }, NOW)).toBe(false)
    expect(stepUpFresh(own('2026-09-24T12:00:01.000Z'), NOW)).toBe(false)
    expect(stepUpFresh(own('yesterday'), NOW)).toBe(false)
  })

  it('never counts an impersonated session as stepped up', () => {
    expect(stepUpFresh({ impersonatedBy: 'ops-admin', stepUpAt: '2026-09-24T11:59:00.000Z' }, NOW)).toBe(false)
  })

  it('throws a NotPermitted whose code is step_up_required, so every area guard refuses it', () => {
    let thrown: unknown
    try {
      requireStepUp(own('2026-09-24T11:00:00.000Z'), NOW)
    } catch (e) {
      thrown = e
    }
    expect(thrown).toBeInstanceOf(NotPermitted)
    expect((thrown as { code: string; name: string }).code).toBe(STEP_UP_REQUIRED)
    expect((thrown as { name: string }).name).toBe('StepUpRequired')
    expect(isStepUpRequired(thrown)).toBe(true)
    expect(isStepUpRequired(new NotPermitted('permission_denied'))).toBe(false)
    expect(isStepUpRequired(null)).toBe(false)
  })

})

describe('safeNextPath — where /account/confirm sends the person back', () => {
  it.each(['/en', '/tr/', '/en/settings/members', '/tr/market/payment-method?tab=new', '/en/invite/7f0c1e5a-1111-4111-8111-111111111111'])(
    'keeps the same-origin locale path %s',
    (p) => {
      expect(safeNextPath(p)).toBe(p)
    },
  )

  it.each([
    'https://evil.example/en',
    '//evil.example/en',
    '/\\evil.example',
    '/de/settings',
    'en/settings',
    '/en/../admin',
    '/en/%2e%2e/admin',
    '/en/a%2fb',
    '/en/settings#x',
    '/en//x',
    '',
    null,
    42,
    `/en/${'a'.repeat(600)}`,
  ])('refuses %j', (p) => {
    expect(safeNextPath(p)).toBeNull()
  })
})
