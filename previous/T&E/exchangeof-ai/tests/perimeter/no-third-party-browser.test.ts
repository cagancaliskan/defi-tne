/* NO THIRD PARTY REACHES THE BROWSER (Round 4 · Part 3 · Stage A, lane L1; the replacement for rule 8: "Zero
   third-party requests from the browser stays … no embedded vendor page and no vendor script").

   Two halves:
     · BUNDLE — the browser bundle (every .js file under .next/static) names no vendor host: not one the server calls
       (adapters/shared/http.ts `VENDOR_HOSTS`) and not one a person is sent to (adapters/shared/hosted-pages.ts). A
       vendor host in the bundle is a vendor script, an embed or a client-side call waiting to happen. Needs a build:
       without `.next/static` the half is SKIPPED, and says so (the gate's `pnpm build` produces it).
     · SOURCE — no client module (`'use client'`) imports the network path, a real adapter or the vendor-host lists,
       which would put a vendor host (and a server secret's name) into that bundle. */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { ALL_HOSTED_PAGE_HOSTS } from '@/adapters/shared/hosted-pages'
import { VENDOR_HOSTS } from '@/adapters/shared/http'
import { ROOT, code, repoFiles } from '../helpers/perimeter'

const STATIC = join(ROOT, '.next', 'static')
const HAS_BUILD = existsSync(STATIC)
const HOSTS = [...new Set([...VENDOR_HOSTS, ...ALL_HOSTED_PAGE_HOSTS])]

function jsFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) jsFiles(p, out)
    else if (name.endsWith('.js')) out.push(p)
  }
  return out
}

/** The vendor hosts a chunk names. */
export function hostsIn(text: string, hosts: readonly string[] = HOSTS): string[] {
  return hosts.filter((h) => text.includes(h))
}

describe('the browser bundle names no vendor host', () => {
  it('has hosts to look for (not vacuous)', () => {
    expect(HOSTS.length).toBeGreaterThan(20)
    expect(HOSTS).toContain('api.stripe.com')
    expect(HOSTS).toContain('in.sumsub.com')
  })

  it.skipIf(!HAS_BUILD)('no chunk in .next/static names a vendor host (skipped without a build: run `pnpm build`)', () => {
    const files = jsFiles(STATIC)
    expect(files.length).toBeGreaterThan(0)
    const found = files.flatMap((f) => hostsIn(readFileSync(f, 'utf8')).map((h) => `${f.slice(ROOT.length + 1)}: ${h}`))
    expect(found).toEqual([])
  })

  it('the bundle half says why it did not run', () => {
    if (!HAS_BUILD) console.info('no-third-party-browser: .next/static is absent — the bundle scan is skipped until `pnpm build` (the gate builds)')
    expect(typeof HAS_BUILD).toBe('boolean')
  })

  it('no client module imports the network path, a real adapter or the vendor-host lists', () => {
    const client = repoFiles(['app', 'components', 'hooks', 'lib']).filter((f) => /^\s*['"]use client['"]/m.test(readFileSync(join(ROOT, f), 'utf8')))
    expect(client.length).toBeGreaterThan(10)
    const NETWORKED = /['"]@\/adapters(?:\/shared\/(?:http|hosted-pages|key-mode|halt)|\/real\/[^'"]*|\/index)?['"]/
    const bad = client.filter((f) => NETWORKED.test(code(f)))
    expect(bad).toEqual([])
  })

  it('the scan bites (negative control)', () => {
    expect(hostsIn('fetch("https://api.stripe.com/v1/charges")')).toEqual(['api.stripe.com'])
    expect(hostsIn('const x = "/api/errors/1"')).toEqual([])
  })
})
