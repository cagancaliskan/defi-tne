'use server'
/* Governance records: the entity (GOV1), contributors, conflicts of interest, the annual
   barrier test, licences and the cessation policy (04 §8.4, §8.4.1; 05 §5; ADR-16).

   Each of these is a document or a register row, not a system — "which is why the cost of
   doing them early is close to zero" (04 §8.4.1). Every write is audited by the guard. */
import { z } from 'zod'

import type { IndexActionState } from '@/components/index/action-state'
import { asIndex, raw, rows } from '@/lib/queries/index/sql'
import { storeIndexDocument } from '@/lib/queries/index/write'
import { guarded, ok, Refused } from './guard'

const Key = z.string().min(8)
const OptText = (max: number) => z.string().trim().max(max).optional().transform((v) => (v ? v : undefined))

const Entity = z.object({
  idempotencyKey: Key,
  legalName: z.string().trim().min(3).max(200),
  registrationNumber: z.string().trim().min(2).max(64),
  jurisdiction: z.string().trim().regex(/^[A-Z]{2}$/),
  incorporatedAt: z.iso.date(),
  chairUserId: z.uuid(),
})

/** 04 §8.4.1 (1): "Incorporation precedes the first published print; there is no interim
 *  arrangement." A new record is a new row — the history of the entity is kept. */
export async function writeEntityAction(_prev: IndexActionState, form: FormData): Promise<IndexActionState> {
  return guarded({ action: 'index.entity.write', permission: 'index.entity.write', schema: Entity, form, resource: 'entity_record' }, async ({ session, input }) => {
    const id = await asIndex(session.userId, async (tx) => {
      const chair = await rows<{ id: string }>(tx, raw`select m.user_id::text as id from index.oversight_member m where m.user_id = ${input.chairUserId}::uuid and m.independent and m.ended_at is null`)
      if (!chair[0]) throw new Refused('oversight_composition', 'the chair must be an active independent oversight member')
      const r = await rows<{ id: string }>(
        tx,
        raw`insert into index.entity_record (legal_name, registration_number, jurisdiction, incorporated_at, independent_chair_user_id)
            values (${input.legalName}, ${input.registrationNumber}, ${input.jurisdiction}, ${input.incorporatedAt}::date, ${input.chairUserId}::uuid)
            returning id::text`,
      )
      return r[0]!.id
    }, session.role)
    return ok('entity_recorded', id)
  })
}

const Attest = z.object({ idempotencyKey: Key, contributorId: z.uuid(), kind: z.enum(['annual', 'quarterly']) })

/** 04 §8.4 contributor code: annual signature and quarterly attestation, tracked. */
export async function recordAttestationAction(_prev: IndexActionState, form: FormData): Promise<IndexActionState> {
  return guarded({ action: 'index.contributor.attest', permission: 'index.contributor.write', schema: Attest, form, resource: `contributor:${String(form.get('contributorId') ?? '')}` }, async ({ session, input }) => {
    const done = await asIndex(session.userId, (tx) =>
      rows<{ id: string }>(
        tx,
        input.kind === 'annual'
          ? raw`update index.contributor set signed_at = ops.now(), quarterly_attested_at = ops.now() where id = ${input.contributorId}::uuid returning id::text`
          : raw`update index.contributor set quarterly_attested_at = ops.now() where id = ${input.contributorId}::uuid returning id::text`,
      ), session.role)
    if (!done[0]) throw new Refused('not_found')
    return ok(`attested_${input.kind}`)
  })
}

const Coi = z.object({ idempotencyKey: Key, userId: z.uuid(), nature: z.string().trim().min(3).max(1000), mitigation: OptText(1000) })

export async function addCoiAction(_prev: IndexActionState, form: FormData): Promise<IndexActionState> {
  return guarded({ action: 'index.coi.add', permission: 'index.coi.write', schema: Coi, form, resource: 'coi_register' }, async ({ session, input }) => {
    const id = await asIndex(session.userId, async (tx) => {
      const person = await rows<{ id: string }>(tx, raw`select id::text from index.v_person where id = ${input.userId}::uuid`)
      if (!person[0]) throw new Refused('not_found', 'the register holds the administrator\'s own people')
      const r = await rows<{ id: string }>(
        tx,
        raw`insert into index.coi_register (user_id, nature, mitigation) values (${input.userId}::uuid, ${input.nature}, ${input.mitigation ?? null}) returning id::text`,
      )
      return r[0]!.id
    }, session.role)
    return ok('coi_recorded', id)
  })
}

