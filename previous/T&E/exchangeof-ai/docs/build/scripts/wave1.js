export const meta = {
  name: 'exchangeof-ai-wave-1',
  description: 'Wave 1 of the Exchange of AI build: schema → auth (sequential) in parallel with six domain-module packages, mocks and CSV parsers',
  phases: [
    { title: 'Wave 1', detail: 'P1 schema → P2 auth · P3a–f domain · P4a mocks · P4b CSV' },
    { title: 'Wave 1 review', detail: 'one read-only reviewer per package' },
  ],
}

const B = '/private/tmp/claude-501/-Users-cagancaliskan-Desktop-T-E/1d6c706d-4f40-44a5-99da-f68654496e69/scratchpad/briefs'
const PLAN = '/Users/cagancaliskan/.claude/plans/build-the-whole-system-silly-seahorse.md'
const REPO = '/Users/cagancaliskan/Desktop/T&E/exchangeof-ai'

// Model routing (founder rule 14 Sep): Opus 5 for schema/auth/mocks (correctness-heavy, many moving parts),
// Sonnet 5 for the precisely specified pure modules and parsers. Fable 5.1 only when explicitly justified.
const MODEL = { P1: 'opus', P2: 'opus', P3a: 'sonnet', P3b: 'sonnet', P3c: 'sonnet', P3d: 'sonnet', P3e: 'sonnet', P3f: 'sonnet', P4a: 'opus', P4b: 'sonnet' }
const run = (id, file, extra) => agent(
  `You are executing work package ${id} of the Exchange of AI build. Read, in this order and in full: (1) ${B}/COMMON.md, (2) ${B}/${file}, (3) the approved plan ${PLAN}. Work only in ${REPO} inside the paths your brief says you own. ${extra || ''}\nWhen finished, return the report in the exact format COMMON.md specifies.`,
  { label: id, phase: 'Wave 1', effort: 'high', model: MODEL[id] || 'sonnet' })

phase('Wave 1')
const results = await parallel([
  async () => {
    const [p1, p2] = await Promise.all([
      run('P1', 'P1-schema.md', 'Postgres is already running on 127.0.0.1:5432 (docker compose service `db`, container `exchangeof-ai-db`, superuser postgres/postgres, database `exchangeof_ai`, started by the orchestrator with P0\'s placeholder `db/roles.sql` already applied by the init mount) — never `docker compose down` and never `pnpm db:reset` (the volume is shared). Because the init mount only runs on a fresh volume, make `pnpm db:migrate` apply `db/roles.sql` itself, idempotently (DO $$ … IF NOT EXISTS … $$ blocks), before the numbered migrations. P2 (auth) runs concurrently and polls for your `db/migrations/0004_core.sql` and `lib/db/withSession.ts`: write and apply 0001–0004 FIRST, then the rest.'),
      run('P2', 'P2-auth.md', 'P1 (schema) is running concurrently — follow the ordering in your brief (pages first, DB wiring when P1\'s files appear).'),
    ])
    return { P1: p1, P2: p2 }
  },
  () => run('P3a', 'P3a-fmt-dtok-ingest.md'),
  () => run('P3b', 'P3b-strand-spread-lease.md'),
  () => run('P3c', 'P3c-corridor-screen-fees.md'),
  () => run('P3d', 'P3d-lifecycle-rfq-index.md'),
  () => run('P3e', 'P3e-alerts-audit-clock.md'),
  () => run('P3f', 'P3f-fx-desk-facts.md'),
  () => run('P4a', 'P4a-mocks.md'),
  () => run('P4b', 'P4b-csv.md'),
])
const reports = {
  P1: results[0] && results[0].P1, P2: results[0] && results[0].P2,
  P3a: results[1], P3b: results[2], P3c: results[3], P3d: results[4], P3e: results[5], P3f: results[6],
  P4a: results[7], P4b: results[8],
}
log(`wave 1 done: ${Object.entries(reports).filter(([, v]) => v).length}/10 reports`)
if (!(args && args.review)) return { reports, reviews: [] }

