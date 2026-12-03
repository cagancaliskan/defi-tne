/* A gloss for an enum code, and for a role code — with the code itself as the fallback.

   <StateChip> wants both: the value exactly as domain/enums.ts spells it, and a short
   PREDICATE beside it in the reader's language (CLAUDE.md rule 10). Eleven tables in this
   area were passing `gloss={row.state}` instead — the same word printed twice, so every
   chip read `paid_out · paid_out` and a reader who did not already know the enum learned
   nothing from the one surface built to teach it. The sentences live in
   messages/<locale>/admin.json under `states.*` and `roles.*`; this resolves one without
   every call site repeating the key-building and the missing-key guard.

   A code with no sentence yet falls back to itself rather than throwing: an enum value
   added by a migration should degrade to what the chip showed before, not take the page
   down. */

/** The structural shape of a next-intl translator, narrowed to what this file needs.
 *  `getTranslations('admin')` is typed by the literal message paths, and a path built at
 *  runtime is not one of them — so the cast is made once, here, instead of an `as never`
 *  at each of the call sites. */
type Translator = { (key: string): string; has: (key: string) => boolean }

/** The enum families glossed in `admin.states.*`. Adding a family here without adding the
 *  sentences is harmless (the code shows through); adding sentences without listing the
 *  family here stops compiling at the call site, which is the tie worth having. */
export type EnumGroup =
  | 'orgType'
  | 'kybTier'
  | 'userStatus'
  | 'sliceState'
  | 'seriesState'
  | 'haltScope'
  | 'jobStatus'
  | 'priceMode'
  | 'marketForm'
  | 'integrationDepth'
  | 'consentStatus'
  | 'kybStatus'
  | 'esignState'
  | 'paymentState'
  | 'invoiceStatus'
  | 'outboxChannel'
  /* A job's NAME, not a predicate (Wave 1, 24 Sep 2026): "Price expiry" for `quote_expiry`.
     Words where the admin pages printed the kind in <code>; the code stays in `title` and
     `data-code`, and it is still what `pnpm jobs run <kind>` and the audit row take. */
  | 'jobKind'

/** `gloss(t, 'sliceState', row.state)` — the sentence, or the code when there is none. */
export function gloss(t: unknown, group: EnumGroup, code: string): string {
  const translate = t as Translator
  const key = `states.${group}.${code}`
  return translate.has(key) ? translate(key) : code
}

/** The same for a role code (`admin.roles.*`) — "what this seat may do", in one line. */
export function roleGloss(t: unknown, role: string): string {
  const translate = t as Translator
  const key = `roles.${role}`
  return translate.has(key) ? translate(key) : role
}

/** A role's short NAME (`admin.roleName.*`, 23 Sep 2026) — the words a chip shows. The gloss
 *  above is a sentence and belongs beside the chip, never inside it (a pill does not wrap). */
export function roleName(t: unknown, role: string): string {
  const translate = t as Translator
  const key = `roleName.${role}`
  return translate.has(key) ? translate(key) : role
}

/** An organisation type's short name (`admin.orgTypeName.*`); its sentence is
 *  `gloss(t, 'orgType', code)`. */
export function orgTypeName(t: unknown, code: string): string {
  const translate = t as Translator
  const key = `orgTypeName.${code}`
  return translate.has(key) ? translate(key) : code
}
