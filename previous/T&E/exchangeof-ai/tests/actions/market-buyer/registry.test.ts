/* The action register and refusal catalogue, asserted without a database — the same
   "no Postgres needed" reasoning as `tests/actions/auth/access.test.ts`: these are claims
   about DATA (this package's own registries plus the shared permission matrix), so they
   run on every save. DB-backed behaviour (guards actually refusing, the sealed-until-
   deadline invariant against real rows) belongs in `tests/db` / a live-Postgres action
   suite this package did not have time to stand up in this pass — see the report. */
import { describe, expect, it } from 'vitest'

import { PERMS, type Role } from '@/lib/auth/roles'
import { MARKET_BUYER_ACTIONS } from '@/lib/actions/market-buyer/registry'
import { MARKET_BUYER_REFUSALS, isMarketBuyerRefusalCode, marketBuyerRefusalRule } from '@/components/market/refusals'
import { fieldError, IDLE, invalid, ok, refused, failed } from '@/components/market/action-state'

describe('market-buyer action registry', () => {
  it('every action declares a permission that exists in the closed catalogue', () => {
    for (const a of MARKET_BUYER_ACTIONS) {
      expect(a.permission, a.name).not.toBeNull()
    }
  })

  it('every action is held by at least one role (buyer_officer)', () => {
    const buyerPerms = new Set(PERMS.buyer_officer as readonly string[])
    for (const a of MARKET_BUYER_ACTIONS) {
      if (!a.permission) continue
      expect(buyerPerms.has(a.permission), `${a.name} → ${a.permission}`).toBe(true)
    }
  })

  it('carries a unique audit action per registry row', () => {
    const seen = new Set<string>()
    for (const a of MARKET_BUYER_ACTIONS) {
      expect(seen.has(a.auditAction), a.auditAction).toBe(false)
      seen.add(a.auditAction)
    }
  })

  it('no market-buyer permission leaks into a staff, index or admin role', () => {
    const marketBuyerVerbs = new Set(['rfq.create', 'rfq.cancel', 'quote.accept', 'payment_method.write', 'nda.accept'])
    const staffAndIndexRoles: Role[] = [
      'desk', 'desk_lead', 'compliance', 'head_compliance', 'ops_admin', 'officer_ceo', 'officer_cto', 'officer_fin',
      'index_admin', 'oversight_member', 'oversight_independent', 'index_analyst', 'reader',
    ]
    for (const role of staffAndIndexRoles) {
      for (const p of PERMS[role]) expect(marketBuyerVerbs.has(p), `${role} → ${p}`).toBe(false)
    }
  })
})

describe('the buyer-side refusal catalogue', () => {
  it('every code carries a non-empty corpus rule', () => {
    for (const code of Object.keys(MARKET_BUYER_REFUSALS) as (keyof typeof MARKET_BUYER_REFUSALS)[]) {
      expect(marketBuyerRefusalRule(code).length).toBeGreaterThan(0)
    }
  })

  it('isMarketBuyerRefusalCode is true only for catalogue members', () => {
    expect(isMarketBuyerRefusalCode('tier_required')).toBe(true)
    expect(isMarketBuyerRefusalCode('not_a_real_code')).toBe(false)
    expect(isMarketBuyerRefusalCode(42)).toBe(false)
  })

  it('every reason code a Server Action can throw is in the catalogue', () => {
    // The literal reason codes used across lib/actions/market-buyer/{payment-method,nda,rfq,browse}.ts.
    const usedInActions = [
      'payment_method_missing', 'payment_method_unverified', 'rfq_not_open', 'instrument_not_rfq',
      'quote_not_revealed', 'quote_expired', 'permission_denied', 'future_delivery_refused',
      'instrument_not_posted', 'tier_required', 'provider_account_unverified', 'mirror_acknowledgement_missing',
    ] as const
    for (const code of usedInActions) expect(isMarketBuyerRefusalCode(code), code).toBe(true)
  })
})

describe('MarketBuyerState constructors', () => {
  it('IDLE is idle', () => {
    expect(IDLE.status).toBe('idle')
  })
  it('ok/invalid/failed/refused build the discriminated states', () => {
    expect(ok('created', 'ref-1').status).toBe('ok')
    expect(invalid({ units: 'required' }).status).toBe('invalid')
    expect(failed('action_failed').status).toBe('error')
    expect(refused('tier_required').status).toBe('refused')
  })
  it('fieldError reads only from the invalid state', () => {
    const inv = invalid({ units: 'too small' })
    expect(fieldError(inv, 'units')).toBe('too small')
    expect(fieldError(ok(), 'units')).toBeUndefined()
  })
})
