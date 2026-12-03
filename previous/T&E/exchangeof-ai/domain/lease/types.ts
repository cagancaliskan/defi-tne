/* Types for the lease screen (05 §2.7; docs/design/panel/integrity.md §3.6). This is the
   fast pre-screen, not the full B9-B31 `lease_assessment` decision tree (which is a later
   package's Server Action + DB row, keyed by clause references and human review). */
import type { LeaseFramework, LeaseVerdict } from '@/domain/enums'

export type { LeaseFramework, LeaseVerdict }
export type IsoDate = string

/** The instrument shapes 05 §2.7 classifies. `token_rate`/`ptu`/`gsu` plus the four other
 *  non-capacity instruments are service contracts under B20; `dedicated_hardware` is the
 *  only kind this screen does not resolve outright. */
export type CommitmentInstrumentKind =
  | 'token_rate'
  | 'ptu'
  | 'gsu'
  | 'prepaid_credit'
  | 'spend_minimum'
  | 'guaranteed_capacity'
  | 'priority_tier'
  | 'dedicated_hardware'

export interface CommitmentTerms {
  instrumentKind: CommitmentInstrumentKind
  framework: LeaseFramework
}

export interface LeaseAssessment {
  verdict: LeaseVerdict
  framework: LeaseFramework
  precedent: readonly string[]
  rationale: string
  draft: true
}

/** One row of the 59(b)(iv) uncommenced-lease export input. */
export interface UncommencedRow {
  reviewedBy: string | null
  notYetCommenced: boolean
  expectedCommencement: IsoDate
  committedUndiscounted: number
}
