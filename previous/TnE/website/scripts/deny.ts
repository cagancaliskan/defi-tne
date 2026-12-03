/* The forbidden-string register. This is a LEGAL control, not a style guide.

   BUILD.md §11 ships 34 entries and cites "26 strings, doc 07 §7.3 and doc 17 §9" via
   INDEX.md. Both halves of that citation are wrong: the second table is doc 17 §8.1 (§9 is
   a behavioural "what not to do" table), and the real distinct count across the two tables
   is 43. The corpus keeps its own merged master in paket-1-insa.md. This file is built
   from that, not from the transcription.

   The reason, once, from doc 07 §7.3: "The moment our marketing says a buyer will make
   money because of something T&E does, we have written the government's case for them, in
   our words, on our website. That is how the SEC won Munchee: the structure was arguably
   fine and the copy convicted them."

   Failure mode is a hard fail. The corpus describes no warning tier anywhere. */

export type Rule = { s: string; src: string }

export const DENY: Rule[] = [
  // ── A · securities / Howey "expectation of profits" — doc 07 §7.3 r1–r4, PRD §0.3
  { s: 'lock in', src: 'doc 07 §7.3 r1' },
  { s: 'locked in today', src: 'doc 07 §7.3 r1' },
  { s: 'appreciate', src: 'PRD §0.3; doc 07 §7.3 r2' },
  { s: 'your credits', src: 'doc 07 §7.3 r2' },
  { s: 'returns', src: 'PRD §0.3; doc 07 §7.3 r3 — absent from BUILD.md §11' },
  { s: 'yield', src: 'PRD §0.3; doc 07 §7.3 r3' },
  { s: 'roi', src: 'doc 07 §7.3 r3' },
  { s: 'traders on', src: 'doc 07 §7.3 r3' },
  { s: 'investment', src: 'PRD §0.3; doc 07 §7.3 r4 — absent from BUILD.md §11, which allowlisted "investment advice" against a denial that was never there' },
  { s: 'asset class', src: 'doc 07 §7.3 r4' },
  { s: 'portfolio', src: 'doc 07 §7.3 r4' },
  { s: 'position value', src: 'doc 07 §7.3 r4' },
  { s: 'prices will rise', src: 'doc 03 §2 r7' },
  { s: 'get ahead of the price', src: 'doc 07 §7.3 — BUILD.md §11 has "get ahead of the increase", which has NO substring relationship to the corpus phrase "get ahead of the price increase"' },

  // ── B · accounting-compulsion — doc 07 §7.3 r8, doc 16 §6.3
  { s: 'auditor will require', src: 'doc 07 §7.3 r8' },
  { s: 'auditors will require', src: 'doc 07 §7.3 r8' },
  { s: 'auditor requires', src: 'doc 16 §6.3 — present tense escapes BUILD.md §11' },
  { s: 'onerous', src: 'doc 16 §6.3' },

  // ── C · savings / price-led — doc 07 §7.3 r6, doc 17 §8.1 r4
  { s: 'guaranteed savings', src: 'PRD §0.3; doc 16 §6.3' },
  { s: 'guaranteed', src: 'doc 17 §8.1 r6' },
  { s: 'savings', src: 'doc 17 §8.1 r4' },
  { s: 'cheap', src: 'doc 17 §8.1 r4' },
  { s: 'discount', src: 'doc 17 §8.1 r4' },
  { s: '% off', src: 'doc 17 §8.1 r4' },
  { s: 'wholesale', src: 'doc 17 §8.1 r4' },
  { s: 'bulk', src: 'doc 17 §8.1 r4' },
  { s: 'arbitrage', src: 'doc 17 §8.1 r4' },
  { s: 'spread capture', src: 'doc 17 §8.1 r4' },

  // ── D · provider ToS / credit transfer — doc 07 §7.3 r5, doc 17 §8.1 r1, r5
  { s: 'we buy credits', src: 'doc 07 §7.3 r5' },
  { s: 'buy credits', src: 'doc 17 §8.1 r1' },
  { s: 'sell credits', src: 'doc 17 §8.1 r1' },
  { s: 'we resell', src: 'doc 07 §7.3 r5' },
  { s: 'resell credits', src: 'doc 07 §7.3 r5' },
  { s: 'resale', src: 'doc 17 §8.1 r2 — a different token from "resell"' },
  { s: 'unused api credits', src: 'doc 17 §8.1 r5' },
  { s: 'expiring credits', src: 'doc 17 §8.1 r5' },
  { s: 'startup credits', src: 'doc 17 §8.1 r5' },

  // ── E · grey-market register — doc 17 §8.1 r2, r6.
  // doc 17 §8: "The association is made in seconds, by exactly the buyers who matter, and
  // it is not made consciously — which is why arguing against it afterwards does not work.
  // It has to be prevented at the level of vocabulary."
  { s: 'marketplace', src: 'doc 17 §8.1 r2' },
  { s: 'secondary market', src: 'doc 17 §8.1 r2' },
  { s: 'second-hand', src: 'doc 17 §8.1 r2' },
  { s: 'surplus', src: 'doc 17 §8.1 r2' },
  { s: 'excess capacity', src: 'doc 17 §8.1 r2' },
  { s: 'risk-free', src: 'doc 17 §8.1 r6' },
  { s: 'no kyc', src: 'doc 17 §8.1 r6' },
  { s: 'anonymous', src: 'doc 17 §8.1 r6' },

  // ── F · dealer / principal language — doc 07 §7.3 r7. "Solicit, route, never make."
  { s: 'our price is', src: 'doc 07 §7.3 r7 — absent from BUILD.md §11' },
  { s: 'quote you a price', src: 'doc 07 §7.3 r7 — absent from BUILD.md §11' },
  { s: "we'll quote", src: 'doc 07 §7.3 r7' },

  // ── G · operating-status overclaim — doc 11 Part 2.3, doc 17 §9
  { s: 'we operate', src: 'doc 11 Part 2.3' },
  { s: 'we clear', src: 'doc 11 Part 2.3' },
  { s: 'we publish an index', src: 'doc 11 Part 2.3' },
  { s: 'our members', src: 'doc 11 Part 2.3' },
  { s: 'our exchange', src: 'doc 17 §8.1 carve-out' },
  { s: 'benchmark', src: 'doc 17 §9 — never call anything currently produced a benchmark' },

  // ── H · competitor naming — doc 17 §9, doc 14 §6 R8. "Never name a competitor first."
  { s: 'touchmark', src: 'doc 17 §9' },
  { s: 'silicon data', src: 'doc 17 §9' },
  // 'Ornn' is deliberately NOT here: three letters, too collision-prone as a substring.
  // Enforced by review instead — the corpus itself flags this matcher choice as open.

  // ── I · retired positioning — doc 07 line 241
  { s: 'ad exchange', src: 'doc 07 — "Never say \'an ad exchange, but for AI tokens.\'"' },

  // ── J · house style
  { s: 'revolutionis', src: 'house style' },
  { s: 'revolutioniz', src: 'house style' },
  { s: 'democratis', src: 'house style' },
  { s: 'democratiz', src: 'house style' },
  { s: 'seamless', src: 'house style' },
  { s: 'cutting-edge', src: 'house style' },
  { s: 'game-chang', src: 'house style' },
  { s: 'best-in-class', src: 'house style' },

  // ── K · unfilled placeholders. These must fail the build until replaced.
  { s: '{{FOUNDER_2}}', src: 'BUILD.md §9.3' },
  { s: '{{CONTACT_NAME}}', src: 'BUILD.md §9.5' },
  { s: '{{CONTACT_EMAIL}}', src: 'BUILD.md §9.5' },
  { s: 'lorem', src: 'BUILD.md §11' },
]

