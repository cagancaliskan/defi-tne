/* The only keys that may keep a word from plain-words.ts (Wave 7, W7-L1, 26 Sep 2026;
   w7-hold-line.md §7.2). Nothing is added here to make a draft pass: a banned word is rewritten,
   EN and TR together, keys unchanged.

   Five reasons, and only these:
     · `legal`    — an R27 key (legal-keys.ts): the words that were signed;
     · `sense`    — the word in another meaning than the banned one ("priority tier", a plan's
                    tiers, a report that prints);
     · `name`     — a proper name or a record's own label the glossary keeps;
     · `audience` — rendered only to a staff, index or regulator seat, never to a customer
                    (D1: "prints … stay index/regulator only");
     · `debt`     — a hit W7 found and did not fix, counted against DEBT_CEILING and owned. There
                    are none since 12 Oct 2026 (debt-register #74); the reason stays for the next one.

   An allowance whose key has gone, or that no longer matches its row, fails the test. */

export type WordAllowance = { id: string; key: string; locale: 'en' | 'tr'; reason: 'legal' | 'sense' | 'name' | 'audience' | 'debt'; why: string }

export const PLAIN_WORDS_ALLOW: readonly WordAllowance[] = [
  // ── G-print: "print" as the index's word stays with index and regulator seats ─────────────────
  { id: 'G-print', key: 'charts.series.printsInWindow', locale: 'en', reason: 'audience', why: 'the Technical data window for index and regulator seats only (lib/charts/entitlement, D1)' },
  { id: 'G-print', key: 'register.refusals.report_recon_required', locale: 'en', reason: 'sense', why: 'a report prints its delta: the ordinary verb, not an index print' },
  { id: 'G-print', key: 'register.reports.noRecon', locale: 'en', reason: 'sense', why: 'a report prints the gap: the ordinary verb' },
  { id: 'G-print', key: 'register.reports.headlineSuppressed', locale: 'en', reason: 'sense', why: "the report's delta, printed: the ordinary verb" },

  // ── G-listing, G-venue: signed texts ─────────────────────────────────────────────────────────
  { id: 'G-listing', key: 'market-buyer.nda.body', locale: 'en', reason: 'legal', why: 'R27: the confidentiality agreement' },
  { id: 'G-listing', key: 'market-seller.wizard.delivery.tripwire', locale: 'en', reason: 'legal', why: 'R27: the no-forward-delivery text' },
  { id: 'G-venue', key: 'onboarding.acknowledgements.kinds.mirror_intermediation_ban.body', locale: 'en', reason: 'legal', why: 'R27: an acknowledgement body' },
  { id: 'G-venue', key: 'onboarding.acknowledgements.kinds.imbalance_terms.body', locale: 'en', reason: 'legal', why: 'R27: an acknowledgement body' },
  { id: 'G-venue', key: 'common.staff.halt.description', locale: 'en', reason: 'audience', why: "the header's Halt… sheet, drawn for halt.* holders (staff) only" },

  // ── G-tier: the other senses (the verification debt was rewritten on 12 Oct 2026, debt #74) ───
  { id: 'G-tier', key: 'market-common.instrument.anthropic_pt', locale: 'en', reason: 'sense', why: '"priority tier": the vendor\'s product name' },
  { id: 'G-tier', key: 'register.enum.kind.priority_tier', locale: 'en', reason: 'sense', why: '"priority tier": the vendor\'s product name' },
  { id: 'G-tier', key: 'register.connect.provider.anthropic.hides', locale: 'en', reason: 'sense', why: '"priority-tier terms": the vendor\'s product' },
  { id: 'G-tier', key: 'register.billing.floorRule', locale: 'en', reason: 'sense', why: "a plan's price tier, not a verification tier" },
  { id: 'G-tier', key: 'register.billing.tiers', locale: 'en', reason: 'sense', why: "the plan's price tiers, not verification" },

  // ── C3-mirror: the signed acknowledgement's own name is a legal key, so it keeps its words ────
  { id: 'C3-mirror', key: 'onboarding.acknowledgements.kinds.mirror_intermediation_ban.name', locale: 'en', reason: 'legal', why: 'R27: the name of the acknowledgement a member signs; counsel holds the legal keys (Q3 replaced the word in customer copy, not here)' },

  // G-tranche had three `debt` rows here — the likely-unused alert mails (`mail.alert.strand_*`). They were
  // rewritten in plain words on 12 Oct 2026 (Round 4 · Part 2, debt #74): "the last day to act", not "the lock
  // date". The row is `zero` now and DEBT_CEILING no longer names it.
]
