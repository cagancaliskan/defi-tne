/* A tenant's own audit chain carries nothing a screen found (Wave 0 round 2, 24 Sep 2026;
   verdict-0 #2 and #4). The companion of tests/perimeter/tipping-off.test.ts, one layer down.

   THE DEFECT. The UBO form stopped telling the applicant what the sanctions screen said, and
   the add was still audited into the APPLICANT'S OWN chain as `{ result, pep, country }`.
   No page prints an audit row's detail, so it looked safe. It was not:
   /register/audit and its CSV export (`app/[locale]/(customer)/register/audit/export/route.ts`)
   print every row's `hash`, and the hash is `sha256(prev_hash ‖ canonical_json(row))` over a
   row whose other fields — actor, organisation, moment, previous hash — are on the same CSV
   line or in the owner's own session (lib/queries/auth/audit.ts, ADR-05). Three candidate
   results, one match: the verifier's probe recovered `hit`. A hash is a commitment, not a
   redaction; whatever goes into a tenant chain's detail, the tenant can confirm by guessing.

   The same side door, from two more places: the halt the sanctions hit opens was
   "disclosed" into the halted organisation's chain four hours later
   (`compliance.jobs.halt_disclosed`, lib/jobs/compliance.ts), and a TM4 payout alert was
   written into the customer's chain as `compliance.tm_alert` (lib/actions/{register,
   onboarding}/payout.ts), whose ACTION NAME /register/audit prints outright.

   THE RULE, at each layer it could leak from:
     · DETAIL  no audit row written to a tenant chain from the actions an applicant or a
               customer runs — lib/actions/{onboarding,register,auth} — carries a key, or a
               value read from a variable, shaped like a screen: a result, a list, a score, a
               PEP flag, a hit, a match. A detail the scan cannot read (a spread, a variable)
               fails too: an unverifiable detail is a detail nobody checked.
     · ACTION  none of those actions writes a `compliance.*` action into a tenant chain; the
               compliance jobs write the halt notice to the staff chain, and the only row they
               put in a tenant chain is the KYB expiry the applicant is shown anyway.
     · FLOW    in `addUboAction`, the screen's `result` reaches exactly two places: the
               `compliance.sanctions_screen` insert and one staff-chain row.
     · READ    the tenant-facing audit surfaces print no detail: the CSV's columns, the list
               read, the page, and the chain verifier's verdict — the one tenant read that
               does load `detail`, because it has to rehash it.

   The staff chain (`tenantId: null`) is where a screen's result may be audited: row-level
   security keeps its rows from every tenant (db/migrations/0013_rls.sql, ops.audit_event).

   Static, no database — the behaviour of the one action is pinned in
   tests/actions/onboarding/kyb.test.ts. */
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

import { code, read, repoFiles } from '../helpers/perimeter'

const TITLE = "Tenant audit chains · no screening result reaches a chain the screened organisation can read"

/** Where the applicant's and the customer's own actions live: their audit rows land in
 *  their own chain unless the call says `tenantId: null`. */
const APPLICANT_ACTIONS = ['lib/actions/onboarding', 'lib/actions/register', 'lib/actions/auth']

/** A detail key a screen would travel under. Read word by word, so `nearMiss`, `uboFlagged`,
 *  `screen_result` and `matchScore` are caught and `rows_new` is not. */
const SCREENING_WORD = /^(results?|pep|peps|screens?|screening|screened|sanctions?|sanctioned|hits?|matches|matched|match|mismatch|near|miss|flagged|flag|score|lists?)$/

/** A value read from a variable named like a screen (`{ outcome: nearMiss }`). Narrower than
 *  the key rule: `result` alone is every function's return value (csv.ts reads
 *  `result.status` from an ingest run), so the FLOW test below covers the one `result` that is
 *  a screen's. */
const SCREENING_IDENT = /^(pep|isPep|screen\w*|sanction\w*|hits|nearMiss\w*|near_miss|matchScore|uboFlagged)$/

function words(key: string): string[] {
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
}

