/* The vault (16 §10.1).

   The whole point of this adapter is what it will NOT do:

     · it never returns a value to the caller's scope — `withSecret` hands it to a callback
       and the callback's return value is what comes back, so there is no expression in the
       application that evaluates to a credential;
     · it never logs one — `lib/log.ts` redacts credential shapes, and a unit test captures
       the log sink while a probe runs to prove it;
     · it refuses entirely while a CB7 halt (`secret_reads`, or `all`) is open, which is how
       "credential-store compromise → global kill switch" (08 §11) becomes a behaviour
       rather than a paragraph;
     · a revoked name behaves as if it never existed.

   `register.provider_account` stores the NAME. This table stores the value. That split is
   Invariant 1, and the mock exists to make it demonstrable rather than aspirational. */
import type { SecretStore } from '@/adapters/types'
import { HaltError, assertNoHalt, mockSql, nowIso } from './db'
import { secretPrefix } from './rules'
import { UnknownSecretError } from '@/adapters/errors'

// Defined in adapters/errors.ts (one class for the mock and the real adapter); re-exported where it always was.
export { UnknownSecretError }

/** The halt scopes that close the vault. CB7 is `secret_reads`; `all` is the global stop. */
export const SECRET_READ_HALT_SCOPES = ['secret_reads', 'all'] as const

export function createMockSecretStore(): SecretStore {
  return {
    async put(name, value) {
      const sql = mockSql()
      await sql`
        INSERT INTO mock.secret (name, material, prefix, created_at)
        VALUES (${name}, ${value}, ${secretPrefix(value)}, ${nowIso()})
        ON CONFLICT (name) DO UPDATE
          SET material = EXCLUDED.material,
              prefix   = EXCLUDED.prefix,
              rotated_at = ${nowIso()},
              revoked_at = NULL
      `
    },

    async exists(name) {
      const rows = await mockSql()<{ one: number }[]>`
        SELECT 1 AS one FROM mock.secret WHERE name = ${name} AND revoked_at IS NULL
      `
      return rows.length > 0
    },

    async revoke(name) {
      // The value goes too. A revoked credential that is still readable is not revoked.
      await mockSql()`
        UPDATE mock.secret
           SET revoked_at = ${nowIso()}, material = ''
         WHERE name = ${name} AND revoked_at IS NULL
      `
    },

    async withSecret(name, fn) {
      await assertNoHalt(SECRET_READ_HALT_SCOPES)
      const rows = await mockSql()<{ material: string }[]>`
        SELECT material FROM mock.secret WHERE name = ${name} AND revoked_at IS NULL
      `
      const row = rows[0]
      if (!row) throw new UnknownSecretError(name)
      return fn(row.material)
    },
  }
}

export { HaltError }
