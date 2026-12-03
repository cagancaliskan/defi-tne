/* WHICH COMMITMENTS COULD BE SOLD, AND WHY NOT THE REST (W2 C0; BUILD-SPEC R5).

   One read for Home's Sell rows (W2-L2) and Sell screen 1's picker (W2-L4), so they agree:
   every commitment of the organisation with the refusal the wizard would give it
   (`commitmentRefusal` over the rule in force and the consent authority — the same three
   inputs `/market/transfers/new` reads), its latest stranding forecast (the P50 and its
   quality: Home offers a Sell row only for a commitment likely to go partly unused), the days
   left, and whether it already has a live offer. Home drops the `hasLiveListing` rows; the Sell
   picker keeps them (more units may still be listed up to the cap).

   ONE tenant transaction (`asSeller`, RLS): the commitments, the rules, the authorities, the
   forecasts and the live listings are all the seller's own reads. `hasLiveListing` names the
   tenant first even though RLS would — a live offer is one of `intake`, `attested`,
   `kyb_cleared`, `consent_precheck`, `listed`. Every value leaves as a string, a boolean or an
   integer (the page formats; CLAUDE.md rule 3).

   ASK ON SELL (the transfer walk Z8, 10 Oct 2026). A commitment saved with its seven basics has
   the two terms a transfer reads still "Not entered yet" (`SELL_TERMS`), and `commitmentRefusal`
   answers `terms_not_entered` for it before anything else. The Sell screen asks both terms itself
   (`rateField`/`modelField`) from a seat that enters terms, so the picker must offer it:
   `askOnSell` is true when the ONLY reasons are those missing sell terms — the refusal asked again
   as if they were entered is none, or the committed rate missing (which Sell asks too). The
   refusal itself is unchanged; whether the seat may answer is `can('register.commitment.write')`,
   asked by the Sell picker and by Home's Sell rows (lib/queries/inbox.ts `sellSide`) alike. */
import { sellTermsPending } from '@/domain/register/terms'
import { commitmentRefusal, type CommitmentFacts, type InstrumentRuleFacts, type Refusal } from '@/lib/actions/market-seller/rules'
import type { TenantContext } from '@/lib/auth/session'
import { diffDays, type IsoDate } from '@/domain/lifecycle'
import { latestForecastsIn } from '@/lib/queries/register/computations'
import { commitmentsOf } from './listings'
import { consentAuthorityKnown, instrumentRuleFor, rateSanityListRate } from './reference'
import { asSeller, raw, rows } from './sql'

export type SellableCommitment = {
  commitmentId: string
  label: string
  /** The first reason it cannot be offered now, or null. */
  refusal: Refusal | null
  /** The latest forecast's P50 stranded value (a decimal string), or null with no forecast. */
  strandedP50: string | null
  /** The latest forecast's quality (`insufficient_history`, …), or null with no forecast. */
  forecastQuality: string | null
  /** Whole days from `today` to the commitment's end (negative once it ended). */
  daysRemaining: number
  /** An offer on it is at intake or on its way to the market, or listed. */
  hasLiveListing: boolean
  /** Refused only because a sell term (committed rate, model lock) is not entered yet: the Sell
   *  screen asks it, so a seat that enters terms may still pick it (ASK ON SELL above). */
  askOnSell: boolean
  /** When the commitment was first saved (ISO): the picker lists the newest first. */
  createdAt: string
}

/** The refusal codes a missing sell term answers with; Sell asks the term itself. */
const ASKED_ON_SELL: ReadonlySet<string> = new Set(['terms_not_entered', 'committed_rate_missing'])

/** The wizard's refusal (`commitmentRefusal`, unchanged) and whether it is ONLY a missing sell
 *  term that the Sell screen asks itself: the same question with the sell terms taken as
 *  entered stops nothing, or stops only for the committed rate (`committed_rate_missing`, which
 *  Sell asks too). Pure — the unit test reads it without a database. */
export function sellRefusalOf(
  c: CommitmentFacts & { termsPending: readonly string[] },
  rule: InstrumentRuleFacts | null,
  today: IsoDate,
  authorityKnown: boolean,
): { refusal: Refusal | null; askOnSell: boolean } {
  const refusal = commitmentRefusal(c, rule, today, authorityKnown)
  if (refusal === null || !ASKED_ON_SELL.has(refusal.code)) return { refusal, askOnSell: false }
  const sellPending: readonly string[] = sellTermsPending(c.termsPending)
  const afterAsk = commitmentRefusal({ ...c, termsPending: c.termsPending.filter((k) => !sellPending.includes(k)) }, rule, today, authorityKnown)
  return { refusal, askOnSell: afterAsk === null || afterAsk.code === 'committed_rate_missing' }
}

const LIVE_LISTING_STATES = ['intake', 'attested', 'kyb_cleared', 'consent_precheck', 'listed'] as const

export async function sellableCommitments(ctx: TenantContext, today: IsoDate): Promise<SellableCommitment[]> {
  return asSeller(ctx, async (tx) => {
    const commitments = await commitmentsOf(tx)
    const forecasts = await latestForecastsIn(tx)
    const live = await rows<{ commitment_id: string }>(
      tx,
      raw`select distinct l.commitment_id::text as commitment_id
            from market.listing l
           where l.tenant_id = core.current_tenant()
             and l.state::text = any(string_to_array(${LIVE_LISTING_STATES.join(',')}, ','))`,
    )
    const withLive = new Set(live.map((r) => r.commitment_id))
    const out: SellableCommitment[] = []
    for (const c of commitments) {
      const rule = c.instrument ? await instrumentRuleFor(tx, c.instrument) : null
      const authority = rule ? await consentAuthorityKnown(tx, c.provider, rule.instrument) : { known: false }
      const f = forecasts.get(c.id) ?? null
      // Plan 3a: the committed rate is checked against the list rate, as `sellAction` checks it.
      const listRate = rule && c.committedRate !== null ? await rateSanityListRate(tx, rule.instrument, rule.region, c.committedRateCurrency ?? c.currency) : null
      const { refusal, askOnSell } = sellRefusalOf({ ...c, listRate }, rule, today, authority.known)
      out.push({
        commitmentId: c.id,
        label: c.label,
        refusal,
        strandedP50: f?.strandedP50 ?? null,
        forecastQuality: f?.quality ?? null,
        daysRemaining: c.endsOn ? diffDays(today, c.endsOn as IsoDate) : 0,
        hasLiveListing: withLive.has(c.id),
        askOnSell,
        createdAt: c.createdAt,
      })
    }
    return out
  })
}
