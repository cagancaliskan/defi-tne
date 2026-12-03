/* THE BANNED WORDS, IN ONE PLACE (Wave 7, W7-L1, 26 Sep 2026; w7-hold-line.md §7.1, plan §6,
   DECISIONS-SPEC §8 — the founder's 25 Sep answers).

   Every word a reader must not meet is one row here: its id, its English and Turkish patterns, the
   namespaces it is banned in, its status, what it is replaced by, and the test that holds it.
   `plain-words.test.ts` reads this table; `plain-words-allow.ts` names the only exceptions, each
   with one of five reasons. A banned word is added HERE — never allowed without a reason
   (CLAUDE.md checklist).

   SCOPES
     · customer   — the namespaces a customer or a provider reads: account, alerts, auth, charts,
                    common, landing, market-*, onboarding, provider, register, settings, states,
                    transfers;
     · +mail      — and the customer's mail (`mail.json`);
     · staff      — admin, compliance, desk, index;
     · everywhere — every namespace but `dev` (the component gallery).
   `method` and `report` are golden-pinned: only the founder bans (F-*) reach them.

   STATUSES
     · zero    — no hit outside the allow table;
     · debt    — a ratchet: its hits are allow rows with reason `debt`, capped at the count at W7
                 start (DEBT_CEILING). A new hit fails; so does a debt row that no longer matches.
                 No row is `debt` today: the last one (G-tier) was rewritten on 12 Oct 2026;
     · counsel — a word held for counsel (C3_STATUS, the copy gate's TR_DENYLIST_STATUS pattern):
                 while `pending` its hits are reported, not failed. Answered on 11 Oct 2026 (Q3), so
                 the three C3 words are `zero` and no row waits. The status stays for the next question.

   Before matching, a `{placeholder}` and an empty rich-text tag (`<cap></cap>`) are replaced by
   `W` — `{tier}` is not the word "tier" — and an ICU plural's head and selectors are dropped, so
   the words inside its branches are still read. */

export type Scope = 'customer' | 'customer+mail' | 'staff' | 'staff+provider' | 'everywhere'
export type Status = 'zero' | 'debt' | 'counsel'

export type WordRow = {
  id: string
  en: readonly RegExp[]
  tr: readonly RegExp[]
  scope: Scope
  status: Status
  /** What a reader meets instead. */
  instead: string
  /** The test that holds the row. A row held elsewhere (`glossary.test`) is not scanned twice. */
  heldBy: 'plain-words' | 'glossary.test' | 'no-officer-words + plain-words'
  /** Keys outside the rule by design (the roles matrix names the roles). */
  exempt?: readonly RegExp[]
}

export const CUSTOMER_NS = [
  'account', 'alerts', 'auth', 'charts', 'common', 'landing', 'market-buyer', 'market-common', 'market-seller',
  'onboarding', 'provider', 'register', 'settings', 'states', 'transfers',
] as const
export const STAFF_NS = ['admin', 'compliance', 'desk', 'index'] as const

/** The founder answered Q3 on 11 Oct 2026 (Round 4 · Part 2): the three C3 words — corridor,
 *  desk-brokered, mirror intermediation — are replaced in customer copy by "allowed price range",
 *  "arranged by the T&E desk" and "own-use pledge". The legal keys that carry them (the signed
 *  acknowledgement's name) keep the words that were signed, as `legal` allowances. */
export const C3_STATUS: 'pending' | 'answered' = 'answered'

