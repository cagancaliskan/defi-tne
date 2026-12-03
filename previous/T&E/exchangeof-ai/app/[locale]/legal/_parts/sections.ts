/* The four legal documents, section by section (Round 4 · Part 3 · Stage A, lane L11; CONNECT LIST row 38).

   One list per document, in reading order. A section is one of two kinds:
     · DRAFTED  — `paragraphs: n`: the plain sentences `legal.<kind>.sections.<id>.p1 .. pn`, written from what the
                  product does today (every one at most fifteen words, no digit; tests/unit/legal/legal-pages.test.ts);
     · PENDING  — `pending: true`: counsel's section. It carries its title and one sentence saying what it will cover
                  (`.title`, `.covers`), and the page marks it "Pending counsel". It states no rule, so nothing in it
                  can be read as in force.
   When counsel's text arrives, a pending section becomes a drafted one in this file and in messages/{en,tr}/legal.json, in
   the same change as the version stamp the connect list (row 38) asks to record. Keep the ids stable: they are the
   in-page anchors. */

export const LEGAL_KINDS = ['privacy', 'terms', 'cookies', 'kvkk'] as const
export type LegalKind = (typeof LEGAL_KINDS)[number]

export type LegalSection = { id: string; paragraphs: number } | { id: string; pending: true }

export const LEGAL_SECTIONS: Readonly<Record<LegalKind, readonly LegalSection[]>> = {
  privacy: [
    { id: 'who', pending: true },
    { id: 'keep', paragraphs: 5 },
    { id: 'why', paragraphs: 2 },
    { id: 'see', paragraphs: 3 },
    { id: 'providers', pending: true },
    { id: 'time', pending: true },
    { id: 'rights', paragraphs: 3 },
    { id: 'grounds', pending: true },
    { id: 'cookies', paragraphs: 1 },
    { id: 'changes', pending: true },
  ],
  terms: [
    { id: 'what', paragraphs: 3 },
    { id: 'noAdvice', paragraphs: 3 },
    { id: 'account', paragraphs: 2 },
    { id: 'signed', paragraphs: 2 },
    { id: 'use', pending: true },
    { id: 'fees', pending: true },
    { id: 'liability', pending: true },
    { id: 'ending', pending: true },
    { id: 'changes', pending: true },
    { id: 'law', pending: true },
  ],
  cookies: [
    { id: 'summary', paragraphs: 3 },
    { id: 'needed', paragraphs: 2 },
    { id: 'prefs', paragraphs: 5 },
    { id: 'storage', paragraphs: 3 },
    { id: 'count', paragraphs: 3 },
    { id: 'choices', paragraphs: 2 },
    { id: 'consent', pending: true },
  ],
  kvkk: [
    { id: 'about', paragraphs: 2 },
    { id: 'controller', pending: true },
    { id: 'data', paragraphs: 5 },
    { id: 'purposes', paragraphs: 3 },
    { id: 'grounds', pending: true },
    { id: 'collect', paragraphs: 2 },
    { id: 'recipients', pending: true },
    { id: 'abroad', pending: true },
    { id: 'retention', pending: true },
    { id: 'rights', paragraphs: 3 },
    { id: 'apply', pending: true },
  ],
}

/** Whether a section waits for counsel. */
export const isPending = (s: LegalSection): s is { id: string; pending: true } => 'pending' in s
