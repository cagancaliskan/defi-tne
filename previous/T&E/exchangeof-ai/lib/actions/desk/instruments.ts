'use server'
/* `/desk/instruments` — change mode, always audited with the trigger facts behind it
   (P5B-desk.md build item 6). `standardised` stays disabled — "chosen with counsel."

   BITEMPORAL, LIKE THE ADMIN PATH (SECURITY-R1 SEC-041). This writer used to UPDATE
   `price_mode` in place with a `::price_mode` cast that names no schema — the type lives in
   `market` — so by reading it failed on every submission, and had it worked it would have
   rewritten the mode every past listing was screened under. It now does what
   lib/actions/admin/instruments.ts does: in ONE transaction, with the current row locked,
   close it (`effective_to = now`) and insert its successor (`effective_from = now`) with the
   new `::market.price_mode`, so every past mode stays queryable (20 §9). A row that is no
   longer current is `not_found`: history is not edited. A second person on a mode flip is
   founder question 5 and is not built. */
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { clock } from '@/lib/clock'
import { routes } from '@/lib/routes'
import { asDesk, raw, rows } from '@/lib/queries/desk/sql'
import { Refused, guarded, ok, type Handler } from './guard'
import type { DeskActionState } from '@/components/desk/action-state'

const ChangeModeInput = z.object({
  instrumentRuleId: z.uuid(),
  priceMode: z.enum(['desk', 'rfq', 'posted']),
  triggerFacts: z.string().min(1).max(1000),
  idempotencyKey: z.string().min(8),
})

type RuleRow = {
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
}

const handler: Handler<z.output<typeof ChangeModeInput>, DeskActionState> = async ({ session, input, audit }) => {
  const now = clock().iso()
  const changed = await asDesk(session, async (tx) => {
    const rule = (await rows<RuleRow>(
      tx,
      raw`select id::text, provider::text, instrument::text, region, data_class, price_mode::text, market_form::text, integration_depth::text,
                 consent_status::text, refused_in_writing, refusal_document_id::text, min_lot::text, unit, divisible,
                 buyer_guarantee, consent_cycle_days_p50, refused_classes
            from market.instrument_rule
           where id = ${input.instrumentRuleId}::uuid and (effective_to is null or effective_to > ${now}::timestamptz)
             for update`,
    ))[0]
    if (!rule) throw new Refused('not_found')
    if (rule.market_form === 'standardised') throw new Refused('class_refused', 'standardised form is disabled — chosen with counsel')
    if (rule.price_mode === input.priceMode) return { ruleId: rule.id, from: rule.price_mode, unchanged: true }

    await tx.execute(raw`update market.instrument_rule set effective_to = ${now}::timestamptz where id = ${rule.id}::uuid`)
    // `refused_classes` travels as one comma-joined text (class codes carry no comma): a JS
    // array parameter expands into a value LIST, not a text[] (lib/actions/admin/instruments.ts).
    const next = await rows<{ id: string }>(
      tx,
      raw`insert into market.instrument_rule
            (provider, instrument, region, data_class, price_mode, market_form, integration_depth, consent_status,
             refused_in_writing, refusal_document_id, min_lot, unit, divisible, buyer_guarantee, consent_cycle_days_p50,
             refused_classes, effective_from)
          values
            (${rule.provider}::register.provider_kind, ${rule.instrument}::market.instrument_kind, ${rule.region}, ${rule.data_class},
             ${input.priceMode}::market.price_mode, ${rule.market_form}::market.market_form, ${rule.integration_depth}::market.integration_depth,
             ${rule.consent_status}::market.consent_status, ${rule.refused_in_writing}, ${rule.refusal_document_id}::uuid,
             ${rule.min_lot}::numeric, ${rule.unit}, ${rule.divisible}, ${rule.buyer_guarantee}, ${rule.consent_cycle_days_p50},
             coalesce(string_to_array(nullif(${rule.refused_classes.join(',')}, ''), ','), '{}'::text[]), ${now}::timestamptz)
          returning id::text`,
    )
    return { ruleId: next[0].id, from: rule.price_mode, unchanged: false }
  })
  await audit('desk.instruments.mode_changed', `instrument_rule:${input.instrumentRuleId}`, {
    from_price_mode: changed.from,
    to_price_mode: input.priceMode,
    successor_rule: changed.unchanged ? null : changed.ruleId,
    triggerFacts: input.triggerFacts,
  })
  revalidatePath(routes.admin.rules)
  return ok(changed.unchanged ? 'unchanged' : 'changed', changed.ruleId)
}

export async function changeInstrumentModeAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded({ action: 'desk.instruments.mode_changed', permission: 'desk.instrument_rule.write', schema: ChangeModeInput, form }, handler)
}
