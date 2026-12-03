/* Settings › People › Departments (Round 3 · Stage 3; plan Part 2 "Departments"; 0107).

   A department is a name a company gives a group of its people: a label and a filter, never a
   permission. Four actions, each `settings.members.write` (owner, admin — who manages the people
   manages their departments), each in a customer COMPANY only (a personal account has one person
   and no departments: `department_company_only`):

     createDepartmentAction     a new live department; the company's first one turns its experience
                                to Departments (derived — lib/ui/audience.ts `experienceOf`)
     renameDepartmentAction     a live department's new name
     archiveDepartmentAction    the department ends: its people move to "No department" (0107's
                                trigger deletes their rows in the same transaction), its name is
                                free again, its commitments keep it for the record (0208)
     setMemberDepartmentAction  one person's department, or "No department" (`none`: the row goes)

   WHO WRITES, TWICE. The app holds the verb; below it every write runs as app_staff with the acting
   person's id (`asStaff(session.userId)`, the 0101 pattern), and 0107's triggers re-check that the
   person holds an owner or admin seat of the company (`department_by_owner_or_admin`), that a
   department is live and of this company, and that the person placed holds a seat there. A refusal
   the database raises is read back as the same code (`dbCode`), never as a 500.

   A name is trimmed and 1–80 characters (zod, then 0107's `department_name_shape`); two live
   departments of one company never share a name, case ignored — the second is
   `department_name_taken` (23505 on `department_live_name`). No step-up: nothing here moves money,
   a permission or a seat. Each success is one audit row on the company's chain
   (`settings.department.*`, domain/audit/actions.ts) and returns to the sheet it was made from, so
   the page re-reads. */
'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { failed, ok, type ActionState } from '@/components/auth/action-state'
import type { AuthRefusalCode } from '@/components/auth/refusals'
import { Refused, guarded } from '@/lib/actions/auth/guard'
import type { AppSession } from '@/lib/auth/session'
import { asStaff, raw, rows, type Tx } from '@/lib/queries/auth/sql'
import { routes } from '@/lib/routes'
import { settingsHref } from '@/lib/settings/sections'

const code = (c: string) => c as AuthRefusalCode

/** A department's name as people read it: trimmed, 1–80 characters (0107 `department_name_shape`). */
const Name = z.string().trim().min(1).max(80)

/** The SQLSTATE and message of a database refusal, wherever the driver put them. */
function dbError(e: unknown): { state: string | null; message: string } {
  const outer = e as { code?: unknown; message?: unknown; cause?: { code?: unknown; message?: unknown } } | null
  const state = [outer?.code, outer?.cause?.code].find((c): c is string => typeof c === 'string' && /^[0-9A-Z]{5}$/.test(c)) ?? null
  const message = [outer?.message, outer?.cause?.message].filter((m): m is string => typeof m === 'string').join(' ')
  return { state, message }
}

/** 0107's refusal codes, as the database raises them (`<code>: …`), and the duplicate name. */
const DB_CODES = ['department_by_owner_or_admin', 'department_company_only', 'department_archived', 'department_other_company', 'department_not_a_member'] as const
function dbCode(e: unknown): string | null {
  const { state, message } = dbError(e)
  if (state === '23505' || message.includes('department_live_name')) return 'department_name_taken'
  if (state === '23514' || message.includes('department_name_shape')) return 'invalid_input'
  const found = DB_CODES.find((c) => message.includes(`${c}:`))
  if (!found) return null
  // The owner-or-admin check is the verb the app already asked for; the other company's
  // department and a person who is not a member are both "not this company's".
  if (found === 'department_by_owner_or_admin') return 'permission_denied'
  if (found === 'department_other_company' || found === 'department_not_a_member') return 'not_found'
  return found
}

/** Runs one write; a refusal the database raises becomes the same code the action would answer. */
async function written<T>(session: AppSession, fn: (tx: Tx) => Promise<T>): Promise<T> {
  try {
    return await asStaff(session.userId, fn)
  } catch (e) {
    const c = dbCode(e)
    if (c) throw new Refused(code(c))
    throw e
  }
}

/** The company this session acts for, or a refusal: a customer company only. */
function companyOf(session: AppSession): string {
  if (!session.organizationId || !session.orgType) throw new Refused('org_creation_refused', 'no active organisation')
  if (session.orgType !== 'customer' || session.accountKind === 'personal') {
    throw new Refused(code('department_company_only'), `org_type:${session.orgType} kind:${session.accountKind}`)
  }
  return session.organizationId
}

/** Where a department write returns: the sheet it was made from, re-read. */
function back(sheet: 'departments' | 'department' | 'member', id?: string): string {
  revalidatePath(routes.settings.root)
  return settingsHref('people', { sheet, id })
}

