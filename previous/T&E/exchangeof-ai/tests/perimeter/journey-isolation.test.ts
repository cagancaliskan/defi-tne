/* Journey isolation (WAVE4 conventions: journeys "never leave the business clock moved").

   All journeys share one database and one worker, in alphabetical file order. admin.spec.ts
   advances the business clock through /admin/clock; left moved, every later file reads a
   different "now" — the cross-file bleed wave3-gates-and-critic.json blamed for most of that
   run's failures. e2e/fixtures/isolation.ts is the one fixture that restores the walkthrough
   clocks around a journey file; this test holds the journeys and the config to it.

     1. STATIC — every e2e/journeys/*.spec.ts imports `isolateJourney` from the fixture and
        calls it at the top level (not inside a describe, not in a comment); the files that
        do not yet are a named list with their owner, and it may only shrink.
     2. STATIC — playwright.config.ts keeps the run serial and ordered: one worker, not fully
        parallel, no retries (a retry re-runs a file with its hooks out of order).
     3. STATIC — the fixture and the walkthrough seed pin the parked clocks through ONE
        function, so "the walkthrough clocks" cannot mean two things.
     4. PROBE — against the walkthrough database, in a transaction that is always rolled
        back: move the business clock and the parked clocks, run the fixture's SQL
        (`pinParkedClocks` plus the same clock upsert under app.env = 'dev'), and read back
        exactly the WALKTHROUGH offsets. Since the demo set (round 3, Stage 3) only the report
        link is a seeded row; the amber hold, the sealed RFQ and the first-payout hold belonged to
        organisations the demo set dropped. The probe restores every parked clock that HAS a row
        (a database seeded before Stage 3 still has all four) and requires the report link. */
import { afterAll, describe, expect, it } from 'vitest'

import { id } from '../../db/seed/ids'
import { epoch, fromEpoch, WALKTHROUGH } from '../../db/seed/scenario'
import { pinParkedClocks } from '../../db/seed/walkthrough'
import { closePerimeterDb, code, describeDb, probe, read, repoFiles } from '../helpers/perimeter'

const JOURNEYS = repoFiles(['e2e/journeys'], ['.ts']).filter((f) => f.endsWith('.spec.ts'))

/** Journeys that do not call the fixture yet, with the package that owns the file (outside
 *  the P6 wave-4 path list). Each needs the same two lines:
 *    import { isolateJourney } from '../fixtures/isolation'
 *    isolateJourney(test)   // top level, right after the imports */
const PENDING: Record<string, string> = {
  'e2e/journeys/admin.spec.ts': 'I-admin',
  'e2e/journeys/auth.spec.ts': 'P2-auth',
  'e2e/journeys/desk.spec.ts': 'B-desk',
  'e2e/journeys/exits.spec.ts': 'E-transfers',
  'e2e/journeys/index.spec.ts': 'F-index',
  'e2e/journeys/market-seller.spec.ts': 'C-market-seller',
  'e2e/journeys/register.spec.ts': 'A-register',
  'e2e/journeys/report.spec.ts': 'J-report',
  'e2e/journeys/rfq.spec.ts': 'D-market-buyer',
  'e2e/journeys/try-book.spec.ts': 'P6-integration (not in the wave-4 path list)',
}

const IMPORTS_FIXTURE = /import\s*\{[^}]*\bisolateJourney\b[^}]*\}\s*from\s*'\.\.\/fixtures\/isolation'/
const TOP_LEVEL_CALL = /^isolateJourney\(test\)\s*$/m

function isolated(file: string): boolean {
  const src = code(file)
  return IMPORTS_FIXTURE.test(src) && TOP_LEVEL_CALL.test(src)
}

