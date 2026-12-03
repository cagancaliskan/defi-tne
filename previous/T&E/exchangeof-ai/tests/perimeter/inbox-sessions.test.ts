/* The inbox reads each source under the session shape its table needs (plan v4.1 §1.4).

   Getting a session shape wrong here is not slow, it is a leak. `asMarketReader` is a STAFF
   session (`withStaff` → `app_staff`, `core.current_tenant()` NULL): a tenant-scoped query run
   under it — `rfqsForSeller`'s lateral join, `seller_rfq_r`, `listingSummaries` — returns every
   organisation's rows. And `quotesFor`, the per-request quote read, is staff-shaped AND
   unfiltered: called for any request that is not the reader's own it hands over every seller's
   revealed price. So this reads lib/queries/inbox.ts and holds it to the table in its header:

     tenant session, one transaction   rfqsForSeller · listingSummaries · draftFacts ·
                                       amberHoldsOf · listCommitmentsIn · termAuthorsIn ·
                                       latestLeasesIn (W2 Home) · capacityNoticesIn (Round 3 ·
                                       Stage 6: the person's own `market.want` rows)
     tenant session, opened by source  inboxOf · ingestHealth · alertsView · auditEvents ·
                                       sellableCommitments · sellerStanding (W2 Home, asSeller)
     tenant + names-only staff read    termsCheckView (W2-L6; the tenant filter first)
     staff-shaped, tenant passed       listMyMatches · eligibilityFor · quotesAwaitingMe
     never                             quotesFor · getRfq (the unfiltered per-request reads)

   A static read, like tests/perimeter/area-gates.test.ts: it proves the wiring, and
   tests/unit/queries/inbox.test.ts proves what the composer does with what comes back. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = process.cwd()
const read = (f: string) => readFileSync(join(ROOT, f), 'utf8')

/** Source without comments, so a name mentioned in prose is not mistaken for a call. */
function code(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
}

/** The text of one top-level function, from its signature to the closing brace at column 0. */
function fn(src: string, name: string): string {
  const start = src.search(new RegExp(`(?:export )?(?:async )?function ${name}\\b`))
  if (start < 0) throw new Error(`function ${name} not found`)
  const end = src.indexOf('\n}\n', start)
  return src.slice(start, end < 0 ? undefined : end + 2)
}

const INBOX = code(read('lib/queries/inbox.ts'))
const tenantSide = fn(INBOX, 'tenantSide')
const marketSide = fn(INBOX, 'marketSide')
const changesSince = fn(INBOX, 'changesSince')
const withoutImports = INBOX.replace(/^import[\s\S]*?from '[^']+'\n/gm, '')

/** Every place `name(` is called in inbox.ts outside the import lines. */
const callsOf = (name: string) => [...withoutImports.matchAll(new RegExp(`\\b${name}\\(`, 'g'))].length

