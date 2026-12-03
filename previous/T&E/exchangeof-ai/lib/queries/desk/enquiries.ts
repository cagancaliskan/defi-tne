/* Desk › Deals › Enquiries — the /contact messages (Round 3 · Stage 6, lane B; plan Part 5a).

   `core.lead` (0914): what a person with no account sent from /contact — "Join the waitlist", a
   question, or an AI provider's enrolment. Read as staff (`readAsDesk`, the verbs in
   lib/queries/staff-reads.ts); the regulator reads the table too, nobody else. Written by the
   signed-out action (lib/actions/public/leads.ts) and handled by lib/actions/desk/enquiries.ts.

   ORDER. The ones nobody has handled first, newest first within each; a handled one keeps its
   place by when it arrived. STATUS is derived, never stored: handled once `handled_at` is set,
   invited once `invited_at` is set, new otherwise. */
import { raw, readAsDesk, rows, toIso } from './sql'
import type { AppSession } from '@/lib/auth/session'
import { needOf } from '@/lib/queries/staff-reads'

export type EnquiryStatus = 'new' | 'invited' | 'handled'
export type EnquiryInterest = 'buy' | 'sell' | 'both' | 'provider' | 'question'

export interface EnquiryRow {
  id: string
  kind: 'waitlist' | 'contact'
  name: string
  email: string
  company: string | null
  interest: EnquiryInterest
  message: string | null
  locale: 'en' | 'tr'
  createdAt: string
  invitedAt: string | null
  invitedByName: string | null
  handledAt: string | null
  handledByName: string | null
  note: string | null
  status: EnquiryStatus
}

type Raw = {
  id: string; kind: string; name: string; email: string; company: string | null; interest: string; message: string | null
  locale: string; created_at: unknown; invited_at: unknown; invited_by_name: string | null; handled_at: unknown
  handled_by_name: string | null; note: string | null
}

/** Pure: the derived status. */
export function enquiryStatus(r: { handledAt: string | null; invitedAt: string | null }): EnquiryStatus {
  return r.handledAt ? 'handled' : r.invitedAt ? 'invited' : 'new'
}

function shape(x: Raw): EnquiryRow {
  const invitedAt = toIso(x.invited_at as never)
  const handledAt = toIso(x.handled_at as never)
  return {
    id: x.id,
    kind: x.kind === 'waitlist' ? 'waitlist' : 'contact',
    name: x.name,
    email: x.email,
    company: x.company,
    interest: x.interest as EnquiryInterest,
    message: x.message,
    locale: x.locale === 'tr' ? 'tr' : 'en',
    createdAt: toIso(x.created_at as never) ?? '',
    invitedAt,
    invitedByName: x.invited_by_name,
    handledAt,
    handledByName: x.handled_by_name,
    note: x.note,
    status: enquiryStatus({ handledAt, invitedAt }),
  }
}

const SELECT = raw`
  select l.id::text, l.kind, l.name, l.email, l.company, l.interest, l.message, l.locale, l.created_at,
         l.invited_at, iu.name as invited_by_name, l.handled_at, hu.name as handled_by_name, l.note
    from core.lead l
    left join auth."user" iu on iu.id = l.invited_by
    left join auth."user" hu on hu.id = l.handled_by`

/** Every enquiry, in the table's order. */
export async function enquiryList(session: AppSession): Promise<EnquiryRow[]> {
  return readAsDesk(session, needOf('desk/enquiries.enquiryList'), (tx) =>
    rows<Raw>(tx, raw`${SELECT} order by (l.handled_at is not null), l.created_at desc, l.id`).then((r) => r.map(shape)),
  )
}

/** One enquiry by id, or null (a malformed id reads nothing). */
export async function enquiryById(session: AppSession, id: string): Promise<EnquiryRow | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null
  const found = await readAsDesk(session, needOf('desk/enquiries.enquiryById'), (tx) => rows<Raw>(tx, raw`${SELECT} where l.id = ${id}::uuid`))
  return found[0] ? shape(found[0]) : null
}