function screeningKey(key: string): boolean {
  return words(key).some((w) => SCREENING_WORD.test(w))
}

type Meta =
  | { kind: 'none' }
  | { kind: 'literal'; keys: string[]; idents: string[] }
  /** `meta` handed straight through by a helper that received it as a parameter; its callers
   *  are the calls this scan reads. */
  | { kind: 'passthrough' }
  /** `r.meta`, where `r` is what a known builder returned; the builder's own `meta` literals
   *  are read instead (BUILDERS below). */
  | { kind: 'builder'; name: string }
  | { kind: 'opaque'; text: string }

/** Functions that build an audit detail for a guard, and the file each lives in. A detail
 *  built anywhere else is unreadable to this scan and fails it: add the builder here, and the
 *  scan reads every `meta: { … }` it returns. */
const BUILDERS: Record<string, string> = {
  // The refusal a guard writes for a `NotPermitted` (permission_denied / impersonation_refused).
  permissionRefusal: 'lib/auth/access.ts',
}

/** The `meta: { … }` literals a builder returns, read as one literal detail each. */
function builderMetas(name: string): Meta[] {
  const file = BUILDERS[name]
  const sf = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true)
  let fn: ts.FunctionDeclaration | undefined
  ts.forEachChild(sf, (n) => {
    if (ts.isFunctionDeclaration(n) && n.name?.text === name) fn = n
  })
  if (!fn) return [{ kind: 'opaque', text: `${name} not found in ${file}` }]
  const out: Meta[] = []
  const walk = (n: ts.Node) => {
    if (ts.isPropertyAssignment(n) && propName(n.name) === 'meta') out.push(metaOf(n.initializer))
    ts.forEachChild(n, walk)
  }
  walk(fn)
  return out.length > 0 ? out : [{ kind: 'opaque', text: `${name} returns no meta literal` }]
}

/** `r` in `r.meta`: the call that initialised it, when that call is to a known builder. */
function builderOf(id: ts.Identifier): string | null {
  for (let p: ts.Node | undefined = id.parent; p; p = p.parent) {
    if (!ts.isBlock(p) && !ts.isSourceFile(p)) continue
    for (const st of p.statements) {
      if (!ts.isVariableStatement(st)) continue
      for (const d of st.declarationList.declarations) {
        if (ts.isIdentifier(d.name) && d.name.text === id.text && d.initializer && ts.isCallExpression(d.initializer)) {
          const callee = d.initializer.expression
          if (ts.isIdentifier(callee) && callee.text in BUILDERS) return callee.text
        }
      }
    }
  }
  return null
}

type AuditCall = {
  where: string
  callee: 'audit' | 'writeAudit' | 'writeAuditOnce'
  chain: 'tenant' | 'staff'
  action: string | null
  meta: Meta
  node: ts.CallExpression
}

function propName(n: ts.PropertyName | ts.Identifier): string {
  return ts.isIdentifier(n) || ts.isStringLiteral(n) || ts.isNumericLiteral(n) ? n.text : n.getText()
}

function literalText(n: ts.Expression | undefined): string | null {
  if (!n) return null
  if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return n.text
  if (ts.isTemplateExpression(n)) return n.getText().slice(1, -1)
  return null
}

function identsIn(n: ts.Node): string[] {
  const out: string[] = []
  const walk = (x: ts.Node) => {
    if (ts.isIdentifier(x)) out.push(x.text)
    ts.forEachChild(x, walk)
  }
  walk(n)
  return out
}

function isParameterOfEnclosingFunction(id: ts.Identifier): boolean {
  for (let p: ts.Node | undefined = id.parent; p; p = p.parent) {
    if (ts.isFunctionLike(p)) return p.parameters.some((param) => ts.isIdentifier(param.name) && param.name.text === id.text)
  }
  return false
}

