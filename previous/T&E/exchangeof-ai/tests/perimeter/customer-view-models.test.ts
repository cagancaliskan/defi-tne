/* T8 · Customer view models carry nothing about the other side (LP-5; ADR-0012;
   least-privilege §2.7 and §4.3 item 9; founder, 25 Sep 2026: "they should see less of each
   other's data. No unnecessary data should be shown.").

   What was there, fetched and never drawn, one prop away from a client component:
     · `MatchDetail.buyerTenantId` / `.sellerTenantId`   lib/queries/market-buyer/matches.ts
     · `MatchDetail.consent.authorityName` / `…Role`      the provider's consent authority, by name
     · `SliceRow.buyerTenantId` / `.authorityName`        lib/queries/market-seller/listings.ts
     · `LaneEvent.actor`                                  lib/queries/thread.ts — a user uuid
                                                          (a counterparty's, a desk person's)

   A NAME THAT IS NOT IN THE MODULE CANNOT LEAVE IT. So the rule is on the source: no identifier
   of these shapes appears in the code of the modules that build the customer's market, inbox
   and thread view models (comments aside — they explain why the field is gone). SQL keeps its
   snake_case columns (`s.buyer_tenant_id = …` is how a query finds the reader's own side),
   which this pattern does not match: the rule is about what a row is shaped into, not about
   which rows are found.

   The design names one allowance, `lib/queries/transfers/org.ts` (a reconciliation break names
   the counterparty it blocks, Invariant 22). That file is outside the swept set and names none
   of these identifiers, so the allowance list is empty; a row added here must name its reason. */
import { describe, expect, it } from 'vitest'

import { code, repoFiles } from '../helpers/perimeter'

/** The customer view-model modules (least-privilege §5, LP-5 tests). */
const SWEPT = [
  ...repoFiles(['lib/queries/market', 'lib/queries/market-buyer', 'lib/queries/market-seller']),
  'lib/queries/inbox.ts',
  'lib/queries/thread.ts',
]

/** `buyerTenantId`, `sellerTenantId`, `counterpartyTenantId`, `actor`, `actorUserId`,
 *  `authorityName`. `actor` is a whole word: `factor`, `actor_role` and `actorRole` are not it. */
const OTHER_SIDE = /(?:seller|buyer|counterparty)TenantId|(?<![\w$])actor(?:UserId)?(?![\w$])|authorityName/g

/** file → why it may name one of these. Empty: see the header. */
const ALLOWED: Record<string, string> = {}

function hits(file: string, src: string = code(file)): string[] {
  return [...src.matchAll(OTHER_SIDE)].map((m) => `${file}: ${m[0]}`)
}

describe('T8 · no customer view model names the other party (LP-5)', () => {
  it('sweeps the market, inbox and thread query modules', () => {
    // Without this the assertion below would pass on an empty list.
    expect(SWEPT.length).toBeGreaterThan(15)
    for (const f of ['lib/queries/market-buyer/matches.ts', 'lib/queries/market-seller/listings.ts', 'lib/queries/thread.ts', 'lib/queries/inbox.ts']) {
      expect(SWEPT, f).toContain(f)
    }
  })

  it('no module outside the allowance names a counterparty id, an actor or a consent authority', () => {
    const found = SWEPT.filter((f) => !(f in ALLOWED)).flatMap((f) => hits(f))
    expect(found, 'shape the row without it — select only what the page draws').toEqual([])
  })

  it('every allowance is a swept file that still needs it, with a reason', () => {
    for (const [file, reason] of Object.entries(ALLOWED)) {
      expect(SWEPT, file).toContain(file)
      expect(reason.length, file).toBeGreaterThan(20)
      expect(hits(file), `${file} no longer needs its allowance`).not.toEqual([])
    }
  })

  it('negative control: the pattern reports each shape, and passes the look-alikes', () => {
    const fixture = [
      'export type A = { buyerTenantId: string; sellerTenantId: string }',
      'const x = { counterpartyTenantId: r.c, actor: e.actor, actorUserId: u, authorityName: n }',
    ].join('\n')
    expect(hits('fixture', fixture).map((h) => h.split(': ')[1])).toEqual([
      'buyerTenantId', 'sellerTenantId', 'counterpartyTenantId', 'actor', 'actor', 'actorUserId', 'authorityName',
    ])
    const lookAlikes = "select s.buyer_tenant_id, e.actor_role, f.usd_factor; const actorRole = 'x'; const factor = 1"
    expect(hits('fixture', lookAlikes)).toEqual([])
  })
})
