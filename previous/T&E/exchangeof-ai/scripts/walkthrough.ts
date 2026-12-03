#!/usr/bin/env tsx
/* `pnpm walkthrough [--locale en|tr] [--base http://localhost:3000] [--write-doc] [--repark] [--e2e]`

   The 20-minute walkthrough, printed from the database it will run against (P6; rewritten for
   the Round 3 product at the gate prep, 10 Oct 2026):

     1. the credentials table — every seeded seat, read from auth.user / auth.member, with the
        passwords db/seed/auth.ts gives them (the demo set's twenty people; the `gate` scenario
        adds one `coverage-<role>` seat per missing role). On this machine that is one local
        password, or two when the shell named a SEED_STAFF_PASSWORD for the T&E staff and
        regulator seats (FREE-STACK P8); for a database off this machine only the variables'
        NAMES are printed, never a hosted password (db/seed/passwords.ts);
     2. the clocks — the business clock, the report link's time left, the standing broker
        statement's, and Series A's published days;
     3. the page order — every step, the seat that takes it, the URL, what the founder should
        see, and the two clock moves: Sell in one screen, Buy in one sheet, the consent letter
        sent by the buy itself, the provider's consent and delivery, "Run every job now", and the
        index's Accept and print + Publish;
     4. the known gaps — the steps the last integration run could not complete, with owners.
   (The preconditions themselves are checked, and a broken one fails loudly, by
   db/seed/walkthrough.ts at the end of every `--scenario=walkthrough` seed.)

   `--write-doc` writes the same content to docs/walkthrough.md, which git ignores since FREE-STACK
   P6 (it is generated, and it carries the local password). Read-only otherwise: it never
   writes a row — except with `--repark`. If the database is not in the walkthrough state, the
   fix is `CONFIRM_DB_RESET=1 pnpm db:reset --scenario=walkthrough`. docs/walkthrough.md is
   regenerated at the end-of-round gate, against the gate database, never by hand.

   `--repark` (round 3, Part 4a) re-pins the parked clocks from NOW through the seed's own
   `pinParkedClocks` before it prints. Since Stage 3 (the demo set) only the Northwind report
   link (13 days) has a row: the amber hold, the sealed RFQ and the first-payout hold were
   exhibits of organisations the demo set dropped, and a demo creates them live. On the real date
   the seeded clocks age from the moment of the seed, so a demo the next day would open on an
   expired link: re-seed (about two minutes) + `--repark` is the standing "fresh demo" procedure.
   "Now" is the business clock: the real date, or under the demo clock the override row (else
   CLOCK_EPOCH).

   `--e2e` aims every database variable at the end-to-end run's own database
   (scripts/lib/e2e-database.ts), the same switch `pnpm db:reset --e2e` takes, so a real-date
   seed + `--repark` can be rehearsed there without touching the preview database. */
import 'dotenv/config'
import './lib/e2e-flag' // `--e2e`: read (and `--repark`) the e2e database, never the preview one
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import postgres from 'postgres'

import { id } from '../db/seed/ids'
import { seedPasswords } from '../db/seed/passwords'
import { epoch, WALKTHROUGH } from '../db/seed/scenario'
import { pinParkedClocks } from '../db/seed/walkthrough'
import { clock, demoClockOn } from '../lib/clock'
import { isLoopbackHost } from '../lib/db/urls'
import { seedReportToken } from '../lib/report/token'
import { routes } from '../lib/routes'

