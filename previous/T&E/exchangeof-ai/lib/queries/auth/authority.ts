/* WHO CAN SELL AND BUY FOR AN ORGANISATION (W2 C0; BUILD-SPEC R4, R22).

   One read, for every "who does this" sentence: the Market's `whoActs` line, Home's `people`
   row, Sell's `onlySigners`, Buy's `onlyNames`, the buyer-confirmation setting's confirmers.
   Names only — never an email, a role or a user's other seats — because each of those
   sentences names people and nothing else (answer 5: no unnecessary data).

   `sign` holds everyone who can sign for the organisation, `buy` everyone who can buy for it:
   the officer seats (`signing_officer`, `buyer_officer`) and the owners holding a live grant —
   one SQL answer, `core.v_member_authority` (0101, W2-L1) — whose person is not suspended.
   C0 read the officer seats alone; the signature did not move when the grants arrived.

   STAFF-SHAPED, THE TENANT FILTER FIRST. `auth.member` × `auth.user` are the bootstrap tables
   `app_staff` reads (lib/queries/auth/sql.ts); a customer session cannot read its colleagues'
   user rows. So this runs `asStaff`, and the organisation is the first predicate of the
   statement — a caller passes its own session's tenant id, never one from input. */
import type { AuthorityGrant, GrantBasis } from '@/lib/auth/roles'
import { asStaff, raw, readBootstrap, rows } from './sql'

export type AuthorityHolder = { userId: string; name: string }
export type AuthorityHolders = { sign: AuthorityHolder[]; buy: AuthorityHolder[] }

/* CONFIRMED ONLY (SECURITY-R2 SEC2-006; 0106). A person who can sign or buy is CONFIRMED when
   compliance has seen them: every live authority they hold dates from before the organisation's
   latest cleared T1+ (or `authority_change`) check, and the latest `authority_change` review that
   named them is cleared — `core.authority_confirmed(tenant, user)`, the one SQL answer. An owner
   who grants `sign` to a second mailbox of their own after T1, or appoints an officer, opens that
   review (0106) and the new holder is unconfirmed until it clears. `{ confirmedOnly: true }` is
   what the terms check's colleague list asks (L3: `colleagueVerifiers`, verify); every other
   sentence — "who acts", the Market line, Home — keeps everyone. */
export async function authorityHoldersOf(tenantId: string, opts: { confirmedOnly?: boolean } = {}): Promise<AuthorityHolders> {
  const confirmed = opts.confirmedOnly === true ? raw`and core.authority_confirmed(v.tenant_id, v.user_id)` : raw``
  const found = await readBootstrap('core.v_member_authority holders', () =>
    asStaff(null, (tx) =>
      rows<{ user_id: string; name: string; authority: string }>(
        tx,
        raw`select v.user_id::text as user_id, u.name, v.authority
              from core.v_member_authority v
              join auth."user" u on u.id = v.user_id
             where v.tenant_id = ${tenantId}::uuid
               and u.status = 'active'
               ${confirmed}
             order by u.name nulls last, v.since, v.user_id`,
      ),
    ),
  )
  const out: AuthorityHolders = { sign: [], buy: [] }
  for (const r of found ?? []) {
    const list = r.authority === 'sign' ? out.sign : r.authority === 'buy' ? out.buy : null
    if (list && !list.some((h) => h.userId === r.user_id)) list.push({ userId: r.user_id, name: r.name })
  }
  return out
}

/* WHO HOLDS A GRANT, AND ON WHAT BASIS — for the compliance KYB file (J41; W2-L7 reads it).

   At a T1-or-higher clear of a customer company with any live grant, compliance confirms that the
   signing-authority evidence names every grant holder (`authorityConfirmed`), unless each was
   registry-matched at admission. This is the list it confirms against: the owners holding a live
   `sign` or `buy` grant, their name and the basis (`sole_member` — their own sign-up declaration;
   `owner` — given by an owner). Names and basis only — no email, no role, no other seat. Officer
   seats are not here; the KYB decision reads grants AND officer seats through `grantHoldersIn`
   (lib/queries/compliance/kyb.ts, SECURITY-R2 SEC2-002). Staff-shaped like `authorityHoldersOf`,
   the organisation the first predicate; a compliance page passes the tenant it is deciding. */
export type GrantHolder = { userId: string; name: string; authorities: AuthorityGrant[]; basis: GrantBasis }

export async function grantHoldersOf(tenantId: string): Promise<GrantHolder[]> {
  const found = await readBootstrap('core.v_member_authority grant holders', () =>
    asStaff(null, (tx) =>
      rows<{ user_id: string; name: string; authority: string; basis: string | null }>(
        tx,
        raw`select v.user_id::text as user_id, u.name, v.authority, v.basis
              from core.v_member_authority v
              join auth."user" u on u.id = v.user_id
             where v.tenant_id = ${tenantId}::uuid
               and v.via = 'grant'
             order by u.name nulls last, v.user_id, v.authority`,
      ),
    ),
  )
  const out: GrantHolder[] = []
  for (const r of found ?? []) {
    if (r.authority !== 'sign' && r.authority !== 'buy') continue
    const basis: GrantBasis = r.basis === 'sole_member' ? 'sole_member' : 'owner'
    const held = out.find((h) => h.userId === r.user_id)
    if (held) {
      held.authorities.push(r.authority)
      // One person's grants read as the weaker claim when their bases differ: a grant an owner gave.
      if (basis === 'owner') held.basis = 'owner'
    } else {
      out.push({ userId: r.user_id, name: r.name, authorities: [r.authority], basis })
    }
  }
  return out
}