function metaOf(n: ts.Expression | undefined): Meta {
  if (!n) return { kind: 'none' }
  // SECURITY-R2 SEC2-018: `handlerAuditMeta(session, detail)` hands `detail` back with the
  // impersonating administrator's id stamped on last (lib/auth/handler-audit.ts) — the detail it
  // wraps is what the row carries, so that is what is read.
  if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'handlerAuditMeta') return metaOf(n.arguments[1])
  if (ts.isIdentifier(n) && n.text === 'undefined') return { kind: 'none' }
  if (ts.isIdentifier(n) && isParameterOfEnclosingFunction(n)) return { kind: 'passthrough' }
  if (ts.isPropertyAccessExpression(n) && n.name.text === 'meta' && ts.isIdentifier(n.expression)) {
    const name = builderOf(n.expression)
    if (name) return { kind: 'builder', name }
  }
  if (!ts.isObjectLiteralExpression(n)) return { kind: 'opaque', text: n.getText() }
  const keys: string[] = []
  const idents: string[] = []
  for (const p of n.properties) {
    if (ts.isPropertyAssignment(p)) {
      keys.push(propName(p.name))
      // Every identifier the value reads, including the name after a dot (`input.pep`).
      idents.push(...identsIn(p.initializer))
    } else if (ts.isShorthandPropertyAssignment(p)) {
      keys.push(p.name.text)
      idents.push(p.name.text)
    } else {
      return { kind: 'opaque', text: p.getText() }
    }
  }
  return { kind: 'literal', keys, idents }
}

