/* The keys tests/unit/messages/glossary.test.ts lets keep a banned glossary word (Wave 1
   closing gate, BUILD-SPEC §2.8). Every entry names why. Nothing is added here to make a draft
   pass: a customer-facing word from the glossary (plan §6) is rewritten, not allowed.

   Three reasons only:
     · `legal`  — R27: a legal text is never moved, renamed or reworded without counsel (C3).
                  Its words are the words that were signed, so the glossary does not reach them.
     · `sense`  — the word is the ordinary word in its other meaning, not the glossary's term:
                  Turkish "Panel dilimi" is a decile, not a slice. ("saat dilimi", a time zone,
                  is excluded by the pattern itself, so it needs no entry.)
     · `name`   — a proper name or the record's own label that the glossary itself keeps.

   An entry that no longer matches a banned word, or names a key that no longer exists, fails
   the test: a stale allowance is a hole waiting for the next edit. */

export type Allowance = { key: string; locale: 'en' | 'tr'; reason: 'legal' | 'sense' | 'name'; why: string }

export const GLOSSARY_ALLOW: readonly Allowance[] = [
  // ── R27 legal texts (BUILD-SPEC §1 R27; C3 unanswered, so the conservative side holds) ──
  { key: 'market-seller.wizard.screen.distressConfirm', locale: 'en', reason: 'legal', why: 'the signed low-price statement ("I attest … stranded"), R27 wizard.screen.distressConfirm' },
  { key: 'market-seller.wizard.screen.distressConfirm', locale: 'tr', reason: 'legal', why: 'the signed low-price statement ("atıl"), R27' },
  { key: 'market-seller.wizard.delivery.tripwire', locale: 'en', reason: 'legal', why: 'R27 wizard.delivery.*: the no-forward-delivery text' },
  { key: 'market-seller.wizard.delivery.tripwire', locale: 'tr', reason: 'legal', why: 'R27 wizard.delivery.*' },
  { key: 'onboarding.acknowledgements.kinds.finality.body', locale: 'en', reason: 'legal', why: 'R27 acknowledgement body: the finality text a member signs' },
  { key: 'onboarding.acknowledgements.kinds.finality.body', locale: 'tr', reason: 'legal', why: 'R27 acknowledgement body' },

  // ── Turkish "dilim" in another sense ("saat dilimi", a time zone, is not matched at all) ──
  { key: 'alerts.digest.decile', locale: 'tr', reason: 'sense', why: '"Panel dilimi" — the panel decile, not a slice' },
]
