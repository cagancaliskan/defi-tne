/* Reports: generate (refused over the 2% band), revoke a signed link (16 §7–§8, §10.8;
   Invariants 18 and 22).

   Generation is P5-J's `generateReport()` (`lib/report/generate.ts`): the same gate
   (`reconGateIn`, called inside it), the same frozen results — now all ten blocks, not the
   interim headline-only shape `lib/queries/register/reports.ts#insertReportRunIn` wrote —
   and a token minted and hashed by `lib/report/token.ts` (the scheme `insertReportRunIn`
   used is byte-identical, so rows generated before this fix still verify).

   FOR ONE DEPARTMENT (Round 4 · Part 2, debt #84). The Generate sheet's "For" names the whole
   company (no `departmentId`) or one of the company's departments. The id is resolved here, in
   the tenant's own session, against its LIVE departments (`liveDepartmentsIn`, the read the chips
   use): another company's, an archived one or a made-up id is `not_found` and nothing is made.
   The report then reads only the commitments filed under it (lib/report/generate.ts) and is
   stored with `params.departmentId`. A department is a label and a filter: anyone who may
   generate a report may generate one for any department (ADR-0017). */
'use server'

import { z } from 'zod'

import type { ReportKind } from '@/domain/enums'
import { Refused, guardedRegister, ok } from '@/lib/actions/register/guard'
import { clock } from '@/lib/clock'
import { generateReport } from '@/lib/report/generate'
import { liveDepartmentsIn } from '@/lib/queries/register/department-filter'
import { asRegisterTenant, one, raw } from '@/lib/queries/register/sql'
import { routes } from '@/lib/routes'
import type { RegisterState } from '@/components/register/action-state'

/* SECURITY-R2 SEC2-054 (W3 A3 R6): the kinds a CUSTOMER generates. `desk_baseline` is the Desk's
   frozen fee baseline (05 §3; Invariant 19) — a customer who could mint it would hold an outside
   report titled "desk baseline" that the Desk never countersigned. Its generator is the Desk's. */
const CUSTOMER_REPORT_KINDS = ['scan', 'monthly', 'lease'] as const satisfies readonly ReportKind[]

const GenerateInput = z.object({
  kind: z.enum(CUSTOMER_REPORT_KINDS).default('monthly'),
  /** Empty (or absent) is the whole company. */
  departmentId: z
    .string()
    .uuid()
    .transform((v) => v.toLowerCase())
    .optional()
    .or(z.literal('').transform(() => undefined)),
  idempotencyKey: z.string().min(8),
})

export async function generateReportAction(_prev: RegisterState, form: FormData): Promise<RegisterState> {
  return guardedRegister(
    { action: 'register.report.generate.request', permission: 'register.report.generate', schema: GenerateInput, form },
    async ({ session, tenant, input, audit }) => {
      const today = clock().today()
      const wanted = input.departmentId
      const department = wanted ? ((await asRegisterTenant(tenant, (tx) => liveDepartmentsIn(tx))).find((d) => d.id === wanted) ?? null) : null
      if (wanted && !department) throw new Refused('not_found')
      const out = await generateReport(
        { tenantId: tenant.tenantId, userId: session.userId, orgType: tenant.orgType, role: tenant.role },
        { kind: input.kind, lang: session.locale, generatedBy: session.userId, asOf: today, department },
      )
      if (out.status === 'blocked') {
        throw new Refused('recon_delta_blocked', `${out.gate.month} · ${out.gate.blockedSources.map((s) => `${s.adapter} ${s.deltaPct}%`).join(', ')}`)
      }
      await audit('register.report.generate', `report_run:${out.id}`, {
        outcome: 'ok',
        kind: input.kind,
        department_id: department?.id ?? null,
        report_lang: session.locale,
        recon_month: out.gate.month,
        recon_delta_pct: out.gate.worstDeltaPct?.toString() ?? null,
      })
      // The token is returned once, to the person who generated the link, and never stored.
      return ok('report_generated', out.id, `${routes.outside.report(out.id)}?t=${out.token}`)
    },
  )
}

const RevokeInput = z.object({ reportId: z.string().uuid(), idempotencyKey: z.string().min(8) })

export async function revokeReportAction(_prev: RegisterState, form: FormData): Promise<RegisterState> {
  return guardedRegister(
    { action: 'register.report.revoke.request', permission: 'register.report.revoke', schema: RevokeInput, form },
    async ({ tenant, input, audit }) => {
      const row = await asRegisterTenant(tenant, (tx) =>
        one<{ id: string; revoked_at: string | null }>(tx, raw`select id::text, revoked_at::text as revoked_at from register.report_run where id = ${input.reportId}::uuid`),
      )
      if (!row) throw new Refused('not_found')
      if (row.revoked_at) throw new Refused('report_link_gone')
      await asRegisterTenant(tenant, (tx) => tx.execute(raw`update register.report_run set revoked_at = ops.now() where id = ${input.reportId}::uuid and revoked_at is null`))
      await audit('register.report.revoke', `report_run:${row.id}`, { outcome: 'ok' })
      return ok('report_revoked', row.id)
    },
  )
}
