/* THE ONE LIST OF LEGAL KEYS (Wave 7, W7-L1, 26 Sep 2026; w7-hold-line.md §7.2, BUILD-SPEC R27).

   A legal text is never moved, renamed or reworded without counsel (C3 unanswered, so the
   conservative side holds). Its words are the words that were signed, so the word checks
   (plain-words, customer-sentences) do not reach them. This file is where "legal" is decided,
   once:

     · the source-of-inventory declaration, the delivery texts and the signed low-price statement
       (`market-seller.wizard.declaration.*`, `wizard.delivery.*`, `wizard.screen.distressConfirm`);
     · the acknowledgement names and bodies a member signs (`onboarding.acknowledgements.kinds.*`),
       and the confidentiality agreement (`market-buyer.nda.body`);
     · the refusals that restate the no-forward-delivery rule (`*.refusals.future_delivery_*`);
     · Wave 2's legal texts (`w2-sentence-length.test.ts` LEGAL): the buyer's confirmation act and
       the transfer terms a seller signs, the personal versions included;
     · the one tick of Sell in one screen (`market-seller.sell.act.confirm`, 9 Oct 2026, plan 3a
       lane B): the seller signs the source declaration AND the transfer terms with it, so it is
       the signed text the two ticks it replaced were (`wizard.declaration.confirm`,
       `sell.terms.confirm*`). Those older keys stay in the files and on this list unchanged (R27:
       never moved or reworded without counsel), even where no screen reads them today;
     · the personal accounts' binding texts (lib/auth/personal-texts.ts): new keys, never the company
       texts moved (R27). Today they are the two `*Personal` transfer-terms keys above; a personal
       text written later joins this list in the commit that writes it;
     · the trading prohibition a staff or index seat signs (`account.prohibition.statement`);
     · the PROVISIONAL personal texts (Round 4 · Part 2, W0 · C0b, 12 Oct 2026; founder Q1, 11 Oct:
       "YES, provisional on mocks"): the personal Sell tick (`market-seller.sell.act.confirmPersonal`),
       the own-use pledge (`onboarding.acknowledgements.kinds.mirror_intermediation_ban.bodyPersonal`)
       and the confidentiality agreement (`market-buyer.nda.bodyPersonal`); and, because every account
       signs all four onboarding acknowledgements before it trades (lib/queries/auth/onboarding.ts),
       the personal finality, telemetry and marketing bodies
       (`onboarding.acknowledgements.kinds.{finality,telemetry_licence,marketing_constraints}.bodyPersonal`,
       drafted 12 Oct 2026 beyond Q1's three, pending the founder's line). Drafted plainly, a
       sentence at most fifteen words, new keys beside the company texts, which are not moved (R27).
       Signable only while the adapter bundle is the mock one (PERSONAL_TEXTS_STATUS
       `provisional`, lib/auth/personal-texts.ts): a production build refuses
       `personal_texts_pending` until counsel's approval closes debt-register row 10. They are the
       words counsel will edit, so PROVISIONAL_LEGAL_KEYS names them apart.

   The consistency check — this list covers every `legal` row of `glossary-allow.ts` and every
   LEGAL pattern of `w2-sentence-length.test.ts` — lives in plain-words.test.ts. Those two files
   stay as they are. */

export type LegalKey = { re: RegExp; why: string }

export const LEGAL_KEYS: readonly LegalKey[] = [
  { re: /^market-seller\.wizard\.declaration\./, why: 'R27: the source-of-inventory declaration a seller signs' },
  { re: /^market-seller\.wizard\.delivery\./, why: 'R27: the no-forward-delivery texts' },
  { re: /^market-seller\.wizard\.screen\.distressConfirm$/, why: 'R27: the signed low-price statement' },
  { re: /^onboarding\.acknowledgements\.kinds\.\w+\.(name|body)$/, why: 'R27: an acknowledgement a member signs, its name and its body' },
  { re: /^market-buyer\.nda\.body$/, why: 'R27: the confidentiality agreement' },
  { re: /^[\w-]+\.refusals\.future_delivery_\w+$/, why: 'R27: the refusal that restates the no-forward-delivery rule' },
  { re: /^transfers\.buyerConfirm\.act\./, why: "W2 LEGAL: the buyer's confirmation act (DECISIONS-SPEC D6)" },
  { re: /^market-seller\.sell\.terms\.(confirm|confirmPersonal|finality|finalityPersonal)$/, why: 'W2 LEGAL: the transfer terms a seller signs, and their personal versions (D11)' },
  { re: /^market-seller\.sell\.act\.confirm$/, why: 'plan 3a (9 Oct 2026): the one tick that signs the source declaration and the transfer terms (R27, D11)' },
  { re: /^account\.prohibition\.statement$/, why: 'the trading prohibition every staff and index seat signs each year (SEC-036), awaiting counsel' },
  // Round 4 · Part 2 (Q1, 11 Oct 2026): PROVISIONAL — drafted for the mock bundle; counsel's approval is row 10.
  { re: /^market-seller\.sell\.act\.confirmPersonal$/, why: 'PROVISIONAL (Q1): the personal Sell tick — the source declaration and the transfer terms, signed for oneself' },
  { re: /^onboarding\.acknowledgements\.kinds\.mirror_intermediation_ban\.bodyPersonal$/, why: 'PROVISIONAL (Q1): the personal own-use pledge' },
  { re: /^market-buyer\.nda\.bodyPersonal$/, why: 'PROVISIONAL (Q1): the personal confidentiality agreement' },
  { re: /^onboarding\.acknowledgements\.kinds\.(finality|telemetry_licence|marketing_constraints)\.bodyPersonal$/, why: 'PROVISIONAL (Q1, widened): the personal finality, telemetry and marketing acknowledgements' },
]

/** The legal keys that are drafts for the mock bundle and wait for counsel (debt-register row 10).
 *  Each is also in LEGAL_KEYS above; a text leaves this list, never the other one, when counsel
 *  approves it. */
export const PROVISIONAL_LEGAL_KEYS: readonly RegExp[] = [
  /^market-seller\.sell\.act\.confirmPersonal$/,
  /^onboarding\.acknowledgements\.kinds\.mirror_intermediation_ban\.bodyPersonal$/,
  /^market-buyer\.nda\.bodyPersonal$/,
  /^onboarding\.acknowledgements\.kinds\.(finality|telemetry_licence|marketing_constraints)\.bodyPersonal$/,
]

/** True when `key` (`<namespace>.<path>`) is a legal text. */
export const isLegal = (key: string): boolean => LEGAL_KEYS.some((l) => l.re.test(key))
