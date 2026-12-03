/* A group's "Got it" on the alerts inbox (05 §2.8; 24 Sep 2026). One press acknowledges every
   open alert of one commitment or subject — the list the page hands over in `alertIds`
   (components/register/alert-groups.ts `groupOpen().ids`). The alert rows stay;
   acknowledgement is the one column that moves, and it fixes nothing and stops no future
   alert: it takes the alerts off the open list and the bell. The engine and the delivery are
   P5-J's (`lib/jobs/alerts.ts`).

   ALL OR NOTHING, IN ONE STATEMENT. The CTE finds the listed alerts this tenant can see that
   were not suppressed, and the UPDATE runs only when that is every one of them. An id from
   another tenant (invisible under RLS), a suppressed alert or a made-up id leaves the count
   short, nothing is written, and the action refuses `not_found`. An alert that was already
   seen keeps its first `acknowledged_at` (coalesce) and still counts: pressing twice is
   harmless.

   THE REFUSAL IS THROWN INSIDE THE TRANSACTION. The statement's own count is the guard, but
   a listed row can still leave between the CTE's read and the UPDATE (a commitment deleted,
   its alerts cascading), and then the UPDATE has moved the others. Throwing `Refused` inside
   the `asRegisterTenant` callback makes `withSession` roll the whole press back before the
   guard turns it into the refusal, so a `not_found` never leaves half a group acknowledged
   and unaudited.

   One audit row per alert, so each alert's own history says who saw it. The client's
   idempotency key is in the schema and required by the guard (Invariant 23): a double press
   replays the first answer.

   NO REF ON SUCCESS. The banner prints an `ok` ref as `<code>` beside "Marked as seen.", and
   an alert's uuid means nothing to the reader of a page that must be simple — the ids are in
   the audit rows. */
'use server'

import { AckAlertsInput } from './alert-ids'
import { Refused, guardedRegister, ok } from './guard'
import { asRegisterTenant, raw, rows as rowsOf } from '@/lib/queries/register/sql'
import type { RegisterState } from '@/components/register/action-state'

export async function acknowledgeAlertAction(_prev: RegisterState, form: FormData): Promise<RegisterState> {
  return guardedRegister(
    { action: 'register.alert.acknowledge.request', permission: 'register.alert.prefs', schema: AckAlertsInput, form },
    async ({ tenant, input, audit }) => {
      const ids = input.alertIds
      const n = ids.length
      const rows = await asRegisterTenant(tenant, async (tx) => {
        const moved = await rowsOf<{ id: string }>(
          tx,
          raw`with target as (
                select id from register.alert
                 where id = any(string_to_array(${ids.join(',')}, ',')::uuid[]) and suppressed_reason is null
              ),
              upd as (
                update register.alert set acknowledged_at = coalesce(acknowledged_at, ops.now())
                 where id in (select id from target) and (select count(*) from target) = ${n}::int
                returning id::text as id
              )
              select id from upd`,
        )
        if (moved.length !== n) throw new Refused('not_found')
        return moved
      })
      for (const r of rows) await audit('register.alert.acknowledge', `alert:${r.id}`, { outcome: 'ok' })
      return ok('alert_acknowledged')
    },
  )
}
