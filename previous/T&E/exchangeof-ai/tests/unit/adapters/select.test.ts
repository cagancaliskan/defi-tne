/* Which implementation answers for each adapter: the tier × switch table (adapters/select.ts; Round 4 · Part 3 · Stage
   A, lane L1; ADR-0017 §3 decision 1). */
import { describe, expect, it } from 'vitest'

import { AdapterSwitchError } from '@/adapters/errors'
import { ADAPTER_NAMES, MOCK_ALIAS, VOCABULARY, adapterModes, adapterSwitch, everyAdapterExplicitlyMock, everyAdapterMock, isMock, selectAdapter, type AdapterName } from '@/adapters/select'
import { MOCK_ADAPTER_FLAGS } from '@/adapters/types'
import { appEnv } from '@/lib/env/app-env'
import { ADAPTERS, checkEnv } from '../../../scripts/env-check'

type Env = Record<string, string | undefined>
const modeOf = (name: AdapterName, env: Env) => {
  const s = selectAdapter(name, env)
  return 'refused' in s ? `refused:${s.refused.reason}` : s.mode
}
const NONE: Env = {}
const ALL_MOCK: Env = Object.fromEntries(ADAPTER_NAMES.map((n) => [adapterSwitch(n), 'mock']))

describe('the fourteen switches', () => {
  it('are env-check\'s fourteen, with the same dev-only aliases, in the same order', () => {
    expect(ADAPTER_NAMES.map(adapterSwitch)).toEqual(ADAPTERS.map(([a]) => a))
    expect(ADAPTER_NAMES.map((n) => MOCK_ALIAS[n])).toEqual(ADAPTERS.map(([, alias]) => alias))
    expect(ADAPTER_NAMES.map((n) => MOCK_ALIAS[n])).toEqual([...MOCK_ADAPTER_FLAGS])
  })

  it('speak mock|real, except e-signature: mock|first_party|qualified (deviation 7)', () => {
    for (const n of ADAPTER_NAMES) expect(VOCABULARY[n], n).toEqual(n === 'ESIGN' ? ['mock', 'first_party', 'qualified'] : ['mock', 'real'])
  })
})

describe('tier × switch', () => {
  const tiers = { dev: { APP_ENV: 'dev' }, staging: { APP_ENV: 'staging' }, production: { APP_ENV: 'production' } } as const

  it.each(ADAPTER_NAMES.map((n) => [n]))('%s: unset is the mock in dev and refused (switch_missing) when hardened', (n) => {
    expect(modeOf(n, { ...NONE, ...tiers.dev })).toBe('mock')
    expect(modeOf(n, { ...NONE, ...tiers.staging })).toBe('refused:switch_missing')
    expect(modeOf(n, { ...NONE, ...tiers.production })).toBe('refused:switch_missing')
  })

  it.each(ADAPTER_NAMES.map((n) => [n]))('%s: an explicit mock is the mock in dev and staging, refused in production', (n) => {
    const sw = { [adapterSwitch(n)]: 'mock' }
    expect(modeOf(n, { ...sw, ...tiers.dev })).toBe('mock')
    expect(modeOf(n, { ...sw, ...tiers.staging })).toBe('mock')
    expect(modeOf(n, { ...sw, ...tiers.production })).toBe('refused:mock_in_production')
  })

  it.each(ADAPTER_NAMES.filter((n) => n !== 'ESIGN').map((n) => [n]))('%s: real is real in every tier', (n) => {
    for (const t of Object.values(tiers)) expect(modeOf(n, { [adapterSwitch(n)]: 'real', ...t })).toBe('real')
  })

  it('ESIGN: first_party and qualified in every tier; real is not a word it knows', () => {
    for (const t of Object.values(tiers)) {
      expect(modeOf('ESIGN', { ADAPTER_ESIGN: 'first_party', ...t })).toBe('first_party')
      expect(modeOf('ESIGN', { ADAPTER_ESIGN: 'qualified', ...t })).toBe('qualified')
      expect(modeOf('ESIGN', { ADAPTER_ESIGN: 'real', ...t })).toBe('refused:switch_invalid')
    }
    expect(modeOf('PAYMENTS', { ADAPTER_PAYMENTS: 'first_party', APP_ENV: 'dev' })).toBe('refused:switch_invalid')
  })

  it('a word outside the vocabulary is refused in every tier; the switch is trimmed and case-blind', () => {
    for (const t of Object.values(tiers)) expect(modeOf('FX', { ADAPTER_FX: 'sandbox', ...t })).toBe('refused:switch_invalid')
    expect(modeOf('FX', { ADAPTER_FX: ' Real ', APP_ENV: 'dev' })).toBe('real')
    expect(modeOf('FX', { ADAPTER_FX: '   ', APP_ENV: 'dev' })).toBe('mock')
  })

  it('MOCK_*=1 is the dev-only alias: reported as such in dev, ignored when hardened, and the switch wins', () => {
    expect(selectAdapter('PAYMENTS', { MOCK_PAYMENTS: '1', APP_ENV: 'dev' })).toMatchObject({ mode: 'mock', source: 'alias' })
    expect(selectAdapter('PAYMENTS', { APP_ENV: 'dev' })).toMatchObject({ mode: 'mock', source: 'default' })
    expect(selectAdapter('SECRETS', { MOCK_SECRET_STORE: '1', APP_ENV: 'dev' })).toMatchObject({ mode: 'mock', source: 'alias' })
    expect(modeOf('PAYMENTS', { MOCK_PAYMENTS: '1', APP_ENV: 'staging' })).toBe('refused:switch_missing')
    expect(selectAdapter('PAYMENTS', { MOCK_PAYMENTS: '1', ADAPTER_PAYMENTS: 'real', APP_ENV: 'dev' })).toMatchObject({ mode: 'real', source: 'switch' })
  })

  it('the e2e run (NODE_ENV=production, APP_ENV=dev, every switch mock) is all mock; a forgotten APP_ENV on a production build is not', () => {
    const e2e = { ...ALL_MOCK, NODE_ENV: 'production', APP_ENV: 'dev' }
    expect(everyAdapterMock(e2e)).toBe(true)
    expect(everyAdapterMock({ ...ALL_MOCK, NODE_ENV: 'production' })).toBe(false)
    expect(Object.values(adapterModes({ ...ALL_MOCK, NODE_ENV: 'production' }))).toEqual(ADAPTER_NAMES.map(() => 'refused'))
  })

  it('everyAdapterExplicitlyMock: each switch said out loud (switch or dev alias), never by the dev default', () => {
    const aliases = Object.fromEntries(ADAPTER_NAMES.map((n) => [MOCK_ALIAS[n], '1']))
    expect(everyAdapterExplicitlyMock({ ...ALL_MOCK, APP_ENV: 'dev' })).toBe(true)
    expect(everyAdapterExplicitlyMock({ ...aliases, APP_ENV: 'dev' })).toBe(true)
    expect(everyAdapterExplicitlyMock({ ...ALL_MOCK, APP_ENV: 'staging' })).toBe(true)
    expect(everyAdapterMock({ APP_ENV: 'dev' })).toBe(true)
    expect(everyAdapterExplicitlyMock({ APP_ENV: 'dev' })).toBe(false)
    expect(everyAdapterExplicitlyMock({ ...aliases, MOCK_FX: '0', APP_ENV: 'dev' })).toBe(false)
    expect(everyAdapterExplicitlyMock({ ...ALL_MOCK, ADAPTER_FX: 'real', APP_ENV: 'dev' })).toBe(false)
    expect(everyAdapterExplicitlyMock({ ...aliases, APP_ENV: 'staging' })).toBe(false)
    expect(everyAdapterExplicitlyMock({ ...ALL_MOCK, APP_ENV: 'production' })).toBe(false)
  })

  it('a refusal carries the switch name and its reason, never the value', () => {
    const s = selectAdapter('KYB', { ADAPTER_KYB: 'zz-a-value-to-keep-out', APP_ENV: 'dev' })
    expect('refused' in s).toBe(true)
    if ('refused' in s) {
      expect(s.refused).toBeInstanceOf(AdapterSwitchError)
      expect(s.refused.adapter).toBe('ADAPTER_KYB')
      expect(s.refused.message).not.toContain('zz-a-value-to-keep-out')
    }
    expect(isMock('KYB', { APP_ENV: 'dev' })).toBe(true)
    expect(isMock('KYB', { APP_ENV: 'dev', ADAPTER_KYB: 'real' })).toBe(false)
  })
})

