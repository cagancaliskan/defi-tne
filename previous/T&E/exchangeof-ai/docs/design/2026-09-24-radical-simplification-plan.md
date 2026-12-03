# Radical simplification plan (24 Sep 2026)

Analysis only. No app code was changed, no server was started, and nothing is left running.
Paths are relative to `exchangeof-ai/`. Figures come from the 24 Sep sweep (114 pages, each opened
at 1440×810, light, English, as the role that normally uses it; controls and words are counted
inside `<main>`, so the menu and header are not included).

## Executive summary

- **The problem.** The app is organised around its tables, not its users: 115 pages, 66 menu entries under 17 headings, 369 number boxes, and 994 controls and 17,280 words on first screens. Most pages open with an intro, a strip of numbers, a chart and a table.
- **The fix, one pattern everywhere.** Each person lands on one list of what is waiting for them, one button per row. Detail is one click away. Words replace codes. Nothing empty is drawn.
- **Pages** 115 → **43**. **Menu entries** 66 (17 headings) → **32** (none). Customers get one menu: Home · Commitments · Market · Spend · Reports.
- **Steps.** Sell capacity: 9 screens, about 25 interactions → **2 screens, about 10**. First purchase: left the Market twice → **never leaves it**. Desk payout: 4 clicks + 1,600 px of scrolling → **2 clicks**. "What do I do next?": 2–3 steps → **0**.
- **First screens.** Controls 994 → **≤ 500**. Words 17,280 → **≤ 6,500**. Number boxes 369 → **≤ 5**. Chips 1,273 → **≤ 400**. The owner's Market: 27 controls, 2 usable → **≤ 10, all usable**.
- **Nothing legal is lost.** Every consent, signature, audit row and true figure gets a named new home (§8), each checked by a test.
- **Wave 0 first, no founder stop.** It closes three control gaps found in this review: a payout change is not bound to the account requested; the NDA-only provider price can be derived from what every buyer sees; applicants see their own sanctions result. It also fixes about 20 wrong facts on screen.
- **Order.** Fixes → quiet pass → the customer's Home and Market (first founder stop) → Register → Settings and front door → staff work lists → staff merges → budgets locked by tests.

### Decisions for the founder (yes / no)

> **Answered 24 Sep 2026 by the founder: F1 YES · F2 YES · F3 YES · F4 YES · F5 YES · F6 YES** — with, on F6: "in the next
> round we will merge the staff/admin and all other pages too. we will simplify them too." Counsel items C1–C3 are unanswered:
> until counsel says otherwise the build takes the conservative side (Sell in **3** screens; the "Delivery start" control stays
> as it is; legal labels keep their current words). Build order: Wave 0 → Wave 1 → Wave 2 → **Stop 1**.

| # | Question | Reverses | Recommendation |
|---|---|---|---|
| **F1** | May one person be **owner and also hold "Can sign for the company" and/or "Can buy for the company"**? These would be named, audited grants. Two-person checks still compare people, not roles. | ADR-0003 #9 (one role per person) | **Yes.** Today a founder who owns the company cannot sell or buy at all. |
| **F2** | **One customer menu: Home · Commitments · Market · Spend · Reports.** Setup becomes rows on Home. Sources moves into Settings. The Risk, Prices, Timeline, Position, Stranding and Alerts pages go, and their facts move. | ui-rules §4 Register rail; plan phases R and S4; phase C's Setup chip | **Yes** |
| **F3** | **The Market shows only what you can do now, for your role.** It loses the instrument card grid, the strip chips, "Your position", the tab counts and the resizable-panel option. The activity chart moves into its existing sheet. Desk-arranged instruments show the desk contact only. | Parts of 22–23 Sep (card grid, resizable option, "Transfers · 2") | **Yes.** The Money view and its ledger lines stay. |
| **F4** | **Plain words and quiet screens.** No page intros. Adopt the §6 glossary, including "early estimate" for "unbacktested", and "Not final" in place of `[FOUNDER INPUT]` on customer screens. | ui-rules §2/§7 lede rule; ADR-0003 footer (amend it) | **Yes** |
| **F5** | **Save a commitment with 7 fields.** Every other term reads "Not entered yet", a new state that is never confused with "the Order Form doesn't say". Verification, the accounting check and selling stay locked until every term is entered or marked. | What a saved commitment means | **Yes** |
| **F6** | **Staff areas become work lists now, and their pages merge later.** Desk and desk_lead lose the Compliance area. "Halt…" moves to the header for everyone who holds a halt permission. | 22 Sep decision 1 ("staff areas keep their pages") | **Yes** |

**For counsel, not the founder.**
- **C1.** Sell in 2 screens. The price is entered and every server check runs before anything is signed. The source declaration and the transfer terms are then signed as two separate acts on one review screen. If counsel says no, the fallback is 3 screens.
- **C2.** The refused "Delivery start" control becomes a read-only line. The server refusal stays.
- **C3.** The renamed legal labels: "own-use pledge", "allowed price range", "arranged by the T&E desk".

Hiding the applicant's sanctions result does not need counsel; it is the conservative default and ships in Wave 0.

---

## 1. Why it feels complicated

**Diagnosis:** every table and every action got its own page, and every page uses the same template: an intro, 4 number boxes, a chart, a table, forms built into cards and a date line.

| Sweep (114 pages) | Customer and public (47) | Staff, index, provider, regulator (67) | Total |
|---|---|---|---|
| Controls / on first screen | 767 / 478 | 952 / 516 | 1,719 / 994 |
| Chips | 403 | 870 | 1,273 |
| Words / on first screen | 14,407 / 8,187 | 22,063 / 9,093 | 36,470 / 17,280 |
| Pages longer than one screen | 34 | 55 | 89 (24 longer than two; `/admin/mocks` 13,933 px) |

**Some numbers are understated.** The Market always measures 810 px because its panels scroll inside themselves. Compliance was swept as the read-only desk role, and its Business-check list page opened the detail page instead.

**What makes it hard:**
- **Too many places.** There are 121 page files (115 real pages plus the `/settings` and `/onboarding` roots, `[...rest]`, 2 dev pages and the printed report `/r/[id]`). The menu has 66 entries under 17 headings (Register 6, Market 5, Desk 15, Compliance 14, Admin 9, Index 12, Provider 4, Regulator 1). Settings is reachable only through ⌘K.
- **The work is somewhere else.**
  - The owner's Market has 27 controls, and only the two transfer rows lead to anything the owner can do.
  - One Desk transfer is spread over 6 pages.
  - Setup is spread over 7 places.
  - The same 7 commitments appear on 7 Register pages.
- **Everything at full weight.** The app draws zeros, grey filler boxes, a "how measured" line under figures, raw codes (`azure_ptu`, UUIDs, hashes) and build notes ("in this build", "mock Stripe Connect", "hooks only").
- **Long paths.** Going from a commitment to "for sale" takes an 84-input form, a second person's check and a ticket plus an 8-screen wizard.
- **Internal words.** Customer text uses slice 68 times, tier 54, seat 48 (already retired by ui-rules §7), strand 44, print 40, attest 39, corridor 21 and lift 21. 262 message strings have a sentence over 15 words.

**Wrong on screen today** (all fixed in Wave 0, §9):
- The transfer progress line shows "Commitment ✓" next to a "matched" chip.
- An owner who opens their own company's request is told it "does not exist".
- "Documents · 0" appears above 3 documents.
- A literal `{}` appears on commitment and price pages.
- The raw message key `desk.deals.handoffNotice` is shown.
- "Pay out now" is offered during a payout hold.
- `/admin/audit` shows 0 of 30 chains verifying.
- The weekly review shows a **fill rate of 157.1%**. The cause: `lib/queries/desk/friday.ts:207` counts every listing as matched.
- The weekly review also carries a Next.js "1 Issue" runtime error, which the sweep did not catch.
- A chart caption says "Blue" on a chart with no blue line.
- "$260,000" is shown above "unknown · unknown", so the amount itself reads as unknown.
- The bell (10) and the Alerts page (5) disagree. This is a labelling problem: the bell counts the whole inbox.

