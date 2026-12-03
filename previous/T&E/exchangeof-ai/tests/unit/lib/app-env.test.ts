/* The tier (lib/env/app-env.ts; Round 4 · Part 3 · Stage A, lane L1; ADR-0017 §3 decision 1). */
import { describe, expect, it } from 'vitest'

import { appEnv, isHardened, isLive, isStaging } from '@/lib/env/app-env'
import { isProductionEnv } from '@/lib/env/secret'
import { demoClockOn } from '@/lib/clock'
import { productionEnv } from '@/lib/auth/mfa'

describe('APP_ENV is the tier', () => {
  it('reads dev, staging and production, trimmed and in any case', () => {
    expect(appEnv({ APP_ENV: 'dev' })).toBe('dev')
    expect(appEnv({ APP_ENV: ' staging ' })).toBe('staging')
    expect(appEnv({ APP_ENV: 'PRODUCTION' })).toBe('production')
  })

  it('unset or empty: the build decides, failing closed on a production build', () => {
    expect(appEnv({})).toBe('dev')
    expect(appEnv({ NODE_ENV: 'development' })).toBe('dev')
    expect(appEnv({ NODE_ENV: 'production' })).toBe('production')
    // .env.example ships APP_ENV commented; an empty line is unset (P3-CONTRACTS, L0).
    expect(appEnv({ APP_ENV: '', NODE_ENV: 'production' })).toBe('production')
    expect(appEnv({ APP_ENV: '   ', NODE_ENV: 'test' })).toBe('dev')
  })

  it('an unknown word reads as unset: a typo on a deployment is still production', () => {
    expect(appEnv({ APP_ENV: 'prod', NODE_ENV: 'production' })).toBe('production')
    expect(appEnv({ APP_ENV: 'test', NODE_ENV: 'test' })).toBe('dev')
  })

  it('the e2e run (next start, APP_ENV=dev) is dev', () => {
    const e2e = { NODE_ENV: 'production', APP_ENV: 'dev' }
    expect(appEnv(e2e)).toBe('dev')
    expect(isHardened(e2e)).toBe(false)
    expect(isLive(e2e)).toBe(false)
  })

  it('hardened is staging and production; live is production; the chip is staging', () => {
    expect([isHardened({ APP_ENV: 'dev' }), isHardened({ APP_ENV: 'staging' }), isHardened({ APP_ENV: 'production' })]).toEqual([false, true, true])
    expect([isLive({ APP_ENV: 'dev' }), isLive({ APP_ENV: 'staging' }), isLive({ APP_ENV: 'production' })]).toEqual([false, false, true])
    expect([isStaging({ APP_ENV: 'dev' }), isStaging({ APP_ENV: 'staging' }), isStaging({ APP_ENV: 'production' })]).toEqual([false, true, false])
  })
})

describe('the call sites ask the tier', () => {
  it('the boot rules, Test tools and the MFA policy hold in both hardened tiers', () => {
    for (const env of [{ APP_ENV: 'staging' }, { APP_ENV: 'production' }, { NODE_ENV: 'production' }]) {
      expect(isProductionEnv(env), JSON.stringify(env)).toBe(true)
      expect(productionEnv(env), JSON.stringify(env)).toBe(true)
    }
    expect(isProductionEnv({ APP_ENV: 'dev', NODE_ENV: 'production' })).toBe(false)
  })

  it('the demo clock runs in dev only', () => {
    expect(demoClockOn({ MOCK_CLOCK: '1', APP_ENV: 'dev' })).toBe(true)
    expect(demoClockOn({ MOCK_CLOCK: '1', APP_ENV: 'staging' })).toBe(false)
    expect(demoClockOn({ MOCK_CLOCK: '1', APP_ENV: 'production' })).toBe(false)
    expect(demoClockOn({ MOCK_CLOCK: '1', NODE_ENV: 'production', APP_ENV: 'dev' })).toBe(true)
  })
})
