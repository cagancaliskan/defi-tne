/* /admin/mocks — the adapter control panel (P5I brief build item 1; docs/design/mocks.md).
   Every `mock.*` table (and `ops.outbox_message` / `ops.internal_alert`) is granted to
   `app_login` directly, NOT `app_staff` (1201_mock_state.sql:257) — these tables stand in
   for systems outside T&E, read/written outside the caller's `withSession` transaction
   the same way the adapters themselves write them (`adapters/mock/db.ts`'s header). So
   this file reads through `mockSql()`, not `asAdmin`/`withStaff`.

   The secret table's `material` column is never selected — name, prefix, timestamps only,
   per this package's own brief ("secret store entries (names only)").

   NOR IS A LINK'S SECRET (Wave 0 round 4; verdict3-0 #1, verdict3-1 #1). An outbox body is
   the mail a person would have received, and two of those mails carry the key to an account:
   the password-reset link and the invitation link. This panel is an ops_admin's, and
   `request-password-reset` is public — so the panel was a way to become any user, the owner
   and head_compliance included, and complete a four-eyes change alone. The token is masked
   before the row is written (`enqueueOutbox`, lib/queries/auth/outbox.ts); every subject and
   body is masked again here, on the way out, so a row written before that — or by any other
   writer of `ops.outbox_message` — never reaches the page with its key in it.
   tests/perimeter/outbox-no-secrets.test.ts asks for a reset and reads this function.

   NOR A WHOLE ADDRESS (SECURITY-R2 SEC2-048; lens LP2-07). /admin/users and /admin/orgs show
   every address as its first character and its domain, and the whole one only through the
   audited reveal. The outbox listed every addressee whole, so this panel was the reveal with no
   reason. `to_address` is masked here the same way (`maskAddress`). The bodies stay — the panel is
   non-production, it is how a tester reads a mock mail, and their links are already masked.

   NOR COMPLIANCE'S PAGES (SEC2-014). The internal alerts listed here leave out the titles only
   compliance reads (`COMPLIANCE_ALERT_TITLES`, lib/queries/compliance/alerts.ts). */
import { mockSql } from '@/adapters/mock/panel'
import { mockFlagState, type MockFlag } from '@/adapters'
import { permits } from '@/lib/auth/roles'
import { getSession, type AppSession } from '@/lib/auth/session'
import { redactSecretLinks } from '@/lib/queries/auth/redact-links'
import { asStaff, raw, rows } from '@/lib/queries/auth/sql'
import { log } from '@/lib/log'
import { COMPLIANCE_ALERT_TITLES } from '@/lib/queries/compliance/alerts'
import { toIso } from './sql'

/** An address as every admin list shows it: its first character and its domain
 *  (`d•••@northwind.example`) — the same cut lib/queries/admin/{users,orgs}.ts make in SQL. A
 *  value with no `@` (a pager recipient, a phone) keeps its first character only. */
export function maskAddress(address: string): string {
  const at = address.indexOf('@')
  if (at < 0) return address.length === 0 ? '' : `${address.slice(0, 1)}•••`
  return `${address.slice(0, Math.min(1, at))}•••@${address.slice(address.lastIndexOf('@') + 1)}`
}

/* WHO THE PANEL IS READ FOR (SECURITY-R1 SEC-016, fix round; verifier 3 #1). The page called
   `mockPanel()` before its frame's gate and with no session at all, so every visitor who reached
   /admin/mocks — signed out included — ran eight reads of the outbox (every mail's addressee and
   body), the internal alerts, the KYB cases and the sanctions list. The page gate is Wave 1's
   (and a production 404); this is the belt: without an `admin.mocks` seat the panel is EMPTY —
   empty, not thrown, so the page still renders its frame's refusal as it always did. Checked
   from the role catalogue: a te_staff seat whose role fits and holds the verb, not held, not
   impersonated. */
export function mayReadMocks(session: Pick<AppSession, 'orgType' | 'role' | 'hold' | 'impersonatedBy'> | null): boolean {
  if (!session || session.orgType !== 'te_staff' || session.role === null) return false
  if (session.hold || session.impersonatedBy) return false
  return permits(session, 'admin.mocks')
}

function emptyPanel(): MockPanel {
  return { flags: mockFlagState(), secrets: [], kybCases: [], sanctionsList: [], esignEnvelopes: [], payments: [], invoices: [], outbox: [], internalAlerts: [] }
}

export type MockPanel = {
  flags: Record<MockFlag, boolean>
  secrets: { name: string; prefix: string; createdAt: string | null; rotatedAt: string | null; revokedAt: string | null }[]
  kybCases: { id: string; legalName: string; jurisdiction: string; tier: string; status: string; startedAt: string | null }[]
  sanctionsList: { list: string; entryName: string; country: string | null; listVersion: string; addedAt: string | null }[]
  esignEnvelopes: { id: string; title: string; state: string; signedAt: string | null; declinedReason: string | null; createdAt: string | null }[]
  payments: { id: string; buyerAccount: string; amount: string; currency: string; state: string; holdUntil: string | null; deadline: string | null; collectedAt: string | null }[]
  invoices: { id: string; number: string; customer: string; amount: string; currency: string; issuer: string; status: string; issuedAt: string | null }[]
  /** `toAddress` is masked (`maskAddress`): the whole address is the audited reveal's alone. */
  outbox: { id: string; channel: string; toAddress: string; locale: string; template: string | null; subject: string; body: string; queuedAt: string | null; sentAt: string | null }[]
  internalAlerts: { id: string; severity: number; title: string; body: string; subjectRef: string | null; pagedAt: string | null; acknowledgedAt: string | null }[]
}

