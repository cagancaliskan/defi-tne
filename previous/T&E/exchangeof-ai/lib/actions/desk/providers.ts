'use server'
/* `/desk/providers` + `/[p]` — contacts, the offer ladder, phase-exit evidence, the
   never-list, carve-outs (P5B-desk.md build item 6). */
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import type { AppSession } from '@/lib/auth/session'
import { dec } from '@/domain/decimal'
import { routes } from '@/lib/routes'
import { asDesk, raw, rows } from '@/lib/queries/desk/sql'
import { Refused, guarded, ok, type Handler } from './guard'
import type { DeskActionState } from '@/components/desk/action-state'

// A decimal string (numeric(20,6)), never `z.coerce.number()` (CLAUDE.md rule 3; COMMON
// rule 4; wave-2 review P5-B#4) — a JS number floats money. A form posts an empty ceiling
// as ''; treated as absent rather than 0.
const AMOUNT_DECIMAL = /^\d{1,14}(\.\d{1,6})?$/
const blankToUndefined = (v: unknown) => (v === '' || v === null || v === undefined ? undefined : v)

async function ensureRecord(session: AppSession, provider: string): Promise<void> {
  await asDesk(session, (tx) =>
    tx.execute(raw`insert into desk.provider_record (provider) values (${provider}::register.provider_kind) on conflict (provider) do nothing`),
  )
}

const RecordContactInput = z.object({
  provider: z.string().min(1), personName: z.string().min(1).max(200), role: z.string().max(200).optional(),
  email: z.email().optional(), relationshipStrength: z.coerce.number().min(1).max(5), note: z.string().max(1000).optional(),
  idempotencyKey: z.string().min(8),
})
const contactHandler: Handler<z.output<typeof RecordContactInput>, DeskActionState> = async ({ session, input, audit }) => {
  const id = await asDesk(session, (tx) =>
    rows<{ id: string }>(
      tx,
      raw`insert into desk.provider_contact (provider, person_name, role, email, relationship_strength, last_contact_at, note)
            values (${input.provider}::register.provider_kind, ${input.personName}, ${input.role ?? null}, ${input.email ?? null}, ${input.relationshipStrength}, ops.now(), ${input.note ?? null})
            returning id::text`,
    ),
  ).then((r) => r[0].id)
  await audit('desk.providers.contact_recorded', `provider_contact:${id}`, { provider: input.provider })
  revalidatePath(routes.desk.providers)
  return ok('recorded', id)
}
export async function recordProviderContactAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded({ action: 'desk.providers.contact_recorded', permission: 'desk.lead.write', schema: RecordContactInput, form }, contactHandler)
}

const OfferLadderInput = z.object({
  provider: z.string().min(1), rung: z.coerce.number().min(1).max(5),
  ceilingUsd: z.preprocess(blankToUndefined, z.string().trim().regex(AMOUNT_DECIMAL, 'a decimal ceiling with at most six places').optional()),
  outcome: z.enum(['offered', 'declined']), note: z.string().max(1000).optional(), idempotencyKey: z.string().min(8),
})
const ladderHandler: Handler<z.output<typeof OfferLadderInput>, DeskActionState> = async ({ session, input, audit }) => {
  const ceilingUsd = input.ceilingUsd === undefined ? null : dec(input.ceilingUsd).toDP(6).toString()
  const id = await asDesk(session, (tx) =>
    rows<{ id: string }>(
      tx,
      raw`insert into desk.offer_ladder_entry (provider, rung, ceiling_usd, offered_at, declined_at, note)
            values (${input.provider}::register.provider_kind, ${input.rung}, ${ceilingUsd}::numeric,
                    ${input.outcome === 'offered' ? raw`ops.now()` : null}, ${input.outcome === 'declined' ? raw`ops.now()` : null}, ${input.note ?? null})
            returning id::text`,
    ),
  ).then((r) => r[0].id)
  await audit('desk.providers.offer_ladder_logged', `offer_ladder_entry:${id}`, { provider: input.provider, rung: input.rung, outcome: input.outcome })
  revalidatePath(routes.desk.providers)
  return ok('logged', id)
}
export async function logOfferLadderAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded({ action: 'desk.providers.offer_ladder_logged', permission: 'desk.lead.write', schema: OfferLadderInput, form }, ladderHandler)
}

// `leg` names which stage-exit this is recording — 19 §3's "Phase A/B/C" progression,
// A→B or B→C. Named `leg` rather than the corpus's own word to keep lint:enums' "never a
// bare 'phase'" rule meaningful for the THREE real enums (integration_depth/price_mode/
// market_form) it exists to protect.
const PhaseExitInput = z.object({ provider: z.string().min(1), leg: z.enum(['a_to_b', 'b_to_c']), evidence: z.string().min(1).max(2000), idempotencyKey: z.string().min(8) })
const phaseExitHandler: Handler<z.output<typeof PhaseExitInput>, DeskActionState> = async ({ session, input, audit }) => {
  await ensureRecord(session, input.provider)
  await asDesk(session, (tx) =>
    input.leg === 'a_to_b'
      ? tx.execute(raw`update desk.provider_record set phase_exit_a_to_b_at = ops.now(), phase_exit_a_to_b_evidence = ${input.evidence} where provider = ${input.provider}::register.provider_kind`)
      : tx.execute(raw`update desk.provider_record set phase_exit_b_to_c_at = ops.now(), phase_exit_b_to_c_evidence = ${input.evidence} where provider = ${input.provider}::register.provider_kind`),
  )
  await audit('desk.providers.phase_exit_recorded', `provider_record:${input.provider}`, { leg: input.leg })
  revalidatePath(routes.desk.providers)
  return ok('recorded')
}
export async function recordPhaseExitAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded({ action: 'desk.providers.phase_exit_recorded', permission: 'desk.lead.write', schema: PhaseExitInput, form }, phaseExitHandler)
}