export const PLAIN_WORDS: readonly WordRow[] = [
  // ── the founder's bans (25 Sep 2026, DECISIONS-SPEC §8) ─────────────────────────────────────
  { id: 'F-demo', en: [/\bdemos?\b/i], tr: [/\bdemo\b/i], scope: 'everywhere', status: 'zero', instead: 'nothing: the demo switch is gone (answer 3)', heldBy: 'plain-words' },
  { id: 'F-friday', en: [/\bfriday\b/i], tr: [/\bcuma\b/i], scope: 'everywhere', status: 'zero', instead: '"Weekly review" (staff) / "Weekly summary" (customer); TR "Haftalık değerlendirme" (Q-F1, V34)', heldBy: 'plain-words' },
  {
    id: 'F-officer',
    en: [/\bofficers?\b/i],
    tr: [/yetkili(si|niz|leri)/i],
    scope: 'customer+mail',
    status: 'zero',
    instead: 'people, or "you" (D12): a one-person or personal account never reads a role word',
    heldBy: 'no-officer-words + plain-words',
    exempt: [/^settings\.roles\./],
  },
  { id: 'S-dashboards', en: [/\broadmap\b/i, /\b(provider|market) five\b/i, /\bweekly four\b/i], tr: [], scope: 'everywhere', status: 'zero', instead: 'Getting to the filing · Transfers · Provider consent · Last four weeks (plan §6)', heldBy: 'plain-words' },

  // ── the Wave 1 glossary, held by glossary.test.ts (customer namespaces) ──────────────────────
  { id: 'G1', en: [/\bslices?\b/i], tr: [/dilim/i], scope: 'customer', status: 'zero', instead: 'transfer', heldBy: 'glossary.test' },
  { id: 'G2', en: [/\blift(s|ed)?\b/i], tr: [], scope: 'customer', status: 'zero', instead: 'Buy', heldBy: 'glossary.test' },
  { id: 'G3', en: [/\bseats?\b/i], tr: [/koltu[kğ]/i], scope: 'customer', status: 'zero', instead: 'role, or person', heldBy: 'glossary.test' },
  { id: 'G4', en: [/\bstrand(ed|ing)?\b/i], tr: [/atıl/i], scope: 'customer', status: 'zero', instead: 'likely unused', heldBy: 'glossary.test' },
  { id: 'G5', en: [/\battest(s|ed|ation)?\b/i], tr: [], scope: 'customer', status: 'zero', instead: 'ownership check; why the price is low (signed)', heldBy: 'glossary.test' },
  { id: 'G6', en: [/\bunbacktested\b/i], tr: [], scope: 'customer', status: 'zero', instead: 'early estimate', heldBy: 'glossary.test' },
  { id: 'G7', en: [/\bRFQs?\b/], tr: [], scope: 'customer', status: 'zero', instead: 'Ask for prices', heldBy: 'glossary.test' },
  { id: 'G8', en: [/\bKYB\b/], tr: [/\bKYB\b/], scope: 'customer', status: 'zero', instead: 'company verification', heldBy: 'glossary.test' },

  // ── the rest of plan §6, customer screens ────────────────────────────────────────────────────
  { id: 'G-print', en: [/\bprint(s|ed|ing)?\b/i], tr: [/\bbaskı/i], scope: 'customer+mail', status: 'zero', instead: '"entered in the index", "Complete"', heldBy: 'plain-words' },
  { id: 'G-listing', en: [/\blistings?\b/i], tr: [], scope: 'customer', status: 'zero', instead: 'offer', heldBy: 'plain-words' },
  { id: 'G-allin', en: [/\ball-in\b/i], tr: [], scope: 'customer', status: 'zero', instead: 'total per unit', heldBy: 'plain-words' },
  { id: 'G-evidence', en: [/evidence pack/i], tr: [/kanıt paketi/i], scope: 'customer', status: 'zero', instead: 'proof of transfer', heldBy: 'plain-words' },
  { id: 'G-tranche', en: [/\btranches?\b/i, /\block date/i], tr: [], scope: 'customer+mail', status: 'zero', instead: '"ends", "last day to act" (the three likely-unused alert mails were rewritten on 12 Oct 2026, debt #74)', heldBy: 'plain-words' },
  { id: 'G-dtok', en: [/\bdtok\b/i], tr: [], scope: 'customer', status: 'zero', instead: 'per million tokens', heldBy: 'plain-words' },
  { id: 'G-lease', en: [/lease screen/i], tr: [], scope: 'customer', status: 'zero', instead: 'accounting check', heldBy: 'plain-words' },
  { id: 'G-blast', en: [/blast radius/i], tr: [], scope: 'customer', status: 'zero', instead: 'upcoming list-price changes', heldBy: 'plain-words' },
  { id: 'G-umbrella', en: [/\bumbrella\b/i, /\bleaf\b/i, /W leaves\b/], tr: [], scope: 'customer', status: 'zero', instead: 'contains N commitments (W3 rewrote the register)', heldBy: 'plain-words' },
  { id: 'G-ingest', en: [/\bingest/i], tr: [/veri alım/i], scope: 'customer', status: 'zero', instead: 'updates', heldBy: 'plain-words' },
  { id: 'G-venue', en: [/\bvenue\b/i], tr: [], scope: 'customer', status: 'zero', instead: '"Exchange of AI", or rephrase (ui-rules §7)', heldBy: 'plain-words' },
  { id: 'G-tier', en: [/\btiers?\b/i], tr: [], scope: 'customer', status: 'zero', instead: 'Verification: Read · Buy · Sell ("priority tier", plan tiers and "Tier to apply for" are other senses)', heldBy: 'plain-words' },
  { id: 'G-cliff', en: [/\bcliff\b/i], tr: [], scope: 'customer', status: 'zero', instead: 'Azure reservation exchange closes 1 Feb 2027', heldBy: 'plain-words' },
  { id: 'G-palette', en: [/command palette/i], tr: [/komut paleti/i], scope: 'everywhere', status: 'zero', instead: 'Search / Ara', heldBy: 'plain-words' },
  { id: 'G-founder', en: [/FOUNDER INPUT/], tr: [/FOUNDER INPUT/], scope: 'customer', status: 'zero', instead: 'Not final / Kesin değil (F4)', heldBy: 'plain-words' },

  // ── the three C3 words (Q3 answered 11 Oct 2026; rewritten 12 Oct 2026, debt #74) ─────────────
  { id: 'C3-corridor', en: [/\bcorridors?\b/i], tr: [/koridor/i], scope: 'customer', status: 'zero', instead: 'allowed price range', heldBy: 'plain-words' },
  { id: 'C3-desk', en: [/desk-brokered/i], tr: [], scope: 'customer', status: 'zero', instead: 'arranged by the T&E desk', heldBy: 'plain-words' },
  { id: 'C3-mirror', en: [/mirror[- ]intermediation/i], tr: [], scope: 'customer', status: 'zero', instead: 'own-use pledge', heldBy: 'plain-words' },

  // ── staff screens (W5 and W6 rewrote them; each now at zero) ─────────────────────────────────
  { id: 'S-amber', en: [/amber hold/i], tr: [/kehribar/i], scope: 'staff', status: 'zero', instead: 'low-price hold', heldBy: 'plain-words' },
  { id: 'S-ladder', en: [/sanction ladder/i], tr: [/yaptırım merdiveni/i], scope: 'staff', status: 'zero', instead: 'penalties', heldBy: 'plain-words' },
  { id: 'S-tm', en: [/\bTM alerts?\b/], tr: [], scope: 'staff', status: 'zero', instead: 'unusual activity', heldBy: 'plain-words' },
  { id: 'S-tuning', en: [/tuning log/i], tr: [], scope: 'staff', status: 'zero', instead: 'rule changes', heldBy: 'plain-words' },
  { id: 'S-authority', en: [/consent authorit(y|ies)/i], tr: [], scope: 'staff+provider', status: 'zero', instead: 'person who can consent', heldBy: 'plain-words' },
]

