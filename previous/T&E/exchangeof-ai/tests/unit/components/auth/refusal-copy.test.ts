/* The auth catalogue after SECURITY-R1, and what a refusal says and offers by default (W1-L3,
   25 Sep 2026). components/auth/{refusals,refusal-copy}.ts.

     1. Every code the security round's server lanes answer with — the hand-off list — is in
        AUTH_REFUSALS with a rule a reader can use (`<citation> — <sentence>`).
     2. Every default sentence and every remedy label resolves in BOTH locales, with no digit
        (lint:copy's JSON rule) — the banner builds these keys at run time, where
        tests/perimeter/inv-24-message-keys.test.ts cannot see them.
     3. Every `next` the step-up and sign-in links build for this lane's pages is one that
        lib/auth/step-up.ts `safeNextPath` accepts, and comes back as the page it left from —
        the client cannot import `safeNextPath`, so this is where the two are held together.

   lib/auth/session is replaced the way tests/unit/auth/step-up.test.ts replaces it: the real one
   loads Better Auth and the database client. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/auth/session', () => {
  class NotPermitted extends Error {
    readonly code: string
    constructor(code: string) {
      super(code)
      this.code = code
    }
  }
  return { NotPermitted }
})

const { AUTH_REFUSALS, anyAuthRule } = await import('@/components/auth/refusals')
const copy = await import('@/components/auth/refusal-copy')
const { safeNextPath } = await import('@/lib/auth/step-up')
const { routes } = await import('@/lib/routes')

type Tree = { [k: string]: string | Tree }
const load = (locale: string, ns: string): Tree => JSON.parse(readFileSync(join(process.cwd(), 'messages', locale, `${ns}.json`), 'utf8')) as Tree
function at(tree: Tree, key: string): string | undefined {
  let node: string | Tree | undefined = tree
  for (const part of key.split('.')) {
    if (typeof node !== 'object' || node === null) return undefined
    node = node[part]
  }
  return typeof node === 'string' ? node : undefined
}
const MESSAGES = {
  en: { auth: load('en', 'auth'), onboarding: load('en', 'onboarding'), settings: load('en', 'settings') },
  tr: { auth: load('tr', 'auth'), onboarding: load('tr', 'onboarding'), settings: load('tr', 'settings') },
}
const noDigit = (s: string) => s.replace(/\{[^}]*\}/g, '')

/** SEC-fix.txt §3, W1-L3: the codes `components/auth/refusals.ts` gets. */
const HANDOFF = [
  'step_up_required', 'step_up_failed', 'step_up_locked', 'account_suspended', 'tenant_suspended', 'mfa_required',
  'mfa_code_invalid', 'mfa_locked', 'mfa_already_on', 'mfa_not_on', 'mfa_not_started', 'mfa_required_for_role',
  'mfa_challenge_expired', 'mfa_reset_self', 'impersonation_reason_required', 'invitation_email_unverified',
  'sign_up_limited', 'identity_reverification_pending', 'profile_locked_use_settings', 'domain_unproven',
  'email_unverified', 'domain_already_tenant', 'invitation_link_required', 'mfa_reset_elsewhere',
] as const

describe('AUTH_REFUSALS after SECURITY-R1', () => {
  it('carries every code of the hand-off, each with a cited rule and a plain sentence', () => {
    for (const code of HANDOFF) {
      const rule = (AUTH_REFUSALS as Record<string, string>)[code]
      expect(rule, code).toBeTruthy()
      expect(rule, code).toMatch(/ — /)
      expect(rule, code).toMatch(/(§|ADR-|GOV)/)
      expect(anyAuthRule(code), code).toBe(rule)
    }
  })

  it('answers undefined for a code it does not know, never a throw (the <Refusal> then prints no rule)', () => {
    expect(anyAuthRule('a_code_nobody_wrote')).toBeUndefined()
    expect(anyAuthRule('toString')).toBeUndefined()
  })
})

