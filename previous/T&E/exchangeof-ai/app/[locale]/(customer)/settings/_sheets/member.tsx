/* People › one member or one invitation — `?section=people&sheet=member&id=<user or invitation id>`
   (W4-L2, 26 Sep 2026; w4-settings-front.md §2.4, §4.4; DESIGN-DIRECTION T3, X2 "Medium").

   A record sheet. The title is the person (or the invited address), and only the name; the one
   chip, an exception only (Invited, Suspended; "Active" is never drawn), is the status line under
   it (Round 4 · polish §1.9). Then the facts in words (address,
   role and its one sentence, joined or expires, what an owner also does), then what may be done:

     · Change role — the role presets of the account's experience (Round 3 · Stage 3;
       components/settings/role-presets.ts: Owner · Trader · Viewer and "More roles…", or all nine
       in four groups for Departments) and its submit, offering only roles the reader may give (an
       administrator is never offered Owner, `owner_by_owner_only`, nor Seller, Buyer or Trader);
     · Department — in the Departments experience, the person's department or "No department"
       (lib/actions/settings/departments.ts `setMemberDepartmentAction`);
     · Reset two-step sign-in… — only where it would do something: not the reader's own seat,
       a seat the reader may touch, and two-step sign-in is ON for that person (SEC-011);
     · Remove access… / Revoke… — in the sheet's More fold (X2 "Medium"), behind a confirmation
       that states the consequence.

   Nobody is offered their own role or their own removal (ADR-0003 #9 rule 5): the reader's own
   seat says so in one sentence. An owner's seat seen by a seat that is not an owner says whose it
   is ("Only an owner can make, change or remove an owner."). Opens only for a seat that manages
   members — for anyone else the table's rows are not links, and a pasted URL opens nothing. An
   id that is not this organisation's member or pending invitation answers one sentence (200). */
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { Fold } from '@/components/app/fold'
import { KeyValueList } from '@/components/app/key-value-list'
import { RouteSheet } from '@/components/app/route-sheet'
import { roleGloss, roleName } from '@/components/admin/glosses'
import { impersonationRefusal } from '@/components/auth/impersonation-refusal'
import { RemoveMemberButton, ResetTwoStepButton, RevokeInvitationButton } from '@/components/auth/settings-forms'
import { StateChip } from '@/components/figure/state-chip'
import { userStatusTone } from '@/components/figure/state-groups'
import { Stamp } from '@/components/figure/stamp'
import { MemberDepartmentForm, PresetChangeRoleForm } from '@/components/settings/people-forms'
import { departmentRefusalLabels, rolePickerLabels, seatRefusalLabels } from '@/components/settings/people-labels'
import { behindMore, rolePresets } from '@/components/settings/role-presets'
import { commonLabels, type SettingsSectionProps } from '@/components/settings/section-kit'
import { assignableRoles, authoritySeatRefusal } from '@/lib/actions/auth/guard'
import { twoStepEnabled } from '@/lib/auth/mfa'
import { pendingInvitations, seatsOf } from '@/lib/queries/auth/tenant'
import { departmentsOf, memberDepartmentsOf } from '@/lib/queries/settings/people'
import { experienceOfAudience, settingsHref } from '@/lib/settings/sections'

