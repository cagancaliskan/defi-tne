'use server'
/* `/desk/reference/{price-points,instrument-rates,fx}` — bitemporal inserts. The overlap
   guard is `register.price_point`/`instrument_list_rate`/`fx_rate`'s own EXCLUDE constraint;
   caught here and turned into the desk's `overlapping_validity` refusal (P5B-desk.md item 6).
   `23P01` is Postgres's `exclusion_violation` SQLSTATE.

   AN AUTHOR ON EVERY RATE (SECURITY-R1 SEC-033). A reference rate moves every corridor,
   screen and fee built on it, and the row named nobody: `entered_by` is now the session's
   person (0304 stamps it in the database for every runtime insert and never lets it change),
   and the audit row carries the validity start and whether it was back-dated before the
   moment of entry — `observed_at` is that moment, so the row itself shows it too. */
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { dec } from '@/domain/decimal'
import { routes } from '@/lib/routes'
import { clock } from '@/lib/clock'
import { asDesk, raw } from '@/lib/queries/desk/sql'
import { Refused, guarded, ok, type Handler } from './guard'
import type { DeskActionState } from '@/components/desk/action-state'

function isExclusionViolation(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { code?: string }).code === '23P01'
}

// A decimal string (numeric(20,10)), never `z.coerce.number()` (CLAUDE.md rule 3; COMMON
// rule 4; wave-2 review P5-B#4) — a JS number floats money. Reference rates are never
// negative (the DB's own `*_non_negative` CHECK is the authority; the regex agrees).
const RATE_DECIMAL = /^\d{1,10}(\.\d{1,10})?$/

// `register.rate_basis` (0003_enums.sql / domain/enums.ts) — found out of sync with this
// file's own zod schema while fixing P5-B#4 (the form offered 'discounted'/'index', which
// are not values of the DB enum; every submission of either would fail the `::register.
// rate_basis` cast in the INSERT below). Not one of this wave's assigned items, but in this
// exact file and a one-line fix; components/desk/admin-forms.tsx's two <select>s corrected
// to match in the same pass.
const RATE_BASIS = ['list', 'committed', 'promotional', 'derived'] as const

/** The moment of entry and the validity start the row claims; `backdated` when the claim
 *  starts before the entry. Both are ISO-8601 instants; parsed, never read from a clock. */
function validity(effectiveFromInput: string | undefined): { enteredAt: string; effectiveFrom: string; backdated: boolean } {
  const enteredAt = clock().iso()
  const effectiveFrom = effectiveFromInput ?? enteredAt
  return { enteredAt, effectiveFrom, backdated: Date.parse(effectiveFrom) < Date.parse(enteredAt) }
}

const PricePointInput = z.object({
  provider: z.string().min(1), model: z.string().min(1), class: z.string().min(1), region: z.string().min(1).default('global'),
  unit: z.string().min(1), rate: z.string().trim().regex(RATE_DECIMAL, 'a decimal rate with at most ten places'), currency: z.string().length(3), rateBasis: z.enum(RATE_BASIS),
  sourceUri: z.string().url().optional(), effectiveFrom: z.iso.datetime().optional(), idempotencyKey: z.string().min(8),
})

const pricePointHandler: Handler<z.output<typeof PricePointInput>, DeskActionState> = async ({ session, input, audit }) => {
  const { enteredAt, effectiveFrom, backdated } = validity(input.effectiveFrom)
  try {
    await asDesk(session, (tx) =>
      tx.execute(raw`
        insert into register.price_point (provider, model, class, region, unit, rate, currency, rate_basis, source_uri, observed_at, effective_from, entered_by)
        values (${input.provider}::register.provider_kind, ${input.model}, ${input.class}::register.billing_class, ${input.region}, ${input.unit}, ${dec(input.rate).toDP(10).toString()}::numeric, ${input.currency.toUpperCase()}, ${input.rateBasis}::register.rate_basis, ${input.sourceUri ?? null}, ${enteredAt}::timestamptz, ${effectiveFrom}::timestamptz, ${session.userId}::uuid)
      `),
    )
  } catch (e) {
    if (isExclusionViolation(e)) throw new Refused('overlapping_validity')
    throw e
  }
  await audit('desk.reference.price_point_added', `price_point:${input.provider}:${input.model}`, { effectiveFrom, backdated })
  revalidatePath(routes.desk.rates)
  return ok('added')
}
export async function addPricePointAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded({ action: 'desk.reference.price_point_added', permission: 'desk.reference.write', schema: PricePointInput, form }, pricePointHandler)
}