/** The panel for `session` — the caller's own session when none is passed. */
export async function mockPanel(session?: AppSession | null): Promise<MockPanel> {
  const reader = session === undefined ? await getSession() : session
  if (!mayReadMocks(reader)) return emptyPanel()
  const sql = mockSql()

  const [secrets, kybCases, sanctionsList, esignEnvelopes, payments, invoices, outbox, internalAlerts] = await Promise.all([
    sql<{ name: string; prefix: string; created_at: string; rotated_at: string | null; revoked_at: string | null }[]>`
      select name, prefix, created_at::text, rotated_at::text, revoked_at::text from mock.secret order by created_at desc limit 50`,
    sql<{ id: string; legal_name: string; jurisdiction: string; tier: string; status: string; started_at: string }[]>`
      select id, legal_name, jurisdiction, tier, status, started_at::text from mock.kyb_case order by started_at desc limit 50`,
    sql<{ list: string; entry_name: string; country: string | null; list_version: string; added_at: string }[]>`
      select list, entry_name, country, list_version, added_at::text from mock.sanctions_list order by list, entry_name limit 50`,
    // The first-party e-signature's own envelopes (0053; lane L5) — the application's record, read as staff, not a mock.
    asStaff(null, (tx) =>
      rows<{ id: string; title: string; state: string; signed_at: string | null; declined_reason: string | null; created_at: string }>(
        tx,
        raw`select id::text as id, title, state, signed_at::text as signed_at, declined_reason, created_at::text as created_at
              from core.esign_envelope order by created_at desc limit 50`,
      ),
    ).catch((e: unknown) => {
      // A Test tools panel: an unreadable list is logged and shown empty, never a failed page.
      log.error('admin.mocks.esign_unreadable', { error: e })
      return [] as { id: string; title: string; state: string; signed_at: string | null; declined_reason: string | null; created_at: string }[]
    }),
    sql<{ id: string; buyer_account: string; amount: string; currency: string; state: string; hold_until: string | null; deadline: string | null; collected_at: string }[]>`
      select id, buyer_account, amount::text, currency, state, hold_until::text, deadline::text, collected_at::text from mock.payment order by collected_at desc limit 50`,
    sql<{ id: string; number: string; customer: string; amount: string; currency: string; issuer: string; status: string; issued_at: string }[]>`
      select id, number, customer, amount::text, currency, issuer, status, issued_at::text from mock.invoice order by issued_at desc limit 50`,
    sql<{ id: string; channel: string; to_address: string; locale: string; template: string | null; subject: string; body: string; queued_at: string; sent_at: string | null }[]>`
      select id, channel::text, to_address, locale, template, subject, body, queued_at::text, sent_at::text from ops.outbox_message order by queued_at desc limit 50`,
    sql<{ id: string; severity: number; title: string; body: string; subject_ref: string | null; paged_at: string; acknowledged_at: string | null }[]>`
      select id, severity, title, body, subject_ref, paged_at::text, acknowledged_at::text from ops.internal_alert
       where title not in ${sql([...COMPLIANCE_ALERT_TITLES])}
       order by paged_at desc limit 50`,
  ])

  return {
    flags: mockFlagState(),
    secrets: secrets.map((r) => ({ name: r.name, prefix: r.prefix, createdAt: toIso(r.created_at), rotatedAt: toIso(r.rotated_at), revokedAt: toIso(r.revoked_at) })),
    kybCases: kybCases.map((r) => ({ id: r.id, legalName: r.legal_name, jurisdiction: r.jurisdiction, tier: r.tier, status: r.status, startedAt: toIso(r.started_at) })),
    sanctionsList: sanctionsList.map((r) => ({ list: r.list, entryName: r.entry_name, country: r.country, listVersion: r.list_version, addedAt: toIso(r.added_at) })),
    esignEnvelopes: esignEnvelopes.map((r) => ({ id: r.id, title: r.title, state: r.state, signedAt: toIso(r.signed_at), declinedReason: r.declined_reason, createdAt: toIso(r.created_at) })),
    payments: payments.map((r) => ({ id: r.id, buyerAccount: r.buyer_account, amount: r.amount, currency: r.currency, state: r.state, holdUntil: toIso(r.hold_until), deadline: toIso(r.deadline), collectedAt: toIso(r.collected_at) })),
    invoices: invoices.map((r) => ({ id: r.id, number: r.number, customer: r.customer, amount: r.amount, currency: r.currency, issuer: r.issuer, status: r.status, issuedAt: toIso(r.issued_at) })),
    outbox: outbox.map((r) => ({ id: r.id, channel: r.channel, toAddress: maskAddress(r.to_address), locale: r.locale, template: r.template, subject: redactSecretLinks(r.subject), body: redactSecretLinks(r.body), queuedAt: toIso(r.queued_at), sentAt: toIso(r.sent_at) })),
    internalAlerts: internalAlerts.map((r) => ({ id: r.id, severity: r.severity, title: r.title, body: r.body, subjectRef: r.subject_ref, pagedAt: toIso(r.paged_at), acknowledgedAt: toIso(r.acknowledged_at) })),
  }
}