**Three control gaps, confirmed in code:**
1. **The payout change path is broken, and it would be unsafe if it worked.**
   - A customer's request is stored as `tenant:<id>:payout:<ref>` (`lib/actions/register/payout.ts:57`).
   - Compliance's apply step looks for `payout_account:<uuid>` (`lib/actions/compliance/payouts.ts:47`), so a customer request can never be applied.
   - Compliance types in the new account after approval, so the account applied is not bound to the one requested.
   - `requireFourEyes` (`lib/auth/access.ts:128`) takes the latest approved row without checking `executed_at`, so one approval can be used again.
2. **The NDA gate is only in the UI.** `listBrowse` (`lib/queries/market-buyer/browse.ts:72`) returns the provider's billing rate and leaves it to callers to hide. The page hides it in a tooltip, but it shows the ask and the all-in price to every buyer, and billing = all-in − ask − buyer fee.
3. **Tipping off.** The applicant's waitlist page names the sanctions lists and says a possible match is with compliance (`app/[locale]/(auth)/waitlist/page.tsx:155`).

---

## 2. Ten rules that make "even a dumbass can use it" testable

1. **The 3-second rule.**
   - A page has a title and at most one filled button per region, and no intro.
   - A sentence is allowed only when it tells the reader what to do, for example "Check each term against the Order Form".
   - Intros stay only on `/`, `/method` and `/series`.
   - *Test:* at each founder stop, 3 people who have not seen the screen look at it for 3 seconds. At least 2 must name the page's job and its button.
2. **Land on the work.**
   - Every person lands on one list: a one-sentence headline, then rows with at most one button each.
   - No number boxes, charts, filter chips or count strips sit above it.
   - The bell counts the same list, built by the same code.
   - *Test:* a unit test checks that the bell count equals the list length.
3. **Detail one step away.**
   - History, proof, method, IDs and hashes go in a fold, a sheet or a popover button that works with keyboard and touch.
   - Never put anything a reader needs in a `title` tooltip alone.
4. **Show only what this person can use, and never draw empty work.**
   - Do not draw a control the viewer is refused, a count of zero items, an empty chart, a grey filler box or a "read-only for your role" panel.
   - **Zeros that are facts stay:**
     - `$0` means "measured, zero".
     - "Not enough history" means there is no forecast.
     - "Not entered yet" means the term is missing.
     - "Order Form doesn't say" means the document is silent.
     - "—" means no data exists (CLAUDE.md rule 2) and never stands in for any of the four above.
   - Examiner pages show every zero: Regulator, Compliance › Records and Admin › Audit.
5. **One home per record, one component per form.**
   - Each record has one page or sheet, and every list row opens it.
   - A form is built once. It can appear as a step inside a flow (for example the payment method inside Buy), but it is never rebuilt.
6. **The server computes; people decide.**
   - No step exists only to press "run". Computing happens when the page opens or on Continue.
   - Every signature, consent, publication and irreversible act stays its own confirmed step. "Compute, then decide" is allowed, for example the index computes a value and the administrator publishes it.
7. **Plain words.**
   - Use the §6 glossary.
   - Allowed codes: tickers, units, ISO currency codes, model names and methodology versions, shown under the plain name.
   - Never visible: snake_case, UUIDs or hashes. They go in folds, exports and the audit log.
8. **Numbers earn their place.**
   - At most 5 number boxes in the whole app.
   - A chart needs at least 6 observations and must change a decision. Zero usage and negative prices are real observations.
   - Charts appear only on Commitments, a commitment, a series, and the Market activity sheet.
   - A value that is the same on every row becomes one sentence, but only when it is the same at render time.
   - Tables have 5 columns or fewer, with a hard cap of 6.
9. **Fewer places.**
   - At most 5 customer menu entries and 6 staff menu entries, with no headings and no breadcrumb. Detail pages get a back arrow.
   - One level of tabs, and tabs carry no counts.
   - One sheet at a time.
   - Flows have at most 2 screens (3 if counsel asks).
   - The mobile bottom bar holds 5 entries or fewer.
10. **Simplifying never drops the truth.** A change may move a legal step, an audit record or a true figure, but never remove it. The §8 table becomes one test per row.

**House rules that still apply:**
- No coloured container edges (`tests/perimeter/no-coloured-edges.test.ts`).
- No underlines as decoration.
- No dots or glyphs as state (no ✓/● in menus).
- State is shown by a coloured chip carrying a word (ADR-0010), at most one per row.

---

## 3. The target product map

### 3.1 Pages and menus, before and after

| Area | Pages now | Pages after | Menu now | Menu after | Sheets after |
|---|---|---|---|---|---|
| Front door and sign-in | 8 | 7 (`/mfa` goes) | – | – | – |
| Public (`method`, `series`) | 2 | 2 | – | – | – |
| Register | 20 | **7**: Home, Commitments, Commitment, New, Edit, Spend, Reports | 6 (+15 via ⌘K) | **5 customer entries in total** | Weekly summary, Rules |
| Market | 6 | **3**: Market, Sell, Document | 5 | (in the 5) | Transfer, Request, Buy, Activity |
| Settings and onboarding | 11 | **1** (`/settings`, 6 sections) | 0 | 6 sections | Invite, Connect a source, Payout change, Read and sign |
| Desk | 21 | **6** | 15 in 4 groups | 6 | Transfer, Deal, Provider |
| Compliance | 15 | **3** | 14 in 4 groups | 3 | Item, Member file |
| Admin | 11 | **4** | 9 | 4 | Organisation, Rule change |
| Index | 14 | **5** | 12 in 2 groups | 5 | Pack, Series, Publication day |
| Provider | 6 | **3** | 4 | 3 | Request |
| Regulator | 1 | 1 | 1 | 0 | – |
| **Total** | **115** | **43** | **66 in 17 groups** | **32, no groups** | |

**Not counted in the table:**
- `/r/[id]`, the printed report, stays. It is exempt from every budget and from the quiet pass, because golden tests pin it byte for byte.
- `[...rest]` and the 2 dev pages stay, gated as today.

### 3.2 By role

| Role | Lands on | Menu | What they see first |
|---|---|---|---|
| Signed out | `/` | – | Sign in · Request access |
| Applicant | `/waitlist`: "Under review" | – | Prove the domain |
| owner | Home | Home · Commitments · Market · Spend · Reports | Setup rows; with F1, Sell capacity / Buy |
| admin | Home | Home · Commitments · Spend · Reports | Broken sources, members to invite |
| finops | Home | Home · Commitments · Spend · Reports | Add a commitment; finish its terms |
| finance | Home | Home · Commitments · Spend · Reports | "Review 5 accounting checks" |
| engineer, viewer | Spend | Home · Commitments · Spend (read-only) | – |
| signing_officer | Home | all 5 | Verify · Sell capacity · Sign the transfer terms · Send a price |
| buyer_officer | Home | Home · Market | Setup rows · Buy · Ask for prices · Accept a price |
| desk, desk_lead | Desk › Today | Today · Transfers · Deals · Providers · Rates · Reports | The next step of each transfer or deal |
| compliance, head_compliance | Compliance › To do | To do · Members · Records | One decision per sheet; Halt… |
| officer_ceo / cto / fin | Desk › Reports | Reports | The weekly review; Halt… |
| ops_admin | Admin › Health | Health · Organisations · Rules · Audit | The broken row; Halt… (secret reads) |
| Index roles | Index › Today | Today · Series · Inputs · Rules · Governance | Accept and print / Return |
| Provider roles | Provider › Requests | Requests · Briefing · Your record | Consent / Refuse in writing; Record execution |
| reader (regulator) | `/regulator` | – | Read-only |

