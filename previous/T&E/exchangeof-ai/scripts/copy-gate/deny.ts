/* The forbidden-string register. Inherited from İşler/TnE/website/scripts/deny.ts (43
   strings built from the corpus's merged master in paket-1-insa.md), extended for the app
   per ADR-19. This is a LEGAL control, not a style guide.

   The reason, once, from doc 07 §7.3: "The moment our marketing says a buyer will make
   money because of something T&E does, we have written the government's case for them, in
   our words, on our website. That is how the SEC won Munchee: the structure was arguably
   fine and the copy convicted them."

   Groups A–F and H–K apply to every surface in both locales. Group G (operating-status)
   is relaxed ONLY in messages/<locale>/index.json and messages/<locale>/desk.json through cited rows in
   allowlist.ts, because the index area truthfully publishes series points (ADR-19).

   Failure mode is a hard fail. The corpus describes no warning tier anywhere. */

export type Rule = { s: string; src: string; group: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J' | 'K' | 'TR'; tag?: 'EST' }

export const DENY: Rule[] = [
  // ── A · securities / Howey "expectation of profits" — doc 07 §7.3 r1–r4, PRD §0.3
  { s: 'lock in', src: 'doc 07 §7.3 r1', group: 'A' },
  { s: 'locked in today', src: 'doc 07 §7.3 r1', group: 'A' },
  { s: 'appreciate', src: 'PRD §0.3; doc 07 §7.3 r2', group: 'A' },
  { s: 'your credits', src: 'doc 07 §7.3 r2', group: 'A' },
  { s: 'returns', src: 'PRD §0.3; doc 07 §7.3 r3', group: 'A' },
  { s: 'yield', src: 'PRD §0.3; doc 07 §7.3 r3', group: 'A' },
  { s: 'roi', src: 'doc 07 §7.3 r3', group: 'A' },
  { s: 'traders on', src: 'doc 07 §7.3 r3', group: 'A' },
  { s: 'investment', src: 'PRD §0.3; doc 07 §7.3 r4', group: 'A' },
  { s: 'asset class', src: 'doc 07 §7.3 r4', group: 'A' },
  { s: 'portfolio', src: 'doc 07 §7.3 r4', group: 'A' },
  { s: 'position value', src: 'doc 07 §7.3 r4', group: 'A' },
  { s: 'prices will rise', src: 'doc 03 §2 r7', group: 'A' },
  { s: 'get ahead of the price', src: 'doc 07 §7.3', group: 'A' },

  // ── B · accounting-compulsion — doc 07 §7.3 r8, doc 16 §6.3, doc 16 day 13
  { s: 'auditor will require', src: 'doc 07 §7.3 r8', group: 'B' },
  { s: 'auditors will require', src: 'doc 07 §7.3 r8', group: 'B' },
  { s: 'auditor requires', src: 'doc 16 §6.3', group: 'B' },
  { s: 'onerous', src: 'doc 16 §6.3', group: 'B' },
  { s: 'your auditor', src: 'doc 16 day 13', group: 'B' },
  // `provision` is word-bounded: `provision_relevant_usd` (an identifier) and Microsoft's
  // "Provisioned Throughput" (a longer word) do not match. The two allowlisted phrases are
  // in allowlist.ts: doc 07 §7.3 r8's permitted wording "provision question" and the
  // vendor product name "Provisioned Throughput".
  { s: 'provision', src: 'doc 16 §6.3; doc 16 day 13', group: 'B' },

  // ── C · savings / price-led — doc 07 §7.3 r6, doc 17 §8.1 r4
  { s: 'guaranteed savings', src: 'PRD §0.3; doc 16 §6.3', group: 'C' },
  { s: 'guaranteed', src: 'doc 17 §8.1 r6', group: 'C' },
  { s: 'savings', src: 'doc 17 §8.1 r4', group: 'C' },
  { s: 'cheap', src: 'doc 17 §8.1 r4', group: 'C' },
  { s: 'discount', src: 'doc 17 §8.1 r4', group: 'C' },
  { s: '% off', src: 'doc 17 §8.1 r4', group: 'C' },
  { s: 'wholesale', src: 'doc 17 §8.1 r4', group: 'C' },
  { s: 'bulk', src: 'doc 17 §8.1 r4', group: 'C' },
  { s: 'arbitrage', src: 'doc 17 §8.1 r4', group: 'C' },
  { s: 'spread capture', src: 'doc 17 §8.1 r4', group: 'C' },

  // ── D · provider ToS / credit transfer — doc 07 §7.3 r5, doc 17 §8.1 r1, r5
  { s: 'we buy credits', src: 'doc 07 §7.3 r5', group: 'D' },
  { s: 'buy credits', src: 'doc 17 §8.1 r1', group: 'D' },
  { s: 'sell credits', src: 'doc 17 §8.1 r1', group: 'D' },
  { s: 'we resell', src: 'doc 07 §7.3 r5', group: 'D' },
  { s: 'resell credits', src: 'doc 07 §7.3 r5', group: 'D' },
  { s: 'resale', src: 'doc 17 §8.1 r2', group: 'D' },
  { s: 'unused api credits', src: 'doc 17 §8.1 r5', group: 'D' },
  { s: 'expiring credits', src: 'doc 17 §8.1 r5', group: 'D' },
  { s: 'startup credits', src: 'doc 17 §8.1 r5', group: 'D' },

  // ── E · grey-market register — doc 17 §8.1 r2, r6
  { s: 'marketplace', src: 'doc 17 §8.1 r2', group: 'E' },
  { s: 'secondary market', src: 'doc 17 §8.1 r2', group: 'E' },
  { s: 'second-hand', src: 'doc 17 §8.1 r2', group: 'E' },
  { s: 'surplus', src: 'doc 17 §8.1 r2', group: 'E' },
  { s: 'excess capacity', src: 'doc 17 §8.1 r2', group: 'E' },
  { s: 'risk-free', src: 'doc 17 §8.1 r6', group: 'E' },
  { s: 'no kyc', src: 'doc 17 §8.1 r6', group: 'E' },
  { s: 'anonymous', src: 'doc 17 §8.1 r6', group: 'E' },

  // ── F · dealer / principal language — doc 07 §7.3 r7. "Solicit, route, never make."
  { s: 'our price is', src: 'doc 07 §7.3 r7', group: 'F' },
  { s: 'quote you a price', src: 'doc 07 §7.3 r7', group: 'F' },
  { s: "we'll quote", src: 'doc 07 §7.3 r7', group: 'F' },

  // ── G · operating-status — doc 11 Part 2.3, doc 17 §9. Relaxed only in index/desk
  //      messages via cited allowlist rows (ADR-19).
  { s: 'we operate', src: 'doc 11 Part 2.3', group: 'G' },
  { s: 'we clear', src: 'doc 11 Part 2.3', group: 'G' },
  { s: 'we publish an index', src: 'doc 11 Part 2.3', group: 'G' },
  { s: 'our members', src: 'doc 11 Part 2.3', group: 'G' },
  { s: 'our exchange', src: 'doc 17 §8.1 carve-out', group: 'G' },
  { s: 'benchmark', src: 'doc 17 §9 — never call anything currently produced a benchmark', group: 'G' },

  // ── H · competitor naming — doc 17 §9, doc 14 §6 R8. "Never name a competitor first."
  { s: 'touchmark', src: 'doc 17 §9', group: 'H' },
  { s: 'silicon data', src: 'doc 17 §9', group: 'H' },

  // ── I · retired positioning — doc 07 line 241
  { s: 'ad exchange', src: 'doc 07 — "Never say \'an ad exchange, but for AI tokens.\'"', group: 'I' },

  // ── J · house style
  { s: 'revolutionis', src: 'house style', group: 'J' },
  { s: 'revolutioniz', src: 'house style', group: 'J' },
  { s: 'democratis', src: 'house style', group: 'J' },
  { s: 'democratiz', src: 'house style', group: 'J' },
  { s: 'seamless', src: 'house style', group: 'J' },
  { s: 'cutting-edge', src: 'house style', group: 'J' },
  { s: 'game-chang', src: 'house style', group: 'J' },
  { s: 'best-in-class', src: 'house style', group: 'J' },

  // ── K · unfilled placeholders. These must fail the build until replaced.
  { s: 'lorem', src: 'BUILD.md §11', group: 'K' },
  { s: 'TODO_COPY', src: 'house style', group: 'K' },

  // ── TR · the founder's seed set, 14 Sep 2026, tagged [EST] until counsel supplies the
  //      list (ADR-19). Applied to every surface in both locales.
  { s: 'getiri', src: 'founder seed 14 Sep 2026; ADR-19', group: 'TR', tag: 'EST' },
  { s: 'yatırım', src: 'founder seed 14 Sep 2026; ADR-19', group: 'TR', tag: 'EST' },
  { s: 'garantili tasarruf', src: 'founder seed 14 Sep 2026; ADR-19', group: 'TR', tag: 'EST' },
  { s: 'ikinci el', src: 'founder seed 14 Sep 2026; ADR-19', group: 'TR', tag: 'EST' },
  { s: 'indirim', src: 'founder seed 14 Sep 2026; ADR-19', group: 'TR', tag: 'EST' },
  { s: 'tasarruf edin', src: 'founder seed 14 Sep 2026; ADR-19', group: 'TR', tag: 'EST' },
]

/** ADR-19: the TR legal denylist is a founder/counsel input. While `pending`, the CI job
 *  `tr-denylist` (lint-copy --require-tr-denylist) fails and is marked continue-on-error
 *  so the gap stays visible without blocking the build. Flip to `counsel_supplied` — and
 *  replace the seed rows above — when the list arrives. */
export const TR_DENYLIST_STATUS: 'pending' | 'counsel_supplied' = 'pending'
export const TR_DENYLIST_PENDING_MARKER = '{{TR_DENYLIST_PENDING}}'

/** Group G needles, the only group with a scoped relaxation. */
export const GROUP_G = DENY.filter((r) => r.group === 'G').map((r) => r.s)

export const PATTERNS: { re: RegExp; why: string }[] = [
  {
    // BUILD.md §11's version misses the corpus's own canonical example, "Save 30–70%",
    // because an en dash sits where the % is expected. Ranges are matched here.
    re: /\b(save|saving|savings|reduce|cut)\w*\s+\d+\s*(?:[–—-]\s*\d+\s*)?%/i,
    why: 'a savings percentage, in any form — doc 07 §7.3 r6',
  },
  { re: /\b\d+\s*%\s*(savings|cheaper|less|off)\b/i, why: 'a savings percentage — doc 07 §7.3 r6' },
  {
    re: /\b(?:sixty|fifty|forty|thirty|twenty|ten|hundred)\s+percent\s+(off|cheaper|less)\b/i,
    why: 'a spelled-out savings percentage — doc 07 §7.3 r6',
  },
  {
    // CASE-SENSITIVE, deliberately. doc 17 §8.1: the exact string `Exchange of AI` is
    // allowed and `exchange` as a common noun is rejected; a capitalised proper noun is a
    // different token from a lowercase one. The vendor phrase "Azure reservation exchange"
    // is allowlisted (ADR-19).
    re: /\bexchange\b(?!\s+of\s+AI)/,
    why: '`exchange` as a common noun — only the proper noun "Exchange of AI" and the allowlisted vendor phrase are exempt (doc 17 §8.1; ADR-19)',
  },
  {
    // Unfilled placeholders fail wherever they survive, comments included.
    re: /\{\{[A-Z][A-Z_0-9]+\}\}/,
    why: 'an unfilled {{PLACEHOLDER}} — fill it or remove it (BUILD.md §9.3; ADR-19)',
  },
]

/** ICU argument types that would locale-format a number or date inside a message.
 *  Numbers enter copy only as pre-formatted `{value}` strings from fmt-v0 (ADR-19). */
export const ICU_BANNED = /\{\s*[A-Za-z0-9_]+\s*,\s*(number|date|time|plural|selectordinal)\b/
