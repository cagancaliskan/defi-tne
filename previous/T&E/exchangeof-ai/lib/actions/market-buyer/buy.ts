'use server'
/* `buyAction` — the "Before you buy" sheet's ONE submit (Round 3 · Stage 5, lane B; founder
   9 Oct 2026, ADR-0015 posted offers by default).

   The buyer opens a posted offer, sees its facts, fills in only what is still missing, types the
   units and presses Buy. Behind that one press, IN ORDER, each as its own transaction with its own
   audit row and version record (./steps.ts — the bodies the step's own action runs):

     1. the payment method. ROUND 4 · PART 3 (lane L3b): it is no longer taken in this press. A
        method is added on the PROCESSOR's own page — the sheet's card step is the anchor
        `/go/payment-method?id=<offer>`, a hop out and back to this sheet (lib/payments/doors.ts) —
        so a press while none is verified stops before anything is written: `payment_method_missing`,
        or `payment_method_unverified` for one the processor has not verified yet;
     2. the own-use pledge (`mirror_intermediation_ban`), when unsigned: signed at the version in
        force for the account's kind, with the action name it always had;
     3. the confidentiality agreement, when not accepted AND the offer needs it (it bills the buyer:
        its total per unit is redacted until the agreement, lib/queries/market-buyer/browse.ts);
     4. the lift: lane A's `liftPostedOffer` (lib/actions/transfers/core/match.ts) — the match with
        the buyer's order document in one transaction, then the order's signature and the
        provider's letter with this buyer as its named sender. Pressing Buy is the confirmation.

   A REFUSAL STOPS THE SUBMIT WHERE IT IS, AND KEEPS WHAT WAS DONE. Every step commits on its own,
   so a later refusal (too many units, the ask moved, a declined card) leaves the earlier steps on
   file, and the sheet reopens with fewer sections and every value the buyer typed still in place
   (components/market/buy-sheet-form.tsx dispatches without React's form reset). What the form itself
   did not supply (a missing card, an unticked pledge or agreement) is answered BEFORE anything is
   written, as is a seat
   without a step's own verb (`acknowledgement.sign` + `quote.accept` for
   the pledge, SEC2-039; `nda.accept`), a personal account whose texts are not in force (R32;
   provisional on the mock bundle, Q1) and a person whose authority waits for compliance's review
   (`authority_review_pending`, Q2; 0113).

   ONE PRESS, ALWAYS (walk loop 2, E5; founder 9 Oct 2026, "Buy is one sheet"). Until 10 Oct an
   agreement accepted in the submit stopped it at `ok('review_total')`, so the button labelled Buy
   only signed and the buyer pressed again. Now the agreement is accepted and the lift follows in
   the same press; the sheet's button says so — "Agree and buy" while a pledge or the agreement is
   still in it (`buyButtonOf`, lib/queries/market-buyer/eligibility.ts), "Buy" otherwise. The total
   per unit the agreement withholds is never above the provider's list rate: the corridor's ceiling
   is list − billing − fee (domain/corridor), and `createMatch` refuses an ask outside it, so the
   sheet says that bound in words before the press. The agreement keeps its own transaction, its
   own audit row and its version record exactly as before; a lift refused after it leaves it on file.

   Blockers stay blockers: below Buy verification (T1) and without a provider account of its own
   the buyer is refused here exactly as `bidLift` refuses, and the sheet never offers the button. */
import { z } from 'zod'

import { dec } from '@/domain/decimal'
import type { MarketBuyerState } from '@/components/market/action-state'
import { assert } from '@/lib/auth/access'
import { requirePersonalTextsSignable } from '@/lib/auth/personal-texts'
import { actorFromSession } from '@/lib/actions/transfers/actor'
import { liftPostedOffer } from '@/lib/actions/transfers/core/match'
import { BuyerBidLiftInput, toBuyerState } from '@/lib/actions/transfers/doors'
import { buySheetSteps, eligibilityFor } from '@/lib/queries/market-buyer/eligibility'
import { offerRoute } from '@/lib/payments/route'
import { asMarketReader, raw, rows } from '@/lib/queries/market-buyer/sql'
import { guardedMarketBuyer, Refused } from './guard'
import { acceptNdaRow, signOwnUsePledge, type Via } from './steps'

const blank = (v: unknown) => (v === '' || v === null ? undefined : v)

