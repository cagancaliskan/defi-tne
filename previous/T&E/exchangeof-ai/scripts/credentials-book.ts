#!/usr/bin/env tsx
/* `pnpm exec tsx scripts/credentials-book.ts --out <folder> [--staff-out <folder>] [--md-only]` — the demo's credentials
   books (round 3, Stage 3; FREE-STACK P6 and P8, the founder's answer of 19 Oct 2026: "a sign-in sheet per meeting:
   after each reset, a fresh password and a sheet listing the customer, provider and index seats; T&E staff and
   regulator seats stay with you behind their own password").

   One page per question a person at the demo asks: which organisations are there, who can I sign
   in as, what does each one show, and what do I click first. It is written from the demo set
   itself (db/seed/demo-set.ts — the same lists db/seed/tenants.ts and db/seed/auth.ts seed), so
   the book cannot name a person the database does not hold, and the on-screen role names come
   from messages/en/admin.json `roleName` (Seller, Buyer, Trader — the words the product shows).

   Two books, each the Markdown and the same pages as a PDF printed by Playwright's Chromium (no
   network: the HTML is inline):
     · --out <folder>        THE INVESTORS' BOOK (Exchange-of-AI-Accounts.md / .pdf): the customer,
                             provider and index seats and SEED_PASSWORD's value — never a T&E staff or
                             regulator seat, never the staff password. The route's staff step reads
                             what happens in its place (DEMO_ROUTE `without`).
     · --staff-out <folder>  THE FOUNDER'S SHEET (Exchange-of-AI-Staff-Accounts.md / .pdf): the T&E
                             staff and regulator seats, SEED_STAFF_PASSWORD's value, the waiting
                             applicant, and the route's staff steps. Optional; never the same folder
                             as --out, nor one inside the other.
     --md-only               write the Markdown and stop (no browser).

   BOTH FOLDERS ARE OUTSIDE THE REPOSITORY (scripts/lib/outside-repo.ts): a folder inside it is
   refused, links followed. Nothing is written under docs/ any more — docs/demo-accounts.md is
   untracked and git-ignored. Each file is written readable by its owner only.

   THE PASSWORDS are the seed's (db/seed/passwords.ts), judged for the database DATABASE_MIGRATOR_URL
   names: on this machine the local default unless the shell names one; for a hosted database both
   SEED_PASSWORD and SEED_STAFF_PASSWORD from the shell, the ones the reset just seeded with. The
   route's steps read as on the live site for a hosted database (DEMO_ROUTE `live`).

   The gate's `coverage-<role>` seats are not in the books: they exist only in the e2e database. */
import 'dotenv/config'
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { customerMenuOf, MENU_BY_EXPERIENCE, type MenuKey } from '../lib/nav/customer'
import type { CustomerRole } from '../lib/auth/roles'
import { addressFor, DEMO_ORGS, DEMO_ROUTE, DEMO_SEATS, DEPARTMENTS, holdsStaffPassword, WAITLIST_APPLICANT, type DemoOrg, type DemoShows } from '../db/seed/demo-set'
import { seedPasswords } from '../db/seed/passwords'
import { outsideRepository, overlaps, type OutsideOptions } from './lib/outside-repo'

const ROOT = process.cwd()

/** Which book: the investors' (customer, provider and index seats) or the founder's own sheet (staff and regulator). */
export type BookKind = 'investors' | 'staff'

/** The files each book is written as, in its folder. */
export const BOOK_FILES: Record<BookKind, { md: string; pdf: string }> = {
  investors: { md: 'Exchange-of-AI-Accounts.md', pdf: 'Exchange-of-AI-Accounts.pdf' },
  staff: { md: 'Exchange-of-AI-Staff-Accounts.md', pdf: 'Exchange-of-AI-Staff-Accounts.pdf' },
}

const SHOWS: Record<DemoShows, string> = {
  team: 'Team — a company of several people',
  departments: 'Departments — a company that groups its people',
  solo: 'Just me — a company of one person',
  personal: 'Personal — one person, for themselves',
  provider: 'AI provider portal',
  staff: 'T&E staff',
  index: 'Index team',
  regulator: 'Regulator, read only',
}

