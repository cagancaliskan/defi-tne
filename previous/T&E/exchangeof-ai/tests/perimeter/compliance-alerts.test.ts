/* Compliance's pager is compliance's (SECURITY-R2 SEC2-014; lens LP2-02). Static, no database —
   the database half is tests/db/internal-alert-barrier.test.ts.

     1. ONE LIST: `COMPLIANCE_ALERT_TITLES` (lib/queries/compliance/alerts.ts) equals the array in
        0911's RESTRICTIVE policy, title for title — a title added to one and not the other fails
        here;
     2. EVERY COMPLIANCE PAGE IS ON IT: each title the compliance jobs insert (lib/jobs/compliance.ts)
        is in the list, and so is every title a lane pages compliance with through
        `raiseComplianceAlert(…, { title: '…' })`;
     3. EVERY TITLE HAS ITS READER, AND ONLY IT: `complianceAlerts` reads exactly the list (on the
        belt, `compliance.case.read`); the desk's `internalAlerts` and IT's `mockPanel` exclude
        exactly the list. */
import { readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

import { code, read } from '../helpers/perimeter'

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

const { COMPLIANCE_ALERT_TITLES, isComplianceAlertTitle } = await import('@/lib/queries/compliance/alerts')
const { needOf } = await import('@/lib/queries/staff-reads')

const ROOT = process.cwd()
const MIGRATION = 'db/migrations/0911_staff_alert_and_column_reach.sql'

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.tsx?$/.test(name)) out.push(relative(ROOT, p).split(sep).join('/'))
  }
  return out
}

describe('SEC2-014 · one list of compliance titles', () => {
  it('0911\'s policy names exactly COMPLIANCE_ALERT_TITLES', () => {
    const sql = read(MIGRATION)
    const policy = sql.slice(sql.indexOf('CREATE POLICY staff_compliance_alerts'))
    const arr = /ARRAY\[([^\]]*)\]::text\[\]/.exec(policy)
    expect(arr, 'the policy array').not.toBeNull()
    const titles = [...arr![1].matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1])
    expect(titles).toEqual([...COMPLIANCE_ALERT_TITLES])
    expect(policy).toMatch(/AS RESTRICTIVE FOR SELECT TO app_staff/)
    expect(policy).toMatch(/OR current_user = 'app_compliance'/)
  })

  it('the list has no duplicate, and names the two pages that started this', () => {
    expect(new Set(COMPLIANCE_ALERT_TITLES).size).toBe(COMPLIANCE_ALERT_TITLES.length)
    expect(COMPLIANCE_ALERT_TITLES).toEqual(expect.arrayContaining(['sanctions_hit', 'sla_breach', 'registration_collision', 'desk_mode1_red', 'reveal_burst']))
  })
})

describe('SEC2-014 · every page compliance is sent is on the list', () => {
  it('each title the compliance jobs insert', () => {
    const src = code('lib/jobs/compliance.ts')
    const inserted = [...src.matchAll(/insert into ops\.internal_alert \(severity, title, body, subject_ref\)\s*values \(\d+, '([a-z0-9_]+)'/g)].map((m) => m[1])
    expect(inserted.sort()).toEqual(['sanctions_hit', 'sla_breach'])
    for (const t of inserted) expect(isComplianceAlertTitle(t), t).toBe(true)
  })

  it('each title any file pages through raiseComplianceAlert', () => {
    const files = ['lib', 'app', 'components'].flatMap((d) => walk(join(ROOT, d)))
    const titles = files.flatMap((f) => [...code(f).matchAll(/raiseComplianceAlert\([^)]*?title:\s*'([a-z0-9_]+)'/g)].map((m) => ({ f, t: m[1] })))
    for (const { f, t } of titles) expect(isComplianceAlertTitle(t), `${f}: ${t}`).toBe(true)
  })
})

describe('SEC2-014 · compliance reads them; the desk and IT do not', () => {
  it('complianceAlerts reads exactly the list, on the compliance case verb', () => {
    const src = code('lib/queries/compliance/alerts.ts')
    expect(src).toMatch(/readAsCompliance\(session, needOf\('compliance\/alerts\.complianceAlerts'\)/)
    expect(src).toMatch(/where title in \$\{\[\.\.\.COMPLIANCE_ALERT_TITLES\]\}/)
    expect(needOf('compliance/alerts.complianceAlerts')).toEqual(['compliance.case.read'])
  })

  it('the desk\'s internalAlerts and IT\'s mock panel exclude exactly the list', () => {
    expect(code('lib/queries/desk/ops.ts')).toMatch(/and title not in \$\{\[\.\.\.COMPLIANCE_ALERT_TITLES\]\}/)
    expect(code('lib/queries/admin/mocks.ts')).toMatch(/where title not in \$\{sql\(\[\.\.\.COMPLIANCE_ALERT_TITLES\]\)\}/)
  })
})