const CreateInput = z.object({ name: Name, idempotencyKey: z.string().min(8) })

export async function createDepartmentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'settings.department.create', permission: 'settings.members.write', schema: CreateInput, form },
    async ({ session, input, audit }) => {
      const tenantId = companyOf(session)
      const made = await written(session, (tx) =>
        rows<{ id: string }>(tx, raw`insert into core.department (tenant_id, name) values (${tenantId}::uuid, ${input.name}) returning id::text as id`),
      )
      const id = made[0]?.id
      if (!id) return failed('not_found')
      await audit('settings.department.create', `department:${id}`, { tenantId, name: input.name })
      return ok('department_created', undefined, back('departments'))
    },
  )
}

const RenameInput = z.object({ departmentId: z.string().uuid(), name: Name, idempotencyKey: z.string().min(8) })

export async function renameDepartmentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'settings.department.rename', permission: 'settings.members.write', schema: RenameInput, form },
    async ({ session, input, audit }) => {
      const tenantId = companyOf(session)
      // A live department of THIS company: an archived one, or another company's, changes 0 rows.
      const changed = await written(session, (tx) =>
        rows<{ id: string; before: string }>(
          tx,
          raw`update core.department d set name = ${input.name}
                from (select id, name from core.department where id = ${input.departmentId}::uuid) old
               where d.id = old.id and d.tenant_id = ${tenantId}::uuid and d.archived_at is null
              returning d.id::text as id, old.name as before`,
        ),
      )
      if (changed.length === 0) return failed('not_found')
      await audit('settings.department.rename', `department:${input.departmentId}`, { tenantId, name: input.name, from: changed[0]!.before })
      return ok('department_renamed', undefined, back('department', input.departmentId))
    },
  )
}

const ArchiveInput = z.object({ departmentId: z.string().uuid(), idempotencyKey: z.string().min(8) })

export async function archiveDepartmentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'settings.department.archive', permission: 'settings.members.write', schema: ArchiveInput, form },
    async ({ session, input, audit }) => {
      const tenantId = companyOf(session)
      /* The people it unassigns are counted first, in the same transaction: the audit row says how
         many moved to "No department". 0107 stamps archived_at with the business clock. */
      const done = await written(session, async (tx) => {
        const people = await rows<{ n: number }>(
          tx,
          raw`select count(*)::int as n from core.member_department where department_id = ${input.departmentId}::uuid and tenant_id = ${tenantId}::uuid`,
        )
        const archived = await rows<{ id: string }>(
          tx,
          raw`update core.department set archived_at = ops.now()
               where id = ${input.departmentId}::uuid and tenant_id = ${tenantId}::uuid and archived_at is null
              returning id::text as id`,
        )
        return { archived: archived.length > 0, unassigned: Number.parseInt(String(people[0]?.n ?? '0'), 10) || 0 }
      })
      if (!done.archived) return failed('not_found')
      await audit('settings.department.archive', `department:${input.departmentId}`, { tenantId, unassigned: done.unassigned })
      return ok('department_ended', undefined, back('departments'))
    },
  )
}

const AssignInput = z.object({
  memberUserId: z.string().uuid(),
  /** A live department of the company, or `none` — "No department". */
  departmentId: z.union([z.literal('none'), z.string().uuid()]),
  idempotencyKey: z.string().min(8),
})

export async function setMemberDepartmentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'settings.department.assign', permission: 'settings.members.write', schema: AssignInput, form },
    async ({ session, input, audit }) => {
      const tenantId = companyOf(session)
      const outcome = await written(session, async (tx) => {
        const seat = await rows<{ user_id: string }>(
          tx,
          raw`select user_id::text as user_id from auth.member where organization_id = ${tenantId}::uuid and user_id = ${input.memberUserId}::uuid`,
        )
        if (seat.length === 0) return 'not_found' as const
        if (input.departmentId === 'none') {
          await tx.execute(raw`delete from core.member_department where tenant_id = ${tenantId}::uuid and user_id = ${input.memberUserId}::uuid`)
          return 'none' as const
        }
        // The trigger refuses another company's department and an archived one (0107).
        await tx.execute(raw`
          insert into core.member_department (tenant_id, user_id, department_id)
          values (${tenantId}::uuid, ${input.memberUserId}::uuid, ${input.departmentId}::uuid)
          on conflict (tenant_id, user_id) do update set department_id = excluded.department_id
        `)
        return 'placed' as const
      })
      if (outcome === 'not_found') return failed('not_found')
      await audit('settings.department.assign', `member:${input.memberUserId}`, { tenantId, department: input.departmentId })
      return ok('department_assigned', undefined, back('member', input.memberUserId))
    },
  )
}
