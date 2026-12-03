/* WHO OPENS WHICH STAFF PAGE (25 Sep 2026, founder answer 5: "they should see less of each other's
   data. No unnecessary data should be shown."; ADR-0012 staff least privilege, T1 and T2).

   T1 · Every role × every staff page, walked from the (staff) route group's page files: `mayOpen`
        (lib/auth/access.ts — the area, then the page's read rule) equals the table below, which
        is the design's matrix (decisions/least-privilege.md §2.1–2.3 with F6: the desk seats have
        no Compliance area). A new staff page fails here until it has a rule AND a row.
   T2 · Every staff page has a read rule, and every rule is the first match of some page (none
        dead, none shadowed). Every nav item is offered to exactly the seats its page opens for
        (a semantic parity: an item with no `permissions` is offered to the whole area, so its
        page must open for the whole area). Every area opens (`entryOf`) at a page each of its
        roles may open. `entityViewerOf` (the shell's restatement) equals `mayOpen`.

   Every ruled area's rail is held to it: the desk and compliance rails got their `permissions`
   in LP-2 and LP-1, and the LP closing gate deleted the pending list that waited on them. */
import { readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

import type { OrgType } from '@/domain/enums'
import { PAGE_READ, RULED_AREAS, mayOpenRole, readRuleOf } from '@/lib/auth/page-read'
import { ALL_ROLES, hasPermission, orgTypeOfRole, type Role } from '@/lib/auth/roles'
import { RETIRED, areaOf, routes, withQuery, type AreaKey } from '@/lib/routes'

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => {
    throw new Error('tests/perimeter: no database in this suite')
  },
  authSql: () => {
    throw new Error('tests/perimeter: no database in this suite')
  },
  migratorSql: () => {
    throw new Error('tests/perimeter: no database in this suite')
  },
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))
vi.mock('@/lib/auth/session', () => ({
  NotSignedIn: class NotSignedIn extends Error {},
  NotPermitted: class NotPermitted extends Error {},
  getSession: async () => null,
}))
vi.mock('@/components/app/shell-data', () => ({ shellData: async () => ({ areas: [], nav: [], palette: [] }) }))

const { mayOpen } = await import('@/lib/auth/access')
const { AREAS_BY_ROLE, entityViewerOf } = await import('@/lib/queries/auth/shell')
const { entryOf } = await import('@/lib/nav/entry')
const { NAV } = await import('@/lib/nav')

const ROOT = process.cwd()
const ID = '00000000-0000-4000-8000-000000000001'

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else out.push(relative(ROOT, p).split(sep).join('/'))
  }
  return out
}

/** The URL a page file serves, dynamic segments filled (`[p]` is a provider code). */
function pathOfPage(file: string, group: string): string {
  const segs = file
    .slice(`app/[locale]/${group}/`.length)
    .replace(/\/?page\.tsx$/, '')
    .split('/')
    .filter(Boolean)
    .map((s) => (s === '[p]' ? 'azure_foundry' : /^\[.+\]$/.test(s) ? ID : s))
  return `/${segs.join('/')}`
}

/* A PAGE BEHIND A 308 IS NOT SERVED (W5-S). A `RETIRED` row (lib/routes.ts) answers before any
   page, gate or rule runs — next.config.ts `redirects()` — so a page file whose path it matches
   is dead code until its lane deletes it, and no seat opens it. The walk leaves those out, so the
   matrix and the counts below are the same the day a lane deletes the file (W5-L2's four desk
   records, W5-L3's KYB record) as the day before. The pattern is next.config's: a `:name(re)`
   segment is its regex, a bare `:name` one segment. */
function retiredPattern(from: string): RegExp {
  let out = ''
  let at = 0
  for (const m of from.matchAll(/:([A-Za-z_]\w*)(?:\(([^)]*)\))?/g)) {
    out += from.slice(at, m.index).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    out += `(?:${m[2] ?? '[^/]+'})`
    at = (m.index ?? 0) + m[0].length
  }
  out += from.slice(at).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`^${out}$`)
}
const RETIRED_PATTERNS = RETIRED.map((r) => retiredPattern(r.from))
const isRetired = (path: string) => RETIRED_PATTERNS.some((re) => re.test(path))

