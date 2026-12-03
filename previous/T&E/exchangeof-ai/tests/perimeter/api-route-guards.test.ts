/* Every HTTP route under app/ names the gate it stands behind (SECURITY-R1 SEC-049, SEC-058,
   SEC-070; SECURITY-R2 SEC2-017).

   A route handler is not a Server Action: nothing wraps it in `guarded()`, so each one has to
   carry its own gate, and a new one added without any is exactly how `/api/dev/clock` shipped —
   no session, a NODE_ENV test, a `text/plain` body accepted, and any page a developer visited
   could advance the business clock and run every due job. This file holds the inventory:

     · every route.ts under app/ — the API AND the handlers beside the localised pages (the
       exports, the evidence pack, the briefing PDF, the order forms) — is in GATES with the
       symbol that gates it, or in PUBLIC with the reason it needs none — a route in neither
       fails, and so does a listed gate the file no longer calls. SEC2-017 is why the page-side
       handlers joined: `/register/timeline/export` shipped on `register.read` after SEC-051 had
       moved every export to `register.export`, and no inventory saw it;
     · PENDING names a handler a hand-off will add, with the gate it must carry the day it
       lands; until then its absence is expected;
     · `/api/dev/clock` stays deleted (`/admin/clock` and `pnpm clock` cover it);
     · the licensed index API answers `private, no-store` + `Vary: Cookie` on every path
       (SEC-058), through `jsonNoStore`, never a bare `NextResponse.json`;
     · the ERR boundary's `/api/errors/[digest]` exists and is the request-error module's
       handler (SEC-070), and instrumentation.ts wires both of its hooks. */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

import { jsonNoStore, NO_STORE_HEADERS } from '@/app/api/v1/no-store'

const ROOT = process.cwd()
const APP = join(ROOT, 'app')
const API = join(APP, 'api')

function routes(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e)
    if (statSync(p).isDirectory()) routes(p, out)
    else if (e === 'route.ts') out.push(relative(ROOT, p))
  }
  return out
}

/** Route → the call that gates it (a regex over its source). `via` names the module the gate
 *  was moved into when the route only delegates, and what that module must still call. */
