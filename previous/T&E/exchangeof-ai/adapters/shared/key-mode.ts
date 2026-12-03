/* THE KEY-MODE GUARD (Round 4 · Part 3 · Stage A, lane L1; ADR-0017 §3 decision 1: "a key-mode guard refuses live keys
   in staging and test keys in production").

   Staging is a rehearsal with real vendors in their sandboxes: a live Stripe key there would move real money in a
   venue whose data is not real. Production is the venue: a test key there would accept a payment that never happens.
   Each vendor marks its keys differently, so the guard knows each vendor's marks. A key it cannot classify is
   `unknown`: refused in both hardened tiers for a vendor that marks its keys (fail closed), and allowed for a vendor
   that has no test/live mark at all (its sandbox is a different base URL, which the http allowlist pins instead). Dev
   accepts test and unknown keys and refuses live ones: a developer's machine never holds a live key.

   Never logs, returns or throws the value: `KeyModeError` names the VARIABLE, the tier and the mode. */
import { KeyModeError } from '@/adapters/errors'
import { appEnv, type Tier } from '@/lib/env/app-env'

export type KeyMode = 'live' | 'test' | 'unknown'

/** How each vendor marks a key, by the variable that holds it. A vendor absent here has no mark in the key itself. */
const MARKS: Readonly<Record<string, (value: string) => KeyMode>> = {
  // Stripe: sk_live_/rk_live_ and sk_test_/rk_test_; webhook secrets (whsec_) carry no mode.
  STRIPE_SECRET_KEY: (v) => (/^(sk|rk)_live_/.test(v) ? 'live' : /^(sk|rk)_test_/.test(v) ? 'test' : 'unknown'),
  // iyzico: sandbox keys are issued with a `sandbox-` prefix; the live ones have none.
  IYZICO_API_KEY: (v) => (/^sandbox-/.test(v) ? 'test' : v.length > 0 ? 'live' : 'unknown'),
  // Sumsub: app tokens are `sbx:` (sandbox) or `prd:` (production).
  SUMSUB_APP_TOKEN: (v) => (/^prd:/.test(v) ? 'live' : /^sbx:/.test(v) ? 'test' : 'unknown'),
}

/** The variables the guard knows how to read. */
export const KEY_MODE_VARIABLES: readonly string[] = Object.keys(MARKS)

/** The mode of a key held in `variable`. Pure; the value is read, classified and dropped. */
export function keyModeOf(variable: string, value: string): KeyMode {
  const mark = MARKS[variable]
  return mark ? mark(value.trim()) : 'unknown'
}

/** Whether `tier` accepts a key of `mode` for a variable whose vendor marks its keys (`marked`). */
export function tierAccepts(tier: Tier, mode: KeyMode, marked: boolean): boolean {
  if (tier === 'production') return mode === 'live' || (mode === 'unknown' && !marked)
  if (tier === 'staging') return mode === 'test' || (mode === 'unknown' && !marked)
  return mode !== 'live'
}

/** Throw `KeyModeError` unless the key in `variable` is of a mode this tier accepts. Call it where the real adapter
 *  first reads the variable (once per process is enough). */
export function assertKeyMode(variable: string, value: string, env: Readonly<Record<string, string | undefined>> = process.env): void {
  const tier = appEnv(env)
  const mode = keyModeOf(variable, value)
  if (!tierAccepts(tier, mode, variable in MARKS)) throw new KeyModeError(variable, tier, mode)
}
