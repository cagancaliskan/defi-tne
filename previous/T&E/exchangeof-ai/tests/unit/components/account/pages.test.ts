/* The four pages SEC-L8 serves, with the session, the reads and the client forms stubbed
   (SECURITY-R1 SEC-036, SEC-011, SEC-003).

     /account/security  signed out → the sign-in sentence and nothing read; signed in → the
                        person's own reads, by their own ids; a hold and an impersonation passed
                        through. No area gate is asked (every seat, held or not, gets the page).
     /account/confirm   `next` is carried only when `safeNextPath` accepts it; the code field
                        only when two-step sign-in is on; an impersonated session gets a sentence,
                        not a form.
     /mfa               a live challenge → the code form, with "trust this browser" only when
                        offered; none → the expired sentence and the way back to sign in. It never
                        reads the session.
     /reset             ?token= → the reset form's own URL; a malformed token, ?error= or nothing
                        → the expired sentence and a new link. */
import { createElement as h, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { renderServer } from './render'

const s = vi.hoisted(() => ({
  session: null as Record<string, unknown> | null,
  reads: [] as string[],
  challenge: { pending: true, trustOffered: false },
  twoStepOn: false,
  redirects: [] as string[],
  getSessionCalls: 0,
  gateCalls: 0,
}))

const t = (ns: string) =>
  Object.assign((key: string, values?: Record<string, string>) => `${ns}.${key}${values ? JSON.stringify(values) : ''}`, { has: () => true, raw: (key: string) => `${ns}.${key}` })

vi.mock('next-intl/server', () => ({ setRequestLocale: () => {}, getTranslations: async (ns: string) => t(ns) }))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ cookie: 'better-auth.two_factor=2fa-abcdefgh12345678.sig' }) }))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
  useRouter: () => ({ replace: () => {}, refresh: () => {} }),
  redirect: ({ href }: { href: string }) => {
    s.redirects.push(href)
    throw new Error(`NEXT_REDIRECT ${href}`)
  },
}))
vi.mock('@/lib/auth/session', () => {
  class NotPermitted extends Error {
    code: string
    constructor(code: string) {
      super(code)
      this.code = code
    }
  }
  return {
    NotPermitted,
    getSession: async () => {
      s.getSessionCalls++
      return s.session
    },
  }
})
vi.mock('@/lib/auth/mfa', () => ({
  twoStepState: async () => {
    s.reads.push('twoStepState')
    return { enabled: s.twoStepOn, required: true, enforced: false, canTurnOff: false }
  },
  twoStepEnabled: async () => s.twoStepOn,
  signInChallenge: async (cookie: string | null) => {
    s.reads.push(`challenge:${cookie}`)
    return s.challenge
  },
}))
vi.mock('@/lib/queries/account/security', () => ({
  passwordChangedAt: async (id: string) => (s.reads.push(`password:${id}`), null),
  accountSessions: async (id: string, current: string) => (s.reads.push(`sessions:${id}:${current}`), []),
  recentSecurityEvents: async (id: string) => (s.reads.push(`events:${id}`), []),
  prohibitionSeats: async (id: string) => (s.reads.push(`prohibition:${id}`), []),
}))
vi.mock('@/lib/queries/auth/shell', () => ({ authedShellData: async () => ({}) }))
vi.mock('@/components/app/shell', () => ({ Shell: ({ children }: { children?: ReactNode }) => h('main', null, children) }))
vi.mock('@/components/auth/customer-gate', () => ({
  customerOnlyGate: async () => {
    s.gateCalls++
    return null
  },
  areaGate: async () => {
    s.gateCalls++
    return null
  },
}))
vi.mock('@/components/account/security-view', () => ({
  SecurityView: (p: Record<string, unknown>) =>
    h('section', { 'data-view': '', 'data-impersonating': String(p.impersonating), 'data-hold': String(p.hold), 'data-orgs': JSON.stringify(p.organisations) }),
}))
vi.mock('@/components/account/confirm-form', () => ({
  StepUpForm: (p: { next: string | null; needCode: boolean }) => h('form', { 'data-step-up': '', 'data-next': p.next ?? '', 'data-code': String(p.needCode) }),
}))
/* The page always renders the form (a right code spends the challenge and the page renders again
   in the same response, before the form has followed its landing); the form draws the page's
   expired sentence when there is no challenge. The stub does the same. */
vi.mock('@/components/account/sign-in-code', () => ({
  SignInCodeForm: (p: { pending: boolean; expired: ReactNode; trustOffered: boolean; labels: { codeHint: string } }) =>
    p.pending ? h('form', { 'data-sign-in-code': '', 'data-trust': String(p.trustOffered), 'data-hint': p.labels.codeHint }) : h('div', { 'data-sign-in-expired': '' }, p.expired),
}))

const { default: SecurityPage } = await import('@/app/[locale]/account/security/page')
const { default: ConfirmPage } = await import('@/app/[locale]/account/confirm/page')
const { default: MfaPage } = await import('@/app/[locale]/(auth)/mfa/page')
const { default: ResetLegacyPage } = await import('@/app/[locale]/(auth)/reset/page')

type PageFn = (p: never) => Promise<unknown>
async function render(page: unknown, search: Record<string, string> = {}, locale = 'en'): Promise<string> {
  const el = await (page as PageFn)({ params: Promise.resolve({ locale }), searchParams: Promise.resolve(search) } as never)
  return renderServer(el as never)
}