const pagesOf = (group: string) =>
  walk(join(ROOT, 'app', '[locale]', group))
    .filter((f) => f.endsWith('/page.tsx'))
    .map((f) => pathOfPage(f, group))
    .filter((p) => !isRetired(p))
    .sort()

const STAFF_PAGES = pagesOf('(staff)')
const INDEX_PAGES = pagesOf('(index)')

// ── T1 · the matrix ───────────────────────────────────────────────────────────────────

const DESK = ['desk', 'desk_lead'] as const
const CASE = ['compliance', 'head_compliance'] as const
const OFFICERS = ['officer_ceo', 'officer_cto', 'officer_fin'] as const

/** Who opens each staff page — the design's matrix (least-privilege.md §2), F6 applied. First
 *  match wins; a `:id` stands for one path segment. */
const MATRIX: readonly (readonly [string, readonly Role[]])[] = [
  /* desk — W6-R (A6 §4, §5.1): six pages. Today and the desk's own two (Deals, Rates) are the
     desk's; Transfers and Providers also the compliance seats' (the pipeline's and the consent
     register's); Reports the union of the four views it absorbed — the officers' Weekly review,
     officer_fin's Reconciliation, IT's Customer registers — each view narrowed by `QUERY_READ`. */
  ['/desk', [...DESK]],
  ['/desk/reports', [...DESK, 'ops_admin', ...OFFICERS]],
  ['/desk/transfers', [...DESK, ...CASE]],
  ['/desk/providers', [...DESK, ...CASE]],
  ['/desk/*', [...DESK]], // Deals, Rates
  // compliance — To do (the officers read its counts), Members, Records (the halts readers too).
  ['/compliance', [...CASE, ...OFFICERS]],
  ['/compliance/records', [...CASE, 'ops_admin', ...OFFICERS]],
  ['/compliance/*', [...CASE]], // Members
  // admin
  ['/admin', ['ops_admin']],
  ['/admin/*', ['ops_admin']],
  // the regulator
  ['/regulator', ['reader']],
]

function expectedRoles(path: string): readonly Role[] {
  for (const [pattern, roles] of MATRIX) {
    const re = new RegExp(`^${pattern.replace(/:id/g, '[^/]+').replace(/\/\*$/, '(/.*)?')}$`)
    if (re.test(path)) return roles
  }
  throw new Error(`staff-reach: no matrix row for ${path} — add one with its read rule`)
}

function seat(role: Role | null, orgType?: OrgType | null, extra: Record<string, unknown> = {}) {
  return {
    sessionId: 's', userId: 'u', name: 'n', email: 'e@example.com', status: 'active' as const, locale: 'en' as const,
    organizationId: 'o', organizationName: 'O', role,
    orgType: orgType === undefined ? (role ? orgTypeOfRole(role) : null) : orgType,
    kybTier: 'T2' as const, memberships: [], impersonatedBy: null, ip: null, ...extra,
  } as never
}

