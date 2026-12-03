'use server'
/* `/desk/pipeline` — attest / consent-precheck / reject, through P5-E's transition service
   (P5B-desk.md build item 5; `lib/actions/lifecycle/transition.ts` is the sole writer of
   `market.listing.state`). The desk asserts its own permission first; `transition()`
   enforces the lifecycle guards and writes the audit row itself. */
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { transitionListing } from '@/lib/actions/lifecycle/transition'
import { repollAttestationAsBroker } from '@/lib/actions/transfers/attestation'
import { log } from '@/lib/log'
import { routes } from '@/lib/routes'
import { raw, rows } from '@/lib/queries/desk/sql'
import { guarded, ok, refused, type Handler } from './guard'
import type { DeskActionState } from '@/components/desk/action-state'

async function listingTenantId(id: string): Promise<string | null> {
  const { asDeskJob } = await import('@/lib/queries/desk/sql')
  const r = await asDeskJob((tx) => rows<{ tenant_id: string }>(tx, raw`select tenant_id from market.listing where id = ${id}::uuid`))
  return r[0]?.tenant_id ?? null
}

const AttestInput = z.object({ listingId: z.uuid(), idempotencyKey: z.string().min(8) })

const attestHandler: Handler<z.output<typeof AttestInput>, DeskActionState> = async ({ session, input, audit }) => {
  const tenantId = await listingTenantId(input.listingId)
  /* g_attested asks for a provider poll of 24 hours or less, and an offer held for the desk
     (Round 3 · Stage 4: a weak poll and no probe receipt) may wait longer than that. The
     transition service re-polls only on entering `listed`, so the desk polls here first, in
     the broker's own transaction, before the move locks the row. A poll that cannot run
     leaves the old row; the guard then refuses on staleness — never a silent pass. */
  await repollAttestationAsBroker('listing', input.listingId).catch((e: unknown) => {
    log.warn('desk.pipeline.attest_repoll_failed', { listingId: input.listingId, error: e })
  })
  const result = await transitionListing(
    input.listingId, 'attested',
    { tenantId, userId: session.userId, orgType: 'te_staff', role: session.role, idempotencyKey: input.idempotencyKey, ip: session.ip },
  )
  if (!result.ok) return refused(result.reasonCode, undefined, result.detail)
  await audit('desk.pipeline.attested', `listing:${input.listingId}`)
  revalidatePath(routes.desk.transfers)
  return ok('attested')
}
export async function attestListingAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded({ action: 'desk.pipeline.attested', permission: 'desk.listing.attest', schema: AttestInput, form }, attestHandler)
}

const PrecheckInput = z.object({ listingId: z.uuid(), idempotencyKey: z.string().min(8) })

const precheckHandler: Handler<z.output<typeof PrecheckInput>, DeskActionState> = async ({ session, input, audit }) => {
  const tenantId = await listingTenantId(input.listingId)
  const result = await transitionListing(
    input.listingId, 'consent_precheck',
    { tenantId, userId: session.userId, orgType: 'te_staff', role: session.role, idempotencyKey: input.idempotencyKey, ip: session.ip },
  )
  if (!result.ok) return refused(result.reasonCode, undefined, result.detail)
  await audit('desk.pipeline.consent_prechecked', `listing:${input.listingId}`)
  revalidatePath(routes.desk.transfers)
  return ok('prechecked')
}
export async function precheckListingAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded({ action: 'desk.pipeline.consent_prechecked', permission: 'desk.listing.precheck', schema: PrecheckInput, form }, precheckHandler)
}

const RejectInput = z.object({ listingId: z.uuid(), reason: z.string().min(1).max(500), idempotencyKey: z.string().min(8) })

const rejectHandler: Handler<z.output<typeof RejectInput>, DeskActionState> = async ({ session, input, audit }) => {
  const tenantId = await listingTenantId(input.listingId)
  const result = await transitionListing(
    input.listingId, 'rejected',
    { tenantId, userId: session.userId, orgType: 'te_staff', role: session.role, idempotencyKey: input.idempotencyKey, ip: session.ip },
    { reason: input.reason },
  )
  if (!result.ok) return refused(result.reasonCode, undefined, result.detail)
  await audit('desk.pipeline.rejected', `listing:${input.listingId}`, { reason: input.reason })
  revalidatePath(routes.desk.transfers)
  return ok('rejected')
}
export async function rejectListingAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded({ action: 'desk.pipeline.rejected', permission: 'desk.listing.reject', schema: RejectInput, form }, rejectHandler)
}
