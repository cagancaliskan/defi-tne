/* The Buy sheet and the Ask-for-prices sheet: which step a buyer meets next (BUILD-SPEC §3.5;
   DECISIONS-SPEC §3.3 L5; DESIGN-DIRECTION T4 "Buy steps", AM-W2-12).

   ONE STEP AT A TIME. A buyer who opens an offer meets the first unmet of

       pay → pledge → nda → confirm          (Buy)
       pay → pledge → request                (Ask for prices — never the NDA: a request shows no
                                              seller's billing, so nothing is redacted)

   or the `?step=` one when it is still unmet. The NDA step exists ONLY when the offer's total
   per unit is redacted for this reader (R6): the server withholds a billing row's billing from
   an organisation that has not accepted the confidentiality agreement (Wave 0 G2, lib/queries/
   market-buyer/browse.ts) — a prepaid offer bills nothing and needs no agreement to be bought.

   BLOCKED IS NOT A STEP. Below KYB T1, or with no provider account of its own, nothing in the
   sheet can move the buyer forward: those are an owner's or an admin's (verification, the
   provider connection), so the sheet says who acts and draws no button.

   A STEP IS A PERMISSION. Each step names the verb its action asserts (`payment_method.write`,
   `acknowledgement.sign`, `nda.accept`, `quote.accept`, `rfq.create`); a seat without it is told
   who can (names, never a role — DECISIONS-SPEC R4/R30), and meets no form it would be refused
   on the other side of the click.

   `buyGates` and `currentStep` are pure (tests/unit/queries/market/buy.test.ts). `buyOffer` is
   the one read: the listing classified under the staff-shaped market reader (only LISTED offers
   are told apart, which the market board already publishes), then the reader's row from the
   posted book with the book's own per-reader redaction. */
import { offerRoute } from '@/lib/payments/route'
import type { Permission } from '@/lib/auth/roles'
import type { TenantContext } from '@/lib/auth/session'
import { totalFor } from '@/lib/fmt/total'
import { isUuid } from '@/lib/ids'
import { listBrowse, type BrowseRow } from '@/lib/queries/market-buyer/browse'
import { eligibilityFor, type EligibilityStatus } from '@/lib/queries/market-buyer/eligibility'
import { rfqInstruments } from '@/lib/queries/market-buyer/rfq'
import { asMarketReader, raw, rows } from '@/lib/queries/market-buyer/sql'

export const BUY_STEPS = ['pay', 'pledge', 'nda', 'confirm', 'request'] as const
export type BuyStep = (typeof BUY_STEPS)[number]

/** The verb each step's action asserts — the seat holds it, or is told who does. The pledge (the
 *  buyer's mirror-intermediation acknowledgement) is signed by a seat that buys: the action asks
 *  `quote.accept` as well as `acknowledgement.sign` (SECURITY-R2 SEC2-039, hand-off H-11), and
 *  every seat holding `quote.accept` holds `acknowledgement.sign` too, so the stricter verb is the
 *  one the sheet asks. */
export const STEP_VERB: Record<BuyStep, Permission> = {
  pay: 'payment_method.write',
  pledge: 'quote.accept',
  nda: 'nda.accept',
  confirm: 'quote.accept',
  request: 'rfq.create',
}

export type StepRow = { step: BuyStep; met: boolean; mayAct: boolean }

export type BuyGate =
  /** Nothing in the sheet moves the buyer: an owner or admin verifies or connects first. */
  | { kind: 'blocked'; reason: 'kyb_tier' | 'provider_account' }
  /** The steps in order; the last (`confirm` / `request`) is the act itself and never met. */
  | { kind: 'steps'; steps: StepRow[] }

type Eligibility = Pick<EligibilityStatus, 'kybTierOk' | 'hasProviderAccount' | 'paymentMethodVerified' | 'mirrorAckSigned' | 'ndaAccepted'>

/** The gate for this reader: blocked, or the steps with which are met and which this seat may take. */
export function buyGates(
  elig: Eligibility,
  may: (p: Permission) => boolean,
  opts: { totalRedacted: boolean; flow?: 'buy' | 'ask' },
): BuyGate {
  if (!elig.kybTierOk) return { kind: 'blocked', reason: 'kyb_tier' }
  if (!elig.hasProviderAccount) return { kind: 'blocked', reason: 'provider_account' }
  const flow = opts.flow ?? 'buy'
  const row = (step: BuyStep, met: boolean): StepRow => ({ step, met, mayAct: may(STEP_VERB[step]) })
  const steps: StepRow[] = [row('pay', elig.paymentMethodVerified), row('pledge', elig.mirrorAckSigned)]
  if (flow === 'buy' && opts.totalRedacted) steps.push(row('nda', elig.ndaAccepted))
  steps.push(row(flow === 'buy' ? 'confirm' : 'request', false))
  return { kind: 'steps', steps }
}

