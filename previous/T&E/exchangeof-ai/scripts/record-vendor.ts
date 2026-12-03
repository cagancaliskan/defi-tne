#!/usr/bin/env tsx
/* `RECORD_VENDOR=1 APP_ENV=staging pnpm tsx scripts/record-vendor.ts <vendor> <scenario> [--source "<who/what>"]`
   (Round 4 · Part 3 · Stage A, lane L1; plan "Tests": "fixtures recorded from the sandbox by scripts/record-vendor.ts
   (scrubbed), replayed through an undici MockAgent in CI").

   Runs ONE scenario of a vendor's contract suite against the vendor's SANDBOX with the real adapter, observes every
   exchange at the one network path (adapters/shared/http.ts `observeForRecording` — the request still goes through
   the allowlist, the idempotency key, the timeouts), scrubs it (tests/contract/_harness/scrub.ts) and writes
   tests/contract/<vendor>/fixtures/<scenario>.json. The lane that owns the vendor then commits the fixture with its
   contract test, which replays it in CI.

   A scenario is an exported function in tests/contract/<vendor>/scenarios.ts:
     export const SCENARIOS: Record<string, () => Promise<void>> = { 'collect-off-session': async () => { … } }
   It calls the REAL adapter (adapters/real/<vendor>) exactly as the contract test will.

   Refusals, before anything runs: no RECORD_VENDOR=1; the production tier (live keys never record); a key of the
   wrong mode for the tier (adapters/shared/key-mode.ts — staging holds test keys only); an unknown vendor or scenario.
   Never prints a value: the summary is the vendor, the scenario, the number of exchanges, the statuses and the path. */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { ALLOWLIST, observeForRecording, type CallObserver, type VendorId } from '../adapters/shared/http'
import { KEY_MODE_VARIABLES, assertKeyMode } from '../adapters/shared/key-mode'
import { clock } from '../lib/clock'
import { appEnv } from '../lib/env/app-env'
import type { RecordedInteraction, VendorFixture } from '../tests/contract/_harness/fixture'
import { scrubBody, scrubHeaders, scrubUrl } from '../tests/contract/_harness/scrub'

type Args = { vendor: string; scenario: string; source: string }

export function parseArgs(argv: readonly string[]): Args {
  const pos = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--source')
  const at = argv.indexOf('--source')
  if (pos.length !== 2) throw new Error('usage: RECORD_VENDOR=1 APP_ENV=staging pnpm tsx scripts/record-vendor.ts <vendor> <scenario> [--source "<sandbox account, never a key>"]')
  return { vendor: pos[0]!, scenario: pos[1]!, source: at >= 0 ? (argv[at + 1] ?? '') : '' }
}

/** Why this process may not record, or null. Names variables, never values. */
export function refusal(env: Readonly<Record<string, string | undefined>>, vendor: string): string | null {
  if (env.RECORD_VENDOR !== '1') return 'set RECORD_VENDOR=1 to record (an explicit operator act)'
  if (appEnv(env) === 'production') return 'recording is never run in the production tier'
  if (!(vendor in ALLOWLIST)) return `unknown vendor ${JSON.stringify(vendor)} (adapters/shared/http.ts ALLOWLIST)`
  for (const v of KEY_MODE_VARIABLES) {
    const value = (env[v] ?? '').trim()
    if (!value) continue
    try {
      assertKeyMode(v, value, env)
    } catch {
      return `${v} holds a key of the wrong mode for the ${appEnv(env)} tier`
    }
  }
  return null
}

function bodyText(body: string | Uint8Array | URLSearchParams | undefined): string | null {
  if (body === undefined) return null
  if (typeof body === 'string') return body
  if (body instanceof URLSearchParams) return body.toString()
  return new TextDecoder().decode(body)
}

/** One observed exchange, scrubbed — nothing unscrubbed is kept past this function. */
export function toInteraction(x: Parameters<CallObserver>[0]): RecordedInteraction {
  const reqHeaders = scrubHeaders(x.requestHeaders)
  const resHeaders = scrubHeaders(x.responseHeaders)
  const reqBody = bodyText(x.requestBody)
  return {
    request: { method: x.method, url: scrubUrl(x.url), headers: reqHeaders, body: reqBody === null ? null : scrubBody(reqBody, x.requestHeaders['Content-Type'] ?? x.requestHeaders['content-type'] ?? null) },
    response: { status: x.status, headers: resHeaders, body: scrubBody(new TextDecoder().decode(x.responseBody), x.responseHeaders.get('content-type')) },
  }
}

async function main(): Promise<void> {
  await import('dotenv/config')
  const args = parseArgs(process.argv.slice(2))
  const why = refusal(process.env, args.vendor)
  if (why) throw new Error(`record-vendor: refused — ${why}`)
  const root = join(dirname(fileURLToPath(import.meta.url)), '..')
  const scenarios = (await import(pathToFileURL(join(root, 'tests', 'contract', args.vendor, 'scenarios.ts')).href)) as { SCENARIOS?: Record<string, () => Promise<void>> }
  const run = scenarios.SCENARIOS?.[args.scenario]
  if (!run) throw new Error(`record-vendor: no scenario ${JSON.stringify(args.scenario)} in tests/contract/${args.vendor}/scenarios.ts`)

  const interactions: RecordedInteraction[] = []
  observeForRecording((x) => {
    if (x.vendor === args.vendor) interactions.push(toInteraction(x))
  })
  try {
    await run()
  } finally {
    observeForRecording(null)
  }

  const fixture: VendorFixture = {
    vendor: args.vendor as VendorId,
    scenario: args.scenario,
    recordedOn: clock().today(),
    apiVersion: null,
    source: args.source || `${args.vendor} sandbox (${appEnv(process.env)} tier)`,
    interactions,
  }
  const out = join(root, 'tests', 'contract', args.vendor, 'fixtures', `${args.scenario}.json`)
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, `${JSON.stringify(fixture, null, 2)}\n`)
  console.log(`  record-vendor: ${args.vendor}/${args.scenario} — ${interactions.length} exchange(s), statuses ${interactions.map((i) => i.response.status).join(' ') || '—'} → ${out.slice(root.length + 1)}`)
}

const isEntrypoint = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]
if (isEntrypoint) {
  main().catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : 'record-vendor failed')
    process.exit(1)
  })
}
