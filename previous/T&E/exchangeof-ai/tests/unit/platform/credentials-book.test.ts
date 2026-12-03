/* The books and the seed's two passwords (FREE-STACK P6 and P8; the founder, 19 Oct 2026: "a sign-in sheet per meeting:
   after each reset, a fresh password and a sheet listing the customer, provider and index seats; T&E staff and
   regulator seats stay with you behind their own password"). The investors' book never names a staff or regulator seat
   and never prints the staff password; the founder's sheet holds exactly those; both are written outside the
   repository; the seed's passwords are the local default on loopback only. No database, no browser. */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'

const { BOOK_FILES, bookOrgs, html, markdown, parseBookArgs, route } = await import('../../../scripts/credentials-book')
const { addressFor, addressHoldsStaffPassword, DEMO_ORGS, DEMO_ROUTE, DEMO_SEATS, holdsStaffPassword, STAFF_PASSWORD_ORGS, WAITLIST_APPLICANT } = await import('@/db/seed/demo-set')
const { LOCAL_SEED_PASSWORD, passwordLines, SEED_PASSWORD_MIN_LENGTH, SeedPasswordRefusedError, seedOnLoopback, seedPasswords } = await import('@/db/seed/passwords')
const { realpathNearest } = await import('../../../scripts/lib/outside-repo')

/* Placeholder values only: none of these is a credential anywhere. */
const SEAT = 'seat-placeholder-'.padEnd(24, 'x')
const STAFF = 'staff-placeholder-'.padEnd(24, 'y')
const HOSTED = 'postgres://app_migrator:placeholder@ep-quiet-sky-000000.eu-central-1.aws.neon.tech/neondb'
const LOCAL = 'postgres://app_migrator:app_migrator@127.0.0.1:5432/exchangeof_ai?sslmode=disable'

const staffSeats = DEMO_SEATS.filter((s) => holdsStaffPassword(s))
const otherSeats = DEMO_SEATS.filter((s) => !holdsStaffPassword(s))

describe('which seats hold the staff password (db/seed/demo-set.ts)', () => {
  it('the T&E staff and the regulator, by organisation type, and nobody else', () => {
    expect([...STAFF_PASSWORD_ORGS].sort()).toEqual(['regulator', 'te-staff'])
    expect(staffSeats.map((s) => s.org).every((o) => o === 'te-staff' || o === 'regulator')).toBe(true)
    expect(staffSeats.length).toBe(6)
    expect(otherSeats.some((s) => s.org === 'benchmark')).toBe(true) // the index team is in the investors' book
  })

  it('reads an address the way the e2e sign-in does', () => {
    for (const s of DEMO_SEATS) expect(addressHoldsStaffPassword(addressFor(s)), addressFor(s)).toBe(holdsStaffPassword(s))
    expect(addressHoldsStaffPassword('STAFF-DESK@TE-STAFF.EXAMPLE')).toBe(true)
    expect(addressHoldsStaffPassword('someone@te-staff.example.com')).toBe(false)
    expect(addressHoldsStaffPassword('no-at-sign')).toBe(false)
  })
})

describe('the seed\'s two passwords (db/seed/passwords.ts)', () => {
  it('on loopback: the local default, and the staff seats share the seat password unless the shell names one', () => {
    expect(seedOnLoopback({ DATABASE_MIGRATOR_URL: LOCAL })).toBe(true)
    expect(seedPasswords({ DATABASE_MIGRATOR_URL: LOCAL })).toEqual({ seat: LOCAL_SEED_PASSWORD, staff: LOCAL_SEED_PASSWORD, loopback: true })
    expect(seedPasswords({ DATABASE_MIGRATOR_URL: LOCAL, SEED_PASSWORD: 'short' })).toEqual({ seat: 'short', staff: 'short', loopback: true })
    expect(seedPasswords({ DATABASE_MIGRATOR_URL: LOCAL, SEED_STAFF_PASSWORD: STAFF }).staff).toBe(STAFF)
    expect(seedPasswords({ DATABASE_MIGRATOR_URL: LOCAL, SEED_PASSWORD: '  ' }).seat).toBe(LOCAL_SEED_PASSWORD)
  })

  it('off loopback: both from the shell, long enough, not the local default, different — refused by name, never by value', () => {
    const refusal = (env: Record<string, string>) => {
      try {
        seedPasswords({ DATABASE_MIGRATOR_URL: HOSTED, ...env })
      } catch (e) {
        expect(e).toBeInstanceOf(SeedPasswordRefusedError)
        const err = e as InstanceType<typeof SeedPasswordRefusedError>
        for (const v of Object.values(env)) expect(err.message).not.toContain(v)
        return `${err.variable} ${err.reason}`
      }
      return 'accepted'
    }
    expect(refusal({})).toBe('SEED_PASSWORD missing')
    expect(refusal({ SEED_PASSWORD: SEAT })).toBe('SEED_STAFF_PASSWORD missing')
    expect(refusal({ SEED_PASSWORD: LOCAL_SEED_PASSWORD.toUpperCase(), SEED_STAFF_PASSWORD: STAFF })).toBe('SEED_PASSWORD local_default')
    expect(refusal({ SEED_PASSWORD: 'x'.repeat(SEED_PASSWORD_MIN_LENGTH - 1), SEED_STAFF_PASSWORD: STAFF })).toBe('SEED_PASSWORD short')
    expect(refusal({ SEED_PASSWORD: SEAT, SEED_STAFF_PASSWORD: SEAT })).toBe('SEED_STAFF_PASSWORD same_as_seat')
    expect(refusal({ SEED_PASSWORD: 'x'.repeat(SEED_PASSWORD_MIN_LENGTH), SEED_STAFF_PASSWORD: STAFF })).toBe('accepted')
    // no migrator URL is not loopback
    expect(() => seedPasswords({})).toThrow(SeedPasswordRefusedError)
  })

  it('the seed\'s table prints the values on loopback, only the names for a hosted database', () => {
    expect(passwordLines({ seat: 'a', staff: 'a', loopback: true })).toEqual(['password (all accounts): a'])
    expect(passwordLines({ seat: 'a', staff: 'b', loopback: true }).join('\n')).toMatch(/: a\n.*: b$/)
    const hosted = passwordLines({ seat: SEAT, staff: STAFF, loopback: false }).join('\n')
    expect(hosted).not.toContain(SEAT)
    expect(hosted).not.toContain(STAFF)
    expect(hosted).toMatch(/SEED_PASSWORD/)
    expect(hosted).toMatch(/SEED_STAFF_PASSWORD/)
  })
})