describe('lib/queries/inbox.ts — the tenant session sources', () => {
  it('tenantSide opens ONE tenant session, and never a staff one', () => {
    expect(tenantSide).toMatch(/withSession\(\{ tenantId: ctx\.tenantId, userId: ctx\.userId, orgType: ctx\.orgType, role: ctx\.role \}/)
    expect(tenantSide).not.toMatch(/asMarketReader|withStaff|asJob/)
  })

  for (const source of ['rfqsForSeller', 'listingSummaries', 'draftFacts', 'amberHoldsOf', 'listCommitmentsIn', 'termAuthorsIn', 'latestLeasesIn', 'capacityNoticesIn']) {
    it(`${source} is read inside the tenant session, and nowhere else`, () => {
      expect(tenantSide).toMatch(new RegExp(`\\b${source}\\(tx\\b`))
      // amberHoldsOf is also DEFINED here; its definition is not a call.
      const outside = callsOf(source) - [...tenantSide.matchAll(new RegExp(`\\b${source}\\(`, 'g'))].length - (source === 'amberHoldsOf' || source === 'capacityNoticesIn' ? 1 : 0)
      expect(outside, `${source} is called outside tenantSide`).toBe(0)
    })
  }

  it('capacityNoticesIn reads the person’s own follows only (Round 3 · Stage 6, 0915): the tenant AND the user, which only a tenant session sets', () => {
    const body = fn(INBOX, 'capacityNoticesIn')
    expect(body).toMatch(/w\.tenant_id = core\.current_tenant\(\) and w\.user_id = core\.current_user\(\)/)
    expect(body).toMatch(/w\.notified_at > coalesce\(w\.seen_at, '-infinity'::timestamptz\)/)
  })

  it('amberHoldsOf scopes itself to the reader (core.current_tenant()), which only a tenant session sets', () => {
    expect(fn(INBOX, 'amberHoldsOf')).toMatch(/l\.tenant_id = core\.current_tenant\(\)/)
  })
})

describe('lib/queries/inbox.ts — the staff-shaped sources, tenant passed', () => {
  it('marketSide opens asMarketReader and nothing else', () => {
    expect(marketSide).toMatch(/asMarketReader\(/)
    expect(marketSide).not.toMatch(/withSession\(/)
  })

  it('every staff-shaped read is handed the tenant and filters on it', () => {
    expect(marketSide).toMatch(/listMyMatches\(tx, ctx\.tenantId\)/)
    expect(marketSide).toMatch(/eligibilityFor\(tx, ctx\)/)
    expect(marketSide).toMatch(/quotesAwaitingMe\(tx, ctx\.tenantId\)/)
    expect(changesSince).toMatch(/asMarketReader\(\(tx\) => listMyMatches\(tx, ctx\.tenantId\)\)/)
    // The aggregate's first predicate is the tenant — a staff session sees every request.
    expect(fn(INBOX, 'quotesAwaitingMe')).toMatch(/where r\.tenant_id = \$\{tenantId\}::uuid/)
  })

  for (const source of ['listMyMatches', 'eligibilityFor', 'quotesAwaitingMe']) {
    it(`${source} is never read under a tenant session`, () => {
      expect(tenantSide).not.toMatch(new RegExp(`\\b${source}\\(`))
    })
  }

  it('never calls the unfiltered per-request reads', () => {
    expect(INBOX).not.toMatch(/\bquotesFor\b/)
    expect(INBOX).not.toMatch(/\bgetRfq\b/)
  })
})

describe('the sources that open their own session open a TENANT one', () => {
  const opens = (file: string, name: string, wrapper: RegExp) => {
    const body = fn(code(read(file)), name)
    expect(body, `${file} ${name}`).toMatch(wrapper)
    expect(body).not.toMatch(/asMarketReader|withStaff\(/)
  }
  it('inboxOf → asSeller(ctx)', () => opens('lib/queries/market-seller/documents.ts', 'inboxOf', /asSeller\(ctx,/))
  it('sellableCommitments → asSeller(ctx) (W2 Home)', () => opens('lib/queries/market-seller/sellable.ts', 'sellableCommitments', /asSeller\(ctx,/))
  it('sellerStanding → asSeller(ctx) (W2 Home)', () => opens('lib/queries/market-seller/standing.ts', 'sellerStanding', /asSeller\(ctx,/))
  it('ingestHealth → asRegisterTenant(ctx)', () => opens('lib/queries/register/sources.ts', 'ingestHealth', /asRegisterTenant\(ctx,/))
  it('alertsView → asRegisterTenant(ctx)', () => opens('lib/queries/register/governance.ts', 'alertsView', /asRegisterTenant\(ctx,/))
  it('auditEvents → asRegisterTenant(ctx)', () => opens('lib/queries/register/governance.ts', 'auditEvents', /asRegisterTenant\(ctx,/))

  it('inbox.ts hands each of them the reader’s own context', () => {
    expect(withoutImports).toMatch(/inboxOf\(ctx\)/)
    expect(withoutImports).toMatch(/ingestHealth\(ctx\)/)
    expect(withoutImports).toMatch(/alertsView\(ctx\)/)
    expect(withoutImports).toMatch(/auditEvents\(ctx, /)
    expect(withoutImports).toMatch(/sellableCommitments\(ctx, /)
    expect(withoutImports).toMatch(/sellerStanding\(ctx\)/)
    // The terms-check view is handed the reader's own organisation, never one from input.
    expect(withoutImports).toMatch(/termsCheckView\(ctx\.tenantId, /)
  })

  it('the W2 Home reads are outside the tenantSide transaction (each opens its own)', () => {
    for (const source of ['sellableCommitments', 'sellerStanding', 'termsCheckView']) expect(tenantSide).not.toMatch(new RegExp(`\\b${source}\\(`))
  })
})

describe('the composer and the cursor', () => {
  it('composeInbox filters every item on the seat’s verbs as its last step', () => {
    expect(fn(INBOX, 'composeInbox')).toMatch(/\.filter\(\(i\) => may\(i\.permission\)\)/)
  })

  it('the client writes the cookie the server reads — one name, two spellings held together', () => {
    const server = /export const SEEN_COOKIE = '([^']+)'/.exec(read('lib/queries/inbox.ts'))?.[1]
    const client = /const SEEN_COOKIE = '([^']+)'/.exec(read('components/app/inbox-sheet.tsx'))?.[1]
    expect(server).toBe('te-seen')
    expect(client).toBe(server)
  })

  it('the client sheet imports nothing from the query layer (it would drag the database into the bundle)', () => {
    const sheet = read('components/app/inbox-sheet.tsx') + read('components/app/inbox.tsx')
    expect(sheet).not.toMatch(/from '@\/lib\/(queries|db)\//)
  })
})
