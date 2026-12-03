/* The department a commitment is filed under (Round 3 · Stage 3; plan Part 2 "Departments"; 0208).

   A department is a label and a filter, never a term: it lives beside the commitment in
   `register.commitment_department`, not in a column of it, so filing a commitment under one
   neither un-verifies it (0205) nor makes the filer an author of its terms (0101). One action,
   `register.commitment.write` (owner, admin, finops — the people who enter the company's
   commitments), drawn on the record page in the Departments experience only:

     setCommitmentDepartmentAction   { commitmentId, departmentId: <live department> | 'none' }
                                     an upsert of the one row, or its deletion ("No department")

   WHO WRITES, TWICE. The app holds the verb; below it the write runs as app_staff with the acting
   person's id (`asStaff(session.userId)`, the 0101 pattern — the tenant role has SELECT only on
   this table, class S), and 0208's trigger re-checks that this person holds an owner, admin or
   finops seat of the commitment's company (`commitment_department_by_writer`), that the department
   is the same company's (`department_other_company`) and live (`department_archived`). Because a
   staff session reads every company's rows, the commitment is first matched to THIS company by
   id and tenant: another company's commitment, or none, is `not_found` before anything is written.
   A refusal the database raises is read back as the same code (`dbCode`), never as a 500.

   No step-up: nothing here moves money, a permission or a seat. One audit row on the company's
   chain (`register.commitment.department`, meta.department the id or 'none', meta.from what it
   was), and the page re-reads on `ok` (the client island refreshes). */
'use server'

import { z } from 'zod'

import { Refused, guardedRegister, ok } from '@/lib/actions/register/guard'
import { asStaff, raw, rows } from '@/lib/queries/auth/sql'
import type { RegisterState } from '@/components/register/action-state'
import type { RegisterRefusalCode } from '@/components/register/refusals'

const Input = z.object({
  commitmentId: z.string().uuid(),
  /** A live department of the company, or `none` — "No department". */
  departmentId: z.union([z.literal('none'), z.string().uuid()]),
  idempotencyKey: z.string().min(8),
})

/** The SQLSTATE and message of a database refusal, wherever the driver put them. */
function dbError(e: unknown): { state: string | null; message: string } {
  const outer = e as { code?: unknown; message?: unknown; cause?: { code?: unknown; message?: unknown } } | null
  const state = [outer?.code, outer?.cause?.code].find((c): c is string => typeof c === 'string' && /^[0-9A-Z]{5}$/.test(c)) ?? null
  const message = [outer?.message, outer?.cause?.message].filter((m): m is string => typeof m === 'string').join(' ')
  return { state, message }
}

/** 0208's refusal codes, as the database raises them (`<code>: …`), read back as this area's. */
function dbCode(e: unknown): RegisterRefusalCode | null {
  const { message } = dbError(e)
  if (message.includes('commitment_department_by_writer:')) return 'permission_denied'
  if (message.includes('department_archived:')) return 'department_archived'
  if (message.includes('department_other_company:') || message.includes('commitment_other_company:')) return 'not_found'
  return null
}

export async function setCommitmentDepartmentAction(_prev: RegisterState, form: FormData): Promise<RegisterState> {
  return guardedRegister(
    { action: 'register.commitment.department.request', permission: 'register.commitment.write', schema: Input, form },
    async ({ session, tenant, input, audit }) => {
      const tenantId = tenant.tenantId
      let outcome: { from: string | null } | 'not_found'
      try {
        outcome = await asStaff(session.userId, async (tx) => {
          // THIS company's commitment, by id and tenant: a staff session sees every company's rows.
          const own = await rows<{ department_id: string | null }>(
            tx,
            raw`select cd.department_id::text as department_id
                  from register.commitment c
                  left join register.commitment_department cd on cd.commitment_id = c.id
                 where c.id = ${input.commitmentId}::uuid and c.tenant_id = ${tenantId}::uuid`,
          )
          if (own.length === 0) return 'not_found' as const
          const from = own[0]?.department_id ?? null
          if (input.departmentId === 'none') {
            await tx.execute(raw`delete from register.commitment_department where commitment_id = ${input.commitmentId}::uuid and tenant_id = ${tenantId}::uuid`)
          } else {
            // The trigger refuses another company's department and an ended one (0208).
            await tx.execute(raw`
              insert into register.commitment_department (commitment_id, tenant_id, department_id)
              values (${input.commitmentId}::uuid, ${tenantId}::uuid, ${input.departmentId}::uuid)
              on conflict (commitment_id) do update set department_id = excluded.department_id
            `)
          }
          return { from }
        })
      } catch (e) {
        const c = dbCode(e)
        if (c) throw new Refused(c)
        throw e
      }
      if (outcome === 'not_found') throw new Refused('not_found')
      await audit('register.commitment.department', `commitment:${input.commitmentId}`, { outcome: 'ok', department: input.departmentId, from: outcome.from ?? 'none' })
      return ok('commitment_department_set', undefined, input.departmentId)
    },
  )
}
