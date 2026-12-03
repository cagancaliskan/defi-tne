/* ONE NETWORK PATH (Round 4 · Part 3 · Stage A, lane L1; ADR-0017 §3 decision 2 and the replacement for rule 8: "The
   network is reached only through `adapters/shared/http.ts`").

   Every `fetch`, every import of `undici`, `node:http`, `node:https`, `node:net`, `node:tls`, `node:dgram` and
   `node:dns`, every `XMLHttpRequest`, `WebSocket`, `EventSource` and `sendBeacon` in the repository's own code is in
   adapters/shared/http.ts — where the allowlist, the idempotency key, the timeouts and the no-body logging are — or in
   ALLOWED below with the reason it is not an egress: a browser component calling its own origin (CSP `connect-src
   'self'` enforces that half), an operator script against the local server, a parser that opens no socket. A new use
   anywhere else fails here: route it through `vendorFetch`, or say why it is not a request to a third party. */
import { describe, expect, it } from 'vitest'

import { code, repoFiles } from '../helpers/perimeter'

const DIRS = ['app', 'components', 'lib', 'domain', 'adapters', 'db', 'scripts', 'hooks', 'i18n']
const FILES = [...repoFiles(DIRS, ['.ts', '.tsx', '.mjs']), 'proxy.ts', 'instrumentation.ts', 'next.config.ts']

/** The network primitives, as the source names them. */
const PRIMITIVES: readonly { name: string; re: RegExp }[] = [
  { name: 'fetch', re: /(?<![\w.])fetch\s*\(|globalThis\.fetch\b|\bwindow\.fetch\b/ },
  { name: 'undici', re: /['"]undici['"]/ },
  { name: 'node:http(s)', re: /['"](?:node:)?https?['"]/ },
  { name: 'node:net', re: /['"](?:node:)?net['"]/ },
  { name: 'node:tls', re: /['"](?:node:)?tls['"]/ },
  { name: 'node:dgram', re: /['"](?:node:)?dgram['"]/ },
  { name: 'node:dns', re: /['"](?:node:)?dns(?:\/promises)?['"]/ },
  { name: 'XMLHttpRequest', re: /\bXMLHttpRequest\b/ },
  { name: 'WebSocket', re: /\bnew\s+WebSocket\s*\(/ },
  { name: 'EventSource', re: /\bnew\s+EventSource\s*\(/ },
  { name: 'sendBeacon', re: /\bsendBeacon\s*\(/ },
]

/** The one network path. */
const NETWORK_PATH = 'adapters/shared/http.ts'

/** Uses that are not a server-side request to a third party, each with why. A lane adds its row with its file. */
const ALLOWED: Readonly<Record<string, { primitives: readonly string[]; why: string }>> = {
  'components/app/error-reference.tsx': { primitives: ['fetch'], why: "a browser component asking its own origin's /api/errors/<digest> (CSP connect-src 'self')" },
  // Round 4 · Part 3 · Stage A, lane L7 (ADR-0017 §3 decision 10): the chunked upload's transport.
  'components/app/chunked-upload.tsx': { primitives: ['fetch'], why: "a browser upload in 4 MiB parts to the app's own /api/uploads (lib/routes.ts uploadRoutes), credentials same-origin (CSP connect-src 'self')" },
  'components/register/csv-form.tsx': { primitives: ['fetch'], why: "a browser upload to the app's own route handler, credentials same-origin" },
  'components/register/order-form-drop.tsx': { primitives: ['fetch'], why: "a browser upload to the app's own route handler, credentials same-origin" },
  'components/landing/beacon.tsx': { primitives: ['sendBeacon'], why: "the signed-out landing's first-party counter, to the app's own origin" },
  'lib/auth/client-ip.ts': { primitives: ['node:net'], why: 'BlockList and isIP parse an address; no socket is opened' },
  'scripts/sweep.ts': { primitives: ['fetch'], why: "an operator script waking the local server it screenshots (localhost), never a vendor" },
  'scripts/landing-shots.ts': { primitives: ['fetch'], why: "the landing review's screenshot script waking the local server it screenshots (localhost), never a vendor" },
  // Round 4 · Part 3 · Stage A, lane L8 (ADR-0017 §3 decision 13): the deploy workflow's last step.
  'scripts/smoke.ts': { primitives: ['fetch'], why: "the deploy check of T&E's own deployment (its https origin, or loopback), never a vendor; GET only, no key" },
}

function uses(src: string): string[] {
  return PRIMITIVES.filter((p) => p.re.test(src)).map((p) => p.name)
}

describe('one network path', () => {
  const hits = FILES.map((f) => ({ file: f, prims: uses(code(f)) })).filter((x) => x.prims.length > 0)

  it('scans the tree, and finds the network path itself (not vacuous)', () => {
    expect(FILES.length).toBeGreaterThan(500)
    expect(hits.find((h) => h.file === NETWORK_PATH)?.prims).toContain('fetch')
  })

  it('every network primitive is in adapters/shared/http.ts or allowed with its reason', () => {
    const problems: string[] = []
    for (const { file, prims } of hits) {
      if (file === NETWORK_PATH) continue
      const allowed = ALLOWED[file]
      for (const p of prims) if (!allowed?.primitives.includes(p)) problems.push(`${file}: ${p}`)
    }
    expect(problems, 'route it through vendorFetch (adapters/shared/http.ts), or add an ALLOWED row that says why it is not egress').toEqual([])
  })

  it('every allowed row still uses what it is allowed (a stale row is deleted)', () => {
    for (const [file, a] of Object.entries(ALLOWED)) {
      const got = hits.find((h) => h.file === file)?.prims ?? []
      for (const p of a.primitives) expect(got, `${file}: no longer uses ${p} — delete the row`).toContain(p)
    }
  })

  it('a browser fetch on the allowed list asks a same-origin path, never an absolute URL', () => {
    for (const file of Object.keys(ALLOWED).filter((f) => f.startsWith('components/'))) {
      expect(code(file), file).not.toMatch(/(?:fetch|sendBeacon)\s*\(\s*['"`]https?:/)
    }
  })

  it('the scan bites (negative control)', () => {
    expect(uses("const r = await fetch('https://api.example.com')")).toEqual(['fetch'])
    expect(uses("import { request } from 'node:https'")).toEqual(['node:http(s)'])
    expect(uses("import { Agent } from 'undici'")).toEqual(['undici'])
    expect(uses("import { resolveTxt } from 'node:dns/promises'")).toEqual(['node:dns'])
    expect(uses('const x = prefetch(y); obj.fetch(z)')).toEqual([])
  })
})