const SESSION = {
  sessionId: 'sess-1',
  userId: '11111111-1111-4111-8111-111111111111',
  email: 'staff-desk@te-staff.example',
  memberships: [{ organizationId: 'org-staff', organizationName: 'Exchange of AI', role: 'desk', orgType: 'te_staff' }],
  impersonatedBy: null as string | null,
  hold: null as string | null,
}

beforeEach(() => {
  s.session = null
  s.reads = []
  s.challenge = { pending: true, trustOffered: false }
  s.twoStepOn = false
  s.redirects = []
  s.getSessionCalls = 0
  s.gateCalls = 0
})

describe('/account/security', () => {
  it('signed out: the sign-in sentence, and nothing about anyone is read', async () => {
    const html = await render(SecurityPage)
    expect(html).toContain('account.shared.signedOut')
    expect(html).toContain('href="/login"')
    expect(s.reads).toEqual([])
    expect(html).not.toContain('data-view')
  })

  it('signed in, held at the trading prohibition: the page, the own reads, no area gate', async () => {
    s.session = { ...SESSION, hold: 'trading_prohibition' }
    const html = await render(SecurityPage)
    expect(html).toContain('<h1>account.security.title</h1>')
    expect(html).toContain('data-hold="trading_prohibition"')
    expect(html).toContain('data-impersonating="false"')
    expect(s.reads.sort()).toEqual([
      `events:${SESSION.userId}`,
      `password:${SESSION.userId}`,
      `prohibition:${SESSION.userId}`,
      `sessions:${SESSION.userId}:sess-1`,
      'twoStepState',
    ])
    expect(s.gateCalls).toBe(0)
  })

  it('passes an impersonation through, so the view offers nothing', async () => {
    s.session = { ...SESSION, impersonatedBy: '99999999-9999-4999-8999-999999999999' }
    expect(await render(SecurityPage)).toContain('data-impersonating="true"')
  })
})

describe('/account/confirm', () => {
  beforeEach(() => {
    s.session = { ...SESSION }
  })

  it('carries a same-origin locale path as next', async () => {
    const html = await render(ConfirmPage, { next: '/en/settings/members' })
    expect(html).toContain('data-next="/en/settings/members"')
    expect(html).toContain('<h1>account.confirm.title</h1>')
  })

  it.each([['//evil.example/en'], ['https://evil.example/en'], ['/en/../admin'], ['/de/settings'], ['/en/%2e%2e/x'], ['javascript:alert(1)']])('drops next=%s', async (next) => {
    expect(await render(ConfirmPage, { next })).toContain('data-next=""')
  })

  it('asks for the code only when two-step sign-in is on', async () => {
    expect(await render(ConfirmPage)).toContain('data-code="false"')
    s.twoStepOn = true
    expect(await render(ConfirmPage)).toContain('data-code="true"')
  })

  it('an impersonated session gets a sentence, not a form', async () => {
    s.session = { ...SESSION, impersonatedBy: '99999999-9999-4999-8999-999999999999' }
    const html = await render(ConfirmPage)
    expect(html).toContain('account.confirm.impersonating')
    expect(html).not.toContain('data-step-up')
  })

  it('signed out: the sign-in sentence', async () => {
    s.session = null
    expect(await render(ConfirmPage)).toContain('account.shared.signedOut')
  })
})

describe('/mfa, the sign-in code step', () => {
  it('a live challenge draws the code form, with the instruction as its hint', async () => {
    const html = await render(MfaPage)
    expect(html).toContain('data-sign-in-code')
    expect(html).toContain('data-trust="false"')
    expect(html).toContain('data-hint="auth.mfa.totpBody"')
    // Two-step sign-in is required and built: the card says nothing about what is not (W4-L3, A4 §1.3).
    expect(html).not.toContain('auth.mfa.ssoBody')
    expect(html, 'the other door is the header’s "Sign in"').toContain('data-signed-out-doors')
    expect(s.reads).toEqual(['challenge:better-auth.two_factor=2fa-abcdefgh12345678.sig'])
    expect(s.getSessionCalls, 'a sign-in page never reads the session').toBe(0)
  })

  it('offers "trust this browser" only when the challenge says so', async () => {
    s.challenge = { pending: true, trustOffered: true }
    expect(await render(MfaPage)).toContain('data-trust="true"')
  })

  it('no challenge: the expired sentence and the way back to sign in', async () => {
    s.challenge = { pending: false, trustOffered: false }
    const html = await render(MfaPage)
    expect(html).not.toContain('data-sign-in-code')
    expect(html).toContain('data-sign-in-expired')
    expect(html).toContain('account.signInCode.expired')
    expect(html).toContain('href="/login"')
  })
})

describe('/reset, the old-link safety net', () => {
  it('?token= goes to the reset form at /reset/<token>', async () => {
    await expect(render(ResetLegacyPage, { token: 'AbCdEf0123456789_-xyz' })).rejects.toThrow('NEXT_REDIRECT')
    expect(s.redirects).toEqual(['/reset/AbCdEf0123456789_-xyz'])
  })

  it.each([[{ token: '../../admin' }], [{ token: '<script>' }], [{ error: 'INVALID_TOKEN' }], [{}]])('%o → the expired sentence and a new link', async (search) => {
    const html = await render(ResetLegacyPage, search as Record<string, string>)
    expect(s.redirects).toEqual([])
    expect(html).toContain('auth.reset.expired')
    expect(html).toContain('href="/forgot"')
  })
})