const GATES: Record<string, { gate: RegExp; why: string; via?: { file: string; gate: RegExp } }> = {
  'app/api/auth/[...all]/route.ts': { gate: /toNextJsHandler\(auth\.handler\)/, why: "Better Auth's own endpoints, behind its disabledPaths and the httpPerimeter belt (lib/auth/server.ts)" },
  /* The job routes share one door since the free stack's /api/jobs/due (P1, 19 Oct 2026): `cronAuthorised`, moved
     unchanged out of the [kind] route (a route file may export only its handlers). Each route asks it and answers 401
     before it runs anything; the door itself still refuses a weak secret and compares in constant time. */
  'app/api/jobs/[kind]/route.ts': {
    gate: /if \(!cronAuthorised\(request\)\)[\s\S]*status: 401[\s\S]*runKind\(kind\)/,
    why: 'CRON_SECRET, refused when weak, compared in constant time',
    via: { file: 'lib/jobs/cron-auth.ts', gate: /isWeakSecret\(secret\)\) return false[\s\S]*secretEquals\(/ },
  },
  'app/api/jobs/due/route.ts': {
    gate: /if \(!cronAuthorised\(request\)\)[\s\S]*status: 401[\s\S]*runScheduledDue\(\)/,
    why: "CRON_SECRET, the [kind] route's own door, before the scheduled pass runs anything (free stack P1)",
    via: { file: 'lib/jobs/cron-auth.ts', gate: /isWeakSecret\(secret\)\) return false[\s\S]*secretEquals\(/ },
  },
  'app/api/r/[id]/pdf/route.ts': { gate: /respondWith\(/, why: 'the signed report link (lib/report/link.ts openReport)' },
  'app/api/r/[id]/json/route.ts': { gate: /respondWith\(/, why: 'the signed report link (lib/report/link.ts openReport)' },
  'app/api/r/[id]/csv/route.ts': { gate: /respondWith\(/, why: 'the signed report link (lib/report/link.ts openReport)' },
  'app/api/v1/index/[series]/[date]/route.ts': {
    gate: /answerPointOn\(series, date\)/,
    why: 'history needs a licensed organisation, asked before any other day is read (F-2b); the current day is public (05 §5)',
    via: { file: 'lib/index/api.ts', gate: /if \(!\(await d\.licensed\(\)\)\) return \{ status: 402[\s\S]*await d\.pointOn\([\s\S]*getSession\(\)[\s\S]*hasHistoryLicence\(/ },
  },
  'app/api/v1/index/[series]/history/route.ts': { gate: /getSession\(\)[\s\S]*hasHistoryLicence\(/, why: 'a licensed organisation only (05 §5)' },

  /* The handlers beside the localised pages (SEC2-017). Each answers 401 before anything else,
     then its own gate, before any read. */
  /* The three register exports, moved at B1-R (BUILD-SPEC-W3-7 V27): each old path answers 308
     to its new one (lib/routes.ts `RETIRED`), and each keeps its gate. The two beside Commitments
     ask the register area and the page's read rule first (`areaRefusedInHandler`, with its row);
     /settings is not an area, so the audit export writes the Settings refusal row itself. */
  'app/[locale]/(customer)/settings/audit/export/route.ts': {
    gate: /getSession\(\)[\s\S]*can\(session, 'register\.export'\)[\s\S]*writeAuditOnce\([\s\S]*'settings\.access_denied'[\s\S]*auditEvents\(/,
    why: 'the audit chain leaves the platform: register.export (SEC-051), asked before the read, the refusal recorded',
  },
  'app/[locale]/(customer)/register/commitments/export/accounting/route.ts': {
    gate: /getSession\(\)[\s\S]*areaRefusedInHandler\(session, routes\.register\.accountingExport\)[\s\S]*can\(session, 'register\.export'\)[\s\S]*reviewedScheduleRows\(/,
    why: 'the lease schedule leaves the platform: the register area and its read rule, then register.export (SEC-051), before the read',
  },
  'app/[locale]/(customer)/register/commitments/export/route.ts': {
    gate: /getSession\(\)[\s\S]*areaRefusedInHandler\(session, routes\.register\.commitmentsExport\)[\s\S]*can\(session, 'register\.export'\)[\s\S]*listCommitments\(/,
    why: "the whole commitment book at machine precision: the register area, then register.export, not register.read (SEC2-017; hand-off H-2)",
  },
  'app/[locale]/(customer)/market/export/route.ts': {
    gate: /getSession\(\)[\s\S]*areaRefusedInHandler\(session, routes\.market\.export\)[\s\S]*activeTenant\(session\)/,
    why: 'what the market workspace shows this seat: the market area and its read rule, then a customer tenant (marketGate without a tier)',
  },
  'app/[locale]/(customer)/market/evidence/[packId]/json/route.ts': {
    gate: /getSession\(\)[\s\S]*areaRefusedInHandler\(session, routes\.market\.evidence\(packId\)\)[\s\S]*evidenceView\(/,
    why: 'a party to the slice: the market area (SEC-050), then RLS on the pack',
  },
  'app/[locale]/(provider)/provider/briefing/pdf/route.ts': {
    gate: /getSession\(\)[\s\S]*providerAreaStatus\(session\)[\s\S]*'held'[\s\S]*briefing\(session\)/,
    why: "a provider seat in a provider organisation, not under a hold: providerAreaStatus (SEC2-013; hand-off H-1), before briefing()",
  },
  'app/[locale]/(staff)/compliance/terms/[id]/order-form/route.ts': {
    gate: /getSession\(\)[\s\S]*areaRefusedInHandler\(session, routes\.compliance\.termsOrderForm\(id\)\)[\s\S]*termsCheckOrderForm\(/,
    why: "the compliance area and the page's read rule (lib/auth/page-read.ts), then the terms check's own read",
  },
  /* The SEC2 hand-off commit's three handlers (H-13, H-7), each a re-export of the module that
     gates it. */
  'app/[locale]/(customer)/register/commitments/order-form/route.ts': {
    gate: /export \{ POST \} from '@\/lib\/actions\/register\/order-form-handler'/,
    why: "H-13 (B1-S N-3): L9's upload handler, which checks the origin, the session and register.commitment.write before it reads the body",
    via: { file: 'lib/actions/register/order-form-handler.ts', gate: /getSession\(\)[\s\S]*\bassert\(session, PERMISSION\)[\s\S]*readCapped\(/ },
  },
  /* Round 4 · Part 2, debt #56 (L-REGISTER): the usage CSV upload, the same shape as the Order Form
     upload above. */
  'app/[locale]/(customer)/register/usage-csv/route.ts': {
    gate: /export \{ POST \} from '@\/lib\/actions\/register\/csv-handler'/,
    why: "the usage CSV upload (debt #56, SEC2-021): the origin, a session, a customer organisation and register.source.connect before a byte of the body, then a streamed cap",
    via: { file: 'lib/actions/register/csv-handler.ts', gate: /crossOrigin\(req\)[\s\S]*getSession\(\)[\s\S]*\bassert\(session, PERMISSION\)[\s\S]*readCapped\(/ },
  },
  'app/[locale]/(customer)/register/commitments/[id]/order-form/route.ts': {
    gate: /export \{ GET \} from '@\/lib\/queries\/register\/order-form'/,
    why: "H-13 (B1-S N-3): L9's read, which asks the register area, register.read and writes its required row before the blob leaves",
    via: { file: 'lib/queries/register/order-form.ts', gate: /getSession\(\)[\s\S]*areaRefusedInHandler\(session, current\)[\s\S]*can\(session, 'register\.read'\)[\s\S]*orderFormOf\(/ },
  },
  'app/[locale]/(staff)/desk/authorities/[id]/evidence/route.ts': {
    gate: /export \{ GET \} from '@\/lib\/actions\/desk\/authority-evidence-handler'/,
    why: "H-7 (SEC2-003): L6's handler — the desk area and desk.authority.confirm, then authorityEvidence, which writes its row before the bytes",
    via: { file: 'lib/actions/desk/authority-evidence-handler.ts', gate: /getSession\(\)[\s\S]*areaRefusedInHandler\(session, authorityEvidencePath\(id\)\)[\s\S]*authorityEvidence\(session, id\)/ },
  },
  /* WAVE 6 (W6-C0, 26 Sep 2026; w6-staff-merges.md §7.1). Three handlers the W6 lanes build, landed
     by the contract commit as STUBS so their route keys exist: each asks for a session and the gate
     of the page it serves, then answers 404 and reads nothing. The lane that builds one widens its
     regex here to the finished gate — the view's own rule and the registered read. */
  'app/[locale]/(staff)/compliance/records/export/route.ts': {
    gate: /getSession\(\)[\s\S]*areaRefusedInHandler\(session, routes\.compliance\.recordsExport\)[\s\S]*areaRefusedInHandler\(session, withQuery\(routes\.compliance\.records, \{ view \}\)\)[\s\S]*tableOf\(view, session\)/,
    why: "W6-L2: the compliance area and the Records read rule, then the view's own QUERY_READ rule asked with the page's href, before the view's registered read",
  },
  /* W6-L3 (26 Sep 2026): the two CSV handlers, finished — the gate first, then the view's own read
     (the one its table renders from), never before. And the support search's sealing handler
     (BUILD-SPEC-W3-7 V15, SEC2-020): the origin, the session, the capped body, then the admin area
     and the VIEW's read rule, before it seals anything; it reads nobody. */
  'app/[locale]/(staff)/admin/audit/export/route.ts': {
    gate: /getSession\(\)[\s\S]*areaRefusedInHandler\(session, routes\.admin\.auditExport\)[\s\S]*lastAuditVerdicts\(session\)[\s\S]*barrierCrossingAttempts\(session\)/,
    why: 'the audit views leave the platform: the admin area and admin.audit.read (lib/auth/page-read.ts) before any chain is read',
  },
  'app/api/regulator/[view]/route.ts': {
    gate: /getSession\(\)[\s\S]*areaRefusedInHandler\(session, routes\.regulator\)[\s\S]*orgType !== 'regulator_readonly'[\s\S]*marketFiveForRegulator\(session\)/,
    why: "the regulator's area and regulator.read, asked for the Regulator page, then a regulator seat — before any readAsRegulator read",
  },
  'app/[locale]/(staff)/admin/orgs/find/route.ts': {
    gate: /crossOrigin\(req\)[\s\S]*getSession\(\)[\s\S]*readCapped\([\s\S]*areaRefusedInHandler\(session, searchGateHref\(post\.scope\)\)[\s\S]*sealSearch\(/,
    why: "the support search's seal (V15, SEC2-020): the origin, a session, a capped form, then the admin area and the view's read rule — it seals the query and reads nobody",
  },
  /* Round 4 · Part 2 (debt register #68): Compliance › Members' search, the same sealing shape as
     the support search — the origin, the session, the capped body, then the compliance area and
     Members' own read rule, before it seals the query for the `members` scope. It reads nobody;
     the Members page opens the seal, spends the budget and writes the audit row. */
  'app/[locale]/(staff)/compliance/members/find/route.ts': {
    gate: /crossOrigin\(req\)[\s\S]*getSession\(\)[\s\S]*readCapped\([\s\S]*areaRefusedInHandler\(session, routes\.compliance\.members\)[\s\S]*sealSearch\(/,
    why: "Compliance › Members' search seal (debt #68, SEC2-020): the origin, a session, a capped form, then the compliance area and Members' read rule; it seals the query (scope members) and reads nobody",
  },
  /* Round 4 · Part 3 · Stage A, lane L1 (ADR-0017 §3 decision 2): the door to a vendor's own page. A session first,
     then the purpose's resolver (which checks the id is the session's), then a target that is a same-origin path or
     a vendor hosted-page host — never an open redirect. */
  'app/[locale]/go/[purpose]/route.ts': {
    gate: /return goHandler\(req, params\)/,
    why: 'the vendor door: a known purpose, a session, the purpose\'s resolver, and only a same-origin or vendor hosted-page target (lib/vendor-nav/handlers.ts)',
    via: { file: 'lib/vendor-nav/handlers.ts', gate: /isVendorPurpose\(purpose\)[\s\S]*getSession\(\)[\s\S]*GO\[purpose\][\s\S]*navigationTarget\(answer\.url, origin\)/ },
  },
  /* The mock vendor's page acting (dev, e2e, a staging walkthrough on an explicit mock): a cross-site post refused,
     then 404 unless the mock vendor exists here (never production, never with the real adapter chosen). */
  'app/[locale]/dev/mock-hosted/[purpose]/complete/route.ts': {
    gate: /crossOrigin\(req\)[\s\S]*mockHostedAllowed\(purpose\)[\s\S]*completeHosted\(/,
    why: 'the mock hosted page: same origin only, and only where the mock vendor exists (lib/vendor-nav/mock-hosted.ts) — it acts on mock state and reads nobody',
  },
  /* Round 4 · Part 3 · Stage A, lane L7 (ADR-0017 §3 decision 10): the chunked upload's two routes. The origin, a
     session and a customer organisation, then the PURPOSE's permission (the consuming handler's own verb), before a
     session is opened or a byte of a part is read; the 1303 doors bind every session to its tenant and person. */
  'app/api/uploads/route.ts': {
    gate: /export \{ openUploadHandler as POST \} from '@\/lib\/uploads\/handlers'/,
    why: 'opens a chunked upload: the origin, a session, a customer organisation and the purpose\'s permission before ops.upload_open',
    via: { file: 'lib/uploads/handlers.ts', gate: /crossOrigin\(req\)[\s\S]*getSession\(\)[\s\S]*activeTenant\(session\)[\s\S]*\bassert\(session, permission\)[\s\S]*openUpload\(/ },
  },
  'app/api/uploads/[id]/parts/[n]/route.ts': {
    gate: /export \{ putPartHandler as PUT \} from '@\/lib\/uploads\/handlers'/,
    why: "one 4 MiB part: the origin, a session, the person's own session row and its purpose's permission, then a capped read",
    via: { file: 'lib/uploads/handlers.ts', gate: /export async function putPartHandler[\s\S]*whoIsAsking\(req\)[\s\S]*uploadOf\(who\.tenant, id\)[\s\S]*permitted\(who\.session, upload\.purpose\)[\s\S]*readCapped\(req\.body, UPLOAD_PART_BYTES\)/ },
  },
  /* Round 4 · Part 3 · Stage A, lane L2 (ADR-0017 §3 decision 3): the webhook inbox. A provider has no session, so the
     gate is the provider's own proof over the raw bytes — a signature (Stripe, Sumsub, iyzico) or Basic credentials and
     Postmark's source addresses — checked before anything is parsed or stored (tests/perimeter/webhook-verifiers.test.ts). */
  'app/api/webhooks/[provider]/route.ts': {
    gate: /isWebhookProvider\(provider\)[\s\S]*readCapped\(req\.body, MAX_WEBHOOK_BYTES\)[\s\S]*verifyWebhook\(provider,[\s\S]*if \(!verdict\.ok\)[\s\S]*storeWebhookEvent\(/,
    why: "a provider's webhook: a known provider, at most 1 MB, then its signature or Basic credentials and source address (lib/webhooks/verify/*) before the inbox insert",
  },
  /* Round 4 · Part 3 · Stage A, lane L2 (RFC 8058; connect-list row 34): one-click unsubscribe. The POST comes from the
     mail receiver's servers with no session, cookie or origin of ours, so the gate is the token the mail carried (the
     page's button proves itself the same way), the exact RFC 8058 body, and a per-network throttle, before the row. */
  'app/api/mail/unsubscribe/[token]/route.ts': {
    gate: /export async function POST\(req: Request, ctx: Ctx\)[\s\S]*answerOneClickUnsubscribe\(req, token\)/,
    why: 'one-click unsubscribe: the token shape, then exactly the RFC 8058 body under a small cap, then the coarse-network throttle, before deleteByUnsubscribeToken',
    via: { file: 'lib/mail/unsubscribe.ts', gate: /export async function answerOneClickUnsubscribe[\s\S]*UNSUBSCRIBE_TOKEN_SHAPE\.test\(token\)[\s\S]*readOneClick\(req\)[\s\S]*takeToken\(`mail\.unsubscribe:\$\{network\}`[\s\S]*deleteByUnsubscribeToken\(token\)/ },
  },
}

/** Handlers a hand-off will add, and the gate each must carry when it does. Absent is fine;
 *  present and ungated is not. Once one lands, move it to GATES. */
const PENDING: Record<string, { gate: RegExp; why: string; via?: { file: string; gate: RegExp } }> = {
  // Empty since the SEC2 hand-off commit landed H-13's two order-form routes and H-7's evidence route.
}

/** Routes that are public on purpose. */
const PUBLIC: Record<string, string> = {
  'app/api/v1/index/restatements/route.ts': 'the restatement feed is public by rule: silently restating is what a published series may not do (04 §8.5)',
  'app/api/v1/landing/beacon/route.ts': "the signed-out landing's first-party counter (Round 3 · Stage 10): reads nobody, answers 204 with no body or cookie whatever it is sent (lib/landing/beacon.ts), refuses another site's post, caps the body at 200 bytes, is metered per coarse client network, and adds one to a day-and-locale count through ops.landing_count (1006)",
  'app/[locale]/back/[purpose]/route.ts': "where a vendor's page sends the person back (Round 4 · Part 3, ADR-0017 §3 decision 2): a 303 to the purpose's own page, carrying only `returned` and an `outcome` of complete|cancel; it reads nobody without a resolver, and a resolver re-checks the session it is given (lib/vendor-nav/registry.ts)",
  'app/api/errors/[digest]/route.ts': 'answers only whether a digest the caller already holds was recorded, with an opaque random reference (never the row id) — no message, path or actor (lib/db/request-error.ts); the digest shape is checked before SQL, and the lookup is metered per coarse client network',
  // Round 4 · Part 3 · Stage A, lane L8 (ADR-0017 §3 decision 13; connect-list rows 1, 2, 36).
  'app/api/health/route.ts': "the status page's and the deploy smoke's reading: the tier, whether the database answered, the latest applied migration's filename and count, and each adapter's mode word — names only, never a URL, key, host or value; it reads nobody, takes no input, and one reading is kept ten seconds per process (lib/db/health.ts)",
}

const all = routes(API)
const everyRoute = routes(APP)

describe('every route handler under app/ names its gate', () => {
  it('finds the routes (the scan is not silently empty)', () => {
    expect(all.length).toBeGreaterThanOrEqual(8)
    expect(everyRoute.length).toBeGreaterThanOrEqual(15)
    expect(everyRoute.some((f) => f.startsWith('app/[locale]/'))).toBe(true)
  })

  it.each(everyRoute)('%s is gated or listed as public', (file) => {
    const spec = GATES[file] ?? PENDING[file]
    expect(spec !== undefined || file in PUBLIC, `${file} is in neither GATES nor PUBLIC — add its gate, or say why it is public`).toBe(true)
    if (spec) expect(readFileSync(join(ROOT, file), 'utf8'), spec.why).toMatch(spec.gate)
    const via = spec?.via
    if (via) expect(readFileSync(join(ROOT, via.file), 'utf8'), `${file} delegates its gate to ${via.file}`).toMatch(via.gate)
  })

  it('lists no route that no longer exists (a PENDING one may not exist yet)', () => {
    for (const f of [...Object.keys(GATES), ...Object.keys(PUBLIC)]) expect(existsSync(join(ROOT, f)), f).toBe(true)
  })

  it('no route is both gated and public, or both gated and pending', () => {
    for (const f of Object.keys(GATES)) {
      expect(f in PUBLIC, f).toBe(false)
      expect(f in PENDING, f).toBe(false)
    }
  })

  it('every export handler answers only with register.export or its area: none reads on register.read alone (SEC2-017)', () => {
    for (const f of everyRoute.filter((r) => /\/export\/route\.ts$/.test(r))) {
      expect(readFileSync(join(ROOT, f), 'utf8'), f).not.toMatch(/can\(session, 'register\.read'\)/)
    }
  })
})

describe('SEC-049: the dev clock endpoint stays deleted', () => {
  it('app/api/dev/clock has no route', () => {
    expect(existsSync(join(API, 'dev', 'clock', 'route.ts'))).toBe(false)
    expect(all.some((f) => f.includes('/dev/clock/'))).toBe(false)
  })
})

describe('SEC-058: the index API is private, no-store', () => {
  const v1 = all.filter((f) => f.startsWith('app/api/v1/'))

  it.each(v1)('%s answers only through jsonNoStore', (file) => {
    const src = readFileSync(join(ROOT, file), 'utf8')
    expect(src).toMatch(/jsonNoStore\(/)
    expect(src).not.toMatch(/NextResponse\.json\(|Response\.json\(|new (Next)?Response\(/)
  })

  it('jsonNoStore sets private, no-store and Vary: Cookie on every status', async () => {
    expect(NO_STORE_HEADERS).toEqual({ 'Cache-Control': 'private, no-store', Vary: 'Cookie' })
    for (const status of [200, 402, 404, 503]) {
      const res = jsonNoStore({ ok: status }, { status })
      expect(res.status).toBe(status)
      expect(res.headers.get('cache-control')).toBe('private, no-store')
      expect(res.headers.get('vary')).toBe('Cookie')
      expect(await res.json()).toEqual({ ok: status })
    }
  })
})

describe('SEC-070: the ERR reference is wired end to end', () => {
  it('/api/errors/[digest] is the request-error handler', () => {
    const src = readFileSync(join(API, 'errors', '[digest]', 'route.ts'), 'utf8')
    // Fix round: the lookup is metered per coarse client network, so the address goes in too.
    expect(src).toMatch(/return requestErrorReferenceResponse\(digest, clientIp\(req\.headers\)\)/)
  })

  it('instrumentation.ts runs the boot check and records request errors, in the Node runtime only', () => {
    const src = readFileSync(join(ROOT, 'instrumentation.ts'), 'utf8')
    expect(src).toMatch(/export async function register\(\)[\s\S]*NEXT_RUNTIME === 'nodejs'[\s\S]*assertBootEnv\(\)/)
    expect(src).toMatch(/export const onRequestError[\s\S]*NEXT_RUNTIME === 'nodejs'[\s\S]*recordRequestError\(/)
  })
})