describe('journey isolation — every journey file restores the walkthrough clocks around itself', () => {
  it('finds the journeys', () => {
    expect(JOURNEYS.length).toBeGreaterThan(10)
  })

  it('every journey not on the pending list calls isolateJourney(test) at the top level', () => {
    const missing = JOURNEYS.filter((f) => !PENDING[f] && !isolated(f))
    expect(missing, 'add `isolateJourney(test)` from e2e/fixtures/isolation.ts').toEqual([])
  })

  it('the pending list only shrinks: every entry exists and still does not call the fixture', () => {
    for (const [file, owner] of Object.entries(PENDING)) {
      expect(JOURNEYS, `pending entry for a journey that is gone: ${file}`).toContain(file)
      expect(owner.length, `${file}: names its owner`).toBeGreaterThan(2)
      expect(isolated(file), `${file} now calls isolateJourney; remove it from PENDING`).toBe(false)
    }
  })

  it('playwright.config.ts keeps one worker, serial files and no retries', () => {
    const cfg = code('playwright.config.ts')
    expect(cfg).toMatch(/\bworkers:\s*1\b/)
    expect(cfg).toMatch(/\bfullyParallel:\s*false\b/)
    expect(cfg).toMatch(/\bretries:\s*0\b/)
  })

  /* INSTRUMENT FLIPS (plan v4.1 §2.4; 22 Sep 2026). `isolateJourney` restores CLOCKS, and
     nothing else. The workspace journey has to flip `azure_ptu` from `desk` to `posted` to
     get a liftable row at all (the seed has zero posted instruments — plan §0.2 fact 2), and
     a price-mode change is a new bitemporal `instrument_rule` row that no clock restore
     undoes. Left flipped, every later journey that reads the board — and the walkthrough,
     whose 18 steps are authored against five desk instruments — meets a different market.

     So a journey that WRITES a mode must put it back itself: an `afterAll` that either
     restores `price_mode` (and says so in SQL or an assertion) or resets the walkthrough
     database outright. "Writes" is precise, so a read-only visit is not flagged — the smoke
     sweep opens /admin/instruments and /desk/instruments as every seat and changes nothing:
       · it imports `changeInstrumentModeAction` (the admin one or the desk one), or
       · it drives the mode form: the form's field is `<select name="priceMode">`
         (app/[locale]/(staff)/admin/instruments/page.tsx:152; the desk page renders the
         same field through components/desk/admin-forms.tsx:179) — one statement that names
         `priceMode` and selects an option, or a spec that names the field's selector
         (`name="priceMode"`) and selects an option anywhere (the locator held in a
         variable). Naming the route, reading the chip, or asserting the select's value is
         not a write. */
  const WRITES_MODE = (src: string) =>
    /\bchangeInstrumentModeAction\b/.test(src) ||
    /^.*\bpriceMode\b.*\.selectOption\(.*$/m.test(src) ||
    (/name=\\?["']?priceMode\b/.test(src) && /\.selectOption\(/.test(src))
  const RESTORES_MODE = (src: string) => /\bafterAll\(/.test(src) && /\bprice_mode\b|\bresetWalkthroughDatabase\b/.test(src)

  it('a journey that changes an instrument price mode restores it in afterAll', () => {
    const offenders = JOURNEYS.filter((f) => WRITES_MODE(code(f)) && !RESTORES_MODE(code(f)))
    expect(offenders, 'flip it back in afterAll (read the open rule, write price_mode back) or resetWalkthroughDatabase()').toEqual([])
  })

  it('the instrument-flip rule is live: it flags a flip without a restore and passes a read-only visit', () => {
    // Negative controls — the case above is vacuous today (no journey flips a mode yet).
    const flip = `import { changeInstrumentModeAction } from '../../lib/actions/admin/instruments'\ntest('x', async () => {})`
    expect(WRITES_MODE(flip)).toBe(true)
    expect(RESTORES_MODE(flip)).toBe(false)
    const form = `await page.goto('/en/admin/instruments')\nawait row.locator('select[name="priceMode"]').selectOption('posted')`
    expect(WRITES_MODE(form)).toBe(true)
    const restored = `${flip}\ntest.afterAll(async () => { await readDb((sql) => sql\`SELECT price_mode FROM market.instrument_rule\`) })`
    expect(RESTORES_MODE(restored)).toBe(true)
    const visit = `await page.goto('/en/admin/instruments')\nawait expect(page.locator('main h1')).toBeVisible()\nawait page.locator('#q').fill('azure')`
    expect(WRITES_MODE(visit), 'a read-only visit is not a flip').toBe(false)
  })

  it('the fixture and the walkthrough seed pin the parked clocks through the same function', () => {
    const fixture = code('e2e/fixtures/isolation.ts')
    expect(fixture).toMatch(/import \{ pinParkedClocks \} from '\.\.\/\.\.\/db\/seed\/walkthrough'/)
    expect(fixture).toMatch(/await pinParkedClocks\(/)
    expect(fixture, 'writes the clock row the way db/seed/index.ts does').toMatch(/set_config\('app\.env', 'dev', true\)/)
    // W6-R: the clock is Admin › Test tools, which reloads the override as /admin/clock did.
    expect(fixture, 're-reads the override in the running server').toMatch(/\/en\/admin\/tools/)
    expect(code('db/seed/walkthrough.ts')).toMatch(/await pinParkedClocks\(sql\)/)
    // the seed no longer carries its own copy of the pin statements
    expect(read('db/seed/walkthrough.ts').match(/UPDATE compliance\.screen_review SET due_at/g)?.length).toBe(1)
  })
})

describeDb('journey isolation — the restore puts every clock back on its walkthrough offset (rolled back)', () => {
  afterAll(closePerimeterDb)

  it('moves the business clock and the parked clocks, restores them, reads back the WALKTHROUGH offsets', async () => {
    const HOUR = 3_600_000
    const at = epoch()
    const result = await probe(async (tx) => {
      await tx`SELECT set_config('app.env', 'dev', true)`
      // a journey moved everything a day and a half
      await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${fromEpoch(1, 12)}, now())
               ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
      await tx`UPDATE compliance.screen_review SET due_at = due_at + interval '36 hours' WHERE listing_id = ${id(WALKTHROUGH.rows.amberListing)} AND reviewed_at IS NULL`
      await tx`UPDATE market.rfq SET deadline_at = deadline_at + interval '36 hours' WHERE tenant_id = ${id(WALKTHROUGH.rows.openRfqBuyer)} AND state = 'open'`
      await tx`UPDATE register.report_run SET expires_at = expires_at + interval '36 hours' WHERE id = ${id(WALKTHROUGH.rows.reportLatest)} AND revoked_at IS NULL`
      await tx`UPDATE market.settlement SET first_settlement_hold_until = first_settlement_hold_until + interval '36 hours'
               WHERE listing_id = ${id('listing:transfers:hold')} AND payout_at IS NULL AND first_settlement_hold_until IS NOT NULL`

      // the fixture's restore (e2e/fixtures/isolation.ts restoreWalkthroughClocks)
      await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${at}, now())
               ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at, set_at = EXCLUDED.set_at
               WHERE ops.clock_override.now_at IS DISTINCT FROM EXCLUDED.now_at`
      const pinned = await pinParkedClocks(tx)
      const again = await pinParkedClocks(tx)

      const [row] = await tx<{ clock: Date; amber: Date | null; rfq: Date | null; link: Date | null; hold: Date | null }[]>`
        SELECT (SELECT now_at FROM ops.clock_override) AS clock,
               (SELECT due_at FROM compliance.screen_review WHERE listing_id = ${id(WALKTHROUGH.rows.amberListing)} AND reviewed_at IS NULL ORDER BY opened_at DESC LIMIT 1) AS amber,
               (SELECT deadline_at FROM market.rfq WHERE tenant_id = ${id(WALKTHROUGH.rows.openRfqBuyer)} AND state = 'open' ORDER BY deadline_at LIMIT 1) AS rfq,
               (SELECT expires_at FROM register.report_run WHERE id = ${id(WALKTHROUGH.rows.reportLatest)}) AS link,
               (SELECT first_settlement_hold_until FROM market.settlement WHERE listing_id = ${id('listing:transfers:hold')} AND payout_at IS NULL) AS hold`
      return { pinned, again, row }
    })

    const hours = (d: Date | null) => (d ? (d.getTime() - at.getTime()) / HOUR : null)
    expect(result.row.clock.getTime()).toBe(at.getTime())
    expect(result.row.link, 'the report link is a seeded row').not.toBeNull()
    expect(hours(result.row.link)).toBe(WALKTHROUGH.parked.reportLinkDaysLeft * 24)
    // The retired exhibits: restored where a row exists, absent on a demo-set database.
    const present = [result.row.amber, result.row.rfq, result.row.link, result.row.hold].filter((d) => d !== null).length
    if (result.row.amber) expect(hours(result.row.amber)).toBe(WALKTHROUGH.parked.amberHoldDueHours)
    if (result.row.rfq) expect(hours(result.row.rfq)).toBe(WALKTHROUGH.parked.rfqDeadlineHours)
    if (result.row.hold) expect(hours(result.row.hold)).toBe(WALKTHROUGH.parked.payoutHoldHours)
    expect(result.pinned.moved, 'every parked clock with a row was moved back').toBe(present)
    expect(result.again.moved, 'idempotent: a second restore moves nothing').toBe(0)
  })
})
