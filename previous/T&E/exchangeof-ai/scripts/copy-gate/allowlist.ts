/* Deliberate exemptions from the copy lint. Inherited from
   İşler/TnE/website/scripts/allowlist.ts; the website's page-specific rows are dropped
   and the app's rows added.

   The rule for adding one: an allowlist is for a string that is forbidden IN GENERAL but
   correct HERE — a denial, a vendor's own term, an attributed quotation, a field name. It
   is never for "the linter is annoying". If you cannot name the corpus line, change the
   copy instead.

   Matching: a row applies when the hit lies INSIDE an occurrence of `needle` in the file
   (case-insensitive), and the file path ends with `file` (`'*'` = any file). */

export type Allow = {
  /** Path suffix the exemption applies to, or '*' for every file. */
  file: string
  /** The exact phrase that is exempt. The hit must lie inside an occurrence of it. */
  needle: string
  /** Why it is not a violation — must cite the corpus or the vendor. */
  why: string
}

const GROUP_G_INDEX_DESK_WHY =
  'ADR-19: group G (operating-status) is relaxed in the index and desk message files because the index area truthfully publishes series points and the desk truthfully brokers consented reassignments. Every other surface keeps the ban (doc 11 Part 2.3).'

function groupG(file: string): Allow[] {
  return ['we operate', 'we clear', 'we publish an index', 'our members', 'benchmark'].map((needle) => ({
    file,
    needle,
    why: GROUP_G_INDEX_DESK_WHY,
  }))
}

export const ALLOW: Allow[] = [
  // ── the two `provision` phrases (deny.ts group B) ───────────────────────
  {
    file: '*',
    needle: 'provision question',
    why: 'doc 07 §7.3 r8 PERMITTED replacement wording: "this becomes a provision question". Banning the stem would delete the sentence the product most needs.',
  },
  {
    file: '*',
    needle: 'provisioned throughput',
    why: "Microsoft's / AWS's product name (Bedrock Provisioned Throughput, Azure Provisioned Throughput Units). A vendor's own term, never our register.",
  },

  // ── `exchange` as a vendor phrase (deny.ts PATTERNS; ADR-19) ────────────
  {
    file: '*',
    needle: 'Azure reservation exchange',
    why: "Microsoft's own term for a reservation swap, qualified by the vendor's name, so it cannot be read as something this project operates (doc 17 §8.1; ADR-19).",
  },
  {
    // Round 4 · Part 3 · Stage A, lane L10: the GCP connector's Workload Identity Federation call. Data, not copy — never
    // rendered, sent only to Google's STS.
    file: 'adapters/real/connectors/gcp.ts',
    needle: 'urn:ietf:params:oauth:grant-type:token-exchange',
    why: 'A protocol identifier, not copy: RFC 8693 (OAuth 2.0 Token Exchange) §2.1 fixes this grant_type value, and Google STS (sts.googleapis.com/v1/token) requires it verbatim for Workload Identity Federation (plan PART 3, deviation 3).',
  },

  // ── the vendored Public Suffix List (SECURITY-R1 SEC-029) ────────────────
  // Data, not copy: the ICANN section of publicsuffix.org's list, vendored verbatim for the
  // same-group check (lib/transfers/public-suffix.ts) and never rendered. Four of its entries
  // are domain names a registry delegated that happen to be banned words. Each row names the
  // entry with its neighbours in the list, so nothing else in the file is exempt.
  ...([
    ['exchange.aero', 'the .aero registry’s second-level domain `exchange.aero`'],
    ['eus events exchange', 'the ICANN-delegated top-level domain `.exchange`'],
    ['chat cheap chintai', 'the ICANN-delegated top-level domain `.cheap`'],
    ['directory discount discover', 'the ICANN-delegated top-level domain `.discount`'],
  ] as const).map(([needle, what]): Allow => ({
    file: 'lib/transfers/public-suffix-data.ts',
    needle,
    why: `Public Suffix List (publicsuffix.org, ICANN section), vendored as data for SECURITY-R1 SEC-029: ${what}. A registry’s name for a domain, never our register; no reader sees it.`,
  })),

  // ── group G, index and desk message files only (ADR-19) ─────────────────
  ...groupG('messages/en/index.json'),
  ...groupG('messages/tr/index.json'),
  ...groupG('messages/en/desk.json'),
  ...groupG('messages/tr/desk.json'),

  // ── denials the product must be able to state ───────────────────────────
  {
    file: '*',
    needle: 'does not publish an index',
    why: 'The standing perimeter line is a DENIAL (doc 17 §8.4). The deny entry is deliberately the affirmative "we publish an index" so the negation passes.',
  },
  {
    file: '*',
    needle: 'never buys, sells, brokers or holds provider credits',
    why: 'doc 17 §8.4 commitment 1, required verbatim as a denial.',
  },
  {
    file: '*',
    needle: 'not investment advice',
    why: 'Appears only inside the required denial "Nothing here is an offer, a price quotation, or investment advice." Removing it would delete a required disclaimer — the inversion the rule exists to prevent.',
  },
]

/** Inline escape hatch: `lint-copy-allow: reason` in a comment on or up to 6 lines above
 *  the hit. Only for source files; message JSON has no comments and uses ALLOW rows. */
const INLINE = /lint-copy-allow:\s*([^*\n]+)/

export function isAllowed(file: string, src: string, at: number, needle: string): boolean {
  void needle
  const lower = src.toLowerCase()
  for (const a of ALLOW) {
    if (a.file !== '*' && !file.endsWith(a.file)) continue
    const n = a.needle.toLowerCase()
    let i = lower.indexOf(n)
    while (i !== -1) {
      if (at >= i && at < i + n.length) return true
      i = lower.indexOf(n, i + 1)
    }
  }
  const before = src.slice(0, at)
  const lines = before.split('\n')
  const window = lines.slice(Math.max(0, lines.length - 7)).join('\n')
  return INLINE.test(window)
}
