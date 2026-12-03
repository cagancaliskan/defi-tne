/* The client's address, read once, the same way everywhere (SECURITY-R1 SEC-013, SEC-037).

   WHY THIS EXISTS. Four places read the address themselves, each as the LEFTMOST value of
   `X-Forwarded-For` (lib/auth/session.ts, lib/actions/auth/sign-in.ts, lib/report/link.ts and
   the HTTP perimeter in lib/auth/server.ts). The leftmost value is the one the CLIENT wrote:
   Next keeps a client-sent `X-Forwarded-For` as it arrived, and a proxy that appends puts the
   address it actually saw on the RIGHT. So a caller chose what the audit chain recorded:
     · `X-Forwarded-For: x` — `writeAudit` cast it to inet, got 22P02 and dropped the row, so
       nothing that caller did was recorded;
     · `X-Forwarded-For: 203.0.113.9` — a false address was recorded as theirs;
     · `X-Forwarded-For: 2001:DB8:0:0::1` — valid but not canonical: hashed as received, read
       back as `host(ip)` = `2001:db8::1`, so `verifyChain` reported the chain broken at that
       row for ever, masking any later tampering.

   THE RULE.
     · On Vercel (`VERCEL=1`) the platform overwrites the forwarding headers at its edge, so
       `x-vercel-forwarded-for`, then `x-real-ip`, is the client.
     · Anywhere else, walk `X-Forwarded-For` from the RIGHT, skipping every hop inside
       `TRUSTED_PROXIES` (comma-separated addresses or CIDRs; empty by default). The first hop
       that is not a trusted proxy is the client. A hop that is not an address stops the walk
       with null: whatever sits to its left was written by someone we cannot vouch for.
     · If every hop is a trusted proxy, the leftmost is itself inside a trusted range — an
       internal caller — and is returned.
   Every value passes `net.isIP` and is returned in CANONICAL form: the exact string Postgres
   prints as `host(value::inet)`, so a hashed audit row reads back byte-identical. An
   IPv4-mapped IPv6 address (`::ffff:1.2.3.4`) is returned as the IPv4 address it carries.

   `coarsenIp` is the privacy half (SEC-037): the audit chain keeps IPv4 /24 and IPv6 /48,
   also in canonical form. The exact address lives only in `auth.session` for the session's
   life. */
import { BlockList, isIP } from 'node:net'

/** The part of `Headers` this module reads — Next's `headers()`, a `Request`'s headers and
 *  Better Auth's `ctx.headers` all satisfy it. */
export type HeaderReader = { get(name: string): string | null }

type Env = Readonly<Record<string, string | undefined>>

/** Four 8-bit or eight 16-bit groups, as numbers. */
function v4Parts(ip: string): number[] {
  return ip.split('.').map((p) => Number.parseInt(p, 10))
}

/** The eight 16-bit groups of an IPv6 address already accepted by `isIP` (no zone id). */
function v6Groups(ip: string): number[] {
  let text = ip
  // An embedded dotted quad occupies the last two groups.
  const dotted = /(\d+\.\d+\.\d+\.\d+)$/.exec(text)
  if (dotted) {
    const [a, b, c, d] = v4Parts(dotted[1])
    text = `${text.slice(0, dotted.index)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`
  }
  const [head, tail] = text.includes('::') ? text.split('::') : [text, null]
  const left = head ? head.split(':').filter((g) => g !== '') : []
  const right = tail ? tail.split(':').filter((g) => g !== '') : []
  const fill = tail === null ? [] : new Array<string>(8 - left.length - right.length).fill('0')
  return [...left, ...fill, ...right].map((g) => Number.parseInt(g, 16))
}

/** The WHATWG serialisation of eight groups — lower-case hex, the first longest run of two
 *  or more zero groups compressed. Postgres (`inet_net_ntop`, BIND's rules) prints the same
 *  string for every address that carries no embedded IPv4, which `canonicalIp` handles first. */
function serialiseV6(groups: readonly number[]): string {
  const hex = groups.map((g) => g.toString(16)).join(':')
  return new URL(`http://[${hex}]`).hostname.slice(1, -1)
}