const BarrierTest = z.object({
  idempotencyKey: Key,
  result: z.enum(['held', 'crossing_found']),
  findings: z.string().trim().min(10).max(20000),
})

/** 04 §8.4.1 (3): "a logged annual test of the barrier with findings retained". */
export async function recordBarrierTestAction(_prev: IndexActionState, form: FormData): Promise<IndexActionState> {
  return guarded({ action: 'index.barrier_test.record', permission: 'index.coi.write', schema: BarrierTest, form, resource: 'barrier_test_log' }, async ({ session, input }) => {
    const id = await asIndex(session.userId, async (tx) => {
      const doc = await storeIndexDocument(tx, { kind: 'index.barrier_test', body: input.findings, uploadedBy: session.userId })
      const r = await rows<{ id: string }>(
        tx,
        raw`insert into index.barrier_test_log (tester_user_id, findings, document_id)
            values (${session.userId}::uuid, ${JSON.stringify({ result: input.result, document_sha256: doc.sha256 })}::jsonb, ${doc.id}::uuid)
            returning id::text`,
      )
      return r[0]!.id
    }, session.role)
    return ok('barrier_test_recorded', id)
  })
}

const Licence = z.object({
  idempotencyKey: Key,
  tenantId: z.uuid(),
  kind: z.enum(['terminal', 'feed', 'redistribution', 'settlement']),
  startsOn: z.iso.date(),
  endsOn: z.iso.date(),
  seats: z.string().trim().regex(/^\d{0,4}$/).optional(),
})

/** 05 §5: history, tick data and redistribution are licensed. Licensing and billing are
 *  deferred (plan "Deferred"); the row is the gate the API reads. The price is copied from
 *  the tier row so a later tier change does not rewrite a signed licence. */
export async function grantLicenceAction(_prev: IndexActionState, form: FormData): Promise<IndexActionState> {
  return guarded({ action: 'index.licence.write', permission: 'index.licence.write', schema: Licence, form, resource: `tenant:${String(form.get('tenantId') ?? '')}` }, async ({ session, input }) => {
    if (input.endsOn <= input.startsOn) throw new Refused('invalid_params', 'the licence must end after it starts')
    const id = await asIndex(session.userId, async (tx) => {
      const r = await rows<{ id: string }>(
        tx,
        raw`insert into index.licence (tenant_id, kind, price_amount, currency, period, per_contract_amount, seats, starts_on, ends_on, active)
            select ${input.tenantId}::uuid, t.kind, t.price_amount, t.currency, t.period, t.per_contract_amount,
                   nullif(${input.seats ?? ''}, '')::int, ${input.startsOn}::date, ${input.endsOn}::date, true
              from index.licence t where t.tenant_id is null and t.kind = ${input.kind}::index.licence_tier
             limit 1
            returning id::text`,
      )
      if (!r[0]) throw new Refused('not_found', `no ${input.kind} tier row`)
      return r[0].id
    }, session.role)
    return ok('licence_granted', id)
  })
}

const Cessation = z.object({ idempotencyKey: Key, policy: z.string().trim().min(20).max(50000) })

/** 04 §8.4 P13: "published before the first print, naming the fallback for every listed
 *  contract". Each publication is a new versioned document. */
export async function publishCessationPolicyAction(_prev: IndexActionState, form: FormData): Promise<IndexActionState> {
  return guarded({ action: 'index.cessation.publish', permission: 'index.cessation.decide', schema: Cessation, form, resource: 'cessation_policy' }, async ({ session, input }) => {
    const doc = await asIndex(session.userId, (tx) => storeIndexDocument(tx, { kind: 'index.cessation_policy', body: input.policy, uploadedBy: session.userId }), session.role)
    return ok('cessation_published', doc.id)
  })
}

const Fallback = z.object({ idempotencyKey: Key, seriesId: z.uuid(), fallback: z.string().trim().min(3).max(500) })

export async function setCessationFallbackAction(_prev: IndexActionState, form: FormData): Promise<IndexActionState> {
  return guarded({ action: 'index.cessation.fallback', permission: 'index.cessation.decide', schema: Fallback, form, resource: `series:${String(form.get('seriesId') ?? '')}` }, async ({ session, input }) => {
    const done = await asIndex(session.userId, (tx) =>
      rows<{ id: string }>(tx, raw`update index.series set cessation_fallback = ${input.fallback} where id = ${input.seriesId}::uuid returning id::text`), session.role)
    if (!done[0]) throw new Refused('not_found')
    return ok('fallback_set')
  })
}
