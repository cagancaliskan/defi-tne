/* SECURITY-R1 SEC-011 / SEC-015 / SEC-035 / SEC-066 — the pure rules of L1's session security.

   · Two-step sign-in: every role is either required or optional, never both, never neither;
     the required set is exactly the one the decision names; a held session follows the person
     (any required seat), not the active one; production ignores the flag; an impersonation is
     never held.
   · "Trust this browser" only for a person whose every seat is customer or provider.
   · The sign-in challenge cookie is read without trusting its signature (the verify step does).
   · Staff sessions: 30 minutes idle, 12 hours in all, touched at most once a minute.
   · A staff or index seat is exclusive with every other organisation type (0104's rule).
   · A User-Agent in words. */
import { describe, expect, it } from 'vitest'

import { ALL_ROLES, BENCHMARK_ROLES, CUSTOMER_ROLES, REGULATOR_ROLES, STAFF_ROLES, TWO_STEP_OPTIONAL_ROLES, TWO_STEP_REQUIRED_ROLES } from '@/lib/auth/roles'
import { challengeIdentifier, manualKeyOf, mfaEnforced, mfaHold, productionEnv, seatsRequireTwoStep, trustDeviceAllowed, twoStepRequiredFor } from '@/lib/auth/mfa'
import { ABSOLUTE_MS, IDLE_MS, isoMs, shortSessionVerdict, TOUCH_MS } from '@/lib/auth/session-limits'
import { deviceKey, deviceLabel } from '@/lib/auth/device'
import { prohibitionFresh } from '@/lib/auth/trading-prohibition'

describe('two-step sign-in: who must have it (SEC-011, founder question 2)', () => {
  it('partitions every role: required or optional, exactly one', () => {
    const req = new Set<string>(TWO_STEP_REQUIRED_ROLES)
    const opt = new Set<string>(TWO_STEP_OPTIONAL_ROLES)
    for (const r of ALL_ROLES) expect(req.has(r) !== opt.has(r), r).toBe(true)
    expect(req.size + opt.size).toBe(ALL_ROLES.length)
  })

  it('requires it of every staff, index and regulator seat, the provider authority and the five customer seats that act', () => {
    // The five acting customer seats: owner, admin, the seller, the buyer and (Round 3 · Stage 3)
    // the trader, who sells and buys.
    const acting = ['owner', 'admin', 'signing_officer', 'buyer_officer', 'trader']
    expect(acting).toHaveLength(5)
    expect([...TWO_STEP_REQUIRED_ROLES].sort()).toEqual(
      [...STAFF_ROLES, ...BENCHMARK_ROLES, ...REGULATOR_ROLES, 'account_owner', ...acting].sort(),
    )
    expect(CUSTOMER_ROLES.filter((r) => TWO_STEP_REQUIRED_ROLES.includes(r)).sort()).toEqual([...acting].sort())
    expect([...TWO_STEP_OPTIONAL_ROLES].sort()).toEqual(['engineer', 'finance', 'finops', 'provider_engineer', 'provider_viewer', 'viewer'])
    for (const r of TWO_STEP_REQUIRED_ROLES) expect(twoStepRequiredFor(r), r).toBe(true)
    for (const r of TWO_STEP_OPTIONAL_ROLES) expect(twoStepRequiredFor(r), r).toBe(false)
    // An unclassified slug is treated as required: the safe answer.
    expect(twoStepRequiredFor('some_future_role')).toBe(true)
    expect(twoStepRequiredFor(null)).toBe(false)
  })

  it('follows the person: any required seat holds them, whichever seat is active', () => {
    expect(seatsRequireTwoStep([{ role: 'viewer' }, { role: 'owner' }])).toBe(true)
    expect(seatsRequireTwoStep([{ role: 'viewer' }, { role: 'finance' }])).toBe(false)
    expect(seatsRequireTwoStep([])).toBe(false)
  })

  it('holds at enrolment only when enforced, required, off, and the person’s own session', () => {
    const base = { enforced: true, seats: [{ role: 'owner' }], twoFactorEnabled: false, impersonatedBy: null }
    expect(mfaHold(base)).toBe('mfa_enrolment')
    expect(mfaHold({ ...base, enforced: false })).toBeNull()
    expect(mfaHold({ ...base, twoFactorEnabled: true })).toBeNull()
    expect(mfaHold({ ...base, seats: [{ role: 'viewer' }] })).toBeNull()
    expect(mfaHold({ ...base, impersonatedBy: '77777777-7777-4777-8777-777777777777' })).toBeNull()
  })

  it('is always enforced in production — the flag is not even read — and follows the flag elsewhere', async () => {
    let reads = 0
    const flag = (on: boolean | null) => async () => {
      reads += 1
      return on
    }
    expect(await mfaEnforced({ NODE_ENV: 'production' }, flag(false))).toBe(true)
    expect(await mfaEnforced({ APP_ENV: 'production', NODE_ENV: 'development' }, flag(false))).toBe(true)
    expect(reads).toBe(0)
    expect(await mfaEnforced({ APP_ENV: 'dev', NODE_ENV: 'production' }, flag(true))).toBe(true)
    expect(await mfaEnforced({ APP_ENV: 'dev', NODE_ENV: 'production' }, flag(false))).toBe(false)
    expect(await mfaEnforced({ NODE_ENV: 'test' }, flag(null))).toBe(false)
    expect(
      await mfaEnforced({ NODE_ENV: 'test' }, async () => {
        throw new Error('down')
      }),
    ).toBe(false)
  })

  it('asks "production?" exactly as lib/auth/server.ts isProduction does (APP_ENV ?? NODE_ENV)', () => {
    expect(productionEnv({ NODE_ENV: 'production' })).toBe(true)
    expect(productionEnv({ APP_ENV: 'dev', NODE_ENV: 'production' })).toBe(false)
    expect(productionEnv({ APP_ENV: 'production' })).toBe(true)
    expect(productionEnv({})).toBe(false)
  })
})

