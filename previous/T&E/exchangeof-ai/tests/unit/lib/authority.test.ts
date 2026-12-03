/* `permits` — the static matrix plus a customer owner's grants (W2 C0; ADR-0003 #9, BUILD-SPEC
   §3.0). The truth table the whole of Wave 2 leans on:
     · an owner without grants holds exactly `PERMS.owner`;
     · an owner with `sign`, `buy` or both holds the officer's verbs on top, and nothing else;
     · a grant on any other seat — another customer role, staff, index, provider, regulator —
       confers nothing: the role's verbs only;
     · a misfit seat (a role of another organisation type, 0100) and a seat with no organisation
       type hold nothing at all, grants or not;
     · no grant ever carries a staff, index, provider, regulator, compliance or halt verb.
   Plus the C0 verbs (DECISIONS-SPEC §2.5): who holds the assisted verification, the lease
   review, and the two money-page reads. */
import { describe, expect, it } from 'vitest'

import {
  ALL_ROLES,
  AUTHORITY_GRANTS,
  AUTHORITY_ROLE,
  GRANT_BASES,
  GRANT_HOLDER,
  GRANT_PERMS,
  PERMISSIONS,
  PERMS,
  READ_VERBS,
  ROLES_BY_ORG_TYPE,
  authorityFor,
  hasPermission,
  orgTypeOfRole,
  permits,
  type AuthorityGrant,
  type Permission,
  type Role,
} from '@/lib/auth/roles'
import type { OrgType } from '@/domain/enums'

const BOTH: readonly AuthorityGrant[] = ['sign', 'buy']
const held = (role: Role, orgType: OrgType, grants: readonly AuthorityGrant[] = []) =>
  PERMISSIONS.filter((p) => permits({ role, orgType, grants }, p))

describe('permits — the owner and its grants', () => {
  it('an owner without grants holds exactly PERMS.owner', () => {
    expect(held('owner', 'customer').sort()).toEqual([...PERMS.owner].sort())
    expect(held('owner', 'customer', undefined)).toEqual(held('owner', 'customer', []))
  })

  it.each([
    [['sign'] as const, [...PERMS.owner, ...PERMS.signing_officer]],
    [['buy'] as const, [...PERMS.owner, ...PERMS.buyer_officer]],
    [BOTH, [...PERMS.owner, ...PERMS.signing_officer, ...PERMS.buyer_officer]],
  ])('an owner holding %j holds the owner\'s verbs and the officer\'s, nothing else', (grants, expected) => {
    expect(held('owner', 'customer', grants).sort()).toEqual([...new Set(expected)].sort())
  })

  it('names why: the role first, then the grant that carries the verb', () => {
    expect(authorityFor({ role: 'owner', orgType: 'customer', grants: BOTH }, 'settings.members.write')).toBe('role')
    expect(authorityFor({ role: 'owner', orgType: 'customer', grants: BOTH }, 'listing.create')).toBe('sign')
    expect(authorityFor({ role: 'owner', orgType: 'customer', grants: BOTH }, 'rfq.create')).toBe('buy')
    // A verb both the role and a grant carry is the role's: an owner's own verbs never hang on a grant.
    expect(authorityFor({ role: 'owner', orgType: 'customer', grants: BOTH }, 'acknowledgement.sign')).toBe('role')
    expect(authorityFor({ role: 'owner', orgType: 'customer', grants: [] }, 'listing.create')).toBeNull()
  })
})

describe('permits — a grant anywhere else confers nothing', () => {
  it('every other role, in its own organisation type, with both grants forced on, holds its role\'s verbs only', () => {
    for (const role of ALL_ROLES.filter((r) => r !== GRANT_HOLDER)) {
      const orgType = orgTypeOfRole(role)
      expect(held(role, orgType, BOTH).sort(), role).toEqual([...PERMS[role]].sort())
    }
  })

  it('an owner-shaped seat in a non-customer organisation is a misfit and holds nothing (0100)', () => {
    for (const orgType of (Object.keys(ROLES_BY_ORG_TYPE) as OrgType[]).filter((t) => t !== 'customer')) {
      expect(held('owner', orgType, BOTH), orgType).toEqual([])
    }
  })

  it('a misfit role holds nothing, grants or not; a null organisation type or role holds nothing', () => {
    expect(held('ops_admin', 'customer', BOTH)).toEqual([])
    expect(held('index_admin', 'customer')).toEqual([])
    expect(PERMISSIONS.filter((p) => permits({ role: 'owner', orgType: null, grants: BOTH }, p))).toEqual([])
    expect(PERMISSIONS.filter((p) => permits({ role: null, orgType: 'customer', grants: BOTH }, p))).toEqual([])
  })

  it('matches hasPermission for every role in its own organisation with no grant', () => {
    for (const role of ALL_ROLES) {
      for (const p of PERMISSIONS) expect(permits({ role, orgType: orgTypeOfRole(role) }, p), `${role} ${p}`).toBe(hasPermission(role, p))
    }
  })
})

describe('the grants themselves', () => {
  it('are two, each the officer role\'s verbs, derived and never listed twice', () => {
    expect(AUTHORITY_GRANTS).toEqual(['sign', 'buy'])
    expect(AUTHORITY_ROLE).toEqual({ sign: 'signing_officer', buy: 'buyer_officer' })
    expect(GRANT_PERMS.sign).toBe(PERMS.signing_officer)
    expect(GRANT_PERMS.buy).toBe(PERMS.buyer_officer)
    expect(GRANT_HOLDER).toBe('owner')
    expect(GRANT_BASES).toEqual(['owner', 'sole_member'])
  })

  it('carry no staff, index, provider, regulator, compliance, halt or admin verb', () => {
    const forbidden = /^(desk|compliance|halt|index|admin|provider|regulator)\./
    for (const g of AUTHORITY_GRANTS) expect(GRANT_PERMS[g].filter((p) => forbidden.test(p)), g).toEqual([])
  })

  it('only an owner gives or takes away a grant', () => {
    expect(ALL_ROLES.filter((r) => hasPermission(r, 'settings.authority.grant'))).toEqual(['owner'])
  })
})

describe('the C0 verbs (DECISIONS-SPEC §2.5)', () => {
  const holders = (p: Permission) => ALL_ROLES.filter((r) => hasPermission(r, p))

  it('the assisted verification is compliance\'s and head compliance\'s alone, and a write', () => {
    expect(holders('register.commitment.verify_assisted')).toEqual(['compliance', 'head_compliance'])
    expect((READ_VERBS as readonly string[]).includes('register.commitment.verify_assisted')).toBe(false)
  })

  it('an owner reviews accounting checks (refused in the action while a finance seat exists)', () => {
    expect(holders('register.lease.review')).toEqual(['owner', 'finance'])
  })

  it('the money pages: payout for owner, finance, the signer and the trader; billing for owner, admin, finance and finops — both reads', () => {
    expect(holders('settings.payout.read')).toEqual(['owner', 'finance', 'signing_officer', 'trader'])
    expect(holders('settings.billing.read')).toEqual(['owner', 'admin', 'finops', 'finance'])
    expect(READ_VERBS).toEqual(expect.arrayContaining(['settings.payout.read', 'settings.billing.read']))
  })
})
