/* The compliance package's zod input helpers. PURE: zod and nothing else, so an action
   test can import the real rule instead of re-declaring it (`lib/actions/compliance/
   guard.ts` pulls in the database client through `writeAudit`, which `tests/actions/**`
   cannot load — vitest.config.ts declares that directory database-free).

   This module is NOT "use server". */
import { z } from 'zod'

/* An HTML form posts every field it renders, empty ones included. `z.string().optional()`
   accepts `undefined`, never `''`, so a field the officer left blank has to become ABSENT
   before its own rule runs — otherwise `bankJurisdiction: z.string().length(2).optional()`
   fails on the empty string, `guarded()` answers `invalid` before the handler and before
   any audit row, and the Approve button is a silent no-op.

   That is exactly what `/compliance/kyb/[orgId]` did until wave 4:
   e2e/journeys/compliance.spec.ts clicked Approve, the row stayed `pending`, nothing was
   rendered, and `ops.audit_event` held no `compliance.kyb.decide` row at all — the action
   was never reached. P2 had already met and fixed the same thing on `/compliance/waitlist`
   (`override()` in lib/actions/auth/waitlist.ts); this is that rule for this package.

   Blank means "not given", never "the empty string", so a blank note is stored as NULL. */
export function blank<T extends z.ZodType>(schema: T) {
  return z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), schema.optional())
}
