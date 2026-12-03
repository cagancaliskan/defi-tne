/* WHICH IMPLEMENTATION ANSWERS FOR EACH ADAPTER (Round 4 · Part 3 · Stage A, lane L1; ADR-0017 §3 decision 1; plan
   "PART 3", "Adapter selection").

   Fourteen switches, one per system outside T&E, each read by name: `ADAPTER_<NAME>=mock|real`, except e-signature,
   which has its own vocabulary — `ADAPTER_ESIGN=mock|first_party|qualified` (deviation 7, decision 8: there is no
   vendor to be `real` about; `mock` while the mock stands). The tier (lib/env/app-env.ts) decides what an unset
   switch means and what a `mock` may do:

                     unset                      MOCK_<X>=1 (alias)    mock                  real / first_party / qualified
     dev             mock (the default)         mock                  mock                  that implementation
     staging         refused: switch_missing    ignored               mock, said out loud   that implementation
     production      refused: switch_missing    ignored               refused: mock_in_…    that implementation

   A refusal is NOT thrown here and NOT thrown at boot: `adapters()` always builds, and the one adapter that cannot
   answer throws its named error (adapters/errors.ts) when it is CALLED — so a staging deployment with one vendor
   switched on early still serves every page that does not need that vendor, and `pnpm env:check` is where a missing
   switch is caught before a deploy. A value outside the vocabulary is `switch_invalid` in every tier.

   scripts/env-check.ts keeps its own copy of the fourteen names with their aliases (`ADAPTERS`), because it must run
   without the app's path aliases; tests/unit/adapters/select.test.ts holds the two lists equal. Pure: reads only the
   environment it is handed. */
import { AdapterSwitchError } from '@/adapters/errors'
import { MOCK_ADAPTER_FLAGS, type MockAdapterFlag } from '@/adapters/types'
import { appEnv, type Tier } from '@/lib/env/app-env'

/** The fourteen adapters, in `MOCK_ADAPTER_FLAGS` order. */
export const ADAPTER_NAMES = [
  'PROVIDERS', 'SECRETS', 'KYB', 'SANCTIONS', 'DOMAIN_PROOF', 'LIVENESS', 'ESIGN', 'PAYMENTS', 'INVOICING', 'MAILER',
  'PAGER', 'FX', 'BLOBS', 'ATTESTATION',
] as const
export type AdapterName = (typeof ADAPTER_NAMES)[number]

/** `ADAPTER_<NAME>`, the switch each adapter is chosen by. */
export type AdapterSwitch = `ADAPTER_${AdapterName}`
export const adapterSwitch = (name: AdapterName): AdapterSwitch => `ADAPTER_${name}`

/** The dev-only `MOCK_*` alias each switch still honours (`SECRETS` was `MOCK_SECRET_STORE`). */
export const MOCK_ALIAS: Readonly<Record<AdapterName, MockAdapterFlag>> = Object.fromEntries(
  ADAPTER_NAMES.map((name, i) => [name, MOCK_ADAPTER_FLAGS[i]]),
) as Record<AdapterName, MockAdapterFlag>

/** What a switch may say. */
export type AdapterMode = 'mock' | 'real' | 'first_party' | 'qualified'

export const VOCABULARY: Readonly<Record<AdapterName, readonly AdapterMode[]>> = Object.fromEntries(
  ADAPTER_NAMES.map((name) => [name, name === 'ESIGN' ? (['mock', 'first_party', 'qualified'] as const) : (['mock', 'real'] as const)]),
) as unknown as Record<AdapterName, readonly AdapterMode[]>

export type Selection =
  | { name: AdapterName; mode: AdapterMode; source: 'switch' | 'alias' | 'default' }
  | { name: AdapterName; refused: AdapterSwitchError }

type Env = Readonly<Record<string, string | undefined>>

/** The implementation chosen for one adapter in this environment. */
export function selectAdapter(name: AdapterName, env: Env = process.env): Selection {
  const tier: Tier = appEnv(env)
  const sw = adapterSwitch(name)
  const raw = (env[sw] ?? '').trim().toLowerCase()
  let mode: AdapterMode
  let source: 'switch' | 'alias' | 'default'
  if (raw !== '') {
    if (!(VOCABULARY[name] as readonly string[]).includes(raw)) {
      return { name, refused: new AdapterSwitchError(sw, 'switch_invalid', `expected ${VOCABULARY[name].join(' | ')}`) }
    }
    mode = raw as AdapterMode
    source = 'switch'
  } else if (tier === 'dev') {
    // The dev default is the mock; `MOCK_<X>=1` says so explicitly and is reported as such.
    mode = 'mock'
    source = (env[MOCK_ALIAS[name]] ?? '').trim() === '1' ? 'alias' : 'default'
  } else {
    return { name, refused: new AdapterSwitchError(sw, 'switch_missing', `the ${tier} tier names every adapter switch; MOCK_* is a dev-only alias`) }
  }
  if (mode === 'mock' && tier === 'production') {
    return { name, refused: new AdapterSwitchError(sw, 'mock_in_production', 'production drops the mock schema (migrations 1201, 1203)') }
  }
  return { name, mode, source }
}

/** Every adapter's selection. */
export function selectAll(env: Env = process.env): Record<AdapterName, Selection> {
  return Object.fromEntries(ADAPTER_NAMES.map((n) => [n, selectAdapter(n, env)])) as Record<AdapterName, Selection>
}

/** Each adapter's mode as a word, or `refused` — for /admin/tools, the health route and the logs. Never a value. */
export function adapterModes(env: Env = process.env): Record<AdapterName, AdapterMode | 'refused'> {
  return Object.fromEntries(
    ADAPTER_NAMES.map((n) => {
      const s = selectAdapter(n, env)
      return [n, 'refused' in s ? 'refused' : s.mode]
    }),
  ) as Record<AdapterName, AdapterMode | 'refused'>
}

/** True when this adapter answers from the mock in this environment. */
export function isMock(name: AdapterName, env: Env = process.env): boolean {
  const s = selectAdapter(name, env)
  return !('refused' in s) && s.mode === 'mock'
}

/** True when every adapter answers from the mock (dev and e2e; never production). An unset dev switch counts: it
 *  IS the mock. */
export function everyAdapterMock(env: Env = process.env): boolean {
  return ADAPTER_NAMES.every((n) => isMock(n, env))
}

/** True when every adapter is SAID to be the mock — `ADAPTER_<NAME>=mock`, or the dev alias `MOCK_<X>=1` — and none
 *  is the mock only by the dev default. The question lib/auth/personal-texts.ts asks: a build that runs on the mocks
 *  on purpose, the bundle `.env.example` and playwright.config.ts name switch by switch, not a process that merely
 *  forgot to set one. Never true in production (a mock there is refused). */
export function everyAdapterExplicitlyMock(env: Env = process.env): boolean {
  return ADAPTER_NAMES.every((n) => {
    const s = selectAdapter(n, env)
    return !('refused' in s) && s.mode === 'mock' && s.source !== 'default'
  })
}
