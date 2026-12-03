/* The registrable part of a corporate domain, by the Public Suffix List (SECURITY-R1 SEC-029).

   `createMatch`'s same-group check (20 §8 A6; Invariant 10) treats two organisations whose
   corporate domains share a registrable domain as one group: the trade is recorded and never
   printed. It used to take the last two labels, so every `.com.tr` company was one group with
   every other (and `co.uk`, `com.br`, …), and a `.example` pair was only matched by accident.
   The PSL algorithm (https://github.com/publicsuffix/list/wiki/Format) over the vendored
   ICANN section (./public-suffix-data.ts) answers it properly, with no network request:

     · the rule that matches the most labels prevails; an exception rule (`!www.ck`) beats
       every other rule and removes its leftmost label;
     · a wildcard (`*.ck`) matches exactly one label in its place;
     · a name no rule matches falls back to the default rule `*` — its last label is the
       public suffix (so `anadolu.example` is registrable under `.example`);
     · the registrable domain is the public suffix plus one label; a bare suffix has none.

   Input is normalised the way a stored corporate domain can arrive: trimmed, lower-cased, a
   trailing dot dropped, punycode (`xn--…`) turned into the Unicode the list is written in. */
import { domainToUnicode } from 'node:url'
import { PSL_ICANN_RULES } from './public-suffix-data'

interface RuleSets {
  exact: ReadonlySet<string>
  /** `*.ck` stored as `ck`: the parent a wildcard label hangs from. */
  wildcard: ReadonlySet<string>
  /** `!www.ck` stored as `www.ck`. */
  exception: ReadonlySet<string>
}

let cached: RuleSets | null = null

function ruleSets(): RuleSets {
  if (cached) return cached
  const exact = new Set<string>()
  const wildcard = new Set<string>()
  const exception = new Set<string>()
  for (const token of PSL_ICANN_RULES.split(/\s+/)) {
    if (!token) continue
    if (token.startsWith('!')) exception.add(token.slice(1))
    else if (token.startsWith('*.')) wildcard.add(token.slice(2))
    else exact.add(token)
  }
  cached = { exact, wildcard, exception }
  return cached
}

/** The host as the list compares it, or null when nothing usable is left. */
export function normaliseHost(host: string | null | undefined): string | null {
  if (typeof host !== 'string') return null
  let h = host.trim().toLowerCase()
  if (h.endsWith('.')) h = h.slice(0, -1)
  if (!h || h.startsWith('.') || h.includes('..') || /[\s/@:]/.test(h)) return null
  if (h.split('.').some((l) => l.startsWith('xn--'))) {
    const unicode = domainToUnicode(h)
    if (!unicode) return null
    h = unicode.toLowerCase()
  }
  return h
}

/** The public suffix of `host` (`com.tr` for `enerji.anadolu.com.tr`), or null for no host. */
export function publicSuffix(host: string | null | undefined): string | null {
  const h = normaliseHost(host)
  if (!h) return null
  const labels = h.split('.')
  const { exact, wildcard, exception } = ruleSets()

  // An exception rule prevails over everything: its suffix is the rule minus its leftmost label.
  for (let i = 0; i < labels.length; i++) {
    if (exception.has(labels.slice(i).join('.'))) return labels.slice(i + 1).join('.') || null
  }
  // Otherwise the matching rule with the most labels, longest first.
  for (let i = 0; i < labels.length; i++) {
    const candidate = labels.slice(i).join('.')
    if (exact.has(candidate)) return candidate
    if (i + 1 < labels.length && wildcard.has(labels.slice(i + 1).join('.'))) return candidate
  }
  // The default rule `*`.
  return labels[labels.length - 1] ?? null
}

/** The registrable domain — the public suffix plus one label (`anadolu.com.tr`) — or null
 *  when the host is itself a public suffix or is not a host at all. */
export function registrableDomain(host: string | null | undefined): string | null {
  const h = normaliseHost(host)
  if (!h) return null
  const suffix = publicSuffix(h)
  if (!suffix || h === suffix) return null
  const labels = h.split('.')
  const suffixLabels = suffix.split('.').length
  if (labels.length <= suffixLabels) return null
  return labels.slice(labels.length - suffixLabels - 1).join('.')
}
