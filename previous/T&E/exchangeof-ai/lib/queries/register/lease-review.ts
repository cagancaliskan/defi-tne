/* WHO SIGNS OFF THE ACCOUNTING CHECKS (DECISIONS-SPEC D14, J17, J35; W2-L6).

   A lease verdict stays a draft, out of the disclosure export, until a person reviews it
   (Invariant 18). A `finance` seat reviews. An OWNER reviews too (`register.lease.review` in
   PERMS.owner, C0) — but only when the company has no active finance seat: a team keeps the
   separation between the people who run the account and the people who sign its accounts off,
   while a one-person company is not left with a draft nobody may sign.

   `financeReviewersOf(tenantId)` answers the one question both halves ask — the names of the
   organisation's active finance seats:
     · lib/actions/register/lease.ts refuses an owner `finance_reviews` ("{names} review
       accounting checks for {org}.") when the list is not empty — the rule itself;
     · /register/lease draws Review for an owner only when it is empty.

   STAFF-SHAPED, THE TENANT FILTER FIRST, NAMES ONLY — the `authorityHoldersOf` shape
   (lib/queries/auth/authority.ts): a customer session cannot read its colleagues' user rows, so
   this reads auth.member × auth."user" as app_staff with the organisation as the first predicate,
   and returns names, never an email or a role. A caller passes its own session's organisation.

   It THROWS when it cannot read: the action must not wave an owner through on a failed read, and
   the page catches and draws no Review (fail closed on both). */
import { asStaff, raw, rows } from '@/lib/queries/auth/sql'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The names of the organisation's finance seats whose person is active, by name. */
export async function financeReviewersOf(tenantId: string): Promise<string[]> {
  if (!UUID.test(tenantId)) return []
  const found = await asStaff(null, (tx) =>
    rows<{ name: string | null }>(
      tx,
      raw`select u.name
            from auth.member m
            join auth."user" u on u.id = m.user_id
           where m.organization_id = ${tenantId}::uuid
             and m.role = 'finance'
             and u.status = 'active'
           order by u.name nulls last, u.id`,
    ),
  )
  // Every seat counts, named or not: a nameless finance seat still reviews (the sentence reads a dash).
  return found.map((r) => (r.name && r.name.trim() !== '' ? r.name : '—'))
}

/** May this seat sign off accounting checks now? A seat without the verb never; an owner only
 *  while `reviewers` (the active finance seats) is empty; every other holder always. Pure: the
 *  action and the page ask the same thing. */
export function mayReviewLease(role: string | null, holdsVerb: boolean, reviewers: readonly string[]): boolean {
  if (!holdsVerb) return false
  if (role === 'owner') return reviewers.length === 0
  return true
}
