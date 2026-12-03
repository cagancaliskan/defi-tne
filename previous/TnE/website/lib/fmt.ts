/* fmt-v0 — the number-formatting contract. PRD §2.11.

   "One module, and no number is ever formatted anywhere else. A number formatted inline is
   a number that will drift from its twin on another surface, and the two surfaces will
   eventually be in the same meeting."

   Doc 18 puts this ahead of type, colour and the wordmark in the build order, for one
   reason: for a benchmark company the identity is how you set a price table. A customer
   decides whether to believe the number in the second before they read it.

   THE LOCALE TRAP, and it is why every call below passes 'en-US' explicitly:
   the build machine is Turkish and the buyer is not. Turkish locale renders 2.190,50 where
   a US CFO expects 2,190.50. Any path that reaches for the ambient locale silently produces
   a correct-looking number that reads as wrong — or as a hundredfold error. "$2,19 in a
   price table costs more credibility than a missing feature." An ESLint rule bans bare
   toLocaleString(), and scripts/golden.test.mjs runs twice, the second time under
   LC_ALL=tr_TR.UTF-8, failing on any byte difference. */

export const LOCALE = 'en-US' as const

/** U+2212. Rule §2.11.4: a leading minus with a fixed-width glyph, never parentheses,
 *  and never red as the only signal — colour is never the sole carrier of meaning. */
const MINUS = '−'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Rule 2: precision is a property of the COLUMN, not the value. $2.19 beside $11.06,
 *  never $2.190 beside $11.1. Callers pass the column's decimals; this never guesses. */
export function num(value: number, decimals: number): string {
  const s = new Intl.NumberFormat(LOCALE, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: true, // rule §2.11.4: thousands comma, always. decimal period, always.
  }).format(Math.abs(value))
  return (value < 0 ? MINUS : '') + s
}

/** Money in the display form. Rule 8: presentation never mutates the stored value —
 *  rounding happens here, at the last moment, on the way out. */
export function money(value: number, decimals: number): string {
  return (value < 0 ? MINUS : '') + '$' + num(Math.abs(value), decimals)
}

/** Rule §2.11.4: `26 Aug 2026`, unambiguous across US and EU readers. Never 08/26/26.
 *
 *  Takes an ISO string, never a Date built at render time. A timestamp derived from
 *  Date.now() is a fabricated observation — it is the defect that made every visitor to
 *  the prototype see a figure dated to their own page load. ESLint bans new Date() in
 *  app/ and components/ so it cannot come back. */
export function date(iso: string): string {
  const d = parseZ(iso)
  return `${d.day} ${MONTHS[d.month - 1]} ${d.year}`
}

/** Rule 4: `26 Aug 2026 14:00 UTC`. A price without a time is not a price. */
export function stamp(iso: string): string {
  const d = parseZ(iso)
  return `${date(iso)} ${pad(d.hour)}:${pad(d.minute)} UTC`
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Parses ISO 8601 that MUST end in Z. Anything else throws at build time: a figure whose
 *  timezone is ambiguous is a figure that cannot be cited. */
export function parseZ(iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?Z$/.exec(iso)
  if (!m) {
    throw new Error(
      `fmt-v0: observedAt must be ISO 8601 ending in Z, got ${JSON.stringify(iso)}. ` +
        `A figure without an unambiguous UTC timestamp cannot be published (PRD §2.11 rule 4).`,
    )
  }
  return {
    year: +m[1], month: +m[2], day: +m[3],
    hour: +m[4], minute: +m[5], second: m[6] ? +m[6] : 0,
  }
}

/** Rule 7: zero, null and unmeasured are visually distinct — `0` · `—` · `n/a`, never all
 *  rendered as 0. A measured zero and an unmeasured field mean opposite things to a CFO. */
export type Value = number | null | 'unmeasurable'

export function value(v: Value, decimals: number, kind: 'money' | 'plain' = 'money'): string {
  if (v === 'unmeasurable') return 'n/a'
  // rule 7: zero, null and unmeasured are visually distinct. The money form keeps its
  // currency mark so the slot reads "$ —" — a price that has not been measured yet, not
  // a missing field.
  if (v === null) return kind === 'money' ? '$—' : '—'
  return kind === 'money' ? money(v, decimals) : num(v, decimals)
}

/** Rule 3: the unit is always present. A number without a unit cannot be quoted, cited or
 *  checked. Units are a closed set so a typo cannot invent one. */
export type Unit = '$/GPU-hr' | '$/M dTok' | 'USD' | '×' | '%'

/** Rule §2.11.4: percentages get one decimal by default, unit attached — "and never a
 *  percentage where an absolute number would be checkable." */
export function pct(v: number, decimals = 1): string {
  return num(v, decimals) + '%'
}

/** RFC 822 date for the RSS feed, e.g. `Fri, 28 Aug 2026 00:00:00 GMT`.
 *
 *  Built WITHOUT `new Date()`, deliberately. The ESLint rule that bans the constructor in
 *  rendered code caught the first version of this function, and the rule was right to:
 *  loosening it "just for the feed" is exactly how a clock read gets back into a page
 *  whose product is provenance. The weekday comes from Zeller's congruence instead, which
 *  is deterministic, timezone-free and cannot drift.
 *
 *  It also removes a real class of bug — `new Date('2026-08-28')` parses as UTC while
 *  `new Date('2026-08-28T00:00')` parses as local, and on a Turkish machine those are
 *  different days. */
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function rfc822(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate)
  if (!m) throw new Error(`rfc822: expected YYYY-MM-DD, got ${JSON.stringify(isoDate)}`)
  const y = +m[1]
  const mo = +m[2]
  const d = +m[3]

  // Zeller: January and February count as months 13 and 14 of the previous year.
  const zm = mo < 3 ? mo + 12 : mo
  const zy = mo < 3 ? y - 1 : y
  const k = zy % 100
  const j = Math.floor(zy / 100)
  const h =
    (d + Math.floor((13 * (zm + 1)) / 5) + k + Math.floor(k / 4) + Math.floor(j / 4) + 5 * j) % 7
  // Zeller's h: 0 = Saturday. Shift to 0 = Sunday.
  const weekday = DAYS[(h + 6) % 7]

  return `${weekday}, ${pad(d)} ${MONTHS[mo - 1]} ${y} 00:00:00 GMT`
}
