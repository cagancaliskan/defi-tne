/* SECURITY-R1 SEC-025 (fix round, verifier 3 #5; W2-L4): the listing screen is an ATTEMPT, and
   a draft's band is written ONCE.
   SECURITY-R2 SEC2-008: the red ladder is ONE trigger on the attempt log (0910).

   The old `runScreenAction` overwrote `market.listing.screen_band` and the red ladder counted
   CURRENT bands, so re-screening one draft was an unlimited red → green oracle. Every screen
   writes an append-only `compliance.screen_attempt` row (0906) in the same staff transaction that
   records the band, and the screen writes the band only where none is written.

   Round 2 found the ladder itself wrong: it was TypeScript in two places that counted only
   `surface = 'listing'` (red quotes never counted), with no lock and on EXACT equality (two reds
   at once from 3 both read 4 and skipped the suspension), and the wizard told the seller its
   count. Now the writers only insert the attempt; `compliance.red_ladder_step()` counts, under the
   seller's lock, the listing and quote surfaces together, "at least", and pages compliance for a
   desk Mode 1 red instead of counting it. Read from the source: what matters is which code counts
   and which rows the band's UPDATE can touch. tests/db/red-ladder.test.ts runs the trigger. */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = process.cwd()
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')

const src = read('lib/actions/market-seller/wizard.ts')
const screen = src.slice(src.indexOf('async function screenStep'), src.indexOf('function clampRatio'))
const check = src.slice(src.indexOf('async function runChecks'), src.indexOf('async function distressStep'))
const listing = read('lib/actions/market-seller/listing.ts')
const ask = listing.slice(listing.indexOf('export async function updateAskAction'))
const ladder = read('db/migrations/0910_red_ladder.sql')

describe('the price screen records every attempt, and writes its band once', () => {
  it('the screen sub-step exists and is not an exported action', () => {
    expect(screen.length).toBeGreaterThan(100)
    expect(src).not.toMatch(/export async function runScreenAction/)
  })

  it('inserts a listing screen_attempt inside the staff transaction that writes the band', () => {
    const staffTx = screen.slice(screen.indexOf('asStaff('))
    expect(staffTx).toMatch(/insert into compliance\.screen_attempt[\s\S]*?'listing'/)
    expect(staffTx.indexOf('update market.listing set')).toBeLessThan(staffTx.indexOf('insert into compliance.screen_attempt'))
  })

  it('the band — and the seller\'s floor with it (SEC2-004) — is write-once: the UPDATE touches only an unscreened draft, and the check skips a screened one', () => {
    const update = screen.slice(screen.indexOf('update market.listing set'), screen.indexOf('returning id::text'))
    expect(update).toMatch(/screen_band is null/)
    expect(update).toMatch(/seller_floor_price = /)
    expect(check).toMatch(/if \(facts\.screenBand === null\)[\s\S]*?screenStep\(/)
  })

  it('the seller is told the red reason, never its count', () => {
    const red = screen.slice(screen.indexOf("if (outcome.s.band === 'red')"))
    expect(red).toMatch(/refused\('stolen_inventory_red', undefined, outcome\.s\.reasonCode \?\? 'red'\)/)
    expect(red).not.toMatch(/reds/)
  })
})

describe('an ask update is an attempt too, on the wizard\'s comparator', () => {
  it('inserts a listing screen_attempt in the staff transaction, before any band decides anything', () => {
    const staffTx = ask.slice(ask.indexOf('asStaff('))
    expect(staffTx).toMatch(/insert into compliance\.screen_attempt[\s\S]*?'listing'/)
    expect(staffTx.indexOf('insert into compliance.screen_attempt')).toBeLessThan(staffTx.indexOf("if (s.band === 'red')"))
  })

  it('refuses only after the transaction, and a written ask writes the basis the match re-reads (SEC2-037)', () => {
    const staff = ask.slice(ask.indexOf('asStaff('), ask.indexOf("if (outcome === 'red')"))
    expect(staff).not.toMatch(/throw new MarketRefused\('stolen_inventory_red'/)
    expect(ask).toMatch(/if \(outcome === 'red'\) throw new MarketRefused\('stolen_inventory_red'/)
    expect(ask).toMatch(/screenComparatorOf\(/)
    const update = ask.slice(ask.indexOf('update market.listing set'))
    expect(update).toMatch(/screen_basis = /)
    expect(update).toMatch(/screen_comparator_kind = /)
  })

  it('an amber ask on an offer whose hold was never cleared opens a review and is held', () => {
    expect(ask).toMatch(/insert into compliance\.screen_review/)
    expect(ask).toMatch(/if \(outcome === 'amber'\) throw new MarketRefused\('screen_amber_held'/)
  })
})

describe('SEC2-008 · one ladder, in the database', () => {
  it('no TypeScript counts reds or writes a ladder step', () => {
    const dir = join(ROOT, 'lib/actions/market-seller')
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.ts'))) {
      const body = read(`lib/actions/market-seller/${f}`)
      expect(body, f).not.toMatch(/redCounterCrossing/)
      expect(body, f).not.toMatch(/insert into compliance\.sanction_event/)
      expect(body, f).not.toMatch(/from compliance\.screen_attempt/)
    }
    for (const f of ['lib/actions/transfers/core/match.ts', 'lib/actions/transfers/core/screen.ts']) {
      expect(read(f), f).not.toMatch(/insert into compliance\.sanction_event/)
    }
  })

  it('an AFTER INSERT trigger on the attempt log, SECURITY DEFINER with a pinned search_path', () => {
    expect(ladder).toMatch(/CREATE TRIGGER screen_attempt_red_ladder\s+AFTER INSERT ON compliance\.screen_attempt\s+FOR EACH ROW EXECUTE FUNCTION compliance\.red_ladder_step\(\)/)
    expect(ladder).toMatch(/FUNCTION compliance\.red_ladder_step\(\) RETURNS trigger\s+LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp/)
  })

  it('takes the seller\'s ladder lock before it counts, and counts the listing and quote surfaces together', () => {
    const body = ladder.slice(ladder.indexOf('FUNCTION compliance.red_ladder_step()'))
    expect(body.indexOf("pg_advisory_xact_lock(hashtextextended('red_ladder:' || NEW.tenant_id::text, 0))")).toBeGreaterThan(-1)
    expect(body.indexOf('pg_advisory_xact_lock')).toBeLessThan(body.indexOf('compliance.red_ladder_reds(NEW.tenant_id)'))
    expect(ladder).toMatch(/a\.surface IN \('listing', 'quote'\)/)
  })

  it('"at least", never "exactly": five or more suspend, otherwise three or more open the re-audit', () => {
    expect(ladder).toMatch(/IF v_reds >= 5 THEN/)
    expect(ladder).toMatch(/ELSIF v_reds >= 3 THEN/)
    expect(ladder).not.toMatch(/v_reds = [35]/)
  })

  it('a desk Mode 1 red is not the seller\'s: it pages compliance and returns before the count', () => {
    const body = ladder.slice(ladder.indexOf('FUNCTION compliance.red_ladder_step()'))
    const desk = body.slice(body.indexOf("IF NEW.surface = 'desk_mode1' THEN"), body.indexOf('pg_advisory_xact_lock'))
    expect(desk).toMatch(/INSERT INTO ops\.internal_alert[\s\S]*'desk_mode1_red'/)
    expect(desk).toMatch(/RETURN NULL;/)
  })
})