describe('"Trust this browser for 30 days" (SEC-011)', () => {
  it('is offered only when every seat is a customer or provider seat', () => {
    expect(trustDeviceAllowed(['customer'])).toBe(true)
    expect(trustDeviceAllowed(['customer', 'provider'])).toBe(true)
    for (const t of ['te_staff', 'benchmark_admin', 'regulator_readonly']) {
      expect(trustDeviceAllowed([t]), t).toBe(false)
      expect(trustDeviceAllowed(['customer', t]), `customer+${t}`).toBe(false)
    }
    expect(trustDeviceAllowed([])).toBe(false)
  })
})

describe('the sign-in challenge cookie', () => {
  it('reads the identifier from either spelling, URL-encoded, signature stripped', () => {
    const id = '2fa-AbCdEfGhIjKlMnOpQrSt'
    expect(challengeIdentifier(`a=b; better-auth.two_factor=${encodeURIComponent(`${id}.c2lnbmF0dXJl`)}; c=d`)).toBe(id)
    expect(challengeIdentifier(`__Secure-better-auth.two_factor=${id}.sig`)).toBe(id)
  })

  it('answers null for no cookie, another cookie, or a value that is not a challenge id', () => {
    expect(challengeIdentifier(null)).toBeNull()
    expect(challengeIdentifier('better-auth.session_token=abc.def')).toBeNull()
    expect(challengeIdentifier('better-auth.two_factor=reset-password%3Aabc.sig')).toBeNull()
    expect(challengeIdentifier("better-auth.two_factor=2fa-x'%20or%201=1.sig")).toBeNull()
  })

  it('reads the key text out of an otpauth URI, in groups of four', () => {
    expect(manualKeyOf('otpauth://totp/Exchange%20of%20AI:a%40b.example?secret=JBSWY3DPEHPK3PXP&issuer=Exchange%20of%20AI')).toBe('JBSW Y3DP EHPK 3PXP')
    expect(manualKeyOf('otpauth://totp/x?issuer=y')).toBeNull()
  })
})

describe('staff sessions end (SEC-035, founder question 10)', () => {
  const T0 = isoMs('2026-09-24T09:00:00.000Z') as number
  it('ends after 30 minutes idle', () => {
    expect(shortSessionVerdict(T0, T0, T0 + IDLE_MS - 1)).toBe('touch')
    expect(shortSessionVerdict(T0, T0, T0 + IDLE_MS)).toBe('idle')
    expect(IDLE_MS).toBe(30 * 60 * 1000)
  })

  it('ends 12 hours after it began, however active', () => {
    expect(shortSessionVerdict(T0, T0 + ABSOLUTE_MS - 1000, T0 + ABSOLUTE_MS)).toBe('absolute')
    expect(ABSOLUTE_MS).toBe(12 * 60 * 60 * 1000)
  })

  it('touches the activity stamp at most once a minute; a missing stamp counts from creation', () => {
    expect(shortSessionVerdict(T0, T0, T0 + TOUCH_MS - 1)).toBe('fresh')
    expect(shortSessionVerdict(T0, T0, T0 + TOUCH_MS)).toBe('touch')
    expect(shortSessionVerdict(T0, null, T0 + IDLE_MS + 1)).toBe('idle')
    expect(shortSessionVerdict(null, null, T0)).toBe('fresh')
  })

  it('parses only an ISO instant', () => {
    expect(isoMs('2026-09-24T09:00:00Z')).toBe(T0)
    expect(isoMs('24/09/2026')).toBeNull()
    expect(isoMs(null)).toBeNull()
  })
})

describe('GOV4 freshness (SEC-015)', () => {
  it('365 days is fresh, 366 is stale, none is stale', () => {
    expect(prohibitionFresh(0)).toBe(true)
    expect(prohibitionFresh(365)).toBe(true)
    expect(prohibitionFresh(366)).toBe(false)
    expect(prohibitionFresh(null)).toBe(false)
  })
})

describe('a User-Agent in words (SEC-066, SEC-034)', () => {
  it('names the browser and the system', () => {
    expect(deviceLabel('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36')).toBe('Chrome · macOS')
    expect(deviceLabel('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36 Edg/128.0.0.0')).toBe('Edge · Windows')
    expect(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1')).toBe('Safari · iOS')
    expect(deviceLabel('Mozilla/5.0 (X11; Linux x86_64; rv:130.0) Gecko/20100101 Firefox/130.0')).toBe('Firefox · Linux')
    expect(deviceLabel('')).toBeNull()
    expect(deviceLabel('curl/8.4.0')).toBeNull()
  })

  it('keys a device by a short hash, never the header', () => {
    expect(deviceKey('curl/8.4.0')).toMatch(/^[0-9a-f]{16}$/)
    expect(deviceKey('a')).not.toBe(deviceKey('b'))
  })
})
