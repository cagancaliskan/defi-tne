/* Every anchor `/[locale]/method` resolves (critic B18; plan page map "every Figure.method
   anchor"). The method page renders one element with each id; tests/unit/report/
   method-anchors.test.ts crawls the source tree for `method: '#…'` and fails when a page
   uses an anchor this list does not carry. A new anchor is added here AND given copy in
   messages/<locale>/method.json — never silently pointed at the top of the page. */

/** The methodologies, each a full section — and two for the price chart (charts spec §1.6,
 *  §3.3.8; 25 Sep 2026): `candles-v0`, how a weekly or monthly candle is computed from the
 *  published days (the Technical legend's "Range of published days ↗"), and `software`, the
 *  notices of the software the charts are drawn with (Apache-2.0 §4; the in-chart attribution
 *  logo is off, so this is where the attribution lives). */
export const METHOD_SECTIONS = ['dtok-v0', 'strand-v0.1', 'spread-v0.1', 'corridor', 'screen', 'ref-v0', 'candles-v0', 'fees', 'lease-v0', 'ingest-v0', 'reconciliation', 'software'] as const

/** Alternative spellings in use, resolved as extra ids inside the section they name.
 *  `as const satisfies` (22 Sep 2026) rather than a `Record<string, …>` annotation: the
 *  annotation widened the keys to `string`, and the keys are anchors — `MethodAnchor` below
 *  needs them as literals. `satisfies` still refuses an alias that names no section. */
export const METHOD_ALIASES = {
  'spread-v0': 'spread-v0.1',
  'fee-engines': 'fees',
  lease: 'lease-v0',
  'strand-v0': 'strand-v0.1',
} as const satisfies Record<string, (typeof METHOD_SECTIONS)[number]>

const ALIAS_IDS = ['spread-v0', 'fee-engines', 'lease', 'strand-v0'] as const satisfies readonly (keyof typeof METHOD_ALIASES)[]

/** Short reference notes (messages `method.anchor.<id>`). */
export const METHOD_NOTES = [
  'register-commitment',
  'attestation',
  'consent',
  'evidence',
  'facts',
  'lifecycle',
  'market',
  'rfq',
  'desk-friday-v0',
  'desk-manual-input',
  'compliance-overview-v0',
  'compliance-kyb-v0',
  'compliance-waitlist-v0',
  'stepper',
  /* The market workspace's activity chart (M2, 22 Sep 2026, plan §2.5): executed slices per
     provider per ISO week, read from market.v_weekly_activity (migration 0042) and as fresh
     as the nightly refresh that stamps it — the chart's figures point here. */
  'market-activity-v0',
] as const

/* A TUPLE, NOT `readonly string[]` (22 Sep 2026, plan v4.1 §2.5). `DataTable`'s column
   provenance (components/app/data-table.tsx, `provenance.method`) is typed by
   `MethodAnchor`, so a column cannot point its method link at an anchor /method does not
   render — the same promise tests/unit/report/method-anchors.test.ts makes for
   `method: '#…'` by crawling the source, made by the compiler instead. `ALIAS_IDS` spells
   the alias keys out because `Object.keys` returns `string[]`; the `satisfies` above it and
   the equality check below keep the two lists from drifting. */
export const METHOD_ANCHORS = [...METHOD_SECTIONS, ...ALIAS_IDS, ...METHOD_NOTES] as const

/** One id the method page renders — a section, an alias or a reference note. No `#`. */
export type MethodAnchor = (typeof METHOD_ANCHORS)[number]

// Every alias key is in ALIAS_IDS and nothing else is: a compile error if the two drift.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
const aliasesComplete: Same<(typeof ALIAS_IDS)[number], keyof typeof METHOD_ALIASES> = true
void aliasesComplete
