/* <TermsList> — a commitment's terms, each with where the Order Form says it (W3-L2, 26 Sep 2026;
   w3-register.md §4.2 item 5, §4.3; BUILD-SPEC-W3-7 V5, §8.1).

   ONE LIST, DRAWN TWO WAYS. The rows come from `VERIFIABLE_TERMS` (domain/register/terms.ts) and
   nowhere else, so the record, verify mode and the compliance terms sheet (N-9) show the same
   terms in the same order:
     · `record` — The money and The exits side by side from 1280 px, stacked below; the third
       group ("Where and how it can be used") sits in the record's "Other details" fold;
     · `verify` — every group in one column, in reading order, so the act can follow the last row.

   A ROW IS A FACT, NEVER A LINK: the label (13/500 muted), the value (14/500), and under it one
   12 px line saying where the Order Form says it — "Page 2 · “USD 90,000 payable in advance”". A
   term reads one of four ways (`termState`), and the first two are never confused (plan F5):
     · pending  — "Not entered yet", in foreground: nobody has entered it;
     · silent   — "The Order Form doesn’t say" as the value, or under an entered value "Not stated
                  in the Order Form" (the clause marked unknown);
     · uncited  — the value, then "No citation" in verify mode only (14/500 in foreground: the
                  verifier has nothing to check it against — never muted, never red). The record
                  draws nothing under it since 9 Oct 2026: no citation is asked for any more
                  (founder, plan 3a), so its absence is not news to the reader;
     · entered  — the value and its citation.
   `data-verify-row={key}` sits on every term's value (the e2e contract: one per
   `VERIFIABLE_TERMS` row); Provider and Kind, drawn first in The money, are basics and carry
   `data-term-basic` instead.

   Built on the house <KeyValueList> (21st.dev #25162) and its description slot for the citation
   line — searched again 26 Sep 2026 (w3-register.md §6.4): every citation result in the catalog is
   an AI-answer source card (#19314, #23585, #29355, #29350) or the rejected #15585, so nothing is
   installed. Server component; the caller formats every value. */
import type { ReactNode } from 'react'

import { KeyValueList } from '@/components/app/key-value-list'
import { termState, termsIn, type ClauseRefLike, type TermGroup, type TermState, type VerifiableTerm } from '@/domain/register/terms'

export type TermsListWords = {
  /** `register.terms.notEntered` */
  notEntered: string
  /** `register.terms.noCitation` */
  noCitation: string
  /** `register.detail.clauseSilent` — the value when the Order Form does not say. */
  silent: string
  /** `register.detail.clauseUnstated` — under an entered value whose clause is marked unknown. */
  unstated: string
  /** `register.terms.citation` filled, or the quote alone when no page is recorded. */
  citation: (page: number | null, quote: string) => string
}

export type TermLine = {
  /** The term's column (snake_case), or null for a basic drawn with the terms. */
  key: string | null
  label: string
  value: ReactNode
  state: TermState | 'basic'
  /** Whether the column holds an answer at all (a `tri` left unknown, a list's `unknown`, an
   *  empty amount or date do not): "The Order Form doesn’t say" replaces the value only then. */
  hasValue: boolean
  clause?: ClauseRefLike
  /** A line under the value that is not a citation ("Follows the provider."). */
  note?: ReactNode
}

export type TermSection = { group: TermGroup; title: string; lines: TermLine[] }

/** Does the column hold an answer? By the term's kind (domain/register/terms.ts `TermKind`). */
function answered(term: VerifiableTerm, raw: unknown): boolean {
  if (raw === null || raw === undefined || raw === '') return false
  if (term.kind === 'choice') return raw !== 'unknown'
  if (Array.isArray(raw)) return raw.length > 0
  return true
}

/** One group's lines, in `VERIFIABLE_TERMS` order. `raw(key)` is the stored column, `value(key)`
 *  the formatted one, `label(term)` its translated label. */
export function termLines({
  group,
  pending,
  clauseRefs,
  label,
  raw,
  value,
  note,
}: {
  group: TermGroup
  pending: readonly string[]
  clauseRefs: Readonly<Record<string, ClauseRefLike>>
  label: (term: VerifiableTerm) => string
  raw: (key: string) => unknown
  value: (key: string) => ReactNode
  note?: (key: string) => ReactNode
}): TermLine[] {
  return termsIn(group).map((term) => {
    const stored = raw(term.key)
    return {
      key: term.key,
      label: label(term),
      value: value(term.key),
      state: termState(pending, clauseRefs, term.key, stored),
      hasValue: answered(term, stored),
      clause: clauseRefs[term.key],
      note: note?.(term.key),
    }
  })
}

/** How many of these lines are still "Not entered yet". */
export function pendingIn(lines: readonly TermLine[]): number {
  return lines.filter((l) => l.state === 'pending').length
}

function valueOf(line: TermLine, words: TermsListWords): ReactNode {
  if (line.state === 'pending') return words.notEntered
  if (line.state === 'silent' && !line.hasValue) return words.silent
  return line.value
}

function citationOf(line: TermLine, mode: 'record' | 'verify', words: TermsListWords): ReactNode {
  if (line.state === 'pending' || line.state === 'basic') return line.note ?? null
  if (line.state === 'silent') {
    return line.hasValue ? <span data-clause-unknown={line.key ?? undefined}>{words.unstated}</span> : (line.note ?? null)
  }
  if (line.state === 'uncited') {
    return mode === 'verify' ? (
      <span data-no-citation={line.key ?? undefined} className="text-body font-medium text-foreground">
        {words.noCitation}
      </span>
    ) : (
      (line.note ?? null)
    )
  }
  const quote = typeof line.clause?.quote === 'string' ? line.clause.quote.trim() : ''
  if (!quote) return line.note ?? null
  const page = typeof line.clause?.page === 'number' && line.clause.page > 0 ? line.clause.page : null
  return <span data-clause-ref={line.key ?? undefined}>{words.citation(page, quote)}</span>
}

function Group({ section, mode, words }: { section: TermSection; mode: 'record' | 'verify'; words: TermsListWords }) {
  const id = `terms-${section.group}`
  return (
    <section aria-labelledby={id} data-term-group={section.group} className="min-w-0">
      <h3 id={id} className="mb-1">
        {section.title}
      </h3>
      <KeyValueList
        bordered={false}
        className="-mx-3.5"
        items={section.lines.map((line) => ({
          label: line.label,
          value:
            line.key === null ? (
              <span data-term-basic="" className="text-body font-medium">
                {line.value}
              </span>
            ) : (
              <span
                data-verify-row={line.key}
                data-term-state={line.state}
                data-clause-unknown={line.state === 'silent' && !line.hasValue ? line.key : undefined}
                className="text-body font-medium"
              >
                {valueOf(line, words)}
              </span>
            ),
          description: citationOf(line, mode, words) ?? undefined,
        }))}
      />
    </section>
  )
}

export function TermsList({ sections, mode, words }: { sections: TermSection[]; mode: 'record' | 'verify'; words: TermsListWords }) {
  if (sections.length === 0) return null
  return (
    <div data-terms-list={mode} className={mode === 'record' && sections.length > 1 ? 'grid gap-x-8 gap-y-6 xl:grid-cols-2' : 'flex flex-col gap-6'}>
      {sections.map((s) => (
        <Group key={s.group} section={s} mode={mode} words={words} />
      ))}
    </div>
  )
}
