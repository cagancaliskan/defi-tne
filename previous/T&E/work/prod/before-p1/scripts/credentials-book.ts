#!/usr/bin/env tsx
/* `pnpm exec tsx scripts/credentials-book.ts` — the demo's credentials book (round 3, Stage 3).

   One page per question a person at the demo asks: which organisations are there, who can I sign
   in as, what does each one show, and what do I click first. It is written from the demo set
   itself (db/seed/demo-set.ts — the same lists db/seed/tenants.ts and db/seed/auth.ts seed), so
   the book cannot name a person the database does not hold, and the on-screen role names come
   from messages/en/admin.json `roleName` (Seller, Buyer, Trader — the words the product shows).

   It writes:
     · docs/demo-accounts.md                         — the book, in the repository;
     · ~/Desktop/Exchange-of-AI-Demo-Accounts.pdf    — the same book, printed by Playwright's
                                                       Chromium (no network: the HTML is inline).

   Two cards: "What each account shows" (the experience per organisation and the places each
   person's menu holds, read from lib/nav/customer.ts so it cannot drift) and the demo route
   (db/seed/demo-set.ts DEMO_ROUTE — one trade, start to finish).

     --md-only        write the Markdown and stop (no browser);
     --pdf <path>     print the PDF somewhere else.

   The one shared password is printed once, as the seed's own credentials table prints it. The
   gate's `coverage-<role>` seats are not in the book: they exist only in the e2e database. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

import { customerMenuOf, MENU_BY_EXPERIENCE, type MenuKey } from '../lib/nav/customer'
import type { CustomerRole } from '../lib/auth/roles'
import { addressFor, DEMO_ORGS, SHARED_PASSWORD, DEMO_ROUTE, DEMO_SEATS, DEPARTMENTS, WAITLIST_APPLICANT, type DemoShows } from '../db/seed/demo-set'

const ROOT = process.cwd()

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

type Row = { name: string; role: string; email: string; department: string | null }

type Section = { title: string; shows: string; language: string; purpose: string; rows: Row[] }

function sections(): Section[] {
  const role = roleNames()
  const departmentName = (org: string, key: string | undefined) => (key ? (DEPARTMENTS.find((d) => d.org === org && d.key === key)?.name ?? null) : null)
  return DEMO_ORGS.map((o) => ({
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

function route(): { who: string; email: string; step: string }[] {
  return DEMO_ROUTE.map((r) => {
    const seat = DEMO_SEATS.find((s) => s.key === r.seat)
    if (!seat) throw new Error(`credentials-book: the demo route names ${r.seat}, who is not in the demo set`)
    return { who: seat.name, email: addressFor(seat), step: r.step }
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

function shows(): ShowsRow[] {
  const role = roleNames()
  return DEMO_ORGS.map((o) => {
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

// ── Markdown ──────────────────────────────────────────────────────────────────────────────
function markdown(): string {
  const out: string[] = []
  out.push('# Exchange of AI — demo accounts')
  out.push('')
  out.push(`Eight organisations, ${DEMO_SEATS.length} people. Every account uses the same password:`)
  out.push('')
  out.push(`**Password:** \`${SHARED_PASSWORD}\``)
  out.push('')
  out.push('Sign in at `/en/login` (or `/tr/login`) with an address below. Generated by `pnpm exec tsx scripts/credentials-book.ts` from `db/seed/demo-set.ts`; reset the demo with `CONFIRM_DB_RESET=1 pnpm db:reset --scenario=walkthrough`.')
  out.push('')
  for (const s of sections()) {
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
  for (const r of shows()) {
    out.push(`### ${r.org} — ${r.experience}`)
    out.push('')
    out.push(r.note)
    out.push('')
    for (const m of r.menus) out.push(`- ${m.who}: ${m.places}`)
    if (r.menus.length) out.push('')
  }
  out.push('## Waiting to join')
  out.push('')
  out.push(`${WAITLIST_APPLICANT.name} (${WAITLIST_APPLICANT.company}) has applied and has no organisation yet: compliance decides. \`${WAITLIST_APPLICANT.email}\``)
  out.push('')
  out.push('## A demo in ten steps')
  out.push('')
  out.push('One trade, start to finish.')
  out.push('')
  for (const [i, r] of route().entries()) out.push(`${i + 1}. **${r.who}** (\`${r.email}\`) — ${r.step}`)
  out.push('')
  return out.join('\n')
}

// ── HTML (for the PDF) ────────────────────────────────────────────────────────────────────
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function html(): string {
  const body: string[] = []
  body.push('<h1>Exchange of AI — demo accounts</h1>')
  body.push(`<p class="lede">Eight organisations, ${DEMO_SEATS.length} people. Every account uses the same password.</p>`)
  body.push(`<p class="password">Password <code>${esc(SHARED_PASSWORD)}</code></p>`)
  body.push('<p class="muted">Sign in at /en/login (or /tr/login) with an address below.</p>')
  for (const s of sections()) {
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
  body.push('<section><h2>Waiting to join</h2>')
  body.push(`<p>${esc(WAITLIST_APPLICANT.name)} (${esc(WAITLIST_APPLICANT.company)}) has applied and has no organisation yet: compliance decides. <code>${esc(WAITLIST_APPLICANT.email)}</code></p></section>`)
  body.push('<section class="shows"><h2>What each account shows</h2>')
  for (const r of shows()) {
    body.push(`<h3>${esc(r.org)} <span class="muted">${esc(r.experience)}</span></h3><p>${esc(r.note)}</p>`)
    if (r.menus.length) body.push('<ul>' + r.menus.map((m) => `<li>${esc(m.who)}: ${esc(m.places)}</li>`).join('') + '</ul>')
  }
  body.push('</section>')
  body.push('<section class="route"><h2>A demo in ten steps</h2><p class="muted">One trade, start to finish.</p><ol>')
  for (const r of route()) body.push(`<li><strong>${esc(r.who)}</strong> <code>${esc(r.email)}</code><br>${esc(r.step)}</li>`)
  body.push('</ol></section>')
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Exchange of AI — demo accounts</title><style>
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

async function main(): Promise<void> {
  const argv = process.argv.slice(2)
  const mdOnly = argv.includes('--md-only')
  const pdfAt = argv.indexOf('--pdf')
  const pdfPath = pdfAt >= 0 && argv[pdfAt + 1] ? argv[pdfAt + 1] : join(homedir(), 'Desktop', 'Exchange-of-AI-Demo-Accounts.pdf')

  const mdPath = join(ROOT, 'docs', 'demo-accounts.md')
  writeFileSync(mdPath, markdown(), 'utf8')
  console.log(`  credentials-book: ${mdPath}`)
  if (mdOnly) return

  const { chromium } = await import('@playwright/test')
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    await page.setContent(html(), { waitUntil: 'load' })
    mkdirSync(dirname(pdfPath), { recursive: true })
    await page.pdf({ path: pdfPath, format: 'A4', printBackground: true })
  } finally {
    await browser.close()
  }
  console.log(`  credentials-book: ${pdfPath}`)
}

main().catch((err: unknown) => {
  console.error(`\n  credentials-book failed: ${err instanceof Error ? err.message : String(err)}\n`)
  process.exit(1)
})