**Settings sections** (permission-filtered, reached from the account menu):

| Section | Contents | Who can act |
|---|---|---|
| Company | Record · verification · plan | owner, admin |
| People | Members · invite · authority grants | owner, admin |
| Connections | Billing sources · provider accounts | owner, admin |
| Payments | Payout account | owner |
| Payments | Payment method | buyer_officer |
| Agreements | Versioned texts · all signed documents | owner, signing_officer, buyer_officer |
| Agreements | Confidentiality agreement | buyer_officer only |
| Security | Password · devices · activity | everyone for their own account |

Anyone who cannot act on a block sees one read-only line, for example "Payment method: set by your buyer officer".

### 3.3 Navigation

- **Signed out.** Wordmark, "Sign in" and "Request access". No ⌘K, no theme toggle.
- **Signed in.** The header holds a back arrow (detail pages only), the bell and "Search ⌘K". The theme toggle lives in the account menu. There is no breadcrumb.
- **Customer menu.** Company name, then at most 5 entries. There is no "Area" group and no Register/Market switch; that split is our product layering, not the customer's.
- **Staff menu.** An area switch showing only the areas the person has, then at most 6 entries. People who hold a `halt.*` permission get "Halt…" in the header.
- **Account menu.** Name, company, role as a word. Then Settings, Language, Theme and Sign out.
- **Mobile.** The same entries in a bottom bar (5 or fewer). The page's main action sticks above it.

---

## 4. Area by area

### 4.1 Front door and sign-in

```
AFTER /
┌──────────────────────────────────────────────────────────────────────────────┐
│ Exchange of AI                                       Sign in  [Request access]│
│                                                                              │
│ Companies transfer AI commitments they will not use,                         │
│ with the provider's written consent.                                         │
│ We are never a party to a transfer, and never hold credits, keys or money.   │
│                                                                              │
│ Published today · 13 Sep 2026                          How prices are built →│
│ Series                                         Value              Status     │
│ OpenAI capacity commitment · US-East · 6–12 mo $0.6244 per unit   Index      │
│ Neocloud GPU · US-East · 0–3 mo                $2.38 per GPU-hour Assessment │
│                                                                   (few trades)│
│ Nothing here is an offer or a price quotation, and it is not investment advice.│
└──────────────────────────────────────────────────────────────────────────────┘
Today: Sign in sits at y≈1086, below the fold, after 4 number boxes and code IDs.
```

**Goes:**
- The grey "What this is" panel on the 7 sign-in pages. Its "never a counterparty" meaning survives in the hero line above.
- Build and outbox notes.
- The account-enumeration hint.
- The header theme toggle.
- `/mfa`, which redirects to `/login`.

**Stays and moves:**
- **Two-step sign-in** is a launch obligation for tenant admins (PRD §2.9). It gets a row in `docs/debt-register.md` as a launch blocker, and one truthful line in Settings › Security: "Two-step sign-in: not available yet".
- **The legal line.** Every sign-in card keeps `auth.shared.legalLine`.
- **Sign-in pages.** Invite, forgot, reset and signup become single centred cards. A signed-out visit to `/waitlist` goes to `/login?next=/waitlist`.
- **Series page.** It gets a plain title with the code underneath. Sample counts and the method version move into a "How this value was built" fold. "Assessment", "never a single print" and "history is licensed" stay.

### 4.2 Home, and setup as rows

```
AFTER /register  (Home; owner holding the F1 "can sign" grant)
Home
$174,967 of your commitments will likely go unused (early estimate).

5 things need you
OpenAI prepaid credits 2026   Not verified yet                            [Verify]
Anthropic minimum 2026–27     $159,257 likely unused · ends in 198 days   [Sell capacity]
Azure Foundry draw            Azure reservation exchange closes 1 Feb 2027 [Got it]
Billing source "Azure EA"     No update for 3 days                        [Reconnect]
Payment method                Your buyer officer adds this before buying
```

**Where the rows come from.** Home rows come from one builder, the one behind the bell. It draws on:
- the inbox: alerts, signatures, verifications, drafts, quotes and stale sources
- the buyer eligibility checks
- the seller listing guards: tier T2, a trusted payout account and the finality acknowledgement

**Setup items** such as the company record, verification, a source, the payout account, agreements and the payment method are rows too.
- Each row names who can do it.
- Its button opens that form's one home in Settings, and saving returns to Home.
- This replaces the 5 onboarding step pages, the planned `/onboarding` checklist (S4) and the Setup chip.

**Other changes:**
- **The headline depends on the role.** The likely-unused sentence is for owner, finops, finance and signing officer. A buyer officer sees "3 things need you", or "Nothing needs you." with a link to the Market.
- **"early estimate"** is a popover button carrying the full statement: no earlier forecast exists to compare this one with.
- **Alert acknowledgement.** The alert's "Got it" moves onto its row, because the Alerts page goes.

### 4.3 Register: 20 pages → 7

```
AFTER /register/commitments
Commitments                                                     [Add commitment]
Used and not yet used, by quarter   ▇░  ▇░░  ▇░  ▇░░            (one chart, ≤180 px)
Commitment                      Ends          Amount      Likely unused   Status
OpenAI prepaid credits 2026     in 108 days   $90,000     $15,710         Not verified
Anthropic minimum 2026–27       in 198 days   $300,000    $159,257        Verified
Microsoft Azure MACC            in 381 days   $600,000    see below       Verified
  Azure Foundry draw            in 16 days    $220,000    $0              Verified
  Azure OpenAI PTU · W. Europe  in 320 days   $260,000    $0              On offer
                                                                         ⋯ Export
```

**Commitments.** Five columns. Rows carry no buttons: a row opens its commitment, and the actions live there and on Home. The umbrella commitment is a plain group row with its members indented, with no tree glyphs. Finance reaches `?view=accounting` ("Accounting: to review") from its Home row; there is no filter-chip strip.

```
AFTER /register/commitments/[id]   (signing officer, not the person who entered it)
← Commitments
OpenAI prepaid credits 2026                                  [Not verified]
Ends in 108 days · $90,000 prepaid · $15,710 likely unused (early estimate)
Usage by month  (chart, only with ≥ 6 observations)
Terms — all 15, each with where the Order Form says it
  Provider   OpenAI            Order Form p.2 §1   Start      1 Mar 2026   p.1
  Amount     $90,000 prepaid   p.2 §3              End        10 Jan 2027  p.1
  Rollover   Order Form doesn't say                …
Entered by Sam Lee, 2 Sep. Check each term against the Order Form.
                                                          [Confirm these terms]
▸ Forecast method   ▸ Price vs list   ▸ Accounting check   ▸ Alerts   ▸ History
```

**Commitment page.**
- It carries one status chip, one action for the viewer (Verify, Sell capacity or Edit terms), one fact line, the usage chart, all terms, then folds.
- **Verify is a mode of this page**, not its own page. `/verify` redirects to `?verify=1`.
- All 15 terms and their citations are shown inline, and Confirm comes after them. The verification contract is those 15 rows (`verify/page.tsx:10`), so they are never folded.
- Verify is never offered to the person who entered the commitment.

**Commitment form.** New and Edit share one form.
- **With F5:** the Order Form upload comes first, then name, provider, kind, amount, start and end, then Save. The other terms are finished from the commitment page and read "Not entered yet" until done.
- **Without F5:** the upload comes first, about 20 visible controls with one "Cite" popover per term, closed sections for rare terms, and a sticky Save.

**Spend.**
- One table with a "Group by" select: team, project, workload, provider, model.
- A "Price paid vs list" view, taken from `register.price`. The dollar spread is still withheld above the modelled-mix threshold, next to "List-price comparison, not a market index" (Invariant 18).
- An "Upcoming list-price changes" fold.
- A Rules sheet for attribution.