describe('the books (scripts/credentials-book.ts)', () => {
  const investors = markdown('investors', { password: SEAT, live: true })
  const staff = markdown('staff', { password: STAFF, live: true })

  it('the investors\' book holds the customer, provider and index seats, its password, and no staff seat or password', () => {
    expect(bookOrgs('investors').map((o) => o.key)).toEqual(DEMO_ORGS.filter((o) => !STAFF_PASSWORD_ORGS.includes(o.key)).map((o) => o.key))
    for (const s of otherSeats) expect(investors, s.key).toContain(addressFor(s))
    for (const s of staffSeats) expect(investors, s.key).not.toContain(addressFor(s))
    expect(investors).not.toMatch(/@te-staff\.example|@regulator\.example/)
    expect(investors).toContain(SEAT)
    expect(investors).not.toContain(STAFF)
    expect(investors).not.toContain(WAITLIST_APPLICANT.email)
    const page = html('investors', { password: SEAT, live: true })
    expect(page).toContain(SEAT)
    expect(page).not.toContain(STAFF)
    expect(page).not.toMatch(/@te-staff\.example|@regulator\.example/)
  })

  it('the founder\'s sheet holds the staff and regulator seats, the staff password, the applicant, and no other seat', () => {
    for (const s of staffSeats) expect(staff, s.key).toContain(addressFor(s))
    for (const s of otherSeats) expect(staff, s.key).not.toContain(addressFor(s))
    expect(staff).toContain(STAFF)
    expect(staff).not.toContain(SEAT)
    expect(staff).toContain(WAITLIST_APPLICANT.email)
  })

  it('the route: every step in the investors\' book, the staff step naming nobody; the sheet keeps the staff steps, numbered', () => {
    const steps = route('investors', true)
    expect(steps.map((s) => s.n)).toEqual(DEMO_ROUTE.map((_, i) => i + 1))
    const five = DEMO_ROUTE.findIndex((r) => r.seat === 'staff-ops-admin')
    expect(steps[five]).toEqual({ n: five + 1, who: null, email: null, step: DEMO_ROUTE[five]!.without })
    const sheet = route('staff', true)
    expect(sheet.map((s) => s.n)).toEqual([five + 1])
    // on the live site the step reads how the jobs move there; on this machine, the Test tools button
    expect(sheet[0]!.step).toBe(DEMO_ROUTE[five]!.live)
    expect(sheet[0]!.step).not.toMatch(/Test tools/)
    expect(route('staff', false)[0]!.step).toMatch(/Test tools/)
    // every staff step says something for the investors' book
    for (const r of DEMO_ROUTE) if (holdsStaffPassword(DEMO_SEATS.find((s) => s.key === r.seat)!)) expect(r.without, r.seat).toBeTruthy()
  })

  it('the two books have their own file names', () => {
    expect(new Set(Object.values(BOOK_FILES).flatMap((f) => [f.md, f.pdf])).size).toBe(4)
    expect(JSON.stringify(BOOK_FILES)).not.toMatch(/demo/i)
  })
})

describe('the books\' folders (scripts/credentials-book.ts parseBookArgs)', () => {
  const scratch = realpathNearest(mkdtempSync(join(tmpdir(), 'books-')))
  afterAll(() => rmSync(scratch, { recursive: true, force: true }))

  it('needs --out outside the repository; --staff-out is optional, outside it, and apart from --out', () => {
    expect(parseBookArgs(['--out', join(scratch, 'investors')])).toEqual({ out: join(scratch, 'investors'), staffOut: null, mdOnly: false })
    expect(parseBookArgs([`--out=${join(scratch, 'a')}`, '--staff-out', join(scratch, 'b'), '--md-only'])).toEqual({ out: join(scratch, 'a'), staffOut: join(scratch, 'b'), mdOnly: true })
    expect(() => parseBookArgs([])).toThrow(/--out is required/)
    expect(() => parseBookArgs(['--out', join(process.cwd(), 'docs')])).toThrow(/inside the repository/)
    expect(() => parseBookArgs(['--out', 'docs'])).toThrow(/inside the repository/)
    expect(() => parseBookArgs(['--out', scratch, '--staff-out', join(process.cwd(), 'docs')])).toThrow(/--staff-out names a folder inside the repository/)
    expect(() => parseBookArgs(['--out', scratch, '--staff-out', scratch])).toThrow(/apart from --out/)
    expect(() => parseBookArgs(['--out', scratch, '--staff-out', join(scratch, 'staff')])).toThrow(/apart from --out/)
    expect(() => parseBookArgs(['--out', join(scratch, 'x'), '--pdf', join(scratch, 'x.pdf')])).toThrow(/--pdf is gone/)
    expect(() => parseBookArgs(['--out'])).toThrow(/needs a folder/)
  })
})
