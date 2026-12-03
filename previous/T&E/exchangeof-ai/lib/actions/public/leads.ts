/* /contact → a `core.lead` row (Round 3 · Stage 6, lane B; plan Part 5a; founder, 10 Oct 2026).

   ONE SIGNED-OUT DOOR FOR A PERSON NOT READY FOR AN ACCOUNT. "Contact us", "Join the waitlist"
   (`kind='waitlist'`, from `/contact?about=waitlist`) and an AI provider's enrolment (the
   `provider` interest — the founder's answer of 10 Oct: providers join through this same form, and
   the desk follows up). Sign-up is the other door, and it always makes an account
   (lib/actions/auth/sign-up.ts); this one makes nothing but a message the desk reads in Desk ›
   Deals › Enquiries (lib/queries/desk/enquiries.ts).

   NO CAPTCHA (CLAUDE.md rule 8) — the same three guards as sign-up, in this order:
     1. PER NETWORK. `takeToken('public.lead:'+network, 10, 60)` on the client's /24 (/48) from
        lib/auth/client-ip.ts — never the raw address. Past it: `lead_limited` (AUTH_REFUSALS; its
        sentence `auth.refusals.lead_limited`), one sentence.
     2. THE HONEYPOT. The form draws a `website` field no person sees or fills; a filled one is a
        script. It gets the very same `ok('received')`, an audit row saying `honeypot`, and
        nothing else — no row, no mail.
     3. PER ADDRESS. `takeToken('public.lead.email:'+emailKey(email), 3, 1440)`: three messages a
        day from one address. Past it the answer is the same `ok('received')` and nothing is
        written or sent — a stranger cannot fill somebody's inbox with our receipts.
   And the idempotency key every mutating action carries (`guardedPublic`).

   THE SAME ANSWER WHETHER OR NOT THE ADDRESS IS KNOWN ANYWHERE. Nothing here reads auth."user",
   core.waitlist_entry or any organisation: an applicant, a customer, staff or a stranger all get
   `ok('received')`, one row and one receipt.

   THE RECEIPT HAS NO LINK. `lead.received` says we have the message and that a person reads every
   one — nothing to click, so a forged sender learns nothing and the mail opens nothing. Its key is
   `lead_received:<emailKey>:<UTC day>`: one receipt per address per day, however many messages.

   Written as `app_staff` through `asStaff(null, …)`, the way sign-up writes core.waitlist_entry
   (0914: the row is born unhandled and uninvited). */
'use server'

import { headers } from 'next/headers'
import { z } from 'zod'

import { ok, type ActionState } from '@/components/auth/action-state'
import { emailAddress, entityName, personName } from '@/domain/identity/names'
import { Refused, guardedPublic } from '@/lib/actions/auth/guard'
import { clientIp, coarsenIp } from '@/lib/auth/client-ip'
import { clock } from '@/lib/clock'
import { asStaff, raw, rows } from '@/lib/queries/auth/sql'
import { enqueueOutbox } from '@/lib/queries/auth/outbox'
import { emailKey, takeToken } from '@/lib/queries/auth/rate-limit'
import enAuth from '@/messages/en/auth.json'
import trAuth from '@/messages/tr/auth.json'


/** The two buckets. [EST] Plan Part 5a names both numbers: ten messages an hour from one network,
 *  three a day from one address. Not a figure anyone reads — the refusal carries no number. */
const LEAD_NETWORK_LIMIT = 10
const LEAD_NETWORK_WINDOW_MINUTES = 60
const LEAD_EMAIL_LIMIT = 3
const LEAD_EMAIL_WINDOW_MINUTES = 1440

const LEAD_INTERESTS = ['buy', 'sell', 'both', 'provider', 'question'] as const
type LeadKind = 'waitlist' | 'contact'

/** A field the form renders but the sender left empty is ABSENT, not the empty string. */
const blank = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v)

const LeadInput = z
  .object({
    kind: z.preprocess(blank, z.enum(['waitlist', 'contact']).default('contact')),
    name: personName,
    email: emailAddress,
    company: z.preprocess(blank, entityName.optional()),
    interest: z.enum(LEAD_INTERESTS),
    message: z.preprocess(blank, z.string().trim().max(2000).optional()),
    // The honeypot: drawn off screen, never filled by a person. Any value is accepted here so a
    // script meets the same answer as a person — it is judged in the handler, not by zod.
    website: z.preprocess(blank, z.string().max(2000).optional()),
    locale: z.enum(['en', 'tr']).default('en'),
    idempotencyKey: z.string().min(8),
  })
  .superRefine((v, ctx) => {
    if (v.interest === 'question' && !v.message) ctx.addIssue({ code: 'custom', path: ['message'], message: 'required' })
  })

/** The receipt's `{kind}`, in the sender's own words — never the bare code. */
const KIND_WORDS: Record<'en' | 'tr', Record<LeadKind, string>> = {
  en: enAuth.contact.receiptKind,
  tr: trAuth.contact.receiptKind,
}

export async function submitLeadAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guardedPublic({ action: 'public.lead.submit', schema: LeadInput, form }, async ({ input, audit }) => {
    const network = coarsenIp(clientIp(await headers())) ?? 'unknown'
    const byNetwork = await takeToken(`public.lead:${network}`, LEAD_NETWORK_LIMIT, LEAD_NETWORK_WINDOW_MINUTES)
    if (!byNetwork.allowed) throw new Refused('lead_limited')

    // A script filled the field no person sees: the same answer, one row saying so, nothing else.
    if (input.website !== undefined) {
      await audit('public.lead.submit', undefined, { outcome: 'honeypot', kind: input.kind })
      return ok('received')
    }

    const key = emailKey(input.email)
    const byEmail = await takeToken(`public.lead.email:${key}`, LEAD_EMAIL_LIMIT, LEAD_EMAIL_WINDOW_MINUTES)
    if (!byEmail.allowed) {
      await audit('public.lead.submit', undefined, { outcome: 'email_limited', kind: input.kind })
      return ok('received')
    }

    const inserted = await asStaff(null, (tx) =>
      rows<{ id: string }>(
        tx,
        raw`insert into core.lead (kind, name, email, company, interest, message, locale)
            values (${input.kind}, ${input.name}, ${input.email}, ${input.company ?? null}, ${input.interest},
                    ${input.message ?? null}, ${input.locale})
            returning id::text`,
      ),
    )
    const leadId = inserted[0]?.id ?? null

    await enqueueOutbox({
      to: input.email,
      template: 'lead.received', // adapters/mock/templates.ts catalogue id
      locale: input.locale,
      vars: { name: input.name, kind: KIND_WORDS[input.locale][input.kind] },
      idempotencyKey: `lead_received:${key}:${clock().iso().slice(0, 10)}`,
    })

    await audit('public.lead.submit', leadId ? `lead:${leadId}` : undefined, { outcome: 'received', kind: input.kind, interest: input.interest })
    return ok('received')
  })
}
