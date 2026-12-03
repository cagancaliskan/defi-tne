/* THE RED LADDER, IN THE DATABASE (SECURITY-R2 SEC2-008; 08 §2.4; 0910).

   Every price screen is one append-only `compliance.screen_attempt` row (0906), written by the
   platform (app_staff). `compliance.red_ladder_step()` runs AFTER each insert and is the only
   thing that counts:
     · a red on the `listing` or `quote` surface takes the seller's ladder lock, then counts the
       seller's reds on both surfaces in thirty days;
     · five or more with no open suspension → `suspended` (party_trading_blocked turns true);
       otherwise three or more with no open re-audit in the window → `observation`;
     · a `desk_mode1` red is the desk's price: no count, one compliance alert.
   The probes this answers: five red quotes left the seller trading (P1), and two red screens at
   once from three skipped the suspension (P4b). The concurrency cases hold one transaction open
   on the ladder lock and prove the second waits for it and then counts both. */
import { beforeAll, describe, expect, it } from 'vitest'
import { testDatabase, type Sql } from '../helpers/db'
import { addMember, makeCommitment, makeInstrumentRule, makeListing, makeTenant, makeUser, singletonTenant } from '../helpers/factories'

const db = testDatabase('red_ladder')

let staffUser: string
let rule: string

beforeAll(async () => {
  const staff = await singletonTenant(db, 'te_staff')
  staffUser = await makeUser(db, { name: 'Platform' })
  await addMember(db, staff.id, staffUser, 'compliance')
  rule = await makeInstrumentRule(db)
})


type Surface = 'listing' | 'quote' | 'desk_mode1'

/** A seller with one listing to screen against. */
async function seller(): Promise<{ tenant: string; listing: string }> {
  const t = await makeTenant(db, { kybTier: 'T2' })
  const c = await makeCommitment(db, t.id)
  const listing = await makeListing(db, t.id, c, rule, { state: 'listed' })
  return { tenant: t.id, listing }
}

/** `rows` attempts in ONE statement: their AFTER ROW triggers run once the statement is done,
 *  so each of them counts all of them — how a count moves by more than one at a time. */
function insertAttempt(tx: Sql, s: { tenant: string; listing: string }, surface: Surface, band = 'red', rows = 1, daysAgo = 0) {
  return tx`
    INSERT INTO compliance.screen_attempt (tenant_id, surface, listing_id, band, ratio, price_per_unit, currency, comparator_kind, attempted_by, attempted_at)
    SELECT ${s.tenant}::uuid, ${surface}, ${s.listing}::uuid, ${band}::market.screen_band, 0.3000, 12.5, 'USD', 'list_rate_equivalent', ${staffUser}::uuid,
           ops.now() - make_interval(days => ${daysAgo}::int)
      FROM generate_series(1, ${rows}::int)`
}

/** One screen, as the platform writes it: a staff transaction of its own. */
function screen(s: { tenant: string; listing: string }, surface: Surface, band = 'red', o: { rows?: number; daysAgo?: number } = {}) {
  return db.as('app_staff', { userId: staffUser, roleSlug: 'compliance' }, (tx) => insertAttempt(tx, s, surface, band, o.rows ?? 1, o.daysAgo ?? 0))
}

async function times(n: number, s: { tenant: string; listing: string }, surface: Surface) {
  for (let i = 0; i < n; i++) await screen(s, surface)
}

async function ladder(tenant: string): Promise<string[]> {
  const rows = await db.migrator<{ step: string; trigger: string }[]>`
    SELECT step::text AS step, trigger FROM compliance.sanction_event WHERE tenant_id = ${tenant} ORDER BY at, step`
  return rows.map((r) => `${r.step}:${r.trigger}`)
}

async function blocked(tenant: string): Promise<boolean> {
  const [r] = await db.as('app_staff', { userId: staffUser, roleSlug: 'compliance' }, (tx) => tx<{ hit: boolean }[]>`SELECT market.party_trading_blocked(${tenant}::uuid) AS hit`)
  return r.hit
}

