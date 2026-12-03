# ADR-0016 · Round 3: make it real

Status: accepted — founder, 9 Oct 2026 ("turn the demo into a real working product"), with two additions on 10 Oct 2026
(AI providers join through the contact form; the transfer is walked as a user and iterated). Built in Round 3 · Stages
1–7. Plan: `now-we-must-turn-abundant-lollipop.md`. Related: ADR-0003 (money, time, lifecycle), ADR-0010 (the Better
Auth membership table), ADR-0013 (personal accounts and one-person companies), ADR-0014 and its 9 Oct amendment (terms not
entered), ADR-0015 (posted offers by default), ADR-17 and ADR-20 (the clock), `docs/design/2026-10-transfer-walk.md`.

## Context

The demo worked only if a person at T&E drove it. The price charts could not be reached by clicking. A transfer asked
for four kinds of paperwork. There was one kind of customer screen for a person with a personal account and for a
company of hundreds. The seed held thirty organisations and sixty-five people, most of them there for one test. The
clock stood still on 14 Sep 2026, and nothing in the product let a visitor with no account write to T&E.

The founder, 9 Oct 2026: it must feel like a bank app, with a different experience for personal users, small, mid and
large companies; roles must be clearer; "every paperwork must be turned into digital via our platform … mostly
full-autonomous"; one demo user per type, delete the rest; potential customers must be able to join a waitlist and
contact us. The mock services stay (payments, KYB and identity, email, providers) — real vendors are a later stage.

## Decision

1. **The real date; the demo clock is opt-in (9 Oct).** `MOCK_CLOCK=0` is the default: the app, the jobs and SQL run on
   the system clock. `MOCK_CLOCK=1` is the demo clock — the pinned seed day `CLOCK_EPOCH` (default
   `2026-09-14T09:00:00Z`), moved with `pnpm clock set|advance|reset`; Admin › Test tools shows the Clock section only
   then. The 14 adapter switches are split from the clock switch (`adapters/types.ts`). `assertClockCoherent()`
   (`lib/db/client.ts`, called at boot and by `scripts/jobs.ts`) refuses to start on the real date while an
   `ops.clock_override` row is left in the database. The seed's "today" is the most recent 09:00 UTC at or before the
   moment it runs (`db/seed/scenario.ts` `epoch()`); the usage and invoice fixtures are re-dated on read from
   `mock.fixture_anchor` (migration 1203), not rewritten; the override row is deleted when the seed ends. Tests and the
   end-to-end run stay pinned (`MOCK_CLOCK=1`, the 14 Sep epoch) and the end-to-end run has its own database
   (`exchangeof_ai_e2e`), so the gate no longer resets the founder's preview. On a development machine nothing schedules
   the jobs, so Admin › Test tools › **Run every job now** (`runAllJobsAction`, `pnpm jobs run all`) stands in for the
   crons; `vercel.json` schedules every job kind exactly once (`tests/unit/jobs/crons.test.ts`).
2. **One demo organisation per account type (9 Oct).** `db/seed/demo-set.ts` is the one list: eight organisations,
   twenty people — a Team seller (Northwind), a Departments buyer (Anadolu Enerji, Turkish, TRY), a Just me company
   (Bosphorus), a personal account, an AI provider (Azure), T&E staff, the index administrator and the regulator. Seed
   keys survive, so the v5 ids of the rows the demo reads did not move. The book (`docs/demo-accounts.md` and its PDF) is
   generated from the same file.
3. **Four experiences, derived and never stored (9 Oct).** `experienceOf` (`lib/ui/audience.ts`): **Personal** from
   `core.tenant.account_kind`; **Departments** when a company has at least one live department; **Just me** when one
   person is active; otherwise **Team**. There is no sign-up question, and a team that shrinks to one is "just me"
   again and keeps its grants. The customer menu is five entries at most: Home · Market · Prices · Spend for Personal and
   Just me, and Commitments joins for Team and Departments. Reports left the menu for everyone and is reached from
   Spend's header.
