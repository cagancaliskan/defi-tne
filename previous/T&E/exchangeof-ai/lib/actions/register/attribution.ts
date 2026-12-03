/* Attribution rules and the workload map (05 §2.1 Persona A: "attribute AI spend to team,
   project and workload, so that when I tell a team they are the strand risk, they cannot
   argue with the number"). A rule stamps `team_ref` / `workload_ref` on lines as they LOAD;
   usage lines are append-only (Invariant 15), so a new rule applies from the next ingest
   run on — and the page says so rather than implying history was rewritten. */
'use server'

import { z } from 'zod'

import { Refused, guardedRegister, ok } from '@/lib/actions/register/guard'
import { asRegisterTenant, one, raw } from '@/lib/queries/register/sql'
import type { RegisterState } from '@/components/register/action-state'

const WorkloadInput = z.object({
  key: z.string().trim().regex(/^[a-z0-9][a-z0-9-]{1,62}$/, 'lowercase letters, digits and hyphens'),
  displayName: z.string().trim().min(2).max(120),
  team: z.string().trim().max(120).optional(),
  idempotencyKey: z.string().min(8),
})

export async function saveWorkloadAction(_prev: RegisterState, form: FormData): Promise<RegisterState> {
  return guardedRegister(
    { action: 'register.attribution.workload.request', permission: 'register.commitment.write', schema: WorkloadInput, form },
    async ({ session, tenant, input, audit }) => {
      const row = await asRegisterTenant(tenant, (tx) =>
        one<{ id: string }>(
          tx,
          raw`insert into register.workload (tenant_id, key, display_name, team, owner_user_id)
              values (${tenant.tenantId}::uuid, ${input.key}, ${input.displayName}, ${input.team || null}, ${session.userId}::uuid)
              on conflict (tenant_id, key) do update set display_name = excluded.display_name, team = excluded.team
              returning id::text`,
        ),
      )
      await audit('register.attribution.workload', `workload:${row?.id}`, { outcome: 'ok', key: input.key })
      return ok('workload_saved', row?.id)
    },
  )
}

const RuleInput = z.object({
  seq: z.coerce.number().int().min(1).max(100_000),
  field: z.enum(['project_ref', 'model', 'account_ref', 'provider']),
  value: z.string().trim().min(1).max(200),
  workloadKey: z.string().trim().max(64).optional(),
  team: z.string().trim().max(120).optional(),
  idempotencyKey: z.string().min(8),
})

export async function saveRuleAction(_prev: RegisterState, form: FormData): Promise<RegisterState> {
  return guardedRegister(
    { action: 'register.attribution.rule.request', permission: 'register.commitment.write', schema: RuleInput, form },
    async ({ tenant, input, audit }) => {
      const id = await asRegisterTenant(tenant, async (tx) => {
        let workloadId: string | null = null
        if (input.workloadKey) {
          const w = await one<{ id: string }>(tx, raw`select id::text from register.workload where key = ${input.workloadKey}`)
          if (!w) throw new Refused('not_found', input.workloadKey)
          workloadId = w.id
        }
        const row = await one<{ id: string }>(
          tx,
          raw`insert into register.attribution_rule (tenant_id, seq, match, workload_id, team, active)
              values (${tenant.tenantId}::uuid, ${input.seq}, ${JSON.stringify({ [input.field]: input.value })}::jsonb, ${workloadId}::uuid, ${input.team || null}, true)
              on conflict (tenant_id, seq) do update set match = excluded.match, workload_id = excluded.workload_id, team = excluded.team, active = true
              returning id::text`,
        )
        return row?.id ?? null
      })
      await audit('register.attribution.rule', `attribution_rule:${id}`, { outcome: 'ok', seq: input.seq, field: input.field })
      return ok('rule_saved', id ?? undefined)
    },
  )
}

const ToggleInput = z.object({ ruleId: z.string().uuid(), active: z.enum(['true', 'false']), idempotencyKey: z.string().min(8) })

export async function toggleRuleAction(_prev: RegisterState, form: FormData): Promise<RegisterState> {
  return guardedRegister(
    { action: 'register.attribution.toggle.request', permission: 'register.commitment.write', schema: ToggleInput, form },
    async ({ tenant, input, audit }) => {
      const row = await asRegisterTenant(tenant, (tx) =>
        one<{ id: string }>(tx, raw`update register.attribution_rule set active = ${input.active === 'true'} where id = ${input.ruleId}::uuid returning id::text`),
      )
      if (!row) throw new Refused('not_found')
      await audit('register.attribution.toggle', `attribution_rule:${row.id}`, { outcome: 'ok', active: input.active === 'true' })
      return ok(input.active === 'true' ? 'rule_enabled' : 'rule_disabled', row.id)
    },
  )
}
