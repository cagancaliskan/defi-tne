/* Settings › People (W4-L2, 26 Sep 2026; w4-settings-front.md §4.4, §4.5; DESIGN-DIRECTION T5).

   Replaces /settings/members and /settings/roles. Two groups:

     · SELLING AND BUYING — who signs and who buys for the organisation, as NAMES (officers and
       owners holding a grant: `authorityHoldersOf`), "Nobody yet" when nobody; [Change] opens
       the authority sheet for a seat that may give authority (owners). Then the buyer-
       confirmation option (W2-L8's <BuyerConfirmationSetting>, unchanged, by its J15 rule).
     · MEMBERS — one table, three columns (Person, Role, Joined). A pending invitation is a row
       of the same table ("Invited", "expires 2 Oct"). A chip only for an exception (Invited,
       Suspended); "Active" is never drawn. The row opens the member sheet for a seat that
       manages members; for anyone else the names are plain text and no row is a link. A
       colleague's email is read only for a seat that manages members (`seatsOf(…, { emails })`,
       LP-5); invitations are not read at all for anyone else.

   ONE PERSON (Pathfinder, Ayşe; D13, J14, J15): no table, no role word, no roles sheet — the one
   line "Only you have access. You sell and buy for {org}." and [Invite someone], or the one
   "Turn on…" that gives both grants at once. A personal account has no People section at all
   (`sectionExists`); the page never renders this for one. Which of the two views is drawn is the
   account's EXPERIENCE (Round 3 · Stage 3): `peopleViewOf` — 'invite' for Just me, 'members' for
   a Team and for Departments, nothing for Personal.

   DEPARTMENTS (Round 3 · Stage 3; 0107). A seat that manages members reads a ghost [Departments]
   beside [What each role can do] in a Team and in Departments: the departments sheet lists, adds,
   renames and archives them, and adding the first one turns the account into Departments. There
   the members table gains a Department column ("No department" for anyone in none), its rows
   grouped by department name with "No department" last, and the member sheet places a person.

   Every row action is `outline sm`; the section column has no filled button (the open sheet's
   submit is the one). The sheets are opened here, from `query.sheet`. */
import { getTranslations } from 'next-intl/server'

import { InlineLink } from '@/components/app/inline-link'
import { roleName } from '@/components/admin/glosses'
import { AuthorityControl } from '@/components/auth/authority-toggle'
import { BuyerConfirmationSetting } from '@/components/auth/buyer-confirmation-setting'
import { StateChip } from '@/components/figure/state-chip'
import { userStatusTone } from '@/components/figure/state-groups'
import { Stamp } from '@/components/figure/stamp'
import { SettingsTable, type SettingsTableRow } from '@/components/settings/members-table'
import { SheetButton, TableGroup, commonLabels, type SettingsSectionProps } from '@/components/settings/section-kit'
import { SettingsGroup, SettingsNote, SettingsRow } from '@/components/settings/settings-row'
import { date } from '@/lib/fmt/fmt-v0'
import { listOf } from '@/lib/fmt/list'
import { authorityHoldersOf } from '@/lib/queries/auth/authority'
import { buyerConfirmationSetting } from '@/lib/queries/auth/buyer-confirmation'
import { pendingInvitations, seatsOf, type PendingInvitation, type SeatRow } from '@/lib/queries/auth/tenant'
import { departmentsOf, memberDepartmentsOf, type DepartmentRow } from '@/lib/queries/settings/people'
import { experienceOfAudience, isSheetOf, mayReadSection, peopleViewOf, settingsHref } from '@/lib/settings/sections'
import { AuthoritySheet, soloGrantLabels } from '../_sheets/authority'
import { DepartmentSheet } from '../_sheets/department'
import { DepartmentsSheet, mayHaveDepartments } from '../_sheets/departments'
import { InviteSheet } from '../_sheets/invite'
import { MemberSheet } from '../_sheets/member'
import { RolesSheet } from '../_sheets/roles'