4. **Prices is in every menu (9 Oct).** `/series` (`routes.prices`) lists the published series, shares its table with the
   front door (`components/index/published-table.tsx`), and is a menu entry for every role and every experience. A viewer
   who may not see a chart gets one sentence about why. Every verified seat reaches a chart in two clicks.
5. **Role names on screen, and the Trader (9 Oct).** Owner, Admin, **Seller**, **Buyer**, **Trader**, Finance, FinOps,
   Engineer, Viewer. The slugs `signing_officer` and `buyer_officer` are unchanged; only the words moved, and
   `tests/unit/messages/no-officer-words.test.ts` keeps the old word out of every namespace a customer can read. The new
   `trader` seat sells and buys: its verbs are the union of the Seller's and the Buyer's, derived and never listed a
   second time (`lib/auth/roles.ts`). Migration 0107 adds the role to `core.org_role`, to the owner-only appointment rule,
   to the authority review (a trader appointed after T1 is reviewed, as the other two are) and to `core.v_member_authority`
   (both legs, `sign` and `buy`). Grants stay on an owner. Team accounts invite with three presets — Owner, Trader,
   Viewer — and a "More roles…" fold; Departments shows all nine, grouped.
6. **Departments are labels (9 Oct).** `core.department`, `core.member_department` (one per person) and
   `register.commitment_department` (0107, 0208, 0108). A department is a name and a filter, never a permission: a
   column on the commitment would count as a term of the commitment to 0205's verification backstop, so the label lives
   beside it. It shows as a chip on Commitments and Spend; **Reports has no department** (debt register). An owner enters
   the Departments experience by creating the first department in Settings › People.
7. **No paperwork (9 Oct).** Four steps went:
   - the **second-person commitment check** — selling no longer waits for it (ADR-0014 amendment; migrations 0402 and
     0209: the listing guard drops the source-document and verified clauses, the terms check asks for the two sell terms
     only). An automatic check replaced it (`committedRateCheck`), and the index keeps an automatically checked trade's
     price out of the series until the commitment is verified (1004);
   - the **Order Form PDF and the citations** — optional. A commitment is seven basics and a closed "More details" fold;
     only `SELL_TERMS` (the committed rate and the model lock) gate a sale. Asking us to check still needs the Order
     Form and the two sell terms;
   - **desk matching by hand** — posted offers, and the buyer presses Buy (decision 8, ADR-0015);
   - the **settled-price signatures after payout** — the `evidence_assembly` job (1005) seals the proof pack of a posted
     trade from the signed offer, the buyer's order and the desk lead's standing "broker, never principal" statement,
     which holds for ninety days. The customer sees "Paid" and then "Complete" and signs nothing.

   Sell is one screen (`sellAction`, with the one-sentence "anything unusual about where this capacity came from?"; an
   unusual answer opens a compliance review through 0913 and the `provenance_review_pending` hold; an offer whose
   ownership check is weak waits for the desk instead of being refused; `listing_advance`, 1004, moves a held offer on
   when its hold clears). Buy is one sheet (`buyAction`) that asks only what is missing: card, own-use pledge,
   confidentiality, then Buy. What stays by law or by rule: consent, then delivery, then settlement; no future-dated
   delivery; payout within 28 days; TRY between two Turkish parties; T&E never holds money or keys; the video-check
   consent tick; the one-sentence low-price statement.
8. **Posted offers by default (9 Oct).** ADR-0015 holds: `azure_ptu`, `vertex_gsu`, `neocloud_top` and `anthropic_pt` are
   posted; `openai_gc` stays Ask for prices; `bedrock_pt` stays desk. Buy writes the buyer's order and sends the consent
   letter itself, with the buyer as the named sender.
9. **Contact, waitlist and provider enrolment (9 and 10 Oct).** `/contact` is one page and one form for "Contact us",
   "Join the waitlist" (`?about=waitlist`) and an AI provider's enrolment (`?about=provider`, 10 Oct: providers join
   through the same form). It writes `core.lead` (0914, kept twelve months), is limited by network and by address,
   answers every address the same, and carries a hidden honeypot field; there is no CAPTCHA, by design (CLAUDE.md rule 8).
   Desk › Deals › **Enquiries** lists the messages; a sheet offers **Invite to apply** (one mail with the plain sign-up
   link) and **Mark handled**. The signed-in applicant's page is called "Your request", not "Waitlist".
