/* Security notices (SECURITY-R1 SEC-034).

   Until this file there was not one: a password changed, a seat given away, a payout
   destination changed, an operator reading someone's account — and nobody was told. The
   people an event concerns now hear about it by email, through the outbox like every other
   message (lib/queries/auth/outbox.ts → the Mailer adapter → `ops.outbox_message`).

   ONE CALL PER EVENT, AFTER ITS AUDIT ROW.

     const ref = await audit('auth.password.change', `user:${session.userId}`)
     await notifySecurity({ event: 'password_changed', tenantId: null, subjectUserId: session.userId,
                            actorUserId: session.userId, auditRowId: ref })

   The rules, all of them fixed here so no caller can loosen one:
     · WHO is told is decided by the event (`SECURITY_EVENTS`), never by the caller — except
       `four_eyes_requested`, whose audience is whoever holds the approving verb
       (`meta.permission`) in `tenantId`.
     · Each recipient gets the mail in THEIR OWN locale (`auth.user.locale`), one outbox row
       each, keyed `sec:<auditRowId>:<recipient user id>` — a retried action queues nothing
       twice, and the row points at the audit event that caused it.
     · No mail carries a link to act on. It says what happened and when, and "if this wasn't
       you, open Exchange of AI yourself …" (the bodies are in messages/{en,tr}/mail.json under
       `mail.security.*`). A notice with a button is the shape of a phishing mail.
     · It cannot be switched off: there is no preference to read.
     · It NEVER fails the caller. The act has happened and been audited by the time this runs;
       a notice that could not be queued is logged loudly with the audit row it belongs to,
       and the call answers what it did. Refusing a password change because the outbox was
       down would trade a missing email for a person who cannot secure their account.

   The recipients are read as `app_staff` (the bootstrap role lib/queries/auth/sql.ts uses to
   read seats): the audience of a notice is not something the acting session may choose, and
   a customer seat cannot read another person's locale. Nothing but name, address, locale and
   role is read. */
import { createHash } from 'node:crypto'

import { clock } from '@/lib/clock'
import { stamp } from '@/lib/fmt'
import { log } from '@/lib/log'
import { PERMS, type Permission, type Role } from '@/lib/auth/roles'
import { enqueueOutbox, type OutboxMessage } from '@/lib/queries/auth/outbox'
import { asStaff, raw, rows } from '@/lib/queries/auth/sql'

/** Who, in the organisation, is told. `subject` is the person the event is about. */
export type Audience = 'subject' | 'owners' | 'admins' | 'finance' | 'verb_holders'

/** Every security event, its template (adapters/mock/templates.ts) and its audience. */
export const SECURITY_EVENTS = {
  new_sign_in: { template: 'security.new_sign_in', audience: ['subject'] },
  password_changed: { template: 'security.password_changed', audience: ['subject'] },
  sessions_ended: { template: 'security.sessions_ended', audience: ['subject'] },
  two_step_changed: { template: 'security.two_step_changed', audience: ['subject'] },
  password_attempts: { template: 'security.password_attempts', audience: ['subject'] },
  account_suspended: { template: 'security.account_suspended', audience: ['subject'] },
  member_invited: { template: 'security.member_invited', audience: ['subject', 'owners', 'admins'] },
  member_joined: { template: 'security.member_joined', audience: ['subject', 'owners', 'admins'] },
  member_removed: { template: 'security.member_removed', audience: ['subject', 'owners', 'admins'] },
  member_role_changed: { template: 'security.member_role_changed', audience: ['subject', 'owners', 'admins'] },
  // All owners — the one removed or demoted included (they are the subject).
  owner_changed: { template: 'security.owner_changed', audience: ['subject', 'owners'] },
  payout_change_requested: { template: 'security.payout_change_requested', audience: ['owners', 'admins', 'finance'] },
  payout_change_applied: { template: 'security.payout_change_applied', audience: ['owners', 'admins', 'finance'] },
  org_identity_changed: { template: 'security.org_identity_changed', audience: ['owners', 'admins'] },
  impersonation_started: { template: 'security.impersonation_started', audience: ['subject', 'owners'] },
  // 08 §6: the people who can approve it. `meta.permission` names the verb, `meta.kind` and
  // `meta.subjectRef` fill the existing template.
  four_eyes_requested: { template: 'four_eyes.requested', audience: ['verb_holders'] },
  // DECISIONS-SPEC D4 (W2-L8 sends it): the buyer-confirmation option turned on or off — every
  // owner and admin, whoever changed it.
  buyer_confirmation_changed: { template: 'security.buyer_confirmation_changed', audience: ['owners', 'admins'] },
  // W2-L1 (F1, ADR-0003 #9): an owner gave or took away `sign` / `buy` — every owner, the person
  // it concerns among them. `meta.byName` names who did it; `localized.<locale>.authority` names
  // the authority in each recipient's own words.
  authority_granted: { template: 'authority.granted', audience: ['subject', 'owners'] },
  authority_revoked: { template: 'authority.revoked', audience: ['subject', 'owners'] },
} as const satisfies Record<string, { template: string; audience: readonly Audience[] }>