export async function PeopleSection(p: SettingsSectionProps) {
  const { locale, session, tenant, can, audience, query } = p
  // The page has already refused a seat that does not read People; this is the backstop, asked
  // before the first query (tests/perimeter/settings-shape.test.ts). A personal account has none.
  const experience = experienceOfAudience(audience)
  const view = peopleViewOf(experience)
  if (!mayReadSection(p.reads ?? can, 'people') || audience.personal || view === null) return null
  const [s, adm, labels] = await Promise.all([
    getTranslations({ locale, namespace: 'settings' }),
    getTranslations({ locale, namespace: 'admin' }),
    commonLabels(locale),
  ])
  const org = session.organizationName ?? ''
  const mayWrite = can('settings.members.write')
  const mayGrant = can('settings.authority.grant')
  const me = session.userId
  const [seats, invitations, holders, confirmView]: [SeatRow[], PendingInvitation[], Awaited<ReturnType<typeof authorityHoldersOf>>, Awaited<ReturnType<typeof buyerConfirmationSetting>>] = await Promise.all([
    seatsOf(tenant.tenantId, { emails: mayWrite ? 'all' : 'own', viewerId: me }),
    mayWrite ? pendingInvitations(tenant.tenantId) : Promise.resolve([] as PendingInvitation[]),
    authorityHoldersOf(tenant.tenantId),
    buyerConfirmationSetting(tenant),
  ])
  const confirmRow = confirmView ? <BuyerConfirmationSetting view={confirmView} org={org} locale={locale} /> : null
  const mine = seats.find((x) => x.userId === me) ?? null
  const onePerson = view === 'invite' && mine !== null

  const sheet = isSheetOf('people', query.sheet) ? query.sheet : null
  const sheets = (
    <>
      {sheet === 'invite' ? <InviteSheet {...p} /> : null}
      {sheet === 'roles' && !onePerson ? <RolesSheet {...p} /> : null}
      {sheet === 'authority' ? <AuthoritySheet {...p} /> : null}
      {sheet === 'member' && query.id && !onePerson ? <MemberSheet {...p} id={query.id} /> : null}
      {sheet === 'departments' && !onePerson ? <DepartmentsSheet {...p} /> : null}
      {sheet === 'department' && query.id && !onePerson ? <DepartmentSheet {...p} id={query.id} /> : null}
    </>
  )
  const inviteButton = mayWrite ? (
    <SheetButton href={settingsHref('people', { sheet: 'invite' })} testId="members-invite-someone">
      {s('members.inviteSomeone')}
    </SheetButton>
  ) : null

  /* ── one person ──────────────────────────────────────────────────────────────────────── */
  if (onePerson && mine) {
    const both = mine.grants.some((g) => g.authority === 'sign') && mine.grants.some((g) => g.authority === 'buy')
    return (
      <div data-settings-section="people" data-members-solo="">
        {both || !mayGrant ? (
          <div className="flex min-h-[60px] flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border py-2.5">
            <p className="m-0 max-w-[60ch] text-body" data-authority-line="">
              {both ? s('members.soloLine', { org }) : s('members.soloLineOff')}
            </p>
            {inviteButton}
          </div>
        ) : (
          <>
            <AuthorityControl
              locale={locale}
              memberUserId={mine.userId}
              authority="both"
              mode="grant"
              name={s('members.soloLineOff')}
              labels={await soloGrantLabels(locale, org, labels.refusal)}
              testId={`authority:${mine.userId}:both`}
            />
            {inviteButton ? <div className="py-2.5">{inviteButton}</div> : null}
          </>
        )}
        {confirmRow}
        {sheets}
      </div>
    )
  }

  /* ── a team ──────────────────────────────────────────────────────────────────────────── */
  const names = (list: readonly { name: string }[]) => (list.length > 0 ? listOf(list.map((h) => h.name), locale) : s('people.nobody'))
  const change = mayGrant ? <SheetButton href={settingsHref('people', { sheet: 'authority' })}>{s('people.change')}</SheetButton> : null
  const impersonating = session.impersonatedBy !== null

  const openable = mayWrite
  const memberHref = (id: string) => settingsHref('people', { sheet: 'member', id })
  const name = (id: string, text: string) =>
    openable ? (
      <InlineLink href={memberHref(id)} arrow={false} data-row-link="">
        {text}
      </InlineLink>
    ) : (
      text
    )
  const status = (code: string) => (code === 'active' ? null : <StateChip code={code} gloss={adm(`users.statusShort.${code}`)} tone={userStatusTone(code)} />)
  const invited = <StateChip code="invited" gloss={s('people.invitedChip')} tone="progress" />

  /* DEPARTMENTS (0107): the column and the grouping, in the Departments experience only. */
  const grouped = experience === 'departments'
  const [departments, placed]: [DepartmentRow[], Map<string, string>] = grouped
    ? await Promise.all([departmentsOf(tenant.tenantId), memberDepartmentsOf(tenant.tenantId)])
    : [[], new Map<string, string>()]
  const departmentName = new Map(departments.map((d) => [d.id, d.name]))
  const departmentOf = (userId: string): string | null => {
    const id = placed.get(userId)
    return id ? (departmentName.get(id) ?? null) : null
  }
  /* Grouped by department name (code-point order, never the ambient locale's), "No department"
     last; within a department, the order people joined. */
  const orderedSeats = grouped
    ? [...seats].sort((x, y) => {
        const a = departmentOf(x.userId)?.toLowerCase() ?? null
        const b = departmentOf(y.userId)?.toLowerCase() ?? null
        if (a === b) return 0
        if (a === null) return 1
        if (b === null) return -1
        return a < b ? -1 : 1
      })
    : seats
  const departmentCell = (userId: string) => {
    const name = departmentOf(userId)
    return name ?? <span className="text-muted-foreground">{s('people.noDepartment')}</span>
  }

  const rows: SettingsTableRow[] = [
    ...orderedSeats.map((seat) => ({
      key: seat.userId,
      href: openable ? memberHref(seat.userId) : undefined,
      cells: {
        person: (
          <span className="flex min-w-0 flex-col">
            <span className="truncate">{name(seat.userId, seat.name)}</span>
            {seat.email ? <span className="truncate text-footnote text-muted-foreground">{seat.email}</span> : null}
          </span>
        ),
        role: (
          <span className="flex flex-wrap items-center gap-2">
            <span title={seat.role}>{roleName(adm, seat.role)}</span>
            {status(seat.status)}
          </span>
        ),
        joined: <Stamp iso={seat.joinedAt} mode="date" />,
        ...(grouped ? { department: departmentCell(seat.userId) } : {}),
      },
      mobile: {
        title: seat.name,
        chip: status(seat.status) ?? undefined,
        meta: (
          <>
            {roleName(adm, seat.role)}
            {grouped ? <> · {departmentOf(seat.userId) ?? s('people.noDepartment')}</> : null} · <Stamp iso={seat.joinedAt} mode="date" />
          </>
        ),
      },
    })),
    ...invitations.map((i) => ({
      key: i.id,
      href: memberHref(i.id),
      cells: {
        person: <span className="truncate">{name(i.id, i.email)}</span>,
        role: (
          <span className="flex flex-wrap items-center gap-2">
            <span title={i.role ?? 'viewer'}>{roleName(adm, i.role ?? 'viewer')}</span>
            {invited}
          </span>
        ),
        joined: <span className="text-muted-foreground">{s('people.expires', { date: date(i.expiresAt) })}</span>,
        // An invitation carries no department (plan Part 2): the person is placed once they join.
        ...(grouped ? { department: <span className="text-muted-foreground">{s('people.noDepartment')}</span> } : {}),
      },
      mobile: { title: i.email, chip: invited, meta: `${roleName(adm, i.role ?? 'viewer')} · ${s('people.expires', { date: date(i.expiresAt) })}` },
    })),
  ]

  return (
    <div data-settings-section="people">
      <SettingsGroup name="sell-buy" title={s('people.sellBuy')}>
        <SettingsRow name="signs" label={s('people.signsFor', { org })} value={names(holders.sign)} action={change} />
        <SettingsRow name="buys" label={s('people.buysFor', { org })} value={names(holders.buy)} action={change} />
        {confirmRow ? (
          <div role="listitem" data-settings-row="buyer-confirmation">
            {confirmRow}
          </div>
        ) : null}
      </SettingsGroup>

      <TableGroup
        name="members"
        title={s('people.members')}
        action={
          <>
            <SheetButton variant="ghost" href={settingsHref('people', { sheet: 'roles' })}>
              {s('people.rolesLink')}
            </SheetButton>
            {mayWrite && mayHaveDepartments(p) ? (
              <SheetButton variant="ghost" href={settingsHref('people', { sheet: 'departments' })} testId="members-departments">
                {s('people.departmentsLink')}
              </SheetButton>
            ) : null}
            {inviteButton}
          </>
        }
      >
        {/* Impersonating is a session-wide fact, so it is said; a role that cannot invite is not —
            the controls are simply not drawn (plan §7). */}
        {!mayWrite && impersonating ? <SettingsNote name="impersonating">{s('members.impersonatingNote')}</SettingsNote> : null}
        <div className="mt-3">
          <SettingsTable
            where="settings:people:members"
            regionLabel={s('people.members')}
            columns={[
              { id: 'person', header: s('members.tableName'), clip: true },
              { id: 'role', header: s('members.tableRole'), width: '14rem' },
              ...(grouped ? [{ id: 'department', header: s('people.tableDepartment'), width: '12rem' }] : []),
              { id: 'joined', header: s('members.tableJoined'), width: '9rem' },
            ]}
            rows={rows}
            labels={labels.table}
            selectedKey={sheet === 'member' ? query.id : undefined}
          />
        </div>
      </TableGroup>
      {sheets}
    </div>
  )
}
