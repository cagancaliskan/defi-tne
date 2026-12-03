/* WHICH GRANT AN ACT RODE ON, FOR ITS AUDIT ROW (W2-L1, F1; BUILD-SPEC §3.1).

   An owner holding `sign` lists capacity with the signing officer's verb; the audit row used to
   read the same as an officer's. Each area guard (register, market seller, market buyer) now adds
   `authority: 'sign' | 'buy'` to the rows of an act whose verb came from an owner's GRANT — and
   nothing to any other row, so every existing chain reads byte for byte as it did. Pure. */
import { authorityFor, type AuthorityGrant, type Permission, type PermissionSubject } from '@/lib/auth/roles'

/** The grant behind a permitted verb, or null when the role itself carries it (or nothing does). */
export function grantBehind(s: PermissionSubject, p: Permission): AuthorityGrant | null {
  const a = authorityFor(s, p)
  return a === 'role' || a === null ? null : a
}

type Meta = Record<string, string | number | boolean | null>

/** `meta` with `authority` added when the act rode on a grant; `meta` itself otherwise. */
export function withGrant(grant: AuthorityGrant | null, meta: Meta | undefined): Meta | undefined {
  return grant === null ? meta : { ...(meta ?? {}), authority: grant }
}