describe('the default sentences', () => {
  it('resolve in both locales, for every code they are claimed for, with no digit', () => {
    const codes = [...copy.AUTH_SENTENCE_CODES, ...copy.ONBOARDING_SENTENCE_CODES, 'impersonation_refused']
    for (const code of codes) {
      const k = copy.refusalSentenceKey(code)
      expect(k, code).not.toBeNull()
      for (const locale of ['en', 'tr'] as const) {
        const text = at(MESSAGES[locale][k!.ns], k!.key)
        expect(text, `${locale} ${k!.ns}.${k!.key}`).toBeTruthy()
        expect(noDigit(text!), `${locale} ${k!.ns}.${k!.key}`).not.toMatch(/\d/)
      }
    }
  })

  it('cover every hand-off code a form in this lane can receive (the waitlist decision codes are the compliance form\'s)', () => {
    const decidedElsewhere = new Set(['domain_unproven', 'email_unverified', 'domain_already_tenant'])
    for (const code of HANDOFF) {
      if (decidedElsewhere.has(code)) continue
      expect(copy.refusalSentenceKey(code), code).not.toBeNull()
    }
  })

  it('has none for a code it does not know — the form\'s fallback speaks', () => {
    expect(copy.refusalSentenceKey('action_failed')).toBeNull()
  })
})

describe('the default remedies', () => {
  const HERE = '/en/settings/members'

  it('every label resolves in both locales, with no digit', () => {
    const codes = ['step_up_required', 'mfa_required', 'trading_prohibition_stale', 'invitation_email_unverified', 'sign_in_to_accept', 'mfa_challenge_expired', 'profile_locked_use_settings']
    for (const code of codes) {
      const r = copy.defaultRemedy(code, HERE)
      expect(r, code).not.toBeNull()
      for (const locale of ['en', 'tr'] as const) {
        const text = at(MESSAGES[locale][r!.label.ns], r!.label.key)
        expect(text, `${locale} ${code}`).toBeTruthy()
        expect(noDigit(text!)).not.toMatch(/\d/)
      }
    }
    for (const hold of Object.values(copy.HOLD_REMEDY)) {
      for (const locale of ['en', 'tr'] as const) {
        expect(at(MESSAGES[locale].auth, hold.label), `${locale} ${hold.label}`).toBeTruthy()
        expect(at(MESSAGES[locale].auth, hold.title), `${locale} ${hold.title}`).toBeTruthy()
      }
    }
  })

  it('sends a hold to the account page, which opens under a hold', () => {
    expect(copy.defaultRemedy('mfa_required', HERE)?.href).toBe(routes.account.security)
    expect(copy.defaultRemedy('trading_prohibition_stale', HERE)?.href).toBe(routes.account.security)
  })

  it('sends invitation_email_unverified to /forgot, and a verified organisation to settings', () => {
    expect(copy.defaultRemedy('invitation_email_unverified', HERE)?.href).toBe(routes.auth.forgot)
    expect(copy.defaultRemedy('profile_locked_use_settings', HERE)?.href).toBe(routes.settings.section('company'))
  })

  it('offers nothing for a refusal with no next step', () => {
    expect(copy.defaultRemedy('mfa_reset_elsewhere', HERE)).toBeNull()
    expect(copy.defaultRemedy('permission_denied', HERE)).toBeNull()
  })
})

