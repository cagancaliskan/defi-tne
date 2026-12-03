/* Drizzle mirror of schema `auth`. Better Auth 1.7.4 tables (0002_auth.sql). The Drizzle adapter maps camelCase fields
   to these snake_case columns; P2's Better Auth configuration binds to them.

   GENERATED from the live database by introspection and then kept by hand. The hand-
   written SQL in db/migrations is the truth: every CHECK, trigger, EXCLUDE, policy and
   GRANT lives there, and drizzle-kit is never allowed to push. This file exists so that
   reads and writes are typed, and so that money arrives as a Decimal rather than a
   string that somebody will eventually pass to Number().

   tests/db/schema-drift.test.ts introspects information_schema and fails if any table or
   column named here has gone missing or changed type. */
import { sql } from 'drizzle-orm'
import { boolean, integer, pgSchema, text, timestamp, uuid } from 'drizzle-orm/pg-core'

export const authSchema = pgSchema('auth')

export const authAccount = authSchema.table('account', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: uuid('user_id').notNull(),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type AuthAccount = typeof authAccount.$inferSelect
export type NewAuthAccount = typeof authAccount.$inferInsert

export const authInvitation = authSchema.table('invitation', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  organizationId: uuid('organization_id').notNull(),
  email: text('email').notNull(),
  role: text('role'),
  status: text('status').notNull().default(sql`'pending'::text`),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  inviterId: uuid('inviter_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type AuthInvitation = typeof authInvitation.$inferSelect
export type NewAuthInvitation = typeof authInvitation.$inferInsert

export const authMember = authSchema.table('member', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  organizationId: uuid('organization_id').notNull(),
  userId: uuid('user_id').notNull(),
  role: text('role').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type AuthMember = typeof authMember.$inferSelect
export type NewAuthMember = typeof authMember.$inferInsert

export const authOrganization = authSchema.table('organization', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  name: text('name').notNull(),
  slug: text('slug').notNull(),
  logo: text('logo'),
  metadata: text('metadata'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type AuthOrganization = typeof authOrganization.$inferSelect
export type NewAuthOrganization = typeof authOrganization.$inferInsert

export const authSession = authSchema.table('session', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  token: text('token').notNull(),
  userId: uuid('user_id').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  activeOrganizationId: uuid('active_organization_id'),
  impersonatedBy: uuid('impersonated_by'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  // 0103 (SECURITY-R1 SEC-011, SEC-035): wall-clock stamps, Better Auth `session.additionalFields`.
  stepUpAt: timestamp('step_up_at', { withTimezone: true }),
  lastActiveAt: timestamp('last_active_at', { withTimezone: true }),
})
export type AuthSession = typeof authSession.$inferSelect
export type NewAuthSession = typeof authSession.$inferInsert

export const authUser = authSchema.table('user', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  name: text('name').notNull(),
  email: text('email').notNull(),
  emailVerified: boolean('email_verified').notNull().default(sql`false`),
  image: text('image'),
  status: text('status').notNull().default(sql`'waitlisted'::text`),
  locale: text('locale').notNull().default(sql`'en'::text`),
  role: text('role'),
  banned: boolean('banned').notNull().default(sql`false`),
  banReason: text('ban_reason'),
  banExpires: timestamp('ban_expires', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  // 0103 (SECURITY-R1 SEC-011): the twoFactor plugin's user field.
  twoFactorEnabled: boolean('two_factor_enabled').notNull().default(sql`false`),
})
export type AuthUser = typeof authUser.$inferSelect
export type NewAuthUser = typeof authUser.$inferInsert

export const authVerification = authSchema.table('verification', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
})
export type AuthVerification = typeof authVerification.$inferSelect
export type NewAuthVerification = typeof authVerification.$inferInsert

/* 0103 (SECURITY-R1 SEC-011): Better Auth 1.7.4's `twoFactor` plugin model. `secret` and
   `backupCodes` are Better Auth ciphertext, readable by app_auth only — the one named
   exemption to lint:schema's credential-column ban. */
export const authTwoFactor = authSchema.table('two_factor', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  secret: text('secret').notNull(),
  backupCodes: text('backup_codes').notNull(),
  userId: uuid('user_id').notNull(),
  verified: boolean('verified').notNull().default(sql`true`),
  failedVerificationCount: integer('failed_verification_count').notNull().default(sql`0`),
  lockedUntil: timestamp('locked_until', { withTimezone: true }),
})
export type AuthTwoFactor = typeof authTwoFactor.$inferSelect
export type NewAuthTwoFactor = typeof authTwoFactor.$inferInsert

/* 0111 (Round 4 · Part 2, debt register #3; L-AUTH writes the migration — this mirror is W0's,
   C0a): `@better-auth/passkey` 1.7.4's `passkey` model, field for field
   (node_modules/@better-auth/passkey/dist/index.mjs `schema`), plus `last_used_at` for Settings ›
   Security's "Last used" line. A passkey with user verification IS two-step on its own (founder
   Q4). `publicKey` is the credential's COSE public key, base64url — a PUBLIC value, but CLAUDE.md
   rule 14 (`lint:schema`) bans any column named *key*, so the column is `credential_public_cose`.
   The rename lives HERE only: lib/auth/server.ts configures `passkey()` with NO
   `schema.passkey.fields` mapping. The Drizzle adapter looks a field up by its MAPPED name among
   this table's property names, so mapping `publicKey` to 'credential_public_cose' would make it
   throw ("field does not exist"). The property names below are Better Auth's field names, the
   same pattern as the tables above (accountId → account_id, no mapping in server.ts). */
export const authPasskey = authSchema.table('passkey', {
  id: uuid('id').notNull().primaryKey().default(sql`gen_random_uuid()`),
  name: text('name'),
  publicKey: text('credential_public_cose').notNull(),
  userId: uuid('user_id').notNull(),
  credentialID: text('credential_id').notNull(),
  counter: integer('counter').notNull().default(sql`0`),
  deviceType: text('device_type').notNull(),
  backedUp: boolean('backed_up').notNull().default(sql`false`),
  transports: text('transports'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`ops.now()`),
  aaguid: text('aaguid'),
  // Not a Better Auth field: stamped when a sign-in with this passkey succeeds (L-AUTH).
  lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
})
export type AuthPasskey = typeof authPasskey.$inferSelect
export type NewAuthPasskey = typeof authPasskey.$inferInsert

/* The map Better Auth's Drizzle adapter is handed (`schema: authTables`). The keys are
   Better Auth's own model names; the values are the tables 0002_auth.sql created. P2's
   lib/auth/server.ts imports this rather than re-declaring the shapes, so there is exactly
   one description of the auth tables in the codebase. */
export const authTables = {
  user: authUser,
  session: authSession,
  account: authAccount,
  verification: authVerification,
  organization: authOrganization,
  member: authMember,
  invitation: authInvitation,
  // The model name the twoFactor plugin asks for (`twoFactorTable: 'twoFactor'`).
  twoFactor: authTwoFactor,
  // The `@better-auth/passkey` plugin's model (0111, Round 4 · Part 2). Harmless until the plugin
  // is configured: the adapter touches a model only when a plugin asks for it.
  passkey: authPasskey,
} as const
