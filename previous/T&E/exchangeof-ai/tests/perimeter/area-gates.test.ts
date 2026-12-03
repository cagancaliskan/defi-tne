/* The area perimeter: every refusal a seat meets at an area goes through ONE gate —
   components/auth/customer-gate.tsx — which writes the `audit_event` row and renders
   `<Refusal code rule>` BEFORE any area query runs (WAVE4 conventions; product.md §0 REF).

   Why this exists. At the end of wave 3 the smoke sweep (e2e/journeys/smoke.spec.ts) found
   the same defect in three shapes: RegisterFrame rendered its own REF and wrote no row (every
   /register/* and /settings/{billing,payout} refusal had 0 audit rows); MarketFrame audited
   only the org-type branch it had written, so a `finance` seat opened /signatures/:id with
   no REF and no row; and the desk detail pages queried `market.slice` before any gate, so an
   index seat (app_index holds no market grant) got a 500 instead of a REF. Each frame had
   grown its own role list and its own refusal. These tests hold the frames to the one gate.

   Two halves:
     1. STATIC — every area frame and area layout calls the shared gate before it renders
        children, renders no `<Refusal>` of its own and writes no audit row by hand; every
        page under the four area route groups renders inside one of those frames; and the
        pages that still query before their frame's gate are a named, shrinking list.
     2. ACTION — the gate itself, against the real `writeAudit` over a stubbed transaction:
        exactly one `ops.audit_event` insert per refusal, none for a seat that may enter, the
        right action per area, GOV3's barrier row (and only it) for a staff seat at /index. */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const ROOT = process.cwd()
const src = (p: string) => readFileSync(join(ROOT, p), 'utf8')

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else out.push(relative(ROOT, p))
  }
  return out
}