export type SecurityEvent = keyof typeof SECURITY_EVENTS

/** The seat that runs an organisation, by its type (the same map as lib/actions/auth/guard.ts
 *  `ownerRoleOf`; an organisation only ever holds roles of its own type, 0100). */
const OWNER_ROLES: ReadonlySet<Role> = new Set<Role>(['owner', 'account_owner', 'ops_admin', 'index_admin', 'reader'])
const ADMIN_ROLES: ReadonlySet<Role> = new Set<Role>(['admin'])
const FINANCE_ROLES: ReadonlySet<Role> = new Set<Role>(['finance'])

export type SecurityNotice = {
  event: SecurityEvent
  /** The organisation whose owners, admins or finance seats are told; null for an event that
   *  concerns one person only (a sign-in, a password). */
  tenantId: string | null
  /** The person the event is about — whose sign-in, seat or account. Null when there is no
   *  account yet (an invitation to an address). */
  subjectUserId: string | null
  /** Who did it; null for the system. Only their name is used (`actorName`, `requestedBy`). */
  actorUserId: string | null
  /** The audit row that records the act. Keys the outbox rows. */
  auditRowId: string | null
  /** Event values the database cannot supply: `device` (new_sign_in), `memberEmail`
   *  (member_invited), `supportReason` (impersonation_started), `permission`, `kind`,
   *  `subjectRef` (four_eyes_requested). Pre-formatted strings; never a secret. */
  meta?: Readonly<Record<string, string | null | undefined>>
  /** Values that are WORDS, per recipient locale (the authority's name in an `authority.*` mail):
   *  merged over `meta` for each recipient in their own locale. Pre-formatted; never a secret. */
  localized?: Readonly<Partial<Record<'en' | 'tr', Readonly<Record<string, string>>>>>
}

export type NotifyResult = { queued: number; failed: number }

export type Person = { userId: string; name: string; email: string; locale: 'en' | 'tr' }
export type Seat = Person & { role: Role }

/** The reads and the one write, injectable so the rules above are testable without a database. */
export type NotifyDeps = {
  people(userIds: readonly string[]): Promise<Person[]>
  seats(tenantId: string): Promise<Seat[]>
  orgName(tenantId: string): Promise<string | null>
  enqueue(msg: OutboxMessage): Promise<{ outboxId: string | null }>
  /** Business-clock ISO instant, for the `time` the mail prints (the audit row's own clock). */
  nowIso(): string
}

function asLocale(v: unknown): 'en' | 'tr' {
  return v === 'tr' ? 'tr' : 'en'
}

const defaultDeps: NotifyDeps = {
  async people(userIds) {
    if (userIds.length === 0) return []
    const found = await asStaff(null, (tx) =>
      rows<{ id: string; name: string | null; email: string; locale: string | null }>(
        tx,
        // One text parameter, split in SQL: Drizzle expands a JS array into a parenthesised
        // list of parameters, which `any(…::uuid[])` cannot read. The ids are uuids already.
        raw`select id::text, name, auth.email_for_mail(id) as email, locale from auth."user" where id::text = any(string_to_array(${[...userIds].join(',')}, ','))`,
      ),
    )
    return found.map((r) => ({ userId: r.id, name: r.name ?? r.email, email: r.email, locale: asLocale(r.locale) }))
  },
  async seats(tenantId) {
    const found = await asStaff(null, (tx) =>
      rows<{ user_id: string; name: string | null; email: string; locale: string | null; role: Role }>(
        tx,
        raw`select m.user_id::text, u.name, auth.email_for_mail(u.id) as email, u.locale, m.role
              from auth.member m join auth."user" u on u.id = m.user_id
             where m.organization_id = ${tenantId}::uuid`,
      ),
    )
    return found.map((r) => ({ userId: r.user_id, name: r.name ?? r.email, email: r.email, locale: asLocale(r.locale), role: r.role }))
  },
  async orgName(tenantId) {
    const found = await asStaff(null, (tx) =>
      rows<{ name: string }>(tx, raw`select name from auth.organization where id = ${tenantId}::uuid`),
    )
    return found[0]?.name ?? null
  },
  enqueue: (msg) => enqueueOutbox(msg),
  nowIso: () => clock().iso(),
}

