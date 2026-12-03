/* The index administrator's audit rows are written as app_index (debt #46; 0052; SECURITY-R1
   SEC-018, LP-6b).

   0052 takes every index administrator's chain out of the operating side's policies — a te_staff
   seat neither reads nor writes a row of it, nor moves its head — so a row for that chain written
   in a staff transaction is refused. The index area's own writes therefore say
   `writeAudit({ …, chain: 'index' })`, which writes them in an index transaction
   (lib/queries/auth/audit.ts `writeIndexAudit`); without it, `writeAudit` still routes an index
   chain's row there itself, for the guards every area shares. The database half is
   tests/db/staff-audit-barrier.test.ts; this is the source half, so a new index writer that forgets
   fails here rather than as a lost row:

     · the scan: every `writeAudit(` call in the index area's code — its actions, its jobs, its
       queries, its pages and components — says `chain: 'index'`, and none calls `writeAuditOnce(`,
       except the files of ALLOW, each with why;
     · the index guard picks the chain by the session (`chain: 'index'` for an index seat), and
       every row the index jobs write says `chain: 'index'`;
     · the writer routes: `writeAudit` asks `ops.is_index_chain` and the index side opens its
       transaction as benchmark_admin (app_index);
     · the verifiers read the index chains as app_index — the index job's `audit_verify` no longer
       reads as the regulator, and the platform jobs (verify, anchor, ship) add the index side;
     · /admin/audit's chain list says it excludes them, beside the policy that already does. */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = process.cwd()

/** The index area's code: every file under these, or the file itself. */
const INDEX_AREA = ['lib/actions/index', 'lib/jobs/index.ts', 'lib/queries/index', 'lib/index', 'app/[locale]/(index)', 'components/index']

/** Files of the index area allowed a `writeAudit` without `chain: 'index'`, and why. Append-only,
 *  with a reason. */
const ALLOW: Record<string, string> = {
  // The chain is chosen by the session: `chain: 'index'` for an index seat, none for any other seat
  // refused at an index action (it writes on its own chain). Checked below.
  'lib/actions/index/guard.ts': "auditWriterFor(session) — chain: 'index' for an index seat only",
  // `insertMarketReference` is called by the operating side (the commitment verify, the RFQ
  // quote_expiry job), and its one row is the operating side's act on the platform chain.
  'lib/index/reference.ts': 'the operating side writes an observed_bilateral / venue_quote reference; its row is on the platform chain',
}

function filesUnder(path: string, out: string[] = []): string[] {
  const abs = join(ROOT, path)
  let st
  try {
    st = statSync(abs)
  } catch {
    return out
  }
  if (st.isFile()) {
    if (/\.(ts|tsx)$/.test(path)) out.push(path)
    return out
  }
  for (const e of readdirSync(abs)) filesUnder(join(path, e), out)
  return out
}

/** The argument text of every `name(` call in `src`, parentheses balanced, strings skipped. */
function callsOf(src: string, name: string): string[] {
  const out: string[] = []
  const re = new RegExp(`\\b${name}\\s*\\(`, 'g')
  while (re.exec(src) !== null) {
    let depth = 1
    let j = re.lastIndex
    for (; j < src.length && depth > 0; j++) {
      const c = src[j]
      if (c === "'" || c === '"' || c === '`') {
        const q = c
        for (j++; j < src.length && src[j] !== q; j++) if (src[j] === '\\') j++
        continue
      }
      if (c === '(') depth++
      else if (c === ')') depth--
    }
    out.push(src.slice(re.lastIndex, j - 1))
  }
  return out
}

/** Source without comments, so a sentence about `writeAudit(` is not a call. */
function code(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
}

const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')

describe('the index area writes its audit rows as app_index', () => {
  const files = INDEX_AREA.flatMap((p) => filesUnder(p)).map((p) => relative(ROOT, join(ROOT, p)))

  it('scans the area (the scan is not empty)', () => {
    expect(files).toContain('lib/actions/index/guard.ts')
    expect(files).toContain('lib/jobs/index.ts')
    expect(files.length).toBeGreaterThan(20)
  })

  it("writes every row with chain: 'index', except where ALLOW says why", () => {
    const offenders = files.filter((f) => {
      if (f in ALLOW) return false
      const src = code(read(f))
      return callsOf(src, 'writeAuditOnce').length > 0 || callsOf(src, 'writeAudit').some((args) => !/\bchain: 'index'/.test(args))
    })
    expect(offenders).toEqual([])
    for (const f of Object.keys(ALLOW)) expect(files, `ALLOW names a file outside the index area: ${f}`).toContain(f)
  })

  it("the index guard writes chain: 'index' for an index seat, its own chain for any other", () => {
    const src = code(read('lib/actions/index/guard.ts'))
    expect(src).toMatch(/session\.orgType === 'benchmark_admin' \? \(\{ chain: 'index' \} as const\) : \{\}/)
    // Every row the guard writes goes through the chosen chain: one writeAudit call, inside it.
    expect(callsOf(src, 'writeAudit')).toEqual(['{ ...input, ...chain }'])
    expect(src.match(/\bauditWriterFor\(session\)/g)?.length ?? 0).toBeGreaterThanOrEqual(2)
  })

  it("the index jobs write every row with chain: 'index'", () => {
    const calls = callsOf(code(read('lib/jobs/index.ts')), 'writeAudit')
    expect(calls.length).toBeGreaterThanOrEqual(2)
    for (const args of calls) expect(args).toMatch(/\bchain: 'index'/)
  })
})

