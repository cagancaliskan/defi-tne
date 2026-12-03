/* /admin/instruments — change an instrument-region's mode. Bitemporal, per the EXCLUDE
   constraint on `market.instrument_rule`: closes the current row (`effective_to = now`)
   and inserts a new one (`effective_from = now`) in one transaction, rather than an
   UPDATE, so the history of every past mode stays queryable (20 §9). `market_form =
   'standardised'` is refused at the zod boundary, never reaching the database from this
   form — "chosen with counsel" (the brief's own words): the CHECK
   `instrument_rule_standardised_is_posted` still exists in the schema for whoever seeds
   or migrates it in later, but the self-service admin editor does not offer the door.

   ONE TRANSACTION, THE CURRENT ROW (SECURITY-R1 SEC-041). The read used to run in its own
   transaction before the close-and-insert, by id alone: two flips of one rule both closed it
   and the second insert failed on the EXCLUDE as "something went wrong", and an id of a
   CLOSED row re-dated history (`effective_to` moved to now). The current row is now read and
   locked in the transaction that closes it; a row that is no longer current is `not_found`.
   A second person on a flip is founder question 5 and is not built.

   ADD INSTRUMENT RULE (Round 3 · Stage 6; plan "make it real" Part 4d). Until this stage an
   instrument rule existed only if the seed wrote it, so a provider or region the seed did not
   know could never be listed. `addInstrumentRuleAction` inserts the first row of a new rule —
   provider · instrument · region · data class · price mode · unit · minimum lot · divisible —
   in force from now. `market_form` is fixed `assignment` (standardised is chosen with counsel,
   above); the provider's part starts `consented` and the consent status `unknown`, the column
   defaults, which the desk's carve-out and the mode flip move later. A rule already in force for
   the same provider, instrument, region and data class is the EXCLUDE constraint's 23P01, lifted
   to `rule_exists`: the way to change it is "Change how it is priced…", never a second row. */
'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { guarded, ok, Refused } from './guard'
import { asAdmin, raw, rows } from '@/lib/queries/admin/sql'
import { clock } from '@/lib/clock'
import { routes } from '@/lib/routes'
import type { AdminActionState } from '@/components/admin/action-state'
import type { AppSession } from '@/lib/auth/session'
import { INSTRUMENT_KIND, PROVIDER_KIND } from '@/domain/enums'

const ChangeModeInput = z.object({
  ruleId: z.string().uuid(),
  priceMode: z.enum(['desk', 'rfq', 'posted']),
  integrationDepth: z.enum(['consented', 'partner', 'native']),
  idempotencyKey: z.string().min(8),
})

export async function changeInstrumentModeAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  return guarded({ action: 'admin.instruments.mode_changed', permission: 'admin.instruments', schema: ChangeModeInput, form }, ({ session, input, audit }) =>
    changeMode(session, input, audit),
  )
}

async function changeMode(
  session: AppSession,
  input: z.output<typeof ChangeModeInput>,
  audit: (action: string, resource?: string, meta?: Record<string, string | number | boolean | null>) => Promise<string | null>,
): Promise<AdminActionState> {
  const now = clock().iso()
  const row = await asAdmin(session, async (tx) => {
    const current = (await rows<{
      id: string
      provider: string
      instrument: string
      region: string
      data_class: string
      price_mode: string
      market_form: string
      integration_depth: string
      consent_status: string
      refused_in_writing: boolean
      refusal_document_id: string | null
      min_lot: string | null
      unit: string
      divisible: boolean
      buyer_guarantee: boolean
      consent_cycle_days_p50: number | null
      refused_classes: string[]
    }>(
      tx,
      raw`select id::text, provider::text, instrument::text, region, data_class, price_mode::text, market_form::text, integration_depth::text,
                 consent_status::text, refused_in_writing, refusal_document_id::text, min_lot::text, unit, divisible,
                 buyer_guarantee, consent_cycle_days_p50, refused_classes
          from market.instrument_rule
         where id = ${input.ruleId}::uuid and (effective_to is null or effective_to > ${now}::timestamptz)
           for update`,
    ))[0]
    if (!current) throw new Refused('not_found')
    if (current.market_form === 'standardised') throw new Refused('standardised_needs_counsel')

    /* `refused_classes` is text[]. Drizzle's `sql` expands a JS array parameter into a
       parenthesised value LIST — `($1, $2, …)`, a row constructor — so passing the array itself
       failed the insert for every rule that refuses a class (azure_ptu refuses four), and the
       flip answered "Something went wrong". Found 22 Sep 2026 by the first journey to drive
       this action against a real database (e2e/journeys/workspace.spec.ts); the unit test
       mocks the database. It travels as one comma-joined text, the house idiom
       (lib/queries/thread.ts, transfers/org.ts); class codes carry no comma. */
    await rows(tx, raw`update market.instrument_rule set effective_to = ${now}::timestamptz where id = ${current.id}::uuid`)
    await rows(
      tx,
      raw`insert into market.instrument_rule
            (provider, instrument, region, data_class, price_mode, market_form, integration_depth, consent_status,
             refused_in_writing, refusal_document_id, min_lot, unit, divisible, buyer_guarantee, consent_cycle_days_p50,
             refused_classes, effective_from)
          values
            (${current.provider}::register.provider_kind, ${current.instrument}::market.instrument_kind, ${current.region}, ${current.data_class},
             ${input.priceMode}::market.price_mode, ${current.market_form}::market.market_form, ${input.integrationDepth}::market.integration_depth,
             ${current.consent_status}::market.consent_status, ${current.refused_in_writing}, ${current.refusal_document_id}::uuid,
             ${current.min_lot}::numeric, ${current.unit}, ${current.divisible}, ${current.buyer_guarantee}, ${current.consent_cycle_days_p50},
             coalesce(string_to_array(nullif(${current.refused_classes.join(',')}, ''), ','), '{}'::text[]), ${now}::timestamptz)`,
    )
    return current
  })

  await audit('admin.instruments.mode_changed', `instrument_rule:${input.ruleId}`, {
    provider: row.provider,
    instrument: row.instrument,
    region: row.region,
    from_price_mode: row.price_mode,
    to_price_mode: input.priceMode,
    from_market_form: row.market_form,
    to_market_form: row.market_form,
    from_integration_depth: row.integration_depth,
    to_integration_depth: input.integrationDepth,
  })
  revalidatePath(routes.admin.rules)
  return ok('mode_changed', `instrument_rule:${input.ruleId}`)
}

