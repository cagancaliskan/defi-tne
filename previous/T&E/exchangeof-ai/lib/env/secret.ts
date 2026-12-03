/* The app's signing and hashing secrets, read in ONE place and refused when weak.

   Wave 0 round 4 (24 Sep 2026) found the auth secret was the public placeholder copied from
   `.env.example` ("change-me-32-bytes-hex"), with a second public constant as the code
   fallback. Anyone who knows a placeholder can sign a session cookie or a verification JWT
   for any user, so a weak secret is not a development convenience: it is an open door.

   The rule: a secret shorter than 32 characters, or equal to a known placeholder, is refused.
   Outside tests the process fails to start and says how to make one. Under vitest (which
   imports server modules without a `.env`) a random per-process secret is used instead, so
   no test can pass because it knows a constant. */
import { randomBytes, timingSafeEqual } from 'node:crypto'

import { isHardened, isLive } from './app-env'

export const MIN_SECRET_LENGTH = 32

/** Values that have been published in this repository and must never sign anything. */
export const PUBLIC_PLACEHOLDERS: ReadonlySet<string> = new Set([
  'change-me',
  'change-me-32-bytes-hex',
  'development-only-secret-not-for-production',
])

export function isWeakSecret(value: string | undefined | null): boolean {
  if (!value) return true
  const v = value.trim()
  return v.length < MIN_SECRET_LENGTH || PUBLIC_PLACEHOLDERS.has(v)
}

const perProcess = new Map<string, string>()

function underTest(): boolean {
  return process.env.VITEST !== undefined || process.env.NODE_ENV === 'test'
}

/** The named secret, or a thrown error that names the fix. */
export function requireSecret(name: string): string {
  const value = process.env[name]
  if (!isWeakSecret(value)) return (value as string).trim()
  if (underTest()) {
    let s = perProcess.get(name)
    if (!s) {
      s = randomBytes(32).toString('hex')
      perProcess.set(name, s)
    }
    return s
  }
  throw new Error(
    `${name} is missing, shorter than ${MIN_SECRET_LENGTH} characters, or a published placeholder. ` +
      `Generate one with: openssl rand -hex 32`,
  )
}

/** Constant-time comparison of a presented credential with the expected one. */
export function secretEquals(presented: string | null | undefined, expected: string): boolean {
  if (typeof presented !== 'string') return false
  const a = Buffer.from(presented, 'utf8')
  const b = Buffer.from(expected, 'utf8')
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

/* ── the boot check (SECURITY-R1 SEC-048) ────────────────────────────────────────────────

   `requireSecret` refuses a weak secret at the moment a module first asks for it, which can be
   the first request that happens to touch that path — or never, for a secret only a job reads.
   A production process should instead refuse to START with a weak or missing secret, an http
   base URL, or the demo clock switched on. `instrumentation.ts` calls `assertBootEnv()` from
   Next's `register()`, which runs once when the server starts (never during `next build`).

   "Production" here means a HARDENED tier — staging or production (lib/env/app-env.ts `isHardened`, Round 4 · Part 3,
   ADR-0017 §3 decision 1): staging is a deployed https environment with real secrets, and the same boot rules hold
   there. The e2e run is `next start` (NODE_ENV=production) with APP_ENV=dev, and is neither.

   The rules, hardened tiers only:
     · BETTER_AUTH_SECRET, REPORT_TOKEN_PEPPER, CRON_SECRET and UBO_NAME_KEY are each present,
       at least 32 characters, not a published placeholder — and no two are the same value
       (one leaked secret must not open a second door);
     · BETTER_AUTH_URL is https (an http base URL drops Better Auth's `__Secure-` cookie prefix
       and the Secure flag), and NEXT_PUBLIC_APP_URL, when set, is https too;
     · MOCK_CLOCK is not 1: it pins the business clock to CLOCK_EPOCH (lib/clock.ts), which in
       production would freeze every expiry, hold and deadline;
     · production only: TWO_STEP_ON_ALL_MOCK is not set at all. It turns two-step sign-in off in
       the staging tier on the all-mock bundle (lib/auth/mfa.ts `twoStepOffOnAllMock`; the
       founder, 19 Oct 2026, FREE-STACK P5: "Production can never use it"). The reader already
       ignores it outside staging; refusing to start makes a copied variable loud, not silent. */

/** The secrets a production process must hold. */
export const BOOT_SECRETS = ['BETTER_AUTH_SECRET', 'REPORT_TOKEN_PEPPER', 'CRON_SECRET', 'UBO_NAME_KEY'] as const

type Env = Readonly<Record<string, string | undefined>>

/** A hardened tier (staging or production): the name predates the tiers and is kept, because Test tools, the boot
 *  check, the audit ship target and the client's missing-message rule all ask it and all mean "not a dev environment".
 *  The tier itself is lib/env/app-env.ts. */
export function isProductionEnv(env: Env = process.env): boolean {
  return isHardened(env)
}

function isHttpsUrl(v: string | undefined): boolean {
  if (!v) return false
  try {
    return new URL(v).protocol === 'https:'
  } catch {
    return false
  }
}

/** Every reason this environment may not start in production. Empty outside production. Pure:
 *  names the variables, never echoes a value. */
export function bootEnvProblems(env: Env = process.env): string[] {
  if (!isProductionEnv(env)) return []
  const problems: string[] = []
  for (const name of BOOT_SECRETS) {
    if (isWeakSecret(env[name])) problems.push(`${name} is missing, shorter than ${MIN_SECRET_LENGTH} characters, or a published placeholder`)
  }
  const present = BOOT_SECRETS.filter((n) => !isWeakSecret(env[n]))
  for (let i = 0; i < present.length; i++) {
    for (let j = i + 1; j < present.length; j++) {
      if (env[present[i]]!.trim() === env[present[j]]!.trim()) problems.push(`${present[i]} and ${present[j]} hold the same value; each secret must be its own`)
    }
  }
  if (!isHttpsUrl(env.BETTER_AUTH_URL)) problems.push('BETTER_AUTH_URL must be an https URL in production')
  if (env.NEXT_PUBLIC_APP_URL !== undefined && env.NEXT_PUBLIC_APP_URL !== '' && !isHttpsUrl(env.NEXT_PUBLIC_APP_URL)) problems.push('NEXT_PUBLIC_APP_URL must be an https URL in production')
  if (env.MOCK_CLOCK === '1') problems.push('MOCK_CLOCK=1 pins the business clock and is refused in production')
  // The name is lib/auth/mfa.ts TWO_STEP_ALL_MOCK_SWITCH, written here as a literal: this module may not import that one.
  if (isLive(env) && env.TWO_STEP_ON_ALL_MOCK !== undefined && env.TWO_STEP_ON_ALL_MOCK !== '') {
    problems.push('TWO_STEP_ON_ALL_MOCK is set; it turns two-step sign-in off in staging only and is refused in production')
  }
  return problems
}

/** Throws, naming every problem, when a production process may not start. */
export function assertBootEnv(env: Env = process.env): void {
  const problems = bootEnvProblems(env)
  if (problems.length === 0) return
  throw new Error(`Refusing to start in production:\n  · ${problems.join('\n  · ')}\nGenerate a secret with: openssl rand -hex 32`)
}
