import { describe, expect, it } from 'vitest'

import { activeMembership } from '@/lib/auth/membership'
import type { MembershipRow } from '@/lib/queries/auth/tenant'

const seat = (id: string, name: string): MembershipRow => ({
  organizationId: id, organizationName: name, slug: name.toLowerCase(), role: 'owner', orgType: 'customer', kybTier: 'T2',
  accountKind: 'company', activeMembers: 2, grants: [],
})

const A = seat('org-a', 'Alpha')
const B = seat('org-b', 'Beta')

describe('activeMembership — which organisation is this session acting as', () => {
  it('prefers the organisation the session names', () => {
    expect(activeMembership([A, B], 'org-b')).toBe(B)
  })

  /* THE BUG THIS EXISTS FOR. The old form fell back only when the id was NULL, never when
     it was merely wrong — so a session naming an organisation the person no longer belongs
     to resolved to null, and every page rendered "Sign in to see this organisation's …" at
     somebody who was signed in. A reseeded database under a live cookie does exactly this. */
  it('falls back to a seat actually held when the session names one that is gone', () => {
    expect(activeMembership([A], 'org-deleted')).toBe(A)
  })

  it('falls back when the session names nothing at all', () => {
    expect(activeMembership([A, B], null)).toBe(A)
    expect(activeMembership([A, B], undefined)).toBe(A)
  })

  it('is null only when the person truly holds no seat — a waitlisted signup', () => {
    expect(activeMembership([], 'org-a')).toBeNull()
    expect(activeMembership([], null)).toBeNull()
  })
})