/** A form posts its empty fields; blank is "not given". */
const blank = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v)

const AddRuleInput = z.object({
  provider: z.enum(PROVIDER_KIND),
  instrument: z.enum(INSTRUMENT_KIND),
  // A region and a data class are codes (`westeurope`, `us-east-1`, `D2`): lower-case and digits.
  region: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{0,30}[a-z0-9]$/),
  dataClass: z.string().trim().toUpperCase().regex(/^D[0-9]$/),
  priceMode: z.enum(['desk', 'rfq', 'posted']),
  unit: z.string().trim().min(1).max(32).regex(/^[^\p{Cc}]+$/u),
  // A decimal string, never a JavaScript number (CLAUDE.md rule 3); numeric(20,6).
  minLot: z.preprocess(blank, z.string().trim().regex(/^\d{1,14}(\.\d{1,6})?$/).optional()),
  divisible: z.preprocess((v) => v === 'on' || v === 'true' || v === true, z.boolean()),
  idempotencyKey: z.string().min(8),
})

/** SQLSTATE 23P01 — the EXCLUDE constraint, here `instrument_rule_no_overlap`. Drizzle keeps the
 *  Postgres error as `cause`, so both are read. */
function isOverlap(e: unknown): boolean {
  for (const err of [e, typeof e === 'object' && e !== null ? (e as { cause?: unknown }).cause : undefined]) {
    if (typeof err === 'object' && err !== null && (err as { code?: string }).code === '23P01') return true
  }
  return false
}

export async function addInstrumentRuleAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  return guarded({ action: 'admin.instruments.rule_added', permission: 'admin.instruments', schema: AddRuleInput, form }, async ({ session, input, audit }) => {
    const now = clock().iso()
    let id: string
    try {
      const inserted = await asAdmin(session, (tx) =>
        rows<{ id: string }>(
          tx,
          raw`insert into market.instrument_rule
                (provider, instrument, region, data_class, price_mode, market_form, unit, min_lot, divisible, effective_from)
              values
                (${input.provider}::register.provider_kind, ${input.instrument}::market.instrument_kind, ${input.region}, ${input.dataClass},
                 ${input.priceMode}::market.price_mode, 'assignment'::market.market_form, ${input.unit}, ${input.minLot ?? null}::numeric,
                 ${input.divisible}, ${now}::timestamptz)
              returning id::text as id`,
        ),
      )
      id = inserted[0]!.id
    } catch (e) {
      if (isOverlap(e)) throw new Refused('rule_exists')
      throw e
    }
    await audit('admin.instruments.rule_added', `instrument_rule:${id}`, {
      provider: input.provider,
      instrument: input.instrument,
      region: input.region,
      data_class: input.dataClass,
      price_mode: input.priceMode,
      market_form: 'assignment',
      unit: input.unit,
      min_lot: input.minLot ?? null,
      divisible: input.divisible,
    })
    revalidatePath(routes.admin.rules)
    return ok('rule_added', `instrument_rule:${id}`)
  })
}
