/* Identifiers. Two kinds, and the distinction is the whole point:

   `stableId(kind, name)` — uuid v5 from a stable name inside this project's namespace. The
   seed uses it so `seed:tenant:northwind` is the same uuid on every machine and every run,
   which is what lets the Playwright journeys, the golden fixtures and the walkthrough
   script name rows by id. Deterministic, never random.

   `newId()` — uuid v4 for rows created at runtime by a user. Random by design. */
import { v4 as uuidv4, v5 as uuidv5, validate } from 'uuid'

/** The project namespace: v5 of the product name under the DNS namespace. Fixed forever. */
export const NAMESPACE = uuidv5('exchangeof.ai', uuidv5.DNS)

export type IdKind =
  | 'tenant' | 'user' | 'org' | 'commitment' | 'provider_account' | 'listing' | 'slice' | 'match'
  | 'rfq' | 'quote' | 'deal' | 'series' | 'series_point' | 'market_reference' | 'document' | 'alert'
  | 'report_run' | 'instrument_rule' | 'price_point' | 'fx_rate' | 'job' | 'audit_event' | (string & {})

/** Deterministic uuid v5 for `<kind>:<name>`. */
export function stableId(kind: IdKind, name: string): string {
  if (!name) throw new Error(`stableId: empty name for kind ${kind}`)
  return uuidv5(`${kind}:${name}`, NAMESPACE)
}

/** Random uuid v4 for runtime-created rows. */
export function newId(): string {
  return uuidv4()
}

export function isUuid(v: unknown): v is string {
  return typeof v === 'string' && validate(v)
}

/** Idempotency keys are client-generated uuids (Invariant 23). */
export function newIdempotencyKey(): string {
  return uuidv4()
}
