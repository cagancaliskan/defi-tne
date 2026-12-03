/* THE TIER (Round 4 · Part 3 · Stage A, lane L1; ADR-0017 §3 decision 1; plan "PART 3", "Adapter selection").

   One question, asked one way: which environment is this process running AS? Three answers, and nothing else:

     · `dev`        — a developer's machine, the test suites and the end-to-end run. Mocks are the default, the demo clock
                      may be switched on, Test tools exist, a missing message throws.
     · `staging`    — the second Vercel project on its own Neon project (deviation 6). HARDENED: real secrets, https, no
                      demo clock, no Test tools, every adapter switch named out loud (a vendor not yet connected is an
                      explicit `mock`). Test keys only (adapters/shared/key-mode.ts).
     · `production` — the live venue. Hardened, and LIVE: live keys only, the mock schema dropped (migrations 1201/1203),
                      so a `mock` adapter there is refused at call time (adapters/index.ts).

   HOW `APP_ENV` IS READ. Trimmed and lower-cased; `dev`, `staging` and `production` are the tier. Empty or unset means
   "the build decides": `next start` REQUIRES `NODE_ENV=production`, so a deployment that forgot `APP_ENV` is production —
   fail closed — and every other process is dev. A value that is none of the three is read the same way as unset (a typo
   on a deployment is still production; `APP_ENV=test` under vitest is dev). The e2e run is `next start` with
   `APP_ENV=dev` (playwright.config.ts): a production BUILD running as a dev ENVIRONMENT, which is why this reads
   `APP_ENV` first and `NODE_ENV` only as the fallback. `.env.example` keeps `APP_ENV` commented, and an empty line is
   unset here (P3-CONTRACTS, L0: "lib/env/app-env.ts must trim and treat '' as unset").

   `scripts/env-check.ts` reads an unset `APP_ENV` as dev on purpose: it asks which NAMES a tier needs, of an operator who
   names the tier. This module asks what the running process must refuse, so it falls back to the build.

   No imports and no server-only API: lib/clock.ts (imported by client code) asks it. In the browser `process.env.APP_ENV`
   is undefined and `NODE_ENV` is inlined by Next, so a client bundle answers the build's tier, which is only ever used to
   decide what NOT to show. */

export const TIERS = ['dev', 'staging', 'production'] as const
export type Tier = (typeof TIERS)[number]

type Env = Readonly<Record<string, string | undefined>>

/** The tier this process runs as. */
export function appEnv(env: Env = process.env): Tier {
  const raw = (env.APP_ENV ?? '').trim().toLowerCase()
  if ((TIERS as readonly string[]).includes(raw)) return raw as Tier
  return env.NODE_ENV === 'production' ? 'production' : 'dev'
}

/** Staging or production: real secrets, https, no demo clock, no Test tools, no dev-only rail item. */
export function isHardened(env: Env = process.env): boolean {
  return appEnv(env) !== 'dev'
}

/** Production only: live keys, no mock schema, real money. */
export function isLive(env: Env = process.env): boolean {
  return appEnv(env) === 'production'
}

/** The staging tier (the shell's "Staging" chip). */
export function isStaging(env: Env = process.env): boolean {
  return appEnv(env) === 'staging'
}
