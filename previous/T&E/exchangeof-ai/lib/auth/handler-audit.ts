/* The audit detail a ROUTE HANDLER writes (SECURITY-R2 SEC2-018).

   Every Server Action writes through its area's guard, and every guard's `stamped()` adds
   `impersonatedBy` — the administrator's own user id — last, so an impersonated session's row
   never reads as the customer's own act (lib/actions/auth/guard.ts has the long form). A route
   handler (a `route.ts` under `app/`: the Register and Market exports, the provider briefing PDF,
   `areaRefusedInHandler`) calls `writeAudit` directly and never met that rule: an export
   downloaded by an operator impersonating a customer was recorded as the customer's download.

   `handlerAuditMeta(session, meta)` is the same rule for a handler:

       await writeAudit({ …, meta: handlerAuditMeta(session, { rows: rows.length }) })

   · `impersonatedBy` is set LAST, so a handler's detail can never overwrite it;
   · a session that is the person's own gets its detail back untouched — the same object, so
     the row, and the chain's hash over it, are byte for byte what they were.

   tests/perimeter/handler-audit.test.ts holds every `writeAudit(` in a `route.ts` under `app/` to it. */

/** The detail an audit row carries (`AuditInput.meta`, lib/queries/auth/audit.ts). */
export type HandlerAuditDetail = Record<string, string | number | boolean | null>

/** The one field of a session this rule reads; an `AppSession` fits, and so does a fixture. */
type Impersonation = { impersonatedBy?: string | null } | null | undefined

/** `meta`, with the impersonating administrator stamped on last when there is one. */
export function handlerAuditMeta(session: Impersonation, meta: HandlerAuditDetail): HandlerAuditDetail
export function handlerAuditMeta(session: Impersonation, meta?: HandlerAuditDetail): HandlerAuditDetail | undefined
export function handlerAuditMeta(session: Impersonation, meta?: HandlerAuditDetail): HandlerAuditDetail | undefined {
  const by = session?.impersonatedBy ?? null
  return by === null ? meta : { ...(meta ?? {}), impersonatedBy: by }
}
