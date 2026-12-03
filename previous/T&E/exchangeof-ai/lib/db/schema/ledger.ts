/* Drizzle mirror of schema `ledger`. Double entry: accounts, journal entries, journal lines (0010_ledger.sql).

   GENERATED from the live database by introspection and then kept by hand. The hand-
   written SQL in db/migrations is the truth: every CHECK, trigger, EXCLUDE, policy and
   GRANT lives there, and drizzle-kit is never allowed to push. This file exists so that
   reads and writes are typed, and so that money arrives as a Decimal rather than a
   string that somebody will eventually pass to Number().

   tests/db/schema-drift.test.ts introspects information_schema and fails if any table or
   column named here has gone missing or changed type. */
import { sql } from 'drizzle-orm'
import { char, pgSchema, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { money } from '@/lib/db/numeric'
import { ledgerAccountType } from './enums'

export const ledgerSchema = pgSchema('ledger')

export const ledgerAccount = ledgerSchema.table('account', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid('tenant_id'),
  counterpartyTenantId: uuid('counterparty_tenant_id'),
  currency: char('currency', { length: 3 }).notNull(),
  accountType: ledgerAccountType('account_type').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type LedgerAccount = typeof ledgerAccount.$inferSelect
export type NewLedgerAccount = typeof ledgerAccount.$inferInsert

export const ledgerJournalEntry = ledgerSchema.table('journal_entry', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  idempotencyKey: text('idempotency_key').notNull(),
  externalRef: text('external_ref'),
  currency: char('currency', { length: 3 }).notNull(),
  description: text('description').notNull(),
  reversesEntryId: uuid('reverses_entry_id'),
  postedAt: timestamp('posted_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type LedgerJournalEntry = typeof ledgerJournalEntry.$inferSelect
export type NewLedgerJournalEntry = typeof ledgerJournalEntry.$inferInsert

export const ledgerJournalLine = ledgerSchema.table('journal_line', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  entryId: uuid('entry_id').notNull(),
  accountId: uuid('account_id').notNull(),
  debit: money('debit').notNull().default(sql`0`),
  credit: money('credit').notNull().default(sql`0`),
  currency: char('currency', { length: 3 }).notNull(),
  memo: text('memo'),
  at: timestamp('at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type LedgerJournalLine = typeof ledgerJournalLine.$inferSelect
export type NewLedgerJournalLine = typeof ledgerJournalLine.$inferInsert
