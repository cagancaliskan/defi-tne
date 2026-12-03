'use server'
/* Desk › Reports › "Broker statement" — the desk lead signs the standing statement that T&E acts as
   broker, never as principal (Round 3 · Stage 5, plan 3d). The record, what "in force" means and
   why it exists: ./standing-statement.ts.

   The verb is `evidence_pack.write` — the attestation the statement stands in for was always the
   proof pack's — and the seat is the desk lead's alone, as `completeEvidencePack` has always asked
   (a desk seat holds the verb too; it may read the statement, never sign it). One audit row,
   `desk.broker_statement.signed`, naming the document. Signing again inside the ninety days files
   a new statement whose ninety days start then: the newest one is the one in force. */
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import type { DeskActionState } from '@/components/desk/action-state'
import { NotPermitted } from '@/lib/auth/session'
import { asDesk, raw, rows } from '@/lib/queries/desk/sql'
import { routes } from '@/lib/routes'
import { guarded, ok, type Handler } from './guard'
import { fileBrokerStatement } from './standing-statement'

const SignInput = z.object({ idempotencyKey: z.string().min(8) })

const signHandler: Handler<z.output<typeof SignInput>, DeskActionState> = async ({ session, audit }) => {
  if (session.role !== 'desk_lead' || session.orgType !== 'te_staff' || !session.organizationId) throw new NotPermitted('permission_denied')
  const tenantId = session.organizationId
  const statement = await asDesk(session, async (tx) => {
    const me = (await rows<{ name: string | null; email: string }>(tx, raw`select name, auth.email_for_mail(id) as email from auth."user" where id = ${session.userId}::uuid`))[0]
    return fileBrokerStatement(tx, { userId: session.userId, tenantId, name: me?.name ?? '', email: me?.email ?? '' }, session)
  })
  await audit('desk.broker_statement.signed', `document:${statement.id}`, { validUntil: statement.validUntil, sha256: statement.sha256 })
  revalidatePath(routes.desk.reports)
  revalidatePath(routes.desk.root)
  return ok('signed')
}

export async function signBrokerStatementAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded({ action: 'desk.broker_statement.signed', permission: 'evidence_pack.write', schema: SignInput, form }, signHandler)
}