/** A `debt` row's ceiling: its allow rows at W7 start (26 Sep 2026). Lowered by hand, never raised.
 *  Empty since 12 Oct 2026 (Round 4 · Part 2, debt #74): G-tier's six `onboarding.kyb.*` strings now
 *  say "level", and G-tranche was rewritten by W0. */
export const DEBT_CEILING: Readonly<Record<string, number>> = {}

/** Plan §6's table, row by row (its first column, verbatim), mapped to the registry rows that hold
 *  it or to why it is kept rather than banned. plain-words.test.ts parses the table from the plan
 *  and fails on a row this map does not carry, so the glossary cannot silently lose one. */
export const GLOSSARY_MAP: Readonly<Record<string, { ids?: readonly string[]; kept?: string }>> = {
  lift: { ids: ['G2'] },
  'list, new listing': { ids: ['G-listing'], kept: '"list" is an ordinary verb; the menu word is "Sell capacity"' },
  'RFQ, request quotes': { ids: ['G7'] },
  'quote (verb)': { kept: 'copy, not a bannable word: the action reads "Send a price"' },
  slice: { ids: ['G1'] },
  listing: { ids: ['G-listing'] },
  'slice schedule': { ids: ['G1'] },
  corridor: { ids: ['C3-corridor'] },
  'all-in': { ids: ['G-allin'] },
  'desk-brokered': { ids: ['C3-desk'] },
  'obtainable, per transaction': { kept: 'an enum gloss (market_form): rendered from its gloss table, never typed' },
  'class refused in writing': { kept: 'an enum gloss: rendered from its gloss table, never typed' },
  'attestation (seller ownership only)': { ids: ['G5'] },
  'distress attestation': { ids: ['G5'] },
  'evidence pack': { ids: ['G-evidence'] },
  'listed · matched · consent_requested · consented · executed · settled · printed': { ids: ['G-print'], kept: "the state words are held by <StateChip>'s gloss table (rule 10)" },
  'KYB T0–T2': { ids: ['G8', 'G-tier'] },
  'mirror-intermediation acknowledgement': { ids: ['C3-mirror'] },
  'stranded, stranding': { ids: ['G4'] },
  unbacktested: { ids: ['G6'] },
  '`[FOUNDER INPUT]`, customer screens': { ids: ['G-founder'] },
  'tranche, lock date': { ids: ['G-tranche'] },
  'Azure 1 Feb cliff': { ids: ['G-cliff'] },
  dTok: { ids: ['G-dtok'] },
  'lease screen': { ids: ['G-lease'] },
  'blast radius': { ids: ['G-blast'] },
  'umbrella, leaves': { ids: ['G-umbrella'] },
  'ingest runs': { ids: ['G-ingest'] },
  seat: { ids: ['G3'] },
  'amber hold': { ids: ['S-amber'] },
  'sanction ladder': { ids: ['S-ladder'] },
  'TM alert': { ids: ['S-tm'] },
  'tuning log': { ids: ['S-tuning'] },
  'consent authority': { ids: ['S-authority'] },
  'Command palette': { ids: ['G-palette'] },
  Assessment: { kept: '"Assessment" stays a word (few trades)' },
  '+0.6244/u': { kept: 'a number: formatted by fmt-v0 through <Money> per unit; lint:copy rejects a bare digit' },
  'Roadmap / Market / Provider five, Weekly four': { ids: ['S-dashboards'] },
}