describe('next — held to safeNextPath', () => {
  const nextOf = (href: string) => new URLSearchParams(href.slice(href.indexOf('?') + 1)).get('next')

  /** Every page in this lane a step-up can be met on, and the invitation page with a mailed token. */
  const PAGES = [
    routes.settings.section('people'),
    routes.settings.section('company'),
    routes.settings.section('payments'),
    '/settings?section=company&edit=details',
    '/settings?section=payments&sheet=payout',
    routes.auth.invite('3f1c2a4e-9b7d-4c1e-8f2a-0123456789ab.AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcd'),
    routes.auth.invite('3f1c2a4e-9b7d-4c1e-8f2a-0123456789ab'),
  ]

  it('the step-up link comes back to the page it left, in its own locale', () => {
    for (const locale of ['en', 'tr']) {
      for (const page of PAGES) {
        const here = copy.herePath(locale, page)
        const href = copy.stepUpHref(here)
        expect(href.startsWith(`${routes.account.confirm}?next=`), href).toBe(true)
        const next = nextOf(href)
        expect(safeNextPath(next), `${locale}${page}`).toBe(here)
        expect(copy.localeLess(safeNextPath(next)!)).toBe(page)
      }
    }
  })

  it('the sign-in link does the same (SEC-066: "Sign in to accept")', () => {
    const page = routes.auth.invite('3f1c2a4e-9b7d-4c1e-8f2a-0123456789ab.AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcd')
    const href = copy.signInHref(copy.herePath('tr', page))
    expect(href.startsWith(`${routes.auth.login}?next=`)).toBe(true)
    expect(safeNextPath(nextOf(href))).toBe(`/tr${page}`)
  })

  it('herePath prefixes the locale once, and the root is the locale itself', () => {
    expect(copy.herePath('en', '/')).toBe('/en')
    expect(copy.herePath('en', 'settings/org')).toBe('/en/settings/org')
    expect(copy.localeLess('/en')).toBe('/')
    expect(copy.localeLess('/tr/settings/org?x=1')).toBe('/settings/org?x=1')
    expect(copy.localeLess('/en?x=1')).toBe('/?x=1')
  })

  it('a hostile path is not carried by safeNextPath, whatever the client built', () => {
    for (const bad of ['//evil.example', '/en/../admin', '/en/%2e%2e/admin', 'https://evil.example/en']) {
      expect(safeNextPath(nextOf(copy.stepUpHref(bad))), bad).toBeNull()
    }
  })
})

describe('the new lane strings', () => {
  const KEYS: [ns: 'auth' | 'onboarding' | 'settings', key: string][] = [
    ['auth', 'remedy.confirm'],
    ['auth', 'remedy.turnOnTwoStep'],
    ['auth', 'remedy.signProhibition'],
    ['auth', 'guard.holdMfaTitle'],
    ['auth', 'guard.holdProhibitionTitle'],
    ['onboarding', 'remedy.openSettings'],
    ['settings', 'members.resetTwoStep'],
    ['settings', 'members.resetTwoStepTitle'],
    ['settings', 'members.resetTwoStepConsequence'],
    ['settings', 'members.resetTwoStepSubmit'],
    ['settings', 'members.resetTwoStepCancel'],
    ['settings', 'members.twoStepReset'],
  ]

  it('exist in both locales, differ between them, and carry no digit', () => {
    for (const [ns, key] of KEYS) {
      const en = at(MESSAGES.en[ns], key)
      const tr = at(MESSAGES.tr[ns], key)
      expect(en, `en ${ns}.${key}`).toBeTruthy()
      expect(tr, `tr ${ns}.${key}`).toBeTruthy()
      expect(tr, `${ns}.${key} is translated`).not.toBe(en)
      expect(noDigit(en!) + noDigit(tr!)).not.toMatch(/\d/)
    }
  })

  it('settings/security keeps only the audit pointer: the person\'s own security moved to /account/security', () => {
    /* W4 (B1-C0; w4-settings-front.md §2.6): the Security section adds one "Your sign-in" row —
       whether two-step sign-in is on, and a link to Account › Security, where it is changed —
       and names the organisation's activity group. Still a pointer: nothing here changes a
       password, a factor or a session. B1-R pruned the old page's audit-pointer lines with it: the
       activity is the section's own group now. Round 4 (P20s): the section also names each audit
       row's resource type in words (`resource.*`), so the activity reads "Offer", not `listing`
       — still a pointer, no control. Round 4 · Part 2 (debt #3, #57): one more pointer row — how
       many passkeys, and "Manage passkeys" to Account › Security — and the "Open Account security"
       label is the section's own (`open`), no longer the deleted security pointer's. */
    for (const locale of ['en', 'tr'] as const) {
      const security = MESSAGES[locale].settings.security as Tree
      expect(Object.keys(security).sort()).toEqual(
        ['activity', 'open', 'passkey', 'passkeyManage', 'passkeyMany', 'passkeyNone', 'passkeyOne', 'resource', 'title', 'twoStepOff', 'twoStepOn', 'you'].sort(),
      )
    }
  })
})
