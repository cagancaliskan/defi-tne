/* A COMMITMENT'S STATUS, ITS ONE ACTION, AND ITS PROVIDER'S NAME BESIDE ITS LABEL (W3-L1, 26 Sep 2026;
   w3-register.md §4.1, §4.2, §6.1; BUILD-SPEC-W3-7 V6, §3.8).

   Pure: no session, no query, no translator. The Commitments table, the commitment page (W3-L2) and
   their tests ask the same three questions here, so a row and its record can never disagree.

     · `commitmentStatus` — the one chip, first that holds: Terms not entered › On offer (a
       `listed` listing) › Not checked yet › Checked. "Terms not entered" means a term a transfer
       reads (`SELL_TERMS`: committed rate, model lock) — the other terms are optional details
       since 9 Oct 2026 (founder, plan 3a) and never make the chip. It needs you when you can
       enter them (`register.commitment.write`), and is in progress for everyone else.
     · `commitmentAction` — the record's one button, first that holds (A3 §4.2, re-ordered 9 Oct
       2026: selling no longer waits for the second person; 10 Oct 2026, the transfer walk Z4–Z8:
       a new commitment reaches Sell in one step):
         listable, you sell, texts signable, and
           a sell term pending that you enter         Put it on offer → Sell, this commitment chosen
                                                      (Sell asks the rate and the model lock itself,
                                                      `rateField`/`modelField`); Finish the terms is
                                                      its `secondary` link
         a sell term pending, and you enter terms    Finish the terms  → the first pending sell term
         listable, you sell, texts signable          Put it on offer → Sell, this commitment chosen
         not verified, every term entered, you can verify it   Verify → verify mode
         you enter terms                             Edit terms (outline)
       "You can verify it" is a SERVER FACT (V6): `verifierStanding().canVerify`
       (lib/queries/register/terms-check.ts), the same facts and order `verifyCommitmentAction`
       refuses in — a checked colleague who wrote no term, at T1 or above. It is never recomputed
       here from `can('register.commitment.verify')` plus "authored no term": two sources of truth
       would disagree the day SR2's rule moves (TCD-3, TCD-5). "Listable" (T2 or above, enough days
       left, not promotional) is the caller's read too.
     · `providerSuffix` — the provider's name after the label, muted, only when the label does not
       already say it (A3 W3-D8): "Reserved H100 cluster — named racks  Together AI", never
       "OpenAI prepaid credits 2026  OpenAI". No identity dot, no icon beside a name (V8).

   Every label is a FULL message key (the root translator), so both callers resolve it the same way. */
import { sellTermsPending } from '@/domain/register/terms'
import { routes, withQuery } from '@/lib/routes'

/* ── The chip ──────────────────────────────────────────────────────────────────────────── */

export const COMMITMENT_STATUSES = ['termsPending', 'notVerified', 'onOffer', 'verified'] as const
export type CommitmentStatus = (typeof COMMITMENT_STATUSES)[number]

/** What the chip reads from a commitment. `listingState` is its latest listing's state, if any. */
export type StatusFacts = { termsPending: readonly string[]; dataQuality: string; listingState?: string | null }

/** The one status, first that holds. Only a term a transfer reads is "Terms not entered"; an
 *  unverified commitment can be on offer (founder, 9 Oct 2026). */
export function commitmentStatus(c: StatusFacts): CommitmentStatus {
  if (sellTermsPending(c.termsPending).length > 0) return 'termsPending'
  if (c.listingState === 'listed') return 'onOffer'
  if (c.dataQuality !== 'verified') return 'notVerified'
  return 'verified'
}

/** A state chip's group (components/figure/state-chip.tsx `ChipTone`), named here so this module
 *  stays free of the component graph. */
export type StatusTone = 'progress' | 'action' | 'done' | 'refused' | 'neutral'

/** The chip for a status: its code (`title`, `data-code` — the record's own word), the message key
 *  of its gloss, and its group. */
export function statusChip(status: CommitmentStatus, seat: { canWrite: boolean }): { code: string; key: string; tone: StatusTone } {
  switch (status) {
    case 'termsPending':
      return { code: 'terms_pending', key: 'register.commitments.status.termsPending', tone: seat.canWrite ? 'action' : 'progress' }
    case 'notVerified':
      return { code: 'unverified', key: 'register.commitments.status.notVerified', tone: 'progress' }
    case 'onOffer':
      return { code: 'listed', key: 'register.commitments.status.onOffer', tone: 'progress' }
    case 'verified':
      return { code: 'verified', key: 'register.commitments.status.verified', tone: 'done' }
  }
}