**Reports.**
- "Generate ▾" offers: monthly report, scan, lease disclosure schedule (reviewed rows only) and CSV.
- Past reports and past weekly summaries are listed, and each opens as a sheet.
- An "Email me weekly" switch.

| Retired page | New home |
|---|---|
| `timeline` (Gantt) | Commitments sorted by end date; the Azure cutoff as a line on affected rows plus its Home row |
| `position` | The Commitments chart |
| `stranding` | "Likely unused" column; the method essay moves to `/method` |
| `consumption` | Commitment usage chart; team and workload tables go to Spend |
| `price` | Spend › Price paid vs list; commitment › Price vs list fold |
| `lease` | Commitment › Accounting check fold; finance Home row; `?view=accounting`; Reports schedule |
| `attribution` | Spend › Rules sheet |
| `alerts` | Home rows and the bell |
| `alerts/digest/[week]` | Reports › weekly summary sheet (the email links there) |
| `sources`, `sources/new`, `sources/csv` | Settings › Connections, with a Connect sheet where you pick the provider rather than an importer name |
| `audit` | Settings › Security › Activity |

Every retired URL answers 308. `lib/routes.ts`, `shell-data.ts` and `e2e/routes.ts` are updated together (ui-rules §4).

### 4.4 Market: only what you can do now

```
BEFORE /market (owner): 10 regions, 27 controls; only the 2 transfer rows lead anywhere the owner can act
[azure_ptu Yours 2][openai_gc][vertex_gsu][bedrock_pt refused]…   code cards
strip: westeurope · PTU-month [desk-brokered][obtainable, per transaction] · Your position
Offers|Requests  → one sentence       What needs you → role sentence + decoy button
Transfers·2 Requests·0 Documents·0 Money · OPEN|HISTORY          chart of 0–1 bars

AFTER, signing officer
Market                                                          [Sell capacity]
Your transfers      [Open]  History  Money                              ⋯ Export
Transfer                                   Units    Status
Azure PTU · West Europe · selling          100      Buyer found
Azure PTU · West Europe · selling          1,000    On offer until 10 Jul
Azure PTU · West Europe · terms to sign    100      [Sign the transfer terms]
A buyer asks for a price · OpenAI          500      [Send a price]  closes in 2 days

AFTER, buyer officer
Market
Capacity  [Azure PTU · West Europe ▾]
Arranged by the T&E desk. Your contact: <name>.   List rate $150.00 per PTU-month · Activity ›
  (posted instrument instead:)  Seller                Units  Ends        Price   Total per unit
                                Verified to sell      200    in 7 months $118.00 Sign the confidentiality agreement to see  [Buy]
  (request instrument instead:) [Ask for prices]
Your transfers      [Open]  History  Money

AFTER, owner without a grant
Market
<name> sells and <name> buys for Northwind.
Your transfers      [Open]  History  Money                              ⋯ Export
```

**How it works:**
- **One header button per role:**
  - Signing officer: "Sell capacity".
  - Buyer officer: "Buy" on a posted-offer row, or "Ask for prices" on a request-for-prices instrument.
  - Desk-arranged instruments get no button, only the named contact. An "Ask the desk" button would be a new write path, so it is left for later.
- **The instrument picker.** A select with names replaces the card grid. Bedrock is not listed, because it is not transferable.
- **Row buttons replace the "Next step" region.** Every row that needs the viewer carries its own button. The same items also appear on Home, which is the inbox; the row is the record.
- **Views.** Open · History · Money, with no counts.
  - The Requests and Documents tabs are absorbed. Requests become Open rows.
  - Documents appear in each transfer's "Proof and documents" fold and in History, including listings that ended.
  - The organisation's full library moves to Settings › Agreements › All signed documents. That covers declarations kept 8 years, desk baselines and acknowledgements.
  - Money is one table with a "Kind" column. It keeps the 23 Sep ledger lines and has no sub-tabs.
- **The NDA rule.**
  - Before accepting the NDA, a buyer sees the ask but not the total per unit, the provider billing or the range ceiling.
  - `listBrowse` redacts these on the server (Wave 0), not the page.
  - The seller's tier is a word in the sheet. A "Weak ownership check" chip appears only when the check is weak, because that means 25% collateral.
- **Buy is one sheet.** Its steps are: add a payment method if missing (the same form component as Settings), read and sign the NDA if missing, then confirm with the total. It never stacks a second sheet and never leaves the Market.
- **Owner access.** The owner reads "Only your buyer officers can open requests" instead of "does not exist". Read access is not widened; quotes stay sealed (`lib/queries/market/request.ts:44`).

```
Transfer sheet (seller)
Azure PTU · West Europe · 100 PTU-months                                   ×
[Buyer found]
On offer ─ Buyer found ─ Waiting for provider ─ Provider approved ─ Delivered ─ Paid to seller ─ Complete
$118.00 per PTU-month · transfer price
Nothing for you to do. The desk is asking Microsoft for written consent.
▸ Details   ▸ Proof and documents   ▸ Money   ▸ History           More ⋯
```

**The transfer sheet:**
- **Order.** Title, one chip, the 7-step line built from the current state, one number, then the next step or the one action with its money consequence shown in the confirm.
- **The progress line** includes "Waiting for provider", which is the longest wait.
- **"Paid to seller"** is used, not "Paid", because the buyer paid at consent.
- **The buyer's name** stays hidden until the provider approves (in Details).
- **More ⋯** holds "Withdraw…". After a match, its confirm says the seller pays the buyer's documented costs.
- **`market.evidence`** becomes the "Proof and documents" fold.
- **The document page** shows one line, "Unchanged: matches its fingerprint", with the hashes in a fold.

**Sell capacity** starts from the commitment page or row, so the instrument, region and units are already filled. It can also start from the Market header, with a commitment select on screen 1.

```
Screen 1 · How much, and at what price                      Screen 2 · Review and sign
Commitment  Azure OpenAI PTU · W. Europe (filled)           You are offering 100 PTU-months at $118.00
Units       [ 100 ] of 1,000                                You receive about $106.20 each after the fee (Not final)
Price       [ 118.00 ] per PTU-month                        1. Where this capacity came from
Allowed range $96.00 – $141.00 · based on list rate            full declaration text …          [Sign]
You receive about $106.20 each after the fee (Not final)    2. Transfer terms and finality
(OpenAI, Anthropic only) Probe receipt [Upload]                full schedule text …             [Sign]
A price outside the range refuses this listing;                                       [Submit for listing]
3 refusals in 30 days lead to a penalty.        [Continue]
```

**How Sell works:**
- **Continue runs every check on the server:** it creates the draft, runs the ownership check, computes the range, runs the price screen and the consent precheck. Refusals appear in place.
- **Low-price hold.** When the price falls in the hold band, the seller signs "Why the price is low" in place, and compliance reviews it (§4.6).
- **Screen 2 has two separate signatures**, in order. After Submit, the listing is either "On offer" or "In review" (manual review of the declaration).
- **Server change.** This moves the declaration after pricing, which changes the step order pinned by `completedSteps`/`requireDraft` and `tests/actions/market-seller`.
- **Counsel (C1).** If counsel wants the declaration before the price, the flow becomes 3 screens: What and where from → Price → Sign terms.

### 4.5 Settings: one page, 6 sections

```
AFTER /settings?section=agreements   (buyer officer)
← Back        Agreements
Company       Own-use pledge            v1   Needed before buying       [Read and sign]
People        Confidentiality agreement v1   Needed to see totals       [Read and sign]
Connections   Finality                  v1   Signed 26 Feb 2026 by <name>
Payments      Telemetry licence         v1   Signed 26 Feb 2026 by <name>
Agreements    ▸ All signed documents (declarations, schedules, baselines)
Security
```

**Rules for the page:**
- **Sections carry no ✓ or ● marks.** Setup progress lives on Home.
- **One form is open at a time.** Each save writes its own audit row.
- **Agreements are signed one text at a time**, read first and versioned, never with "sign all".
- **A confirm step comes first** when a change to residency, address or owners would re-open verification: "This re-opens verification and pauses your offers."