/* Words that must not be matched as substrings of a longer, legitimate word.
   'provision' is deliberately NOT in DENY: doc 16 §6.3 bans it, but the corpus itself uses
   "Bedrock Provisioned Throughput" throughout and doc 07 §7.3 r8's PERMITTED replacement
   wording is "this becomes a provision question". Banning the stem would delete the
   sentence the site most needs. Enforced by review. */
export const WORD_BOUNDARY = true

export const PATTERNS: { re: RegExp; why: string }[] = [
  {
    // BUILD.md §11's version misses the corpus's own canonical example, "Save 30–70%",
    // because an en dash sits where the % is expected. Ranges are matched here.
    re: /\b(save|saving|savings|reduce|cut)\w*\s+\d+\s*(?:[–—-]\s*\d+\s*)?%/i,
    why: 'a savings percentage, in any form — doc 07 §7.3 r6',
  },
  {
    re: /\b\d+\s*%\s*(savings|cheaper|less|off)\b/i,
    why: 'a savings percentage — doc 07 §7.3 r6',
  },
  {
    re: /\b(?:sixty|fifty|forty|thirty|twenty|ten|hundred)\s+percent\s+(off|cheaper|less)\b/i,
    why: 'a spelled-out savings percentage — doc 07 §7.3 r6',
  },
  {
    // CASE-SENSITIVE, deliberately. doc 17 §8.1: "The CI lint therefore allows the exact
    // string `Exchange of AI` and still rejects `exchange` as a common noun — a capitalised
    // proper noun is a different token from a lowercase one, and the rule is enforceable
    // precisely because of that." BUILD.md §11 carries /i, which defeats the carve-out and
    // lets lowercase "exchange of ai" through.
    re: /\bexchange\b(?!\s+of\s+AI)/,
    why: '`exchange` as a common noun — only the proper noun "Exchange of AI" is exempt (doc 17 §8.1)',
  },
]