/** The step the sheet shows: `requested` while it is one of the steps and still unmet, else the
 *  first unmet one. A `?step=` that names a met step, or a step this flow does not have, is
 *  ignored. Always a step: the last one is the act and never met. */
export function currentStep(requested: string | null | undefined, steps: readonly StepRow[]): StepRow {
  const asked = requested ? steps.find((s) => s.step === requested && !s.met) : undefined
  return asked ?? steps.find((s) => !s.met) ?? steps[steps.length - 1]
}

/** "Before you buy · step {n} of {total}": the position of `step` among the steps still to take
 *  before the act. Null once only the act is left. */
export function stepPosition(step: StepRow, steps: readonly StepRow[]): { n: number; total: number } | null {
  const before = steps.filter((s) => s.step !== 'confirm' && s.step !== 'request')
  const unmet = before.filter((s) => !s.met)
  const at = unmet.findIndex((s) => s.step === step.step)
  if (at < 0) return null
  const done = before.length - unmet.length
  return { n: done + at + 1, total: before.length }
}

/** The total for `units` units of this offer at its total per unit — the SAME product the
 *  sheet's footer takes in the browser (lib/fmt/total.ts), so the preview is the server's. Null
 *  when the total per unit is withheld (no agreement) or the field holds no units. */
export function buyTotal(row: Pick<BrowseRow, 'effectiveAllInPerUnit'>, units: string): string | null {
  return row.effectiveAllInPerUnit === null ? null : totalFor(units, row.effectiveAllInPerUnit)
}

export type BuyOffer =
  /** Malformed, unknown, not listed, another tenant's in any other state: one sentence. */
  | { kind: 'none' }
  /** Listed, and priced by the desk: the desk contact arranges it. */
  | { kind: 'desk' }
  /** This organisation's own offer. */
  | { kind: 'own' }
  /** A posted offer this reader may buy, redacted for it, with its eligibility. */
  | { kind: 'offer'; row: BrowseRow; eligibility: EligibilityStatus }

/** The offer `id` names, as THIS reader may buy it. Below T1 the book is not read (the posted
 *  book is counterparty data served from T1 — lib/queries/market/workspace.ts `bookClosed`):
 *  the eligibility alone is read, so the sheet can say who verifies. */
export async function buyOffer(ctx: TenantContext, id: unknown, now: string): Promise<BuyOffer | { kind: 'closed'; eligibility: EligibilityStatus }> {
  if (!isUuid(id)) return { kind: 'none' }
  // SEAMS item 5: the method is asked at the processor THIS offer's money routes through (null: not an offer this
  // reader can buy — the sheet says so below, and any method counts for the blockers).
  const route = await offerRoute(id, ctx.tenantId, ctx.userId, process.env)
  const processor = route.ok ? route.processor : null
  return asMarketReader(async (tx) => {
    const eligibility = await eligibilityFor(tx, ctx, { processor })
    const found = await rows<{ own: boolean; mode: string; rule_mode: string }>(
      tx,
      raw`select l.tenant_id = ${ctx.tenantId}::uuid as own, l.price_mode_at_listing::text as mode, ir.price_mode::text as rule_mode
            from market.listing l
            join market.instrument_rule ir on ir.id = l.instrument_rule_id
           where l.id = ${id}::uuid and l.state = 'listed'`,
    )
    const hit = found[0]
    if (!hit) return { kind: 'none' as const }
    if (hit.own) return { kind: 'own' as const }
    if (hit.mode === 'desk') return { kind: 'desk' as const }
    if (hit.mode !== 'posted') return { kind: 'none' as const }
    if (!eligibility.kybTierOk) return { kind: 'closed' as const, eligibility }
    const row = (await listBrowse(tx, now, { tenantId: ctx.tenantId })).find((r) => r.id === id)
    return row && row.ask !== null ? { kind: 'offer' as const, row, eligibility } : { kind: 'none' as const }
  })
}

export type AskRule = Awaited<ReturnType<typeof rfqInstruments>>[number]

/** What the Ask-for-prices sheet needs for instrument `i`: how it is priced (null for an
 *  instrument no rule names), the request rules on it, and the reader's eligibility. The
 *  instrument code is matched as a string — never cast — so a made-up `?i=` reads nothing. */
export async function askFor(ctx: TenantContext, i: string | null): Promise<{ mode: string | null; rules: AskRule[]; eligibility: EligibilityStatus }> {
  return asMarketReader(async (tx) => {
    const eligibility = await eligibilityFor(tx, ctx)
    if (!i) return { mode: null, rules: [], eligibility }
    const found = await rows<{ mode: string }>(
      tx,
      raw`select price_mode::text as mode from market.instrument_rule
           where instrument::text = ${i} and (effective_to is null or effective_to > ops.now())
           order by (price_mode = 'rfq') desc limit 1`,
    )
    const mode = found[0]?.mode ?? null
    const rules = mode === 'rfq' ? (await rfqInstruments(tx)).filter((r) => r.instrument === i) : []
    return { mode, rules, eligibility }
  })
}