**The sections:**
- **Company › Verification** asks "What will your company do here? Read · Buy · Sell". The goals are derived from `gKyb` (T1 to buy, T2 to sell), and the tier codes and guards are unchanged. The field is labelled "Tier to apply for", and the bank question is "Bank account in your company's own name: Yes / No".
- **People.**
  - Invite defaults to **Viewer**.
  - "What each role can do" opens in a sheet, with permission codes folded "for auditors".
  - With F1, this is where "Can sign for the company" and "Can buy for the company" are granted. Each grant is audited.
- **Payments › Payout.**
  - The first account needs no second approver.
  - After that, only the owner can request a change, and the request carries the full new account.
  - Compliance's one control is "Approve and apply", shown as old → new (§4.6).
- **Governance rules go to staff Admin.** The operator and index rules now on `settings.roles` do not apply to customers.

### 4.6 Staff work lists

```
AFTER /desk  Today
Today
9 things need the desk. 1 is late.
Anadolu Enerji                Azure PTU   Ask if the provider can consent   1 day late    [Ask provider]
Northwind                     Azure PTU   Ready for a buyer                 due in 2 days [Match a buyer]
Pathfinder → Buyer 1          Azure PTU   Provider has not answered (3 days)              [Record answer]
Meridian → Buyer 1            Azure PTU   Payout on hold until 15:00 (first payout)
Northwind                     Anthropic   New seller lead · $210,000 likely unused        [Open deal]

AFTER /compliance  To do                                                          [Halt…]
7 things to decide. 1 is late.
Halt in force    Seller 4 Holdings · all listings    since 12 Sep
Halt in force    Nebius listings                     since 13 Sep
2 hours left     Low-price hold (0.55 × index)        Seller 4 Holdings
3 days late      Business check (Desk asked)          Buyer 1 Ltd
in 2 days        Name match (OFAC, EU · 100%)         Kızıltepe
                 Payout account change                Northwind
```

**Every list follows the same rules:**
- Late items come first, with the lateness written in the row.
- There are no filter chips under about 20 rows, no count strip and no bordered "halts" strip.
- Halts are the top rows.

**Desk (21 → 6): Today · Transfers · Deals · Providers · Rates · Reports.**
- **The transfer sheet.** A progress line, then one action per state: Check capacity → Ask the provider → Match a buyer → Send letter → Record answer → Record execution → Pay out → Complete the proof pack.
  - When a payout is blocked, the hold or break reason replaces the Pay out button.
  - Match shows ready buyers only, with a fold saying why the others are not ready, and it uses two numbers in place of the overlapping range drawing.
  - The consent letter goes to the named person preselected from the provider's register, or is refused if there is none.
  - The eligibility and concentration facts desk needs appear here, not as links into Compliance.
- **Absorbed into Transfers:** pipeline, matching, consents, new consent, consent detail, execution.
- **Deals.**
  - Leads (Sellers | Buyers) and a list of deals. The Kanban board goes.
  - The deal sheet steps are: Freeze baseline → Record recovery → Issue invoice.
  - The unused `IntroduceButton` becomes "Suggest for a listing".
- **Providers.**
  - The provider sheet opens on "People who can consent".
  - One "Log an update" menu replaces six open forms.
  - Each instrument rule is one line. `desk.instruments` is deleted; it duplicates `admin.instruments` with the same permission.
- **Rates.** List rates · Model prices · FX. "Add rate" is for desk_lead only, and history sits behind a switch.
- **Reports.**
  - The weekly review becomes one table of plain-named figures (Figure · This week · Last week) in three short groups, plus the weekly table with provider names. It loses the number boxes, the legend and the EDIT chips.
  - The 4 hand-entered figures get one "Update this week's numbers" sheet.
  - The unmeasurable metrics collapse into one fold.
  - The Reports views are: Weekly review · Reconciliation (open breaks only) · Renewals · Customer registers (problems only).

**Compliance (15 → 3): To do · Members · Records.**
- **To do** combines all 11 queues, soonest due first. A row opens an item sheet with one decision, and evidence sits in folds.
  - **Sign-up approval.** The application's values are shown read-only, with a "Change" fold. Only fields that changed are sent, so the audit field `source: application | approver_override` stays true. The steps are Check domain → Approve. Nothing was ever retyped.
  - **Low-price hold.** The sheet shows the seller-signed "Why the price is low", then Release or Reject.
    - Recording a statement on the seller's behalf needs an uploaded seller document.
    - A different person must then release the hold.
  - **Penalties.** The next legal step, plus an "Other measures" menu (observation, provisional, deranked, clawback can be out of order, `ladder.ts:19`), with the "public" flag kept.
  - **Two-person checks** (payout, penalty lift, halt restore, index override) become maker–checker:
    - The requester's "Request…" carries the full change.
    - The second person's one button, "Approve and apply", executes exactly that payload. It is refused if the approver is the requester or a revenue owner, and it is checked before approving.
    - It writes two audit rows.
- **Members.** One table plus a member file (Summary · Checks · Payouts · History). It absorbs Business-check detail, re-verification, payout accounts and card-cap use.
- **Records.** The examiner log, read-only, with CSV per view: Screening runs · Decisions · Penalties and appeals · Halts · Limits · Rule changes. Zeros are shown. "Record a rule change" is the only action.
- **Access (F6).**
  - desk and desk_lead lose the area. The server still enforces the buyer concentration cap (`lib/actions/transfers/core/match.ts:238`), and desk stops seeing sanctions hits.
  - ops_admin keeps its secret-reads halt through the header "Halt…" (`registry.ts:55`).

**Regulator (1 page).**
- The page has no menu. The header reads "Read-only. Nothing here changes anything.", followed by one summary sentence.
- Five tabs:
  - Activity.
  - Transfers: counts for every state and every exit (refused, expired, refunded, withdrawn).
  - Participants: by name, including the operator and index administrator rows, which show the barrier exists.
  - Index.
  - Halts.
- Each table has at most 6 columns and 10 rows, plus "Show all". Zeros are shown.
- CSV is a read-only GET. It needs an ownership grant for `app/api/regulator/**`.

```
AFTER /admin  Health                                        [Run a job ▾]
3 things are wrong
Messages queued, not sent            50         [Open outbox]
Trading-prohibition records stale    13         [Open people]
Audit chains verifying               0 of 30    [Open audit]
All 27 jobs ran on time · 13 Sep 09:00

AFTER /index  Today   (Index administration is a separate entity — said once, here)
3 need a decision
Proof pack · Vertex GSU · us-central1      complete · 288 hours to close   [Accept and print]  Return…
Outlier hold · OpenAI · US-East            outside the band                [Decide]  (oversight only)
Series with no fallback · Azure PTU W. Europe                              [Name a fallback]
```

**Admin (11 → 4).**
- **Health** reads the last `audit_verify` job result. It does not recompute every chain on each load.
- **Organisations** is one table with an Organisations | People switch.
  - The organisation sheet holds "Suspend…" or "Restore…" with a confirm.
  - "Impersonate" sits in each person's row menu.
  - The red button on every row goes.
- **Rules.** Instrument rules and feature flags. "Change…" explains that the old rule is closed off and a new one starts. Developer notes go.
- **Audit.** Chain check · barrier-crossing attempts · impersonations. Zeros are shown.
- **Clock** (`/admin/clock`) and **Mock adapters** (`/admin/mocks`) keep their own admin pages. There is no Switch user: the demo switch was removed on 25 Sep 2026 (founder answer 3); the walkthrough signs in as each seat.

**Index (14 → 5): Today · Series · Inputs · Rules · Governance.**
- The barrier is untouched.
- The index value computes when the page opens, and "Publish" / "Accept and print" stays the administrator's decision.
- The pack hash and slice UUID go in a fold.
- The publication page's title becomes the plain series name.
- Methodology keys and values stop overlapping.
- Governance becomes one page of folds, each with a one-line status.

