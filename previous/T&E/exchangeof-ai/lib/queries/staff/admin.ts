/* ADMIN › HEALTH — the rows of `/admin` for ops_admin (Wave 5, W5-L4, 26 Sep 2026;
   w5-staff-lists.md §4.6, §5.8).

   One question: IS ANYTHING IN THE MACHINERY BROKEN? So a row exists only for a broken thing —
   a zero draws nothing — and "Everything else ran on time" is said once, under the list, by the
   page (`lastJobAt` below), never as a row.

     fetchAdminFacts(session)            the existing registered reads, each asked only when the
                                         seat holds its verb (a read the seat may not run is an
                                         empty fact, never a `ReadRefused`): the halts in force
                                         (`compliance/halts.halts` — scope and times for every
                                         halt, details only for the scopes the seat could call,
                                         ADR-0012), the last audit verdicts, the job runs and the
                                         queue, the mail outbox, the stale trading-prohibition
                                         records, the barrier attempts, the signed carve-outs not
                                         in effect, the customers whose billing data is late.
                                         Read once per request (`cache`): the landing's rest
                                         line and the list share one read;
     composeAdminHealth(facts, may, now) PURE: one row per broken thing, a zero draws no row;
     adminHealth(session)                the two together: what `staffWorkFor` calls.

   LEAST PRIVILEGE (A5 §6.2). ops_admin reads its own `secret_reads` halts in full and every
   other halt as scope and times: a halt the seat does not `seen` says "Details are not shown to
   your role." and carries no target, no trigger and no caller — the read never selected them.
   A halt is a fact in force, not a job for this seat: it leads the list with its chip and is
   never counted (ops_admin holds no `halt.restore`), and it opens the halt record over the
   halts page (V12). Every other row's one button is a LINK to the page where the thing is
   fixed (A5 W5-3). */
import { getTranslations } from 'next-intl/server'
import { cache } from 'react'

import type { AppSession } from '@/lib/auth/session'
import { clock, DAY_MS } from '@/lib/clock'
import { count, stamp } from '@/lib/fmt/fmt-v0'
import { barrierCrossingAttempts, lastAuditVerdicts } from '@/lib/queries/admin/audit'
import { listJobRuns, listQueuedJobs } from '@/lib/queries/admin/jobs'
import { mockPanel } from '@/lib/queries/admin/mocks'
import { listUsers } from '@/lib/queries/admin/users'
import { halts } from '@/lib/queries/compliance/halts'
import { registerOpsHealth } from '@/lib/queries/desk/ops'
import { pendingCarveOuts } from '@/lib/queries/desk/reference'
import { routes, withQuery } from '@/lib/routes'
import { providerLabel } from '@/lib/ui/labels'
import { mayFor, type May, type StaffRow } from './work-queue'

/** Barrier attempts are counted over this many days (the row says so). */
export const BARRIER_DAYS = 7
/** A failed run is news for a day; after that it is history on /admin/jobs. */
export const FAILED_WINDOW_MS = DAY_MS
/** At most this many failed-job rows, one per job kind (A5 §4.6). */
export const FAILED_KINDS_MAX = 3
/** How many recent runs are read to find the failures and the last run. */
const RUNS_READ = 100

/** What Health is built from. Every string is already the reader's word; every instant ISO-Z. */
export type AdminFacts = {
  halts: { id: string; scope: string; scopeWords: string; seen: boolean; since: string }[]
  /** The last `audit_verify` run: how many chains it saw, how many verify, and when. */
  audit: { ok: number; total: number; at: string } | null
  /** Recent runs, newest first: the failures and the last run come from here. */
  runs: { id: string; kind: string; kindWord: string; status: string; startedAt: string | null; finishedAt: string | null }[]
  /** Queued work, with when it should have run. */
  queued: { id: string; runAfter: string | null; status: string }[]
  /** Messages queued and not sent (of the outbox's most recent fifty). */
  outboxUnsent: number
  staleProhibitions: number
  /** When each barrier-crossing attempt happened. */
  barrierAt: string[]
  carveOuts: { id: string; provider: string }[]
  staleRegisters: number
}

export const NO_ADMIN_FACTS: AdminFacts = { halts: [], audit: null, runs: [], queued: [], outboxUnsent: 0, staleProhibitions: 0, barrierAt: [], carveOuts: [], staleRegisters: 0 }

type Tr = (key: string, vars?: Record<string, string>) => string
type Has = { has: (key: string) => boolean }

/** A code's word under `path`, the code itself when there is none yet. */
function word(t: Tr & Has, path: string, code: string): string {
  return t.has(`${path}.${code}`) ? t(`${path}.${code}`) : code
}