10. **Capacities I want (9 Oct).** `market.want` (0915): a buying seat switches on **Tell me when this is offered** on an
    instrument, a selling seat **Tell me when this is requested** from the Market's "Capacities you follow" sheet. The
    matcher is event-driven, with no job: when an offer goes on offer or a request for prices opens, the followers are
    told by mail and by a bell row ("Got it" clears it), at most once a day per want, never naming a party, a price or a
    quantity (`lib/market/wants.ts`).
11. **Bootstrap without SQL (9 Oct).** Admin › Organisations › **Create organisation** (`createOrgAction`), Admin › Rules ›
    **Add instrument rule** (`addInstrumentRuleAction`) and the index's **New series** (`createSeriesAction`, permission
    `index.series.create`) let an empty database grow from the product. The very first operating organisation is
    `pnpm te org create` (`docs/delivery.md`).
12. **The transfer is walked as a user, and iterated (10 Oct).** One agent per user kind walks the whole transfer on the
    demo database and writes down clicks, fields, words, waits and doubts (`docs/design/2026-10-transfer-walk.md`); a fix
    lane applies the smallest change per hard step; the walk repeats. Nothing waits on a person at T&E that a job could
    do.
13. **Agent model routing (9 Oct, founder rule).** Work is routed by level and the model is always passed explicitly:
    **Sonnet** for easy, well-specified work (labels in both locales, menu tables, seed re-pointing, cron entries, Drizzle
    mirrors, tests that copy a stated pattern, route-map and budget rows, docs); **Opus** when a task is judged beyond
    Sonnet before it starts or when Sonnet reports it could not finish properly (migrations that touch guards and
    triggers, actions with transactional chains, role and auth model changes, clock and adapter plumbing, adversarial
    checkers); **Fable** only when Opus cannot (cross-cutting failures no single lane owns, the final gate's triage).
    A lane that cannot finish says so precisely, and the orchestrator re-issues the task one level up, never at the same
    level. The full checks (end-to-end, accessibility, database, golden) run once at the end of the round; lanes run
    targeted tests. The rule is recorded in the founder's agent memory (`agent-model-routing`); `CLAUDE.md` points here.

## Out of scope this round (recorded, not built)

- **Real vendors.** Payments, KYB and identity, the mailer and the provider connectors stay mocks (CLAUDE.md rule 8); a
  change of that rule needs its own ADR at the vendor stage. `adapters()` still refuses to start in a production build
  (migration 1201 drops the `mock` schema there), so this round runs with development semantics.
- **Legal e-signature.** Every "signature" is a tick that writes a hashed document and an audit row, with the mock
  e-sign over it. The sell tick's legal text (`market-seller.sell.act.confirm`) goes to counsel.
- **Outbox masking.** The outbox masks the secret in a link that opens an account before the row is written
  (`lib/queries/auth/outbox.ts`). That is right for a mock mailer and wrong for a real one, which would send a masked
  link. It must change in the same stage as the real mailer.
- **Department-scoped permissions.** A department stays a label.
- **A standing carve-out used as consent.** The letter names the carve-out and still asks for consent to this transfer;
  relying on a carve-out as consent needs a change to 0604.
- **A production run on the real clock at Vercel.**

## Consequences

- A new customer step that asks a person to sign, confirm or wait for a person at T&E needs a founder line first. The
  house checklist says so (`CLAUDE.md`).
- The demo is repeatable on any day: re-seed, then `pnpm walkthrough --repark` (`docs/delivery.md`). The parked
  timers age from the seed, so a demo the next day opens on an expired link until they are re-pinned.
- A payout account added live waits the real 24 hours before its first payout (`compliance.hold_24h`, 0009); the seeded
  ones are old enough.
- Known "not enough data" states in the demo, by design: market activity (fewer than five sellers), the provider briefing
  and the digest decile (fewer than five organisations).
- The debt this round leaves is named in `docs/debt-register.md` (rows 79 to 86).
