/* Who can approve a two-person request (Wave 5, W5-L3, 26 Sep 2026; w5-staff-lists.md §3.4, §4.2).

   A requester, or a revenue owner the rule excludes, is not shown a button on a two-person check:
   they read one sentence naming the people who can approve it — "You asked for this. İpek Doğan
   or Leyla Kurtuluş can approve it." (components/staff/four-eyes-review.tsx). This is where those
   names come from:

     · the people of THIS staff organisation (the reader's own — a te_staff seat never reads
       another organisation's roster through here),
     · active, in a role that holds the approving verb (`PERMS`, lib/auth/roles.ts — staff seats
       hold no grants, so the role is the whole answer),
     · never the requester (`except`), and never a person carrying the revenue-owner tag of the
       kind's line (`revenueOwnerTag`, lib/auth/access.ts — the approve action refuses them too).

   Names only, at most ten, by name. Registered in lib/queries/staff-reads.ts
   (`compliance.case.read`, `compliance.halts.read`): the case readers and the halts page's seats. */
import type { FourEyesKind } from '@/domain/enums'
import { revenueOwnerTag } from '@/lib/auth/access'
import { hasPermission, ROLES_BY_ORG_TYPE, type Permission, type Role } from '@/lib/auth/roles'
import type { AppSession } from '@/lib/auth/session'
import { needOf } from '@/lib/queries/staff-reads'
import { raw, readAsCompliance, rows } from './sql'

/** At most this many names in the sentence. */
const MAX_NAMES = 10

/** The staff roles whose verbs include `permission`. */
export function rolesHolding(permission: Permission): Role[] {
  return (ROLES_BY_ORG_TYPE.te_staff as readonly Role[]).filter((r) => hasPermission(r, permission))
}

/** The names of the people here who may approve a request of `kind` needing `permission`, the
 *  person `except` (the requester) left out. [] when nobody else holds the verb. */
export async function approversFor(session: AppSession, permission: Permission, kind: FourEyesKind | null, except: string | null): Promise<string[]> {
  // The belt first, whatever is asked: a seat without the read's verbs is refused before any
  // transaction, never answered with an empty list (tests/actions/compliance/read-belt.test.ts).
  const roles = rolesHolding(permission)
  // One text parameter each, split in SQL (the halts.ts pattern: a JS array is not an array here).
  const roleList = roles.join(',')
  const tag = kind ? revenueOwnerTag(kind) : ''
  const found = await readAsCompliance(session, needOf('compliance/approvers.approversFor'), (tx) =>
    roles.length === 0 || !session.organizationId
      ? Promise.resolve([] as { name: string | null }[])
      : rows<{ name: string | null }>(
          tx,
          raw`select u.name
                from auth.member m
                join auth."user" u on u.id = m.user_id
               where m.organization_id = ${session.organizationId}::uuid
                 and m.role = any(string_to_array(${roleList}::text, ','))
                 and u.status = 'active'
                 and (${except ?? ''}::text = '' or u.id::text <> ${except ?? ''}::text)
                 and not exists (select 1 from core.staff_tag s where s.user_id = u.id and s.tag = ${tag})
               order by u.name nulls last
               limit ${MAX_NAMES}`,
        ),
  )
  const names = found.map((r) => (r.name ?? '').trim()).filter((n) => n !== '')
  return [...new Set(names)]
}