const NeverListInput = z.object({ provider: z.string().min(1), neverListed: z.enum(['true', 'false']), reason: z.string().max(1000).optional(), idempotencyKey: z.string().min(8) })
const neverListHandler: Handler<z.output<typeof NeverListInput>, DeskActionState> = async ({ session, input, audit }) => {
  await ensureRecord(session, input.provider)
  const listed = input.neverListed === 'true'
  await asDesk(session, (tx) =>
    tx.execute(raw`update desk.provider_record set never_listed = ${listed}, never_listed_reason = ${listed ? input.reason ?? 'no reason given' : null}, never_listed_at = ${listed ? raw`ops.now()` : null} where provider = ${input.provider}::register.provider_kind`),
  )
  await audit('desk.providers.never_list_updated', `provider_record:${input.provider}`, { neverListed: listed })
  revalidatePath(routes.desk.providers)
  return ok('updated')
}
export async function setNeverListedAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded({ action: 'desk.providers.never_list_updated', permission: 'desk.lead.write', schema: NeverListInput, form }, neverListHandler)
}

const CarveOutInput = z.object({ provider: z.string().min(1), carveOut: z.string().min(1).max(300), idempotencyKey: z.string().min(8) })
const carveOutHandler: Handler<z.output<typeof CarveOutInput>, DeskActionState> = async ({ session, input, audit }) => {
  await ensureRecord(session, input.provider)
  await asDesk(session, (tx) =>
    tx.execute(raw`update desk.provider_record set carve_outs = array_append(carve_outs, ${input.carveOut}) where provider = ${input.provider}::register.provider_kind and not (${input.carveOut} = any(carve_outs))`),
  )
  await audit('desk.providers.carve_out_added', `provider_record:${input.provider}`, { carveOut: input.carveOut })
  revalidatePath(routes.desk.providers)
  return ok('added')
}
export async function addCarveOutAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded({ action: 'desk.providers.carve_out_added', permission: 'desk.lead.write', schema: CarveOutInput, form }, carveOutHandler)
}

// ── apply a SIGNED carve-out proposal (followup, P5-G request) ───────────────────────────
// `market.carve_out_proposal` is the provider's own propose/sign record (P5-G,
// db/migrations/0800_provider_carveout.sql). Applying a signed one is this package's job
// (19 §3 Phase B exit; 19 §5 the authority signs; 20 §5 consent_status): flip
// `market.instrument_rule.consent_status` to 'standing' for the provider — and, when the
// proposal names one, only that instrument — across every currently-effective rule row,
// then stamp `carve_out_proposal.applied_at`/`applied_by_user_id` so the provider's own
// `/provider/carve-outs` page reads it as applied. One transaction; both writes or neither.
const ApplyCarveOutInput = z.object({ provider: z.string().min(1), proposalId: z.uuid(), idempotencyKey: z.string().min(8) })
const applyCarveOutHandler: Handler<z.output<typeof ApplyCarveOutInput>, DeskActionState> = async ({ session, input, audit }) => {
  const outcome = await asDesk(session, async (tx) => {
    const proposal = (
      await rows<{ provider: string; instrument: string | null; class: string; signed_at: unknown; applied_at: unknown }>(
        tx,
        raw`select provider::text, instrument::text, class, signed_at, applied_at from market.carve_out_proposal where id = ${input.proposalId}::uuid`,
      )
    )[0]
    if (!proposal) throw new Refused('not_found')
    if (proposal.provider !== input.provider) throw new Refused('not_found')
    if (!proposal.signed_at) throw new Refused('carve_out_not_signed')
    if (proposal.applied_at) throw new Refused('carve_out_already_applied')

    const applied = await rows<{ id: string }>(
      tx,
      raw`update market.instrument_rule
             set consent_status = 'standing'::market.consent_status
           where provider = ${proposal.provider}::register.provider_kind
             and (${proposal.instrument}::market.instrument_kind IS NULL OR instrument = ${proposal.instrument}::market.instrument_kind)
             and (effective_to IS NULL OR effective_to > ops.now())
          returning id::text`,
    )
    if (applied.length === 0) throw new Refused('carve_out_no_instrument_rule')

    await tx.execute(
      raw`update market.carve_out_proposal set applied_at = ops.now(), applied_by_user_id = ${session.userId}::uuid where id = ${input.proposalId}::uuid`,
    )
    return { provider: proposal.provider, class: proposal.class, rulesUpdated: applied.length }
  })
  // domain/audit/actions.ts (P3e/shared): 'desk.providers.carve_out_applied' still needs
  // adding to the desk AUDIT_ACTIONS_AREA array — flagged in the report, not hand-edited
  // here (COMMON rule 1: shared files are never touched by an owning package).
  await audit('desk.providers.carve_out_applied', `carve_out_proposal:${input.proposalId}`, { provider: outcome.provider, class: outcome.class, rulesUpdated: outcome.rulesUpdated })
  // Applied from /desk/instruments (LP-2, ADR-0012: IT does not open the provider CRM), whose
  // rules and pending list both change; the provider page shows the proposal's new status.
  revalidatePath(routes.admin.rules)
  revalidatePath(routes.desk.providers)
  return ok('applied')
}
export async function applyCarveOutAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded({ action: 'desk.providers.carve_out_applied', permission: 'desk.instrument_rule.write', schema: ApplyCarveOutInput, form }, applyCarveOutHandler)
}
