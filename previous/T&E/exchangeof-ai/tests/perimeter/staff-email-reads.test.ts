/* THE STAFF EMAIL BARRIER, FROM THE CODE'S SIDE (debt register #60; 0110; SECURITY-R2 SEC2-047).

   0110 takes `auth."user".email` out of app_staff's grants (app_compliance inherits the cut): a
   staff statement that names the address fails 42501 (tests/db/staff-email-barrier.test.ts holds
   the database). This file holds the tree to it, so no page, job or action finds out at run time:

     1. NO SQL TEMPLATE IN app/, components/, lib/ or adapters/ NAMES `auth."user".email` — as
        `<alias>.email` of the table's alias, or as a bare `email` in a statement that reads the
        table and no other table with an address — except the files in AUTH_CONNECTION, whose
        statements run on Better Auth's own connection (`authSql()`, app_auth), each with why;
     2. THE DOORS ARE FENCED. Each definer is called from exactly the files named here, and a new
        caller is a reviewed row, never a silent one:
          · auth.email_for_mail(id)    FENCED_MAIL_SENDERS — a mail (or an e-sign envelope, which
                                       the signing service mails) addressed to that person;
          · auth.email_reveal(id)      the one reveal, after its audit row (lib/actions/admin/users.ts);
          · auth.seat_email(org, id)   one organisation's own member list (lib/queries/auth/tenant.ts);
          · auth.user_id_by_email(t)   ID_BY_ADDRESS — whose account a known address is (an id back);
          · auth.v_user_masked         MASKED_LISTS — the operating side's people lists;
     3. the masking expression lives in the database only: no TypeScript cuts an address in SQL;
     4. the migration says what the database test proves: the table grant revoked from app_staff,
        and a column grant that lists every column but `email`. */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = process.cwd()
const SCAN = ['app', 'components', 'lib', 'adapters']
const MIGRATION = 'db/migrations/0110_staff_email_barrier.sql'

/** Files whose reads of the address run on Better Auth's own connection (`authSql()`, app_auth),
 *  which 0110 leaves whole — never a staff transaction. */
const AUTH_CONNECTION: Record<string, string> = {
  'lib/actions/admin/erasure.ts': 'erasure reads the address it scrubs and rewrites it, in one app_auth transaction',
  'lib/jobs/two-step-recovery.ts': "the recovery mails go to the person's own address, read as app_auth (0112)",
}

/** The mail senders (0110 §3): each calls auth.email_for_mail for the person its mail — or its
 *  e-sign envelope — is addressed to. */
const FENCED_MAIL_SENDERS: Record<string, string> = {
  'lib/actions/admin/org-create.ts': "the first person's welcome mail (waitlist.approved)",
  'lib/actions/compliance/terms-check.ts': "the asker's terms-check verdict mail",
  'lib/actions/desk/deals.ts': "the customer's countersigner on the baseline envelope",
  'lib/actions/desk/standing-statement-action.ts': "the desk lead's own signature on the broker statement envelope",
  'lib/actions/transfers/core/buyer-confirmation.ts': "the buyer's and seller's holders' confirmation mails, and the confirmer's own signature",
  'lib/actions/transfers/core/exits.ts': "the seller's execution-failed mail",
  'lib/actions/transfers/core/match.ts': "the buyer's own signature on the buyer order envelope",
  'lib/actions/transfers/core/settlement.ts': "the payee's settlement mail and the settled-price signers",
  'lib/invoicing/issue.ts':
    "the invoice-issued mail (`fee.invoice_issued`): to the billing email from Invoice details, else to the invoiced organisation's owner, whose address this reads (Round 4 · Part 3 · Stage A, lane L9; ADR-0017 §3 decision 12, invoicing — CONNECT LIST rows 21 and 22)",
  'lib/jobs/alerts.ts': "the register alert mails to the organisation's members",
  'lib/jobs/audit.ts': "the hourly anchor's mail to the staff anchor holders",
  'lib/market/wants.ts': 'the market want notice',
  'lib/notify/security.ts': 'the security notices (SEC-034) to the person and their organisation',
}

/** Whose account a known address is (0110 §5): an id back, never an address. */
const ID_BY_ADDRESS: Record<string, string> = {
  'lib/actions/admin/org-create.ts': 'the first person, by the address the operator typed',
  'lib/actions/auth/invitation.ts': "the invitee's account, by the invitation's address",
  'lib/actions/auth/sign-up.ts': "SEC2-012: the applicant's own address already has an account",
  'lib/actions/auth/waitlist.ts': "the applicant's account, by the waitlist entry's address",
  'lib/queries/admin/users.ts': "SEC2-019: a search that is someone's whole address is a reveal",
  'lib/queries/auth/tenant.ts': "the sign-in audit's target (userIdByEmail)",
  'lib/queries/compliance/kyb.ts': "the registry-matched holder, by the entry that created the company",
  'lib/queries/compliance/waitlist.ts': "the applicant's verified flag and name, by the entry's address",
}

