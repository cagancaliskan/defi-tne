/* Drizzle mirror of `db/migrations/1201_mock_state.sql` (P4a), 1203's `fixture_anchor`, 1204's payments v2 and 1205's
   asynchronous identity (Round 4 · Part 3 · Stage A, lane L1).

   Hand-written SQL is the truth; this is the typed read side, for `/admin/mocks` and the
   DB tests. `drizzle-kit` is never allowed to `push` from it (ADR-41) — the schema-drift
   introspection test is what keeps the two in step (it covers `mock` too).

   Every column names its SQL spelling explicitly (`text('commitment_ref')`), like the other
   mirrors: a mirror that depends on the client's `casing: 'snake_case'` option is wrong the
   moment anyone builds a Drizzle client without it.

   The mock schema is not tenant data and carries no RLS: it stands in for systems OUTSIDE
   T&E — the vault, the processor, the KYB vendor — and a production build has no such schema
   at all (1201 drops it). The e-signature tables and the probe receipt left it in 1206 (lane
   L5): core.esign_* (0053) and register.probe_receipt (0212) are the application's own. */
import { sql } from 'drizzle-orm'
import { bigint, boolean, char, customType, date, jsonb, pgSchema, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { money } from '@/lib/db/numeric'

export const mockSchema = pgSchema('mock')

const now = sql`ops.now()`

/** `bytea` — the blob store's bytes (postgres.js hands back a Buffer). */
const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => 'bytea' })

/** The vault. `register.provider_account` stores the NAME; the value lives here only. */
export const mockSecret = mockSchema.table('secret', {
  name: text('name').primaryKey(),
  material: text('material').notNull(),
  prefix: text('prefix').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(now),
  rotatedAt: timestamp('rotated_at', { withTimezone: true }),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
})

export const mockKybCase = mockSchema.table('kyb_case', {
  id: uuid('id').primaryKey(),
  legalName: text('legal_name').notNull(),
  jurisdiction: char('jurisdiction', { length: 2 }).notNull(),
  tier: text('tier').notNull(),
  status: text('status').notNull(),
  ubos: jsonb('ubos').notNull().default(sql`'[]'::jsonb`),
  bankAccountInOwnName: boolean('bank_account_in_own_name').notNull().default(true),
  incorporatedOn: date('incorporated_on'),
  findings: text('findings').array().notNull().default(sql`'{}'::text[]`),
  input: jsonb('input').notNull().default(sql`'{}'::jsonb`),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().default(now),
  // 1205: a hosted case waits (`init`) until the mock hosted page copies `decided_status` into `status`.
  externalRef: text('external_ref'),
  reviewState: text('review_state').notNull().default('completed'),
  decidedStatus: text('decided_status'),
  hostedCompletedAt: timestamp('hosted_completed_at', { withTimezone: true }),
})

export const mockSanctionsList = mockSchema.table('sanctions_list', {
  list: text('list').notNull(),
  entryName: text('entry_name').notNull(),
  country: char('country', { length: 2 }),
  listVersion: text('list_version').notNull(),
  addedAt: timestamp('added_at', { withTimezone: true }).notNull().default(now),
})

export const mockPayment = mockSchema.table(
  'payment',
  {
    id: uuid('id').primaryKey(),
    idempotencyKey: text('idempotency_key').notNull(),
    buyerAccount: text('buyer_account').notNull(),
    sellerAccount: text('seller_account'),
    amount: money('amount').notNull(),
    currency: char('currency', { length: 3 }).notNull(),
    ref: text('ref').notNull(),
    state: text('state').notNull().default('collected'),
    collectedAt: timestamp('collected_at', { withTimezone: true }).notNull(),
    holdUntil: timestamp('hold_until', { withTimezone: true }),
    deadline: timestamp('deadline', { withTimezone: true }),
    payoutId: uuid('payout_id'),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    refundId: uuid('refund_id'),
    refundedAt: timestamp('refunded_at', { withTimezone: true }),
    refundReason: text('refund_reason'),
    // 1204: payments v2.
    collectState: text('collect_state').notNull().default('collected'),
    pendingWhy: text('pending_why'),
    failureCode: text('failure_code'),
    processor: text('processor'),
    payerCustomer: text('payer_customer'),
    payerMethod: text('payer_method'),
    payeeAccount: text('payee_account'),
    releaseState: text('release_state'),
    refundAmount: money('refund_amount'),
  },
  (t) => [uniqueIndex('mock_payment_idem_key').on(t.idempotencyKey)],
)