describe('T1 · every role × every staff page', () => {
  it('walks the served staff pages (W6-R, A6 §2: desk 6, compliance 3, admin 5 with Test tools, the regulator 1 — 15)', () => {
    expect(STAFF_PAGES).toEqual([
      '/admin', '/admin/audit', '/admin/orgs', '/admin/rules', '/admin/tools',
      '/compliance', '/compliance/members', '/compliance/records',
      '/desk', '/desk/deals', '/desk/providers', '/desk/rates', '/desk/reports', '/desk/transfers',
      '/regulator',
    ])
    // Every retired staff path answers 308 before any page, gate or rule: W5's records and W6's pages.
    for (const p of ['/desk/matching/x', '/desk/consents/new', '/desk/consents/x', '/desk/executions/x', '/compliance/kyb/x', '/desk/consents', '/desk/pipeline', '/compliance/kyb', '/compliance/halts', '/admin/users', '/admin/orgs/x']) {
      expect(isRetired(p.replace(/x$/, ID)), p).toBe(true)
    }
    for (const p of STAFF_PAGES) expect(isRetired(p), p).toBe(false)
  })

  it('mayOpen equals the matrix for every role and every staff page', () => {
    const wrong: string[] = []
    for (const path of STAFF_PAGES) {
      const want = new Set<Role>(expectedRoles(path))
      for (const role of ALL_ROLES) {
        const got = mayOpen(seat(role), path)
        if (got !== want.has(role)) wrong.push(`${role} ${path}: ${got ? 'opens' : 'refused'}`)
      }
    }
    expect(wrong).toEqual([])
  })

  it('counts each staff role\'s pages as the founder\'s answer describes', () => {
    const count = (role: Role) => STAFF_PAGES.filter((p) => mayOpen(seat(role), p)).length
    expect({
      desk: count('desk'), desk_lead: count('desk_lead'), compliance: count('compliance'), head_compliance: count('head_compliance'),
      ops_admin: count('ops_admin'), officer_ceo: count('officer_ceo'), officer_cto: count('officer_cto'), officer_fin: count('officer_fin'),
      reader: count('reader'),
      /* W6-R (26 Sep 2026; A6 §0.2, §4): the desk seats their six pages; compliance To do, Members
         and Records + Transfers and Providers; IT its five admin pages + Reports (Customer
         registers) and Records (Halts); each officer Reports (the Weekly review; fin also
         Reconciliation), To do (counts) and Records (Halts). Views narrow further (QUERY_READ). */
    }).toEqual({ desk: 6, desk_lead: 6, compliance: 5, head_compliance: 5, ops_admin: 7, officer_ceo: 3, officer_cto: 3, officer_fin: 3, reader: 1 })
  })

  it('the desk seats hold no Compliance area (F6) and no compliance read', () => {
    for (const role of DESK) {
      expect(AREAS_BY_ROLE[role]).toEqual(['desk'])
      for (const p of STAFF_PAGES.filter((x) => x.startsWith('/compliance'))) expect(mayOpen(seat(role), p), `${role} ${p}`).toBe(false)
    }
  })

  it('a held, misfit or signed-out seat opens no staff page; an impersonation keeps no staff page either (only customers are impersonated)', () => {
    for (const p of STAFF_PAGES) {
      expect(mayOpen(seat('compliance', 'te_staff', { hold: 'mfa_enrolment' }), p), p).toBe(false)
      expect(mayOpen(seat('ops_admin', 'customer'), p), p).toBe(false)
      expect(mayOpen(seat(null, 'te_staff'), p), p).toBe(false)
    }
  })

  it('outside the ruled areas mayOpen is the area gate alone', () => {
    expect(mayOpen(seat('owner'), routes.register.commitments)).toBe(true)
    expect(mayOpen(seat('finance'), routes.market.root)).toBe(false)
    expect(mayOpen(seat('desk'), routes.account.security)).toBe(true)
    expect(mayOpen(seat('index_analyst'), routes.index.governance)).toBe(true)
    expect(mayOpen(seat('desk'), routes.index.governance)).toBe(false)
  })
})

// ── T2 · the rules, the rails, the entries, the entity links ─────────────────────────────

describe('T2 · one rule per page, one page per rule', () => {
  it('every staff page has a read rule', () => {
    expect(STAFF_PAGES.filter((p) => readRuleOf(p) === null)).toEqual([])
  })

  it('every rule is the first match of at least one real page — none is dead or shadowed', () => {
    // SECURITY-R2 / B1-S N-4 and W5-S: four download handlers carry one — an unverified name's
    // channel evidence (SEC2-003), the commitments schedule, the accounting schedule and the
    // Settings audit export. (W5-S deleted the two retired money pages' rules.)
    const HANDLERS = [routes.desk.authorityEvidence(ID), routes.register.commitmentsExport, '/register/commitments/export/accounting', '/settings/audit/export']
    const pages = [...STAFF_PAGES, ...INDEX_PAGES, ...HANDLERS]
    const unused = PAGE_READ.filter((r) => !pages.some((p) => readRuleOf(p) === r)).map((r) => String(r.match))
    expect(unused).toEqual([])
  })
})

