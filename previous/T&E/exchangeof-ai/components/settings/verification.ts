/* What Settings says about verification, and which step of the verify sheet is open — as data
   (W4-L1, 26 Sep 2026; w4-settings-front.md §4.2 "States of the Verification row", §4.9, §4.10).

   PURE: no session, no database, no messages. Company › Verification, Your details › Identity check
   and the `sheet=verify` flow ask these two questions of the same facts — the organisation's tier
   (`core.tenant.kyb_tier`, the authority) and its newest check as the APPLICANT may see it
   (`kybChecksForApplicant`, which carries no screening field: tests/perimeter/tipping-off.test.ts)
   — so the row and the sheet can never disagree about where the organisation stands.

   NO DATE IS INVENTED (CLAUDE.md rule 2). "In review since {date}" is the check's own `createdAt`:
   the day it was asked for, which is exactly when the review began. A cleared or refused check's
   decision day is `compliance.kyb_check.checked_at`, which the applicant read does not select yet,
   so those lines print the level in words and no date (hand-off to SR2: add `checked_at` and
   `expires_at` to APPLICANT_KYB_COLUMNS, then `settings.verification.{checked,declined,expired}`). */
import type { KybStatus, KybTier } from '@/domain/enums'

/** The applicant facts of one check that these questions read. */
export type CheckFacts = {
  tierRequested: KybTier
  status: KybStatus
  uboCount: number
  videoLivenessAt: string | null
  createdAt: string
}

/** A level's word key: `settings.verification.can.<level>`. */
export type LevelKey = 't0' | 't1' | 't2' | 't3'

export const levelKeyOf = (tier: KybTier): LevelKey => tier.toLowerCase() as LevelKey

/** The one action the Verification row may offer (only to a seat that writes the record). */
export type VerificationAction = 'apply' | 'applySell' | 'applyAgain'

/** The Verification row, one of five shapes. At most one chip (in review, declined, expired). */
export type VerificationLine =
  | { kind: 'readOnly'; action: 'apply' }
  | { kind: 'inReview'; since: string }
  | { kind: 'level'; level: LevelKey; action: 'applySell' | null }
  | { kind: 'declined' | 'expired'; level: LevelKey; action: 'applyAgain' }

/** Where the organisation stands. `sells`: somebody can sell for it (a sign holder exists), the
 *  one case where a T1 organisation is offered "Apply to sell". A personal account never is while
 *  its texts are pending (D11) — the caller passes `sells: false`. */
export function verificationLine(tier: KybTier, latest: CheckFacts | null, o: { sells: boolean }): VerificationLine {
  if (latest?.status === 'pending') return { kind: 'inReview', since: latest.createdAt }
  if (latest && (latest.status === 'failed' || latest.status === 'expired')) {
    return { kind: latest.status === 'failed' ? 'declined' : 'expired', level: levelKeyOf(tier), action: 'applyAgain' }
  }
  if (tier === 'T0') return { kind: 'readOnly', action: 'apply' }
  return { kind: 'level', level: levelKeyOf(tier), action: tier === 'T1' && o.sells ? 'applySell' : null }
}

/* ── the company's verify sheet ─────────────────────────────────────────────────────────── */

export type CompanyStep = 'what' | 'owners' | 'video'
export type ApplyTier = 'T1' | 'T2' | 'T3'

/** The levels a company may apply for from where it stands: T1 "Buy capacity" and T2 "Buy and sell
 *  capacity" from nothing; T2 from T1; T3 "Contribute prices" only once T2 is granted. */
export function levelOptions(tier: KybTier): ApplyTier[] {
  if (tier === 'T0') return ['T1', 'T2']
  if (tier === 'T1') return ['T2']
  if (tier === 'T2') return ['T3']
  return []
}

export type CompanyFlow<C extends CheckFacts = CheckFacts> = {
  /** The tracker's steps; one step draws no tracker. */
  steps: CompanyStep[]
  /** The open step, `done` once everything asked is with compliance, `nothing` when there is no
   *  level left to apply for. */
  current: CompanyStep | 'done' | 'nothing'
  /** Steps already done — the tracker's links. */
  completed: ReadonlySet<CompanyStep>
  /** The check in review, when there is one: the owners and the video check belong to it. */
  pending: C | null
  /** What step 1 offers. Empty while a check is in review. */
  options: ApplyTier[]
}

const isStep = (v: unknown): v is CompanyStep => v === 'what' || v === 'owners' || v === 'video'

/** The company flow. `asked` is `?step=`, honoured only for a step the flow has. Steps a level does
 *  not collect are not drawn: T1 and T3 are one step (no tracker); T2 adds the owners and the video
 *  check, both on the check that is in review. */
export function companyFlow<C extends CheckFacts>(tier: KybTier, latest: C | null, asked?: string | null): CompanyFlow<C> {
  const pending = latest?.status === 'pending' ? latest : null
  if (pending) {
    if (pending.tierRequested !== 'T2') return { steps: ['what'], current: 'done', completed: new Set(['what']), pending, options: [] }
    const completed = new Set<CompanyStep>(['what'])
    if (pending.uboCount > 0) completed.add('owners')
    if (pending.videoLivenessAt !== null) completed.add('video')
    const steps: CompanyStep[] = ['what', 'owners', 'video']
    const first = pending.uboCount === 0 ? 'owners' : pending.videoLivenessAt === null ? 'video' : 'done'
    const current = isStep(asked) ? asked : first
    return { steps, current, completed, pending, options: [] }
  }
  const options = levelOptions(tier)
  if (options.length === 0) return { steps: [], current: 'nothing', completed: new Set(), pending: null, options }
  return { steps: options.includes('T2') ? ['what', 'owners', 'video'] : ['what'], current: 'what', completed: new Set(), pending: null, options }
}

/* ── a person's identity check (D10, J29) ───────────────────────────────────────────────── */

export type PersonalStep = 'statement' | 'id'

export type PersonalFlow = {
  steps: PersonalStep[]
  current: PersonalStep | 'details' | 'done' | 'nothing'
  completed: ReadonlySet<PersonalStep>
}

/** A person's T1: their details first (Your details), then the own-account statement (a legal act,
 *  signable now), then the ID and the PEP question. T2 is not offered while the personal texts are
 *  pending (D11), so a person at T1 has nothing left to apply for. */
export function personalFlow(o: { detailsDone: boolean; statementSigned: boolean; tier: KybTier; latest: CheckFacts | null; asked?: string | null }): PersonalFlow {
  const steps: PersonalStep[] = ['statement', 'id']
  const completed = new Set<PersonalStep>(o.statementSigned ? ['statement'] : [])
  if (o.latest?.status === 'pending') return { steps, current: 'done', completed: new Set(['statement', 'id']) }
  if (o.tier !== 'T0') return { steps, current: 'nothing', completed: new Set(['statement', 'id']) }
  if (!o.detailsDone) return { steps, current: 'details', completed }
  if (!o.statementSigned) return { steps, current: 'statement', completed }
  return { steps, current: o.asked === 'statement' ? 'statement' : 'id', completed }
}