const LANGUAGE: Record<'en' | 'tr', string> = { en: 'English', tr: 'Turkish' }

function roleNames(): Record<string, string> {
  const admin = JSON.parse(readFileSync(join(ROOT, 'messages', 'en', 'admin.json'), 'utf8')) as { roleName: Record<string, string> }
  return admin.roleName
}

/** The organisations a book holds: the staff and regulator ones in the founder's sheet, every other one in the investors'. */
export function bookOrgs(kind: BookKind): DemoOrg[] {
  return DEMO_ORGS.filter((o) => holdsStaffPassword({ org: o.key }) === (kind === 'staff'))
}

type Row = { name: string; role: string; email: string; department: string | null }

type Section = { title: string; shows: string; language: string; purpose: string; rows: Row[] }

function sections(kind: BookKind): Section[] {
  const role = roleNames()
  const departmentName = (org: string, key: string | undefined) => (key ? (DEPARTMENTS.find((d) => d.org === org && d.key === key)?.name ?? null) : null)
  return bookOrgs(kind).map((o) => ({
    title: o.name,
    shows: SHOWS[o.shows],
    language: LANGUAGE[o.locale],
    purpose: o.purpose,
    rows: DEMO_SEATS.filter((s) => s.org === o.key).map((s) => ({
      name: s.name,
      role: role[s.role] ?? s.role,
      email: addressFor(s),
      department: departmentName(o.key, s.department),
    })),
  }))
}

/** One step of the route as a book prints it: who signs in (null when the book does not hold that seat) and what to do. */
export type BookStep = { n: number; who: string | null; email: string | null; step: string }

/**
 * The route as `kind` prints it. The investors' book prints every step; a step taken by a staff or regulator seat reads
 * its `without` text and names nobody. The founder's sheet prints only those steps, with their numbers. On the live
 * site a step reads its `live` text where it has one.
 */
export function route(kind: BookKind, live: boolean): BookStep[] {
  return DEMO_ROUTE.flatMap((r, i): BookStep[] => {
    const seat = DEMO_SEATS.find((s) => s.key === r.seat)
    if (!seat) throw new Error(`credentials-book: the demo route names ${r.seat}, who is not in the demo set`)
    const staffSeat = holdsStaffPassword(seat)
    if (kind === 'staff' && !staffSeat) return []
    if (kind === 'investors' && staffSeat) {
      if (!r.without) throw new Error(`credentials-book: step ${i + 1} is taken by a staff seat (${r.seat}) and says nothing for the investors' book (DEMO_ROUTE \`without\`)`)
      return [{ n: i + 1, who: null, email: null, step: r.without }]
    }
    return [{ n: i + 1, who: seat.name, email: addressFor(seat), step: live ? (r.live ?? r.step) : r.step }]
  })
}

type ShowsRow = { org: string; experience: string; menus: { who: string; places: string }[]; note: string }

const MENU_LABEL: Record<MenuKey, string> = { home: 'Home', commitments: 'Commitments', market: 'Market', prices: 'Prices', spend: 'Spend' }

/** What each kind of organisation holds, in plain words (the customer experiences' places come
 *  from lib/nav/customer.ts; the rest are areas). */
const EXPERIENCE_NOTE: Record<DemoShows, string> = {
  personal: 'Personal: one person for themselves. Their commitments are rows on Home, with no Commitments page in the menu.',
  solo: 'Just me: a company of one. Commitments are rows on Home; the owner sells and buys alone.',
  team: 'Team: several people, each seeing the places their role has. Owner and Trader sell and buy; the Viewer only reads.',
  departments: 'Departments: a team whose people sit in departments. Commitments and Spend carry department chips and filter by them; Reports does not.',
  provider: 'Requests: the transfers the provider is asked to approve and to record the delivery of.',
  staff: 'The desk, compliance and operations: Today lists what needs a person; Admin holds the jobs and the organisations.',
  index: 'The index team: the points waiting to be accepted, printed and published.',
  regulator: 'Read only: the regulator reads and changes nothing.',
}

