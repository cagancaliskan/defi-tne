/* lib/queries/register/department-filter.ts — the department chip of Commitments and Spend (Round 3 ·
   Stage 3). Pure TypeScript, no database (tests/db/departments.test.ts runs the SQL for real):

     · `?dept=` is All, `none` or a uuid — anything else is All, never an error;
     · an id that is not one of the company's live departments is All;
     · a commitment passes by its live department ("No department" = none);
     · the Spend condition is a fixed fragment per shape, the id only ever a bound parameter;
     · the URL value round-trips (`deptParam`). */
import { PgDialect } from 'drizzle-orm/pg-core'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => ({}),
  authSql: () => ({}),
  migratorSql: () => ({}),
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))

const { ALL_DEPARTMENTS, commitmentPasses, deptFilterOf, deptParam, resolveDeptFilter, teamDeptCondition } = await import('@/lib/queries/register/department-filter')

const dialect = new PgDialect()
const ID = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b'
const OTHER = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'

describe('?dept= in the URL', () => {
  it('reads none and a uuid; anything else is All', () => {
    expect(deptFilterOf('none')).toEqual({ kind: 'none' })
    expect(deptFilterOf(ID)).toEqual({ kind: 'one', id: ID })
    expect(deptFilterOf(ID.toUpperCase())).toEqual({ kind: 'one', id: ID })
    for (const junk of [undefined, null, '', 'None', 'all', "x'; drop table core.department --", ['none'], 7]) expect(deptFilterOf(junk)).toBe(ALL_DEPARTMENTS)
  })

  it('round-trips: All is no parameter', () => {
    expect(deptParam(ALL_DEPARTMENTS)).toBeUndefined()
    expect(deptParam(deptFilterOf('none'))).toBe('none')
    expect(deptParam(deptFilterOf(ID))).toBe(ID)
  })

  it("an id that is not one of the company's live departments is All", () => {
    const live = [{ id: ID, name: 'Üretim' }]
    expect(resolveDeptFilter(deptFilterOf(ID), live)).toEqual({ kind: 'one', id: ID })
    expect(resolveDeptFilter(deptFilterOf(OTHER), live)).toBe(ALL_DEPARTMENTS)
    expect(resolveDeptFilter(deptFilterOf('none'), [])).toEqual({ kind: 'none' })
  })
})

describe('a commitment', () => {
  it('passes by its live department; none is "No department"', () => {
    expect(commitmentPasses(ALL_DEPARTMENTS, null)).toBe(true)
    expect(commitmentPasses(ALL_DEPARTMENTS, ID)).toBe(true)
    expect(commitmentPasses(deptFilterOf(ID), ID)).toBe(true)
    expect(commitmentPasses(deptFilterOf(ID), OTHER)).toBe(false)
    expect(commitmentPasses(deptFilterOf(ID), null)).toBe(false)
    expect(commitmentPasses(deptFilterOf('none'), null)).toBe(true)
    expect(commitmentPasses(deptFilterOf('none'), ID)).toBe(false)
  })
})

describe('the Spend condition on team_ref', () => {
  it('All is true; one department matches the trimmed team name, case ignored, by a bound id', () => {
    expect(dialect.sqlToQuery(teamDeptCondition(ALL_DEPARTMENTS)).sql).toBe('true')
    const one = dialect.sqlToQuery(teamDeptCondition(deptFilterOf(ID)))
    expect(one.sql).toMatch(/^lower\(btrim\(team_ref\)\) = \(select lower\(d\.name\) from core\.department d where d\.id = \$1::uuid and d\.archived_at is null\)$/)
    expect(one.params).toEqual([ID])
  })

  it('No department: no team, or a team named like no live department — no parameter at all', () => {
    const none = dialect.sqlToQuery(teamDeptCondition(deptFilterOf('none')))
    expect(none.sql).toContain('team_ref is null or not exists')
    expect(none.sql).toContain('d.archived_at is null')
    expect(none.params).toEqual([])
  })
})
