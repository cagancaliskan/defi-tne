/* View-model for `/compliance/sanctions` — the nightly delta log ("the log is what an
   examiner reads"): run time, names screened, hits, fuzzy near-misses, and the disposition
   log with the analyst's own note. 08 §5; TM7 auto-links a red rejection. */
import { clock } from '@/lib/clock'
import { needOf } from '@/lib/queries/staff-reads'
import { raw, rows, toIso, readAsCompliance } from './sql'
import type { AppSession } from '@/lib/auth/session'

export interface DeltaRunSummary {
  runAt: string
  screened: number
  hits: number
  nearMisses: number
}

export interface DispositionRow {
  id: string
  tenantId: string | null
  tenantName: string | null
  subjectType: string
  subjectRef: string
  lists: string[]
  result: 'clear' | 'near_miss' | 'hit'
  score: string | null
  screenedAt: string
  disposition: string | null
  disposedByName: string | null
  deltaRun: boolean
}

export interface SanctionsView {
  asOf: string
  deltaRuns: DeltaRunSummary[]
  open: DispositionRow[]
  recent: DispositionRow[]
}

function toRow(r: {
  id: string; tenant_id: string | null; tenant_name: string | null; subject_type: string; subject_ref: string
  lists: string[]; result: 'clear' | 'near_miss' | 'hit'; score: string | null; screened_at: unknown
  disposition: string | null; disposed_by_name: string | null; delta_run: boolean
}): DispositionRow {
  return {
    id: r.id, tenantId: r.tenant_id, tenantName: r.tenant_name, subjectType: r.subject_type, subjectRef: r.subject_ref,
    lists: r.lists, result: r.result, score: r.score, screenedAt: toIso(r.screened_at as never) as string,
    disposition: r.disposition, disposedByName: r.disposed_by_name, deltaRun: r.delta_run,
  }
}

export async function sanctionsView(session: AppSession): Promise<SanctionsView> {
  const now = clock().iso()
  return readAsCompliance(session, needOf('compliance/sanctions.sanctionsView'), async (tx) => {
    // No `.catch(() => [])` (LP-6): it swallowed every error, the 42501 of a seat that may not
    // read screens included, and an empty run list reads as "no delta run has found anything".
    const runs = await rows<{ run_at: unknown; screened: string; hits: string; near_misses: string }>(
      tx,
      raw`
        select date_trunc('minute', screened_at) as run_at, count(*) as screened,
               count(*) filter (where result = 'hit') as hits,
               count(*) filter (where result = 'near_miss') as near_misses
          from compliance.sanctions_screen
         where delta_run = true
         group by 1
         order by 1 desc
         limit 20
      `,
    )

    const commonSelect = raw`
      select s.id, s.tenant_id, t.display_name as tenant_name, s.subject_type, s.subject_ref, s.lists::text[] as lists,
             s.result, s.score::text as score, s.screened_at, s.disposition, u.name as disposed_by_name, s.delta_run
        from compliance.sanctions_screen s
        left join core.tenant t on t.id = s.tenant_id
        left join auth."user" u on u.id = s.disposed_by
    `

    const open = await rows<Parameters<typeof toRow>[0]>(tx, raw`${commonSelect} where s.disposition is null and s.result <> 'clear' order by s.screened_at asc`)
    const recent = await rows<Parameters<typeof toRow>[0]>(tx, raw`${commonSelect} where s.disposition is not null or s.result = 'clear' order by s.screened_at desc limit 30`)

    return {
      asOf: now,
      deltaRuns: runs.map((r) => ({ runAt: toIso(r.run_at as never) as string, screened: Number(r.screened), hits: Number(r.hits), nearMisses: Number(r.near_misses) })), // lint-fmt-allow: integer counts from count(*), not money
      open: open.map(toRow),
      recent: recent.map(toRow),
    }
  })
}