const OBSERVATION = 'observation:red_band_three_in_30_days_provenance_reaudit'
const SUSPENDED = 'suspended:red_band_five_in_30_days'

async function until(check: () => Promise<boolean>, what: string): Promise<void> {
  for (let i = 0; i < 200; i++) {
    if (await check()) return
    await new Promise((r) => setTimeout(r, 25))
  }
  throw new Error(`timed out waiting for ${what}`)
}

/** Two red screens at once: the first holds its transaction open after its insert (and so
 *  holds the ladder lock); the second must wait on that lock, and counts only once the first
 *  has committed. Without the lock both would count the same number. */
async function concurrentPair(s: { tenant: string; listing: string }, surface: Surface = 'quote') {
  let release!: () => void
  const gate = new Promise<void>((r) => (release = r))
  let inserted!: () => void
  const firstIn = new Promise<void>((r) => (inserted = r))
  const first = db.as('app_staff', { userId: staffUser, roleSlug: 'compliance' }, async (tx) => {
    await insertAttempt(tx, s, surface)
    inserted()
    await gate
  })
  await firstIn
  const second = screen(s, 'listing')
  await until(async () => {
    const [w] = await db.admin<{ n: number }[]>`
      SELECT count(*)::int AS n FROM pg_locks l JOIN pg_database d ON d.oid = l.database
       WHERE l.locktype = 'advisory' AND NOT l.granted AND d.datname = current_database()`
    return w.n >= 1
  }, 'the second screen to wait on the ladder lock')
  release()
  await Promise.all([first, second])
}

describe('SEC2-008 · red quotes count', () => {
  it('three red quotes open the provenance re-audit; five suspend, and the seller stops trading', async () => {
    const s = await seller()
    await times(2, s, 'quote')
    expect(await ladder(s.tenant)).toEqual([])
    await screen(s, 'quote')
    expect(await ladder(s.tenant)).toEqual([OBSERVATION])
    await times(1, s, 'quote')
    expect(await ladder(s.tenant)).toEqual([OBSERVATION])
    expect(await blocked(s.tenant)).toBe(false)
    await screen(s, 'quote')
    expect(await ladder(s.tenant)).toEqual([OBSERVATION, SUSPENDED])
    expect(await blocked(s.tenant)).toBe(true)
  })

  it('listing and quote reds count together', async () => {
    const s = await seller()
    await screen(s, 'listing')
    await screen(s, 'quote')
    await screen(s, 'listing')
    expect(await ladder(s.tenant)).toEqual([OBSERVATION])
    await screen(s, 'quote')
    await screen(s, 'listing')
    expect(await ladder(s.tenant)).toEqual([OBSERVATION, SUSPENDED])
  })

  it('the step carries its evidence: the rule, the surface, the attempt and the count', async () => {
    const s = await seller()
    await times(3, s, 'quote')
    const [e] = await db.migrator<{ evidence: Record<string, unknown> }[]>`SELECT evidence FROM compliance.sanction_event WHERE tenant_id = ${s.tenant}`
    expect(e.evidence).toMatchObject({ rule: '08 §2.4', surface: 'quote', listing_id: s.listing, reds_in_30_days: 3 })
    expect(String(e.evidence.screen_attempt_id)).toMatch(/^[0-9a-f-]{36}$/)
  })
})

describe('SEC2-008 · the ladder is serialised per seller', () => {
  it('two concurrent reds from three: exactly one suspension', async () => {
    const s = await seller()
    await times(3, s, 'listing')
    expect(await ladder(s.tenant)).toEqual([OBSERVATION])
    await concurrentPair(s)
    expect(await ladder(s.tenant)).toEqual([OBSERVATION, SUSPENDED])
    expect(await blocked(s.tenant)).toBe(true)
  })

  it('two concurrent reds from one: exactly one observation', async () => {
    const s = await seller()
    await screen(s, 'listing')
    await concurrentPair(s)
    expect(await ladder(s.tenant)).toEqual([OBSERVATION])
  })
})