/** The seats of `tenantId` an audience names. */
function seatsFor(audience: readonly Audience[], seats: readonly Seat[], permission: Permission | null): Seat[] {
  return seats.filter(
    (s) =>
      (audience.includes('owners') && OWNER_ROLES.has(s.role)) ||
      (audience.includes('admins') && ADMIN_ROLES.has(s.role)) ||
      (audience.includes('finance') && FINANCE_ROLES.has(s.role)) ||
      (audience.includes('verb_holders') && permission !== null && (PERMS[s.role] ?? []).includes(permission)),
  )
}

/** The outbox key for one recipient. Without an audit row (the chain could not be written)
 *  the key is derived from everything the notice says and the instant, so a retry inside
 *  the same instant still queues once and two different notices never share a row. */
export function noticeKey(n: SecurityNotice, recipientUserId: string, nowIso: string): string {
  if (n.auditRowId) return `sec:${n.auditRowId}:${recipientUserId}`
  const digest = createHash('sha256')
    .update(JSON.stringify([n.event, n.tenantId, n.subjectUserId, n.actorUserId, n.meta ?? {}, nowIso]), 'utf8')
    .digest('hex')
    .slice(0, 24)
  return `sec:noaudit:${digest}:${recipientUserId}`
}

/** Queue the notice for everyone it concerns. Never throws (see above). */
export async function notifySecurity(n: SecurityNotice, deps: NotifyDeps = defaultDeps): Promise<NotifyResult> {
  const spec = SECURITY_EVENTS[n.event]
  if (!spec) {
    log.error('security.notify.unknown_event', { event: String(n.event), auditRowId: n.auditRowId })
    return { queued: 0, failed: 1 }
  }
  const audience: readonly Audience[] = spec.audience
  const meta = n.meta ?? {}
  if (!n.auditRowId) log.warn('security.notify.no_audit_row', { event: n.event })

  let recipients: Person[]
  let orgName: string | null = null
  let named: Map<string, string>
  let nowIso: string
  try {
    nowIso = deps.nowIso()
    const orgSeats = n.tenantId && audience.some((a) => a !== 'subject') ? await deps.seats(n.tenantId) : []
    orgName = n.tenantId ? await deps.orgName(n.tenantId) : null
    const permission = (meta.permission ?? null) as Permission | null
    const ids = [n.subjectUserId, n.actorUserId].filter((x): x is string => typeof x === 'string' && x !== '')
    const people = await deps.people([...new Set(ids)])
    named = new Map(people.map((p) => [p.userId, p.name]))

    const byId = new Map<string, Person>()
    if (audience.includes('subject') && n.subjectUserId) {
      const subject = people.find((p) => p.userId === n.subjectUserId)
      if (subject) byId.set(subject.userId, subject)
    }
    for (const s of seatsFor(audience, orgSeats, permission)) {
      if (!byId.has(s.userId)) byId.set(s.userId, { userId: s.userId, name: s.name, email: s.email, locale: s.locale })
    }
    recipients = [...byId.values()]
  } catch (e) {
    log.error('security.notify.recipients_failed', { event: n.event, auditRowId: n.auditRowId, error: e })
    return { queued: 0, failed: 1 }
  }

  const common: Record<string, string> = {
    time: stamp(nowIso),
    orgName: orgName ?? '—',
    memberName: (n.subjectUserId && named.get(n.subjectUserId)) || '—',
    actorName: (n.actorUserId && named.get(n.actorUserId)) || '—',
    requestedBy: (n.actorUserId && named.get(n.actorUserId)) || '—',
  }
  for (const [k, v] of Object.entries(meta)) if (typeof v === 'string' && k !== 'permission') common[k] = v

  let queued = 0
  let failed = 0
  for (const r of recipients) {
    try {
      await deps.enqueue({
        to: r.email,
        template: spec.template,
        locale: r.locale,
        vars: { ...common, ...(n.localized?.[r.locale] ?? {}), name: r.name },
        idempotencyKey: noticeKey(n, r.userId, nowIso),
        tenantId: n.tenantId,
      })
      queued++
    } catch (e) {
      failed++
      log.error('security.notify.enqueue_failed', { event: n.event, auditRowId: n.auditRowId, recipient: r.userId, error: e })
    }
  }
  return { queued, failed }
}
