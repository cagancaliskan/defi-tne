/* /admin/users — erasing a person's identity (SECURITY-R1 SEC-037, 25 Sep 2026).

   There was no way to act on an erasure request: no anonymisation, no deletion, and the audit
   chain is append-only by design (0012 revokes UPDATE and DELETE from every runtime role), so
   "delete the person" could not be answered without breaking the one record a regulator relies
   on. This answers it the way the chain allows. The chain never held the person's name or
   address — its rows carry `actor_user_id`, a uuid, and the hash covers that uuid — so the
   identity is erased where it lives and the uuid is left pointing at nobody:

     · `auth."user"`: the name becomes "Former member", the address `erased+<uuid>@invalid`
       (unique, and undeliverable by RFC 2606), no picture, no platform role, not verified,
       suspended and banned (`ban_reason = 'erased'`) so nothing can sign in as it;
     · every session, credential, seat and two-step secret of the person is deleted, with the
       verification tokens and the pending invitations sent to the old address;
     · their waitlist application is scrubbed to the same erased address, and the mail still
       addressed to them in the outbox is deleted.

   What stays, deliberately: every audit row (the chain verifies after the erasure — the test
   says so), the trading-prohibition records a regulator may ask for, and the uuid on the rows
   the person wrote. `register.member_name` resolves a non-member to NULL (0202), so the
   customer's audit view and its CSV show the role, never a name. The exact address never
   reached the chain: IPs there are coarse (SEC-037, lib/queries/auth/audit.ts), and the exact
   one lived only on the sessions deleted here. A right-of-access export is R2.

   Guarded like every other /admin/users act: `admin.users` (ops_admin), a step-up within ten
   minutes (SEC-011), never the operator's own account (`cannot_anonymise_self`), never the last
   owner of an organisation — nobody would be left to run it (`anonymise_last_owner`) — and never
   twice (`already_anonymised`). An owner who holds signing or buying authority IS erased (below). The row is written FIRST and required (SEC-033): an erasure
   that cannot be recorded does not happen. It names `user:<id>` and counts, never a value; and
   each organisation the person sat in gets a row on its own chain, with no address on it.

   THE FIRST ROW IS THE ATTEMPT, NOT THE ACT (SECURITY-R2 SEC2-053). That required row is written
   before the transaction, and the transaction can still be refused — the owner check under its
   lock, or 0101's `grants_live` trigger for a grant given in between. It used to read `{ seats,
   sessionsEnded: true }`, an erasure that had not happened. It now says `outcome: 'attempt'`; the
   guard's own row after the handler says how it ended (`ok`, or `refused` with the reason).

   AUTHORITY IS TAKEN AWAY FIRST (debt #50; 0109; ADR-0017). Erasure is a legal right, so it no
   longer waits on another owner: SEC2-053's up-front `anonymise_grants_live` refusal is gone. A
   person's live `sign` / `buy` grants are revoked by this operator with the reason
   `member_erased` (0109 admits that reason from app_staff and an active ops_admin only), each on
   its organisation's chain as `auth.member.revoke_authority`; the other owners of each organisation
   are told (`authority_revoked` — the copy addressed to the person themselves is in the outbox the
   erasure clears below); and only then are the seats deleted, which 0101's seat trigger now
   admits. A grant given between the revocation and the deletion still meets that trigger and
   answers `anonymise_grants_live` ("try again"); one given after the up-front owner check and a
   seat change that makes the person the last owner leave the grants revoked and the erasure refused
   — the safe side, and the attempt row says it was tried.

   A PERSONAL ACCOUNT GOES WITH THE PERSON (Round 4 · Part 3, 0048/0105/0116). Its one seat is the person's for ever
   and nobody else could run it, so it is not a last-owner refusal: the seat goes like any other, the account is left
   with none, and the invoice details that held the person's own TCKN (core.tenant_tax_identity, 0114) are deleted —
   0116 admits exactly that row to the staff role. A company's VKN stays with the company. */
