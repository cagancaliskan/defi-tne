'use server'
/* Desk › Deals › Seller leads and Buyer leads (was `/desk/leads/{sellers,buyers}`) — note, open
   deal, mark introduced (P5B-desk.md item 3). W6-R: every target is Deals, and a redirect opens the
   record's sheet (the deal over Deals, the listing's transfer over Transfers at its match step). */
import { redirect } from '@/i18n/navigation'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { routes, withQuery } from '@/lib/routes'
import { asDesk, raw, rows } from '@/lib/queries/desk/sql'
import { guarded, ok, type Handler } from './guard'
import type { DeskActionState } from '@/components/desk/action-state'

const NoteInput = z.object({ leadId: z.uuid(), note: z.string().min(1).max(2000), idempotencyKey: z.string().min(8) })

const noteHandler: Handler<z.output<typeof NoteInput>, DeskActionState> = async ({ session, input, audit }) => {
  await asDesk(session, (tx) => tx.execute(raw`update desk.lead set note = ${input.note} where id = ${input.leadId}::uuid`))
  await audit('desk.lead.note_added', `lead:${input.leadId}`)
  revalidatePath(routes.desk.deals)
  return ok('saved')
}

export async function addLeadNoteAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded({ action: 'desk.lead.note_added', permission: 'desk.lead.write', schema: NoteInput, form }, noteHandler)
}

const OpenDealInput = z.object({ leadId: z.uuid(), idempotencyKey: z.string().min(8) })

const openDealHandler: Handler<z.output<typeof OpenDealInput>, DeskActionState> = async ({ session, input, audit }) => {
  const dealId = await asDesk(session, async (tx) => {
    const lead = (await rows<{ tenant_id: string; commitment_id: string | null; projected_stranding_usd: string | null }>(
      tx, raw`select tenant_id, commitment_id, projected_stranding_usd from desk.lead where id = ${input.leadId}::uuid`,
    ))[0]
    if (!lead) throw new Error('lead not found')
    const inserted = await rows<{ id: string }>(
      tx,
      raw`insert into desk.deal (tenant_id, lead_id, commitment_id, owner_user_id, projected_stranding_usd)
            values (${lead.tenant_id}::uuid, ${input.leadId}::uuid, ${lead.commitment_id}::uuid, ${session.userId}::uuid, ${lead.projected_stranding_usd})
            returning id::text`,
    )
    await tx.execute(raw`update desk.lead set status = 'converted' where id = ${input.leadId}::uuid`)
    return inserted[0].id
  })
  await audit('desk.deal.opened_from_lead', `deal:${dealId}`, { leadId: input.leadId })
  revalidatePath(routes.desk.deals)
  return ok('opened', dealId)
}

/* THE REDIRECT CANNOT LIVE INSIDE THE HANDLER (21 Sep 2026).

   `redirect()` works by THROWING a NEXT_REDIRECT error. Inside the handler that throw is
   caught by `guarded()`'s own catch and turned into a refusal, so the deal was inserted, the
   lead was flipped to 'converted', the audit row was written — and the desk seat was shown
   "The action failed" and stayed on the leads board. Pressing it again did nothing visible
   either, because the idempotency key replayed the stored refusal.

   Hoisted out, the shape lib/actions/auth/sign-out.ts already uses: the handler returns
   `ok`, and the redirect happens after `guarded()` has settled. */
export async function openDealFromLeadAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  const state = await guarded({ action: 'desk.deal.opened_from_lead', permission: 'desk.deal.write', schema: OpenDealInput, form }, openDealHandler)
  // `ok('opened', dealId)` carries the id in `ref` — no module-level state, which two desk
  // seats submitting at once would share.
  if (state.status === 'ok' && state.ref) {
    redirect({ href: routes.desk.deal(state.ref), locale: form.get('locale') === 'tr' ? 'tr' : 'en' })
  }
  return state
}

const IntroduceInput = z.object({ leadId: z.uuid(), listingId: z.uuid(), idempotencyKey: z.string().min(8) })

const introduceHandler: Handler<z.output<typeof IntroduceInput>, DeskActionState> = async ({ session, input, audit }) => {
  await asDesk(session, (tx) => tx.execute(raw`update desk.lead set status = 'contacted' where id = ${input.leadId}::uuid`))
  await audit('desk.lead.introduced_to_matching', `lead:${input.leadId}`, { listingId: input.listingId })
  revalidatePath(routes.desk.deals)
  // Same as above: the redirect is hoisted, and the listing id rides back in `ref`.
  return ok('introduced', input.listingId)
}

export async function introduceLeadToMatchingAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  const state = await guarded({ action: 'desk.lead.introduced_to_matching', permission: 'desk.lead.write', schema: IntroduceInput, form }, introduceHandler)
  if (state.status === 'ok' && state.ref) {
    redirect({ href: withQuery(routes.desk.transfer(state.ref), { step: 'match' }), locale: form.get('locale') === 'tr' ? 'tr' : 'en' })
  }
  return state
}
