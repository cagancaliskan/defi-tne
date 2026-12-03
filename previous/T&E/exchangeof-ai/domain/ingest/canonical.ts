/* The canonical row — 16 §5.2. "One header, ten columns, and every adapter targets it."
   `billing_class` null is legal and load-bearing: an Azure or GCP export gives a cost line
   with no token classification at all, and the honest representation is an unclassified
   row the report counts in dollars and excludes from the dTok denominator. */
import { z } from 'zod'
import { Decimal } from '@/domain/decimal'
import { BILLING_CLASS, PROVIDER_KIND, type BillingClass, type ProviderKind } from '@/domain/enums'

/** The literal ten-column header, in order, exactly as 16 §5.2 names it. Every adapter's
 *  `AdapterSchema.header` is checked against this shape by convention (check 1 checks the
 *  adapter's OWN declared header against what the file actually has — this constant is
 *  what `passthrough` declares). */
export const CANONICAL_HEADER = ['occurred_on', 'provider', 'account_ref', 'project_ref', 'model', 'billing_class', 'quantity', 'unit', 'cost', 'currency'] as const

export type CanonicalUnit = 'token' | 'second' | 'request' | 'hour' | 'usd'
export const CANONICAL_UNITS: readonly CanonicalUnit[] = ['token', 'second', 'request', 'hour', 'usd']

/** What every adapter (connector or CSV) targets, after Decimal coercion. */
export interface CanonicalRow {
  occurredOn: string // IsoDate, YYYY-MM-DD
  provider: ProviderKind
  accountRef: string
  projectRef: string | null
  model: string | null
  billingClass: BillingClass | null
  quantity: Decimal
  unit: CanonicalUnit
  cost: Decimal
  currency: string
}

/** The row exactly as a CSV line or a raw connector record hands it to `validate` —
 *  string-valued, ten fields, snake_case matching `CANONICAL_HEADER`. This is the "gate,
 *  not a warning" boundary (16 §5.3): nothing downstream sees a row that didn't pass
 *  `CanonicalRowSchema`. */
export interface RawCanonicalRow {
  occurred_on: string
  provider: string
  account_ref: string
  project_ref: string | null
  model: string | null
  billing_class: string | null
  quantity: string
  unit: string
  cost: string
  currency: string
}

function decimalField(label: string) {
  return z
    .string()
    .min(1, `${label} must not be empty`)
    .transform((v, ctx) => {
      try {
        return new Decimal(v)
      } catch {
        ctx.addIssue({ code: 'custom', message: `${label} does not parse as a decimal: ${JSON.stringify(v)}` })
        return z.NEVER
      }
    })
}

const isoDateField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'occurred_on must be YYYY-MM-DD')

/* SECURITY-R1 SEC-038: the free-text identity columns have a ceiling. A ref is an account or
   project identifier and a model is a slug; nothing legitimate is long. The refs allow 512
   because an Azure resource id — /subscriptions/<guid>/resourceGroups/<≤90>/providers/
   Microsoft.CognitiveServices/accounts/<≤64>/deployments/<≤64> — reaches about 350 characters,
   and `project_ref` carries it (adapters/csv/azure-cm.ts). */
export const MAX_REF_LENGTH = 512
export const MAX_MODEL_LENGTH = 256

/** CanonicalRow zod v4 schema. `quantity`/`cost` are Decimal from string; `billing_class`
 *  null is legal; `currency` is a 3-character code. */
export const CanonicalRowSchema = z
  .object({
    occurred_on: isoDateField,
    provider: z.enum(PROVIDER_KIND),
    account_ref: z.string().min(1).max(MAX_REF_LENGTH),
    project_ref: z.string().min(1).max(MAX_REF_LENGTH).nullable(),
    model: z.string().min(1).max(MAX_MODEL_LENGTH).nullable(),
    billing_class: z.enum(BILLING_CLASS).nullable(),
    quantity: decimalField('quantity'),
    unit: z.enum(CANONICAL_UNITS as [CanonicalUnit, ...CanonicalUnit[]]),
    cost: decimalField('cost'),
    currency: z.string().length(3, 'currency must be a 3-character ISO code'),
  })
  .transform(
    (r): CanonicalRow => ({
      occurredOn: r.occurred_on,
      provider: r.provider,
      accountRef: r.account_ref,
      projectRef: r.project_ref,
      model: r.model,
      billingClass: r.billing_class,
      quantity: r.quantity,
      unit: r.unit,
      cost: r.cost,
      currency: r.currency,
    }),
  )

const ABSENT = '∅'

/** The row's identity within one ingest window. Not specified verbatim by the corpus for
 *  the ten-column CSV shape (16 §5.2 only gives the raw ingest key `(source_id,
 *  source_line_id, statement_version)`, which belongs to the provider-account-level ingest
 *  run, not the flat canonical row) — this is the P3a choice: the tuple of every
 *  dimension column, so two rows are "the same fact" iff every dimension matches and only
 *  the measured `quantity`/`cost` differ. See the report's "corpus-silent choices". */
export function naturalKey(row: CanonicalRow): string {
  return [row.occurredOn, row.provider, row.accountRef, row.projectRef ?? ABSENT, row.model ?? ABSENT, row.billingClass ?? ABSENT, row.unit].join('|')
}
