/* THE FIRST PERSON ACTS (DECISIONS-SPEC D7; W2-L1 commit 2; 0105; ADR-0003 #9 amended, ADR-0013).

   At waitlist approval the only member of a new customer account receives `sign` and `buy`, on
   their own sign-up declaration ("I can act for this company"; implicit for a personal account).
   Nobody has to be appointed, and nothing trades before T1/T2 check this same person (J41).

   A service, not a "use server" module: the approval action (lib/actions/auth/waitlist.ts, W2-L7)
   calls it INSIDE its own transaction, after it has created the tenant, seated the member as its
   owner, and stamped the waitlist entry `approved_at = ops.now()` and `created_org_id` — the
   database accepts a `sole_member` row only there: for a personal account as for a company whose
   entry declared `acts_for_company_declared_at`, the entry that created the account must have
   been approved in THIS transaction (0106, SECURITY-R2 SEC2-045: the entry's row was written by
   the transaction inserting the grant, and its `approved_at` is the business clock now — the
   clock alone was not enough, because a frozen clock reads the same in a later transaction). And
   only for the account's one member, an owner, and only once per account, ever. The CALLER writes
   the audit rows — one `auth.member.grant_authority { basis: 'sole_member', declaredAt }` per
   grant, on the new tenant's chain — because it holds the declaration and the chain.

   Two rows, `sign` then `buy`, `granted_by = user_id`. The ids come back in that order. */
import type { AuthorityGrant } from '@/lib/auth/roles'
import { AUTHORITY_GRANTS } from '@/lib/auth/roles'
import { raw, rows, type Tx } from '@/lib/queries/auth/sql'

export type SoleMemberGrants = { grantIds: string[]; grants: { id: string; authority: AuthorityGrant }[] }

export async function grantSoleMember(tx: Tx, a: { tenantId: string; userId: string }): Promise<SoleMemberGrants> {
  const grants: { id: string; authority: AuthorityGrant }[] = []
  for (const authority of AUTHORITY_GRANTS) {
    const r = await rows<{ id: string }>(
      tx,
      raw`insert into core.member_grant (tenant_id, user_id, authority, granted_by, basis)
          values (${a.tenantId}::uuid, ${a.userId}::uuid, ${authority}, ${a.userId}::uuid, 'sole_member')
          returning id::text as id`,
    )
    if (!r[0]) throw new Error(`grantSoleMember: no row came back for ${authority}`)
    grants.push({ id: r[0].id, authority })
  }
  return { grantIds: grants.map((g) => g.id), grants }
}