/** 1204: the payee's connected account / sub-merchant at the processor. */
export const mockPayeeAccount = mockSchema.table('payee_account', {
  accountRef: text('account_ref').primaryKey(),
  idempotencyKey: text('idempotency_key').notNull().unique(),
  tenantId: uuid('tenant_id').notNull(),
  processor: text('processor').notNull(),
  country: char('country', { length: 2 }).notNull(),
  legalName: text('legal_name'),
  payoutsEnabled: boolean('payouts_enabled').notNull().default(false),
  requirementsDue: text('requirements_due').array().notNull().default(sql`'{external_account,representative}'::text[]`),
  externalAccount: jsonb('external_account'),
  onboardedAt: timestamp('onboarded_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(now),
})

/** 1204: the payer's stored method. */
export const mockPaymentMethod = mockSchema.table('payment_method', {
  methodRef: text('method_ref').primaryKey(),
  customerRef: text('customer_ref').notNull(),
  tenantId: uuid('tenant_id').notNull(),
  processor: text('processor').notNull(),
  kind: text('kind').notNull(),
  brand: text('brand'),
  last4: char('last4', { length: 4 }).notNull(),
  state: text('state').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(now),
})

/** 1204: a hosted add-method session. */
export const mockSetupSession = mockSchema.table('setup_session', {
  sessionRef: text('session_ref').primaryKey(),
  idempotencyKey: text('idempotency_key').notNull().unique(),
  customerRef: text('customer_ref').notNull(),
  tenantId: uuid('tenant_id').notNull(),
  processor: text('processor').notNull(),
  methods: text('methods').array().notNull(),
  state: text('state').notNull().default('open'),
  methodRef: text('method_ref'),
  returnUrl: text('return_url').notNull(),
  cancelUrl: text('cancel_url').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(now),
  completedAt: timestamp('completed_at', { withTimezone: true }),
})

export const mockBalanceTx = mockSchema.table('balance_tx', {
  id: uuid('id').primaryKey(),
  paymentId: uuid('payment_id'),
  kind: text('kind').notNull(),
  amount: money('amount').notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  at: timestamp('at', { withTimezone: true }).notNull(),
  ref: text('ref').notNull(),
  accountRef: text('account_ref'),
})

export const mockInvoice = mockSchema.table(
  'invoice',
  {
    id: uuid('id').primaryKey(),
    idempotencyKey: text('idempotency_key').notNull(),
    number: text('number').notNull(),
    customer: text('customer').notNull(),
    lines: jsonb('lines').notNull(),
    amount: money('amount').notNull(),
    currency: char('currency', { length: 3 }).notNull(),
    issuer: char('issuer', { length: 2 }).notNull(),
    usdRef: money('usd_ref'),
    status: text('status').notNull().default('open'),
    issuedAt: timestamp('issued_at', { withTimezone: true }).notNull(),
  },
  (t) => [uniqueIndex('mock_invoice_idem_key').on(t.idempotencyKey), uniqueIndex('mock_invoice_number_key').on(t.number)],
)

export const mockAttestation = mockSchema.table('attestation', {
  commitmentRef: text('commitment_ref').primaryKey(),
  strength: text('strength').notNull().default('strong'),
  status: text('status').notNull().default('active'),
  remainingUnits: money('remaining_units'),
  remainingUnit: text('remaining_unit'),
  failAfter: timestamp('fail_after', { withTimezone: true }),
  raw: jsonb('raw').notNull().default(sql`'{}'::jsonb`),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(now),
})

export const mockDomainProof = mockSchema.table('domain_proof', {
  domain: text('domain').primaryKey(),
  record: text('record').notNull(),
  issuedAt: timestamp('issued_at', { withTimezone: true }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
})

export const mockLiveness = mockSchema.table('liveness', {
  sessionId: uuid('session_id').primaryKey(),
  userId: text('user_id').notNull(),
  subject: text('subject').notNull(),
  status: text('status').notNull(),
  at: timestamp('at', { withTimezone: true }).notNull(),
  // 1205: a hosted session waits until the mock hosted page copies `decided_status` into `status`.
  hosted: boolean('hosted').notNull().default(false),
  decidedStatus: text('decided_status'),
  hostedCompletedAt: timestamp('hosted_completed_at', { withTimezone: true }),
})

/** 1205: a sanctions screen that answered `pending`. */
export const mockSanctionsCase = mockSchema.table('sanctions_case', {
  caseRef: text('case_ref').primaryKey(),
  subjects: jsonb('subjects').notNull(),
  reason: text('reason'),
  status: text('status').notNull().default('pending'),
  outcome: jsonb('outcome'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(now),
  completedAt: timestamp('completed_at', { withTimezone: true }),
})

export const mockBlob = mockSchema.table('blob', {
  storageKey: text('storage_key').primaryKey(),
  bytes: bytea('bytes').notNull(),
  mime: text('mime').notNull(),
  sha256: char('sha256', { length: 64 }).notNull(),
  byteSize: bigint('byte_size', { mode: 'number' }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(now),
})

/* 1207 (Round 4 · Part 3, the SEAMS lane): `mock.provider_billing_obs` — the retired third-leg copy of the transfer
   amount — is dropped; no mirror. */

/** 1203 (round 3, Part 4a): the one day the provider usage/invoice fixtures are anchored to.
 *  The seed writes it; adapters/fixtures/index.ts shifts every fixture date by
 *  anchored_on − 2026-09-14. One row at most (`id` is true and checked to be). */
export const mockFixtureAnchor = mockSchema.table('fixture_anchor', {
  id: boolean('id').primaryKey().default(true),
  anchoredOn: date('anchored_on').notNull(),
})