```
Provider › Requests › request sheet
Azure PTU · West Europe · 100 PTU-months                                  ×
Waiting for your answer · sent 2 days ago · transfer by 11 Feb 2027
Seller verified to sell · Buyer: Buyer 1 Ltd, tenant <id>
Constraints: model family, West Europe, standard data · Delivery: on execution
Consent letter (full text)                 Transfer terms (full text)
T&E arranges this transfer and is never a party to it.
[Consent]   Refuse in writing…                                  ▸ History
```

**Provider (6 → 3): Requests · Briefing · Your record.**
- **Before Consent,** the request sheet shows the letter, the schedule, units, instrument, constraints, the buyer's tenant and the delivery window. Today `hasLetter` and `hasSchedule` are read but never drawn.
- **After consent,** the same sheet offers "Record execution" (the three operations and the buyer's account).
- **Briefing** appears only when the anonymity rule is met.

---

## 5. Top flows, before and after

| Flow (role) | Before | After |
|---|---|---|
| Sell capacity (signing officer) | Ticket + 8 wizard screens, about 25 interactions; 9 facts and 4 boxes before the units field | From the commitment, 2 screens, about 10 interactions (12 with a probe receipt); checks run on Continue |
| Enter a commitment (finops) | 84 inputs; Save at 2,487 px; Order Form last | F5: Order Form + 6 fields, Save on screen; other terms "Not entered yet" |
| Verify terms (second person) | Inbox → detail → Verify page → scroll → Confirm | Home row → commitment in verify mode → Confirm after all 15 terms |
| First purchase, posted offer (buyer) | Card + row + Lift, plus separate pages for payment method (6) and NDA (3); leaves the Market twice | Pick + Buy, then payment method, NDA and confirm inside one sheet; never leaves |
| Accept a price (buyer) | Tab + view chip + row + accept (4) | Row button + confirm (2) |
| Send a price (seller) | Board switch + row + jump to ticket + submit (4) | Row button + price + Send (2 clicks) |
| Sign transfer terms (signing officer) | Documents tab + Sign, if you know to look | Row or Home button + Sign (2) |
| New company, ready to trade | 5 onboarding pages; NDA and payment method discovered at the order ticket; 7 places | Home rows, one button each, each naming who does it |
| Invite a colleague (owner) | About 8 via ⌘K; defaults to Owner | Settings → People → Invite → email → Send (5); defaults to Viewer |
| Connect a billing source | 4 with a page load; importer picked by internal name | 3 in one sheet; pick the provider |
| Pay out (desk) | 4 clicks + 1,600 px scroll; offered during a hold | Today → Pay out (2); the hold reason replaces the button |
| Match a buyer (desk) | 3 + a hidden sideways scroll to a 7th column | Today → Match a buyer → Match (3), ready buyers only |
| Approve a sign-up (compliance) | Find the card on a long page, 7 optional override fields | Row → Check domain → Approve (3) |
| Approve a payout change | Customer requests cannot be applied; compliance types the account | Owner requests with the account; compliance Approve and apply (2) |
| Consent to a transfer (provider) | Scroll to a bottom button; letter never shown | Open request → read letter and terms → Consent (2) |
| Find the next thing to do (anyone) | Bell or ⌘K + a page + a scan (2–3) | 0: the landing page is the list |

---

## 6. Language

Codes stay unchanged in data attributes, CSV, exports and the audit log. English and Turkish change together, and the Turkish needs a native review.

| Internal | Plain (customer screens) |
|---|---|
| lift | Buy |
| list, new listing | Sell capacity |
| RFQ, request quotes | Ask for prices |
| quote (verb) | Send a price |
| slice | transfer (never "part") |
| listing | offer |
| slice schedule | transfer terms |
| corridor | allowed price range |
| all-in | total per unit |
| desk-brokered | arranged by the T&E desk |
| obtainable, per transaction | the provider approves each transfer |
| class refused in writing | not transferable |
| attestation (seller ownership only) | ownership check |
| distress attestation | why the price is low (signed) |
| evidence pack | proof of transfer |
| listed · matched · consent_requested · consented · executed · settled · printed | On offer · Buyer found · Waiting for provider · Provider approved · Delivered · Paid to seller · Complete |
| KYB T0–T2 | Verification: Read · Buy · Sell (T3 keeps its code; no guard reads it) |
| mirror-intermediation acknowledgement | own-use pledge (C3) |
| stranded, stranding | likely unused |
| unbacktested | early estimate (full statement in the popover) (F4) |
| `[FOUNDER INPUT]`, customer screens | Not final (F4; amend ADR-0003) |
| tranche, lock date | ends, last day to act |
| Azure 1 Feb cliff | Azure reservation exchange closes 1 Feb 2027 |
| dTok | per million tokens |
| lease screen | accounting check |
| blast radius | upcoming list-price changes |
| umbrella, leaves | contains N commitments |
| ingest runs | updates |
| seat | role, or person |
| amber hold | low-price hold |
| sanction ladder | penalties |
| TM alert | unusual activity |
| tuning log | rule changes |
| consent authority | person who can consent |
| Command palette | Search |
| Assessment | Assessment (few trades) |
| +0.6244/u | $0.6244 per unit |
| Roadmap / Market / Provider five, Weekly four | Getting to the filing · Transfers · Provider consent · Last four weeks |

**The copy gate rejects these, so never propose them:**
- "your credits", "resale", "exchange" as a common noun, "guaranteed", "provision" (outside "provisioned throughput")
- "savings", "benchmark" (outside index messages), "marketplace", "surplus", "excess capacity"
- "fair price" (it implies T&E judges price)
- "sold by T&E" (it implies T&E is a principal)

**Copy changes, in order:**
1. **Remove build notes:** "in this build", "mock Stripe Connect", "feature flag that is off", "hooks only", "in this wave", "not wired into any auth path yet", "read as app_regulator".
2. **Refusal boxes.** The `REF · CODE` / `RULE …` boxes (43) become one sentence naming who can act, plus "Back". The code moves into a Details fold.
3. **No page intros** (F4). 262 strings break the 15-word rule today.
4. **No number-box notes** that repeat their label.
5. **Constant columns become one sentence**, computed at render time. Per-person control facts, such as "channel established independently", stay in the sheet.
6. **Role names are words** ("Owner"), never monospace codes.
7. **Chips and tabs** use sentence case in the normal font: no OFFERS, OPEN, EDIT or LEGEND.
8. **Retire "seat"** (48 customer uses).

---

## 7. Templates and components

**Before building any template,** search the 21st.dev catalog (Builder plan: search, pull and install freely; no 21st AI generation). Say so explicitly when a template is hand-written because nothing in the catalog fits.

| Template | Used by | Built from (existing) |
|---|---|---|
| T1 Work list | Home, Desk Today, Compliance To do, Index Today, Admin Health, Provider Requests | `<Inbox>`; the inbox builder; `lib/queries/staff/work-queue.ts` (phase Q) |
| T2 Table page | Commitments, Spend, Market lists, Transfers, Deals, Members, Records, Organisations, Series | `DataTable`: ≤ 5 columns, row opens the record, ⋯ export |
| T3 Record sheet | Transfer, Request, Buy, Deal, Provider, Item, Member, Org, Pack | `RouteSheet`, one chip, one number, one action, `<details>` folds. A progress line only on Transfer and Request |
| T4 Flow | Sell (2 screens), commitment form, Verify mode | `Stepper` (Sell); sticky-Save form (commitment) |
| T5 Settings | `/settings` | Section list + one open form |
| T6 Card | Sign-in pages, front door, series, document | Centred card |

**Cut or limit** (current uses in `app/` and `components/`):

| Component | Now | Target |
|---|---|---|
| `StatTile` / `StatStrip` | 369 / 38 | ≤ 5 in total |
| `StackedBars` | 18 | The charts listed in rule 8 only |
| `AreaChart` | 10 | The charts listed in rule 8 only |
| Timeline chart | 1 | Goes |
| `Panel` / `Section` per block | 179 / 153 | Folds inside records; panels only for T1/T2 regions |
| `Kanban` | in use | Goes |
| "read-only for your seat" panels | in use | Go |
| Date line under tables | in use | Goes |
| `SeatNote` | 14 | Goes; the control is simply not drawn |
| `Refusal` | 43 | One sentence plus a fold |
| Provenance line under figures | in use | Moves to the figure's popover button |

**Keep as they are:**
- The coloured state chips (313 call sites, ADR-0010; "looks great"), one per row.
- `ConfirmSubmit`, `Figure` / `Money` / `Rate` (quiet), `EmptyState` (one sentence, one action), `BottomBar`, and the command palette, renamed "Search".

---

## 8. What must never be lost, and where it lands

| Must keep | Lands in |
|---|---|
| Provider's written, per-transfer consent from a named person on the register (A2) | Desk transfer sheet: named person preselected, refused if none. Provider sheet: "People who can consent" |
| The provider reads the letter and schedule before consenting | Provider request sheet: letter, schedule, units, instrument, constraints, buyer tenant and delivery window, shown above Consent |
| Source-of-inventory declaration: signed, binding, kept 8 years, even for rejected or withdrawn listings | Sell screen 2, signature 1. Settings › Agreements › All signed documents. Market › History |
| Transfer terms signature; finality acknowledgement before listing | Sell screen 2, signature 2. Settings › Agreements, and a Home row as the gate |
| Own-use pledge, NDA, telemetry and imbalance terms: read, then sign, one text at a time, versioned | Settings › Agreements, one sheet per text, never "sign all". NDA also as a step inside Buy |
| Provider billing visible only to buyers who accepted the NDA | `listBrowse` redacts billing, total and range ceiling on the server (Wave 0). Buy shows "Sign the confidentiality agreement to see the total" |
| Settled-price signature; withdraw-after-match cost; owner can withdraw | Transfer sheet: one action, with the money consequence in the confirm. More ⋯ Withdraw… |
| Future-dated delivery always refused | The server refusal stays. The UI shows a read-only line (C2) |
| ≥ 120 days left; no promotional, trial or grant credits; refused classes; empty range; price screen (3 red in 30 days → penalty); low-price hold | Sell screen 1: checks run on Continue and are refused in place, with a warning before Continue. The seller signs "Why the price is low" in place. The Compliance sheet shows that signed document before Release |
| Verification: T1 to buy, T2 to list; re-verification on residency, address or owner change; young-company cap | Settings › Company › Verification: goals from `gKyb`, codes kept, confirm-before-save |
| Payout: first account without a second approver; later changes by two people, bound to the account requested; 24 h first-settlement hold; ≤ 28 days; a reconciliation break blocks payout | Settings › Payments (owner). Compliance "Approve and apply" (old → new, single use). Desk: the hold or break reason replaces Pay out |
| Two-person checks: two different people, revenue owner excluded, two audit rows, one approval used once | Maker–checker: the request carries the payload, "Approve and apply" executes it. `requireFourEyes` checks `executed_at` (Wave 0) |
| Sign-up approval records whether the approver changed the application | Read-only values plus a "Change" fold; only changed fields are sent |
| Verifier must differ from the person who entered; the 15 verified terms are read in full | Verify mode on the commitment page: all terms inline, Confirm after them, never offered to the person who entered them |
| Unverified records internal only; accounting verdicts DRAFT until reviewed; only reviewed rows exported | Accounting fold; `?view=accounting` for finance; Reports schedule of reviewed rows only |
| Penalty measures, including out-of-order ones and the public flag | Compliance item sheet: next step plus "Other measures" |
| Every action writes an audit record; refusals recorded; hash-chained; CSV | Unchanged on the server. Settings › Security › Activity. Admin › Audit. Compliance › Records |
| Examiner evidence: screening runs, decisions, rule changes, penalties, halts, cap values, zeros | Compliance › Records and Regulator, both exempt from zero-hiding and the number-box budget |
| Regulator sees participants by name, every transfer state and exit, operator and administrator rows; no forms | `/regulator` tabs with "Show all"; CSV as a read-only GET |
| Kill switches, including ops_admin's secret-reads halt | "Halt…" in the staff header for every `halt.*` holder |
| Figure provenance; "Not enough history" never shown as $0; per-currency totals never summed; TRY with a USD reference; estimates marked; unsettled rates marked | A popover button on every figure. "early estimate" and "Not final" as visible words |
| Withheld values (≥ 5 sellers, none over 30%); amber only for transacted prices; the reference never called "last price" | Market activity sheet; the Buy sheet's list rate and basis |
| Information barrier; published headlines only; no party names or individual prices; history licensed | Index area unchanged. Front door and series keep "Assessment", "never a single print" and "history is licensed" |
| Custody: T&E never holds credits, keys or funds; no key is pasted; write-capable keys refused | Front-door hero line; one hint in the Connect and Add-account sheets |
| "Never a party" (venue, not counterparty); the legal line | Front-door hero line; `auth.shared.legalLine` on every sign-in card |
| Buyer name hidden until provider approval; seller never named on a row | Transfer sheet Details; the Offers table shows the tier word, plus the weak-check chip only when weak |
| Applicants never learn a screening result | `/waitlist` shows "Under review" (Wave 0) |
| Two-step sign-in obligation for tenant admins (PRD §2.9) | Debt-register launch blocker; one truthful line in Settings › Security |
| The printed report | `/r/[id]` untouched |
| Links keep working | Every retired URL answers 308, with `lib/routes.ts`, `shell-data.ts` and `e2e/routes.ts` updated together |

---

## 9. Roadmap

**Effort:** S is about 1 day, M 2–4 days, L 1–2 weeks. These include rewriting tests to the new layout: 592 end-to-end, 47 accessibility, and about 40 minutes per full gate run.

**Replacing the build plan.** After the founder answers, a v4.3 section replaces the build plan's phases R, S, C (Setup chip), Q and the remaining copy work of T.

| Wave | What | Effort | Needs | What the founder sees |
|---|---|---|---|---|
| **0 Truth and safety** | See the list below | M–L | none | One line of report; no stop |
| **1 Quiet pass** | Subtraction only: zero and filler boxes; number-box strips on list pages; charts under 6 observations; codes → words; uppercase mono chips; date lines; constant columns; refusal boxes → sentences; provenance lines → popover; build notes; page intros; glossary (English and Turkish) | M | F4 | Shown together with Wave 2 |
| **2 The customer's day one** | One customer menu (Sources stays reachable from Home rows and Search until Wave 4); breadcrumb out; Home list with setup rows; Market by role; row buttons; Buy sheet; transfer sheet; Sell in 2 screens (or 3); owner authority grants | L | F1, F2, F3, C1 | **Stop 1:** Home and Market as owner, signing officer and buyer officer. One instrument is flipped to posted for the stop, because none is seeded posted |
| **3 Register** | Commitments; commitment page with verify mode; the commitment form; Spend; Reports; 10 register URLs redirected (timeline, position, stranding, consumption, price, lease, attribution, alerts, digest, verify) | L | F2, F5 | **Stop 2:** Commitments as owner and as finance; the new form |
| **4 Settings and front door** | `/settings` with 6 sections; settings, onboarding, `register/sources` (×3) and `register/audit` URLs redirected; front door on one screen; sign-in cards; `/mfa` out plus its debt row | L | F2 | **Stop 3:** front door; Settings › Agreements |
| **5 Staff work lists** | Desk Today plus transfer sheet (first); Compliance To do plus item sheets and maker–checker; Index Today; Admin Health; Provider Requests plus request sheet; the Halt… header | L | F6 | **Stop 4:** Desk Today, then each list |
| **6 Staff merges** | Desk Deals, Providers, Rates, Reports; Compliance Members, Records; Regulator tabs; Admin Organisations, Rules, Audit; Index Series, Inputs, Rules, Governance | M–L | F6 | **Stop 5:** 68 staff pages have become 23 |
| **7 Hold the line** | §10 budgets as automated checks; banned-word list; menu check; sweep as the acting roles | S | none | Numbers that cannot grow back |

**Wave 0 list.**

*Control gaps:*
- **Payout.** One subject format and one stored payload. The account applied must equal the account requested. Only the owner can start a change. Refuse an approval already executed. Check the revenue-owner rule before approving.
- **NDA.** Redact billing, total and range ceiling in `listBrowse` for readers who have not accepted.
- **Waitlist.** Show "Under review", not the screening result or the list names.
- **Provider consent.** Render the letter and schedule.

*Truth fixes:*
- **Weekly review:** the fill-rate formula, and the runtime error behind "1 Issue". Add console-error capture to the sweep.
- **Audit chains:** find out why 0 of 30 verify (seed or checker).
- **Transfer and provider progress lines:** build the transfer line from the current state; stop "matched matched".
- **Owner requests:** the dead end becomes a sentence.
- **Wrong values on screen:** "Documents · 0"; the raw `{}`; the `handoffNotice` key (`desk/deals/[id]/page.tsx:72`); the "Blue" caption; "$260,000 … unknown · unknown".
- **Desk transfer actions:** no Pay out during a hold; matched transfers must not link to Execution; the off-screen Match form.
- **Forms and defaults:** the verification-form labels; invite defaulting to Owner.
- **Labels:** the sessions date line; unlabelled "288" / "0 days"; the two halt-scope texts; methodology keys overlapping values; "Add nc"; grey empty boxes.
- **Bell:** label it "Waiting for you" (it counts the whole inbox).

---

## 10. Numbers to hold the line

**Per template.** Measured by the sweep inside `<main>`, at 1440×810, light, English, as the role that acts. Legal texts being read for signature are exempt from word budgets.

| Template | Controls on first screen | Filled buttons | Chips | Number boxes / charts | Prose words on first screen | Columns | Fold |
|---|---|---|---|---|---|---|---|
| T1 Work list (landings now: median 16.5, max 42) | ≤ 1 per row + 2 | ≤ 1 per row, ≤ 1 in header | ≤ 1 per row | 0 / 0 | ≤ 25 (the headline) | – | List starts in the first 200 px |
| T2 Table page (now up to 134 controls, 216 chips) | ≤ 6 + 1 per row, ≤ 10 rows | ≤ 1 | ≤ 1 per row | 0 / ≤ 1 (Commitments) | ≤ 20 | ≤ 5 (cap 6) | Main action on the first screen; no sideways scroll |
| T3 Record sheet | ≤ 8 before the first fold | exactly 1, or a reason | 1 | ≤ 3 figures | ≤ 60 before the action | – | Status, next step, number and action in the first screen |
| T4 Flow (now: 89 controls, 2,738 px) | ≤ 12 per screen | 1, always visible | 0 | 0 | ≤ 60 per screen | – | 2 screens (3 with counsel) |
| T5 Settings | ≤ 12, one form open | ≤ 1 | ≤ 1 per row | 0 | ≤ 40 | ≤ 4 | 6 sections |
| T6 Card (now: max 10 controls, 226 words) | ≤ 5 | 1 | 0 | 0 | ≤ 30 (front door ≤ 60) | – | Fits 810 px |

**Whole app, now → target:**

| Measure | Now | Target |
|---|---|---|
| Pages | 115 | 43 |
| Menu entries / headings | 66 / 17 | 32 / 0 |
| Controls on first screens | 994 | ≤ 500 |
| Words on first screens | 17,280 | ≤ 6,500 |
| Chips | 1,273 | ≤ 400 |
| Number boxes (in code) | 369 | ≤ 5 |
| Visible snake_case, UUIDs, hashes | many | 0 (allowlist in rule 7) |
| Zero-count boxes | 19 in Compliance alone | 0 (examiner pages exempt) |
| Uppercase monospace chips | many | 0 |
| Customer strings with a sentence over 15 words | 262 | 0 |
| Main action below the first screen | common | 0 pages |

**How to measure:**
- **Extend `scratchpad/sweep-shots.ts`** with these fields: `template` (a data attribute on the page root), `primaryPerRegion`, `statTiles`, `zeroTiles`, `charts`, `codeTokens` (snake_case, UUID and hex patterns minus the rule 7 allowlist), `monoChips`, `proseWordsAboveFold` and console errors.
- **Re-sweep as the acting roles.** Signing officer, buyer officer and head of compliance each need their own run, and the Compliance Business-check list page needs its own capture. The Market needs a measure of its internal scroll.
- **Turn the budgets into checks.** Add a budget test next to the fold check in `e2e/journeys/viewport.spec.ts`. Add the banned words to the copy linter. Add a menu test: ≤ 5 customer entries, ≤ 6 staff entries, no headings.
- **Report at every founder stop:**
  - the before/after numbers for that area
  - the 3-second test (at least 2 of 3 new readers name the job and the button)
  - the §8 checklist, all green
  - three checks the founder can make by eye:
    - I land on one list.
    - One filled button per region, and no intro.
    - Words, not codes, and nothing zero or empty is drawn.

---

## Appendix: what changed from the draft after review

- **Counts corrected.**
  - 66 menu entries under 17 headings, not "about 75 under about 20".
  - Pages after: 43, not 46; menus after: 32, including Settings.
  - `StackedBars` 18, `AreaChart` 10, `Panel` 179.
  - The staff column is relabelled to include index, provider and regulator.
  - `/r/[id]` and `register/price` are now placed.
  - The bell mismatch is treated as a labelling problem.
- **New control gaps in Wave 0.** The NDA derivation, the two payout request paths that never meet, reusable approvals, the tipping-off text, and the unshown consent letter.
- **Legal steps restored.**
  - Verify shows all 15 terms inline.
  - The sign-up approval keeps its override flag.
  - The low-price statement is signed by the seller.
  - Penalties keep their "Other measures" and public flag.
  - The Regulator keeps names and every state.
  - The documents library has a home.
  - ops_admin's halt survives.
  - Two-step sign-in is recorded as a launch blocker.
- **Copy fixed** to pass the gate and the legal line: "own-use pledge", "allowed price range", "arranged by the T&E desk", "Azure reservation exchange", "Paid to seller", the existing `legalLine`, "Not final" instead of "Estimate".
- **Rules fixed.**
  - Zeros that are facts stay.
  - Charts count observations, not non-zero points.
  - Detail sits behind real popover buttons, not tooltips.
  - Codes have an allowlist.
  - Constant columns are computed at render time.
  - The mobile bar is capped at 5.
  - No dots as state.
  - Buy runs as one sheet with steps.
- **Bolder cuts taken.**
  - No boxes, charts or counts above work lists.
  - No page intros.
  - Customer menu of 5, with Sources moved to Settings and setup as Home rows.
  - Register at 7 pages, with Verify as a mode.
  - The 7-field commitment save (F5).
  - Sell in 2 screens, started from the commitment.
  - Row buttons instead of a "Next step" region.
  - No card grid, no "About this market" drawer, no resizable panels.
  - Progress lines only on Transfer and Request.
  - Owner authority grants (F1).
  - Decisions cut from 12 to 6, with counsel items listed separately.
- **Cuts kept as they were:** `desk.instruments` deleted, Kanban removed, Money view kept with its ledger lines.
- **Cuts not taken.** Removing the Money view, because it would reverse the 23 Sep ledger work for no gain. Merging Rates into Providers, because Rates is desk_lead's own maintenance job.
