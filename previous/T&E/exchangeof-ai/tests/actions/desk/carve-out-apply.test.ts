/* PUTTING A SIGNED CARVE-OUT INTO EFFECT MOVED TO INSTRUMENT RULES (25 Sep 2026, founder answer
   5; ADR-0012 staff least privilege, LP-2) — Admin › Rules since W6-R (A6 §3.1 note 1), where
   /desk/instruments answers 308.

   Applying a provider's signed standing carve-out flips its current instrument rules and is IT's
   verb alone (`desk.instrument_rule.write`). The form sat on /desk/providers/[p], the desk's
   provider CRM, which IT no longer opens. This holds the move:

     1. ops_admin opens Admin › Rules › Instrument rules and not the provider sheet; the desk seats
        open the provider sheet and not Admin › Rules;
     2. the Rules page reads the signed, unapplied proposals (`pendingCarveOuts`) and draws the
        apply form for the seat holding the verb, and the provider sheet draws it for nobody;
     3. the action, called as ops_admin, applies the proposal and refreshes the instruments
        board; a desk seat is refused `permission_denied` naming the verb, before any read;
     4. `pendingCarveOuts` selects only signed, unapplied proposals and only what the decision
        needs — no signer, no document, no cap. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { mayOpenRole } from '@/lib/auth/page-read'
import { ALL_ROLES, PERMS, orgTypeOfRole, type Role } from '@/lib/auth/roles'
import { routes, withQuery } from '@/lib/routes'

const dialect = new PgDialect()
const USER = '11111111-1111-4111-8111-111111111111'
const PROPOSAL = '33333333-3333-4333-8333-333333333333'

const h = vi.hoisted(() => ({
  session: null as Record<string, unknown> | null,
  audited: [] as { action: string; meta?: Record<string, unknown> }[],
  sql: [] as string[],
  revalidated: [] as string[],
}))

vi.mock('@/lib/auth/session', () => {
  class NotSignedIn extends Error {}
  class NotPermitted extends Error {
    readonly code: string
    constructor(code: string) {
      super(code)
      this.code = code
    }
  }
  return { NotSignedIn, NotPermitted, requireSession: async () => h.session, getSession: async () => h.session }
})
vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => {
    throw new Error('tests/actions: no database in this suite')
  },
  authSql: () => {
    throw new Error('tests/actions: no database in this suite')
  },
  migratorSql: () => {
    throw new Error('tests/actions: no database in this suite')
  },
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))
vi.mock('@/components/app/shell-data', () => ({ shellData: async () => ({ areas: [], nav: [], palette: [] }) }))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; meta?: Record<string, unknown> }) => {
    h.audited.push({ action: i.action, meta: i.meta })
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
vi.mock('@/lib/log', () => ({ log: { error: () => {}, warn: () => {}, info: () => {}, debug: () => {} } }))
vi.mock('next/cache', () => ({ revalidatePath: (p: string) => h.revalidated.push(p) }))
vi.mock('@/lib/queries/desk/sql', async () => {
  const { sql } = await import('drizzle-orm')
  const run = async (q: unknown) => {
    const text = dialect.sqlToQuery(q as Parameters<PgDialect['sqlToQuery']>[0]).sql
    h.sql.push(text)
    if (/from market\.carve_out_proposal where id/.test(text)) {
      return [{ provider: 'azure_foundry', instrument: 'azure_ptu', class: 'intra_group', signed_at: '2026-09-04T09:00:00.000Z', applied_at: null }]
    }
    if (/update market\.instrument_rule/.test(text)) return [{ id: 'rule-1' }]
    if (/from market\.carve_out_proposal/.test(text)) return [{ id: PROPOSAL, provider: 'azure_foundry', instrument: null, class: 'intra_group' }]
    return []
  }
  const tx = { execute: run }
  const readAsDesk = async (s: never, need: readonly never[], fn: (t: unknown) => Promise<unknown>) => {
    const { requireRead } = await import('@/lib/queries/read-refused')
    requireRead(s, need)
    return fn(tx)
  }
  return {
    raw: sql,
    rows: (_tx: unknown, q: unknown) => run(q),
    asDesk: async (_s: unknown, fn: (t: unknown) => Promise<unknown>) => fn(tx),
    readAsDesk,
    toIso: (v: unknown) => (v == null ? null : String(v)),
    toIsoDate: (v: unknown) => (v == null ? null : String(v).slice(0, 10)),
  }
})

const { applyCarveOutAction } = await import('@/lib/actions/desk/providers')
const { pendingCarveOuts } = await import('@/lib/queries/desk/reference')
const { ReadRefused } = await import('@/lib/queries/read-refused')

const ROOT = process.cwd()
const code = (p: string) => readFileSync(join(ROOT, p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
const INSTRUMENTS_PAGE = 'app/[locale]/(staff)/admin/rules/page.tsx'
const PROVIDER_PAGE = 'app/[locale]/(staff)/desk/_sheets/provider.tsx'
const INSTRUMENT_RULES = withQuery(routes.admin.rules, { view: 'instruments' })

let n = 0
function form(): FormData {
  const f = new FormData()
  f.append('provider', 'azure_foundry')
  f.append('proposalId', PROPOSAL)
  f.append('idempotencyKey', `idem-${String(++n).padStart(8, '0')}`)
  return f
}
function as(role: Role) {
  h.session = {
    sessionId: 's', userId: USER, name: 'n', email: 'e@te-staff.example', status: 'active', locale: 'en',
    organizationId: 'o', organizationName: 'Exchange of AI', role, orgType: orgTypeOfRole(role), kybTier: 'T0',
    memberships: [], impersonatedBy: null, ip: null,
  }
}

beforeEach(() => {
  h.audited = []
  h.sql = []
  h.revalidated = []
})

describe('where a signed carve-out is put into effect', () => {
  it('ops_admin, the only holder of the verb, opens Instrument rules and not the provider CRM', () => {
    expect(ALL_ROLES.filter((r) => PERMS[r].includes('desk.instrument_rule.write'))).toEqual(['ops_admin'])
    expect(mayOpenRole('ops_admin', INSTRUMENT_RULES)).toBe(true)
    expect(mayOpenRole('ops_admin', routes.desk.provider('azure_foundry'))).toBe(false)
    for (const role of ['desk', 'desk_lead'] as const) {
      expect(mayOpenRole(role, INSTRUMENT_RULES)).toBe(false)
      expect(mayOpenRole(role, routes.desk.provider('azure_foundry'))).toBe(true)
    }
  })

  it('the Rules page reads the pending proposals and draws the apply form behind the verb', () => {
    const page = code(INSTRUMENTS_PAGE)
    expect(page).toMatch(/import \{[^}]*\bApplyCarveOutForm\b[^}]*\} from '@\/components\/desk\/admin-forms'/)
    expect(page).toMatch(/import \{[^}]*\bpendingCarveOuts\b[^}]*\} from '@\/lib\/queries\/desk\/reference'/)
    expect(page).toContain("const mayApply = may('desk.instrument_rule.write')")
    expect(page).toMatch(/const pending = mayApply \? await pendingCarveOuts\(session\) : \[\]/)
    expect(page).toContain('<ApplyCarveOutForm provider={cp.provider} proposalId={cp.id}')
  })

  it('the provider sheet draws no apply form for any role', () => {
    const page = code(PROVIDER_PAGE)
    expect(page).not.toMatch(/ApplyCarveOutForm|applyCarveOutAction|desk\.instrument_rule\.write/)
  })
})

describe('applyCarveOutAction from Instrument rules', () => {
  it('ops_admin applies the proposal and Admin › Rules is refreshed', async () => {
    as('ops_admin')
    const state = await applyCarveOutAction({ status: 'idle' }, form())
    expect(state).toMatchObject({ status: 'ok', code: 'applied' })
    expect(h.sql.some((t) => /update market\.instrument_rule/.test(t))).toBe(true)
    expect(h.sql.some((t) => /update market\.carve_out_proposal set applied_at/.test(t))).toBe(true)
    expect(h.revalidated).toContain(routes.admin.rules)
    expect(h.audited.at(-1)).toMatchObject({ action: 'desk.providers.carve_out_applied' })
  })

  it.each(['desk', 'desk_lead', 'compliance', 'officer_ceo'] as Role[])('%s is refused permission_denied naming the verb, before any read', async (role) => {
    as(role)
    const state = await applyCarveOutAction({ status: 'idle' }, form())
    expect(state).toMatchObject({ status: 'refused', code: 'permission_denied', detail: 'desk.instrument_rule.write' })
    expect(h.sql).toEqual([])
  })
})

describe('pendingCarveOuts — the list the board draws', () => {
  it('selects the signed, unapplied proposals and only provider, instrument and class', async () => {
    as('ops_admin')
    const rows = await pendingCarveOuts(h.session as never)
    expect(rows).toEqual([{ id: PROPOSAL, provider: 'azure_foundry', instrument: null, class: 'intra_group' }])
    const q = h.sql.find((t) => /from market\.carve_out_proposal/.test(t))!.replace(/\s+/g, ' ')
    expect(q).toContain('where signed_at is not null and applied_at is null')
    expect(q).not.toMatch(/signed_by_user_id|signed_document_id|cap_per_quarter|proposed_by|note/)
  })

  it('is refused to a seat holding neither desk.read nor desk.instruments.read', async () => {
    as('officer_cto')
    await expect(pendingCarveOuts(h.session as never)).rejects.toBeInstanceOf(ReadRefused)
    expect(h.sql).toEqual([])
  })
})