function shows(kind: BookKind): ShowsRow[] {
  const role = roleNames()
  return bookOrgs(kind).map((o) => {
    const seats = DEMO_SEATS.filter((s) => s.org === o.key)
    const menus =
      o.orgType === 'customer'
        ? seats.map((s) => ({
            who: `${s.name} (${role[s.role] ?? s.role})`,
            places: customerMenuOf(s.role as CustomerRole, o.shows as keyof typeof MENU_BY_EXPERIENCE)
              .map((k) => MENU_LABEL[k])
              .join(' · '),
          }))
        : []
    return { org: o.name, experience: SHOWS[o.shows], menus, note: EXPERIENCE_NOTE[o.shows] }
  })
}

/** What a book says around its tables. */
type Words = { title: string; lede: string; signIn: string; routeTitle: string; routeLede: string }

function words(kind: BookKind): Words {
  const orgs = bookOrgs(kind)
  const people = DEMO_SEATS.filter((s) => orgs.some((o) => o.key === s.org)).length
  if (kind === 'investors') {
    return {
      title: 'Exchange of AI — demo accounts',
      lede: `${orgs.length} organisations, ${people} people. Every account in this book uses the same password:`,
      signIn: 'Sign in at /en/login (or /tr/login) with an address below. The T&E staff and regulator accounts are not in this book.',
      routeTitle: 'A demo in ten steps',
      routeLede: 'One trade, start to finish.',
    }
  }
  return {
    title: 'Exchange of AI — staff accounts (keep this sheet)',
    lede: `The T&E staff and the regulator: ${people} people. They read strangers' messages and the waitlist, so they are not in the investors' book. Every account here uses the staff password:`,
    signIn: 'Sign in at /en/login (or /tr/login) with an address below. Made by scripts/credentials-book.ts after a reset: scripts/reset-hosted.ts on the live site, CONFIRM_DB_RESET=1 pnpm db:reset --scenario=walkthrough on this machine.',
    routeTitle: 'Your steps in the ten',
    routeLede: 'The investors\' book says what happens at these steps; you take them.',
  }
}

// ── Markdown ──────────────────────────────────────────────────────────────────────────────
export function markdown(kind: BookKind, opts: { password: string; live: boolean }): string {
  const w = words(kind)
  const out: string[] = []
  out.push(`# ${w.title}`)
  out.push('')
  out.push(w.lede)
  out.push('')
  out.push(`**Password:** \`${opts.password}\``)
  out.push('')
  out.push(w.signIn.replace('/en/login', '`/en/login`').replace('/tr/login', '`/tr/login`'))
  out.push('')
  for (const s of sections(kind)) {
    out.push(`## ${s.title}`)
    out.push('')
    out.push(`${s.purpose} Shows: **${s.shows}**. Language: ${s.language}.`)
    out.push('')
    const withDept = s.rows.some((r) => r.department)
    out.push(withDept ? '| Person | Role | Department | Email |' : '| Person | Role | Email |')
    out.push(withDept ? '|---|---|---|---|' : '|---|---|---|')
    for (const r of s.rows) {
      out.push(withDept ? `| ${r.name} | ${r.role} | ${r.department ?? 'No department'} | \`${r.email}\` |` : `| ${r.name} | ${r.role} | \`${r.email}\` |`)
    }
    out.push('')
  }
  out.push('## What each account shows')
  out.push('')
  for (const r of shows(kind)) {
    out.push(`### ${r.org} — ${r.experience}`)
    out.push('')
    out.push(r.note)
    out.push('')
    for (const m of r.menus) out.push(`- ${m.who}: ${m.places}`)
    if (r.menus.length) out.push('')
  }
  if (kind === 'staff') {
    out.push('## Waiting to join')
    out.push('')
    out.push(`${WAITLIST_APPLICANT.name} (${WAITLIST_APPLICANT.company}) has applied and has no organisation yet: compliance decides. \`${WAITLIST_APPLICANT.email}\``)
    out.push('')
  }
  out.push(`## ${w.routeTitle}`)
  out.push('')
  out.push(w.routeLede)
  out.push('')
  for (const r of route(kind, opts.live)) out.push(r.who ? `${r.n}. **${r.who}** (\`${r.email}\`) — ${r.step}` : `${r.n}. ${r.step}`)
  out.push('')
  return out.join('\n')
}

