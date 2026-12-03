/* /admin/clock — the founder-facing clock control. Delegates to the same DB write and the
   same `runAllDue()` the CLI (`pnpm clock advance`) and `/api/dev/clock` use, so a click on
   this page and a CLI command move the system through the identical path.

   EVERY MOVE IS RECORDED BEFORE IT IS MADE (SECURITY-R1 SEC-033, 25 Sep 2026). `set` and
   `reset` wrote a row with `{ outcome }` and nothing else, and `advance` wrote its `{from, to}`
   only after the jobs had run — with no resource on any of them. Moving the business clock
   moves every deadline, hold and expiry on the venue, so each of the three now writes, FIRST
   and required, a row on `clock_override` carrying the override's value before and after
   (`null` = no override: the clock follows CLOCK_EPOCH or the system). A move that cannot be
   recorded is not made (`audit_unavailable`). The guard's own refusal and outcome rows carry
   the same resource.

   THE DEMO CLOCK IS OPT-IN (round 3, plan "make it real" Part 4a). Without MOCK_CLOCK=1 the
   business clock is the real date: `set` and `advance` refuse `demo_clock_off` before they
   record or write anything, and Admin › Test tools does not draw the Clock section. `reset`
   stays: deleting a left-behind override is how a real-date database is made coherent again
   (lib/db/client.ts `assertClockCoherent`). */
'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { guarded, ok, Refused } from './guard'
import { asAdmin, raw, rows, toIso } from '@/lib/queries/admin/sql'
import { clock, demoClockOn, OffsetClock } from '@/lib/clock'
import { loadClockOverride } from '@/lib/db/client'
import { runAllDue } from '@/lib/jobs/runner'
import { writeAudit } from '@/lib/queries/auth/audit'
import { routes } from '@/lib/routes'
import type { AdminActionState } from '@/components/admin/action-state'
import type { AppSession } from '@/lib/auth/session'

/** The one resource every clock row names. */
const CLOCK_RESOURCE = 'clock_override'

const AdvanceInput = z.object({ amount: z.string().regex(/^\d+(d|h|m)?$/), idempotencyKey: z.string().min(8) })

function offsetMs(arg: string): number {
  const m = /^(\d+)(d|h|m)?$/.exec(arg)!
  const n = Number(m[1]) // lint-fmt-allow: minute/hour/day offset amount, not money
  const unit = m[2] ?? 'd'
  return unit === 'd' ? n * 86_400_000 : unit === 'h' ? n * 3_600_000 : n * 60_000
}

/** The override as it stands: its instant, or null when there is none. */
async function currentOverride(session: AppSession): Promise<string | null> {
  const found = await asAdmin(session, (tx) => rows<{ now_at: Date | string | null }>(tx, raw`select now_at from ops.clock_override limit 1`))
  return toIso(found[0]?.now_at ?? null)
}

/** SEC-033: the move's row, first and required. */
async function recordMove(session: AppSession, action: 'admin.clock.advance' | 'admin.clock.set' | 'admin.clock.reset', from: string | null, to: string | null): Promise<void> {
  await writeAudit({
    tenantId: session.organizationId,
    actorUserId: session.userId,
    action,
    resource: CLOCK_RESOURCE,
    ip: session.ip,
    meta: { from, to },
    required: true,
  })
}

export async function advanceClockAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  return guarded({ action: 'admin.clock.advance', permission: 'admin.clock', schema: AdvanceInput, form, resource: CLOCK_RESOURCE }, async ({ session, input, audit }) => {
    if (!demoClockOn()) throw new Refused('demo_clock_off')
    await loadClockOverride()
    const before = clock().iso()
    const nextAt = new OffsetClock(clock(), offsetMs(input.amount)).iso()
    // `from` is the business time the venue ran on, override or not — the advance counts from it.
    await recordMove(session, 'admin.clock.advance', before, nextAt)
    await asAdmin(session, (tx) =>
      rows(
        tx,
        raw`insert into ops.clock_override (only_row, now_at, set_at) values (true, ${nextAt}::timestamptz, ops.now())
            on conflict (only_row) do update set now_at = excluded.now_at, set_at = excluded.set_at`,
      ),
    )
    await loadClockOverride()
    const outcomes = await runAllDue()
    await audit('admin.clock.advance', CLOCK_RESOURCE, { from: before, to: clock().iso(), jobsRun: outcomes.length })
    revalidatePath(routes.admin.tools)
    revalidatePath(routes.admin.root)
    return ok(`advanced_to_${clock().iso()}`)
  })
}

const ResetInput = z.object({ idempotencyKey: z.string().min(8) })

export async function resetClockAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  return guarded({ action: 'admin.clock.reset', permission: 'admin.clock', schema: ResetInput, form, resource: CLOCK_RESOURCE }, async ({ session }) => {
    await recordMove(session, 'admin.clock.reset', await currentOverride(session), null)
    await asAdmin(session, (tx) => rows(tx, raw`delete from ops.clock_override`))
    revalidatePath(routes.admin.tools)
    return ok('reset')
  })
}

const SetInput = z.object({ at: z.string().min(10), idempotencyKey: z.string().min(8) })

export async function setClockAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  return guarded({ action: 'admin.clock.set', permission: 'admin.clock', schema: SetInput, form, resource: CLOCK_RESOURCE }, async ({ session, input }) => {
    if (!demoClockOn()) throw new Refused('demo_clock_off')
    if (Number.isNaN(Date.parse(input.at))) throw new Refused('invalid_instant')
    // The instant as Postgres will store it, so the row's `to` is the value the override holds.
    const to = toIso((await asAdmin(session, (tx) => rows<{ at: Date | string }>(tx, raw`select ${input.at}::timestamptz as at`)))[0]?.at ?? null)
    await recordMove(session, 'admin.clock.set', await currentOverride(session), to)
    await asAdmin(session, (tx) =>
      rows(
        tx,
        raw`insert into ops.clock_override (only_row, now_at, set_at) values (true, ${input.at}::timestamptz, ops.now())
            on conflict (only_row) do update set now_at = excluded.now_at, set_at = excluded.set_at`,
      ),
    )
    revalidatePath(routes.admin.tools)
    return ok('set')
  })
}
