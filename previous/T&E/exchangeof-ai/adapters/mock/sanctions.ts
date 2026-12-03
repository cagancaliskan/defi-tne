/* Sanctions screening (08 §5).

   The lists are fixture rows in `mock.sanctions_list` — OFAC, EU, UK, UN, the two Turkish
   regimes (6415 / 7262) and BIS — each stamped with a `list_version`, because a screen
   without a list version is not a screen: the nightly `sanctions_delta` job re-screens when
   the version moves, and a hit halts settlement.

   Triggers, in the names, so a seed row and a Playwright fixture read the same way:
     `SANCTIONED…`    → hit      (match score 1.0000)
     `SANCTION-NEAR…` → near miss (a deterministic score in the review band, never "clear")

   Scores are deterministic functions of the two names (rules.ts), so the disposition queue
   has something to order by and the same subject always scores the same number. */
import { createHash } from 'node:crypto'

import { UnknownCaseError } from '@/adapters/errors'
import type { SanctionsScreen, ScreenComplete, ScreenOutcome, ScreenSubject } from '@/adapters/types'
import { dec } from '@/domain/decimal'
import type { SanctionsList } from '@/domain/enums'
import { fromJsonb, mockSql, nowIso } from './db'
import { screenSubjects, screenWaits, type SanctionsEntry } from './rules'

/* IDENTITY V2 (Round 4 · Part 3, migration 1205): a screen answers `complete` — or, when a subject's name carries
   `SCREEN-PENDING`, `pending` with a case reference, as an AML-only applicant under review does; the next
   `result(caseRef)` completes it. */
export function createMockSanctions(): SanctionsScreen {
  async function run(subjects: ScreenSubject[]): Promise<ScreenComplete> {
    const rows = await mockSql()<{ list: SanctionsList; entry_name: string; country: string | null; list_version: string }[]>`
      SELECT list::text AS list, entry_name, country, list_version
        FROM mock.sanctions_list
       ORDER BY list, entry_name
    `
    const entries: SanctionsEntry[] = rows.map((r) => ({
      list: r.list,
      entryName: r.entry_name,
      country: r.country,
      listVersion: r.list_version,
    }))
    return { status: 'complete', ...screenSubjects(subjects, entries, nowIso()) }
  }

  async function load(caseRef: string): Promise<{ status: 'pending' | 'complete'; subjects: unknown; outcome: unknown } | null> {
    const rows = await mockSql()<{ status: 'pending' | 'complete'; subjects: unknown; outcome: unknown }[]>`
      SELECT status, subjects, outcome FROM mock.sanctions_case WHERE case_ref = ${caseRef}
    `
    return rows[0] ?? null
  }

  /** A stored outcome, its match scores back as Decimals (JSON carried them as strings). */
  function revive(stored: unknown): ScreenComplete {
    const o = fromJsonb<ScreenComplete>(stored, { status: 'complete', hits: [], screenedAt: nowIso(), listVersion: '' })
    return { ...o, status: 'complete', hits: o.hits.map((h) => ({ ...h, matchScore: dec(String(h.matchScore)) })) }
  }

  return {
    async screen(subjects, opts): Promise<ScreenOutcome> {
      if (!screenWaits(subjects)) return run(subjects)
      const caseRef = `scr_${createHash('sha256').update(JSON.stringify(subjects.map((x) => [x.name, x.country, x.dob ?? null]))).digest('hex').slice(0, 24)}`
      await mockSql()`
        INSERT INTO mock.sanctions_case (case_ref, subjects, reason, created_at)
        VALUES (${caseRef}, ${JSON.stringify(subjects)}::jsonb, ${opts?.reason ?? null}, ${nowIso()}::timestamptz)
        ON CONFLICT (case_ref) DO NOTHING
      `
      const row = await load(caseRef)
      if (row?.status === 'complete') return revive(row.outcome)
      return { status: 'pending', caseRef }
    },

    async result(caseRef): Promise<ScreenOutcome> {
      const row = await load(caseRef)
      if (!row) throw new UnknownCaseError('sanctions', caseRef)
      if (row.status === 'complete') return revive(row.outcome)
      const outcome = await run(fromJsonb<ScreenSubject[]>(row.subjects, []))
      await mockSql()`
        UPDATE mock.sanctions_case SET status = 'complete', outcome = ${JSON.stringify(outcome)}::jsonb, completed_at = ${nowIso()}::timestamptz
         WHERE case_ref = ${caseRef} AND status = 'pending'
      `
      return outcome
    },
  }
}
