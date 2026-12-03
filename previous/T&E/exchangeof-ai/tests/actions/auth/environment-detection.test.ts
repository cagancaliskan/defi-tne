/* "Is this production?" — `isProduction()` in lib/auth/server.ts.

   The regression this file exists for: the question was once answered from `NODE_ENV` alone.
   `next start` REQUIRES `NODE_ENV=production` to serve a production build, and that is exactly
   what the journeys run against (`playwright.config.ts`: `pnpm build && pnpm start -p 3100`
   with every `MOCK_*` on, the clock pinned to CLOCK_EPOCH and `APP_ENV='dev'`). Read that way,
   every journey run was "production" to this module while it was a dev environment to the
   rest of the build.

   `lib/env/app-env.ts` (`appEnv`: `APP_ENV` first, `NODE_ENV` as the fallback) is the convention the
   rest of the build uses for exactly this question — `adapters/select.ts` (which refuses a mock in a
   production ENVIRONMENT at call time) and `lib/db/withSession.ts` (`app.env`, which
   `ops.clock_override`'s trigger reads before it allows the clock to move). Asking it the
   same way here is what makes those three agree.

   Nothing is loosened, and the cases below are the proof: a deployment that leaves `APP_ENV`
   unset, or sets it to `production`, is still production.

   `lib/auth/server.ts` builds Better Auth at module scope, so the heavy edges are mocked —
   the function under test reads `process.env` and nothing else. */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db/client', () => ({ authSql: () => ({}) }))
vi.mock('drizzle-orm/postgres-js', () => ({ drizzle: () => ({}) }))
vi.mock('better-auth', () => ({ betterAuth: () => ({}) }))
vi.mock('better-auth/adapters/drizzle', () => ({ drizzleAdapter: () => ({}) }))
vi.mock('better-auth/next-js', () => ({ nextCookies: () => ({ id: 'next-cookies' }) }))

import { isProduction } from '@/lib/auth/server'

type Env = Record<string, string | undefined>

const KEYS = ['APP_ENV', 'NODE_ENV'] as const

let saved: Env = {}

function setEnv(values: Env): void {
  for (const key of KEYS) {
    const value = values[key]
    if (value === undefined) delete (process.env as Env)[key]
    else (process.env as Env)[key] = value
  }
}

beforeEach(() => {
  saved = Object.fromEntries(KEYS.map((k) => [k, (process.env as Env)[k]]))
})

afterEach(() => {
  setEnv(saved)
})

/* The environment playwright.config.ts's `webServer` actually starts the journeys with.
   Restated here rather than imported (the config's `mockEnv` is a local), and pinned to the
   file below so a change there cannot quietly make this test describe a different run. */
const JOURNEY_ENV: Env = { NODE_ENV: 'production', APP_ENV: 'dev' }

describe('isProduction under the journeys’ own environment', () => {
  it('is false: a production BUILD running as a dev ENVIRONMENT is not production', () => {
    setEnv(JOURNEY_ENV)
    expect(isProduction()).toBe(false)
  })

  it('reads the same environment the mock factory and withSession read', () => {
    const config = readFileSync(fileURLToPath(new URL('../../../playwright.config.ts', import.meta.url)), 'utf8')
    expect(config).toContain("NODE_ENV: 'production'")
    expect(config).toContain("APP_ENV: 'dev'")

    // Since Round 4 · Part 3 the question has one home, lib/env/app-env.ts (APP_ENV first, NODE_ENV the fallback), and
    // the adapter switchboard and this module both ask it.
    const select = readFileSync(fileURLToPath(new URL('../../../adapters/select.ts', import.meta.url)), 'utf8')
    expect(select).toContain("import { appEnv, type Tier } from '@/lib/env/app-env'")
    const server = readFileSync(fileURLToPath(new URL('../../../lib/auth/server.ts', import.meta.url)), 'utf8')
    expect(server).toMatch(/export function isProduction\(\): boolean \{\s*return isHardened\(\)/)
  })
})

describe('isProduction stays true where it must', () => {
  it('is true on a deployment that leaves APP_ENV unset', () => {
    setEnv({ NODE_ENV: 'production', APP_ENV: undefined })
    expect(isProduction()).toBe(true)
  })

  it('is true on a deployment that says APP_ENV=production', () => {
    setEnv({ NODE_ENV: 'production', APP_ENV: 'production' })
    expect(isProduction()).toBe(true)
  })

  it('is false in a development environment', () => {
    setEnv({ NODE_ENV: 'development', APP_ENV: 'dev' })
    expect(isProduction()).toBe(false)
  })
})
