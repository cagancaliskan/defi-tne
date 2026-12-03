/* Drizzle mirror of schema `ops`. The audit chain, halts, four-eyes, outbox, idempotency, the job queue (0011_ops.sql).

   GENERATED from the live database by introspection and then kept by hand. The hand-
   written SQL in db/migrations is the truth: every CHECK, trigger, EXCLUDE, policy and
   GRANT lives there, and drizzle-kit is never allowed to push. This file exists so that
   reads and writes are typed, and so that money arrives as a Decimal rather than a
   string that somebody will eventually pass to Number().

   tests/db/schema-drift.test.ts introspects information_schema and fails if any table or
   column named here has gone missing or changed type. */
import { sql } from 'drizzle-orm'
import { bigint, boolean, char, customType, date, integer, jsonb, pgSchema, primaryKey, smallint, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { money } from '@/lib/db/numeric'
import { inet } from '@/lib/db/inet'
import { opsFourEyesKind, opsHaltScope, opsJobKind, opsJobStatus, opsOutboxChannel, opsReconKind } from './enums'

export const opsSchema = pgSchema('ops')

export const opsAuditChainHead = opsSchema.table('audit_chain_head', {
  chainKey: uuid('chain_key').notNull().primaryKey(),
  lastHash: char('last_hash', { length: 64 }).notNull(),
  lastId: bigint('last_id', { mode: 'bigint' }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type OpsAuditChainHead = typeof opsAuditChainHead.$inferSelect
export type NewOpsAuditChainHead = typeof opsAuditChainHead.$inferInsert

export const opsAuditEvent = opsSchema.table('audit_event', {
  id: bigint('id', { mode: 'bigint' }).generatedAlwaysAsIdentity().notNull().primaryKey(),
  tenantId: uuid('tenant_id'),
  actorUserId: uuid('actor_user_id'),
  actorRole: text('actor_role'),
  action: text('action').notNull(),
  resourceType: text('resource_type'),
  resourceId: text('resource_id'),
  ip: inet('ip'),
  at: timestamp('at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  detail: jsonb('detail').notNull().default(sql`'{}'::jsonb`),
  prevHash: char('prev_hash', { length: 64 }).notNull(),
  hash: char('hash', { length: 64 }).notNull(),
})
export type OpsAuditEvent = typeof opsAuditEvent.$inferSelect
export type NewOpsAuditEvent = typeof opsAuditEvent.$inferInsert

export const opsClockOverride = opsSchema.table('clock_override', {
  onlyRow: boolean('only_row').notNull().primaryKey().default(sql`true`),
  nowAt: timestamp('now_at', { withTimezone: true }).notNull(),
  setBy: uuid('set_by'),
  setAt: timestamp('set_at', { withTimezone: true }).notNull().default(sql`now()`),
})
export type OpsClockOverride = typeof opsClockOverride.$inferSelect
export type NewOpsClockOverride = typeof opsClockOverride.$inferInsert

export const opsFourEyesAction = opsSchema.table('four_eyes_action', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  kind: opsFourEyesKind('kind').notNull(),
  subjectRef: text('subject_ref').notNull(),
  requestedBy: uuid('requested_by').notNull(),
  approvedBy: uuid('approved_by'),
  requestedAt: timestamp('requested_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  executedAt: timestamp('executed_at', { withTimezone: true }),
  amount: money('amount'),
  currency: char('currency', { length: 3 }),
  note: text('note'),
  /** What the requester asked for, written once at insert (0902). */
  payload: jsonb('payload'),
  /** A second person closed it without approving it (0912, W5-S): final, written once. */
  returnedAt: timestamp('returned_at', { withTimezone: true }),
  returnedBy: uuid('returned_by'),
  /** Why — kept in the record, staff-only. */
  returnReason: text('return_reason'),
})
export type OpsFourEyesAction = typeof opsFourEyesAction.$inferSelect
export type NewOpsFourEyesAction = typeof opsFourEyesAction.$inferInsert

export const opsHalt = opsSchema.table('halt', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  scope: opsHaltScope('scope').notNull(),
  scopeRef: text('scope_ref'),
  haltedBy: uuid('halted_by').notNull(),
  trigger: text('trigger').notNull(),
  evidence: jsonb('evidence').notNull().default(sql`'{}'::jsonb`),
  haltedAt: timestamp('halted_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  restoredAt: timestamp('restored_at', { withTimezone: true }),
  restoreFourEyesId: uuid('restore_four_eyes_id'),
  disclosedToMembersAt: timestamp('disclosed_to_members_at', { withTimezone: true }),
})
export type OpsHalt = typeof opsHalt.$inferSelect
export type NewOpsHalt = typeof opsHalt.$inferInsert

export const opsIdempotencyKey = opsSchema.table('idempotency_key', {
  key: text('key').notNull().primaryKey(),
  tenantId: uuid('tenant_id'),
  action: text('action').notNull(),
  responseSha256: char('response_sha256', { length: 64 }),
  response: jsonb('response'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull().default(sql`(ops.now() + '24:00:00'::interval)`),
})
export type OpsIdempotencyKey = typeof opsIdempotencyKey.$inferSelect
export type NewOpsIdempotencyKey = typeof opsIdempotencyKey.$inferInsert

export const opsInternalAlert = opsSchema.table('internal_alert', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  severity: integer('severity').notNull(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  subjectRef: text('subject_ref'),
  pagedAt: timestamp('paged_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  acknowledgedAt: timestamp('acknowledged_at', { withTimezone: true }),
  acknowledgedBy: uuid('acknowledged_by'),
})
export type OpsInternalAlert = typeof opsInternalAlert.$inferSelect
export type NewOpsInternalAlert = typeof opsInternalAlert.$inferInsert

export const opsJob = opsSchema.table('job', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  kind: opsJobKind('kind').notNull(),
  payload: jsonb('payload').notNull().default(sql`'{}'::jsonb`),
  runAfter: timestamp('run_after', { withTimezone: true }).notNull().default(sql`ops.now()`),
  status: opsJobStatus('status').notNull().default(sql`'queued'::job_status`),
  attempts: integer('attempts').notNull().default(sql`0`),
  lockedAt: timestamp('locked_at', { withTimezone: true }),
  lockedBy: text('locked_by'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type OpsJob = typeof opsJob.$inferSelect
export type NewOpsJob = typeof opsJob.$inferInsert

export const opsJobRun = opsSchema.table('job_run', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  jobId: uuid('job_id'),
  kind: opsJobKind('kind').notNull(),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
  status: text('status').notNull().default(sql`'running'::text`),
  detail: jsonb('detail').notNull().default(sql`'{}'::jsonb`),
})
export type OpsJobRun = typeof opsJobRun.$inferSelect
export type NewOpsJobRun = typeof opsJobRun.$inferInsert

export const opsOutboxMessage = opsSchema.table('outbox_message', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id'),
  channel: opsOutboxChannel('channel').notNull(),
  toAddress: text('to_address').notNull(),
  locale: text('locale').notNull().default(sql`'en'::text`),
  template: text('template'),
  subject: text('subject').notNull(),
  body: text('body').notNull(),
  queuedAt: timestamp('queued_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  sentAt: timestamp('sent_at', { withTimezone: true }),
  // 1301 (Round 4 · Part 3, lane L2): the dispatcher's columns. subject/body are the MASKED rendering; sealed_vars the
  // true variables as a tev1 envelope until sent (lib/mail/outbox.ts, lib/mail/dispatch.ts).
  mailClass: text('mail_class').notNull().default(sql`'transactional'::text`),
  sealedVars: text('sealed_vars'),
  unsealedReason: text('unsealed_reason'),
  attempts: integer('attempts').notNull().default(sql`0`),
  nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }),
  claimedUntil: timestamp('claimed_until', { withTimezone: true }),
  lastError: text('last_error'),
  heldReason: text('held_reason'),
  heldAt: timestamp('held_at', { withTimezone: true }),
  failedAt: timestamp('failed_at', { withTimezone: true }),
  providerMessageId: text('provider_message_id'),
})
export type OpsOutboxMessage = typeof opsOutboxMessage.$inferSelect
export type NewOpsOutboxMessage = typeof opsOutboxMessage.$inferInsert

export const opsRateLimitBucket = opsSchema.table('rate_limit_bucket', {
  bucketKey: text('bucket_key').notNull().primaryKey(),
  tokens: integer('tokens').notNull(),
  refilledAt: timestamp('refilled_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type OpsRateLimitBucket = typeof opsRateLimitBucket.$inferSelect
export type NewOpsRateLimitBucket = typeof opsRateLimitBucket.$inferInsert

export const opsReconciliationRun = opsSchema.table('reconciliation_run', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  kind: opsReconKind('kind').notNull(),
  ranAt: timestamp('ran_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  scopeRef: text('scope_ref'),
  breakCount: integer('break_count').notNull().default(sql`0`),
  breaks: jsonb('breaks').notNull().default(sql`'[]'::jsonb`),
  maxBreakAbs: money('max_break_abs').notNull().default(sql`0`),
  currency: char('currency', { length: 3 }).notNull().default(sql`'USD'::bpchar`),
  status: text('status').notNull().default(sql`'clean'::text`),
  blocksCounterpartyTenantId: uuid('blocks_counterparty_tenant_id'),
  sev: integer('sev'),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
})
export type OpsReconciliationRun = typeof opsReconciliationRun.$inferSelect
export type NewOpsReconciliationRun = typeof opsReconciliationRun.$inferInsert

/* ── added after 0014: 1000_admin_flags.sql ── */

export const opsFeatureFlag = opsSchema.table('feature_flag', {
  key: text('key').notNull().primaryKey(),
  enabled: boolean('enabled').notNull().default(sql`false`),
  note: text('note'),
  updatedBy: uuid('updated_by'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type OpsFeatureFlag = typeof opsFeatureFlag.$inferSelect
export type NewOpsFeatureFlag = typeof opsFeatureFlag.$inferInsert

/** 0042: when ops.refresh_all() last materialised each relation (plan v4.1 §4.1). Written only
 *  by the refresh itself; read by every runtime role for a matview-backed figure's stamp. */
export const opsMatviewRefresh = opsSchema.table('matview_refresh', {
  relation: text('relation').notNull().primaryKey(),
  refreshedAt: timestamp('refreshed_at', { withTimezone: true }).notNull(),
})
export type OpsMatviewRefresh = typeof opsMatviewRefresh.$inferSelect

/* ── added by 1006_landing_daily.sql (Round 3 · Stage 10, lane C) ── */

/** 1006: the signed-out landing's views and band sightings per UTC day and locale — aggregates
 *  only. Written only by `ops.landing_count()` (SECURITY DEFINER, app_staff); read by staff and
 *  the regulator, and through the view `ops.v_landing_daily` (raw SQL). */
export const opsLandingDaily = opsSchema.table('landing_daily', {
  day: date('day').notNull(),
  locale: text('locale').notNull(),
  views: integer('views').notNull().default(sql`0`),
  bandSeen: integer('band_seen').notNull().default(sql`0`),
}, (t) => [primaryKey({ columns: [t.day, t.locale] })])
export type OpsLandingDaily = typeof opsLandingDaily.$inferSelect

/* ── added by 1302_secret_envelope.sql and 1303_upload_sessions.sql (Round 4 · Part 3 · Stage A, lane L7) ── */

/** `bytea` (postgres.js hands back a Buffer). */
const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => 'bytea' })

/** 1302: the secret store's envelopes. Mirrored for the types and the drift test only — NO runtime role holds any
 *  privilege on it; the doors are ops.secret_write/read/exists/revoke (adapters/real/aws/secret-store.ts). */
export const opsSecretEnvelope = opsSchema.table('secret_envelope', {
  secretName: text('secret_name').notNull().primaryKey(),
  envelopeVersion: smallint('envelope_version').notNull().default(sql`1`),
  kekMode: text('kek_mode').notNull(),
  kmsKeyId: text('kms_key_id').notNull(),
  wrappedDek: bytea('wrapped_dek'),
  iv: bytea('iv'),
  authTag: bytea('auth_tag'),
  ciphertext: bytea('ciphertext'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  rotatedAt: timestamp('rotated_at', { withTimezone: true }),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
})

/** 1303: a chunked upload session (lib/uploads/sessions.ts). Written only by ops.upload_open / upload_part_put /
 *  upload_consume; read by its tenant, staff and the regulator. */
export const opsUpload = opsSchema.table('upload', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id').notNull(),
  userId: uuid('user_id').notNull(),
  purpose: text('purpose').notNull(),
  mime: text('mime').notNull(),
  byteSize: bigint('byte_size', { mode: 'number' }).notNull(),
  partSize: integer('part_size').notNull().default(sql`4194304`),
  partCount: integer('part_count').notNull(),
  state: text('state').notNull().default(sql`'open'::text`),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  consumedAt: timestamp('consumed_at', { withTimezone: true }),
})
export type OpsUpload = typeof opsUpload.$inferSelect

/** 1303: one received part of an upload — its bytes are a `tmp/uploads/…` blob. */
export const opsUploadPart = opsSchema.table('upload_part', {
  uploadId: uuid('upload_id').notNull(),
  tenantId: uuid('tenant_id').notNull(),
  n: integer('n').notNull(),
  storageKey: text('storage_key').notNull(),
  sha256: char('sha256', { length: 64 }).notNull(),
  byteSize: integer('byte_size').notNull(),
  receivedAt: timestamp('received_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
}, (t) => [primaryKey({ columns: [t.uploadId, t.n] })])
export type OpsUploadPart = typeof opsUploadPart.$inferSelect

/* ── added by 1300_webhook_inbox.sql and 1301_outbox_dispatch.sql (Round 4 · Part 3 · Stage A, lane L2) ── */

/** 1300: the webhook inbox — one row per (provider, event id), stored only after its signature passed
 *  (lib/webhooks/inbox.ts). A Sumsub payload is nulled once processed or dead-lettered. */
export const opsWebhookEvent = opsSchema.table('webhook_event', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  provider: text('provider').notNull(),
  eventId: text('event_id').notNull(),
  eventType: text('event_type').notNull(),
  scope: text('scope'),
  payload: jsonb('payload'),
  payloadSha256: char('payload_sha256', { length: 64 }).notNull(),
  receivedAt: timestamp('received_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  attempts: integer('attempts').notNull().default(sql`0`),
  nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  claimedUntil: timestamp('claimed_until', { withTimezone: true }),
  lastError: text('last_error'),
  processedAt: timestamp('processed_at', { withTimezone: true }),
  outcome: text('outcome'),
  deadAt: timestamp('dead_at', { withTimezone: true }),
})
export type OpsWebhookEvent = typeof opsWebhookEvent.$inferSelect

/** 1301: addresses not to mail, by sha256(lower(trim(address))), per stream (lib/mail/dispatch.ts). */
export const opsMailSuppression = opsSchema.table('mail_suppression', {
  addressSha256: char('address_sha256', { length: 64 }).notNull(),
  stream: text('stream').notNull(),
  reason: text('reason').notNull(),
  source: text('source').notNull(),
  webhookEventId: uuid('webhook_event_id'),
  suppressedAt: timestamp('suppressed_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
}, (t) => [primaryKey({ columns: [t.addressSha256, t.stream] })])
export type OpsMailSuppression = typeof opsMailSuppression.$inferSelect

/** 0613 (Round 4 · Part 3): the processor's balance transactions, cached by processor_sync; the money reconciliation
 *  reads it (lib/jobs/recon.ts). */
export const opsProcessorBalanceTx = opsSchema.table('processor_balance_tx', {
  processor: text('processor').notNull(),
  txnRef: text('txn_ref').notNull(),
  kind: text('kind').notNull(),
  amount: money('amount').notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  at: timestamp('at', { withTimezone: true }).notNull(),
  ref: text('ref').notNull(),
  sliceId: uuid('slice_id'),
  accountRef: text('account_ref'),
  fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
}, (t) => [primaryKey({ columns: [t.processor, t.txnRef] })])
export type OpsProcessorBalanceTx = typeof opsProcessorBalanceTx.$inferSelect

/** 0613: where a vendor walk stopped, per (vendor, stream). */
export const opsVendorCursor = opsSchema.table('vendor_cursor', {
  vendor: text('vendor').notNull(),
  stream: text('stream').notNull(),
  pageCursor: text('page_cursor'),
  windowFrom: timestamp('window_from', { withTimezone: true }),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
}, (t) => [primaryKey({ columns: [t.vendor, t.stream] })])
export type OpsVendorCursor = typeof opsVendorCursor.$inferSelect