describe('pnpm env:check catches, before the deploy, everything the runtime refuses at call time', () => {
  const BASICS = { DATABASE_URL: 'x', DATABASE_AUTH_URL: 'x', DATABASE_MIGRATOR_URL: 'x', BETTER_AUTH_URL: 'x', BETTER_AUTH_SECRET: 'a'.repeat(40), REPORT_TOKEN_PEPPER: 'b'.repeat(40), UBO_NAME_KEY: 'c'.repeat(40) }
  const WORDS: (string | undefined)[] = [undefined, '', 'mock', ' Mock ', 'real', 'first_party', 'qualified', 'sandbox']

  it.each(['dev', 'staging', 'production'] as const)('%s: a switch the runtime refuses (switch_missing, switch_invalid, mock_in_production) is an env:check failure, and nothing else is', (tier) => {
    for (const n of ADAPTER_NAMES) {
      for (const word of WORDS) {
        const env: Env = { ...BASICS, APP_ENV: tier, ...(word === undefined ? {} : { [adapterSwitch(n)]: word }) }
        const refused = 'refused' in selectAdapter(n, env)
        const failed = checkEnv(env, tier).failures.some((f) => f.name === adapterSwitch(n))
        expect(failed, `${tier} ${n} ${JSON.stringify(word)}`).toBe(refused)
      }
    }
  })

  it('reads APP_ENV as the runtime does (trimmed, lower-cased), and fails a word that is not a tier instead of reading it as dev', () => {
    const base: Env = { ...BASICS, ...Object.fromEntries(ADAPTER_NAMES.map((n) => [adapterSwitch(n), 'mock'])) }
    expect(checkEnv({ ...base, APP_ENV: 'Production' }).tier).toBe('production')
    expect(appEnv({ APP_ENV: 'Production' })).toBe('production')
    expect(checkEnv({ ...base, APP_ENV: ' Staging ' }).tier).toBe('staging')
    for (const typo of ['prod', 'stage', 'live']) {
      const r = checkEnv({ ...base, APP_ENV: typo })
      expect(r.failures.map((f) => f.name), typo).toEqual(['APP_ENV'])
      expect(r.failures[0]?.verdict).toBe('invalid')
    }
    expect(checkEnv({ ...base, APP_ENV: 'prod' }, 'production').failures.map((f) => f.name)).toContain('APP_ENV')
    expect(checkEnv({ ...base, APP_ENV: 'dev' }).failures).toEqual([])
  })
})
