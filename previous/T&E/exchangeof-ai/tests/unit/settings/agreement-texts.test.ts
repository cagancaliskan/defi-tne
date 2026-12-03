/* Settings › Agreements: which texts an organisation is offered, who may sign which, and where a
   sheet opened from Home returns (W4-L2, 26 Sep 2026; w4-settings-front.md §4.8, §5).

   The helpers live beside the read sheet (app/[locale]/(customer)/settings/_sheets/read.tsx) and
   are shared with the Agreements section, so the list and the sheet cannot disagree about a text.
   What they must hold:
     1. the offered set is every acknowledgement (the contributor code only at T3), never a notice
        (the sanction ladder and the audit right are conditions, not texts), plus the NDA only for
        a seat that may accept it;
     2. the side rule is Home's (`maySignOnSide`): finality is the seller's, the own-use pledge and
        the NDA the buyer's; an owner signs both sides; a buyer officer never signs finality and a
        signing officer never the pledge; an administrator, who holds no `acknowledgement.sign`,
        signs nothing;
     3. the people named as able to sign a text are exactly those the rule admits, grants counted;
     4. "Needed before …" words per text; a sheet opened from Home returns with the row's key. */
import { describe, expect, it, vi } from 'vitest'

vi.mock('next-intl/server', () => ({ getTranslations: async () => Object.assign((k: string) => k, { raw: (k: string) => k, has: () => true }) }))
vi.mock('@/i18n/navigation', () => ({ Link: () => null, redirect: () => {} }))
vi.mock('@/lib/queries/auth/tenant', () => ({ acknowledgementsOf: async () => [], seatsOf: async () => [] }))
vi.mock('@/lib/queries/market-buyer/sql', () => ({ asBuyerTenant: async () => [], raw: () => '', rows: async () => [], toIso: (x: string) => x }))
vi.mock('@/components/auth/impersonation-refusal', () => ({ impersonationRefusal: async () => null }))
vi.mock('@/components/auth/onboarding-forms', () => ({ SignAcknowledgementForm: () => null }))
vi.mock('@/components/market/nda-form', () => ({ NdaForm: () => null }))
vi.mock('@/components/app/route-sheet', () => ({ RouteSheet: () => null }))
vi.mock('@/components/app/legal-act', () => ({ LegalAct: () => null, signingAsLine: async () => '' }))

const { maySign, neededKey, offeredTexts, sideOf, signersOf } = await import('@/app/[locale]/(customer)/settings/_sheets/read')
const { returnHomeHref } = await import('@/components/settings/section-kit')
const { PERMS } = await import('@/lib/auth/roles')
type Role = keyof typeof PERMS

/** A bare role's verbs, as a seat's `can` (no grants). */
const role = (r: Role) => (p: string) => (PERMS[r] as readonly string[]).includes(p)

describe('the texts an organisation is offered', () => {
  it('every acknowledgement, the contributor code only at T3, never a notice', () => {
    const t1 = offeredTexts({ kybTier: 'T1' }, role('owner'))
    expect(t1).toContain('finality')
    expect(t1).toContain('mirror_intermediation_ban')
    expect(t1).not.toContain('contributor_code')
    expect(t1).not.toContain('sanction_ladder')
    expect(t1).not.toContain('audit_right')
    expect(offeredTexts({ kybTier: 'T3' }, role('owner'))).toContain('contributor_code')
  })

  it('the NDA only for a seat that may accept it', () => {
    expect(offeredTexts({ kybTier: 'T1' }, role('buyer_officer'))).toContain('nda')
    expect(offeredTexts({ kybTier: 'T1' }, role('signing_officer'))).not.toContain('nda')
    expect(offeredTexts({ kybTier: 'T1' }, role('engineer'))).not.toContain('nda')
  })
})

describe('who may sign which text (the side rule Home uses)', () => {
  it('finality is the seller side, the pledge and the NDA the buyer side, the rest neither', () => {
    expect(sideOf('finality')).toBe('sell')
    expect(sideOf('mirror_intermediation_ban')).toBe('buy')
    expect(sideOf('nda')).toBe('buy')
    expect(sideOf('telemetry_licence')).toBeNull()
  })

  it('a signing officer signs finality and never the pledge; a buyer officer the reverse', () => {
    expect(maySign('finality', role('signing_officer'))).toBe(true)
    expect(maySign('mirror_intermediation_ban', role('signing_officer'))).toBe(false)
    expect(maySign('mirror_intermediation_ban', role('buyer_officer'))).toBe(true)
    expect(maySign('finality', role('buyer_officer'))).toBe(false)
    expect(maySign('telemetry_licence', role('buyer_officer'))).toBe(true)
  })

  it('an owner signs both sides; an administrator and an engineer sign nothing', () => {
    for (const k of ['finality', 'mirror_intermediation_ban', 'telemetry_licence'] as const) expect(maySign(k, role('owner'))).toBe(true)
    for (const k of ['finality', 'mirror_intermediation_ban', 'telemetry_licence', 'nda'] as const) {
      expect(maySign(k, role('admin'))).toBe(false)
      expect(maySign(k, role('engineer'))).toBe(false)
    }
  })

  it('the people named as able to sign are the ones the rule admits, grants counted', () => {
    const seats = [
      { name: 'Dana', role: 'owner' as const, grants: [] },
      { name: 'Helen', role: 'signing_officer' as const, grants: [] },
      { name: 'Ruth', role: 'buyer_officer' as const, grants: [] },
      { name: 'Omar', role: 'engineer' as const, grants: [] },
      { name: 'Ada', role: 'admin' as const, grants: [] },
    ]
    expect(signersOf('finality', seats)).toEqual(['Dana', 'Helen'])
    expect(signersOf('mirror_intermediation_ban', seats)).toEqual(['Dana', 'Ruth'])
    expect(signersOf('nda', seats)).toEqual(['Ruth'])
    const withGrant = [{ name: 'Tom', role: 'owner' as const, grants: [{ authority: 'buy' as const, grantId: 'g', grantedBy: 'x', grantedByName: null, grantedAt: '2026-09-01T00:00:00Z', basis: 'granted' as never }] }]
    expect(signersOf('nda', withGrant)).toEqual(['Tom'])
  })
})

describe('the words and the way back', () => {
  it('"Needed before …" per text', () => {
    expect(neededKey('finality')).toBe('agreements.neededSell')
    expect(neededKey('mirror_intermediation_ban')).toBe('agreements.neededBuy')
    expect(neededKey('nda')).toBe('agreements.neededTotal')
    expect(neededKey('contributor_code')).toBe('agreements.neededContribute')
    expect(neededKey('telemetry_licence')).toBe('agreements.notSigned')
  })

  it('a sheet opened from Home returns there with its row key, and only from Home', () => {
    expect(returnHomeHref('payments', { sheet: 'payout', from: 'home' })).toBe('/register?done=payout')
    expect(returnHomeHref('agreements', { sheet: 'read', id: 'nda', from: 'home' })).toBe('/register?done=nda')
    expect(returnHomeHref('agreements', { sheet: 'read', id: 'telemetry_licence', from: 'home' })).toBe('/register?done=agreements')
    expect(returnHomeHref('connections', { sheet: 'connect', from: 'home' })).toBe('/register?done=data')
    expect(returnHomeHref('payments', { sheet: 'payout' })).toBeUndefined()
    // A text no Home row asks for returns nowhere.
    expect(returnHomeHref('agreements', { sheet: 'read', id: 'imbalance_terms', from: 'home' })).toBeUndefined()
  })
})