'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { adminCode, guarded, ok, Refused } from './guard'
import { requireStepUp } from '@/lib/auth/step-up'
import { clock } from '@/lib/clock'
import { authSql } from '@/lib/db/client'
import { newId } from '@/lib/ids'
import { asAdmin, raw, rows } from '@/lib/queries/admin/sql'
import { handlerAuditMeta } from '@/lib/auth/handler-audit'
import { authorityWords } from '@/lib/actions/auth/authority-words'
import { AUTHORITY_GRANTS, type AuthorityGrant } from '@/lib/auth/roles'
import { notifySecurity } from '@/lib/notify/security'
import { writeAudit } from '@/lib/queries/auth/audit'
import { routes } from '@/lib/routes'
import type { AdminActionState } from '@/components/admin/action-state'
import type { AppSession } from '@/lib/auth/session'

/* Not exported: a `"use server"` module may export async functions only (Next refuses the
   build otherwise), and each export is a public endpoint besides. */

/** The name an erased person is shown under. Data, not copy: it is what `auth."user".name`
 *  holds, the same in every locale, like any other stored name. */
const ERASED_NAME = 'Former member'

/** `erased+<uuid>@invalid` — `.invalid` is reserved (RFC 2606): no mail can ever reach it. */
function erasedAddress(): string {
  return `erased+${newId()}@invalid`
}

/** True for an address this action wrote. */
function isErasedAddress(email: string): boolean {
  return /^erased\+[0-9a-f-]{36}@invalid$/i.test(email)
}

const AnonymiseInput = z.object({ userId: z.string().uuid(), idempotencyKey: z.string().min(8) })

function userResource(form: FormData): string | undefined {
  const id = form.get('userId')
  return typeof id === 'string' && z.string().uuid().safeParse(id).success ? `user:${id}` : undefined
}

/** A seat whose role list names `owner` — the same reading every roster query uses. */
const OWNER_SEAT = raw`exists (select 1 from unnest(string_to_array(m.role, ',')) r(role) where trim(r.role) = 'owner')`

/** 0101's refusal of a seat change while the owner holds a live authority grant — after the
 *  revocation below, only a grant given in between (debt #50). */
function isGrantsLive(e: unknown): boolean {
  return typeof e === 'object' && e !== null && String((e as { message?: unknown }).message ?? '').startsWith('grants_live')
}

type ErasedGrant = { id: string; tenant_id: string; authority: string }

/** Takes away every live authority grant the person holds, as this operator, with the reason
 *  `member_erased` (0109) — one transaction, so a grant is either revoked with its siblings or not
 *  at all. Each grant gets its row on its organisation's chain (the operator by id, no address,
 *  SEC-037), and each organisation's owners are told once, in their own locale, which authority
 *  went. Answers nothing: the erasure goes on whatever the notices do (lib/notify/security.ts never
 *  throws). */
async function revokeForErasure(session: AppSession, userId: string): Promise<void> {
  const revoked = await asAdmin(session, (tx) =>
    rows<ErasedGrant>(
      tx,
      raw`update core.member_grant
             set revoked_by = ${session.userId}::uuid, revoked_at = ops.now(), revoke_reason = 'member_erased'
           where user_id = ${userId}::uuid and revoked_at is null
       returning id::text, tenant_id::text, authority`,
    ),
  )
  const byTenant = new Map<string, ErasedGrant[]>()
  for (const g of revoked) byTenant.set(g.tenant_id, [...(byTenant.get(g.tenant_id) ?? []), g])
  for (const [tenantId, list] of byTenant) {
    let ref: string | null = null
    for (const g of list) {
      ref = await writeAudit({
        tenantId,
        actorUserId: session.userId,
        actorRole: session.role,
        action: 'auth.member.revoke_authority',
        resource: `member_grant:${g.id}`,
        ip: null,
        meta: { member: userId, authority: g.authority, reason: 'member_erased' },
      })
    }
    const words = list.map((g) => g.authority).filter((a): a is AuthorityGrant => (AUTHORITY_GRANTS as readonly string[]).includes(a))
    await notifySecurity({
      event: 'authority_revoked',
      tenantId,
      subjectUserId: userId,
      actorUserId: session.userId,
      auditRowId: ref,
      meta: { byName: session.name },
      localized: authorityWords(words),
    })
  }
}

