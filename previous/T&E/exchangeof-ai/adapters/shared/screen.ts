/* A screen the caller can use only when complete (Round 4 · Part 3 · Stage A, lane L1; identity v2). The nightly and
   monthly screens read hits; a vendor that answers `pending` for an AML-only applicant leaves them nothing to read
   yet, so they narrow here and THROW `ScreenPendingError` — a job that cannot do its work throws (P3-CONTRACTS, L0
   "JOB BODIES"), and the next run asks again. Lane L4 replaces these call sites with the reconciliation against
   Sumsub's ongoing monitoring. */
import { ScreenPendingError } from '@/adapters/errors'
import type { ScreenComplete, ScreenOutcome } from '@/adapters/types'

export function completeScreen(outcome: ScreenOutcome): ScreenComplete {
  if (outcome.status === 'pending') throw new ScreenPendingError(outcome.caseRef)
  return outcome
}