// ── HTML (for the PDF) ────────────────────────────────────────────────────────────────────
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export function html(kind: BookKind, opts: { password: string; live: boolean }): string {
  const w = words(kind)
  const body: string[] = []
  body.push(`<h1>${esc(w.title)}</h1>`)
  body.push(`<p class="lede">${esc(w.lede.replace(/:$/, '.'))}</p>`)
  body.push(`<p class="password">Password <code>${esc(opts.password)}</code></p>`)
  body.push(`<p class="muted">${esc(w.signIn)}</p>`)
  for (const s of sections(kind)) {
    const withDept = s.rows.some((r) => r.department)
    body.push('<section>')
    body.push(`<h2>${esc(s.title)}</h2>`)
    body.push(`<p>${esc(s.purpose)} <span class="muted">Shows: ${esc(s.shows)} · ${esc(s.language)}</span></p>`)
    body.push('<table><thead><tr><th>Person</th><th>Role</th>' + (withDept ? '<th>Department</th>' : '') + '<th>Email</th></tr></thead><tbody>')
    for (const r of s.rows) {
      body.push(`<tr><td>${esc(r.name)}</td><td>${esc(r.role)}</td>${withDept ? `<td>${esc(r.department ?? 'No department')}</td>` : ''}<td><code>${esc(r.email)}</code></td></tr>`)
    }
    body.push('</tbody></table></section>')
  }
  if (kind === 'staff') {
    body.push('<section><h2>Waiting to join</h2>')
    body.push(`<p>${esc(WAITLIST_APPLICANT.name)} (${esc(WAITLIST_APPLICANT.company)}) has applied and has no organisation yet: compliance decides. <code>${esc(WAITLIST_APPLICANT.email)}</code></p></section>`)
  }
  body.push('<section class="shows"><h2>What each account shows</h2>')
  for (const r of shows(kind)) {
    body.push(`<h3>${esc(r.org)} <span class="muted">${esc(r.experience)}</span></h3><p>${esc(r.note)}</p>`)
    if (r.menus.length) body.push('<ul>' + r.menus.map((m) => `<li>${esc(m.who)}: ${esc(m.places)}</li>`).join('') + '</ul>')
  }
  body.push('</section>')
  body.push(`<section class="route"><h2>${esc(w.routeTitle)}</h2><p class="muted">${esc(w.routeLede)}</p><ol>`)
  for (const r of route(kind, opts.live)) {
    body.push(r.who ? `<li value="${r.n}"><strong>${esc(r.who)}</strong> <code>${esc(r.email ?? '')}</code><br>${esc(r.step)}</li>` : `<li value="${r.n}">${esc(r.step)}</li>`)
  }
  body.push('</ol></section>')
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(w.title)}</title><style>
  @page { size: A4; margin: 16mm 14mm; }
  body { font-family: -apple-system, "Helvetica Neue", Arial, sans-serif; font-size: 10.5pt; color: #111; line-height: 1.4; }
  h1 { font-size: 18pt; margin: 0 0 4pt; }
  h2 { font-size: 12.5pt; margin: 14pt 0 3pt; }
  h3 { font-size: 10.5pt; margin: 9pt 0 2pt; }
  ul { margin: 2pt 0; padding-left: 16pt; }
  p { margin: 3pt 0; }
  .lede { font-size: 11pt; }
  .password { font-size: 12pt; margin: 8pt 0; }
  .password code { font-size: 12pt; padding: 2pt 6pt; background: #f1f1f1; border-radius: 3pt; }
  .muted { color: #555; }
  code { font-family: "SF Mono", Menlo, Consolas, monospace; font-size: 9.5pt; }
  table { width: 100%; border-collapse: collapse; margin-top: 4pt; }
  th, td { text-align: left; padding: 3pt 6pt 3pt 0; vertical-align: top; }
  th { font-weight: 600; color: #555; font-size: 9.5pt; }
  tbody tr + tr td { border-top: 1px solid #e5e5e5; }
  section { break-inside: avoid; }
  .shows { break-before: page; break-inside: auto; }
  .route { break-before: page; }
  ol { padding-left: 16pt; }
  li { margin: 0 0 6pt; }
</style></head><body>${body.join('\n')}</body></html>`
}

// ── the arguments ─────────────────────────────────────────────────────────────────────────
export type BookArgs = { out: string; staffOut: string | null; mdOnly: boolean }

const USAGE = 'usage: credentials-book --out <folder outside the repository> [--staff-out <another folder outside it>] [--md-only]'

/** `--out <folder>` (required), `--staff-out <folder>`, `--md-only`; each folder outside the repository and apart. Pure
 *  but for following links (scripts/lib/outside-repo.ts). */
export function parseBookArgs(argv: readonly string[], opts: OutsideOptions = {}): BookArgs {
  let out: string | undefined
  let staffOut: string | undefined
  let mdOnly = false
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!
    if (a === '--md-only') mdOnly = true
    else if (a === '--out' || a === '--staff-out') {
      const next = argv[i + 1]
      if (next === undefined || next.startsWith('--')) throw new Error(`credentials-book: ${a} needs a folder. ${USAGE}`)
      if (a === '--out') out = next
      else staffOut = next
      i++
    } else if (a.startsWith('--out=')) out = a.slice('--out='.length)
    else if (a.startsWith('--staff-out=')) staffOut = a.slice('--staff-out='.length)
    else if (a === '--pdf' || a.startsWith('--pdf=')) throw new Error(`credentials-book: --pdf is gone — the PDF is written beside the Markdown, in --out. ${USAGE}`)
    else throw new Error(`credentials-book: unknown argument ${a}. ${USAGE}`)
  }
  if (out === undefined) throw new Error(`credentials-book: --out is required (nothing is written into the repository any more). ${USAGE}`)
  const outDir = outsideRepository(out, '--out', opts)
  const staffDir = staffOut === undefined ? null : outsideRepository(staffOut, '--staff-out', opts)
  if (staffDir && overlaps(outDir, staffDir, opts.foldCase)) {
    throw new Error('credentials-book: --staff-out must be a folder apart from --out (not the same one, nor one inside the other): the investors\' book is handed over, the staff sheet is not.')
  }
  return { out: outDir, staffOut: staffDir, mdOnly }
}

/** Write `text` to `path`, readable by its owner only (the file holds a password). */
function writePrivate(path: string, text: string): void {
  writeFileSync(path, text, { encoding: 'utf8', mode: 0o600 })
  chmodSync(path, 0o600)
}

async function main(): Promise<void> {
  const args = parseBookArgs(process.argv.slice(2))
  // The seed's own pair, judged for DATABASE_MIGRATOR_URL's host: strict for a hosted database (db/seed/passwords.ts).
  const passwords = seedPasswords()
  const live = !passwords.loopback
  const books: { kind: BookKind; dir: string; password: string }[] = [{ kind: 'investors', dir: args.out, password: passwords.seat }]
  if (args.staffOut) books.push({ kind: 'staff', dir: args.staffOut, password: passwords.staff })

  for (const b of books) {
    mkdirSync(b.dir, { recursive: true, mode: 0o700 })
    const mdPath = join(b.dir, BOOK_FILES[b.kind].md)
    writePrivate(mdPath, markdown(b.kind, { password: b.password, live }))
    console.log(`  credentials-book: ${mdPath}`)
  }
  if (args.mdOnly) return

  const { chromium } = await import('@playwright/test')
  const browser = await chromium.launch()
  try {
    for (const b of books) {
      const page = await browser.newPage()
      await page.setContent(html(b.kind, { password: b.password, live }), { waitUntil: 'load' })
      const pdfPath = join(b.dir, BOOK_FILES[b.kind].pdf)
      await page.pdf({ path: pdfPath, format: 'A4', printBackground: true })
      chmodSync(pdfPath, 0o600)
      await page.close()
      console.log(`  credentials-book: ${pdfPath}`)
    }
  } finally {
    await browser.close()
  }
}

const isEntrypoint = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]
if (isEntrypoint) {
  main().catch((err: unknown) => {
    console.error(`\n  credentials-book failed: ${err instanceof Error ? err.message : String(err)}\n`)
    process.exit(1)
  })
}