const InstrumentRateInput = z.object({
  instrument: z.string().min(1), region: z.string().min(1).default('global'), dataClass: z.string().min(1).default('D2'),
  unit: z.string().min(1), rate: z.string().trim().regex(RATE_DECIMAL, 'a decimal rate with at most ten places'), currency: z.string().length(3), rateBasis: z.enum(RATE_BASIS),
  sourceUri: z.string().url().optional(), effectiveFrom: z.iso.datetime().optional(), idempotencyKey: z.string().min(8),
})
const instrumentRateHandler: Handler<z.output<typeof InstrumentRateInput>, DeskActionState> = async ({ session, input, audit }) => {
  const { enteredAt, effectiveFrom, backdated } = validity(input.effectiveFrom)
  try {
    await asDesk(session, (tx) =>
      tx.execute(raw`
        insert into register.instrument_list_rate (instrument, region, data_class, unit, rate, currency, rate_basis, source_uri, observed_at, effective_from, entered_by)
        values (${input.instrument}::market.instrument_kind, ${input.region}, ${input.dataClass}, ${input.unit}, ${dec(input.rate).toDP(10).toString()}::numeric, ${input.currency.toUpperCase()}, ${input.rateBasis}::register.rate_basis, ${input.sourceUri ?? null}, ${enteredAt}::timestamptz, ${effectiveFrom}::timestamptz, ${session.userId}::uuid)
      `),
    )
  } catch (e) {
    if (isExclusionViolation(e)) throw new Refused('overlapping_validity')
    throw e
  }
  await audit('desk.reference.instrument_rate_added', `instrument_list_rate:${input.instrument}`, { effectiveFrom, backdated })
  revalidatePath(routes.desk.rates)
  return ok('added')
}
export async function addInstrumentRateAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded({ action: 'desk.reference.instrument_rate_added', permission: 'desk.reference.write', schema: InstrumentRateInput, form }, instrumentRateHandler)
}

const FxRateInput = z.object({
  base: z.string().length(3), quote: z.string().length(3), rateDate: z.iso.date(),
  rate: z.string().trim().regex(RATE_DECIMAL, 'a decimal rate with at most ten places').refine((v) => dec(v).greaterThan(0), 'fx rate must be positive'),
  source: z.string().min(1).max(200), idempotencyKey: z.string().min(8),
})
const fxRateHandler: Handler<z.output<typeof FxRateInput>, DeskActionState> = async ({ session, input, audit }) => {
  try {
    await asDesk(session, (tx) =>
      tx.execute(raw`insert into register.fx_rate (base, quote, rate_date, rate, source, entered_by) values (${input.base.toUpperCase()}, ${input.quote.toUpperCase()}, ${input.rateDate}::date, ${dec(input.rate).toDP(10).toString()}::numeric, ${input.source}, ${session.userId}::uuid)`),
    )
  } catch (e) {
    if (isExclusionViolation(e) || (typeof e === 'object' && e !== null && (e as { code?: string }).code === '23505')) throw new Refused('overlapping_validity')
    throw e
  }
  await audit('desk.reference.fx_rate_added', `fx_rate:${input.base}${input.quote}:${input.rateDate}`, { rateDate: input.rateDate, backdated: input.rateDate < clock().today() })
  revalidatePath(routes.desk.rates)
  return ok('added')
}
export async function addFxRateAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded({ action: 'desk.reference.fx_rate_added', permission: 'desk.reference.write', schema: FxRateInput, form }, fxRateHandler)
}