/** The canonical text of one address, or null when it is not an address. */
export function canonicalIp(value: string | null | undefined): string | null {
  const v = (value ?? '').trim()
  if (v === '' || v.length > 64) return null
  const family = isIP(v)
  if (family === 4) return v4Parts(v).join('.')
  if (family !== 6 || v.includes('%')) return null // a zone id never names a client
  const g = v6Groups(v)
  if (g.length !== 8 || g.some((x) => !Number.isInteger(x) || x < 0 || x > 0xffff)) return null
  // IPv4-mapped (::ffff:a.b.c.d) and the deprecated IPv4-compatible form (::a.b.c.d, a non-zero
  // seventh group): Postgres prints both with a dotted tail, so the IPv4 address is the one
  // spelling that round-trips — and the one a reader recognises.
  const mapped = g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff
  const compatible = g.slice(0, 6).every((x) => x === 0) && g[6] !== 0
  if (mapped || compatible) return [g[6] >> 8, g[6] & 0xff, g[7] >> 8, g[7] & 0xff].join('.')
  return serialiseV6(g)
}

/** IPv4 /24 → `a.b.c.0`; IPv6 /48 → the first three groups and `::`. Canonical in, canonical
 *  out; null for anything that is not an address (SEC-037). */
export function coarsenIp(value: string | null | undefined): string | null {
  const ip = canonicalIp(value)
  if (ip === null) return null
  if (isIP(ip) === 4) {
    const [a, b, c] = v4Parts(ip)
    return `${a}.${b}.${c}.0`
  }
  const g = v6Groups(ip)
  return serialiseV6([g[0], g[1], g[2], 0, 0, 0, 0, 0])
}

/** `TRUSTED_PROXIES` as a block list. An entry that is neither an address nor a CIDR is
 *  ignored rather than trusted. */
export function trustedProxies(spec: string | undefined): BlockList {
  const list = new BlockList()
  for (const raw of (spec ?? '').split(',')) {
    const entry = raw.trim()
    if (entry === '') continue
    const slash = entry.indexOf('/')
    const addr = canonicalIp(slash === -1 ? entry : entry.slice(0, slash))
    if (addr === null) continue
    const type = isIP(addr) === 4 ? 'ipv4' : 'ipv6'
    if (slash === -1) {
      list.addAddress(addr, type)
      continue
    }
    const prefix = Number.parseInt(entry.slice(slash + 1), 10)
    const max = type === 'ipv4' ? 32 : 128
    if (!Number.isInteger(prefix) || prefix < 0 || prefix > max || !/^\d+$/.test(entry.slice(slash + 1))) continue
    list.addSubnet(addr, prefix, type)
  }
  return list
}

function isTrusted(list: BlockList, ip: string): boolean {
  return list.check(ip, isIP(ip) === 4 ? 'ipv4' : 'ipv6')
}

/** The first value of a single-address header, canonical, or null. */
function single(headers: HeaderReader, name: string): string | null {
  const v = headers.get(name)
  if (!v) return null
  return canonicalIp(v.split(',')[0])
}

/** The client's canonical address, or null (see the rule above). `env` is injectable for
 *  tests; production reads `process.env`. */
export function clientIp(headers: HeaderReader | null | undefined, env: Env = process.env): string | null {
  if (!headers) return null
  if (env.VERCEL === '1') {
    return single(headers, 'x-vercel-forwarded-for') ?? single(headers, 'x-real-ip')
  }
  const xff = headers.get('x-forwarded-for')
  if (!xff) return null
  const hops = xff.split(',').map((h) => h.trim())
  if (hops.length > 32) return null
  const trusted = trustedProxies(env.TRUSTED_PROXIES)
  let last: string | null = null
  for (let i = hops.length - 1; i >= 0; i--) {
    const ip = canonicalIp(hops[i])
    if (ip === null) return null
    if (!isTrusted(trusted, ip)) return ip
    last = ip
  }
  return last
}
