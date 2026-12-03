/* Deliberate exemptions from the copy lint.

   BUILD.md §11 states there are "exactly two deliberate allowlists in shipping copy". That
   is false against §9's own verbatim copy — running the full corpus denylist over it
   produces more, and pretending otherwise means someone silently loosens a rule at 1 a.m.
   rather than adding a documented line here. So this is a table, and every row carries the
   corpus line that authorises it.

   The rule for adding one: an allowlist is for a string that is forbidden IN GENERAL but
   correct HERE — a denial, a vendor's own term, an attributed quotation, a field name. It
   is never for "the linter is annoying". If you cannot name the corpus line, change the
   copy instead. */

export type Allow = {
  /** Path suffix the exemption applies to. */
  file: string
  /** The exact string being exempted. */
  needle: string
  /** Why it is not a violation — must cite the corpus or the vendor. */
  why: string
}

export const ALLOW: Allow[] = [
  // ── the two BUILD.md §11 names ──────────────────────────────────────────
  {
    file: 'app/page.tsx',
    needle: 'exchange',
    why: 'Desk step: Microsoft\'s own dated policy, quoted and linked to learn.microsoft.com. Note the vendor\'s phrase is "one final exchange", NOT §11\'s "one final Azure exchange" — the word Azure had been inserted into a vendor sentence to satisfy the linter, which doc 12 Standing rule 3 forbids ("verbatim with a citation, or rewritten as an unquoted paraphrase; there is no third option").',
  },
  {
    file: 'app/legal/page.tsx',
    needle: 'investment',
    why: 'Appears only inside the required denial "Nothing on this site is an offer, a price quotation, or investment advice." Removing it to satisfy the linter would delete a required disclaimer — the exact inversion the rule exists to prevent (BUILD.md §11).',
  },

  // ── the ones §11 does not name, found by running the full corpus list ───
  {
    file: 'app/page.tsx',
    needle: 'savings',
    why: '"savings-plan-supported services" is Microsoft\'s product name inside an attributed statement of their exchange policy. doc 17 §8.1 r4 bans the price-led register, not a vendor\'s product name.',
  },
  {
    file: 'app/legal/page.tsx',
    needle: 'we operate',
    why: 'Appears only inside the perimeter denial "no trading venue is operated". The DENY entry is deliberately the affirmative "we operate" so the negation passes — BUILD.md §11: "Never loosen an entry to a bare verb phrase; you would ban the sentence the site most needs to say."',
  },
  {
    file: 'components/site-footer.tsx',
    needle: 'we publish an index',
    why: 'The standing perimeter line is a DENIAL: "does not publish an index". Three denials, all currently true, all independently checkable (doc 17 §8.4).',
  },
  {
    file: 'components/site-footer.tsx',
    needle: 'sell credits',
    why: 'doc 17 §8.4 commitment 1, required on the site permanently and verbatim: "We do not buy, sell, broker or hold provider credits or API keys, and we never will under this business model."',
  },
  {
    file: 'components/site-footer.tsx',
    needle: 'buy credits',
    why: 'Same sentence — doc 17 §8.4 commitment 1, a denial.',
  },
  {
    file: 'app/method/page.tsx',
    needle: 'benchmark',
    why: 'Appears only in the self-denial that this is not one: "Never an index, never a benchmark — a dated observation of posted rates." doc 17 §3.4 r6 requires publishing what would falsify the figure, which means naming what it is not.',
  },
  {
    file: 'app/method/page.tsx',
    needle: 'marketplace',
    why: 'A declared stratum name in the panel. §8 requires the panel be listed by name with marketplace "counted, reported, and excluded from the range" — the word is a data field here, not a description of this project.',
  },
  {
    file: 'data/h100-posted-2026-08.json',
    needle: 'marketplace',
    why: 'The stratum enum value in the capture record. §8 defines the three strata as hyperscaler, neocloud, marketplace.',
  },
  {
    file: 'data/schema.ts',
    needle: 'marketplace',
    why: 'The stratum enum in the zod schema. §8.',
  },
  {
    file: 'components/observations-table.tsx',
    needle: 'marketplace',
    why: 'Compares against the stratum enum value to grey out excluded rows. §8 defines the three strata as hyperscaler, neocloud, marketplace.',
  },
  {
    file: 'components/dispersion-plot.tsx',
    needle: 'marketplace',
    why: 'Renders the stratum label and its exclusion note on the plot. §8: "counted, reported, excluded from the range."',
  },
  {
    file: 'components/market-table.tsx',
    needle: 'marketplace',
    why: 'The stratum enum from the capture, used to group rows and to label the excluded group. §8 defines the three strata as hyperscaler, neocloud, marketplace and requires the excluded one be named and reported rather than dropped — the same ground the dispersion plot and the observations table stood on before this component replaced both.',
  },
  {
    file: 'components/panel-matrix.tsx',
    needle: 'marketplace',
    why: 'Groups the matrix rows by the stratum enum and labels the excluded group. Same ground as the plot and the observations table: §8 defines the three strata as hyperscaler, neocloud, marketplace, and requires the excluded stratum be named rather than dropped.',
  },
]

/** Inline escape hatch: {@literal {/* lint-copy-allow: reason *​/}} on or just before the line. */
const INLINE = /lint-copy-allow:\s*([^*\n]+)/

export function isAllowed(file: string, src: string, at: number, _needle: string): boolean {
  for (const a of ALLOW) {
    if (file.endsWith(a.file) && _needle.toLowerCase().includes(a.needle.toLowerCase())) return true
    if (file.endsWith(a.file) && a.needle.toLowerCase().includes(_needle.toLowerCase())) return true
  }
  // An inline annotation applies to the 6 lines above the hit and the line itself, so a
  // comment can sit above a JSX block rather than inside its text.
  const before = src.slice(0, at)
  const lines = before.split('\n')
  const window = lines.slice(Math.max(0, lines.length - 7)).join('\n')
  return INLINE.test(window)
}
