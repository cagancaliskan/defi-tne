/* <SentenceCase> — a legacy lowercase label drawn in sentence case (Wave 6, W6-L1, 26 Sep 2026).

   Some desk labels were written for column headers that lowercased everything ("contacts", "fill
   rate", "offer ladder"). Where W6 draws one as a fold's summary or a row's label, the house rule
   is sentence case (labels 13 muted sentence case, CLAUDE.md checklist); the words stay exactly as
   the message files hold them, in both locales, and only the first letter is drawn as a capital.
   `::first-letter` needs a block box, hence `inline-block`. Not uppercase and no tracking. */
import type { ReactNode } from 'react'

export function SentenceCase({ children }: { children: ReactNode }) {
  return <span className="inline-block first-letter:uppercase">{children}</span>
}