export const fetchAdminFacts = cache(async (session: AppSession): Promise<AdminFacts> => {
  const may = mayFor(session)
  const t = (await getTranslations()) as unknown as Tr & Has
  const none = <T>(v: T) => Promise.resolve(v)

  const [h, verdicts, runs, queued, panel, stale, barrier, carve, registers] = await Promise.all([
    may('compliance.halts.read') || may('compliance.case.read') ? halts(session) : none(null),
    may('admin.audit.read') ? lastAuditVerdicts(session) : none(null),
    may('admin.jobs') ? listJobRuns(session, RUNS_READ) : none([]),
    may('admin.jobs') ? listQueuedJobs(session) : none([]),
    may('admin.mocks') ? mockPanel(session) : none(null),
    may('admin.users') ? listUsers(session, { staleOnly: true }) : none([]),
    may('admin.audit.read') ? barrierCrossingAttempts(session) : none([]),
    may('desk.instruments.read') || may('desk.read') ? pendingCarveOuts(session) : none([]),
    may('desk.ops.read') || may('desk.read') ? registerOpsHealth(session) : none([]),
  ])

  const chains = verdicts ? Object.values(verdicts.byChain) : []
  return {
    halts: (h?.open ?? []).map((x) => ({ id: x.id, scope: x.scope, scopeWords: word(t, 'common.staff.halt.scope', x.scope), seen: x.seen, since: x.haltedAt })),
    audit: verdicts && verdicts.verifiedAt ? { ok: chains.filter((c) => c.ok).length, total: chains.length, at: verdicts.verifiedAt } : null,
    runs: runs.map((r) => ({ id: r.id, kind: r.kind, kindWord: word(t, 'admin.states.jobKind', r.kind), status: r.status, startedAt: r.startedAt, finishedAt: r.finishedAt })),
    queued: queued.map((q) => ({ id: q.id, runAfter: q.runAfter, status: q.status })),
    outboxUnsent: (panel?.outbox ?? []).filter((m) => m.sentAt === null).length,
    staleProhibitions: stale.length,
    barrierAt: barrier.map((e) => e.at).filter((a): a is string => a !== null),
    carveOuts: carve.map((c) => ({ id: c.id, provider: providerLabel(t, c.provider) })),
    staleRegisters: registers.filter((r) => r.scanSlaBreached || r.firstNumberSlaBreached).length,
  }
})

/** An ISO instant as milliseconds; NaN for anything else (a stored instant, not a clock). */
const ms = (iso: string | null): number => (iso === null ? Number.NaN : Date.parse(iso))

/** The last job run's moment — the page's "Everything else ran on time. Last job {time}." —
 *  or null before the first run. Pure. */
export function lastJobAt(facts: Pick<AdminFacts, 'runs'>): string | null {
  let best: string | null = null
  for (const r of facts.runs) {
    const at = r.finishedAt ?? r.startedAt
    if (at !== null && (best === null || ms(at) > ms(best))) best = at
  }
  return best
}

const R = 'admin.health.row'
const ACT = 'admin.health.action'

type Base = Pick<StaffRow, 'kind' | 'key' | 'title' | 'sentence' | 'href' | 'action' | 'created'> & { mine: boolean }

function row(b: Base, halt: { since: string } | null = null): StaffRow {
  return {
    area: 'admin',
    kind: b.kind,
    key: b.key,
    mine: b.mine,
    counted: b.mine && halt === null,
    halt: halt !== null,
    due: null,
    since: halt?.since ?? null,
    until: null,
    waitingDays: null,
    late: false,
    created: b.created,
    title: b.title,
    sentence: b.sentence,
    href: b.href,
    action: b.action,
  }
}

/** "One …" / "{n} …": the one-form key when there is exactly one. */
const oneOrMany = (key: string, n: number, vars: Record<string, string> = {}) =>
  n === 1 ? { key: `${key}One`, vars } : { key, vars: { ...vars, n: count(n) } }