export async function MemberSheet({ locale, session, tenant, can, audience, id }: SettingsSectionProps & { id: string }) {
  const [s, a, adm, labels] = await Promise.all([
    getTranslations({ locale, namespace: 'settings' }),
    getTranslations({ locale, namespace: 'auth' }),
    getTranslations({ locale, namespace: 'admin' }),
    commonLabels(locale),
  ])
  const mayWrite = can('settings.members.write')
  const refused = await impersonationRefusal({
    session,
    can,
    permission: 'settings.members.write',
    action: 'auth.member.update_role',
    resource: settingsHref('people', { sheet: 'member', id }),
    labels: labels.refusal,
  })
  if (!mayWrite && !refused) return null

  const [seats, invitations] = await Promise.all([
    seatsOf(tenant.tenantId, { emails: 'all', viewerId: session.userId }),
    mayWrite ? pendingInvitations(tenant.tenantId) : Promise.resolve([]),
  ])
  const seat = seats.find((x) => x.userId === id) ?? null
  const invitation = seat ? null : (invitations.find((x) => x.id === id) ?? null)
  const viewer = { role: session.role, orgType: tenant.orgType }
  /* An owner's seat is an owner's to change, and so is a signing or buying officer's (SECURITY-R2
     SEC2-002, `officer_by_owner_only`): the choices are `assignableRoles`, and a seat whose role
     the reader may not touch says whose it is instead. */
  const seatRefusal = (role: string) => authoritySeatRefusal(viewer, [role])
  const mayTouch = (role: string) => seatRefusal(role) === null
  const experience = experienceOfAudience(audience)
  const presets = rolePresets(experience, assignableRoles(viewer))
  const closeHref = settingsHref('people')
  const frame = (title: string, chip: ReactNode, body: ReactNode) => (
    <RouteSheet
      kind="member"
      id={id}
      closeHref={closeHref}
      title={title}
      status={chip}
      description={title}
      descriptionHidden
      closeLabel={labels.close}
    >
      <div data-template="record" data-settings-sheet="member" className="flex flex-col gap-4">
        {body}
      </div>
    </RouteSheet>
  )

  /* ── not this organisation's ─────────────────────────────────────────────────────────── */
  if (!seat && !invitation) {
    return frame(
      s('people.members'),
      null,
      <p className="m-0 text-body" data-sheet-nothing="" data-member-gone="">
        {adm('shared.refused.not_found')}
      </p>,
    )
  }

  /* ── an invitation ───────────────────────────────────────────────────────────────────── */
  if (invitation) {
    const role = invitation.role ?? 'viewer'
    return frame(
      invitation.email,
      <StateChip code="invited" gloss={s('people.invitedChip')} tone="progress" />,
      <>
        <KeyValueList
          items={[
            { label: s('members.tableRole'), value: roleName(adm, role), description: roleGloss(adm, role) },
            { label: s('members.inviteExpires'), value: <Stamp iso={invitation.expiresAt} mode="date" /> },
          ]}
        />
        {refused ?? (
          <Fold name="more" summary={labels.fold.more}>
            <RevokeInvitationButton
              locale={locale}
              invitationId={invitation.id}
              label={s('members.inviteRevokeSubmit')}
              pendingLabel={a('shared.submitting')}
              labels={{
                confirm: {
                  title: s('members.inviteRevokeTitle'),
                  consequence: s('members.inviteRevokeConsequence'),
                  trigger: s('members.inviteRevoke'),
                  cancel: s('members.inviteRevokeCancel'),
                },
                revoked: s('members.inviteRevoked'),
                fallback: a('shared.genericError'),
                refusal: labels.refusal,
              }}
            />
          </Fold>
        )}
      </>,
    )
  }

  /* ── a member ────────────────────────────────────────────────────────────────────────── */
  if (!seat) return null
  const m = seat
  const self = m.userId === session.userId
  const touchable = !self && mayTouch(m.role)
  const resettable = mayWrite && touchable ? await twoStepEnabled(m.userId).catch(() => false) : false
  const sign = m.grants.some((g) => g.authority === 'sign')
  const buy = m.grants.some((g) => g.authority === 'buy')
  const alsoLine = sign && buy ? s('members.authority.readOnlyBoth') : sign ? s('members.authority.sign.readOnly') : buy ? s('members.authority.buy.readOnly') : null
  const chip = m.status === 'active' ? null : <StateChip code={m.status} gloss={adm(`users.statusShort.${m.status}`)} tone={userStatusTone(m.status)} />
  const [picker, seatWords] = await Promise.all([rolePickerLabels(locale, presets), seatRefusalLabels(locale, labels.refusal)])
  /* The person's department (0107), in the Departments experience only: a select of the live
     departments and "No department". The reader's own row too — a department is a label, not a
     role, so placing yourself is no self-promotion. */
  const departments = experience === 'departments' && mayWrite ? await departmentsOf(tenant.tenantId) : []
  const placed = departments.length > 0 ? ((await memberDepartmentsOf(tenant.tenantId)).get(m.userId) ?? 'none') : 'none'
  const departmentForm =
    departments.length > 0 && !refused ? (
      <MemberDepartmentForm
        locale={locale}
        memberUserId={m.userId}
        current={placed}
        options={[...departments.map((d) => ({ value: d.id, label: d.name })), { value: 'none', label: s('people.noDepartment') }]}
        labels={{
          ...(await departmentRefusalLabels(locale, labels.refusal)),
          field: s('departments.memberField'),
          submit: s('departments.assign'),
          submitting: a('shared.submitting'),
          assigned: s('departments.assigned'),
        }}
      />
    ) : null

  return frame(
    m.name,
    chip,
    <>
      {/* The reason nothing is offered, when nothing is: the reader's own seat, or an owner's seat
          seen by a seat that is not an owner (T3: exactly one filled button, or a reason). */}
      {self ? (
        <p className="m-0 text-body" data-sheet-nothing="">
          {s('members.selfChange')}
        </p>
      ) : !mayTouch(m.role) ? (
        <p className="m-0 text-body" data-sheet-nothing="">
          {seatRefusal(m.role) === 'officer_by_owner_only' ? s('members.officerByOwner') : s('members.ownerByOwner')}
        </p>
      ) : null}
      <KeyValueList
        items={[
          ...(m.email ? [{ label: s('members.tableEmail'), value: m.email }] : []),
          { label: s('members.tableRole'), value: roleName(adm, m.role), description: roleGloss(adm, m.role) },
          { label: s('members.tableJoined'), value: <Stamp iso={m.joinedAt} mode="date" /> },
          ...(alsoLine ? [{ label: s('people.sellBuy'), value: alsoLine }] : []),
        ]}
      />
      {departmentForm}
      {refused ??
        (touchable ? (
          <>
            <PresetChangeRoleForm
              locale={locale}
              memberUserId={m.userId}
              currentRole={m.role}
              presets={presets}
              moreOpen={behindMore(presets, m.role)}
              picker={{ ...picker, legend: s('members.changeRole') }}
              labels={{
                ...seatWords,
                submit: s('members.changeRole'),
                submitting: a('shared.submitting'),
                changed: s('members.roleChanged'),
                lastOwner: s('members.lastOwner'),
              }}
            />
            <Fold name="more" summary={labels.fold.more}>
              <div className="flex flex-col gap-3">
                {resettable ? (
                  <ResetTwoStepButton
                    locale={locale}
                    memberUserId={m.userId}
                    labels={{
                      submit: s('members.resetTwoStepSubmit'),
                      submitting: a('shared.submitting'),
                      done: s('members.twoStepReset'),
                      ownerByOwner: s('members.ownerByOwner'),
                      fallback: a('shared.genericError'),
                      confirm: {
                        title: s('members.resetTwoStepTitle'),
                        consequence: s('members.resetTwoStepConsequence'),
                        trigger: s('members.resetTwoStep'),
                        cancel: s('members.resetTwoStepCancel'),
                      },
                      refusal: labels.refusal,
                    }}
                  />
                ) : null}
                <RemoveMemberButton
                  locale={locale}
                  memberUserId={m.userId}
                  labels={{
                    submit: s('members.removeSubmit'),
                    submitting: a('shared.submitting'),
                    removed: s('members.removed'),
                    lastOwner: s('members.lastOwner'),
                    ownerByOwner: s('members.ownerByOwner'),
                    fallback: a('shared.genericError'),
                    confirm: {
                      title: s('members.removeTitle'),
                      consequence: s('members.removeConfirm'),
                      trigger: s('members.remove'),
                      cancel: s('members.removeCancel'),
                    },
                    refusal: labels.refusal,
                  }}
                />
              </div>
            </Fold>
          </>
        ) : null)}
    </>,
  )
}