function auditCalls(file: string): AuditCall[] {
  const text = read(file)
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const out: AuditCall[] = []
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node)) {
      const callee = ts.isIdentifier(node.expression)
        ? node.expression.text
        : ts.isPropertyAccessExpression(node.expression)
          ? node.expression.name.text
          : null
      const where = `${file}:${sf.getLineAndCharacterOfPosition(node.getStart()).line + 1}`
      if (callee === 'audit') {
        // The per-action helper every guard hands its handler: `audit(action, resource, meta)`,
        // written to the session's organisation — a tenant chain for every seat these
        // directories serve (the signed-out variant writes to the staff chain; reading it as a
        // tenant chain only makes the rule stricter).
        out.push({ where, callee, chain: 'tenant', action: literalText(node.arguments[0]), meta: metaOf(node.arguments[2]), node })
      } else if (callee === 'writeAudit' || callee === 'writeAuditOnce') {
        const arg = node.arguments[callee === 'writeAudit' ? 0 : 1]
        if (arg && ts.isObjectLiteralExpression(arg)) {
          const prop = (name: string) =>
            arg.properties.find((p): p is ts.PropertyAssignment | ts.ShorthandPropertyAssignment =>
              (ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)) && propName(p.name) === name,
            )
          const tenant = prop('tenantId')
          const staff = !!tenant && ts.isPropertyAssignment(tenant) && tenant.initializer.kind === ts.SyntaxKind.NullKeyword
          const action = prop('action')
          const meta = prop('meta')
          out.push({
            where,
            callee,
            chain: staff ? 'staff' : 'tenant',
            action: action && ts.isPropertyAssignment(action) ? literalText(action.initializer) : null,
            meta: !meta ? { kind: 'none' } : ts.isShorthandPropertyAssignment(meta) ? metaOf(meta.name) : metaOf(meta.initializer),
            node,
          })
        } else {
          out.push({ where, callee, chain: 'tenant', action: null, meta: { kind: 'opaque', text: arg?.getText() ?? '(no argument)' }, node })
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return out
}

const applicantCalls = repoFiles(APPLICANT_ACTIONS).flatMap(auditCalls)
const tenantChainCalls = applicantCalls.filter((c) => c.chain === 'tenant')

describe(TITLE, () => {
  it('the scan reads the audit calls it is about', () => {
    expect(applicantCalls.length, 'audit calls under lib/actions/{onboarding,register,auth}').toBeGreaterThan(50)
    // The call the defect lived in is one of them, and is read as a tenant-chain row.
    const ubo = applicantCalls.filter((c) => c.where.startsWith('lib/actions/onboarding/kyb.ts') && c.action === 'onboarding.kyb.ubo.add')
    expect(ubo.map((c) => c.chain).sort()).toEqual(['staff', 'tenant'])
    // And the rule itself recognises the shapes it is there to refuse.
    for (const k of ['result', 'pep', 'screenResult', 'screen_result', 'nearMiss', 'uboFlagged', 'sanctionsHit', 'matchScore', 'lists', 'score']) {
      expect(screeningKey(k), k).toBe(true)
    }
    for (const k of ['outcome', 'reason', 'rows_new', 'status', 'country', 'tier', 'bankJurisdiction', 'fourEyes', 'tenantId', 'declaredJurisdiction']) {
      expect(screeningKey(k), k).toBe(false)
    }
  })

  it('DETAIL: no tenant-chain audit detail from the applicant and customer actions carries a screening key or value', () => {
    const bad: string[] = []
    for (const c of tenantChainCalls) {
      const metas = c.meta.kind === 'builder' ? builderMetas(c.meta.name) : [c.meta]
      const at = c.meta.kind === 'builder' ? `${c.where} (via ${c.meta.name})` : c.where
      for (const m of metas) {
        if (m.kind === 'opaque') bad.push(`${at}: ${c.callee}(${c.action ?? '?'}) — a detail the scan cannot read: ${m.text}`)
        if (m.kind !== 'literal') continue
        for (const k of m.keys) if (screeningKey(k)) bad.push(`${at}: ${c.action ?? '?'} — key "${k}"`)
        for (const id of m.idents) if (SCREENING_IDENT.test(id)) bad.push(`${at}: ${c.action ?? '?'} — value reads "${id}"`)
      }
    }
    expect(bad).toEqual([])
  })

  it('ACTION: none of those actions writes a compliance signal into a tenant chain', () => {
    const bad = tenantChainCalls
      .filter((c) => c.action !== null && /^compliance\./.test(c.action))
      .map((c) => `${c.where}: ${c.callee}('${c.action}') — write it with tenantId: null and the organisation in the detail`)
    expect(bad).toEqual([])
  })

  it('ACTION: the compliance jobs write to a tenant chain only the KYB expiry the applicant is shown anyway', () => {
    const calls = auditCalls('lib/jobs/compliance.ts')
    expect(calls.length).toBeGreaterThanOrEqual(3)
    /* `compliance.jobs.kyb_expired` names the organisation's own KYB check, whose `expired`
       status /onboarding/kyb prints to the applicant as the reason to verify again. It is
       their record of their own verification, not a finding about them. */
    const TENANT_CHAIN_ALLOWED = new Set(['compliance.jobs.kyb_expired'])
    expect(calls.filter((c) => c.chain === 'tenant' && !TENANT_CHAIN_ALLOWED.has(c.action ?? '')).map((c) => `${c.where}: ${c.action}`)).toEqual([])

    const disclosed = calls.filter((c) => c.action === 'compliance.jobs.halt_disclosed')
    expect(disclosed).toHaveLength(1)
    expect(disclosed[0].chain, 'the halt notice is staff-chain').toBe('staff')
    // The organisation is still named — in the detail, where only staff read it.
    expect(disclosed[0].meta.kind === 'literal' && disclosed[0].meta.keys).toEqual(expect.arrayContaining(['scope', 'scopeRef', 'tenantId']))
    // And the stamp itself is unchanged: once, four hours after the halt opened.
    const job = code('lib/jobs/compliance.ts')
    expect(job).toMatch(/set disclosed_to_members_at = ops\.now\(\)/)
    expect(job).toMatch(/disclosed_to_members_at is null and halted_at <= ops\.now\(\) - interval '4 hours'/)
  })

  it("FLOW: in addUboAction the screen's result reaches the screen table and one staff-chain row, nothing else", () => {
    const file = 'lib/actions/onboarding/kyb.ts'
    const sf = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true)
    let fn: ts.FunctionDeclaration | undefined
    ts.forEachChild(sf, (n) => {
      if (ts.isFunctionDeclaration(n) && n.name?.text === 'addUboAction') fn = n
    })
    expect(fn, 'addUboAction').toBeDefined()

    const staffAudits = auditCalls(file).filter((c) => c.chain === 'staff' && fn!.pos <= c.node.pos && c.node.end <= fn!.end)
    expect(staffAudits).toHaveLength(1)
    const uses: string[] = []
    const walk = (n: ts.Node) => {
      // Every READ of the `result` variable (its declaration is not a read).
      if (ts.isIdentifier(n) && n.text === 'result' && !(ts.isVariableDeclaration(n.parent) && n.parent.name === n)) {
        const inScreenInsert = (() => {
          for (let p: ts.Node | undefined = n.parent; p && p !== fn; p = p.parent) {
            if (ts.isTaggedTemplateExpression(p)) return /insert into compliance\.sanctions_screen/.test(p.template.getText())
          }
          return false
        })()
        const inStaffAudit = staffAudits.some((c) => c.node.pos <= n.pos && n.end <= c.node.end)
        if (!inScreenInsert && !inStaffAudit) uses.push(`line ${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}: ${n.parent.getText()}`)
      }
      ts.forEachChild(n, walk)
    }
    walk(fn!)
    expect(uses).toEqual([])
    // The staff row keeps what compliance needs, and names the organisation.
    const meta = staffAudits[0].meta
    expect(meta.kind === 'literal' && meta.keys).toEqual(expect.arrayContaining(['tenantId', 'result', 'pep']))
  })

  it('READ: the tenant-facing audit surfaces print no detail — CSV columns, list read, page, verifier', () => {
    // The CSV export: these nine columns and nothing else. `hash` stays — it is what makes the
    // export independently verifiable — which is why DETAIL above is the rule that binds.
    const route = code('app/[locale]/(customer)/settings/audit/export/route.ts')
    const header = route.match(/const lines = \[\[([^\]]*)\]/)
    expect(header, 'the CSV header row').not.toBeNull()
    expect(header![1].split(',').map((s) => s.trim().replace(/^'|'$/g, ''))).toEqual(['id', 'at', 'actor', 'actor_role', 'action', 'resource', 'ip', 'prev_hash', 'hash'])
    // …and each line is built from exactly those fields of the row.
    const fields = [...new Set([...route.matchAll(/\be\.(\w+)/g)].map((m) => m[1]))].sort()
    expect(fields).toEqual(['action', 'actorName', 'actorRole', 'at', 'hash', 'id', 'ip', 'prevHash', 'resource'])
    expect(route).not.toMatch(/\.detail\b/)

    // The list read behind the page and the CSV neither selects nor returns the detail.
    const gov = code('lib/queries/register/governance.ts')
    const fnBody = (name: string): string => {
      const start = gov.search(new RegExp(`export async function ${name}\\b`))
      expect(start, name).toBeGreaterThanOrEqual(0)
      const rest = gov.slice(start)
      const end = rest.slice(1).search(/\nexport /)
      return end < 0 ? rest : rest.slice(0, end + 1)
    }
    expect(fnBody('auditEvents')).not.toMatch(/\bdetail\b/)
    const rowType = gov.match(/export type AuditEventRow = \{([^}]*)\}/)
    expect(rowType, 'AuditEventRow').not.toBeNull()
    expect(rowType![1]).not.toMatch(/\bdetail\b|\bmeta\b/)

    // The verifier reads the detail to rehash it, and hands back a verdict and nothing else.
    expect(fnBody('verifyTenantChain')).toMatch(/\bdetail\b/)
    const verdict = gov.match(/export type ChainVerdict = \{([^}]*)\}/)
    expect(verdict![1].split(';').map((f) => f.split(':')[0].trim()).filter(Boolean)).toEqual(['ok', 'rows', 'brokenAtId', 'headHash'])
    expect(fnBody('verifyTenantChain')).toMatch(/return \{ ok: v\.ok, rows: chain\.length, brokenAtId: [^}]*, headHash: [^}]*\}/)

    // The page renders the list and the verdict; it never names the detail.
    expect(code('app/[locale]/(customer)/settings/_sections/security.tsx')).not.toMatch(/\bdetail\b|\.meta\b/)

    // No other read a tenant session runs selects the detail: every lib/queries file that reads
    // ops.audit_event's detail is the staff viewer or the verifier above.
    const readers = repoFiles(['lib/queries'])
      .filter((f) => /ops\.audit_event/.test(code(f)) && /\bdetail\b/.test(code(f)))
      .sort()
    expect(readers).toEqual(['lib/queries/account/security.ts', 'lib/queries/admin/audit.ts', 'lib/queries/auth/audit.ts', 'lib/queries/desk/transfer.ts', 'lib/queries/register/governance.ts', 'lib/queries/register/terms-check.ts'])
    // lib/queries/auth/audit.ts is the writer, not a read; lib/queries/admin/audit.ts runs as
    // staff (`readAsAdmin`, the belt: `admin.audit.read`) for /admin/audit, which no tenant seat opens.
    expect(code('lib/queries/auth/audit.ts')).not.toMatch(/select[^`]*\bdetail\b[^`]*from ops\.audit_event/i)
    expect(code('lib/queries/admin/audit.ts')).toMatch(/\breadAsAdmin\b/)
    /* lib/queries/account/security.ts (SECURITY-R1 SEC-036, SEC-L8, 25 Sep 2026) is Account ›
       Security's "recent activity": the reader's OWN sign-in rows — `resource = user:<me>` or a
       failed attempt naming them in `target_user_id` — for a fixed list of `auth.*` and
       `security.*` actions, no compliance action among them. It reads three detail FIELDS
       (`outcome`, `method`, `target_user_id`) to tell those rows apart and returns a kind word per
       row, never the detail: it never selects the column whole. */
    const account = code('lib/queries/account/security.ts')
    expect(account).toMatch(/resource_type = 'user' and resource_id = \$\{userId\}/)
    expect(account).not.toMatch(/select[^`]*[\s,]detail\s*[,\s][^`]*from ops\.audit_event/i)
    expect(account).not.toMatch(/'compliance\.|'screen/)
    expect([...account.matchAll(/detail->>'(\w+)'/g)].map((m) => m[1]).sort()).toEqual(['method', 'outcome', 'outcome', 'target_user_id'])
    /* lib/queries/register/terms-check.ts (SECURITY-R2 SEC2-007, the colleague path): whether THIS
       person opened THIS commitment's Order Form since it last changed — an EXISTS over their own
       `register.document.read` rows, filtered on one detail field (`what`), answered as a boolean.
       It never selects the detail. */
    const terms = code('lib/queries/register/terms-check.ts')
    expect(terms).not.toMatch(/select[^`]*[\s,]detail\s*[,\s][^`]*from ops\.audit_event/i)
    expect(terms).toMatch(/a\.actor_user_id = \$\{userId\}::uuid\s+and a\.action = 'register\.document\.read'/)
    expect(new Set([...terms.matchAll(/detail\s*->>\s*'(\w+)'/g)].map((m) => m[1]))).toEqual(new Set(['what']))
    /* lib/queries/desk/transfer.ts (Round 3 · Stage 5, lane C): Desk › Today and the transfer
       record ask whether the automatic payout or proof pack's last try on a slice was refused —
       the latest `outcome` of `settlement.payout` / `evidence.complete` on that slice. A staff
       read (`readAsDesk`) of that one field for exactly those two actions; it never selects the
       column whole. */
    const desk = code('lib/queries/desk/transfer.ts')
    expect(desk).toMatch(/\breadAsDesk\b/)
    expect(desk).not.toMatch(/readAsTenant|asTenant\(/)
    expect(desk).not.toMatch(/select[^`]*[\s,]detail\s*[,\s][^`]*from ops\.audit_event/i)
    expect([...desk.matchAll(/detail\s*->>\s*'(\w+)'/g)].map((m) => m[1])).toEqual(['outcome'])
    expect([...new Set([...desk.matchAll(/lastOutcome\('([\w.]+)'\)/g)].map((m) => m[1]))].sort()).toEqual(['evidence.complete', 'settlement.payout'])
  })
})