describe('SEC2-008 · "at least", never "exactly"', () => {
  it('a sixth red while suspended adds nothing', async () => {
    const s = await seller()
    await times(5, s, 'quote')
    expect(await ladder(s.tenant)).toEqual([OBSERVATION, SUSPENDED])
    await times(2, s, 'listing')
    expect(await ladder(s.tenant)).toEqual([OBSERVATION, SUSPENDED])
  })

  it('a count that jumps from four to six still suspends, once', async () => {
    const s = await seller()
    await times(4, s, 'listing')
    await screen(s, 'quote', 'red', { rows: 2 })
    expect(await ladder(s.tenant)).toEqual([OBSERVATION, SUSPENDED])
  })

  it('three or more with an open re-audit in the window open no second one', async () => {
    const s = await seller()
    await times(4, s, 'quote')
    expect(await ladder(s.tenant)).toEqual([OBSERVATION])
  })
})

describe('SEC2-008 · what is not counted', () => {
  it('green and amber screens never count and take no lock', async () => {
    const s = await seller()
    for (let i = 0; i < 5; i++) {
      await screen(s, 'listing', 'green')
      await screen(s, 'quote', 'amber')
    }
    expect(await ladder(s.tenant)).toEqual([])
  })

  it('reds older than thirty days on the business clock are out of the window', async () => {
    const s = await seller()
    await screen(s, 'listing', 'red', { rows: 4, daysAgo: 31 })
    expect(await ladder(s.tenant)).toEqual([])
    await times(2, s, 'quote')
    expect(await ladder(s.tenant)).toEqual([])
  })

  it('a desk Mode 1 red is the desk’s price: no step on the seller, one compliance alert per attempt', async () => {
    const s = await seller()
    await times(5, s, 'desk_mode1')
    expect(await ladder(s.tenant)).toEqual([])
    expect(await blocked(s.tenant)).toBe(false)
    const alerts = await db.migrator<{ title: string; subject_ref: string; severity: number }[]>`
      SELECT a.title, a.subject_ref, a.severity FROM ops.internal_alert a
        JOIN compliance.screen_attempt x ON a.subject_ref = 'screen_attempt:' || x.id::text
       WHERE x.tenant_id = ${s.tenant}`
    expect(alerts).toHaveLength(5)
    expect(new Set(alerts.map((a) => a.title))).toEqual(new Set(['desk_mode1_red']))
    // A desk red does not count towards the seller's quote and listing reds either.
    await times(2, s, 'quote')
    expect(await ladder(s.tenant)).toEqual([])
  })
})

describe('0910 · the count is one function, readable by compliance', () => {
  it('red_ladder_reds counts the listing and quote reds of the window, and nothing else', async () => {
    const s = await seller()
    await screen(s, 'listing')
    await screen(s, 'quote')
    await screen(s, 'desk_mode1')
    await screen(s, 'listing', 'green')
    await screen(s, 'quote', 'red', { daysAgo: 40 })
    const [r] = await db.as('app_compliance', { userId: staffUser, roleSlug: 'compliance' }, (tx) => tx<{ n: number }[]>`SELECT compliance.red_ladder_reds(${s.tenant}::uuid) AS n`)
    expect(r.n).toBe(2)
  })

  it('EXECUTE on the count is app_staff’s (compliance inherits), never PUBLIC; the step is nobody’s', async () => {
    const [f] = await db.admin<{ count_public: boolean; step_public: boolean; step_definer: boolean; step_config: string[] }[]>`
      SELECT has_function_privilege('public', 'compliance.red_ladder_reds(uuid)'::regprocedure, 'EXECUTE') AS count_public,
             has_function_privilege('public', 'compliance.red_ladder_step()'::regprocedure, 'EXECUTE') AS step_public,
             (SELECT prosecdef FROM pg_proc WHERE oid = 'compliance.red_ladder_step()'::regprocedure) AS step_definer,
             (SELECT proconfig FROM pg_proc WHERE oid = 'compliance.red_ladder_step()'::regprocedure) AS step_config`
    expect(f).toMatchObject({ count_public: false, step_public: false, step_definer: true })
    expect(f.step_config).toContain('search_path=pg_catalog, pg_temp')
  })
})