type Locale = 'en' | 'tr'

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`)
  if (i >= 0) return process.argv[i + 1]
  return process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1]
}

const locale: Locale = arg('locale') === 'tr' ? 'tr' : 'en'
const base = (arg('base') ?? process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/$/, '')
const writeDoc = process.argv.includes('--write-doc')
const repark = process.argv.includes('--repark')
const U = WALKTHROUGH.users

/** Steps the last integration run could not complete, with the package that owns the fix. Remove a
 *  line when the journey passes that step. The P6 run's four gaps (16 Sep 2026) went with the pages
 *  they named or were fixed; the Round 3 gate (e2e EN+TR) has not run yet, so this starts empty and
 *  the gate fills it. */
const KNOWN_GAPS: string[] = []

function superuserUrl(): string {
  if (process.env.DATABASE_SUPERUSER_URL) return process.env.DATABASE_SUPERUSER_URL
  const u = new URL(process.env.DATABASE_MIGRATOR_URL as string)
  u.username = 'postgres'
  u.password = 'postgres'
  return u.toString()
}

/** The credentials sentence (FREE-STACK P6, P8): the seed's passwords as db/seed/passwords.ts gives them on this
 *  machine — one, or two when the shell named a staff password — and only the variables' names off it. */
function passwordSentence(loopback: boolean): string {
  if (!loopback) {
    return 'The customer, provider and index seats use the value of `SEED_PASSWORD`; the T&E staff and regulator seats use the value of `SEED_STAFF_PASSWORD` (db/seed/auth.ts). Neither is printed for a database off this machine.'
  }
  const pw = seedPasswords(process.env, true)
  if (pw.staff === pw.seat) return `Every seeded account uses the same password: \`${pw.seat}\` (db/seed/auth.ts).`
  return `The customer, provider and index seats use \`${pw.seat}\`; the T&E staff and regulator seats use their own, \`${pw.staff}\` (db/seed/auth.ts, SEED_STAFF_PASSWORD).`
}

const url = (path: string) => `${base}/${locale}${path}`

/* THE ADDRESSES (M3, 23 Sep 2026; Round 3). A record is a sheet over the workspace and a list is
   its tab; the old /market/matches, /market/rfq/<id>, /market/listings/<id> and /market/invoices
   answer 308 to exactly these (lib/routes.ts RETIRED). Built through the route map, never
   retyped. An id the walkthrough creates on the day (the new offer, its transfer) is not in the
   database yet, so its sheet is printed with a readable placeholder in place of the id —
   `withQuery` would percent-encode one. */
const sheetUrl = (loc: Locale, kind: 'transfer' | 'request', recordId: string | null, placeholder: string) =>
  recordId ? `${base}/${loc}${routes.market.sheet(kind, recordId)}` : `${base}/${loc}${routes.market.root}?sheet=${kind}&id=${placeholder}`
const invoicesUrl = (loc: Locale) => `${base}/${loc}${routes.market.view('money')}`

function left(ms: number): string {
  const sign = ms < 0 ? '−' : ''
  const abs = Math.abs(ms)
  const d = Math.floor(abs / 86_400_000)
  const h = Math.floor((abs % 86_400_000) / 3_600_000)
  const m = Math.floor((abs % 3_600_000) / 60_000)
  return `${sign}${d ? `${d}d ` : ''}${h}h ${String(m).padStart(2, '0')}m`
}