describe('SEC2-003 · the channel evidence opens for the people who confirm a name', () => {
  it('desk_lead, compliance and head_compliance — never the desk seat that registers it, IT or an officer', () => {
    const path = routes.desk.authorityEvidence(ID)
    expect(ALL_ROLES.filter((r) => mayOpen(seat(r), path)).sort()).toEqual(['compliance', 'desk_lead', 'head_compliance'])
    // The register itself (Providers › People who can consent) still opens for the desk, which
    // registers names there, and for the confirmers.
    const people = withQuery(routes.desk.providers, { view: 'people' })
    expect(ALL_ROLES.filter((r) => mayOpen(seat(r), people)).sort()).toEqual(['compliance', 'desk', 'desk_lead', 'head_compliance'])
  })
})

describe('T2 · the rail and ⌘K offer exactly the pages that open', () => {
  const rolesOf = (area: AreaKey) => ALL_ROLES.filter((r) => AREAS_BY_ROLE[r].includes(area))
  const offered = (role: Role, item: { permissions?: readonly string[] }) =>
    !item.permissions?.length || item.permissions.some((p) => hasPermission(role, p as never))

  function mismatches(area: AreaKey): string[] {
    const nav = NAV.find((n) => n.key === area)
    const out: string[] = []
    for (const item of nav?.groups.flatMap((g) => g.items) ?? []) {
      for (const role of rolesOf(area)) {
        const shown = offered(role, item)
        const opens = mayOpenRole(role, item.href)
        if (shown !== opens) out.push(`${role} ${item.href}: ${shown ? 'offered, refused' : 'opens, not offered'}`)
      }
    }
    return out
  }

  /* The ruled areas only: outside them a page has no read rule, and an item's `permissions`
     name the WRITE the page is for ("New listing" → `listing.create`), which the page asserts. */
  it.each([...RULED_AREAS])('%s: every item is offered to exactly the seats its page opens for', (area) => {
    expect(mismatches(area)).toEqual([])
  })
})

describe('T2 · an area opens at a page its seat may open', () => {
  it('entryOf is openable by every role that holds the area', () => {
    const wrong: string[] = []
    for (const role of ALL_ROLES) {
      for (const area of AREAS_BY_ROLE[role]) {
        const entry = entryOf(area, (p) => hasPermission(role, p))
        if (areaOf(entry) !== area || !mayOpen(seat(role), entry)) wrong.push(`${role} ${area} → ${entry}`)
      }
    }
    expect(wrong).toEqual([])
  })

  it('keeps the root wherever the root opens, and moves only the seats it refuses', () => {
    const at = (role: Role, area: AreaKey) => entryOf(area, (p) => hasPermission(role, p))
    expect(at('desk', 'desk')).toBe(routes.desk.root)
    expect(at('desk_lead', 'desk')).toBe(routes.desk.root)
    expect(at('officer_ceo', 'compliance')).toBe(routes.compliance.root)
    expect(at('compliance', 'compliance')).toBe(routes.compliance.root)
    expect(at('ops_admin', 'admin')).toBe(routes.admin.root)
    // Refused at the root: the first page of the rail they may open (W6-R, A6 §4). The officers'
    // and IT's desk is Reports, which opens on the one view each reads; compliance's is Transfers;
    // IT's compliance is Records, which opens on Halts.
    for (const o of OFFICERS) expect(at(o, 'desk'), o).toBe(routes.desk.reports)
    expect(at('compliance', 'desk')).toBe(routes.desk.transfers)
    expect(at('ops_admin', 'desk')).toBe(routes.desk.reports)
    expect(at('ops_admin', 'compliance')).toBe(routes.compliance.records)
  })
})

describe('entityViewerOf — the shell\'s restatement of mayOpen', () => {
  it('equals mayOpen for every role over every staff page and the customer surfaces', () => {
    const paths = [...STAFF_PAGES, routes.register.commitment(ID), routes.market.sheet('transfer', ID), routes.provider.sheet('request', ID), routes.index.series(ID), routes.series(ID)]
    const wrong: string[] = []
    for (const role of ALL_ROLES) {
      const s = seat(role)
      const viewer = entityViewerOf(s)
      for (const p of paths) if (viewer.mayOpen!(p) !== mayOpen(s, p)) wrong.push(`${role} ${p}`)
    }
    expect(wrong).toEqual([])
  })

  it('nobody signed in is a reader with no area and no page', () => {
    const v = entityViewerOf(null)
    expect(v.areas).toEqual([])
    expect(v.mayOpen!(routes.desk.root)).toBe(false)
  })
})
