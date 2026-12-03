'use server'
/* Desk › Deals › Enquiries — the two things the desk does with a /contact message (Round 3 ·
   Stage 6, lane B; plan Part 5a). Permission `desk.lead.write` (desk, desk_lead).

   · INVITE TO APPLY — one mail, `lead.invite`, with the plain sign-up page in it. Not the
     invitation flow: an invitation needs an organisation to invite into, and a /contact sender has
     none — they request access like anyone else, and that request is reviewed like any other. The
     link opens nothing by itself, so there is no secret to keep out of the outbox. Sets
     `invited_at` / `invited_by`. Once per message (the mail's key is the message's own).
   · MARK HANDLED — with an optional note, the end of the message's road on the desk. Sets
     `handled_at` / `handled_by`; a handled message is neither invited nor handled again.

   Both write AS THE PERSON OF THE SESSION (`asDesk`): 0914's update policy refuses a row whose
   handling names anybody else. A message that is not there — or is already handled — is
   `not_found`, one sentence, never an empty success. Audit: `desk.enquiry.invited` /
   `desk.enquiry.handled`, resource `lead:<id>`. */
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import type { DeskActionState } from '@/components/desk/action-state'
import { appUrl } from '@/lib/auth/server'
import { enqueueOutbox } from '@/lib/queries/auth/outbox'
import { asDesk, raw, rows } from '@/lib/queries/desk/sql'
import { routes } from '@/lib/routes'
import { failed, guarded, ok, type Handler } from './guard'

const InviteInput = z.object({ leadId: z.uuid(), idempotencyKey: z.string().min(8) })

const inviteHandler: Handler<z.output<typeof InviteInput>, DeskActionState> = async ({ session, input, audit }) => {
  const lead = await asDesk(session, (tx) =>
    rows<{ name: string; email: string; locale: string }>(
      tx,
      raw`update core.lead set invited_at = ops.now(), invited_by = ${session.userId}::uuid
           where id = ${input.leadId}::uuid and handled_at is null
       returning name, email, locale`,
    ),
  )
  const to = lead[0]
  if (!to) return failed('not_found')
  const locale = to.locale === 'tr' ? 'tr' : 'en'
  await enqueueOutbox({
    to: to.email,
    template: 'lead.invite', // adapters/mock/templates.ts catalogue id
    locale,
    vars: { name: to.name, signupUrl: `${appUrl()}/${locale}${routes.auth.signup}` },
    idempotencyKey: `lead_invite:${input.leadId}`,
  })
  await audit('desk.enquiry.invited', `lead:${input.leadId}`)
  revalidatePath(routes.desk.deals)
  return ok('invited')
}

export async function inviteEnquiryAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded({ action: 'desk.enquiry.invited', permission: 'desk.lead.write', schema: InviteInput, form }, inviteHandler)
}

const blank = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v)

const HandledInput = z.object({
  leadId: z.uuid(),
  note: z.preprocess(blank, z.string().trim().max(2000).optional()),
  idempotencyKey: z.string().min(8),
})

const handledHandler: Handler<z.output<typeof HandledInput>, DeskActionState> = async ({ session, input, audit }) => {
  const done = await asDesk(session, (tx) =>
    rows<{ id: string }>(
      tx,
      raw`update core.lead set handled_at = ops.now(), handled_by = ${session.userId}::uuid,
                               note = coalesce(${input.note ?? null}, note)
           where id = ${input.leadId}::uuid and handled_at is null
       returning id::text`,
    ),
  )
  if (!done[0]) return failed('not_found')
  await audit('desk.enquiry.handled', `lead:${input.leadId}`, { withNote: input.note !== undefined })
  revalidatePath(routes.desk.deals)
  return ok('handled')
}

export async function markEnquiryHandledAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded({ action: 'desk.enquiry.handled', permission: 'desk.lead.write', schema: HandledInput, form }, handledHandler)
}