export function composeAdminHealth(facts: AdminFacts, may: May, now: string): StaffRow[] {
  const out: StaffRow[] = []
  const nowMs = ms(now)

  for (const h of facts.halts) {
    // Details only where the read selected them; otherwise the withheld sentence and nothing else.
    const sentence = !h.seen ? `${R}.haltWithheld` : h.scope === 'secret_reads' ? `${R}.haltSecretReads` : null
    out.push(
      row(
        {
          kind: 'halt',
          key: `halt:${h.id}`,
          mine: false,
          created: h.since,
          title: { key: `${R}.haltTitle`, vars: { scope: h.scopeWords } },
          sentence: sentence ? { key: sentence, vars: {} } : { key: 'compliance.todo.row.halt', vars: { target: h.scopeWords } },
          href: routes.compliance.haltSheet(h.id),
          action: null,
        },
        { since: h.since },
      ),
    )
  }

  if (facts.audit && facts.audit.ok < facts.audit.total) {
    out.push(
      row({
        kind: 'audit',
        key: 'audit:chains',
        mine: may('admin.audit.read'),
        created: facts.audit.at,
        title: { key: `${R}.auditTitle`, vars: {} },
        sentence: { key: `${R}.audit`, vars: { ok: count(facts.audit.ok), n: count(facts.audit.total), time: stamp(facts.audit.at) } },
        href: routes.admin.audit,
        action: { labelKey: `${ACT}.openAudit`, href: routes.admin.audit },
      }),
    )
  }

  // Failed in the last day: the newest failure of each kind, at most three kinds.
  const seenKinds = new Set<string>()
  for (const r of facts.runs) {
    if (r.status !== 'failed' || r.startedAt === null) continue
    const age = nowMs - ms(r.startedAt)
    if (!(age >= 0 && age <= FAILED_WINDOW_MS) || seenKinds.has(r.kind)) continue
    if (seenKinds.size >= FAILED_KINDS_MAX) break
    seenKinds.add(r.kind)
    out.push(
      row({
        kind: 'jobs_failed',
        key: `jobs_failed:${r.kind}`,
        mine: may('admin.jobs'),
        created: r.startedAt,
        title: { key: `${R}.jobsTitle`, vars: {} },
        sentence: { key: `${R}.jobFailed`, vars: { job: r.kindWord, time: stamp(r.finishedAt ?? r.startedAt) } },
        href: withQuery(routes.admin.root, { view: 'jobs' }),
        action: { labelKey: `${ACT}.openJobs`, href: withQuery(routes.admin.root, { view: 'jobs' }) },
      }),
    )
  }

  // Work still queued after the moment it should have run.
  const overdue = facts.queued.filter((q) => q.status === 'queued' && q.runAfter !== null && ms(q.runAfter) < nowMs)
  if (overdue.length > 0) {
    out.push(
      row({
        kind: 'jobs_queued',
        key: 'jobs_queued:queue',
        mine: may('admin.jobs'),
        created: overdue.map((q) => q.runAfter!).sort()[0]!,
        title: { key: `${R}.queuedTitle`, vars: {} },
        sentence: oneOrMany(`${R}.queued`, overdue.length),
        href: withQuery(routes.admin.root, { view: 'jobs' }),
        action: { labelKey: `${ACT}.openJobs`, href: withQuery(routes.admin.root, { view: 'jobs' }) },
      }),
    )
  }

  if (facts.outboxUnsent > 0) {
    out.push(
      row({
        kind: 'outbox',
        key: 'outbox:unsent',
        mine: may('admin.mocks'),
        created: now,
        title: { key: `${R}.outboxTitle`, vars: {} },
        sentence: oneOrMany(`${R}.outbox`, facts.outboxUnsent),
        href: withQuery(routes.admin.tools, { open: 'outbox' }),
        action: { labelKey: `${ACT}.openOutbox`, href: withQuery(routes.admin.tools, { open: 'outbox' }) },
      }),
    )
  }

  if (facts.staleProhibitions > 0) {
    out.push(
      row({
        kind: 'prohibition',
        key: 'prohibition:stale',
        mine: may('admin.users'),
        created: now,
        title: { key: `${R}.prohibitionTitle`, vars: {} },
        sentence: oneOrMany(`${R}.prohibition`, facts.staleProhibitions),
        href: withQuery(routes.admin.orgs, { view: 'people' }),
        action: { labelKey: `${ACT}.openPeople`, href: withQuery(routes.admin.orgs, { view: 'people' }) },
      }),
    )
  }

  const recent = facts.barrierAt.filter((at) => {
    const age = nowMs - ms(at)
    return age >= 0 && age <= BARRIER_DAYS * DAY_MS
  })
  if (recent.length > 0) {
    out.push(
      row({
        kind: 'barrier',
        key: 'barrier:attempts',
        mine: may('admin.audit.read'),
        created: [...recent].sort()[0]!,
        title: { key: `${R}.barrierTitle`, vars: {} },
        sentence: oneOrMany(`${R}.barrier`, recent.length, { days: count(BARRIER_DAYS) }),
        href: routes.admin.audit,
        action: { labelKey: `${ACT}.openAudit`, href: routes.admin.audit },
      }),
    )
  }

  for (const c of facts.carveOuts) {
    out.push(
      row({
        kind: 'carve_out',
        key: `carve_out:${c.id}`,
        mine: may('desk.instrument_rule.write'),
        created: now,
        title: { key: `${R}.carveOutTitle`, vars: {} },
        sentence: { key: `${R}.carveOut`, vars: { provider: c.provider } },
        href: routes.admin.rules,
        action: { labelKey: `${ACT}.openRules`, href: routes.admin.rules },
      }),
    )
  }

  if (facts.staleRegisters > 0) {
    out.push(
      row({
        kind: 'ingest',
        key: 'ingest:registers',
        mine: may('desk.ops.read'),
        created: now,
        title: { key: `${R}.ingestTitle`, vars: {} },
        sentence: oneOrMany(`${R}.ingest`, facts.staleRegisters),
        href: withQuery(routes.desk.reports, { view: 'registers' }),
        action: { labelKey: `${ACT}.openRegisters`, href: withQuery(routes.desk.reports, { view: 'registers' }) },
      }),
    )
  }

  return out
}

/** Health's rows for this seat, in no particular order (`staffWorkFor` orders them). */
export async function adminHealth(session: AppSession): Promise<StaffRow[]> {
  return composeAdminHealth(await fetchAdminFacts(session), mayFor(session), clock().iso())
}
