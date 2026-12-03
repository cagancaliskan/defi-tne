export const meta = {
  name: 'exchangeof-ai-wave-2',
  description: 'Wave 2 of the Exchange of AI build: the ten area packages in parallel, then one adversarial reviewer per package',
  phases: [
    { title: 'Wave 2', detail: 'Register · Desk · Market seller · Market buyer+RFQ · Transfers · Index · Provider · Compliance · Admin · Report+alerts' },
    { title: 'Wave 2 review', detail: 'one read-only reviewer per package' },
  ],
}

const B = '/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/docs/build/briefs'
const PLAN = '/Users/cagancaliskan/.claude/plans/build-the-whole-system-silly-seahorse.md'
const REPO = '/Users/cagancaliskan/Desktop/T&E/exchangeof-ai'
const PKGS = [
  ['P5-A', 'P5A-register.md'], ['P5-B', 'P5B-desk.md'], ['P5-C', 'P5C-market-seller.md'], ['P5-D', 'P5D-market-buyer-rfq.md'],
  ['P5-E', 'P5E-transfers.md'], ['P5-F', 'P5F-index.md'], ['P5-G', 'P5G-provider.md'], ['P5-H', 'P5H-compliance.md'],
  ['P5-I', 'P5I-admin-dashboards.md'], ['P5-J', 'P5J-report-alerts.md'],
]
const priorFile = args && args.priorFile ? String(args.priorFile) : ''
const prior = priorFile ? `The orchestrator's note and the reports of waves 0–1 (what already exists, what is named how, what was left as a request) are in the file ${priorFile} — read it IN FULL before writing anything.` : ''
// Model routing (founder rule 14 Sep): Opus 5 for the money/lifecycle/index/report packages, Sonnet 5 for the rest.
const MODEL = { 'P5-A': 'opus', 'P5-B': 'sonnet', 'P5-C': 'opus', 'P5-D': 'sonnet', 'P5-E': 'opus', 'P5-F': 'opus', 'P5-G': 'sonnet', 'P5-H': 'sonnet', 'P5-I': 'sonnet', 'P5-J': 'opus' }

// Fallback when resumeFromRunId is unavailable (new session): args.done = ['P5-E', …] skips packages whose
// reports are already saved in args.doneReportsFile. Without args.done the agent calls are identical, so
// resumeFromRunId replays completed agents from cache.
const DONE = new Set((args && args.done) || [])
const doneFile = args && args.doneReportsFile ? String(args.doneReportsFile) : ''
phase('Wave 2')
const results = await parallel(PKGS.map(([id, file]) => () => DONE.has(id) ? Promise.resolve(`(${id} completed in an earlier run — its full report is the "REPORT ${id}" section of ${doneFile}; read it there.)`) : agent(
  `You are executing work package ${id} of the Exchange of AI build. Read, in this order and in full: (1) ${B}/COMMON.md, (2) ${B}/WAVE2-COMMON.md, (3) ${B}/${file}, (4) the approved plan ${PLAN}. Work only in ${REPO} inside the paths your brief says you own. ${prior}\n\nWhen finished, return the report in the exact format COMMON.md specifies.`,
  { label: id, phase: 'Wave 2', effort: 'high', model: MODEL[id] || 'sonnet' })))
const reports = Object.fromEntries(PKGS.map(([id], i) => [id, results[i]]))
log(`wave 2 done: ${Object.values(reports).filter(Boolean).length}/10 reports`)

phase('Wave 2 review')
const REVIEW_SCHEMA = {
  type: 'object',
  properties: {
    package: { type: 'string' },
    verdict: { type: 'string', enum: ['pass', 'pass_with_fixes', 'fail'] },
    findings: { type: 'array', items: { type: 'object', properties: { severity: { type: 'string', enum: ['blocker', 'major', 'minor'] }, file: { type: 'string' }, line: { type: 'number' }, corpus_ref: { type: 'string' }, problem: { type: 'string' }, fix: { type: 'string' } }, required: ['severity', 'file', 'problem', 'fix'] } },
    numbers_differing_from_corpus: { type: 'array', items: { type: 'string' } },
    requests_to_other_packages: { type: 'array', items: { type: 'string' } },
    dead_ends_in_demo_path: { type: 'array', items: { type: 'string' } },
  },
  required: ['package', 'verdict', 'findings', 'numbers_differing_from_corpus', 'requests_to_other_packages', 'dead_ends_in_demo_path'],
}
const reviews = await parallel(PKGS.filter(([id]) => reports[id]).map(([id, file]) => () => agent(
  `You are a READ-ONLY adversarial reviewer for work package ${id} of the Exchange of AI build in ${REPO}. Do not modify files. Read ${B}/COMMON.md, ${B}/WAVE2-COMMON.md, ${B}/${file}, the plan ${PLAN}, the corpus sections the brief names, and the package's page table in docs/design/panel/product.md. Then read the package's actual files and run its verification yourself (gates, its action tests, its Playwright journey in both locales if the DB and build are available — start Postgres with \`pnpm db:up\` and stop it with \`pnpm db:down\` if you started it; never leave \`next start\` running). Try to REFUTE the package: every rule in the named corpus sections with no home; every number differing from the corpus; every figure not rendered through <Figure> with unit/precision/stamp/quality; every enum word translated; every state without a page; every place a user could get stuck in the plan's 20-minute walkthrough through this area (in both locales); every direct update of a state column outside lib/actions/lifecycle/transition.ts; every forbidden string that slipped past the copy gate. Verdict 'fail' only for blockers.\n\nThe package's own report:\n\n${String(reports[id]).slice(0, 20000)}`,
  { label: `review:${id}`, phase: 'Wave 2 review', schema: REVIEW_SCHEMA, agentType: 'general-purpose', effort: 'high', model: 'sonnet' })))

return { reports, reviews: reviews.filter(Boolean) }