/** Strip comments so a gate named in prose cannot satisfy the scan. */
function code(p: string): string {
  return src(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

const GATE_CALL = /\b(areaGate|areaRefusal|customerOnlyGate|barrierGate|refuseArea)\(/

// ── 1. static ─────────────────────────────────────────────────────────────────────────

/** Every frame or layout that answers "may this seat be here?" for an area. */
const AREA_FRAMES: { file: string; renders: RegExp }[] = [
  { file: 'components/register/frame.tsx', renders: /\{body\}/ },
  { file: 'app/[locale]/(customer)/market/_components/market-frame.tsx', renders: /return \{ ok: true, session, tenant \}/ },
  { file: 'components/desk/desk-frame.tsx', renders: /\{children\}/ },
  { file: 'components/compliance/frame.tsx', renders: /\{children\}/ },
  { file: 'components/index/index-frame.tsx', renders: /\{children\}/ },
  { file: 'app/[locale]/(index)/layout.tsx', renders: /return children/ },
  { file: 'components/admin/admin-frame.tsx', renders: /\{children\}/ },
  { file: 'components/admin/regulator-frame.tsx', renders: /\{children\}/ },
  { file: 'components/provider/provider-frame.tsx', renders: /\{children\}/ },
  { file: 'components/auth/settings-frame.tsx', renders: /\{children\}/ },
]

const AREA_GROUPS = ['(customer)', '(staff)', '(index)', '(provider)'].map((g) => join('app', '[locale]', g))

describe('every area frame and area layout goes through the shared gate', () => {
  it.each(AREA_FRAMES)('$file calls the gate before it renders, and refuses nothing by hand', ({ file, renders }) => {
    const c = code(file)
    const gate = c.search(GATE_CALL)
    expect(gate, `${file}: no call to the shared gate`).toBeGreaterThan(-1)
    const render = c.search(renders)
    expect(render, `${file}: the render marker moved — update this test with the file`).toBeGreaterThan(-1)
    expect(gate, `${file}: the gate runs after the children render`).toBeLessThan(render)
    expect(c, `${file}: renders its own <Refusal>`).not.toMatch(/<Refusal\b/)
    expect(c, `${file}: writes an audit row by hand`).not.toMatch(/\bwriteAudit\(/)
    expect(c, `${file}: records a barrier attempt by hand`).not.toMatch(/\brecordBarrierAttempt\(/)
  })

  it('finds every layout under the area route groups in the list above', () => {
    const layouts = AREA_GROUPS.flatMap((g) => walk(join(ROOT, g))).filter((f) => f.endsWith('layout.tsx'))
    for (const l of layouts) expect(AREA_FRAMES.map((f) => f.file), l).toContain(l)
  })

  it('finds every *frame* component that renders a refusal state in the list above', () => {
    const frames = walk(join(ROOT, 'components'))
      .concat(walk(join(ROOT, 'app')))
      .filter((f) => /frame\.tsx$/.test(f) && /\b(Refusal|areaGate|areaRefusal|customerOnlyGate|refuseArea|access_denied)\b/.test(code(f)))
    for (const f of frames) expect(AREA_FRAMES.map((x) => x.file), f).toContain(f)
  })

  /** A page that renders none of the gated frames has no gate at all. */
  const GATED_ENTRY = /\b(marketGate|RegisterFrame|DeskFrame|ComplianceFrame|IndexFrame|AdminFrame|RegulatorFrame|ProviderFrame|SettingsFrame)\b/

  /* …UNLESS it renders nothing. A page whose whole body is a `redirect()` reads no rows and
     paints no surface, so there is nothing for a gate to protect: the gate is at the
     destination, which this same test checks. `/settings` is the case — `routes.settings.root`
     has been declared since P0 with no page behind it, so trimming the URL from
     /settings/members to /settings answered 404 on a path the route map says is real.

     The exemption is a PROPERTY, not an allowlist: the file must call `redirect`, and must
     not name a frame or open a query. A page that starts redirecting and later grows a body
     fails this test again, which is the point. */
  const REDIRECT_ONLY = (c: string) => /\bredirect\(\{/.test(c) && !/\bFrame\b/.test(c) && !/\braw`/.test(c)

  it('renders every page under the area route groups inside a gated frame', () => {
    const pages = AREA_GROUPS.flatMap((g) => walk(join(ROOT, g))).filter((f) => f.endsWith('page.tsx'))
    // 108 before batch 1; B1-R retired 20 register, settings and market pages (W3, W4); W5 and W6-R
    // retired 51 staff pages into sheets and views (36 remain under the area groups).
    expect(pages.length).toBeGreaterThan(30)
    for (const p of pages) {
      const c = code(p)
      if (REDIRECT_ONLY(c)) continue
      expect(c, p).toMatch(GATED_ENTRY)
    }
  })

  /* A page whose body awaits a query BEFORE it returns its frame reads rows for a seat the
     frame is about to refuse (and, where the query runs as a role with no grant, answers
     500 instead of REF — E3). The fix is one line at the top of the page:
       const refused = await areaGate(session, locale as Locale, <current>); if (refused) return refused

     EMPTY SINCE SECURITY-R1 (SEC-016, 25 Sep 2026), AND IT STAYS EMPTY. It named forty-four
     pages — nineteen desk, fifteen compliance, nine admin and the regulator's — each of which
     read its rows before its frame refused the seat. Every one gates first now, so the list
     that "may only shrink" has nothing left to shrink: a staff page that queries before its
     gate fails the test below, and the fix is the one line above, never a row here. A page
     gated through marketGate / requireProviderAccess / indexContext().allowed /
     loadRegister's tenant was never listed and is safe the same way. */
  const QUERIES_BEFORE_GATE = new Set<string>([])

  /** The body of the default export up to the first frame it renders. */
  function beforeFrame(file: string): string {
    const c = code(file)
    const start = c.search(/export default async function\s+\w+[^{]*\{/)
    const body = c.slice(start)
    const frame = body.search(/<(DeskFrame|ComplianceFrame|AdminFrame|RegulatorFrame)\b/)
    return frame === -1 ? body : body.slice(0, frame)
  }
  /* `seatCan` joins the exclusions for the same reason `getSession` is on it: it reads no
     rows. It awaits `getSession()` — which React has already cached by this point — and
     returns a pure predicate over the session's role. Every page in the product calls it now
     (it is how a control learns whether to render at all), and counting it as a query would
     fail correctly-gated pages for a reason that has nothing to do with reading a tenant's
     data before the frame is allowed to. */
  const QUERY_BEFORE = /await\s+(?!getTranslations\b|params\b|getSession\b|getLocale\b|areaGate\b|seatCan\b)[\w.]+\(|await Promise\.all\(/

  it('names every staff page that still queries before its gate — and no page that no longer does', () => {
    const staffPages = walk(join(ROOT, 'app', '[locale]', '(staff)')).filter((f) => f.endsWith('page.tsx'))
    for (const p of staffPages) {
      const pre = beforeFrame(p)
      const gated = /\bareaGate\(/.test(pre) && pre.search(/\bareaGate\(/) < pre.search(QUERY_BEFORE)
      const queriesFirst = QUERY_BEFORE.test(pre) && !gated
      if (queriesFirst) expect(QUERIES_BEFORE_GATE.has(p), `${p} queries before its gate and is not on the list`).toBe(true)
      else expect(QUERIES_BEFORE_GATE.has(p), `${p} is gated now — remove it from QUERIES_BEFORE_GATE`).toBe(false)
    }
  })

  /* E3 held the consent and execution record pages to gate before their slice queries. W5
     retired both into the desk transfer sheet (A5 §7.2; their paths answer 308 before any page
     runs) and W5-L2 deleted the files. The sheets that replace them gate before they read too —
     A5 §9.2 extends this file over every `_sheets/*` at the W5 closing gate. */

  /* THE MARKET WORKSPACE (plan v4.1 §1.1, §3.5; 22 Sep 2026). `/market` stops being a hub
     and becomes the workspace: its whole state is in the query string (`?i=&sel=&tab=
     &sheet=&id=…`), and its bodies move into `market/_tabs/*.tsx` and `_sheets/*.tsx`. Two
     ways that goes wrong without failing anything else:
       · a query (listBrowse, instrumentBoard, blotterCounts…) awaited before `marketGate`
         reads rows for a finance/engineer/viewer seat the gate is about to refuse — the
         wave-3 defect this file was written for;
       · `searchParams` read before the gate turns a refused seat's pasted URL into work
         (a uuid resolved, a sheet opened) before the REF renders. The plan's order is
         explicit: the page reads `searchParams` AFTER `marketGate` (§1.1 "URL model").
     So for the page and for every tab body: `marketGate(` is present, and nothing on the
     QUERY_BEFORE list and no `searchParams` read comes before it. The function signature
     is cut off first — destructuring `{ params, searchParams }` there is a declaration,
     not a read. Holds against today's hub page too (gate at `await marketGate({ current })`,
     preceded only by params, setRequestLocale and getTranslations). */
  /* WAVE 2 (W2 closing gate, BUILD-SPEC §3.11 item 2; 25 Sep 2026): the `_tabs/` bodies are
     gone. The Market by role renders `_regions/*` (capacity, offers, mine) and `_views/*` (rows,
     money), and each of those is an async server component that calls `marketGate(` itself
     before its first read — so each is scanned like the page. The sheets are the other shape:
     `_sheets/{buy,ask,documents}.tsx` never gate on their own, they read through the session the
     PAGE's gate handed them (`MarketSheetProps.session`), so the rule for them is below. */
  const MARKET_DIR = join('app', '[locale]', '(customer)', 'market')
  const dirFiles = (sub: string): string[] => {
    try {
      return readdirSync(join(ROOT, MARKET_DIR, sub)).filter((f) => f.endsWith('.tsx')).map((f) => join(MARKET_DIR, sub, f))
    } catch {
      return []
    }
  }
  const workspaceFiles = (): string[] => [join(MARKET_DIR, 'page.tsx'), ...dirFiles('_regions'), ...dirFiles('_views')]
  /** The file's code after the parameter list of its first exported function. */
  const afterSignature = (c: string): string => {
    const fn = c.search(/export\s+(?:default\s+)?async\s+function\b/)
    if (fn === -1) return c
    const sig = /\([\s\S]*?\)\s*(?::[^{=]*)?\{/.exec(c.slice(fn))
    return sig ? c.slice(fn + sig.index + sig[0].length) : c.slice(fn)
  }
  const SEARCH_PARAMS_READ = /\bsearchParams\b/

  it('the market workspace gates before it queries', () => {
    const files = workspaceFiles()
    expect(files[0], 'market/page.tsx is where the workspace lives').toBe(join(MARKET_DIR, 'page.tsx'))
    for (const file of files) {
      const body = afterSignature(code(file))
      const gate = body.search(/\bmarketGate\(/)
      expect(gate, `${file}: no marketGate( call — the workspace body must gate itself`).toBeGreaterThan(-1)
      const pre = body.slice(0, gate)
      expect(pre.match(QUERY_BEFORE)?.[0], `${file}: queries before marketGate`).toBeUndefined()
      expect(pre.match(SEARCH_PARAMS_READ)?.[0], `${file}: reads searchParams before marketGate`).toBeUndefined()
    }
  })

  it('the scan reaches every region and view the Market draws (W2)', () => {
    const files = workspaceFiles()
    for (const f of ['capacity.tsx', 'offers-table.tsx', 'mine.tsx']) expect(files, `_regions/${f} is scanned`).toContain(join(MARKET_DIR, '_regions', f))
    for (const f of ['rows.tsx', 'money.tsx']) expect(files, `_views/${f} is scanned`).toContain(join(MARKET_DIR, '_views', f))
  })

  /* The three Wave 2 sheets (buy, ask, documents) read only through the gated session. The page
     calls `marketGate(` before it reads `searchParams` (above) and hands `gate.session` /
     `gate.tenant` to `<MarketSheet>`; a sheet that read the URL or opened a session of its own
     would be a second, ungated door onto the same rows. */
  // W4 (B1-R): the documents sheet is retired — every signed text is Settings › Agreements.
  it('the buy and ask sheets read through the gated session only', () => {
    const page = afterSignature(code(join(MARKET_DIR, 'page.tsx')))
    const gateAt = page.search(/\bmarketGate\(/)
    const sheetAt = page.search(/<MarketSheet\b/)
    expect(sheetAt, 'page.tsx renders <MarketSheet>').toBeGreaterThan(-1)
    expect(gateAt, 'page.tsx gates before it renders a sheet').toBeLessThan(sheetAt)
    const mount = page.slice(sheetAt, page.indexOf('/>', sheetAt))
    expect(mount).toMatch(/session=\{gate\.session\}/)
    expect(mount).toMatch(/tenant=\{gate\.tenant\}/)
    for (const f of ['buy.tsx', 'ask.tsx']) {
      const file = join(MARKET_DIR, '_sheets', f)
      const c = code(file)
      expect(c, `${file}: takes MarketSheetProps`).toMatch(/\bMarketSheetProps\b/)
      expect(c.match(SEARCH_PARAMS_READ)?.[0], `${file}: reads searchParams`).toBeUndefined()
      expect(c.match(/\b(getSession|requireSession|readSession|auth\.api\.)\b/)?.[0], `${file}: opens a session of its own`).toBeUndefined()
    }
  })

  it('the market-workspace scan is live: it catches a query and a searchParams read ahead of the gate', () => {
    /* Negative control — the rule above passes vacuously on a scan that never matches. */
    const bad = `export default async function P({ params, searchParams }: PageProps<'/[locale]'>) {\n  const { i } = await searchParams\n  const rows = await listBrowse(tx, now)\n  const gate = await marketGate({ current })\n}`
    const body = afterSignature(bad)
    const pre = body.slice(0, body.search(/\bmarketGate\(/))
    expect(pre).toMatch(QUERY_BEFORE)
    expect(pre).toMatch(SEARCH_PARAMS_READ)
    const good = `export default async function P({ params, searchParams }: PageProps<'/[locale]'>) {\n  const { locale } = await params\n  const gate = await marketGate({ current })\n  const { i } = await searchParams\n}`
    const g = afterSignature(good)
    const gpre = g.slice(0, g.search(/\bmarketGate\(/))
    expect(gpre).not.toMatch(QUERY_BEFORE)
    expect(gpre).not.toMatch(SEARCH_PARAMS_READ)
  })
})

// ── 2. the gate, as an action ─────────────────────────────────────────────────────────

type Insert = { action: string; resource: string | null; actor: string | null }
const inserts = vi.hoisted((): Insert[] => [])

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => { throw new Error('tests/perimeter: no database in this suite') },
  authSql: () => { throw new Error('tests/perimeter: no database in this suite') },
  migratorSql: () => { throw new Error('tests/perimeter: no database in this suite') },
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))

/* The transaction the real `writeAudit` runs in. It answers the chain-head read with no row
   (genesis) and records every INSERT INTO ops.audit_event — the rows a refusal writes. */
vi.mock('@/lib/db/withSession', () => ({
  DB_ROLE_BY_ORG_TYPE: { customer: 'app_tenant', provider: 'app_tenant', te_staff: 'app_staff', benchmark_admin: 'app_index', regulator_readonly: 'app_regulator' },
  withSession: async (_ctx: unknown, fn: (tx: unknown) => Promise<unknown>) =>
    fn({
      execute: async (query: { queryChunks: unknown[] }) => {
        const parts: string[] = []
        const params: unknown[] = []
        for (const chunk of query.queryChunks) {
          if (chunk && typeof chunk === 'object' && 'value' in chunk && Array.isArray((chunk as { value: unknown }).value)) {
            parts.push(((chunk as { value: string[] }).value).join(''))
          } else {
            parts.push('$')
            params.push(chunk)
          }
        }
        const text = parts.join('')
        mailState.sqlTexts.push(text)
        if (/insert into ops\.audit_event/.test(text)) {
          // (tenant_id, actor_user_id, actor_role, action, resource_type, resource_id, …)
          const type = params[4] as string | null
          const id = params[5] as string | null
          inserts.push({ action: params[3] as string, resource: type === null ? null : id === null ? type : `${type}:${id}`, actor: params[1] as string | null })
          return [{ id: `ae-${inserts.length}` }]
        }
        return []
      },
    }),
}))

const landingState = vi.hoisted(() => ({
  signedInUserId: 'u-signed-in',
  memberships: [] as { role: string; organizationId: string }[],
  redirects: [] as { href: string; locale: string }[],
}))
vi.mock('@/lib/auth/server', () => ({
  auth: { api: { signInEmail: async () => ({ user: { id: landingState.signedInUserId } }) } },
}))
vi.mock('@/lib/queries/auth/tenant', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  membershipsOf: async () => landingState.memberships,
}))
vi.mock('@/lib/queries/auth/rate-limit', () => ({
  takeSignInToken: async () => ({ allowed: true, remaining: 4, retryAfterMinutes: 0 }),
  clearSignInTokens: async () => {},
  lockoutAttempts: () => 5,
  lockoutWindowMinutes: () => 15,
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async (_key: string, _action: string, fn: () => Promise<unknown>) => ({ replayed: false, value: await fn() }),
}))
const mailState = vi.hoisted(() => ({ sent: [] as unknown[], sqlTexts: [] as string[] }))
vi.mock('@/adapters', () => ({
  adapters: async () => ({ mailer: { send: async (msg: unknown) => { mailState.sent.push(msg); return { outboxId: 'outbox-1' } } } }),
}))
vi.mock('@/i18n/navigation', () => ({
  redirect: (to: { href: string; locale: string }) => {
    landingState.redirects.push(to)
  },
}))
vi.mock('@/lib/auth/session', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  requireSession: async () => ({
    sessionId: 's-ops', userId: 'u-ops', name: 'n', email: 'ops@te-staff.example', status: 'active', locale: 'en',
    organizationId: 'o', organizationName: 'O', role: 'ops_admin', orgType: 'te_staff', kybTier: 'T0',
    memberships: [], impersonatedBy: null, ip: null,
  }),
}))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next-intl/server', () => ({
  getTranslations: async (ns: string) => Object.assign((key: string) => `${ns}.${key}`, { raw: (key: string) => `${ns}.${key}`, has: () => true }),
}))
vi.mock('@/components/app/shell-data', () => ({ shellData: async () => ({ areas: [], nav: [], palette: [], org: null, user: null }) }))
vi.mock('@/components/app/shell', () => ({ Shell: function Shell(props: { children?: ReactNode }) { return props.children ?? null } }))
vi.mock('@/components/figure/state-chip', () => ({ StateChip: function StateChip() { return null } }))

const gate = await import('@/components/auth/customer-gate')
const { Refusal } = await import('@/components/app/refusal')
const { AUTH_REFUSALS } = await import('@/components/auth/refusals')
const { ALL_ROLES, orgTypeOfRole } = await import('@/lib/auth/roles')
const { AREAS_BY_ROLE } = await import('@/lib/queries/auth/shell')
const { AREAS, areaOf, routes, withQuery } = await import('@/lib/routes')
const { mayOpenRole, readRuleOf } = await import('@/lib/auth/page-read')
type Role = (typeof ALL_ROLES)[number]
type AreaKey = (typeof AREAS)[number]['key']

/** A session for `role` in an organisation of `orgType` (its own by default), holding `grants`
 *  (W2 F1 — only a customer owner's count). */
function seat(role: Role | null, orgType?: string, grants: readonly ('sign' | 'buy')[] = []) {
  return {
    sessionId: `s-${role ?? 'none'}`, userId: `u-${role ?? 'none'}`, name: 'n', email: 'e@example.com',
    status: 'active' as const, locale: 'en' as const,
    organizationId: 'o', organizationName: 'O', role,
    orgType: (orgType ?? (role ? orgTypeOfRole(role) : 'customer')) as never, kybTier: 'T2' as const,
    grants, accountKind: 'company' as const, activeMembers: 2,
    memberships: [], impersonatedBy: null, ip: null,
  }
}

function findRefusal(node: ReactNode): ReactElement<{ code: string; rule: string; auditId?: string; message: string }> | null {
  if (Array.isArray(node)) {
    for (const n of node) {
      const hit = findRefusal(n)
      if (hit) return hit
    }
    return null
  }
  if (!isValidElement(node)) return null
  if (node.type === Refusal) return node as ReactElement<{ code: string; rule: string; auditId?: string; message: string }>
  return findRefusal((node.props as { children?: ReactNode }).children)
}

function hasHeading(node: ReactNode): boolean {
  if (Array.isArray(node)) return node.some(hasHeading)
  if (!isValidElement(node)) return false
  if (node.type === 'h1') return true
  return hasHeading((node.props as { children?: ReactNode }).children)
}

/** One path inside each area. */
const INSIDE: Record<AreaKey, string> = {
  register: routes.register.commitments,
  market: routes.market.document('00000000-0000-4000-8000-000000000001'),
  desk: routes.desk.transfer('00000000-0000-4000-8000-000000000002'),
  compliance: routes.compliance.members,
  index: routes.index.series('A'),
  provider: routes.provider.record,
  admin: routes.admin.tools,
  regulator: routes.regulator,
}

beforeEach(() => {
  inserts.length = 0
})

describe('areaGate — one audit row per refusal, written before the REF renders', () => {
  for (const { key } of AREAS) {
    const area = key as AreaKey
    const refused = ALL_ROLES.filter((r) => !AREAS_BY_ROLE[r].includes(area) && !(area === 'index' && orgTypeOfRole(r) === 'te_staff'))
    // Inside the area, the page's read rule (lib/auth/page-read.ts): those it refuses are the
    // page-refusal rows below.
    const allowed = ALL_ROLES.filter((r) => AREAS_BY_ROLE[r].includes(area) && mayOpenRole(r, INSIDE[area]))

    it(`${area}: refuses every role outside the matrix with permission_denied and exactly one ${area}.access_denied row`, async () => {
      for (const role of refused) {
        inserts.length = 0
        const out = await gate.areaGate(seat(role), 'en', INSIDE[area])
        const ref = findRefusal(out)
        expect(ref, `${role} at ${INSIDE[area]}: no <Refusal>`).not.toBeNull()
        expect(ref!.props.code).toBe('permission_denied')
        expect(ref!.props.rule).toBe(AUTH_REFUSALS.permission_denied)
        expect(inserts, `${role} at ${INSIDE[area]}`).toEqual([{ action: `${area}.access_denied`, resource: INSIDE[area], actor: `u-${role}` }])
        expect(ref!.props.auditId, 'the REF quotes the row it wrote').toBe('ae-1')
      }
    })

    it(`${area}: lets every role the matrix and the page's read rule give it through, and writes nothing`, async () => {
      for (const role of allowed) {
        expect(await gate.areaGate(seat(role), 'en', INSIDE[area]), role).toBeNull()
      }
      expect(inserts).toEqual([])
    })
  }

  it('refuses a seat with no role at all (it holds no area), once', async () => {
    const out = await gate.areaGate(seat(null), 'en', routes.desk.root)
    expect(findRefusal(out)?.props.code).toBe('permission_denied')
    expect(inserts.map((i) => i.action)).toEqual(['desk.access_denied'])
  })

  it('is not a refusal when nobody is signed in (that is the sign-in state), and writes nothing', async () => {
    expect(await gate.areaGate(null, 'en', routes.desk.root)).toBeNull()
    expect(await gate.areaRefusal(null, routes.market.root)).toBeNull()
    expect(inserts).toEqual([])
  })

  it('is not a refusal outside an area (auth, settings, method), and writes nothing', async () => {
    for (const p of [routes.auth.login, routes.settings.section('company'), routes.method]) expect(await gate.areaGate(seat('account_owner'), 'en', p), p).toBeNull()
    expect(inserts).toEqual([])
  })

  it('carries an area\'s own sentence and heading when the frame supplies them, never its own code or rule', async () => {
    const out = await gate.areaGate(seat('owner'), 'en', routes.admin.root, { title: 'T', message: 'admin.guard.permissionDenied' })
    const ref = findRefusal(out)!
    expect(ref.props.message).toBe('admin.guard.permissionDenied')
    expect(ref.props.code).toBe('permission_denied')
    expect(hasHeading(out)).toBe(true)
  })
})

describe('GOV3 at the index area — the barrier row, and only it', () => {
  const STAFF = ALL_ROLES.filter((r) => orgTypeOfRole(r) === 'te_staff')

  it.each(STAFF)('%s at /index/* is refused as barrier_crossing with exactly one barrier_crossing_attempt row', async (role) => {
    const out = await gate.areaGate(seat(role), 'en', routes.index.series('A'))
    const ref = findRefusal(out)
    expect(ref?.props.code).toBe('barrier_crossing')
    expect(ref?.props.rule).toBe(AUTH_REFUSALS.barrier_crossing)
    expect(inserts.map((i) => i.action)).toEqual(['barrier_crossing_attempt'])
  })

  it.each(STAFF)('%s meets the (index) layout\'s barrierGate with exactly one row', async (role) => {
    const out = await gate.barrierGate(seat(role), 'en')
    expect(findRefusal(out)?.props.code).toBe('barrier_crossing')
    expect(inserts).toEqual([{ action: 'barrier_crossing_attempt', resource: routes.index.root, actor: `u-${role}` }])
  })

  it('lets an index seat, a customer and the regulator past the barrier (their refusal, if any, is the area\'s)', async () => {
    for (const role of ['index_admin', 'owner', 'reader'] as Role[]) expect(await gate.barrierGate(seat(role), 'en'), role).toBeNull()
    expect(inserts).toEqual([])
  })
})

/* THE MEMBERSHIP PERIMETER (0100; BUILD-SPEC §2.5). A role belongs to its organisation's type.
   `membershipsOf` drops a misfit seat and the database refuses one at COMMIT, so a session
   holding `ops_admin` inside a CUSTOMER organisation should never exist — and if one is built
   anyway, it opens nothing: the role's areas belong to the role in its own organisation type. */
describe('a staff or index role seated in a customer organisation enters nothing (0100)', () => {
  it.each([
    ['ops_admin', 'admin', routes.admin.tools],
    ['ops_admin', 'desk', routes.desk.root],
    ['desk', 'desk', routes.desk.root],
    ['head_compliance', 'compliance', routes.compliance.members],
  ] as const)('customer + %s is refused at /%s with permission_denied and one row', async (role, area, path) => {
    const out = await gate.areaGate(seat(role, 'customer'), 'en', path)
    expect(findRefusal(out)?.props.code).toBe('permission_denied')
    expect(inserts).toEqual([{ action: `${area}.access_denied`, resource: path, actor: `u-${role}` }])
  })

  it.each(['index_admin', 'oversight_member', 'index_analyst'] as const)('customer + %s is refused at /index with permission_denied and one row', async (role) => {
    const out = await gate.areaGate(seat(role, 'customer'), 'en', INSIDE.index)
    expect(findRefusal(out)?.props.code).toBe('permission_denied')
    expect(inserts).toEqual([{ action: 'index.access_denied', resource: INSIDE.index, actor: `u-${role}` }])
  })

  it('the same roles in their own organisation type still enter', async () => {
    expect(await gate.areaGate(seat('ops_admin', 'te_staff'), 'en', routes.admin.tools)).toBeNull()
    expect(await gate.areaGate(seat('index_admin', 'benchmark_admin'), 'en', INSIDE.index)).toBeNull()
    expect(inserts).toEqual([])
  })
})

describe('the body-only and the unconditional forms', () => {
  it('areaRefusal (MarketFrame\'s gate) refuses a finance seat at /market/documents/:id with no heading of its own and one row', async () => {
    const out = await gate.areaRefusal(seat('finance'), INSIDE.market)
    expect(findRefusal(out)?.props.code).toBe('permission_denied')
    expect(hasHeading(out)).toBe(false)
    expect(inserts.map((i) => i.action)).toEqual(['market.access_denied'])
  })

  it('refuseArea (the provider guard\'s stricter predicate) refuses with one provider.access_denied row', async () => {
    const out = await gate.refuseArea(seat('account_owner', 'customer'), 'en', routes.provider.root, 'provider')
    expect(findRefusal(out)?.props.code).toBe('permission_denied')
    expect(inserts.map((i) => i.action)).toEqual(['provider.access_denied'])
  })

  /* SECURITY-R2 SEC2-013 (hand-off H-1): the provider area honours the hold. A provider seat in a
     provider organisation whose session is held is refused with the hold's own code and remedy,
     one provider.access_denied row — never the provider pages. */
  it.each(['account_owner', 'provider_engineer', 'provider_viewer'] as const)('refuseAreaHeld refuses a held %s with mfa_required, the account page, and one provider.access_denied row', async (role) => {
    const out = await gate.refuseAreaHeld({ ...seat(role, 'provider'), hold: 'mfa_enrolment' as never }, 'en', routes.provider.root, 'provider')
    const ref = findRefusal(out)
    expect(ref?.props.code).toBe('mfa_required')
    expect((ref?.props as { action?: { href: string } }).action?.href).toBe(routes.account.security)
    expect(hasHeading(out)).toBe(true)
    expect(inserts).toEqual([{ action: 'provider.access_denied', resource: routes.provider.root, actor: `u-${role}` }])
  })

  it('customerOnlyGate refuses a staff seat at /settings with one settings.access_denied row, and passes a customer', async () => {
    expect(await gate.customerOnlyGate(seat('owner'), 'en', routes.settings.section('payments'), 'settings.access_denied')).toBeNull()
    expect(inserts).toEqual([])
    const out = await gate.customerOnlyGate(seat('desk'), 'en', routes.settings.section('payments'), 'settings.access_denied')
    expect(findRefusal(out)?.props.code).toBe('permission_denied')
    expect(inserts.map((i) => i.action)).toEqual(['settings.access_denied'])
  })

  /* W2 C0 gave the two customer settings pages that deal with money a read rule of their own,
     which this block held the customer gate to. B1-R retired both pages into Settings › Payments
     (their paths answer 308 before any gate runs), and W5-S deleted the two rules (N-4, A4 H-10):
     Payments' own section rule (`SECTION_READ`) refuses the seats they refused, and the Settings
     tests hold it. */
  it('the retired money pages carry no read rule any more (W5-S)', () => {
    expect(readRuleOf('/settings/payout')).toBeNull()
    expect(readRuleOf('/settings/billing')).toBeNull()
  })

  /* W2 F1: a grant adds verbs, never an area. An owner holding both grants enters exactly the
     owner's areas — the market it already had, nothing of the officers' beyond it. */
  it('an owner holding both grants enters exactly AREAS_BY_ROLE.owner', async () => {
    const withGrants = seat('owner', 'customer', ['sign', 'buy'])
    for (const { key } of AREAS) {
      inserts.length = 0
      const out = await gate.areaGate(withGrants, 'en', INSIDE[key as AreaKey])
      const enters = AREAS_BY_ROLE.owner.includes(key as AreaKey)
      if (enters) expect(out, key).toBeNull()
      else expect(findRefusal(out)?.props.code, key).toBe('permission_denied')
    }
  })
})

/* THE PAGE READ RULE (25 Sep 2026, founder answer 5; ADR-0012). A seat inside an area opens
   only the staff pages its read verbs open (`PAGE_READ`, lib/auth/page-read.ts). The refusal is
   the same gate, the same code and the same area audit row — one per attempt, the refusing
   rule named in its detail — and a sentence of its own (`auth.guard.page`): the frame's area
   sentence ("your role does not include the desk") would be false for a seat that is in it. */
describe('areaGate past the area — the page read rule', () => {
  const PAGE_REFUSALS: readonly (readonly [Role, string, AreaKey])[] = [
    ['ops_admin', routes.desk.deals, 'desk'],
    ['ops_admin', routes.desk.root, 'desk'],
    ['ops_admin', routes.compliance.member('00000000-0000-4000-8000-000000000003'), 'compliance'],
    ['ops_admin', routes.compliance.root, 'compliance'],
    ['officer_ceo', routes.desk.deals, 'desk'],
    ['officer_fin', routes.compliance.members, 'compliance'],
    ['compliance', routes.desk.deals, 'desk'],
    ['compliance', routes.desk.lead('sellers', '00000000-0000-4000-8000-000000000004'), 'desk'],
    ['compliance', routes.desk.root, 'desk'],
    // W5-S (A5 §6.1): Today is the desk's own — the officers read the Weekly review.
    ['officer_ceo', routes.desk.root, 'desk'],
    /* W6-R (A6 §5.2): a merged page admits the union of its old seats, and a VIEW or a SHEET the
       seat may not read is refused like a page — same code, same row, the href in the resource. */
    ['officer_ceo', withQuery(routes.desk.reports, { view: 'reconciliation' }), 'desk'],
    ['officer_fin', withQuery(routes.compliance.records, { view: 'screening' }), 'compliance'],
    ['ops_admin', withQuery(routes.desk.reports, { view: 'weekly' }), 'desk'],
    ['compliance', routes.desk.provider('azure_foundry'), 'desk'],
  ]

  it.each(PAGE_REFUSALS)('%s at %s is refused permission_denied, one %s.access_denied row naming the rule', async (role, path, area) => {
    const out = await gate.areaGate(seat(role), 'en', path, { title: 'T', message: 'frame.areaSentence' })
    const ref = findRefusal(out)
    expect(ref, `${role} at ${path}: no <Refusal>`).not.toBeNull()
    expect(ref!.props.code).toBe('permission_denied')
    expect(ref!.props.rule).toBe(AUTH_REFUSALS.permission_denied)
    // Its own sentence, never the frame's area sentence.
    expect(ref!.props.message).toMatch(/^auth\.guard\.page$/)
    expect(hasHeading(out)).toBe(true)
    expect(inserts).toEqual([{ action: `${area}.access_denied`, resource: path, actor: `u-${role}` }])
    expect(ref!.props.auditId).toBe('ae-1')
  })

  it.each([
    ['ops_admin', withQuery(routes.admin.rules, { view: 'instruments' })],
    ['ops_admin', withQuery(routes.desk.reports, { view: 'registers' })],
    ['ops_admin', withQuery(routes.compliance.records, { view: 'halts' })],
    ['officer_ceo', routes.desk.reports],
    ['officer_ceo', withQuery(routes.desk.reports, { view: 'weekly' })],
    ['officer_cto', routes.compliance.root],
    ['officer_fin', withQuery(routes.desk.reports, { view: 'reconciliation' })],
    ['compliance', routes.desk.transfers],
    ['head_compliance', routes.desk.transfer('00000000-0000-4000-8000-000000000005')],
    ['desk_lead', routes.desk.reports],
    ['compliance', withQuery(routes.desk.providers, { view: 'people' })],
    ['desk', routes.desk.deals],
  ] as const)('%s at %s passes the page rule and writes nothing', async (role, path) => {
    expect(await gate.areaGate(seat(role), 'en', path)).toBeNull()
    expect(inserts).toEqual([])
  })

  it('the desk seats meet the AREA refusal at every compliance page (F6), not the page one', async () => {
    for (const role of ['desk', 'desk_lead'] as Role[]) {
      inserts.length = 0
      const out = await gate.areaGate(seat(role), 'en', routes.compliance.members)
      expect(findRefusal(out)?.props.message).toBe('auth.guard.area')
      expect(inserts.map((i) => i.action)).toEqual(['compliance.access_denied'])
    }
  })

  it('a staff path no rule matches opens for nobody, the area\'s own seats included', async () => {
    expect(readRuleOf('/admin/not-a-page')).toBeNull()
    const out = await gate.areaGate(seat('ops_admin'), 'en', '/admin/not-a-page')
    expect(findRefusal(out)?.props.code).toBe('permission_denied')
    expect(inserts.map((i) => i.action)).toEqual(['admin.access_denied'])
  })

  it('areaRefusedInHandler refuses a staff handler by the same rule, with one row', async () => {
    expect(await gate.areaRefusedInHandler(seat('officer_ceo'), routes.desk.deals)).toBe(true)
    expect(await gate.areaRefusedInHandler(seat('desk'), routes.desk.deals)).toBe(false)
    expect(inserts.map((i) => i.action)).toEqual(['desk.access_denied'])
  })
})

// ── 3. the signed-in landing ─────────────────────────────────────────────────────────

const { landingFor, landingForRole } = await import('@/lib/auth/landing')

describe('the landing resolver (lib/auth/landing.ts) — where each seat starts', () => {
  const EXPECTED: Record<Role, string> = {
    // W2 F2: every customer seat lands on Home, the buyer officer included; the engineer and
    // the viewer land on Spend (lib/auth/landing.ts LANDING_OVERRIDE).
    owner: routes.register.root, admin: routes.register.root, finops: routes.register.root,
    finance: routes.register.root, engineer: routes.register.spend, viewer: routes.register.spend,
    signing_officer: routes.register.root,
    buyer_officer: routes.register.root,
    trader: routes.register.root,
    account_owner: routes.provider.root, provider_engineer: routes.provider.root, provider_viewer: routes.provider.root,
    desk: routes.desk.root, desk_lead: routes.desk.root,
    // W5-S (A5 W5-8, W5-9): the officers land on the Weekly review; `/desk` is Today, the desk's.
    officer_ceo: routes.desk.reports, officer_cto: routes.desk.reports, officer_fin: routes.desk.reports,
    compliance: routes.compliance.root, head_compliance: routes.compliance.root,
    ops_admin: routes.admin.root,
    index_admin: routes.index.root, oversight_member: routes.index.root, oversight_independent: routes.index.root, index_analyst: routes.index.root,
    reader: routes.regulator,
  }

  it.each(ALL_ROLES)('%s lands on its first area', (role) => {
    expect(landingForRole(role)).toBe(EXPECTED[role])
    expect(landingFor({ role })).toBe(EXPECTED[role])
  })

  it('lands every seat inside an area it may enter — never on a refusal', () => {
    for (const role of ALL_ROLES) {
      const area = areaOf(landingForRole(role))
      expect(area !== null && AREAS_BY_ROLE[role].includes(area), role).toBe(true)
      // …and on a page its read rule opens (ADR-0012; lib/nav/entry.ts).
      expect(mayOpenRole(role, landingForRole(role)), role).toBe(true)
    }
  })

  it('sends a signed-out visitor to sign in, and a person with no seat to the waitlist', () => {
    expect(landingFor(null)).toBe(routes.auth.login)
    expect(landingFor({ role: null })).toBe(routes.auth.waitlist)
  })

  it('keeps the index area off every staff landing and the admin area for ops_admin alone', () => {
    for (const role of ALL_ROLES) {
      if (orgTypeOfRole(role) === 'te_staff') expect(landingForRole(role)).not.toBe(routes.index.root)
      expect(AREAS_BY_ROLE[role].includes('admin'), role).toBe(role === 'ops_admin')
    }
  })
})

describe('the doors that use it: sign-in', () => {
  const form = (fields: Record<string, string>) => {
    const f = new FormData()
    for (const [k, v] of Object.entries(fields)) f.set(k, v)
    return f
  }

  beforeEach(() => {
    landingState.redirects.length = 0
    landingState.memberships = []
  })

  it.each([
    ['staff-desk', 'desk', routes.desk.root],
    ['staff-compliance', 'compliance', routes.compliance.root],
    ['ops', 'ops_admin', routes.admin.root],
    ['northwind-owner', 'owner', routes.register.root],
    ['lakeshore-buyer', 'buyer_officer', routes.register.root],
    ['index-admin', 'index_admin', routes.index.root],
  ])('signInAction names the landing for %s (%s → %s)', async (_who, role, to) => {
    const { signInAction } = await import('@/lib/actions/auth/sign-in')
    landingState.memberships = [{ role, organizationId: 'o' }]
    const state = await signInAction({ status: 'idle' }, form({ email: 'someone@example.com', password: 'x', idempotencyKey: 'key-12345678' }))
    expect(state).toMatchObject({ status: 'ok', code: 'signed_in', to })
  })

  it('signInAction sends a person with no seat to the waitlist', async () => {
    const { signInAction } = await import('@/lib/actions/auth/sign-in')
    const state = await signInAction({ status: 'idle' }, form({ email: 'someone@example.com', password: 'x', idempotencyKey: 'key-12345679' }))
    expect(state).toMatchObject({ status: 'ok', to: routes.auth.waitlist })
  })

  it('the login form follows the action\'s landing, and falls back to `/` (the same resolver, server-side)', () => {
    /* The redirect moved from a hand-rolled effect in login-form.tsx into <AuthForm>, so
       that EVERY form in the package honours `ActionState.to` — which is what onboarding
       needed: its five steps said "Save and continue" and continued nowhere. The contract
       is unchanged and is asserted in both halves: the action's `to` wins, `fallbackTo`
       (the `?next=` on the sign-in URL) is only consulted when the action named none. */
    expect(code('components/auth/login-form.tsx')).toMatch(/<AuthForm[^>]*fallbackTo=\{next\}/)
    expect(code('components/auth/auth-form.tsx')).toMatch(/state\.status === 'ok' \? \(state\.to \?\? fallbackTo\) : undefined/)
    expect(code('app/[locale]/(landing)/page.tsx')).toMatch(/redirect\(\{ href: landingFor\(session\)/)
  })
})

// ── 4. the auth mails go through the Mailer (triage minor, wave-3 fix:J §3) ─────────────

describe('enqueueOutbox (lib/queries/auth/outbox.ts)', () => {
  it('hands the message to adapters().mailer.send — the real mail.json body — and writes no outbox row by hand', async () => {
    const { enqueueOutbox } = await import('@/lib/queries/auth/outbox')
    mailState.sent.length = 0
    mailState.sqlTexts.length = 0
    const msg = { to: 'a@northwind.example', template: 'invitation.sent', locale: 'tr' as const, vars: { inviterName: 'X', orgName: 'Y', role: 'finance', inviteUrl: 'u' }, idempotencyKey: 'invitation:1' }
    expect(await enqueueOutbox(msg)).toEqual({ outboxId: 'outbox-1' })
    expect(mailState.sent).toEqual([{ to: msg.to, template: msg.template, locale: 'tr', vars: msg.vars, idempotencyKey: msg.idempotencyKey }])
    expect(mailState.sqlTexts.filter((t) => /outbox_message/.test(t))).toEqual([])
    expect(code('lib/queries/auth/outbox.ts')).not.toMatch(/insert into ops\.outbox_message/i)
  })
})
