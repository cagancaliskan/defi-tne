#!/usr/bin/env tsx
/* `pnpm tsx scripts/smoke.ts [<origin>] --tier staging|production` — the check after every deploy (Round 4 · Part 3 ·
   Stage A, lane L8; ADR-0017 §3 decision 13; .github/workflows/deploy.yml's last step; CONNECT LIST rows 1 and 2).

   Against T&E's OWN deployment — the origin given, else BETTER_AUTH_URL (the app's public origin, https off loopback) —
   and nothing else; it prints no body, and the one secret it may read is sent to the origin it checks and nowhere else:
   VERCEL_AUTOMATION_BYPASS_SECRET (optional), Vercel's Protection Bypass for Automation, goes as the
   `x-vercel-protection-bypass` header so the check can reach a STAGED deployment's own URL, which Deployment
   Protection closes to strangers (the workflow smokes that URL before `vercel promote` moves the domain). The public
   origin needs none. The secret is never printed.

     1. GET /api/health answers 200 with status `ok`, the tier the workflow deployed, and the migration head and count
        the checkout has on disk (the database is exactly as migrated, no more and no less);
     2. GET /en/login answers 200 with the house CSP (`connect-src 'self'`): the app renders and keeps rule 8;
     3. GET /api/jobs/retention without the cron secret answers 401: the job routes are closed;
     4. GET / redirects to a locale.

   Exit 0 when all four hold; otherwise each failure is printed by name and the exit code is 1 (the workflow then fails
   and runbooks/rollback.md says what to do). */
import 'dotenv/config'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { migrationFiles } from '../lib/db/migrate'
import { TIERS, type Tier } from '../lib/env/app-env'

export type SmokeExpect = { tier: Tier; head: string; applied: number }

/** What is wrong with a /api/health body, as short sentences. Pure. */
export function judgeHealth(status: number, body: unknown, expect: SmokeExpect): string[] {
  const out: string[] = []
  if (status !== 200) out.push(`/api/health answered ${status}, not 200`)
  const b = (body ?? {}) as { status?: unknown; tier?: unknown; database?: unknown; migrations?: { head?: unknown; applied?: unknown }; adapters?: Record<string, unknown> }
  if (b.status !== 'ok') out.push(`/api/health status is ${JSON.stringify(b.status)}, not "ok"`)
  if (b.tier !== expect.tier) out.push(`/api/health tier is ${JSON.stringify(b.tier)}, not "${expect.tier}"`)
  if (b.database !== 'ok') out.push('/api/health says the database did not answer')
  if (b.migrations?.head !== expect.head) out.push(`the migration head is ${JSON.stringify(b.migrations?.head)}, the checkout's is "${expect.head}"`)
  if (b.migrations?.applied !== expect.applied) out.push(`${JSON.stringify(b.migrations?.applied)} migrations applied, the checkout has ${expect.applied}`)
  const refused = Object.entries(b.adapters ?? {}).filter(([, mode]) => mode === 'refused').map(([n]) => n)
  if (refused.length) out.push(`adapters refused in this tier: ${refused.join(', ')}`)
  return out
}

/** The origin to check: https, or http on loopback only. Pure. */
export function smokeOrigin(raw: string | undefined): string {
  const v = (raw ?? '').trim()
  if (!v) throw new Error('smoke: name the deployment (an origin argument, or BETTER_AUTH_URL)')
  const u = new URL(v)
  const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname)
  if (u.protocol !== 'https:' && !(loopback && u.protocol === 'http:')) throw new Error('smoke: the deployment must be https')
  return u.origin
}

/** The request headers: ours, plus Vercel's Protection Bypass for Automation when its secret is in the environment. Pure. */
export function smokeHeaders(env: Readonly<Record<string, string | undefined>> = process.env): Record<string, string> {
  const headers: Record<string, string> = { 'user-agent': 'te-smoke' }
  const bypass = (env.VERCEL_AUTOMATION_BYPASS_SECRET ?? '').trim()
  if (bypass) headers['x-vercel-protection-bypass'] = bypass
  return headers
}

async function get(origin: string, path: string): Promise<Response> {
  // redirect: 'manual' — the secret header is never carried to another origin by a redirect.
  return fetch(`${origin}${path}`, { redirect: 'manual', headers: smokeHeaders(), signal: AbortSignal.timeout(20_000) })
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2)
  const at = argv.indexOf('--tier')
  const tier = at >= 0 ? argv[at + 1]?.trim().toLowerCase() : undefined
  if (!tier || !(TIERS as readonly string[]).includes(tier)) throw new Error('usage: smoke [<origin>] --tier staging|production')
  const positional = argv.filter((a, i) => !a.startsWith('--') && i !== at + 1)
  const origin = smokeOrigin(positional[0] ?? process.env.BETTER_AUTH_URL)
  const files = migrationFiles(join(process.cwd(), 'db', 'migrations'))
  const expect: SmokeExpect = { tier: tier as Tier, head: files[files.length - 1] ?? '', applied: files.length }

  const problems: string[] = []
  const health = await get(origin, '/api/health')
  problems.push(...judgeHealth(health.status, await health.json().catch(() => null), expect))
  if (health.status === 401 && !smokeHeaders()['x-vercel-protection-bypass']) {
    problems.push('the deployment is behind Deployment Protection: set VERCEL_AUTOMATION_BYPASS_SECRET (docs/runbooks/go-live.md)')
  }

  const login = await get(origin, '/en/login')
  if (login.status !== 200) problems.push(`/en/login answered ${login.status}, not 200`)
  if (!/connect-src 'self'/.test(login.headers.get('content-security-policy') ?? '')) problems.push("/en/login carries no CSP with connect-src 'self'")

  const job = await get(origin, '/api/jobs/retention')
  if (job.status !== 401) problems.push(`/api/jobs/retention without the cron secret answered ${job.status}, not 401`)

  const root = await get(origin, '/')
  if (![301, 302, 307, 308].includes(root.status) || !/\/(en|tr)(\/|$)/.test(root.headers.get('location') ?? '')) problems.push(`/ did not redirect to a locale (${root.status})`)

  for (const p of problems) console.error(`  smoke: ${p}`)
  console.log(problems.length ? `  smoke: ${problems.length} problem(s) on ${origin}` : `  smoke: ${origin} is healthy as ${tier} (${expect.applied} migrations, head ${expect.head})`)
  if (problems.length) process.exitCode = 1
}

const isEntrypoint = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]
if (isEntrypoint) {
  main().catch((e: unknown) => {
    console.error(`  smoke failed: ${e instanceof Error ? e.message : String(e)}`)
    process.exit(1)
  })
}