const REVEAL = ['lib/actions/admin/users.ts']
const SEAT_EMAIL = ['lib/queries/auth/tenant.ts']
const MASKED_LISTS = ['lib/queries/admin/orgs.ts', 'lib/queries/admin/users.ts']

/** Tables with an address column of their own: a bare `email` in a statement that reads one of
 *  them is that table's, not the person's. */
const OTHER_ADDRESS_TABLES = /\b(auth\.invitation|core\.waitlist_entry|core\.lead|core\.prices_subscriber|market\.consent_authority|desk\.provider_contact)\b/
const SQL_WORDS = new Set(['where', 'on', 'join', 'left', 'inner', 'set', 'order', 'group', 'limit', 'using', 'returning', 'for', 'union', 'and', 'or'])

function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.tsx?$/.test(name)) out.push(relative(ROOT, p).split(sep).join('/'))
  }
  return out
}

const FILES = SCAN.flatMap((d) => walk(join(ROOT, d))).filter((f) => !f.startsWith('lib/db/schema/'))
const SOURCE = new Map(FILES.map((f) => [f, readFileSync(join(ROOT, f), 'utf8')]))

/** Every template literal of a file (an SQL statement is one), comments stripped first — a
 *  comment's backticks would otherwise pair with the code's. */
function templates(text: string): string[] {
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')
  return code.match(/`[^`]*`/g) ?? []
}

/** The places a statement names `auth."user".email` (point 1). */
function addressReads(sql: string): string[] {
  if (!/auth\."user"/.test(sql)) return []
  const flat = sql.replace(/\$\{[^}]*\}/g, '?').replace(/\s+/g, ' ')
  const aliases = new Set<string>()
  let bareTable = false
  for (const m of flat.matchAll(/auth\."user"(?:\s+(?:as\s+)?([a-z_][a-z0-9_]*))?/gi)) {
    const alias = m[1]?.toLowerCase()
    if (alias && !SQL_WORDS.has(alias)) aliases.add(alias)
    else bareTable = true
  }
  const hits: string[] = []
  for (const a of aliases) for (const m of flat.matchAll(new RegExp(`\\b${a}\\.email\\b`, 'g'))) hits.push(m[0])
  if (bareTable || aliases.size > 0) {
    // A bare `email` column: not qualified, not part of a longer name or a string, not an output
    // alias — and not in a statement with another table's address or its own `as email` output.
    if (!OTHER_ADDRESS_TABLES.test(flat) && !/\bas email\b/i.test(flat)) {
      for (const m of flat.matchAll(/(?<![\w.'"])email(?![\w('"])/gi)) {
        const before = flat.slice(0, m.index).trimEnd()
        if (/\bas$/i.test(before)) continue
        hits.push(m[0])
      }
    }
  }
  return hits
}

function callers(needle: RegExp): string[] {
  return [...SOURCE].filter(([, text]) => templates(text).some((t) => needle.test(t))).map(([f]) => f).sort()
}

describe('no staff statement reads auth."user".email (0110 §1)', () => {
  it('scans a realistic tree', () => {
    expect(FILES.length).toBeGreaterThan(300)
    expect(callers(/auth\."user"/).length).toBeGreaterThan(30)
  })

  it('names the address only on Better Auth\'s own connection, in the files that say why', () => {
    const found: Record<string, string[]> = {}
    for (const [file, text] of SOURCE) {
      const hits = templates(text).flatMap(addressReads)
      if (hits.length > 0) found[file] = hits
    }
    expect(Object.keys(found).sort()).toEqual(Object.keys(AUTH_CONNECTION).sort())
    for (const file of Object.keys(AUTH_CONNECTION)) expect(SOURCE.get(file), file).toContain('authSql()')
  })

  it('the scanner is not vacuous: it names the reads 0110 refuses', () => {
    expect(addressReads('select u.email, u.locale from auth."user" u where u.id = ${id}')).toEqual(['u.email'])
    expect(addressReads('select name, email from auth."user" where id = ${id}')).toEqual(['email'])
    expect(addressReads('select id from auth."user" where lower(email) = lower(${q})')).toEqual(['email'])
    expect(addressReads('select m.role from auth.member m join auth."user" u on u.id = m.user_id order by u.email')).toEqual(['u.email'])
    expect(addressReads('select left(split_part(u.email, \'@\', 1), 1) from auth."user" u')).toEqual(['u.email'])
    // …and leaves alone what it must: the doors, an output alias, another table's address, the mask.
    expect(addressReads('select u.id, auth.email_for_mail(u.id) as email from auth."user" u order by email')).toEqual([])
    expect(addressReads('select w.email, u.name from core.waitlist_entry w join auth."user" u on u.id = auth.user_id_by_email(w.email)')).toEqual([])
    expect(addressReads('select u.email_masked from auth.v_user_masked u')).toEqual([])
    expect(addressReads('select email from auth.invitation where id = ${id}')).toEqual([])
  })
})

describe('the doors are fenced (0110 §2–§6)', () => {
  it('auth.email_for_mail is called by the fenced mail senders only', () => {
    expect(callers(/\bauth\.email_for_mail\(/)).toEqual(Object.keys(FENCED_MAIL_SENDERS).sort())
  })

  it('auth.email_reveal is called by the reveal only, after its audit row', () => {
    expect(callers(/\bauth\.email_reveal\(/)).toEqual(REVEAL)
    const text = SOURCE.get(REVEAL[0]) ?? ''
    const body = text.slice(text.indexOf('export async function revealEmailAction'))
    const row = body.indexOf("action: 'admin.users.reveal_email',\n        resource:")
    const read = body.indexOf('auth.email_reveal(')
    expect(row, 'the reveal writes its row').toBeGreaterThan(0)
    expect(read, 'the row comes before the read').toBeGreaterThan(row)
    expect(body.slice(0, body.indexOf('\n}\n'))).not.toMatch(/authSql\(\)/)
  })

  it('auth.seat_email is called by the members list only', () => {
    expect(callers(/\bauth\.seat_email\(/)).toEqual(SEAT_EMAIL)
  })

  it('auth.user_id_by_email is called by the address lookups named here only', () => {
    expect(callers(/\bauth\.user_id_by_email\(/)).toEqual(Object.keys(ID_BY_ADDRESS).sort())
  })

  it('auth.v_user_masked serves the operating side\'s people lists, and no TypeScript cuts an address any more', () => {
    expect(callers(/\bauth\.v_user_masked\b/)).toEqual(MASKED_LISTS)
    expect(callers(/split_part\(\s*\w+\.email\b/)).toEqual([])
  })

  it('every fenced row names a file that exists', () => {
    for (const f of [...Object.keys(AUTH_CONNECTION), ...Object.keys(FENCED_MAIL_SENDERS), ...Object.keys(ID_BY_ADDRESS), ...REVEAL, ...SEAT_EMAIL, ...MASKED_LISTS]) {
      expect(SOURCE.has(f), f).toBe(true)
    }
  })
})

describe('the migration (0110 §1)', () => {
  const sql = existsSync(join(ROOT, MIGRATION)) ? readFileSync(join(ROOT, MIGRATION), 'utf8') : ''

  it('revokes the table grant and re-grants every column but email', () => {
    expect(sql, MIGRATION).toMatch(/REVOKE SELECT ON auth\."user" FROM app_staff, app_compliance;/)
    const grant = /GRANT SELECT \(([^)]*)\)\s*ON auth\."user" TO app_staff;/.exec(sql)
    expect(grant, 'the column grant').not.toBeNull()
    const cols = grant![1].split(',').map((c) => c.trim())
    expect(cols).not.toContain('email')
    expect(cols).toEqual(expect.arrayContaining(['id', 'name', 'status', 'locale', 'email_verified', 'two_factor_enabled']))
  })

  it('creates the view and the four doors, each a definer for app_staff', () => {
    expect(sql).toMatch(/CREATE OR REPLACE VIEW auth\.v_user_masked/)
    for (const fn of ['auth.email_for_mail(uuid)', 'auth.email_reveal(uuid)', 'auth.user_id_by_email(text)', 'auth.seat_email(uuid, uuid)']) {
      expect(sql, fn).toContain(`REVOKE ALL ON FUNCTION ${fn} FROM PUBLIC;`)
      expect(sql, fn).toContain(`GRANT EXECUTE ON FUNCTION ${fn} TO app_staff;`)
    }
    expect((sql.match(/SECURITY DEFINER\nSET search_path = pg_catalog, pg_temp/g) ?? []).length).toBe(4)
  })
})