const BuyInput = BuyerBidLiftInput.extend({
  /** The two ticks: the own-use pledge and the confidentiality agreement, when the sheet asked. */
  pledge: z.preprocess(blank, z.literal('yes').optional()),
  nda: z.preprocess(blank, z.literal('yes').optional()),
  /** The language the sheet was read in (the hidden `locale` every signing form posts); absent, the account's. */
  locale: z.preprocess(blank, z.enum(['en', 'tr']).optional()),
})

const VIA: Via = 'market_buyer.buy'

export async function buyAction(_prev: MarketBuyerState, form: FormData): Promise<MarketBuyerState> {
  return guardedMarketBuyer({ action: 'market_buyer.buy', permission: 'quote.accept', schema: BuyInput, form, resource: 'listing' }, async ({ session, tenant, input, audit }) => {
    // SEAMS item 5: the payment method is read at the processor this offer's money routes through, as the sheet does.
    const route = await offerRoute(input.listingId, tenant.tenantId, session.userId, process.env)
    const { elig, offer, reviewPending } = await asMarketReader(async (tx) => {
      const e = await eligibilityFor(tx, tenant, { processor: route.ok ? route.processor : null })
      const found = await rows<{ mode: string; state: string; ask: string | null; bills_buyer: boolean }>(
        tx,
        raw`select price_mode_at_listing::text as mode, state::text as state, ask::text as ask,
                   provider_billing_to_buyer > 0 as bills_buyer
              from market.listing where id = ${input.listingId}::uuid`,
      )
      // Q2 (0113): is this person's authority still waiting for compliance's review?
      const review = await rows<{ pending: boolean }>(
        tx,
        raw`select core.authority_review_pending(${tenant.tenantId}::uuid, ${tenant.userId}::uuid) as pending`,
      )
      return { elig: e, offer: found[0] ?? null, reviewPending: review[0]?.pending === true }
    })

    // Blockers: an owner's or an admin's, never a section of the sheet.
    if (!elig.kybTierOk) throw new Refused('tier_required')
    // Q2 (founder, 11 Oct 2026; debt register #48): a person given a buyer or trader seat, or an
    // owner's grant, after T1 buys once compliance clears the 0106 review ("We decide within two
    // business days."). Before anything is written; 0113 refuses the slice insert on the same
    // answer, whichever door writes it.
    if (reviewPending) throw new Refused('authority_review_pending')
    if (!elig.hasProviderAccount) throw new Refused('provider_account_unverified')
    if (!offer || offer.state !== 'listed') throw new Refused('instrument_not_posted', 'listing not found')
    if (offer.mode !== 'posted' || !offer.ask) throw new Refused('instrument_not_posted')

    const steps = buySheetSteps(elig, { needsNda: offer.bills_buyer })
    const pay = steps.includes('payment_method')
    const pledge = steps.includes('pledge')
    const nda = steps.includes('nda')

    // The payment method is the processor's (Round 4 · Part 3): added on its page through the sheet's
    // card step, never in this press — so a press without a verified one stops here, before anything
    // is written.
    if (pay) throw new Refused(elig.paymentMethodElsewhere ? 'payment_method_processor_mismatch' : elig.paymentMethod ? 'payment_method_unverified' : 'payment_method_missing')
    // Everything the form must supply, and every verb a step asserts, before anything is written.
    if (pledge || nda) requirePersonalTextsSignable(session, (code) => { throw new Refused(code) })
    if (pledge) {
      assert(session, 'acknowledgement.sign')
      assert(session, 'quote.accept')
      if (input.pledge !== 'yes') throw new Refused('mirror_acknowledgement_missing')
    }
    if (nda) {
      assert(session, 'nda.accept')
      if (input.nda !== 'yes') throw new Refused('nda_not_accepted')
    }

    const ctx = { session, tenant, audit }
    if (pledge) await signOwnUsePledge(ctx, VIA)
    // The agreement, then the lift, in this same press (its own transaction and row, as above).
    if (nda) await acceptNdaRow(ctx, VIA)

    const bought = await liftPostedOffer(
      {
        listingId: input.listingId,
        buyerTenantId: tenant.tenantId,
        units: input.units,
        // The price the buyer agreed to is the ask it was shown (SEC-026) — never this door's read.
        expectedAsk: dec(input.expectedAsk).toString(),
        maxTotal: input.maxTotal ?? null,
        // The order is signed under the sheet's sentence, in the language the sheet was read in; the
        // account's language only when an older form posts none.
        locale: input.locale ?? session.locale,
      },
      actorFromSession(session, input.idempotencyKey),
    )
    return toBuyerState(bought, 'sliceId')
  })
}