export async function anonymiseUserAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  return guarded({ action: 'admin.users.anonymise', permission: 'admin.users', schema: AnonymiseInput, form, resource: userResource(form) }, async ({ session, input }) => {
    if (input.userId === session.userId) throw new Refused(adminCode('cannot_anonymise_self'))
    requireStepUp(session)

    const sql = authSql()
    const found = await sql<{ email: string }[]>`select email from auth."user" where id = ${input.userId}`
    if (found.length === 0) throw new Refused('not_found')
    const oldEmail = found[0].email
    if (isErasedAddress(oldEmail)) throw new Refused(adminCode('already_anonymised'))

    // A personal account (0048) is the person: its one seat is theirs for ever (0105), nobody else
    // could run it, and the account goes dark with them — so it is never a "last owner" refusal.
    const { seats, grants } = await asAdmin(session, async (tx) => ({
      seats: await rows<{ organization_id: string; sole_owner: boolean; personal: boolean }>(
        tx,
        raw`select m.organization_id::text,
                   (${OWNER_SEAT} and t.account_kind is distinct from 'personal' and not exists (
                      select 1 from auth.member o
                       where o.organization_id = m.organization_id and o.user_id <> m.user_id
                         and exists (select 1 from unnest(string_to_array(o.role, ',')) r(role) where trim(r.role) = 'owner'))) as sole_owner,
                   coalesce(t.account_kind = 'personal', false) as personal
              from auth.member m
              left join core.tenant t on t.id = m.organization_id
             where m.user_id = ${input.userId}::uuid`,
      ),
      grants: await rows<{ n: number }>(
        tx,
        raw`select count(*)::int as n from core.member_grant where user_id = ${input.userId}::uuid and revoked_at is null`,
      ),
    }))
    if (seats.some((s) => s.sole_owner)) throw new Refused(adminCode('anonymise_last_owner'))
    const personalIds = seats.filter((s) => s.personal).map((s) => s.organization_id)

    // SEC-033: the row first, and required — as the ATTEMPT (SEC2-053). Counts and the resource,
    // never the name or address; the guard's row after the handler records how it ended.
    await writeAudit({
      tenantId: session.organizationId,
      actorUserId: session.userId,
      action: 'admin.users.anonymise',
      resource: `user:${input.userId}`,
      ip: session.ip,
      meta: handlerAuditMeta(session, { outcome: 'attempt', seats: seats.length, grants: grants[0]?.n ?? 0 }),
      required: true,
    })

    // Debt #50: the person's authority goes first, each grant recorded on its organisation's chain
    // and its other owners told — then the seats can go (0101's trigger admits a seat with none).
    await revokeForErasure(session, input.userId)

    const erased = erasedAddress()
    const at = clock().iso()
    try {
      await sql.begin(async (tx) => {
        // The owner check again, under a lock on every seat of the person's organisations: two
        // erasures (or an erasure and a role change, SEC-068) must not leave an organisation
        // with no owner between them. A personal account is exempt (its kind never changes, 0048),
        // by the ids read above as staff — nothing in this transaction reads core.*.
        await tx`select 1 from auth.member where organization_id in (select organization_id from auth.member where user_id = ${input.userId}) for update`
        const lastOwner = await tx<{ n: number }[]>`
          select count(*)::int as n from auth.member m
           where m.user_id = ${input.userId}
             and m.organization_id <> all(${personalIds}::uuid[])
             and exists (select 1 from unnest(string_to_array(m.role, ',')) r(role) where trim(r.role) = 'owner')
             and not exists (select 1 from auth.member o
                              where o.organization_id = m.organization_id and o.user_id <> m.user_id
                                and exists (select 1 from unnest(string_to_array(o.role, ',')) r(role) where trim(r.role) = 'owner'))`
        if ((lastOwner[0]?.n ?? 0) > 0) throw new Refused(adminCode('anonymise_last_owner'))

        await tx`
          update auth."user"
             set name = ${ERASED_NAME}, email = ${erased}, email_verified = false, image = null, role = null,
                 status = 'suspended', banned = true, ban_reason = 'erased', ban_expires = null,
                 two_factor_enabled = false, updated_at = ${at}::timestamptz
           where id = ${input.userId}`
        await tx`delete from auth.session where user_id = ${input.userId} or impersonated_by = ${input.userId}`
        await tx`delete from auth.account where user_id = ${input.userId}`
        await tx`delete from auth.two_factor where user_id = ${input.userId}`
        await tx`delete from auth.member where user_id = ${input.userId}`
        // Reset links and two-step challenges carry the user id as their value; address checks key on the address.
        await tx`delete from auth.verification where value like ${`%${input.userId}%`} or lower(identifier) = lower(${oldEmail})`
        await tx`delete from auth.invitation where lower(email) = lower(${oldEmail}) and status = 'pending'`
      })
    } catch (e) {
      // 0101's trigger, for a grant given after the revocation above: a refusal, not an error.
      if (isGrantsLive(e)) throw new Refused(adminCode('anonymise_grants_live'))
      throw e
    }

    // Outside auth.*: the application's own copies of the address, as the staff role that owns them.
    await asAdmin(session, async (tx) => {
      await rows(
        tx,
        raw`update core.waitlist_entry
               set email = ${erased}, company = null, corporate_domain = null, note = null, rejected_reason = null
             where lower(email) = lower(${oldEmail})`,
      )
      await rows(tx, raw`delete from ops.outbox_message where lower(to_address) = lower(${oldEmail})`)
      /* Fix round (verifier 3 #8): the three other places the person's name or address lived.
         · a consent authority naming them (by their user id, or the address) is taken off the
           register and scrubbed to the erased shape — 0304's trigger admits exactly that change
           on a verified authority, and nothing else (a tenant reads these columns, 0020);
         · a provider contact the desk kept under the same address;
         · the alert deliveries addressed to them (1002 §4 lets the staff role write only the
           erased address there). */
      await rows(
        tx,
        raw`update market.consent_authority
               set person_name = ${ERASED_NAME}, email = ${erased}, active = false
             where provider_user_id = ${input.userId}::uuid or lower(email) = lower(${oldEmail})`,
      )
      await rows(
        tx,
        raw`update desk.provider_contact set person_name = ${ERASED_NAME}, email = ${erased}, note = null
             where lower(email) = lower(${oldEmail})`,
      )
      await rows(tx, raw`update register.alert_delivery set recipient = ${erased} where lower(recipient) = lower(${oldEmail})`)
      /* Round 4 · Part 3 (lane L5, 0053): the e-signature's signer rows keep the name the envelope named the person
         by (the document page's "Signed by …"). No runtime role writes core.esign_*, so the definer copies the erased
         name auth."user" now holds onto them; the signatures, their hashes and their audit rows stand. */
      await rows(tx, raw`select core.esign_signer_erase(${input.userId}::uuid)`)
      /* Round 4 · Part 3 (lane L9, 0114/0116): a personal account's invoice details hold the person's own TCKN. It
         goes with the person — 0116's policy admits exactly that row to this role; a company's VKN stays with the
         company. The ids as one text parameter: Drizzle spreads an array into a list (lib/queries/thread.ts). */
      await rows(
        tx,
        raw`delete from core.tenant_tax_identity
             where tax_id_kind = 'tckn'
               and tenant_id = any(coalesce(string_to_array(nullif(${personalIds.join(',')}, ''), ',')::uuid[], '{}'::uuid[]))`,
      )
    })

    // Each organisation the person sat in reads it on its own chain: who erased whom, by id. The
    // operator is not a member there, so the row carries no address (SEC-037).
    for (const seat of seats) {
      await writeAudit({
        tenantId: seat.organization_id,
        actorUserId: session.userId,
        actorRole: session.role,
        action: 'admin.users.anonymise',
        resource: `user:${input.userId}`,
        ip: null,
        meta: { outcome: 'ok' },
      })
    }

    revalidatePath(routes.admin.orgs)
    return ok('anonymised', `user:${input.userId}`)
  })
}
