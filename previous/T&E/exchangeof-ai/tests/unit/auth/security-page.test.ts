/* Settings › Security (W4-L1; w4-settings-front.md §4.9) — the pointer and the company activity.

   It replaced /settings/security (a pointer since SECURITY-R1 SEC-036) and /register/audit, both
   retired at B1-R (26 Sep 2026) into `?section=security`. What it asserts, on the section rendered
   to static markup with its reads stubbed:
     1. "Your sign-in" is one row: the real two-step state and one link to /account/security —
        the way there, not a copy of it. No session read, no password or revoke form, and never a
        line saying two-step sign-in is "not available" (D2, SEC-011, V19).
     2. The company activity is the organisation's: the log, Verify chain, and Export CSV — which
        is drawn only for `register.export` and points at the moved handler, /settings/audit/export
        (BUILD-SPEC-W3-7 V27), never the retired /register/audit/export.
     3. The section asks its read rule first (`mayReadSection`), and draws nothing for a seat that
        does not read it. */
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const s = vi.hoisted(() => ({ words: false, sessionsRead: 0, verified: 0, twoStep: { enabled: true, required: true, enforced: true, canTurnOff: false }, can: new Set<string>() }))

const t = (ns: string) => Object.assign((key: string) => `${ns}.${key}`, { has: (k: string) => s.words && k.startsWith('security.resource.'), raw: (key: string) => `${ns}.${key}` })

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
}))
vi.mock('next-intl/server', () => ({ getTranslations: async (ns: string) => t(ns) }))
vi.mock('@/lib/auth/mfa', () => ({ twoStepState: async () => s.twoStep }))
vi.mock('@/lib/auth/session', () => ({ activeTenant: () => ({ tenantId: 'org', orgType: 'customer', role: 'owner', kybTier: 'T2', userId: 'u' }) }))
vi.mock('@/lib/queries/auth/tenant', () => ({
  sessionsOf: async () => {
    s.sessionsRead++
    return []
  },
}))
vi.mock('@/lib/queries/register/governance', () => ({
  AUDIT_IP_VERB: 'settings.members.write',
  auditEvents: async () => [{ id: '41', at: '2026-09-25T09:00:00.000Z', actorName: 'Ayşe Demir', actorRole: 'admin', action: 'settings.security.update', resource: 'user:u-2', hash: 'h41', prevHash: 'h40' }],
  verifyTenantChain: async () => {
    s.verified++
    return { ok: true, rows: 1, brokenAtId: null, headHash: 'h41' }
  },
}))
vi.mock('@/components/ui/audit-log', () => ({ AuditLog: ({ items }: { items: { description?: string; type?: string }[] }) => h('ol', { 'data-audit-log': String(items.length) }, items.map((i) => h('li', { 'data-resource': i.description ?? '', 'data-actor-type': i.type ?? '' }))) }))

const { SecuritySection } = await import('@/app/[locale]/(customer)/settings/_sections/security')

const REFUSAL = { label: 'Details', rule: 'Rule', audited: 'Recorded.' }
async function render(opts: { reads?: boolean; verify?: boolean } = {}): Promise<string> {
  const can = (p: string) => s.can.has(p)
  const tree = await SecuritySection({
    locale: 'en',
    session: { sessionId: 'sess-1', userId: 'u', organizationId: 'org', orgType: 'customer', role: 'owner', impersonatedBy: null, memberships: [] },
    tenant: { id: 'org', displayName: 'Northwind' },
    ctx: { can, refusalLabels: REFUSAL },
    reads: (p: string) => (opts.reads === false ? false : p === 'register.read' || can(p)),
    audience: { personal: false, textsPending: false },
    q: opts.verify ? { verify: '1' } : {},
  } as never)
  return tree === null ? '' : renderToStaticMarkup(tree as never)
}

beforeEach(() => {
  s.sessionsRead = 0
  s.verified = 0
  s.can = new Set(['register.read'])
  s.words = false
  s.twoStep = { enabled: true, required: true, enforced: true, canTurnOff: false }
})

describe('Settings › Security: your sign-in is a pointer to Account › Security', () => {
  it('one row, the real state, one link — no session read and no form of the person’s own', async () => {
    const html = await render()
    expect(html).toMatch(/href="\/account\/security"[^>]*data-settings-action="account-security"/)
    expect(html).toContain('settings.security.twoStepOn')
    expect(s.sessionsRead).toBe(0)
    expect(html).not.toMatch(/<form/)
  })

  it('says two-step sign-in is off when it is, and never that it is not available', async () => {
    s.twoStep = { enabled: false, required: true, enforced: true, canTurnOff: false }
    const html = await render()
    expect(html).toContain('settings.security.twoStepOff')
    expect(html).not.toMatch(/not available|notAvailable/i)
  })
})

describe('Settings › Security: the company activity', () => {
  it('draws the log and Verify chain for every reader, and Export CSV only for register.export', async () => {
    const reader = await render()
    expect(reader).toContain('data-audit-log="1"')
    expect(reader).toContain('data-settings-action="verify-chain"')
    expect(reader).not.toContain('data-settings-action="export"')

    s.can.add('register.export')
    const exporter = await render()
    expect(exporter).toMatch(/href="\/en\/settings\/audit\/export"[^>]*data-settings-action="export"/)
    expect(exporter).not.toContain('/register/audit')
  })

  it('runs the chain check only when asked (`?verify=1`)', async () => {
    await render()
    expect(s.verified).toBe(0)
    const html = await render({ verify: true })
    expect(s.verified).toBe(1)
    expect(html).toContain('data-chain-verified="true"')
  })

  it('names a resource by its type in words, never a code (P20s)', async () => {
    s.words = true
    expect(await render()).toContain('data-resource="settings.security.resource.user"')
  })

  it('a type with no word is spelled with spaces, never snake_case', async () => {
    s.words = false
    expect(await render()).toContain('data-resource="user"')
  })

  it('draws nothing for a seat that does not read the section', async () => {
    expect(await render({ reads: false })).toBe('')
  })
})
