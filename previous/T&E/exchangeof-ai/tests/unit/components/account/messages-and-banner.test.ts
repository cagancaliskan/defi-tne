/* account.json and the banner every account form shares (SECURITY-R1 SEC-011, SEC-036).

     1. account.json: the same keys in English and Turkish, the same placeholders, no digit
        outside a placeholder (lint:copy's JSON rule, checked here too), and a sentence for every
        refusal code the account forms can receive.
     2. Every one of those codes has a rule for the Details fold — including the two-step and
        step-up codes `AUTH_REFUSALS` does not carry yet — so <Refusal> never renders without one.
     3. <AccountBanner>: a refusal is the house <Refusal> (the sentence, the code in the fold, the
        smoke sweep's `role="alert" … <code>` shape); an unknown code still renders; a success says
        its sentence or nothing; a failure says the fallback with its reference. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
  useRouter: () => ({ replace: () => {}, refresh: () => {} }),
}))

const { ACCOUNT_REFUSAL_CODES, accountRule } = await import('@/components/account/refusals')
const { AccountBanner } = await import('@/components/account/account-banner')

type Tree = { [k: string]: string | Tree }
const load = (locale: string): Tree => JSON.parse(readFileSync(join(process.cwd(), 'messages', locale, 'account.json'), 'utf8')) as Tree
function leaves(t: Tree, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(t)) {
    const p = prefix ? `${prefix}.${k}` : k
    if (typeof v === 'string') out[p] = v
    else Object.assign(out, leaves(v, p))
  }
  return out
}
const en = leaves(load('en'))
const tr = leaves(load('tr'))
const placeholders = (s: string) => [...s.matchAll(/\{\s*(\w+)\s*\}/g)].map((m) => m[1]).sort()

describe('messages/{en,tr}/account.json', () => {
  it('has the same keys and placeholders in both locales', () => {
    expect(Object.keys(tr).sort()).toEqual(Object.keys(en).sort())
    for (const k of Object.keys(en)) expect(placeholders(tr[k]), k).toEqual(placeholders(en[k]))
  })

  it('carries no digit outside a placeholder', () => {
    for (const [k, v] of [...Object.entries(en), ...Object.entries(tr)]) expect(v.replace(/\{[^}]*\}/g, ''), k).not.toMatch(/\d/)
  })

  it('has a sentence for every refusal code, and every code has a rule', () => {
    for (const code of ACCOUNT_REFUSAL_CODES) {
      expect(en[`refusals.${code}`], code).toBeTruthy()
      expect(tr[`refusals.${code}`], code).toBeTruthy()
      expect(accountRule(code), code).toMatch(/ — /)
    }
    expect(accountRule('a_code_nobody_wrote')).toMatch(/ — /)
  })
})

const common = {
  working: 'Working…',
  cancel: 'Cancel',
  fallback: 'That did not work.',
  refusal: { label: 'Details', rule: 'Rule', audited: 'This refusal is recorded.' },
  refusals: { mfa_code_invalid: 'That code is not right or has expired.' },
  show: 'Show',
  hide: 'Hide',
}
const FRAME_REFUSAL = /role="alert"[^>]*>(?:(?!<\/div>)[\s\S])*?<code>([a-z_]+)<\/code>/

describe('<AccountBanner>', () => {
  it('draws a refusal as the house <Refusal>, with the code in the fold', () => {
    const html = renderToStaticMarkup(h(AccountBanner, { state: { status: 'refused', code: 'mfa_code_invalid', ref: '4471' }, common }))
    expect(html).toContain('That code is not right or has expired.')
    expect(FRAME_REFUSAL.exec(html)?.[1]).toBe('mfa_code_invalid')
    expect(html).toContain('the authenticator app shows now')
  })

  it('an unknown code still renders, with the generic rule and the audited sentence', () => {
    const html = renderToStaticMarkup(h(AccountBanner, { state: { status: 'refused', code: 'brand_new_code' }, common }))
    expect(html).toContain('This refusal is recorded.')
    expect(FRAME_REFUSAL.exec(html)?.[1]).toBe('brand_new_code')
  })

  it('a success says its sentence or nothing; idle and invalid draw nothing', () => {
    expect(renderToStaticMarkup(h(AccountBanner, { state: { status: 'ok', code: 'session_revoked' }, common, done: { session_revoked: 'Signed out.' } }))).toContain('role="status"')
    expect(renderToStaticMarkup(h(AccountBanner, { state: { status: 'ok', code: 'unnamed' }, common }))).toBe('')
    expect(renderToStaticMarkup(h(AccountBanner, { state: { status: 'idle' }, common }))).toBe('')
    expect(renderToStaticMarkup(h(AccountBanner, { state: { status: 'invalid', fields: { code: 'x' } }, common }))).toBe('')
  })

  it('a failure says the fallback, or its own sentence, with the reference folded', () => {
    const html = renderToStaticMarkup(h(AccountBanner, { state: { status: 'error', code: 'action_failed', ref: '99' }, common }))
    expect(html).toMatch(/role="alert"[\s\S]*That did not work\./)
    expect(html).toContain('<code>99</code>')
    expect(renderToStaticMarkup(h(AccountBanner, { state: { status: 'error', code: 'not_found' }, common, errors: { not_found: 'Already ended.' } }))).toContain('Already ended.')
  })
})