phase('Wave 1 review')
const REVIEW_SCHEMA = {
  type: 'object',
  properties: {
    package: { type: 'string' },
    verdict: { type: 'string', enum: ['pass', 'pass_with_fixes', 'fail'] },
    findings: { type: 'array', items: { type: 'object', properties: { severity: { type: 'string', enum: ['blocker', 'major', 'minor'] }, file: { type: 'string' }, line: { type: 'number' }, corpus_ref: { type: 'string' }, problem: { type: 'string' }, fix: { type: 'string' } }, required: ['severity', 'file', 'problem', 'fix'] } },
    numbers_differing_from_corpus: { type: 'array', items: { type: 'string' } },
    requests_to_other_packages: { type: 'array', items: { type: 'string' } },
  },
  required: ['package', 'verdict', 'findings', 'numbers_differing_from_corpus', 'requests_to_other_packages'],
}
const SECTIONS = {
  P1: '16 §7, 05 §2.3.3, 05 §3, 05 §4.4, 05 §6, 20 §2–§3, 08 §2/§6, 04 §8.2–8.5; plan Invariants 2–4, 7, 10–16, 19–23; ADR-01/03/05/09–17',
  P2: '08 §2.1, 08 §6, 07 §6, 20 §7, 05 §2.9; plan ADR-08/09/10/11, Invariants 12/14',
  P3a: '05 §2.11, 05 §2.3.1–2.3.2, 16 §5.2–5.3, 16 §6.1, 05 §2.10 c2–c4',
  P3b: '16 §6.2–6.3, 05 §2.5–2.7, 05 §3 rule (2), 04 §8.2',
  P3c: '20 §5–§6, 08 §2.4, 08 §2.1, 20 §8 A4–A5, 05 §3; plan ADR-02/18',
  P3d: '20 §3–§4, 20 §9, 20 §11–§12, 05 §4.5, 04 §8.2–8.5, 05 §5; plan ADR-01/03/12/13/16',
  P3e: '05 §2.8, 05 §2.9, 16 §10 #7, 05 §2.11.3, 20 §3 clocks; plan ADR-05/19',
  P3f: '05 §3, 09 §6(a)–(c), 05 §6, 03 §4, 12 §4, 06 §1',
  P4a: '16 §10, 08 §2.2, 08 §5, 20 §3/§6, 05 §4.4; plan Adapters, ADR-04/17',
  P4b: '16 §5.1–5.3, 05 §2.2.1, 05 §2.3.1',
}
const reviews = await parallel(Object.entries(reports).filter(([, r]) => r).map(([id, r]) => () => agent(
  `You are a READ-ONLY adversarial reviewer for work package ${id} of the Exchange of AI build in ${REPO}. Do not modify files. Read ${B}/COMMON.md, ${B}/${id === 'P1' ? 'P1-schema.md' : id === 'P2' ? 'P2-auth.md' : id.startsWith('P3') ? { P3a: 'P3a-fmt-dtok-ingest.md', P3b: 'P3b-strand-spread-lease.md', P3c: 'P3c-corridor-screen-fees.md', P3d: 'P3d-lifecycle-rfq-index.md', P3e: 'P3e-alerts-audit-clock.md', P3f: 'P3f-fx-desk-facts.md' }[id] : id === 'P4a' ? 'P4a-mocks.md' : 'P4b-csv.md'}, the plan ${PLAN}, and the corpus sections: ${SECTIONS[id]}. Then read the package's actual files and run its tests yourself (do not trust the report): the gates in COMMON.md rule 13 and the package's own tests (for DB tests you may run \`pnpm db:up\` and MUST run \`pnpm db:down\` afterwards if you started it). Try to REFUTE the package: find every rule in the named corpus sections with no home, every number that differs from the corpus, every invariant that a page could still violate, every test that asserts the wrong value. Verdict 'fail' only for blockers; 'pass_with_fixes' when majors exist.\n\nThe package's own report:\n\n${String(r).slice(0, 20000)}`,
  { label: `review:${id}`, phase: 'Wave 1 review', schema: REVIEW_SCHEMA, agentType: 'general-purpose', effort: 'high', model: 'sonnet' })))

return { reports, reviews: reviews.filter(Boolean) }