/* ── The one action ────────────────────────────────────────────────────────────────────── */

/** What the action reads from the commitment. */
export type ActionFacts = {
  id: string
  termsPending: readonly string[]
  dataQuality: string
  /** The record may be listed: T2 or above, at least `market.listing_min_commitment_days` left,
   *  not promotional, trial or grant credit. The caller's read. */
  listable: boolean
}

/** What the action reads about the person looking at it. */
export type ActionSeat = {
  /** `can(session, 'register.commitment.write')`. */
  canWrite: boolean
  /** SERVER FACT (V6): `verifierStanding(session, id).canVerify`. Never `can()` plus authorship. */
  canVerify: boolean
  /** `can(session, 'listing.create')`. */
  canSell: boolean
  /** A company always; a personal account once its texts are approved (`personalTextsSignable`). */
  textsSignable: boolean
}

export type CommitmentActionKind = 'finish' | 'verify' | 'sell' | 'edit'

export type CommitmentAction = {
  kind: CommitmentActionKind
  /** A full message key. */
  labelKey: string
  href: string
  /** `default` (filled) for the work the record waits on; `outline` for Edit terms. */
  variant: 'default' | 'outline'
  /** The one quieter way, drawn as a link beside the record's status line: Finish the terms,
   *  when Put it on offer is the button and a sell term is still pending (Sell asks for it). */
  secondary?: { kind: CommitmentActionKind; labelKey: string; href: string }
}

export const ACTION_LABEL: Readonly<Record<CommitmentActionKind, string>> = {
  finish: 'register.commitment.action.finish',
  verify: 'register.commitments.verify',
  sell: 'register.commitment.action.sell',
  edit: 'register.detail.edit',
}

/** The record's one button, or null when this person has nothing to do on it. */
export function commitmentAction(c: ActionFacts, seat: ActionSeat): CommitmentAction | null {
  const sellPending = sellTermsPending(c.termsPending)
  const sells = c.listable && seat.canSell && seat.textsSignable
  const sell = { kind: 'sell', labelKey: ACTION_LABEL.sell, href: withQuery(routes.market.transferNew, { commitment: c.id }), variant: 'default' } as const
  if (sellPending.length > 0 && seat.canWrite) {
    const finish = { kind: 'finish', labelKey: ACTION_LABEL.finish, href: routes.register.commitmentTerm(c.id, sellPending[0]!) } as const
    // 10 Oct 2026 (walk Z4–Z8): the Sell screen asks the missing sell terms from a seat that
    // enters terms, so a new commitment goes straight to Sell; the terms flow stays one link away.
    if (sells) return { ...sell, secondary: finish }
    return { ...finish, variant: 'default' }
  }
  // 9 Oct 2026: verification no longer stands between a commitment and a sale.
  if (sellPending.length === 0 && sells) return { ...sell }
  // Optional: a colleague may still check the terms, once every one is entered (0206).
  if (c.termsPending.length === 0 && c.dataQuality !== 'verified' && seat.canVerify) {
    return { kind: 'verify', labelKey: ACTION_LABEL.verify, href: routes.register.verifyMode(c.id), variant: 'default' }
  }
  if (seat.canWrite) return { kind: 'edit', labelKey: ACTION_LABEL.edit, href: routes.register.commitmentEdit(c.id), variant: 'outline' }
  return null
}

/* ── The provider's name beside a label ────────────────────────────────────────────────── */

/** Words too common to say a label names its provider ("Reserved cloud GPUs" does not name
 *  Google Cloud). */
const GENERIC = new Set(['cloud', 'services', 'service', 'platform', 'inc', 'ltd', 'llc', 'corp', 'the'])

/** The words of a name, case-folded without the ambient locale (rule: `toLowerCase`, never
 *  `toLocaleLowerCase` — the build machine is Turkish). */
function words(s: string): string[] {
  return (s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => w.length >= 3 && !GENERIC.has(w))
}

/** The provider's name to print after `label`, or null when the label already names it — by any
 *  distinctive word of its display name or of its code ("azure" in "Azure OpenAI PTU reservation"
 *  for Microsoft Azure). */
export function providerSuffix(label: string, provider: { code: string; name: string }): string | null {
  const said = new Set(words(label))
  const names = [...words(provider.name), ...words(provider.code.replace(/[_-]+/g, ' '))]
  if (names.length === 0) return null
  return names.some((w) => said.has(w)) ? null : provider.name
}