async function main(): Promise<void> {
  if (!process.env.DATABASE_MIGRATOR_URL && !process.env.DATABASE_SUPERUSER_URL) throw new Error('walkthrough: DATABASE_MIGRATOR_URL is not set (copy .env.example to .env)')
  const target = superuserUrl()
  const loopback = isLoopbackHost(new URL(target).hostname)
  const sql = postgres(target, { max: 1, prepare: false, onnotice: () => {} })
  const lines: string[] = []
  const out = (s = '') => lines.push(s)
  try {
    if (repark) {
      const [row] = await sql<{ now_at: Date | null }[]>`SELECT (SELECT now_at FROM ops.clock_override) AS now_at`
      // The business "now": the real date, or the demo clock's override (else its epoch).
      const base = demoClockOn() ? (row?.now_at ?? epoch()) : clock().now()
      const { moved, bucketRows } = await sql.begin(async (tx) => {
        const t = tx as unknown as typeof sql
        await t`SELECT set_config('app.env', 'dev', true), set_config('app.now', ${base.toISOString()}, true)`
        return pinParkedClocks(t, base)
      })
      console.log(`  walkthrough: parked clocks re-pinned from ${base.toISOString()} (${moved} moved), report-link bucket cleared (${bucketRows} row${bucketRows === 1 ? '' : 's'})`)
    }

    const seats = await sql<{ org_type: string; org: string; role: string; email: string; name: string }[]>`
      SELECT t.org_type::text AS org_type, o.name AS org, m.role, u.email, u.name
        FROM auth.member m JOIN auth."user" u ON u.id = m.user_id JOIN auth.organization o ON o.id = m.organization_id JOIN core.tenant t ON t.id = m.organization_id
       WHERE u.status = 'active' ORDER BY t.org_type, o.name, m.role, u.email`
    const [clock_] = await sql<{ now_at: Date | null }[]>`SELECT (SELECT now_at FROM ops.clock_override) AS now_at`
    // The business clock: the override row; else CLOCK_EPOCH under the demo clock, the real date otherwise.
    const now = clock_?.now_at ?? (demoClockOn() ? epoch() : clock().now())
    const [parked] = await sql<{ link: Date | null; statement: Date | null }[]>`
      SELECT (SELECT expires_at FROM register.report_run WHERE id = ${id(WALKTHROUGH.rows.reportLatest)} AND revoked_at IS NULL) AS link,
             (SELECT max(uploaded_at) FROM core.document WHERE kind = 'broker_statement') AS statement`
    const [offer] = await sql<{ state: string | null; ask: string | null; inbox: string | null }[]>`
      SELECT (SELECT state::text FROM market.listing WHERE id = ${id('listing:northwind:azure-ptu')}) AS state,
             (SELECT ask::text FROM market.listing WHERE id = ${id('listing:northwind:azure-ptu')}) AS ask,
             (SELECT c.id::text FROM market.consent_request c WHERE c.listing_id = ${id(WALKTHROUGH.rows.azureInboxListing)} ORDER BY c.id LIMIT 1) AS inbox`
    const [seriesA] = await sql<{ prints: number; published: number }[]>`
      SELECT (SELECT count(*)::int FROM index.market_reference r JOIN index.series s ON s.instrument = r.instrument AND s.region = r.region AND s.data_class = r.data_class
               WHERE s.id = ${id(WALKTHROUGH.seriesA.key)} AND r.basis = 'desk_brokered' AND r.is_print) AS prints,
             (SELECT count(*)::int FROM index.series_point WHERE series_id = ${id(WALKTHROUGH.seriesA.key)} AND published_at IS NOT NULL) AS published`
    const [trySlice] = await sql<{ id: string | null }[]>`SELECT (SELECT id::text FROM market.slice WHERE listing_id = ${id(WALKTHROUGH.rows.tryMatchListing)} LIMIT 1) AS id`

    out('# The 20-minute walkthrough')
    out()
    out(`Generated by \`pnpm walkthrough${writeDoc ? ' --write-doc' : ''}\` from the database it runs against. Locale \`${locale}\`, base ${base}. Reset the database to this state with \`CONFIRM_DB_RESET=1 pnpm db:reset --scenario=walkthrough\` (about two minutes on the real date; the preview on :3000 reads the same database).`)
    out()
    out('## 1 · Credentials')
    out()
    out(`${passwordSentence(loopback)} Sign out and back in to change seats. The demo set is eight organisations and twenty people (db/seed/demo-set.ts; the books: scripts/credentials-book.ts, written outside the repository); the \`gate\` scenario adds one \`coverage-<role>\` seat per role the set lacks, for the end-of-round sweep only.`)
    out()
    out('| org type | organisation | role | email | name |')
    out('|---|---|---|---|---|')
    for (const s of seats) out(`| \`${s.org_type}\` | ${s.org} | \`${s.role}\` | ${s.email} | ${s.name} |`)
    out()
    out('## 2 · The clocks')
    out()
    const stamp = (d: Date | null) => (d ? d.toISOString().replace('.000Z', 'Z') : '—')
    out(
      demoClockOn()
        ? `Business clock: **${stamp(now)}** (the demo clock: ops.clock_override; \`pnpm clock reset\` puts it back on CLOCK_EPOCH).`
        : `Business clock: **${stamp(now)}** (the real date${clock_?.now_at ? ' — but a demo-clock override row is still set: run `pnpm clock reset`' : ''}). The parked clock ages from the seed; \`pnpm walkthrough --repark\` re-pins it from now.`,
    )
    out()
    out('| clock | due | left now | seeded as |')
    out('|---|---|---|---|')
    out(`| Northwind report link expiry | ${stamp(parked.link)} | ${parked.link ? left(parked.link.getTime() - now.getTime()) : '—'} | ${WALKTHROUGH.parked.reportLinkDaysLeft} days |`)
    const statementEnds = parked.statement ? new Date(parked.statement.getTime() + 90 * 86_400_000) : null
    out(`| the desk lead's standing broker statement | ${stamp(statementEnds)} | ${statementEnds ? left(statementEnds.getTime() - now.getTime()) : '—'} | signed at the epoch, holds 90 days |`)
    out()
    out('The amber hold, the sealed RFQ and the first-payout hold are not seeded any more (the demo set dropped the organisations that carried them, plan Part 4b): a demo opens each one live. A posted offer pays out on the first run of the settlement job — Northwind\'s payout account is old enough that no 24-hour hold applies.')
    out()
    out(`Series A (\`${WALKTHROUGH.seriesA.code}\`): **${seriesA.prints} prints, ${seriesA.published} published days** — the walkthrough's print is the next one in its window. Northwind's Azure offer in flight: **${offer.state ?? 'missing'}**${offer.ask ? `, posted at ask ${offer.ask}` : ''}.`)
    out()

    const reportId = id(WALKTHROUGH.rows.reportLatest)
    const report = `${base}/r/${reportId}?t=${seedReportToken(reportId)}`
    const seriesAId = id(WALKTHROUGH.seriesA.key)
    const steps: { who: string; go: string[]; see: string }[] = [
      { who: U.northwindOwner, go: [url(routes.register.root), url(routes.register.commitmentNew)], see: 'Home: the one number, projected stranded value with its band and the earliest lock date. Commitments › New: seven plain fields, an Order Form is optional, no citation anywhere; the other terms sit in a closed "More details" fold. "Checked by a colleague" is optional: an unchecked commitment can still be sold.' },
      { who: 'no session (a fresh browser)', go: [report, `${base}/api/r/${reportId}/pdf?t=${seedReportToken(reportId)}`], see: 'The signed report link: ten blocks, noindex; then its PDF. Thirteen days left on the link.' },
      { who: 'no session', go: [url(routes.prices), url(routes.series(seriesAId))], see: 'Prices: the published series as a table, each row opening its chart: a chart in two clicks from the menu. Series A reads "Based on N transactions from N counterparties", `ref-v0`, the clock stamp; the figure in amber because it is transacted.' },
      { who: U.northwindOwner, go: [url('/settings?section=connections&sheet=connect&provider=anthropic')], see: 'Settings › Connections › Connect a billing source, Anthropic chosen: paste an `sk-ant-api03-…` key as the credential: refused `request_path_key`; only the prefix is kept (in the source\'s sheet).' },
      { who: U.northwindTrader, go: [url(routes.market.transferNew)], see: 'Sell capacity, ONE screen, as a Seller (Helen Vasquez is the company\'s Trader, so Seller and Buyer both): the Azure OpenAI PTU reservation, units (10), the price (96) with the live range as you type, "Anything unusual about where this capacity came from?" answered No, one tick "I confirm and sign", one button **Put it on offer**. A future delivery date is refused `future_delivery_requested`; a price far below the market is refused in one sentence (red) or asks for the one-sentence statement (amber). The screen becomes the transfer sheet: **On offer** (`/market?sheet=transfer&id=<the new listing>`). An offer from an unchecked commitment is marked `auto`; the index will hold its price out of the series (the Index step below).' },
      { who: U.desk, go: [url(routes.desk.root)], see: 'Desk › Today lists only exceptions: the new posted offer is on the book and asks the desk for nothing. (An offer held for a source-declaration review waits for compliance, then the hourly `listing_advance` job puts it on offer.)' },
      { who: U.anadoluEnerjiBuyer, go: [url(routes.market.instrument('azure_ptu')), `${base}/${locale}${routes.market.root}?sheet=buy&id=<the offer>`], see: 'Market › Azure PTU: Northwind\'s offer in the Offers table → **Buy** opens ONE "Before you buy" sheet: the offer\'s facts in words, only the steps still missing (card, own-use pledge, confidentiality agreement), units, "The provider must approve this transfer. You pay when it does.", one button **Buy**. After it the sheet is the transfer sheet at **Buyer found**; the consent letter has already gone to Azure with the buyer as its sender (nothing to press; no desk "letter" row).' },
      { who: U.azureAuthority, go: [url(routes.provider.root), `${base}/${locale}${routes.provider.root}?sheet=request&id=<the slice>`], see: 'Requests: the letter from the buy opens its request sheet (the letter and the terms above Refuse in writing… and Consent) → **Consent**. The funds-collected line appears in the same step (ADR-04).' },
      { who: U.azureEngineer, go: [`${base}/${locale}${routes.provider.root}?sheet=request&id=<the slice>`], see: 'The same request sheet at its delivery step: tick the three operations, name the buyer\'s Azure tenant, **Record delivery** → `executed` (it cannot come before the consent, nor be future-dated).' },
      {
        who: U.opsAdmin,
        go: [url(routes.admin.tools)],
        see: demoClockOn()
          ? `Admin › Test tools › Clock: advance \`${WALKTHROUGH.clockMoves[0]}\` (four business days from Monday 14 Sep), then **Run every job now**: the settlement run pays the transfer out, \`evidence_assembly\` seals the proof pack with no human press; advance \`${WALKTHROUGH.clockMoves[1]}\` and run them again for anything still due.`
          : 'Admin › Test tools › Jobs › **Run every job now** (on the real clock nothing is scheduled in dev): the settlement run pays out what is due, then `evidence_assembly` seals the proof pack. Run it again if the pack is not there yet. There is no Clock fold on the real date (it needs the demo clock: MOCK_CLOCK=1 and a reseed).',
      },
      { who: `${U.northwindTrader}, then ${U.anadoluEnerjiBuyer}`, go: [sheetUrl(locale, 'transfer', null, '<the slice>'), invoicesUrl(locale)], see: 'Both open the transfer sheet: **Paid**, then **Complete**, with nothing to press and no "Sign the settled price"; the fee is its own invoice (the Money view). The proof pack is sealed under the broker statement and cites the offer (with its ask), the buyer\'s order, the consent letter and record, the delivery, the settlement and the price record.' },
      { who: U.deskLead, go: [url(routes.desk.root), url(`${routes.desk.reports}?sheet=statement`)], see: 'Today lists nothing for this transfer (a row appears only if the pack was refused, or the broker statement is about to end). Reports › Broker statement: "T&E acted as broker, never as principal", signed by the desk lead, valid 90 days; the sheet renews it.' },
      { who: U.compliance, go: [url(routes.compliance.root)], see: 'Compliance › To do: approve the pending waitlist application; open the payout-destination change and approve it as the second signer (the person who opened it cannot); decide the source-declaration review that holds Anadolu Enerji\'s TRY offer (the desk\'s consent precheck, on Desk › Transfers, then moves it on).' },
      { who: 'no session', go: [url(routes.joinWaitlist()), url(routes.forProviders())], see: '/contact: the same page twice, titled "Join the waitlist" and "For AI providers" (and plain "Contact us" with no `?about=`): one form, one button; a filled honeypot gets the same "received" answer and an audit row, and nothing is written. The sender gets a receipt mail in the outbox (one per address per day).' },
      { who: U.deskLead, go: [url(`${routes.desk.deals}?view=enquiries`)], see: 'Desk › Deals › Enquiries: the message just sent is a row; open it → **Invite to apply** (writes the invitation mail to the outbox) or **Mark handled**.' },
      { who: U.indexAdmin, go: [url(routes.index.inputs), url(routes.index.series(seriesAId))], see: 'Index › Inputs: open the pack of the new transfer and **Accept and print** (the print is recorded; a trade from an unchecked commitment is held out of the series with the reason `commitment_unverified` until the commitment is checked). On Series A: Compute window → with eight prints from eight pairs (seven seeded in the window plus the demo\'s) all four thresholds hold, so **Publish unflagged**; with fewer the page says "Below threshold: this draft publishes as a flagged assessment" and the button reads **Publish as assessment (flagged)**, the honest result with few trades.' },
      { who: U.oversight, go: [url(`${routes.index.governance}?open=oversight`)], see: 'Index › Governance › Oversight: the committee roster and the minuted decisions including the rejection; the open decisions are rows of Today.' },
      { who: U.regulator, go: [url(routes.regulator)], see: 'Read-only: the market five, the weekly four, slices by state, the series — no form anywhere.' },
      { who: U.opsAdmin, go: [url(`${routes.admin.orgs}?sheet=new-org`), url(`${routes.admin.rules}?sheet=new-rule`)], see: 'Admin › Organisations › Create organisation (an AI provider for an existing account) and Admin › Rules › Add instrument rule: the bootstrap forms; a second T&E staff organisation is refused. The index admin\'s twin is Index › Series › New series.' },
      { who: `${U.anadoluEnerjiSigning}, then ${U.bosphorusOwner}`, go: [sheetUrl('tr', 'transfer', trySlice?.id ?? null, '<the TR↔TR slice>'), sheetUrl('tr', 'transfer', id(WALKTHROUGH.rows.anadoluPrecheckListing), '<the Anadolu listing>')], see: 'In Turkish, two transfer sheets: the TR↔TR match (Anadolu Enerji → Bosphorus), every amount in TRY; then Anadolu Enerji\'s listing, its Ayrıntılar showing the `try_domestic` book (the chip reads "TRY, yurt içi") and, under "İlan anındaki koridor", the corridor in TRY with its USD reference (the same number strings as /en). No fee invoice shows for this pair: the seed settles no TR↔TR transfer, so the Money tab has nothing in TRY to show yet.' },
      { who: `${U.anadoluEnerjiOwner}, then ${U.personalOwner}`, go: [url(routes.register.root), url(routes.settings.section('people'))], see: 'Departments: Anadolu Enerji groups its people in Üretim and Ticaret (Settings › People › Departments). The personal account (Nilay Aksoy) reads Home · Market · Prices · Spend and nothing else.' },
    ]
    out('## 3 · The page order')
    out()
    steps.forEach((s, i) => {
      out(`### ${i + 1}. ${s.who}`)
      for (const g of s.go) out(`- ${g}`)
      out(`- **See:** ${s.see}`)
      out()
    })
    out('The journey `e2e/journeys/full-lifecycle.spec.ts` walks the money path of this order in both locales (each seat signs in through the sign-in API).')
    out()
    out('## 4 · Known gaps (the Round 3 gate fills this)')
    out()
    if (KNOWN_GAPS.length === 0) out('None recorded yet: the end-of-round gate (e2e EN+TR, a11y, db, golden) has not run against this order.')
    for (const g of KNOWN_GAPS) out(`- ${g}`)
    out()
  } finally {
    await sql.end({ timeout: 5 })
  }
  const text = lines.join('\n')
  if (writeDoc) {
    writeFileSync(join(process.cwd(), 'docs', 'walkthrough.md'), text + '\n')
    console.log('  walkthrough: wrote docs/walkthrough.md')
  } else {
    console.log(text)
  }
}

main().catch((err: unknown) => {
  console.error(`\n  walkthrough failed: ${err instanceof Error ? err.message : String(err)}\n`)
  process.exit(1)
})