describe('the writer routes an index chain to the index transaction', () => {
  const src = code(read('lib/queries/auth/audit.ts'))

  it("sends chain: 'index' to the index writer", () => {
    expect(src).toMatch(/export async function writeAudit\(/)
    expect(src).toMatch(/input\.chain === 'index' \? writeIndexAudit\(input\)/)
  })

  it('asks ops.is_index_chain for a tenant chain, under the chain lock, before it reads the head', () => {
    const lock = src.indexOf('pg_advisory_xact_lock')
    const ask = src.indexOf('ops.is_index_chain(')
    const head = src.indexOf('from ops.audit_chain_head')
    expect(lock).toBeGreaterThan(-1)
    expect(ask).toBeGreaterThan(lock)
    expect(head).toBeGreaterThan(ask)
  })

  it('opens the index side as benchmark_admin (app_index)', () => {
    expect(src).toMatch(/withSession\(\{ \.\.\.ctx, orgType: 'benchmark_admin' \}/)
  })
})

describe('the verifiers read the index chains as app_index', () => {
  it("lib/jobs/index.ts audit_verify reads as app_index, head first — no longer as the regulator", () => {
    const src = code(read('lib/jobs/index.ts'))
    const body = src.slice(src.indexOf('export async function auditVerify('), src.indexOf('// ── registry'))
    expect(body).toMatch(/asIndex\(null,/)
    expect(body).not.toMatch(/withRegulator|asStaff|asOperatingSide/)
    expect(body.indexOf('readChainHead(')).toBeLessThan(body.indexOf('readAuditChain('))
  })

  it('lib/jobs/audit.ts adds the index side to the verify, the anchor and the ship', () => {
    const src = code(read('lib/jobs/audit.ts'))
    expect(src).toMatch(/withIndex\(/)
    expect(src).toMatch(/ops\.is_index_chain\(/)
    const anchor = src.slice(src.indexOf('export async function sendAnchor('), src.indexOf('export type MailedAnchorVerdict'))
    expect(anchor).toMatch(/allChainHeads\(\)/)
    const ship = src.slice(src.indexOf('export async function auditShip('))
    expect(ship).toMatch(/asIndexReader\(shipSide\)/)
  })
})

describe('/admin/audit lists no index chain', () => {
  it('listChains filters on ops.is_index_chain beside the policy', () => {
    const src = code(read('lib/queries/admin/audit.ts'))
    const body = src.slice(src.indexOf('export async function listChains('), src.indexOf('export type VerifyBreak'))
    expect(body).toMatch(/where not ops\.is_index_chain\(h\.chain_key\)/)
  })
})

describe('migration 0052 is the barrier', () => {
  const sql = read('db/migrations/0052_staff_audit_barrier.sql')
  const stmts = sql.replace(/--.*$/gm, '')

  it('defines ops.is_index_chain as a SECURITY DEFINER with a pinned search_path, for app_staff and app_index only', () => {
    expect(stmts).toMatch(/CREATE OR REPLACE FUNCTION ops\.is_index_chain\(p_chain uuid\) RETURNS boolean\s+LANGUAGE sql STABLE SECURITY DEFINER\s+SET search_path = pg_catalog, pg_temp/)
    expect(stmts).toMatch(/REVOKE EXECUTE ON FUNCTION ops\.is_index_chain\(uuid\) FROM PUBLIC;/)
    expect(stmts).toMatch(/GRANT EXECUTE ON FUNCTION ops\.is_index_chain\(uuid\) TO app_staff, app_index;/)
  })

  it('gives app_index its own chains on both tables', () => {
    expect(stmts).toMatch(/CREATE POLICY index_r ON ops\.audit_event FOR SELECT TO app_index\s+USING \(ops\.is_index_chain\(tenant_id\)\)/)
    expect(stmts).toMatch(/CREATE POLICY index_i ON ops\.audit_event FOR INSERT TO app_index\s+WITH CHECK \(ops\.is_index_chain\(tenant_id\)\)/)
    expect(stmts).toMatch(/CREATE POLICY index_chain ON ops\.audit_chain_head TO app_index\s+USING \(ops\.is_index_chain\(chain_key\)\)/)
  })

  it('takes the index chains out of every staff policy, restrictively, on both tables', () => {
    for (const [table, col] of [['audit_event', 'tenant_id'], ['audit_chain_head', 'chain_key']] as const) {
      const re = new RegExp(
        `CREATE POLICY staff_no_index_chain ON ops\\.${table} AS RESTRICTIVE FOR ALL TO app_staff\\s+USING \\(NOT ops\\.is_index_chain\\(${col}\\)\\)\\s+WITH CHECK \\(NOT ops\\.is_index_chain\\(${col}\\)\\)`,
      )
      expect(stmts, table).toMatch(re)
    }
  })

  it('leaves the regulator its reading policy', () => {
    expect(stmts).not.toMatch(/DROP POLICY IF EXISTS reg_r/)
  })
})
