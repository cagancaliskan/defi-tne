/* <BasisMix> — what a spread's reference is built out of, in words and shares (T8, Wave 0,
   24 Sep 2026).

   `register.commitment_spread.reference_basis_mix` is a jsonb map of basis → share (a decimal
   string between 0 and 1, four places; lib/jobs/register.ts writes only the non-zero ones).
   Two pages printed it raw: /register/commitments/[id] as `JSON.stringify(...)` and
   /register/price as a hand-built `{posted_rate: 1}` — so a reader met `{}` and `{posted_rate:
   1}`, JSON and a bare number, where the page meant "all of this comparison is list price".
   Each basis is now its word (`register.basis.*`, the index glossary's own words) and each
   share a percentage through <Rate>, share × 100 in `domain/decimal`. An empty mix is the em
   dash: nothing was measured, so nothing is said.

   No hooks and no translation call inside: the page hands in the words, so this renders the
   same from a Server Component and inside a table cell. */
import { Rate } from '@/components/figure/rate'
import { dec } from '@/domain/decimal'
import { REFERENCE_BASIS, type ReferenceBasis } from '@/domain/enums'

export type BasisLabels = Readonly<Record<ReferenceBasis, string>>

const isBasis = (k: string): k is ReferenceBasis => (REFERENCE_BASIS as readonly string[]).includes(k)

/* A share as jsonb hands it over: the job writes a decimal string, but jsonb keeps whatever
   it was given, so a number is read as its decimal text rather than dropped. */
function shareOf(v: unknown): string | null {
  if (typeof v !== 'string' && typeof v !== 'number') return null
  const text = String(v).trim()
  if (text === '' || !/^-?\d+(\.\d+)?(e-?\d+)?$/i.test(text)) return null
  return dec(text).isZero() ? null : text
}

/** The mix's entries in the enum's own order, zero shares dropped, unknown keys kept last. */
export function basisEntries(mix: Readonly<Record<string, unknown>>): [string, string][] {
  const entries: [string, string][] = []
  for (const [k, v] of Object.entries(mix)) {
    const share = shareOf(v)
    if (share !== null) entries.push([k, share])
  }
  const rank = (k: string) => (isBasis(k) ? REFERENCE_BASIS.indexOf(k) : REFERENCE_BASIS.length)
  // Codes are machine strings: compared by code unit, never in the ambient locale.
  return entries.sort(([a], [b]) => rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0))
}

export function BasisMix({ mix, labels, className }: { mix: Readonly<Record<string, unknown>>; labels: BasisLabels; className?: string }) {
  const entries = basisEntries(mix)
  if (entries.length === 0) return <span className={className} data-basis-mix="empty">—</span>
  return (
    <span className={`inline-flex flex-wrap gap-x-3 gap-y-0.5 ${className ?? ''}`} data-basis-mix>
      {entries.map(([basis, share]) => (
        <span key={basis} className="whitespace-nowrap" data-basis={basis}>
          {isBasis(basis) ? labels[basis] : <code>{basis}</code>} <Rate v={dec(share).times(100)} unit="%" decimals={1} />
        </span>
      ))}
    </span>
  )
}
