/* The recorded-fixture format (Round 4 · Part 3 · Stage A, lane L1). One file per scenario at
   tests/contract/<vendor>/fixtures/<scenario>.json, written ONLY by scripts/record-vendor.ts (scrubbed), read by the
   replay transport. Ordered: the replay answers the interactions in the order they were recorded. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import type { HttpMethod, VendorId } from '@/adapters/shared/http'

export interface RecordedInteraction {
  request: {
    method: HttpMethod
    /** Absolute, scrubbed. Matched on origin + path + the sorted query keys (values may be scrubbed). */
    url: string
    /** Kept header names (scrub.ts KEPT_HEADERS), secret values as [SCRUBBED]. */
    headers: Record<string, string>
    /** The scrubbed body text, or null. */
    body: string | null
  }
  response: {
    status: number
    headers: Record<string, string>
    body: string
  }
}

export interface VendorFixture {
  vendor: VendorId
  scenario: string
  /** `YYYY-MM-DD` the sandbox answered on, and the API version where the vendor has one. */
  recordedOn: string
  apiVersion: string | null
  /** Who recorded it and against what (never a key): e.g. "stripe test mode, T&E's sandbox account". */
  source: string
  interactions: RecordedInteraction[]
}

export function fixturePath(vendor: string, scenario: string): string {
  return join(process.cwd(), 'tests', 'contract', vendor, 'fixtures', `${scenario}.json`)
}

export function loadFixture(vendor: string, scenario: string, path: string = fixturePath(vendor, scenario)): VendorFixture {
  const f = JSON.parse(readFileSync(path, 'utf8')) as VendorFixture
  if (f.vendor !== vendor || f.scenario !== scenario) throw new Error(`fixture ${path} is ${f.vendor}/${f.scenario}, not ${vendor}/${scenario}`)
  return f
}
