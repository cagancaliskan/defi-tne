/* THE SEED'S TWO PASSWORDS (FREE-STACK P6 and P8; the founder, 19 Oct 2026: "a sign-in sheet per meeting: after each
   reset, a fresh password and a sheet listing the customer, provider and index seats; T&E staff and regulator seats
   stay with you behind their own password"). Not a seed file: registry.ts lists it in NOT_A_SEED_FILE. Pure: it reads
   the environment it is given and opens nothing, so the runner, the people seed, the books and the tests all ask it.

     SEED_PASSWORD        the customer, provider and index seats (the investors' book prints it);
     SEED_STAFF_PASSWORD  the T&E staff and regulator seats (db/seed/demo-set.ts STAFF_PASSWORD_ORGS; only the staff
                          sheet prints it).

   Both are seed-only shell names: the seed and the scripts that print the books read them, the app never does, and
   neither goes to Vercel, GitHub or Cloudflare (docs/runbooks/go-live.md step 4).

   ON THIS MACHINE (the migrator URL names a loopback host) nothing changes: an unset SEED_PASSWORD is the local
   default every journey and walkthrough signs in with, and an unset SEED_STAFF_PASSWORD is the same as the seat
   password — today's one password, so `pnpm test:e2e`, `pnpm walkthrough` and a local seed behave as before.

   ANYWHERE ELSE (a hosted database, or no migrator URL at all) both must come from the shell: set, at least
   SEED_PASSWORD_MIN_LENGTH characters, not the local default (it sits in this repository), and different from each
   other. A refusal names the variable and the reason, never a value. */
import { isLoopbackHost } from '../../lib/db/urls'

type Env = Readonly<Record<string, string | undefined>>

/** The local password every seeded seat shares when the shell names none. Loopback only: it is in the repository. */
export const LOCAL_SEED_PASSWORD = ['exchangeof', 'ai', 'demo'].join('-')

/** The shortest password a seed off this machine takes (go-live step 4: a passphrase of 16 characters or more). */
export const SEED_PASSWORD_MIN_LENGTH = 16

export type SeedPasswordVariable = 'SEED_PASSWORD' | 'SEED_STAFF_PASSWORD'

export type SeedPasswords = {
  /** The customer, provider and index seats' password. */
  seat: string
  /** The T&E staff and regulator seats' password. */
  staff: string
  /** True when these were judged for a loopback database (the local defaults may apply). */
  loopback: boolean
}

export type SeedPasswordRefusal = 'missing' | 'short' | 'local_default' | 'same_as_seat'

const WHY: Readonly<Record<SeedPasswordRefusal, string>> = {
  missing: 'is not set',
  short: `is shorter than ${SEED_PASSWORD_MIN_LENGTH} characters`,
  local_default: 'is the local default, which is in the repository',
  same_as_seat: 'is the same as SEED_PASSWORD; the staff and regulator seats need their own',
}

export class SeedPasswordRefusedError extends Error {
  readonly code = 'seed_password_refused'
  constructor(
    readonly variable: SeedPasswordVariable,
    readonly reason: SeedPasswordRefusal,
  ) {
    super(
      `db/seed: ${variable} ${WHY[reason]}, and the database is not on this machine. ` +
        `Set both SEED_PASSWORD and SEED_STAFF_PASSWORD in your shell, each ${SEED_PASSWORD_MIN_LENGTH} characters or more, and different.`,
    )
    this.name = 'SeedPasswordRefusedError'
  }
}

function value(env: Env, name: string): string | undefined {
  const v = (env[name] ?? '').trim()
  return v === '' ? undefined : v
}

/** The host the seed writes to: DATABASE_MIGRATOR_URL's, or undefined when it is unset or not a URL. */
export function seedHostOf(env: Env = process.env): string | undefined {
  const raw = value(env, 'DATABASE_MIGRATOR_URL')
  if (!raw) return undefined
  try {
    return new URL(raw).hostname
  } catch {
    return undefined
  }
}

/** True only when the migrator URL names a loopback host. No URL, or one that does not parse, is not loopback. */
export function seedOnLoopback(env: Env = process.env): boolean {
  const host = seedHostOf(env)
  return host !== undefined && isLoopbackHost(host)
}

function judged(variable: SeedPasswordVariable, password: string | undefined): string {
  if (!password) throw new SeedPasswordRefusedError(variable, 'missing')
  if (password.toLowerCase() === LOCAL_SEED_PASSWORD) throw new SeedPasswordRefusedError(variable, 'local_default')
  if (password.length < SEED_PASSWORD_MIN_LENGTH) throw new SeedPasswordRefusedError(variable, 'short')
  return password
}

/**
 * The two passwords a seed gives, judged for its database: lenient on loopback (the local defaults), strict anywhere
 * else. `loopback` defaults to the migrator URL's host; a script that reads another URL (scripts/walkthrough.ts) says
 * which. Throws SeedPasswordRefusedError, naming the variable, never the value.
 */
export function seedPasswords(env: Env = process.env, loopback: boolean = seedOnLoopback(env)): SeedPasswords {
  const seat = value(env, 'SEED_PASSWORD')
  const staff = value(env, 'SEED_STAFF_PASSWORD')
  if (loopback) {
    const local = seat ?? LOCAL_SEED_PASSWORD
    return { seat: local, staff: staff ?? local, loopback: true }
  }
  const seatPassword = judged('SEED_PASSWORD', seat)
  const staffPassword = judged('SEED_STAFF_PASSWORD', staff)
  if (staffPassword === seatPassword) throw new SeedPasswordRefusedError('SEED_STAFF_PASSWORD', 'same_as_seat')
  return { seat: seatPassword, staff: staffPassword, loopback: false }
}

/** The password lines of the seed's credentials table: the values on this machine, only the variables' NAMES for a
 *  hosted database (the founder holds those values; the books print them, the scrollback does not). */
export function passwordLines(passwords: SeedPasswords): string[] {
  if (!passwords.loopback) {
    return [
      'password (customer, provider and index seats): the value of SEED_PASSWORD (not printed for a hosted database)',
      'password (T&E staff and regulator seats): the value of SEED_STAFF_PASSWORD (not printed for a hosted database)',
    ]
  }
  if (passwords.staff === passwords.seat) return [`password (all accounts): ${passwords.seat}`]
  return [`password (customer, provider and index seats): ${passwords.seat}`, `password (T&E staff and regulator seats): ${passwords.staff}`]
}
