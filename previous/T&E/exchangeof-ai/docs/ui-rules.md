# UI rules

**Exchange of AI · 19 September 2026 · founder-authored**

These rules govern how every page in `app/` is laid out and worded. Where they conflict
with older presentation guidance (`docs/design/panel/**`, `docs/build/briefs/WAVE-UI.md`,
the orientation build spec §6.3 "what each dashboard keeps"), these rules win. They do not
override any data, money, clock, i18n, routing or permission rule in `CLAUDE.md`.

The problem they exist to solve: the product was correct and unreadable. Every page showed
everything it knew. A new person could not tell what mattered.

---

## 1 · Numbers and states — already in force

Figure density and gloss-first state chips are `CLAUDE.md` rules 1 and 10 and
`docs/adr/0005-provenance-density.md`. Not restated here. `[FOUNDER INPUT]` stays inline at
every density (ADR-0003).

**No glyph beside a number (24 Sep 2026, ADR-0005 amendment).** The number is the
provenance control: hover (after 300ms), focus or tap opens the popover. A table cell is
its value and nothing else.

## 2 · Page budget

**The budget is per template, and it is measured (Wave 7, 26 Sep 2026; plan §10, w7-hold-line.md §10).**
`e2e/budgets.ts` holds the numbers — every page and sheet with its template, the seats that act on it and its
budget — and `e2e/journeys/budgets.spec.ts` is the judge: it signs in as each acting seat, in EN and TR, at
1440×810 and 390×760, and fails on any page over its budget. The static half is
`tests/perimeter/{page-census,menu-budget,boxes-and-charts,house-style,sheets-swept,retired-only-grows}.test.ts`.
A new page or sheet gets its row first.

| | T1 work list | T2 table | T3 record | T4 flow | T5 settings | T6 card | document | examiner |
|---|---|---|---|---|---|---|---|---|
| Controls, first screen | 1 per row (2 on an alert row) + 2 | ≤ 6 + 1 per row, ≤ 10 rows | ≤ 8 before the first fold | ≤ 12 | ≤ 6 + 1 per row; one form ≤ 12 | ≤ 5 | ≤ 5 before the body | – |
| Filled buttons | ≤ 1 | ≤ 1 | exactly 1, or a next-step sentence | exactly 1, in view | ≤ 1 | exactly 1 | ≤ 1 | ≤ 1 |
| Chips | ≤ 1 per row | ≤ 1 per row | ≤ 1 | 0 | ≤ 1 per row | 0 | 0 | ≤ 1 per row |
| Number boxes / charts | 0 / 0 | 0 / ≤ 1 on a rule-8 page | 0 / ≤ 1 on a rule-8 page | 0 / 0 | 0 / 0 | 0 / ≤ 1 on a series | 0 / 0 | zeros kept / 0 |
| Prose words (EN) | ≤ 25 | ≤ 20 | ≤ 60 before the action | ≤ 60 | ≤ 40 | ≤ 30 (front door ≤ 60) | exempt | ≤ 25 |
| Columns | – | ≤ 5 | – | – | ≤ 4 | ≤ 3 | – | ≤ 6 |
| Fold | the list within 200 px | the action | the action | the one button, in view | the action | fits | the title | the title |

On every template: no sideways scroll, one sheet at a time, no breadcrumb, no uppercase, no text under 12 px, no
empty table, no code on screen outside a fold (examiner and document aside), no banned word (§7). Number boxes are
at most five in the whole code base, examiner pages included; charts are drawn only on the rule-8 places
(Commitments, a commitment, `/series/[id]`, the Market activity sheet and the index series page). The pages are 46:
the plan's 42 plus four named additions (`/mfa`, `/account/security`, `/account/confirm`, `/index/series/[id]`),
with two forwarders and Test tools outside the count (BUILD-SPEC-W3-7 V25). The whole-app totals — controls, words
and chips on first screens — are held at the lower of the plan's target and what W7 measured plus 5 %, and a ceiling
is never raised without a founder line.

Each page answers one question, and its title says it. Register overview: how much am I
about to lose, by when, and what do I do next.

**No page intros (Wave 1 quiet pass, 24 Sep 2026; founder decisions F1–F6).** A page opens
on its title and its work. Three pages keep an intro — the front door (`/`), `/method` and
`/series` — and a page may carry one instruction, or one rule a reader must see (§8 of the
simplification plan), of fifteen words at most per sentence. Nothing else passes a `lede`.
The allowlist, each row with its reason, is `ALLOW` in `tests/perimeter/quiet-pass.test.ts`
(ratcheted at Wave 7 to its row count then, `ALLOW_AT_W7` = 14; it only falls), and that test
fails on any other intro. A region with nothing in it is not drawn.

### The fold — founder decision, 21 September 2026

The rule stated on 20 September was **"no page needs scrolling, sideways or downwards"**, and
it was never measured. It has been now, over all 126 localised routes, in both languages, at
1440×810 and 390×760 — `e2e/journeys/viewport.spec.ts`:

| | measured |
|---|---|
| routes that scroll **sideways** | **0** — the `min-w-0` fix on `SidebarInset` holds product-wide |
| routes that scroll **down**, at 1440×810 | **93 of 126**, identical in EN and TR |
| Turkish penalty | none that matters: 0 routes fit in EN and fail in TR; worst delta +37px on a real page |
| `/register`, the approved exemplar | 841px — over by **31px** |
| worst | `/admin/mocks` 13,933px · `/method` 5,871px · `/register/commitments/[id]/edit` 2,740px |

Cutting every table from ten rows to four frees ~240px and rescues **20 of the 84**
operational pages. It cannot rescue the rest: a fifteen-field form is 2,700px and no trim
reaches it. So the literal rule is not reachable by trimming, and pretending otherwise is how
it stays broken.

**The rule is therefore about the FOLD, not the document.** What the founder was protecting is
that *a reader cannot guess there is something below that they must do*. So:

> **Everything the page is FOR must be in the first screen: the answer it exists to give, and
> the action it exists to offer.** Detail, history and evidence may continue below the fold.
> Nothing a reader must ACT on, and no figure the page is named after, may start below it.

Sideways scrolling stays absolutely forbidden — a reader genuinely cannot discover it, and it
costs nothing to prevent (`min-w-0`, and `DataTable`'s own bordered overflow region for a wide
table).

**Long forms become wizards.** `/register/commitments/new` (2,487px), its edit twin (2,740px)
and `/index/intake` (2,429px) adopt `components/app/stepper.tsx` — the component the listing
wizard already uses — so one field-group is in view at a time and Continue is always on screen.
A form is the one surface where "scroll to find the submit button" is a real failure.

*Amended 22 Sep 2026 (plan v4.1 §0.3).* **A form with one atomic save is not a wizard.** It
keeps its action on screen with a **sticky Save footer** and a **section jump-nav** instead.
`Stepper` needs a server write per step (`stepper.tsx:1-3`), and a form whose schema is one
object and whose every save is one revision — the commitment terms form
(`CommitmentTermsSchema`, `lib/actions/register/commitment-core.ts`; each save re-opens verification) — has
no honest intermediate step to write. The rule's point stands either way: the action is never
below the fold.

`e2e/journeys/viewport.spec.ts` reports the numbers; it asserts the fold.

## 3 · Tables

- No internal identifiers in a visible column: no bucket ids, no hashes, no UUIDs, no
  snake_case. They stay in `data-*` attributes, the row's detail page and every export.
- A value that is identical on every row is not a column. Say it once above the table
  (for example "All fired 14 Sep, 09:00 UTC").
- Dates are relative first ("in 16 days"), absolute in `title` and on the detail page.
  Relative strings are computed from `lib/clock.ts`, never from `Date.now()`.
- Severity and state are shown by a chip with a gloss, not by a word in mono.
- A cell is its value and nothing else — no quality glyph; per-row provenance rides in the
  cell's `title` and on the row's detail surface. A count that is zero is not drawn where
  its absence already says "none" (the instrument cards).

## 4 · Navigation

**Customer navigation (24 Sep 2026, F2).** A customer seat sees one menu, `lib/nav/customer.ts`: Home ·
Commitments · Market · Spend · Reports, filtered by role (`CUSTOMER_MENU_BY_ROLE`), at most 5 entries, no
headings, no Area switch, no Register/Market split. *Round 3 · Stage 2 (9 Oct 2026, ADR-0016): Prices joined every
menu and Reports left it, so an owner of a Team or Departments account reads Home · Commitments · Market · Prices · Spend,
and of a personal account or a one-person company Home · Market · Prices · Spend; other roles see their part of that row
(`MENU_BY_EXPERIENCE`, `lib/nav/customer.ts`; `experienceOf`, `lib/ui/audience.ts`).* There is no breadcrumb for anyone; a detail page gets the
header back link to its menu entry (`customerBack`) or, for staff, its rail parent (`parentOf`). The header
holds the back link, the bell ("Waiting for you") and Search; the theme toggle lives in the account menu for
signed-in people. The mobile bottom bar is the customer menu (≤ 5), drawn only on a page one of its entries owns (D1,
below). Pages that left the menu stay reachable by Search, links and Home rows. Every row button on Home, the bell and the Market comes from
`lib/queries/work-actions.ts`; the bell count equals Home's count (`waitingCount`).

**Vocabulary for one-person and personal accounts (25 Sep 2026).** A page that a personal account or a
one-person company can open never names a role or an officer; a who-does-this sentence names people or says
"you"; a personal account never reads "company" or "organisation". Variants resolve through `lib/ui/audience.ts`
`variant()`. Held by `tests/unit/messages/no-officer-words.test.ts` over the customer catalogues (the roles
matrix, `settings.roles.*`, is no longer an exception). Round 3 · Stage 2 (9 Oct 2026): the two roles that carried the
word read **Seller** (`signing_officer`: sells for the company, puts capacity on offer, sends prices, signs transfer
terms) and **Buyer** (`buyer_officer`: buys for the company, asks for prices, accepts them, presses Buy) — TR Satıcı /
Alıcı; slugs unchanged. The owner's grants read "Can sell for the company" and "Can buy for the company". The
applicant's page is titled "Your request" (TR "Başvurunuz"), never "Waitlist". The test scans every namespace except
the staff-only ones (`desk`, `compliance`, `dev`), with two named exemptions for the staff halt-holders' titles.

**Register and Settings after batch 1 (26 Sep 2026, B1-R).** The Register is four places — Home, Commitments,
Spend, Reports — and ⌘K adds three states: the accounting checks (a view of Commitments), the spending rules (a
sheet of Spend) and the six Settings sections, each for the seats that read it (`lib/nav/register.ts`). Ten
register pages retired into those places (w3-register.md §3.2) and every settings, onboarding and setup page into
one Settings page (`/settings?section=`, w4-settings-front.md §2.2); each old path answers 308 through
`RETIRED` (lib/routes.ts), downloads included (the two register CSVs beside Commitments, the audit chain's under
Settings). Settings is reached from the account menu, is lit by no menu entry, and its section list is the way
between sections.

**The staff menus after Wave 5 (26 Sep 2026, the W5 closing gate; w5-staff-lists.md §2.2, §3.1).** Every staff,
index and provider area is ONE un-headed rail of at most six entries a seat can open, each with its own lucide icon
that no other entry in that rail repeats (BUILD-SPEC-W3-7 V9); everything else is ⌘K Search and links only
(`paletteOnly`). Desk: Today · Transfers · Deals · Providers · Rates · Weekly review (· Instrument rules, ops_admin
only). Compliance: To do · Halts. Admin: Health · Organisations · People · Rules · Audit. Index: Today · Series ·
Inputs · Rules · Governance. Provider: Requests · Briefing · Your record. An entry is named by what the reader finds
there, and the page's h1 is that entry's words (V36: "Weekly review", never "Reports" or the weekday name the page once had). A seat with
two or more areas switches them with the stock `Select` at the top of the rail; a seat with one has no switch. Each
area lands on its work list (Desk › Today, Compliance › To do, Admin › Health, Index › Today, Provider › Requests;
officers on the Weekly review): a row is a link, or carries one link-button that opens its record as a sheet at that
step — never a form, never a decision from the list. Sheets step with the words "Previous" and "Next" (J / K). The
header carries "Halt…" for every seat that may start a halt (only the scopes that seat holds), the bell (the counted
rows of the seat's lists, in the same order) and Search. Two-person approvals show Was and Now and one "Approve and
apply"; the requester sees who can approve, never a button.

**The staff menus after Wave 6 (26 Sep 2026, W6-R; w6-staff-merges.md §4, BUILD-SPEC-W3-7 V9, V36).** Sixty-eight
staff pages are twenty-four (23 in production), and every one is a rail entry — nothing is `paletteOnly` any more:
the pages W6 merged are views (`?view=`, lib/nav/tabs.ts) and records are sheets (`?sheet=`), reached from the page's
strip, its rows and ⌘K's view rows. Desk: Today · Transfers · Deals · Providers · Rates · Reports. Compliance: To do ·
Members · Records. Admin: Health · Organisations · Rules · Audit · Test tools (dev only; 404 in production). Index:
Today · Series · Inputs · Rules · Governance. Provider: Requests · Briefing · Your record. The Regulator is one page
with five views and no rail of its own. Each entry keeps one distinct lucide icon inside its rail (V9). A view carries
its own read rule (`QUERY_READ`, lib/auth/page-read.ts): a page opened with no `?view=` renders the first view the
seat may read, an explicit view the seat may not read is refused like a page, and ⌘K offers only the views that admit
the seat. **An entry that opens on the only view its seat reads is named by that view** (V36,
`components/app/shell-data.ts` `itemLabel`): the officers read "Weekly review", ops_admin "Customer registers" under
Desk and "Halts" under Compliance, compliance "People who can consent" under Desk — and that page draws no strip and
takes the view's name as its h1. A seat that reads two views or more reads the entry's own word ("Reports",
"Records"). Every old staff path answers 308 through `RETIRED` (54 staff rows; 99 in all), one hop, onto its view or
its sheet.

**The menus, held (Wave 7, 26 Sep 2026; w7-hold-line.md §8, plan §3.1).** `tests/perimeter/menu-budget.test.ts`
holds the registries and `e2e/journeys/budgets.spec.ts` the drawn DOM:

| Seat | Menu | ≤ | Headings |
|---|---|---|---|
| owner, seller (`signing_officer`) | Home · Commitments · Market · Prices · Spend | 5 | 0 |
| admin, finops, finance, engineer, viewer | Home · Commitments · Prices · Spend | 4 | 0 |
| buyer (`buyer_officer`) | Home · Market · Prices | 3 | 0 |
| Personal or Just me (any seat above) | the seat's row without Commitments (its commitments are Home rows) | ≤ 4 | 0 |
| desk, desk lead | Today · Transfers · Deals · Providers · Rates · Reports | 6 | 0 |
| compliance, head of compliance | To do · Members · Records; under Desk, what their read rule opens | 3; ≤ 6 | 0 |
| platform operations | Health · Organisations · Rules · Audit; under Desk and Compliance, what their read rule opens | 4; ≤ 6 | 0 |
| officers | Weekly review; under Compliance, Halts | ≤ 6 | 0 |
| index seats | Today · Series · Inputs · Rules · Governance | 5 | 0 |
| provider seats | Requests · Briefing · Your record | 3 | 0 |
| regulator | none (plan §4.6) | 0 | 0 |
| Settings, Team and Departments | Company · People (the members) · Connections · Payments · Agreements · Security | 6 sections | – |
| Settings, Just me | Company · People (invite only) · Connections · Payments · Agreements · Security | 6 sections | – |
| Settings, Personal | Your details · Connections · Payments · Agreements · Security | 5 sections | – |
| **Whole app** | 5 + 6 + 6 + 3 + 4 + 5 + 3 | **32** | **0** |

Reports left the customer menu in Round 3 · Stage 2 (9 Oct 2026): the page stays and is reached from Spend's
header, and Spend is lit while it is open. Prices (`routes.prices`, /series) joined after Market. The menu is the
role's row filtered by the account's experience (`customerMenuOf`, `MENU_BY_EXPERIENCE` in lib/nav/customer.ts);
Settings is the experience's row (`SECTIONS_BY_EXPERIENCE`, lib/settings/sections.ts).

The regulator's rail draws no entry (Round 4 · Part 1, 11 Oct 2026, P42; debt register #72, closed): its one item,
"Overview", is `paletteOnly` in `lib/nav/regulator.ts` — off the rail, still in ⌘K and still the area's entry — and the
test's `MENU_DEBT` is empty, so the whole-app total stays 32 with the regulator's row at 0, as the table says.

**The phone bottom bar (D1, founder, 11 Oct 2026).** The bar is the customer menu and is drawn only when the menu has
one to five entries (`BOTTOM_BAR_MAX = 5`, `components/app/shell.tsx`) AND the page belongs to one of those entries, so
exactly one entry is lit whenever a bar is drawn; on a menu root the lit entry and the page's h1 are the same words.
On any other customer page — Settings, the account pages, a page outside this seat's menu — no bar is drawn, and the
sticky header's back link (`data-shell-back`) is the way back, as on an iOS detail screen. The shell sets
`--bottom-bar-h` (3.5rem drawn, 0 not) on its column, which a docked page action reads to clear the bar or the safe
area. A customer page at 390 with neither a bar nor a back link is a dead end, and the budget harness says so
(`e2e/fixtures/measure.ts`, "a dead end"). Held by `e2e/journeys/budgets.spec.ts` (the bar rule: ≤ 5, exactly one
current, when drawn) and `a11y.spec.ts` (390 `/settings` as owner: no bar, back link visible, axe clean).

**The shell's header is outside `<main>` (Round 4 · Part 1, lane A).** The sticky header (`data-shell-chrome`: back link,
bell, Search), the impersonation strip and `<main id="main">` (the `SidebarInset`) are siblings in the shell's column
(`data-shell-column`), never parent and child: a page's budget is measured inside `<main>`, and the chrome is not the
page's. The measure fails a page whose chrome is inside it ("the shell chrome is inside <main>").

The bullets below predate Wave 2; for a customer seat the paragraphs above replace them, and for staff, index and
provider seats the Wave 6 paragraph does.

- The left rail holds at most six items per area, no group headings needed at that size.
- Register rail: Home, Commitments, Risk, Prices, Reports, Sources.
  - Risk holds stranding, expiry timeline and alerts as tabs.
  - Prices holds effective price and consumption as tabs.
  - Commitments holds committed position, lease accounting and cost attribution as tabs.
  - Sources holds sources and CSV upload.
- Setup, Organisation, Members, Roles, Security, Billing, Payout and Audit trail move to
  one Settings page reached from the account menu, laid out with the accordion sidebar.
- Component gallery is not in production navigation. Gate it behind a dev flag.
- Below 768px the rail becomes a bottom bar with the same items.
- Existing routes keep working. Moved pages keep their URLs or redirect; update
  `lib/routes.ts`, `shell-data.ts` and `e2e/routes.ts` together.

## 5 · Components

Build from these, installed from 21st.dev into `components/ui/**`. Do not hand-roll an
equivalent when one of these fits.

| use | component |
|---|---|
| app shell, overall look | `efferd/efferd-dashboard-2` |
| stat cards | `uilayout.contact/advanced-stats`, `felipemenezes098/card-05` |
| deltas | `serafimcloud/badge-delta` (solid) |
| primary chart | `reaviz/area-chart-1` |
| share breakdown | `LegionWebDev/pie-chart` |
| item cards (commitments, listings) | `ravikatiyar162/card-9`, `kristen17/course-design-cards` |
| audit trail | `corr/audit-log` |
| settings | `cnippet-dev/settings-sidebar-accordion` |
| icon rail | `rayimanoj8/whatsapp-sidebar` |
| mobile nav | `arunachalam/bottom-nav-bar` |
| forms | `cnippet-dev/v-form-8` |
| sign-in | `jahed/auth-ui` |
| welcome and tour frame | 21st.dev onboarding set |
| public landing hero and its first scroll | hand-written `<HeroScene>` (`components/landing/hero-scene.tsx`; the morph in `components/landing/use-scroll-progress.ts` and app/globals.css `.landing-hero`; since 16 Oct 2026, part 1e — catalog searched, part 1e first-scroll records; ~~`youcefbnm/hero-gallery-scroll-animation` #1849~~ installed 16 Oct, retired the same day: its whole-layer scale read as a slide transition, the file deleted; `felipemenezes098/hero-05` #19075 before both, on disk unused, see the part 1c records) |
| landing hero headline (letters light up) | hand-written `<LitLetters>` (`components/landing/lit-letters.tsx`; since 16 Oct 2026 — catalog searched, part 1c records; `ibelick/text-roll` #56 before it, on disk unused) |
| landing hero figure (the price index as a full-bleed candlestick chart drawn stick by stick) | hand-written `<IndexChart>` (`components/landing/index-chart.tsx`, one canvas, geometry in `lib/landing/chart-geometry.ts`; candlesticks since 16 Oct 2026, part 1e — catalog searched, part 1e chart records; since 17 Oct 2026, part 1g, the stage's backdrop and no red candle — part 1g records; the same file drew part 1d's bars grown from the Open mark before it, the same day — part 1d records; ~~`unlumen/matrix` #24868~~ the same morning, deleted for lagging the first scroll; `ruixen.ui/tilted-grid-hero` #36749 the hero band before both, on disk unused) |
| landing "How a transfer works" (four steps pinned, a product frame that changes state as you scroll) | hand-written `<HowScene>` (`components/landing/how-scene.tsx`; the step in `components/landing/use-section-progress.ts`, the data in `components/landing/how-steps.ts`, the entrance in `components/landing/lit-on-view.tsx`, the rules in app/globals.css `.landing-how`; the four rebuilt screens are `components/landing/how-frames/*`, lane L-FRAMES; since 17 Oct 2026, part 2 — catalog searched, part 2 records; the screens recomposed to fill a larger frame the same day, part 2b records; ~~`danielpetho/stacking-cards` #25275~~ installed 10 Oct 2026, retired 17 Oct 2026: cards pinned and scaled on `motion`, no frame, the file deleted — see the Round 3 · Stage 10 records; part 7 (17 Oct 2026): a 300svh track, step four the long end, the step titles in-page links that jump to their step, the door the shared `<Door>` — part 7 records) |
| landing "Who it is for" (three readers, each its own shape, composition and animation: a phone right of the words, a desk below them, a letter left of them; one outline door a reader) | hand-written `<WhoFor>` (`components/landing/who-for.tsx`; the three shapes are `components/landing/who-frames/{people,teams,providers}.tsx` — the phone, the desk, the letter — from the how-frames pieces, `components/landing/how-frames/parts.tsx`; the doors the shared `<Door>` (`components/landing/door.tsx`, the stock secondary `Button` with the landing's fill), all three forward since part 7 (17 Oct 2026: sign-up opened on the reader's own answer, the provider page — part 7 records); the entrance in `components/landing/lit-on-view.tsx` and app/globals.css `.landing-rise`, the three animations beside it; redesigned 17 Oct 2026, part 3b records — catalog searched again for a device shell and a letter sheet, nothing fits; rebuilt the same day, part 3 records; the Round 3 · Stage 10 three-column version before it, hand-written too) |
| ~~landing "What we never do" (the page's second dark island: the four promises drawn big, lit letter by letter line by line, one outline door to the fees)~~ **(removed 17 Oct 2026, part 4: the founder, "not a necessary part on a landing page"; the file is deleted)** | ~~hand-written `<NeverBand>` (`components/landing/never-band.tsx`; the letters are `<LitLetters>` with its `offsetMs` and `lineHeight` props, the trigger one `<LitOnView>`, the rules in app/globals.css beside the who section's; since 17 Oct 2026, part 4 records — catalog searched, nothing fits; the Round 3 · Stage 10 inverted band with an ellipse top before it, hand-written too)~~ **Struck, not removed: the record stays.** Built and removed the same day (the part 4 records below). |
| landing closing (the third dark island — STILL since 17 Oct 2026, part 5g: the lockup, the message, the door. ONE centred column: the header's white Open lockup on top, 640 px wide at most; under it the house message `landing.lede` as plain text at the display size; under that ONE row — the door and the waitlist line beside it — and, since part 7 (17 Oct 2026), one still fees footnote. Nothing moves, nothing waits to be reached, no form. Part 5f's dot-matrix chart that wrote the lockup on a loop and its words at the content edge, part 5e's pixel field and part 5d's centred column, part 5d's candle-to-mark canvas and its clock, part 5b's corners and 220svh track, part 5's tape and the weekly prices row are retired) | hand-written `<Closing>` (`components/landing/closing.tsx`, one server component: an `<img>` of `public/brand/lockup-open-white.svg`, an h2, the shared `<Door>` (part 7) and `<InlineLink>`s; the lit h2s' look copied as classes, no <LitLetters>, no <LitOnView>, no rise rule — catalog searched, part 5g records); ~~`<ClosingScene>` → `<ClosingMatrix>` (`components/landing/closing-scene.tsx`, `components/landing/closing-matrix.tsx`, `lib/landing/closing-matrix.ts`)~~ written in part 5f, deleted in part 5g at the founder's ask ("no animation"); ~~`educalvolpz/pixel-flow-field` #30145 "Pixel Flow Field" (`components/ui/pixel-flow-field.tsx`)~~ installed 17 Oct 2026 (part 5e), retired the same evening at the founder's ask — the part 5 records below, parts 5e, 5f and 5g |
| weekly activity with money (the `?sheet=activity` sheet, v4.2 §9.3) | `eugeneshilow/stacked-activity` (#29474, vizcn) |
| session-wide strip (impersonation) | `serafimcloud/banner` (#355) |
| state chip (by group, ADR-0010 §7) | shadcn `Badge`, `secondary` variant — already installed (`components/ui/badge.tsx`) |

- **Hand-written on purpose: the four rebuilt product screens (`components/landing/how-frames/*.tsx`, lane L-FRAMES, 17 Oct 2026).** CATALOG SEARCH (17 Oct 2026, `mcp__plugin_21st_21st__search`) for the four screens: "checkout payment sheet order summary pay button" — #7477 Payment Summary (animated card), #25322 / #25091 payment card forms (card number, expiry and CVC inputs: real inputs, card digits), #36084 Checkout Summary (pulled: its own Intl formatter where fmt-v0 is the only one, money as integer minor units in JS numbers where rule 3 wants Decimal, its own surface / radius tokens and an enter-fade motion helper, a `border-t` rule over the total, `text-sm` / `text-xs`), #29356 Order Summary Separator (pulled: hard-coded copy and figures, `text-sm`, a `text-success` hue on a row, a Radix Separator), #7053 Checkout Form (inputs and a Place Order button), #7478 payment selector (radio controls, motion), #7498 (avatar stack, a clickable sub-section), #28473 invoice table (status badges, download buttons, more than three columns); "sell order form price per unit total" — #19887 Price (its own Intl formatting), #24942 add-on selector (checkboxes and a live total), #28324 price range input group (bordered inputs), #27098 / #28176 pricing sliders, #3034 / #6261 pricing plan grids, #25094 invoice builder (dialogs); "document approval signed letter approve" — #23595 / #26580 / #23792 approval cards (an agent's question, radio options, controls), #26945 Signature Pad (a drawing canvas), #12387 / #12362 / #12373 agent tool cards, #26522 / #8888 approve-reject button pairs (real buttons, icon motion), #24840 a requests dropdown; "payout received balance card paid status" — #5214 / #29187 wallet cards (card art, swipe), #7633 Withdrawal Card (an account selector with a layout animation), #25160 / #25169 payments tables (coloured status badges), #2514 Card Status List (framer-motion), #25174 billing card (a progress bar), #7759 shipment card; "app screen mockup inside device frame static product UI" — #29339 iPad, #6474 / #1542 iPhone mockups (an SVG device chassis wider than 120 px: a second image, and the frame is L-HOW's dark fill), #23322 / #23323 device mockups (a chat UI), #20020 phone carousel (controls, autoplay), #24478 hero with device mockups, #31173 screenshot capture (motion), #9679 spatial showcase (framer-motion). Each is a live form, a control, a coloured badge, motion or a device drawing, where a frame here is a still picture of OUR screen in the product's own words and figures. Nothing fits without edits that would be the whole file, so the screens are hand-written from house type roles and the figure family (parts.tsx). (Recorded here by the orchestrator from the file's header comment, as the rule asks.)

An action that destroys goes through `<ConfirmSubmit>`; its confirming submit is the stock
`default` Button, and house code never renders the stock `destructive` variant (its label is
3.99:1 in light — debt #41, closed 24 Sep 2026). The red lives in the trigger's words, the
mark beside the question and the words. Since Wave 1 (AM-W1-5) the trigger is a stock
`outline` Button — a neutral edge, red only as a critical trigger's ink — and so is the
remedy under a `<Refusal>`: no house control keeps a red edge.

**One empty state** (DESIGN-DIRECTION §0.14, AM-W1-9): the house `<EmptyState>` — one
sentence and at most one stock `outline` button. The stock `Empty` family is not used in
house code (its icon tile and its link underline are both on the never list);
`tests/perimeter/quiet-pass.test.ts` fails on an import of `@/components/ui/empty`.

**A refusal is one sentence and a Details fold** (`<Refusal>`, Wave 1): what happened and who
can act, then the one remedy; the reason code, the rule and the audit id sit in a closed
native `<details>` named "Details".

**Fact rows are `<KeyValueList>`** (`components/app/key-value-list.tsx`, from #25162; the old
`components/index/key-value-list.tsx` re-exports it): the key in the `.label` register
(13/500 muted, sentence case), a 12rem key column, values that never truncate, no hover.

**Install them UNMODIFIED (founder decision, 19 Sep 2026 — this replaces the list of
adaptations that stood here).** Markup, classes, spacing, radius, type sizes and motion stay
exactly as the author shipped them. The look now comes from these components, not from us,
and a component only brings a look if it is allowed to keep it. `app/tokens.css` is deleted
and `scripts/debrand-ui.ts` — which repainted every install into the house palette — is
deleted with it. The theme is shadcn's stock `neutral`, light and dark (`CLAUDE.md` rule 6,
`docs/adr/0006-stock-theme.md`).

The only edits allowed on install:

- real data in, in place of the demo data
- every string to `messages/**`, in both locales
- every link through `@/i18n/navigation`, every path through `lib/routes.ts`
- every number through `<Figure>` / `<Money>` / `<Rate>`, which now render as plain
  inherited text in the foreground colour — no accent, no left bar — so they take the
  component's own typography
- every animation keeps a reduced-motion escape

Amber (`--signal`) stays reserved for `transacted`. A component that uses amber
decoratively is the one thing that must be changed, and only that.

If a component cannot be used without breaking a gate, stop and say which gate and why. Do
not silently fall back to a hand-built version.

### Named deviations

Every edit beyond the four above is listed here, with the founder's decision behind it.
If it is not on this list it did not happen.

| component | edit | why |
|---|---|---|
| `uilayout.contact/advanced-stats` | `dark:` variants added; series colour to `--chart-1` | shipped light-only (`bg-white`, `bg-zinc-*`, `#FCA070`) with no dark arm at all, and this app's default theme is dark — installed literally it is a white slab in a dark product. Founder, 20 Sep 2026. |
| `reaviz/area-chart-1` | `ChartDataTypes` -> `ChartDataShape`; `.dark` -> `[data-theme="dark"]` | did not compile against reaviz 16, and keyed its dark arm on a stamp this app does not use, so that arm had never fired |
| `reaviz/funnel-chart-big` | `ChartData` -> `ChartShallowDataShape<number>` | reaviz 16 does not export `ChartData`; its successor is a union an interface cannot extend. The component was deleted with debt register #27 (Round 4 · Part 2); the row stays as the record |
| `isaiahbjork/animated-dashboard-card` | `: Variants` on two motion objects | framer-motion 13 narrowed `ease`/`type` to literal unions |
| `kinfe123/jelly-animated-hero` | not used; kept for reference | its CDN image and remote MP4 are blocked outright by our CSP, so it cannot render here at all |
| `eugeneshilow/stacked-activity` (#29474) | E1–E2 · `StackSegment.display?: ReactNode[]`; the legend's value is `display[i]` when given, else the author's `fmt` | rule 1: its `fmt` is a `toFixed` on a float, and the legend must print the week's count and each currency's value (or the withheld words) through `<Rate>`/`<Money>`. 23 Sep 2026, v4.3 CHART lane |
| `eugeneshilow/stacked-activity` (#29474) | E3–E4, E7–E8 · `MONTHS`/`fmtDay`/`fmtTick` removed; `dayLabels` and `tickLabels` props, pre-formatted, aligned with `days` | hard-coded English month names in a bilingual product; the dates arrive through fmt-v0 `dateOnly`, identical in EN and TR, and the legend's heading from messages (`market-common.activity.weekOf`) |
| `eugeneshilow/stacked-activity` (#29474) | E4, E6 · `yTick` prop; the y tick is `yTick(t)` (was `{t}{unit}`) | rule 1: a tick is a count, printed by fmt-v0 `count()`; a fractional tick (a step of 0.25 when the busiest week is one transfer) is left unlabelled by the wrapper rather than printed as a fraction of a transfer |
| `eugeneshilow/stacked-activity` (#29474) | E4–E5 · `ariaLabel` prop; the svg's `aria-label` is `ariaLabel` (was the segment labels joined with " + ") | strings to messages: the chart's name is `market-common.chart.svgTitle`. `partialNote` and `note` were already props and come from messages (`chart.partialWeek`; `activity.rule` or `activity.allWithheld`) |
| `eugeneshilow/stacked-activity` (#29474) | NOT edited: its `var(--vz-*)` colours and light hex fallbacks | the wrapper `components/app/activity-chart.tsx` sets the seven `--vz-*` properties to neutral theme tokens on its own element (dark mode follows the theme) and carries `.catalog` (ADR-0007). The one segment's colour is `identityVar(instrument)` — data marks only (ADR-0010). Why it lives in a sheet and not in the chart region: its 960×360 viewBox and 380px plot floor beside a 220px legend cannot fit the ~345×190 `overflow-hidden` region without clipping (the fold gate) |
| `felipemenezes098/hero-05` #19075 — `components/ui/hero-05-utils/cta.tsx` | C1 · the link branch's `<a target="_blank" rel="noopener noreferrer">` is the locale `Link` from `@/i18n/navigation`, and its sr-only "(opens in new tab)" goes with the new tab; C2 · `CtaProps.data` (`data-*` attributes) spread onto that `Link`; C3 · `CtaProps.className?: string`, merged last into that `Link`'s classes (`cn(ctaVariants({ invert }), className, cta.className)`), and `components/landing/hero.tsx` passes `h-11` and nothing else. **C3 amended, Round 4 · Part 1 (D4, founder, 11 Oct 2026): the call site passes `h-11 rounded-lg`** — the control radius every CTA carries (§11), merged over the catalog's `rounded-full` by the same `cn`; `cta.tsx` is untouched by the amendment, and the closing door stays an outline `h-11 rounded-lg` button | C1 is the allowed edit "every link through `@/i18n/navigation`" (rule 11): a same-site door that opened a new tab and bypassed the locale. C2 is the badge-delta precedent (`data-delta`): the landing's Request access must carry the page contract's `data-landing-cta` and the Button's `data-slot="button"` / `data-variant="default"` that the budget harness and e2e/journeys/landing.spec.ts count filled buttons by — `<Cta>` renders `buttonVariants` on a bare anchor, not the stock `Button`, so it has neither. C2 is load-bearing for the budgets gate: `e2e/fixtures/measure.ts` counts filled buttons by `[data-slot="button"][data-variant="default"]`, so without it the hero's Request access is not counted as the first screen's one filled button. C3 is the plan's "targets ≥ 44 px": the catalog's largest size, `lg`, is the stock Button's `h-9` (36 px); the call site's `h-11` wins over it through `cn`'s merge, and every other class the catalog ships stays. C2 and C3: landing plan §4, approved 10 Oct 2026; orchestrator decision 10 Oct 2026. The catalog's classes and sizes, and the button branch, untouched. Round 3 · Stage 10, 10 Oct 2026 (lane A) |
| ~~`kevingirelli/marquee` #35200 — `components/ui/marquee.tsx`~~ **(retired 17 Oct 2026, part 4: the band is gone; the hero's bento shows the published index; the file is deleted)** | ~~C4 · the root's `data-direction={direction}` renamed `data-marquee-direction={direction}`; it is the file's only read or write of that attribute (no CSS selector keys on it)~~ | **Struck, not removed: the record stays.** `kevingirelli/marquee` #35200 was installed on 10 Oct 2026 (Round 3 · Stage 10) for the landing's published band and left with it on 17 Oct 2026 (part 4; lane L4-BAND): the strip of today's values after the who section repeated what the hero's bento (the index tile, its value and its day) and the header's Prices link already say. `components/ui/marquee.tsx` and `components/ui/marquee-utils/use-in-view.ts` are deleted, so C4 no longer applies to any file on disk. `components/ui/marquee-utils/use-media-query.ts` stays: the hero and how scenes import it (the folder keeps its name). The row as it stood: ~~ADR-0008 reserves `data-direction` for the sign of a delta (`up`/`down`/`flat`, `lib/fmt/direction.ts`), and the smoke gate's `directionFindings` (`e2e/fixtures/figures.ts`) refuses any other value, so the landing band's `data-direction="left"` failed `home · /` in EN and TR. The smoke test is not widened. Smoke gate ADR-0008; orchestrator decision 10 Oct 2026. The props, the `direction` prop's values, the classes and the behaviour untouched. Round 3 · gate fixes, 10 Oct 2026 (lane B)~~ |
| `felipemenezes098/hero-05` #19075 — `components/ui/hero-05.tsx` | C5 · `Hero05Props.title: string` → `title: React.ReactNode` (line 13), and nothing else: the `<h1>`, its classes, its `<Balancer>` and the `title && …` guard are as shipped | the rolling headline must be the page's h1 inside the catalog hero: `components/landing/hero.tsx` passes `title={<HeroTitle text={lede} />}` (`ibelick/text-roll` #56, one no-wrap group a word), so the h1 keeps hero-05's type, place and balance, and its accessible name is still `landing.lede` exactly — TextRoll's letters are `aria-hidden` and its `sr-only` copy carries each word (`tests/unit/landing/hero-title.test.ts`). A string-only `title` would force a second, hand-written h1 beside the catalog's. The landing rebuild, Part 1 (orchestrator brief, 14 Oct 2026; lane L1-HERO). The file's other lines untouched: a diff against the Round 3 install is this one line |
| ~~`unlumen/matrix` #24868 — `components/ui/matrix.tsx`~~ **(retired 16 Oct 2026, part 1d: the file is deleted)** | ~~C6 · a trailing `// lint-enums-allow: a wave's phase, not a provider's (C6, docs/ui-rules.md §5)` on lines 277, 332 and 336, and nothing else: no token of code changes~~ | **Struck, not removed: the record stays.** `unlumen/matrix` #24868 was installed on 16 Oct 2026 (part 1c) and replaced the same day by the hand-written canvas chart (`components/landing/index-chart.tsx`, the part 1d records below): its 2,220 SVG elements and 92 blur filters in the hero lagged the first scroll (work/landing/perf/before-matrix.json). `components/ui/matrix.tsx` is deleted, so C6 no longer applies to any file on disk. The row as it stood: ~~the enum gate (`scripts/lint-enums.ts`, tests/perimeter/inv-13-three-enums.test.ts; CLAUDE.md rule 5, "never the bare word phase") reads `components/ui/**` and failed on the catalog's own `pulse` and `wave` presets, whose loop variable is `phase` (`const phase = (frame / 16) * Math.PI * 2` and its uses, four hits). The gate's own escape is a `lint-enums-allow` marker on the line or the line above, so the presets keep their code byte for byte and the gate is not widened; the landing uses neither preset. Precedent C4 (an edit that only clears a gate, behaviour untouched). The landing rebuild, part 1c (16 Oct 2026; lane L-HERO). A diff against the payload is these three comments~~ |
| `serafimcloud/badge-delta` | compound variants → `text-up`/`text-down`/`text-flat`; `solid`/`solidOutline` tint is a 10% `color-mix` of the same ink; `neutral` paints no surface (no `bg-muted`); root span gains a hard-coded `data-delta` | founder decision 4, 22 Sep 2026 (ADR-0008): direction carries colour. The author's raw `emerald-`/`red-`/`gray-` scales are palette hues `lint:tokens` bans in house code. 10%, not 18%: 18% over white leaves up at 4.26:1 and down at 4.32:1; `--flat` on `bg-muted` is 4.34:1 — all measured in `tests/unit/lib/contrast.test.ts`, which reads the tints out of the file. `data-delta` is the anchor the e2e direction gate scopes colour to. Replaces the unrecorded 18 Sep repoint the file's header used to claim |
| shadcn `toggle` / `toggle-group` (`components/ui/toggle.tsx`) | the on state is `bg-primary text-primary-foreground` (hover included), was `bg-muted` / `aria-pressed:bg-muted` | founder, walk loop 2 (10 Oct 2026): selection is a solid neutral fill, never "a faint grey"; the radio, checkbox and switch already take `bg-primary`. The primitive carries it, so every toggle group in the app (the terms flow's Yes / No, the Sell screen's chips) gets it. |

### What is actually installed

The table above lists what the founder chose. On disk, as of 20 Sep 2026:
`efferd-dashboard-2`, `advanced-stats`, `card-05`, `area-chart-1`, `badge-delta`,
`funnel-chart-big`, `animated-dashboard-card`, `card-9`, `jelly-animated-hero`; since
23 Sep 2026 also `stacked-activity` (#29474, `components/ui/stacked-activity.tsx`, pulled
through the MCP and written verbatim, its edits above), and `serafimcloud/banner` (demo #355,
component 1168, `components/ui/banner.tsx`, pulled through the MCP and written verbatim, **no
edits** — so no row under "Named deviations"). The impersonation strip uses its `border`
variant, the only one that sets no background, and passes `bg-foreground text-background`
through its own `className`; the `dark` class in its `muted` variant is inert here and unused.

**The state chip, searched 23 Sep 2026 (rule 16, before any UI).** 21st.dev, query "status badge
state chip": `hero_ui/heroui-chip` (#13844), `motiondotdev/motion-multi-state-badge` (#24966),
`arihantcodes_1f7b8c4d/status-badge` (#4869), `diceui/status` (#25393),
`serafimcloud/status-badge` (#521), `sean0205/badge-2` (#3558), `prebuiltui/badge-tag` (#6960),
`coss.com/coss-badge` (#11356), `ai2/badges-styled` (#29986), `isaiahbjork/primitive-badge`
(#27366), `serafimcloud/badge-delta` (#513, installed — direction only), `hero_ui/heroui-badge`
(#13824). **Kept the installed shadcn `Badge`; nothing new installed.** Read before rejecting:
`diceui/status` draws each status as a tinted pill with a hued border (`border-green-500/20`,
`border-destructive/20` …) and a pinging dot — palette hues `lint:tokens` bans, and a coloured
edge (§9); `coss-badge` is a second badge primitive on Base UI (`useRender`) whose semantic
variants read `--success` / `--info` / `--warning` tokens this theme does not have;
`serafimcloud/status-badge` is a two-label bordered pill whose icons are `emerald-`/`red-`
palette classes (Tremor tokens, `@remixicon/react`). By description: `ai2/badges-styled` is
gradient fills, glows and gradient outlines (the look the founder called AI slop);
`heroui-chip` brings HeroUI; the motion badges animate a fixed success / error set. None gives
four groups by fill and ink without a coloured edge, and the founder's B6 asked for "filled
subtle badges" — which the stock `secondary` Badge painted through its own `style` prop is, with
`components/ui/badge.tsx` untouched.

**Not installed, though listed above:** `LegionWebDev/pie-chart`, `corr/audit-log`,
`cnippet-dev/settings-sidebar-accordion`, `rayimanoj8/whatsapp-sidebar`,
`arunachalam/bottom-nav-bar`, `cnippet-dev/v-form-8`, `jahed/auth-ui`,
`kristen17/course-design-cards`. Do not write as though they are.

**Installing needs a working key.** `~/.config/21st/auth.json` holds a login that the
registry now answers 401 to, so `npx @21st-dev/cli add` fails. Until it is refreshed, a
component arrives by asking the authenticated MCP for the registry payload and writing it
to disk verbatim. Same bytes, more steps.

Since 24 Sep 2026 also shadcn `item` and `empty`, found on 21st.dev as #8669 and #8625 but
**not installed from those payloads**: `pnpm exec shadcn add item empty` (shadcn 4.21.0, no new
dependency) wrote the shadcn registry's `radix-nova` files. They match
`ui.shadcn.com/r/styles/radix-nova/{item,empty}.json` byte for byte apart from the CLI's own two
transforms — the `Separator` import path is rewritten to `@/components/ui/separator`, and
`cn-font-heading` is dropped from `EmptyTitle` because `globals.css` defines no
`--font-heading`. The 21st payloads are the new-york style (an icon tile with a border and
`bg-muted`, `p-4`, a `text-lg` Empty title, `@radix-ui/react-slot`); none of that is on disk.
**No edits** since — used by the alerts inbox (`components/register/alert-inbox.tsx`, wrapper
carries `.catalog`). Call-site classes only: `m-0` on `ItemDescription` / `EmptyDescription`
(`.catalog p { margin: revert }` reverts to the browser's 1em, not Tailwind's 0) and
`max-sm:basis-full max-sm:pl-[26px]` on `ItemActions` — radix-nova's icon media is a bare 16px
glyph after the Item's 10px gap, so 26px puts the wrapped buttons under the sentence. Never put
a link inside `ItemDescription` or `EmptyDescription` — both underline it.

### Searched, and hand-written on purpose (24 Sep 2026)

- **Links (`<InlineLink>`).** 21st.dev: #19261 Text Underline, #26016 Link Button, #15606
  Animated Link, #1881 Animated Underline — every one draws an underline, which is banned.
  House code: weight 500 + a trailing arrow + a neutral hover fill. A link that fills a whole
  table cell is the row's own name and drops the arrow: `<InlineLink arrow={false}>`.
- **URL tab strip (`<PageTabs>`).** #575, #7877, #4060 draw an underline; #26923 and #18325
  are button tabs driven by component state (the URL is not the state), and #26923 carries a
  hex focus border — a coloured edge. House code: the current tab is a solid fill.
- **Alert inbox.** Searched "notification list", "alerts inbox", "activity feed", "task list
  with actions", "triage queue", "issue list", "empty state all caught up", "grouped list
  collapsible", "action required list", "incident alert list acknowledge". Chose #8669 and
  #8625, the shadcn Item and Empty, and installed them from the shadcn registry in
  `radix-nova` through the shadcn CLI, not from the 21st payloads (above); composition after
  #28284 and #29394; rejected #19367 (Base UI Button, remixicon), #27135 (a 3px tab rail,
  unread dots, palette hues), #8245 (hover underline, unread dot), #28857 (a red ring edge),
  #28483 (type tag per row, hard-coded times). The folds are native `<details>`: they open
  with JavaScript off, which Radix Collapsible's closed content does not.
- **The destructive confirm.** Searched "destructive confirm button delete confirmation":
  an underline animation, hold-to-confirm gestures that need JavaScript, and portalled
  dialogs that break the in-form submit. Kept the stock `Button`, `default` variant.
- **Fold (`components/app/fold.tsx`, Wave 1, BUILD-SPEC R12).** Searched 14029, 1660, 25016,
  25011, 19706, 24849, 9016, 6437: every one an animated client disclosure. The installed
  `components/ui/collapsible.tsx` (Radix) needs JavaScript and unmounts closed content, and a
  hash, an id or a refusal code must stay in the server HTML and the accessibility tree (the
  smoke regex; rule 3). House code: a thin wrapper over native `<details>/<summary>`, `name` →
  `data-fold`, an optional `hint` in muted words; theme tokens only, no border colour, the house
  focus outline.
- **The Simple chart text layer (`components/charts/axis.tsx`, Wave 1, AM-W1-2).** Recorded in
  DESIGN-DIRECTION §7 (#28470 and #29532 as patterns only). The marks stay SVG, stretched with
  `preserveAspectRatio="none"` and `non-scaling-stroke`; every word is HTML at 12px sans — at
  most five x ticks, dropped rather than overlapped (container query), row labels that wrap and
  are never clipped, and a visually hidden data table. `<AreaChart>` is the house line now, not
  recharts (gradient fills are on the never list). A chart draws only with six observations or
  more that vary (`lib/ui/observations.ts`).
- **"early estimate" (`components/figure/early-estimate.tsx`, Wave 1, R9).** The stock
  `Popover` (`components/ui/popover.tsx`) behind a real `<button>` whose face is the words at
  weight 500 — no underline, no dotted underline, no ⓘ.

### Wave 2 records (25 Sep 2026, the closing gate)

Every Wave 2 lane searched the catalog first; nothing below was newly installed, and each hand-written piece is
glue over stock parts (`components/ui/**` unedited). The ids and the gate each rejected one would break:

- **Authority controls (W2-L1, `components/auth/authority-toggle.tsx`; AM-W2-16).** #24436 colours the state
  and draws bordered rows (a coloured edge); #28871 ships its own design system; #24929 paints scopes as coloured
  badges; #24862 puts avatars beside names; #25151 is a bulk-action table. House: the saved state in words, one
  "Turn on… / Turn off…" `Button`, one open `ConfirmSubmit` at a time.
- **Home and the bell (W2-L2, `components/app/work-{item,list,rows}.tsx`).** The stock `Item` (#8669) in the row
  anatomy of #28284 "Item Action List" (title, one sentence, one action). Rejected: #28596 and #28573 (a card per
  row), #27135 (nested interactive rows, amber on a kind, wall-clock times), #29964 (a destructive count badge),
  #1697; #248 is the stock `Button`. The zero state ("Nothing needs you.") is hand-written.
- **The Market by role (W2-L3).** `components/app/market-layout.tsx`: no catalog layout keeps named regions sized
  by their content with an inner scroll (scroll areas, split panes, parallax grids searched) — flexbox and a
  hairline. `components/app/instrument-select.tsx`: the markup of #25123 "Select With Description Items",
  COPIED (its payload would overwrite `components/ui/select.tsx`). `components/app/more-menu.tsx`: the pattern of
  #23696 / #23699 (a ghost `icon-sm` trigger) over the stock `DropdownMenu`.
- **Sell in three screens (W2-L4).** `components/app/checklist.tsx`: #29294, #24947, #29505, #30552, #8459,
  #23569, #28423, #24989 strike through done items, draw progress bars or animated ticks, or offer "accept all".
  `components/app/stepper.tsx` `variant="inline"`: #3733, #772, #29815, #24864, #6095, #19143, #28558 draw
  numbered circles, check glyphs or coloured lines. `components/market/sell-flow.tsx`: "price input fee
  breakdown" (#27098, #26309, #7539, #6261, #28176) returns pricing sections with sliders, receipts and mono
  ledgers, none a fee line under an input.
- **The sheets and Buy (W2-L5).** Documents list: #22187, #22164, #25160, #28327 draw coloured status badges or
  row and bulk actions. Progress line (`components/transfers/progress-line.tsx`): #7710, #8205, #8597 draw
  coloured connectors or animation — the house line is words, the current station the solid fill, an 8 px grey
  connector (`no-underlines` `LINE_ALLOWANCES`). Disclosures: #14029, #19706, #25011, as under R12 (the house
  `<Fold>`).
- **The terms check (W2-L6, `components/compliance/terms-check-{sheet,decision}.tsx`,
  `components/register/ask-us-to-check.tsx`).** #28857 uses framer-motion, sub-12px type and bulk approve;
  #23595 / #23792 are an AI agent's approval cards; #7913 swaps in ✅/❌ glyphs. Composed from the stock
  `Sheet`, `Button`, `Select` and the house `ConfirmSubmit`.
- **Admission and personal accounts (W2-L7).** The "A company, or just me?" chooser
  (`components/auth/signup-form.tsx`) is the pattern of #28339 "Radio Group in Card with Separators", COPIED (its
  payload would overwrite `components/ui/{radio-group,card,label,separator}.tsx`); the selected row takes the
  house selection fill. The consent-then-video step (`components/auth/video-check-form.tsx`): #24989 keeps the
  submit disabled until every box is ticked (a disabled submit is on the never list), #8255 is a virtual ID card
  with motion and a PIN input, #661 / #11451 underline a linked phrase. The person's details
  (`components/auth/personal-forms.tsx`): the searches returned sign-up sections with social buttons and split
  panels.
- **The buyer's confirmation (W2-L8, `components/transfers/{buyer-confirm-act,decline-transfer-form}.tsx`,
  `components/auth/buyer-confirmation-control.tsx`).** #24958 and #24913 overwrite `components/ui/**` (and #24958
  confirms with a toast, #24913 is pre-ticked); #661 / #8999 underline a linked phrase; #4506 is scroll-to-accept;
  #28284 and #28573 are this row's pattern, composed from stock anatomy; #29860 is the switch AM-W2-16 rules out;
  #28277 / #26651 duplicate the stock dialog. The act is the house X1 shape (words, signing-as line, `ActTick`,
  a button that is never disabled).
- **Support people search (Lane F, `app/[locale]/(staff)/admin/users/page.tsx`).** #22169, #4798, #16937, #7460,
  #1660 are client-side or animated tables, or a modal that takes the submit out of its form. House: the
  `DataTable` rows with one "Open" `<Fold>` each.

### Batch 1 records (26 Sep 2026, B1-R; w3-register.md §6.4, w4-settings-front.md §10)

Searched through the MCP before anything was written; no AI generation; nothing newly installed. What each
search returned, and the gate each rejected result would break:

- **A term's citation (W3, `components/register/term-cite.tsx`).** #19314, #23585 (already the house `Cite`'s
  source), #15585, #23791, #29355, #17211, #1582 / #23679: every citation result is an AI-answer source card
  (favicons, numbered chips, hover reveal); #15585 was rejected on 24 Sep (blue edges, amber); #17211 draws an
  accent left border (a coloured edge). Hand-written over the stock `Popover`.
- **Grouped rows (W3, `DataTable` `rowDepth` / `stackBelow`).** #22169 (overwrites `button` and `table`, collapses
  leaves), #103, #4798, #16937, #18310, #10379, #2646: expandable trees or second primitive sets. The house
  `DataTable` gained the rows (B1-C0, V24).
- **"Email me weekly" (W3, `components/register/digest-switch.tsx`).** #26523 Notification Settings Field, pulled
  and read: PATTERN ONLY (title, description, `Switch`); its payload ships old `checkbox`, `label`, `switch` and a
  `field` primitive we do not have, so installing it would overwrite `components/ui/**` (rule 16).
- **Commitments' monthly bars (W3).** #29223, #2395, #30660, #2341 / #2342, #10118, #29218: tooltips-as-legend,
  trend badges, gradients or motion; #29474 (installed as `stacked-activity`) describes a live day. The house
  `StackedBars`.
- **Generate ▾ (W3, `components/register/generate-menu.tsx`).** #23636 (rejected 24 Sep), #389, #11568, #3918
  (a split button: two targets on one filled control), #24949, #15397, #7185. The stock `DropdownMenu` and
  `Button` (the MoreMenu composition).
- **The Order Form dropzone (W3, `components/register/order-form-drop.tsx`).** #19201 kept, COPIED (its payload
  overwrites `components/ui/button.tsx`); #21308's animated border beam and #31348's high-contrast zone are motion
  and edge slop. It posts to the authenticated upload handler, never a Server Action (V4).
- **The date field (W3, `components/app/date-field.tsx`).** The stock `shadcn add calendar` was NOT installed: it
  brings `react-day-picker` (not in the lockfile) and would overwrite `components/ui/{button,label,popover}.tsx`.
  V24's stop rule: the native `<input type="date">` behind the same props.
- **The Settings page (W4, `components/settings/settings-layout.tsx`).** #28366 Settings Sidebar Layout, pulled and
  read: LAYOUT ONLY (a 13 rem list beside the content). As code it nests a second `SidebarProvider`, wraps
  everything in a `Card`, draws an avatar tile and icons beside each entry, and its payload overwrites `button`,
  `card`, `input`, `sheet`, `sidebar`. #24875 is an accordion; #28358 a card per tab.
- **Settings rows (W4, `components/settings/settings-row.tsx`).** #28284's row anatomy, already adopted; #28573 /
  #28596 draw a card per row.
- **People (W4, `components/settings/members-table.tsx`).** #25166 Members Table Block, pulled and read: COLUMN SET
  ONLY. As code: a `bg-muted` header tray, avatars and role icons beside names, ISO dates, and a payload that
  overwrites `button`, `table`, `avatar`. #26144 (coloured role badges, uppercase "PENDING"), #25151 (bulk
  actions), #22189 (coloured status badges) rejected.
- **Connect a billing source (W4, the connect sheet).** #22082 Integrations 02, pulled and read: rejected — a
  bordered card per row, favicons from a third-party host (rule 8), an `emerald-600` badge, `shadow-lg`; #28170
  success toasts. A list of provider NAMES over stock parts.
- **The level choice (W4, the verify sheet).** #28339's pattern, already copied by W2-L7; #29190 (tone colours, an
  animated dot) and #28337 / #10156 / #28351 (price cards) rejected.
- **Was / Now (W4, the payout change).** #12387 (diff cards with +/- colours), #24840 (bulk approve), #24862 (avatar
  stacks): nothing fits. `KeyValueList` rows (X2).
- **The site footer (W4, `components/app/site-footer.tsx`).** #26908 reads `new Date()` for its year (rule 4) and
  sets 11 px uppercase tracked mono labels; #5952, #21474, #2223, #26006, #7264, #29772, #28291 are multi-column
  marketing footers. About fifteen hand-written lines.
- **Discard this draft (B1-R, `components/market/sell-flow.tsx` `DiscardDraft`; SEC2-038).** No search: it is the
  house `ConfirmSubmit` over the stock `Button`, the same composition as the exits panel's Withdraw.

### Wave 5 records (26 Sep 2026, the W5 closing gate; w5-staff-lists.md §12)

Searched through the MCP; nothing installed; no AI generation. The design's own five searches (A5 §12), then what
each lane searched before it hand-composed:

- **The area switch (W5-L1, `components/staff/area-select.tsx`).** #4511 Workspaces (efferd), pulled and read:
  rejected — an avatar beside every name, a ✓ on the current one (a glyph as state), and a payload that overwrites
  `components/ui/{button,avatar,popover}.tsx`. #1178 Root Toggle (glass), #29811 (a role picker) and #8252 (animates)
  rejected by description. The stock `Select`.
- **Previous / Next (W5-L1, `components/staff/sheet-stepper.tsx`).** #25103 Numberless Pagination, PATTERN ONLY: two
  joined buttons with words. Not installed — its payload writes `pagination.tsx` and an old `button.tsx`, uses
  `<a href>` (we route through `@/i18n/navigation`), and hides the words below `sm` (we keep them). #23541 animates a
  thumb; #1581, #25126, #28300 number pages.
- **"Halt…" (W5-L3, `compliance/_sheets/halt-new.tsx`, `components/compliance/halt-new-form.tsx`).** #24884
  slide-to-confirm and #24092 an industrial switch (gesture and motion controls, banned); #25081 disables its submit
  until a phrase is typed (banned); #2364 / #2363 are display cards. Hand-composed from the stock `RadioGroup`,
  `Select`, `Textarea` and the house `ConfirmSubmit`.
- **Was / Now (W5-L1, `components/staff/four-eyes-review.tsx`).** #23595, #23792, #26580, #12387, #12374 are AI-agent
  approval cards; #20077 has an undo grace period on send (banned on legal acts); #26826 is a marketing before/after
  with strikethroughs. The installed `KeyValueList` (#25162), Was and Now as two rows.
- **Health (W5-L4, `/admin`).** #5693 (green and red bars, own primitives) and #25394 (a pulsing dot) rejected again;
  #26906 colour-coded uptime bars; #29369 a refresh widget; #31659 threshold-tinted meters. Health is the T1 list.
- **The decided line (W5-L1, `components/staff/decided.tsx`).** #23623 and #336 are an icon, a title and a
  description in a box for one sentence, with a check glyph beside words. One status line and the stock `Button` as
  a link.
- **Compliance item sheets (W5-L3, `compliance/_sheets/item.tsx`).** #12387, #23595, #23792 (AI-agent approval
  cards), #24840 (bulk approve, the never list), #25011 / #14029 (disclosure groups the house `<Fold>` already is).
- **Run a job (W5-L4, `admin/_components/run-job.tsx`).** #1575 and #11876 are the stock dropdown already installed;
  #3918 Split Button pairs a primary action there is none of; #7913 swaps its label for ✅ / ❌ glyphs; #24884 is a
  drag gesture. The stock `DropdownMenu`, then the house `ConfirmSubmit` in controlled mode.
- **Return… on a proof pack (W5-L4, `index/_components/pack-return.tsx`).** #7913 and #24884 again; none takes a
  reason. The stock `Button` and `Textarea` inside the house confirm.
- **Consent or refuse (W5-L4, `components/provider/consent-forms.tsx`).** #26522 and #8888 are icon pairs with
  micro-interactions; #24840 an avatar dropdown; none takes a reason. Stock `Button` and `Textarea`; "Refuse in
  writing…" opens the reason in place, with what refusing does said above it.
- **The decline reason on a sign-up (W5 closing gate, `components/compliance/waitlist-decision.tsx`; SECURITY-R2
  SEC2-046, hand-off H-12).** #27907, #25148, #25080, #25072 are selects bound to react-hook-form or TanStack Form
  (neither is in the lockfile); #14305 is HeroUI's (a second primitive set); #276 and #25127 re-ship
  `components/ui/select.tsx`. The same native `<select>` the business-check and unusual-activity forms in that
  folder already use, no option preselected.

Carried and still in force: #28284 row anatomy (Wave 2), #25162 key-value list, #23696 / #23699 ⋯ patterns, #25163
audit log (short admin lists only, Wave 6). Rejected earlier and not re-opened: #8242, #22168, #24840, #24943, #24959,
#27135's colours, #29266.

### Wave 6 records (26 Sep 2026, W6-R; w6-staff-merges.md §11)

Searched through the MCP; nothing installed; no AI generation. The design's six searches (A6 §11) stand as recorded
there — the settings-style accordion (#1530, #24849, #5553, #29251, #31351, #3219, #19548, #27107: the house `<Fold>`),
the people search (#28871 pulled and rejected; #31848, #7455, #25159: LP-3's search kept), the audit table (#29266,
#25163 kept for short lists, #28483, #10635, #230, #24949, #23604, #26969: the copy-hash button hand-written), the view
switch (#24423, #23552, #18835, #24931, #31280, #26923, #14467, #5051: the house `PageTabs`), the record sheet with
parts (#425, #25010, #28385, #24959, #28473, #11638, #953, #29984: `RouteSheet` + `PageTabs` with `part=`) and the
rates history switch (pricing cards only: `components/app/history-switch.tsx` over the stock `switch.tsx`). What each
lane searched before it composed:

- **W6-C0.** The history switch: only other switch primitives, novelties or coloured-edge cards came back; it composes
  the stock `Switch`.
- **W6-L1 (desk).** Three searches — the provider sheet's people list, "Log an update ▾" and the weekly review table —
  returned stock duplicates, number boxes, portal modals and split buttons; everything composes house components
  (`DataTable`, `RouteSheet`, `ConfirmSubmit`, `MoreMenu`, `Fold`, `KeyValueList`).
- **W6-L2 (compliance).** The member file's parts and the examiner tables: the house `ComplianceTable` over the stock
  table, `PageTabs` for the parts; nothing installed.
- **W6-L3 (admin, regulator).** "roles matrix", "search form" and "copy button": nothing fits the house rules (the
  reasons are in each file's header); the copy-hash button is `components/admin/copy-hash.tsx`.
- **W6-L4 (index, provider).** The folds, the day sheet and the form sheets compose `Fold`, `RouteSheet`,
  `ConfirmSubmit` and `KeyValueList`; nothing installed.
- **W6-R.** Deleted `components/app/kanban.tsx`, `components/desk/deal-board.tsx` and the gallery's Kanban demo (the
  deals board is a table), and the components only the retired pages drew: `components/desk/{desk-link,desk-toolbar,
  friday-editor,leads-table}.tsx`, `components/compliance/{kind-rows,terms-check-sheet}.tsx` and
  `components/index/key-value-list.tsx`. Hand-written: the single-view label (`shell-data.ts`, data, no markup).

### Round 3 · Stage 3 records (9 Oct 2026, lane C; the People page per experience, departments)

Searched through the MCP; nothing installed; no AI generation.

- **The role picker (`components/settings/role-picker.tsx`).** Searched "role picker radio cards" and "selectable
  cards radio group": #28351 "Icon Card Radio Group" and #34718 "Choicebox" were pulled and rejected — each hard-codes
  its demo items, marks the chosen card with a coloured border (a coloured edge, §9), and installing either would
  overwrite the stock `components/ui/radio-group.tsx`. House code reuses #28351's card-grid PATTERN over the stock
  `RadioGroup`, `Card` and `Separator` and the house `Fold` ("More roles…"): the chosen card is the solid fill
  (`bg-accent-ui`), never a line; the radios post `role`, exactly what the select posted, so the actions are unchanged.
  Hand-written on purpose, recorded here as the named deviation.
- **The department chips (`components/settings/department-chips.tsx`).** The house `<ChipLink>` row (the current chip a
  solid fill), the filter in the URL (`?dept=`); no search was needed beyond the chip row the toolbar already had.
- **The commitment's department (`components/register/commitment-department.tsx`).** Searched "inline select with save
  button form row" and "editable key value detail row select": #29832 "Select With Submit Button" is the exact
  composition and the house already has it — the native `SelectField` (works with JavaScript off) beside the stock
  outline `Button`, as Settings › People's department form draws it. Composed from those two; nothing installed.
- **Deleted.** `InviteForm` and `ChangeRoleForm` in `components/auth/settings-forms.tsx` (the select, then W4-L2's role
  rows): the People sheets draw `PresetInviteForm` / `PresetChangeRoleForm` over the presets and nothing called the old
  pair.

### Round 3 · Stage 4 and 5 records (10 Oct 2026, lane E; copied from the file headers)

Searched through the MCP; nothing installed; no AI generation.

- **The Sell ticket (`components/market/sell-flow.tsx`, Stage 4).** Searched "single-step order form" (#4883, #28569,
  #9660, #8281, #7974, #7053: multistep forms, a questionnaire, a checkout card), "trade ticket" (#27122 a swap ticket,
  #22433, #6492, #7644, #31044 event and flight tickets, #27124 a trade journal table), "sell order entry form price
  quantity total" (#20055, #28589 steppers; #36084, #29356 checkout summaries; #24942 an add-on selector with a live total)
  and "multi-select toggle chips" (#26775, #35008 dropdowns; #35042 a chip group; #29206 a toggle group). None is a single
  sell ticket: the tickets are decorative cards, the checkout summaries a fixed cart, and the chip groups animate a check
  the stock `ToggleGroup` already draws. So it is glue over stock parts (`Input`, `InputGroup`, `RadioGroup`,
  `ToggleGroup`, `Select`, `Textarea`, `KeyValueList`, `<Figure>`, `<Money>`, `<Fold>`), hand-written and said so.
- **The Buy sheet (`components/market/bid-button.tsx`, Stage 5).** Searched "checkout sheet" and "one-step checkout"
  (#7053, #36084, #8339, #109, #25010, #26142): each is a card of fixed sections with integer-cent money. Taken from
  them: #7053's sections-then-footer-total and #36084's rule that an amount not yet known is said in words, never a
  false zero. Hand-written in the house components for the money and the tick.
- **The role picker (`components/settings/role-picker.tsx`, Stage 3).** Searched "role picker radio cards" and
  "selectable cards radio group": #28351 and #34718 pulled and rejected (hard-coded demo items, a coloured border on
  the chosen card, and a reinstall of `components/ui/radio-group.tsx`). The grid pattern is #28351's, built over the
  stock `RadioGroup` and `Card`; the chosen card is a solid fill. Same record as the Stage 3 entry above.
- **The statement sheet (`components/desk/statement-form.tsx`, Stage 5).** The file and its sheet's header record no
  catalog search, because none was made while it was built. Lane E searched afterwards (10 Oct 2026, Stage 6),
  "sign and attest statement confirmation form" and "document signature approval panel". It found signature pads
  (#26945, #6141, #6138, #35053), sign-in and sign-up cards, AI approval cards (#23595, #23792) and a consent gate with
  checkboxes (#24989). None fits, because the statement is signed with one press under the session, with no drawn
  mark, no checkbox and no choice to make. So the sheet stays the house `DeskForm` with one `SubmitButton`. Nothing
  was pulled or installed.

### Round 3 · Stage 2, 6 and 7 records (10 Oct 2026, lane B; copied from the file headers)

Searched through the MCP; nothing installed; no AI generation. Together with the Stage 3, 4 and 5 records above these
are every catalog search the file headers record for the round: the role picker, the Sell ticket, the Buy sheet and the statement sheet are
above; the Prices table, the contact form, the follow switch and the bootstrap sheets are here.

- **The Prices table (`components/index/published-table.tsx`, Stage 2).** Searched "market prices table list with row
  links" (9 Oct): #20110 "Market Watchlist" marks the selected row with an accent rail (a coloured edge, §9) and draws a
  sparkline per row, which would rank series whose units are not comparable; #29424 and #27124 are dashboards. None fits.
  The table is the front door's own, extracted unchanged so `/` and Prices (`/series`) can never name a series two ways:
  the house `SimpleTable`, `<FigureCell>`, `<StateChip>`, the whole row a link.
- **The contact form (`components/auth/lead-form.tsx`, Stage 6).** Searched "contact form" (#35258 a two-column section
  with its own header and contact details; #27904 centred, with trust badges; #4741; #25224 a brand marquee; #26911
  "Centered Contact Form", pulled and read) and "waitlist form" (#2276, #3073, #20047, #7230, #9534: an email box with a
  countdown, avatars or an animated hero). #26911 brings its own heading and lede, a `rounded-full` button, a client-only
  `onSubmit` that sends nothing, and a registry payload that overwrites `components/ui/{button,input}.tsx`; the others
  restyle `<AuthCard>`, whose card already carries the h1. So the form is composed from `components/ui` (`Input` through
  `<Field>`, `Textarea`, `RadioGroup`, `Card`, `Separator`), and its "I want to…" chooser is the sign-up form's own copy of
  #28339 "Radio Group in Card with Separators": rows in one stock `Card`, the selected row a solid fill, no coloured edge.
- **The follow switch (`components/market/follow-switch.tsx`, Stage 6).** Searched "follow toggle notify me switch" and
  "watchlist switch settings row": #29793 "Switch List Card", pulled and read, taken as a PATTERN only (its payload ships
  its own card, label, separator and switch primitives and would overwrite `components/ui/**`, rule 16); #26523
  "Notification Settings Field", the row `DigestSwitch` already follows; #22252 "Market Watchlist", a price table with an
  accent rail (banned). So it is the stock `Switch` and `Label`, unmodified, label first; **Got it** is the stock ghost
  `Button`.
- **The bootstrap sheets (Stage 6).** Admin › Organisations › Create organisation
  (`app/[locale]/(staff)/admin/_sheets/org.tsx`), Admin › Rules › Add instrument rule (`.../_sheets/rule.tsx`) and the index's New
  series (`app/[locale]/(index)/index/series/page.tsx`): searched "create organization form in a side sheet"
  (shadcnspace sheet-01, cnippet-dev v-sheet-1 and v-sheet-7). Each result is the stock shadcn `Sheet` with labelled
  inputs, which `<RouteSheet>` and `<IndexFormSheet>` already are. Nothing installed.
- **Run every job now (`app/[locale]/(staff)/admin/tools/page.tsx`, `run-all-jobs.tsx`, Stage 1 and the walk fixes).**
  Searched for an action row ("Item Action List", "Basic Item"): the page's own `Fold` and `AdminForm` already are that row.
  Nothing installed.
- **The commitment's department (`components/register/commitment-department.tsx`).** #29832 "Select With Submit Button" is
  the exact composition and the house already has it (`SelectField` beside the stock outline `Button`); composed, not
  installed. Same record as the Stage 3 entry above.
- **The Enquiries view and sheet (`app/[locale]/(staff)/desk/_views/enquiries.tsx`, `_sheets/enquiry.tsx`,
  `components/desk/enquiry-forms.tsx`, Stage 6), searched after the fact (10 Oct 2026, Stage 7).** Built without a search;
  the search was made at Stage 7, before the round closed, through the MCP (search only; nothing pulled or installed).
  "inbox table of contact messages with status": #9048 "Contacts Table With Modal" (row checkboxes, a connection-strength
  meter, follower counts, CSV and JSON export, the record in a modal rather than a sheet); #25152 "Filterable Invoices
  Table" and #22187 "Invoice History Table" (row checkboxes, bulk actions, status badges painted by the component, which
  `<StateChip>` alone may paint, CLAUDE.md rule 6 and ADR-0010 §7); #25160, #22164 and #24936 are payment, invoice and
  settings tables. "message detail side sheet with reply and mark as handled": #28625, #31661, #28568, #29393 and #30730
  are chat-bubble threads, and #26900 and #35077 are comment threads with reactions and mentions; an enquiry is one
  message the desk answers from its own mailbox (`mailto:`), so it has no thread to draw; #364 is a dialog. None fits. The
  three files stay as built: the house `DeskTable`, `DeskSheetFrame`, `DeskForm`, `KeyValueList` and `StateChip`, as
  every Desk view and sheet is. Their file headers do not carry these ids yet; the next change to those files adds them.

### Round 3 · Stage 10 records (10 Oct 2026, lane A; the landing page, `/` signed out)

Searched through the MCP (`mcp__plugin_21st_21st__search`, then `get_component`), 10 Oct 2026; the ids are the plan's
appendix (LANDING-PLAN.md, approved "as planned" by the founder) and were not re-litigated. No AI generation. Four
catalog pieces, three of them installed:

- **`felipemenezes098/hero-05` #19075 "Editorial Hero" — installed.** Search "editorial hero asymmetric headline tagline":
  #19075, #19077, #19074, #5156, #5260, #4582, #7035, #10444. `components/ui/hero-05.tsx` is the MCP payload byte for
  byte (it matches the author's own registry, `ui.flexnative.com/r/hero-05.json`, apart from 21st's import path and
  default export). Its `hero-05-utils/cta.tsx` is NOT in the MCP payload and the 21st registry answers 403 to the expired
  CLI login, so it was taken from the author's registry (`ui.flexnative.com/r/cta.json`, the `@flx/cta` item hero-05
  depends on), then edited as the Named deviations row says. Needs `react-wrap-balancer` (pinned 1.1.1, ADR-0001) and
  `motion` (already installed). Used by `components/landing/hero.tsx` with `variant="compact"`, `landscapeImage=""` (no
  image, no request), `animation="none"`, the secondary CTA never enabled (its default `link` variant underlines). D2:
  the wrapper sets `--font-serif: var(--font-body)`, so the author's `font-serif` is the house sans; the file is untouched.
  `.catalog` on the wrapper (ADR-0007). The 44 px target (plan §4) is the named deviation C3: the catalog's largest
  size (`lg`) draws the stock Button at 36 px, so the CTA object carries `className: 'h-11'` and nothing else (landing plan
  §4, approved 10 Oct 2026; orchestrator decision 10 Oct 2026; the Named deviations row above) — amended 11 Oct 2026
  (Round 4 · D4) to `h-11 rounded-lg`, the control radius, and nothing else.
- **~~`kevingirelli/marquee` #35200 "Marquee" — installed; one edit, C4 (the Named deviations row: `data-marquee-direction`).~~ RETIRED 17 Oct 2026 (landing part
  4, lane L4-BAND, the part 4 records below): `components/ui/marquee.tsx`, `components/ui/marquee-utils/use-in-view.ts`, its
  wrapper `components/landing/band-marquee.tsx` and the band `components/landing/published-band.tsx` are deleted, and the
  `--animate-marquee-x/-y` properties and the two `@keyframes marquee-*` are out of `app/globals.css`;
  `components/ui/marquee-utils/use-media-query.ts` stays, because the hero and how scenes import it. The band is gone: the
  hero's bento shows the published index. This bullet stays, struck, as the record of the install.** ~~Search "marquee pause on hover reduced motion":
  #19091, #23537, #35200, #20147, #18221, #27529, #1423, #10277. `components/ui/marquee.tsx` is the MCP payload byte for
  byte but for C4 (otherwise identical in code to the author's `KevinGirelli/corsair-ui` `registry/default/ui/marquee.tsx`; 21st reformatted it).
  Its two hooks are not in the payload: `components/ui/marquee-utils/use-in-view.ts` and `use-media-query.ts` are the
  author's `registry/default/hooks/*.ts` as published on GitHub (main, 10 Oct 2026), unedited. Its registry item's
  `cssVars.theme` and `css` (`--animate-marquee-x/-y`, `@keyframes marquee-x/-y`) are in `app/globals.css`'s
  `@theme inline` block as shipped. Wrapper: `components/landing/band-marquee.tsx` (`data-landing-band`, `data-paused`
  as data only; `motion-safe:` keyframes, so reduced motion is a still hand-scroll region — the author's own behaviour).~~
- **~~`danielpetho/stacking-cards` #25275 "Stacking Cards" — installed, no edits.~~ RETIRED 17 Oct 2026 (landing part
  2, lane L-HOW, the part 2 records below): `components/ui/stacking-cards.tsx` (sha256
  `f128c307c2ddb8afd3fecdf3a9d45d749428df5d193825caea36a5e2c6822791`, the payload as installed), its wrapper
  `components/landing/step-stack.tsx` and `components/landing/how-it-works.tsx` are deleted; this bullet stays, struck,
  as the record of the install.** ~~Search "stacking cards scroll": #25275,
  #2834, #25296, #9813, #21516, #2093, #26717, #33309. `components/ui/stacking-cards.tsx` is the MCP payload byte for
  byte. Wrapper: `components/landing/step-stack.tsx`, which passes `scaleMultiplier={0}` under reduced motion (the plan's
  install table: reduced motion comes from props). The demo's images and colours are not used.~~
- **Budget note (plan §7 "Lighthouse-ish": about 60 KB gzipped of new JavaScript).** `/` now ships `motion/react`
  through hero-05 (even with `animation="none"`) and stacking-cards; a catalog file cannot drop the import (rule 16).
  Estimated 10 Oct 2026 without a Next build (esbuild, tree-shaken, minified, `NODE_ENV=production`; react, next and
  the house modules external): hero-05 + cta + stacking-cards + react-wrap-balancer + the `motion` subset they import
  (`motion`, `useReducedMotion`, `useScroll`, `useTransform`) is about 47 KB gzipped, the motion subset alone about
  44 KB. Inside the budget on this estimate; the production chunk sizes are read at the end-of-round gate, and a
  reading over about 60 KB is a founder decision (hand-written hero or band), not a lane fix.
- **~~`mohammadshehadeh/faq-05` #26656 "FAQ Two Column" — LAYOUT ONLY, nothing installed~~ REMOVED 17 Oct 2026 (landing part
  5, lane L5-Q, the part 5 records below): the founder — below the readers only the closing; the file
  `components/landing/questions.tsx` is deleted. This bullet stays, struck, as the record.** ~~(founder D5). Search "faq two
  column": #26656, #26910, #27103, #27097, #27102, #2207, #13936, #29476. `components/landing/questions.tsx` carries the
  author's two-column grid, neutral hairlines and spacing; the items are the house `<Fold>`. Not taken: its Radix
  accordion (`hover:underline`, closed content unmounted), its 10 px uppercase mono eyebrow, its serif headline, its intro.~~
- **Hand-written on purpose** (the plan's table: no catalog piece fits without an icon tile, a number box or a line as a
  marker — #26891, #26902, #19863, #26901, #18898, #9594, #4517 and the rest rejected in the plan's appendix):
  "Who it is for" (`components/landing/who-for.tsx`: type and `<InlineLink>` in Stage 10; rebuilt 17 Oct 2026, part 3 records; redesigned 17 Oct 2026 — three shapes and the stock outline Button as its doors — part 3b records), ~~"What we never do"
  (`components/landing/never-band.tsx`: in Stage 10 an inverted band, `clip-path: ellipse()` on a layer of its own and a
  link drawn like `<InlineLink>` in the inverted ink; rebuilt 17 Oct 2026 as the page's second dark island — the four
  promises as lit lines, the stock outline Button as its door — part 4 records)~~ **(removed 17 Oct 2026, part 4: the
  founder, "not a necessary part on a landing page"; the file is deleted — part 4 records)**, the closing door
  (`components/landing/closing.tsx`) and the first-party `<Beacon>` (`components/landing/beacon.tsx`, renders nothing).
- **Not used:** `kinfe123/jelly-animated-hero` stays on disk unused (its CDN image and MP4 are blocked by CSP), so the
  "public landing hero" row in the table above is now `felipemenezes098/hero-05`. `kevingirelli/newsletter` #35256 is not
  installed: the weekly prices email is NOT NOW (founder D3, 10 Oct 2026).

### Round 4 · landing rebuild records (14 Oct 2026, Part 1, lane L1-HERO; the header and the hero)

Pulled through the MCP (`mcp__plugin_21st_21st__get_component`), 14 Oct 2026; the ids are the Part 0 catalog audit's
(`work/landing/part-0/catalog-audit.md`). No AI generation, no shadcn CLI (its login answers 401). Two installs:

- **`ibelick/text-roll` #56 (component 1106) "Text Roll" — installed, no edits.** `components/ui/text-roll.tsx` is the
  payload's `component.componentCode` byte for byte (sha256 `9e02885baec4688cc2e8764434e83e6bb48abe1a9814367e9142f759e8592ffd`).
  Needs `motion` (`motion/react`, already a dependency); no registry dependency. It has no reduced-motion escape of its
  own and starts letter i at i × 0.1 s, so the house wrapper `components/landing/hero-title.tsx` renders the plain
  string under `prefers-reduced-motion: reduce` (`useMediaQuery`, marquee-utils) and passes `getEnterDelay` /
  `getExitDelay` that step every letter of the line at most 0.02 s apart, across word boundaries, so the roll has
  finished at about 1.5 s; duration and exit lag stay the catalog's (0.5 s, 0.2 s). One `inline-block
  whitespace-nowrap` group a word with a literal space between groups, so a line breaks only between words. The
  wrapper imports the catalog file, never `motion` (landing-truth (c)). It reaches the page as hero-05's `title`
  through C5 (the Named deviations row above).
- **`ruixen.ui/tilted-grid-hero` #36749 (component 20596) "Tilted Grid Hero" — installed, no edits.**
  `components/ui/tilted-grid-hero.tsx` is the payload's `component.componentCode` byte for byte (sha256
  `830cd1b39bb8e6fc02f137819f8e829edc3b296cc9f53c8a99aecf62b2946cd5`); no npm or registry dependency; it imports `cn`
  from `@/lib/utils`, which re-exports the house `cn` (`lib/cn.ts`), so that is no deviation. CSS keyframes and one
  ResizeObserver; the band is `aria-hidden`; its images come from props (same-origin files). The demo's R2 CDN images
  and its `border border-border` frame are demo code and are not used. Wrapper: `components/landing/screen-band.tsx`
  (`.catalog`; `data-landing-hero-band`, `data-motion-paused`; the stock ghost Button for Pause).

**Round 4 · landing rebuild (14 Oct 2026) — what the hero is now.** The first screen shows the product.

1. A landing-only frame, `components/landing/landing-frame.tsx`, reproduces `<SignedOutFrame>` attribute for attribute
   — the skip link, the header, `main#main[data-landing]`, `<SiteFooter>` with the frame's labels, `data-template="card"`
   on the root — with its own header, `components/landing/landing-header.tsx`: the brand's own Solid lockup file
   (§9: `lockup-solid.svg`, the Solid mark + the wordmark "exchangeof.ai" in the brand's letterforms, the README's
   primary lockup and site-header file; its reversed twin under `dark:`); from `md` three plain links in the `<InlineLink>` idiom
   without arrows (How a transfer works → `#how`, Prices → `/series`, ~~Questions → `#landing-questions`, the questions
   heading's id — `questions.tsx` carries no `id="questions"`~~ **the third link is Who it is for → `#who` since 17 Oct 2026,
   part 5: the questions section is removed, the file is deleted; struck, not removed — part 5 records**); and the ghost Sign in exactly as `doors="signIn"` draws
   it. No filled button, no theme toggle, not sticky, no blur. The lockup is 24 px tall (the file is 320 × 49, so
   157 px wide); its mark-to-wordmark ratio (x-height × 1.4) and gap (half the mark's width) are the brand file's own.
   Only the Solid mark appears on the page (the favicon is Solid too): the README's hard rule is that Solid and Open
   never share a surface. **Amended 16 Oct 2026 (part 1e, the founder's pick):** the header draws the reversed OPEN
   lockup at 32 px and is the page's only brand element; the Solid mark stays the favicon, on the browser's own
   surface, so the rule holds (the part 1e first-scroll records). The header's links are 44 px tall, the landing's target size.
2. hero-05 as before (C1–C3 untouched; Request access is still the page's one filled button), its h1 rolled in (C5).
3. Under it ONE `<TiltedGridHero>`: the eight `HERO_SCREENS` (`lib/landing/screens.ts`, the shots lane's contract —
   real screens of the built product on sample data, the app shell cropped off) in the page's language and in the
   theme the page is PAINTED in: `components/landing/use-effective-theme.ts` reads the `data-theme` stamp, else
   `prefers-color-scheme`, so the band never shows a dark product on a light page. The images are themed sets, two a
   locale. Calm settings: a tile every 6 s, a 40° curve, the row on the band's centre line, tiles 62% of the band's
   height at the screens' own aspect (1184 / 754), 12% fade at each end. On `lg` the hero section is a two-row grid at
   least the first screen less 40 px tall — the text in the `auto` row, the band in the `minmax(0,1fr)` row, growing to
   fill it (at most 46svh) above its caption row — so Request access and the band's Pause both end inside the first
   screen at 1440×810; below `lg` the band is `40svh`, after Request access in DOM order.
4. A stranger with no theme cookie gets the system theme: `readTheme(cookie, fallback)` (lib/theme.ts), and the root
   layout passes `system` when the request carries no Better Auth session cookie (`SESSION_COOKIE_NAMES`). Light unless
   the operating system asks for dark (the `dark` variant's second arm already paints that); signed-in people keep the
   dark ground. A te-theme cookie still wins for anyone.

**Why the Pause control and the one rule in app/globals.css.** A band that moves for more than five seconds beside other
content needs a way to pause it (WCAG 2.2.2). The catalog moves each tile with an inline `animation` shorthand, and no
stylesheet rule outranks an inline declaration without `!important` — which is also why the catalog's own
`@media (prefers-reduced-motion)` pause never takes effect here. Rather than edit the catalog file, the wrapper sets
`data-motion-paused` whenever the band is not moving — the reader's Pause (the stock ghost icon Button at 44 px,
`aria-pressed`, a constant name "Pause the screens"; its icon and `title` say Play while it is pressed, because a
toggle's name never changes), the pointer over the band, focus inside it, the band off screen (`useInView`), or reduced
motion — and ONE rule next to the reduced-motion block holds every tile: `[data-motion-paused] * {
animation-play-state: paused !important; }`. An explicit Pause wins until Play. Under reduced motion the global block
also collapses every duration, so the band is a still and no Pause is drawn. Held by e2e/journeys/landing.spec.ts (d)
and (i); measured in no browser in this lane (no server, by brief).

### Round 4 · landing part 1c records (16 Oct 2026, lane L-HERO; the openhome-literal first screen)

The founder's direction of 16 Oct 2026, "openhome-literal": the first screen translates openhome.com's hero with our
own subject (work/landing/references/openhome/capture.md) — a dark stage, one centred h1 whose letters light up in a
shuffled order, one line, one call to action, and under them an animated pixel figure; the first scroll is the part-1
shortlist's §3 composition unchanged (work/landing/catalog/SHORTLIST.md), with the glass hero (#30015) replaced by that
first screen. #30015 was never installed. Pulled through the MCP (`mcp__plugin_21st_21st__get_component`), 16 Oct 2026;
no AI generation, no shadcn CLI. Two installs and **one edit, C6** (the Named deviations row above):

- **`unlumen/matrix` #24868 (component 12103) "LED Dot Matrix Display" — installed; one edit, C6. RETIRED THE SAME
  DAY (part 1d, below): `components/ui/matrix.tsx`, `components/landing/index-matrix.tsx`, `lib/landing/matrix-frames.ts`
  and `tests/unit/landing/matrix-frames.test.ts` are deleted; this bullet stays as the record of what was installed.**
  `components/ui/matrix.tsx` was written as the payload's `component.componentCode` byte for byte (sha256
  `9e1bd111cfcf411d41407c327f7c705cab955c112a3dbbae2ef2ef13d7503961`), then C6 added three trailing
  `// lint-enums-allow` comments and nothing else (sha256 on disk
  `31dc97d12a7afe9dac858f050ae07586f6f00233cd809b1c4fbbf5cb745cd6b9`); no npm or registry dependency; it imports `cn`
  from `@/lib/utils` (the house `cn`, no deviation). SVG pixels, a radial fill and a faint per-pixel glow on lit
  pixels — a glow on a data mark, never on a container (§9). Its root is `role="img"` with `ariaLabel`. Wrapper:
  `components/landing/index-matrix.tsx` (`data-chart`, `data-landing-figure`): 24 rows, as many columns as the box
  fits (10 px pixels with 3 px gaps from `md`, 6 with 2 below), frames from `lib/landing/matrix-frames.ts` (one column
  a day of the frozen sample's OpenAI GC index, lit from the bottom, the top pixel at 1 and the rest at 0.5 — the file
  glows and enlarges only a pixel above 0.5, so only each column's cap glows), drawn
  in column by column over two seconds at 24 fps from 1.6 s after navigation and held (`loop={false}`); under reduced
  motion the last frame as a still (`pattern`). Two things are set on the WRAPPER, not the file: `palette` is
  `{ on: var(--landing-stage-2), off: var(--landing-stage-3) }`, and because the file paints an off pixel from
  `--muted-foreground` (at its own 20 %, 10 % on a dark page) and never reads `palette.off`, the wrapper points
  `--muted-foreground` at `--landing-stage-3` on its own element — a theme variable on our element, the D2
  precedent. Not used: its digit, chevron, loader, pulse, wave, snake and VU presets; the demo (an image-to-frame
  tool with sliders and an upload button) is demo code.
- **~~`youcefbnm/hero-gallery-scroll-animation` #1849~~ (component 1670) "Hero Gallery Scroll Animation" — installed, no
  edits. RETIRED: installed 16 Oct, retired the same day: its whole-layer scale read as a slide transition (part 1e,
  the first-scroll records below). `components/ui/hero-gallery-scroll-animation.tsx` is deleted; struck, not removed:
  this bullet stays as the record of what was installed.** `components/ui/hero-gallery-scroll-animation.tsx` is the payload's `component.componentCode` byte for byte
  (sha256 `ec19fafbddd9fda3937f3701bd2ad8cd08d2a224a0db0315256953f070ad59a1`); the payload is one file (no
  `filesWithRegistry`); it needs `motion` (`motion/react`) and `class-variance-authority`, both already dependencies.
  Composition (`components/landing/hero-scene.tsx`, `'use client'`): a `ContainerScroll` track (`h-[240vh]
  md:h-[300vh]`); the hero layer in `ContainerScale` (scales 1 → 0 and fades over progress 0–0.5, `fixed` until 0.6;
  the file spreads the caller's `style` last, so `{ width: 100%, height: 100dvh }` overrides its `size-fit` — a prop,
  not an edit); a sticky `BentoGrid` (`sticky top-0 h-svh w-full gap-4 p-4`) of five `BentoCell`s, each `rounded-2xl
  bg-card overflow-hidden` and nothing else (no border, ring or shadow; the demo's `shadow-xl` and its underlining
  `link` Button are demo code). While the stage still covers the bento (progress under 0.5) the grid is `inert` and
  `aria-hidden`, read from a passive scroll listener in the house file (no `motion` import). The file has no
  reduced-motion handling, so the wrapper owns it: under reduced motion the static tree — the hero content in normal
  flow, then the five tiles in the catalog's `BentoGrid` (a plain div with its class strings) holding plain divs,
  because `BentoCell` and `ContainerScale` throw outside `ContainerScroll`. Without JavaScript a `<noscript>` rule puts
  the fixed layer back in the flow. The tiles (`components/landing/hero-tiles/*`, lane L-TILES) are rendered by the
  page on the server and handed to the scene at both layouts.
- **Hand-written on purpose: the five hero tiles (`components/landing/hero-tiles/*.tsx`, lane L-TILES, 16 Oct 2026).
  FOUR OF THEM RETIRED 18 Oct 2026, part 8 (~~`consent.tsx`~~, ~~`audiences.tsx`~~, ~~`ticket.tsx`~~, ~~`quotes.tsx`~~):
  the founder — the screen after the hero repeated what the page explains later; the files deleted. Struck, not
  removed: this bullet stays as the record of the searches. `index.tsx` stays on disk (its unit test renders it); the
  bento's second cell is now the providers tile (the part 8 records).**
  Each file's header carries its own catalog search; the ids, in one place: `index.tsx` — "stat tile big number bento
  cell typographic": #25311 Stats Bento (hard-coded copy and numbers, `border border-border` cells, uppercase labels, a
  bar sparkline = a second chart), #18898, #26904, #9594, #4517, #6541, #622, #1197 (whole grids with their own cells,
  icons and shadows — #1849 already owns the grid), #9658 Analytics Bento (a chart card); ~~`consent.tsx`~~ (retired,
  part 8) — "signed consent approval document card": #29982 OAuth Consent Card, #23595 / #36498 / #23792 / #26580
  approval cards, #24989, #7325, #6492 (every one an interactive request with controls); ~~`audiences.tsx`~~ (retired,
  part 8) — "large words audience list typography bento": #26698 Stack Tower, #4176, #15551 (motion that hides names),
  #10470 / #25310 / #6541 (grids); ~~`ticket.tsx`~~ (retired, part 8) — "transaction ticket receipt card seller buyer":
  #6492 Ticket Confirmation Card (digits and a barcode wider than 120 px = a second chart), #27122 Swap Ticket (inputs),
  #9038, #22433 / #35500 / #31044 (3D tilt, glare, halftone), #31601, #7759; ~~`quotes.tsx`~~ (retired, part 8) —
  #29968 Depth Chart, #27124, #20110 Market Watchlist (a sparkline per row and an accent rail), #28470 / #20107, #16240,
  #26309, #28378 / #8374 / #3034 / #8282 (plans and sliders). Nothing draws one fact in a given cell without a chart, a
  border, a coloured rail or controls, so each tile is house type on the cell's fill.
- **Hand-written on purpose: `<LitLetters>` (`components/landing/lit-letters.tsx`), the hero's h1.** openhome's
  headline reveal (SplitText letters in a shuffled order, each from opacity 0, no colour and a 30 px glow to solid,
  0.5 s quad-in, 0.02 s apart, from 1.2 s). Searched 16 Oct 2026 ("text reveal letters shuffled order glow blur to
  solid on load", and the orchestrator's list): #27105 Text Blur Reveal, #3170 Blur Text Effect, #18544 Blur Reveal,
  #19228 Blur In Text, #26072 Glow Text Reveal, #26077 Flickering Text, and in the same search #23571 Text Reveal,
  #21959 Shutter Text, #23864 Blur Out Up, #18593 Random Letter Swap, #19242 Hyper Text, #27425 Reveal Text, #27522
  Text Shimmer. Rejected because none lights the letters in a shuffled order from a glow: most are scroll-triggered or
  run left to right, #18593 swaps letters on hover, #19242 scrambles characters, #27522 loops a highlight band, and
  several import `motion` (which house code under components/landing/** may not). The house piece is markup plus one
  CSS rule — `@keyframes landing-lit` and `.landing-lit > span > span` in app/globals.css, inside `@media
  (prefers-reduced-motion: no-preference)` — with each letter's `--lit-delay` from a deterministic shuffle seeded by
  the title (server and browser agree), one no-wrap group a word, the letters `aria-hidden` and one `sr-only` copy
  naming the h1. No JavaScript.
- **The stage palette** is five variables defined once in app/globals.css `:root`, `--landing-stage-0..4` (ground,
  ink, the brand's light tint from the reversed lockup's mark, a neutral for off pixels, muted ink). The stage is dark
  in both themes; the bento's tiles follow the page's theme (`bg-card`) — until part 1e, where the whole section,
  bento included, is one dark surface (`data-theme="dark"` on the section; the part 1e first-scroll records). The stage maps the stock tokens its children
  read (`--foreground`, `--muted-foreground`, `--primary`, `--primary-foreground`) onto them on its own element, so
  Request access — the stock Button `asChild` over the locale Link, `h-11 rounded-lg`, the page's one filled button —
  is a light fill on the dark ground with the Button file untouched. `--landing-stage-2` carries hue and is named in
  `HUED` (tests/perimeter/no-coloured-edges.test.ts), so an edge drawn in it fails.
- **The header is an overlay** (`components/landing/landing-header.tsx`): `absolute inset-x-0 top-0 z-30`, no fill,
  no hairline, the stage's ink, the REVERSED Solid lockup in both themes (one image now, `data-brand-mark="dark"`; since part 1e the reversed Open
  lockup, 32 px tall — the part 1e first-scroll records),
  fading in from 500 ms over 500 ms (`motion-safe:` tw-animate-css classes; none under reduced motion). The frame's
  root is `relative` and `<main>` starts at the top, so the stage runs under the header; every <SignedOutFrame>
  contract piece stays (the skip link, `main#main[data-landing]`, `data-template="card"`, the footer's legal line).
- **Retired from the landing, kept on disk unused** (the `jelly-animated-hero` precedent): `felipemenezes098/hero-05`
  (`components/ui/hero-05.tsx`, `components/ui/hero-05-utils/*` — its C1–C3 and C5 rows above stay as the record),
  `ibelick/text-roll` (`components/ui/text-roll.tsx`) and `ruixen.ui/tilted-grid-hero`
  (`components/ui/tilted-grid-hero.tsx`). The house files that drew them are deleted: `components/landing/hero.tsx`,
  `hero-title.tsx`, `screen-band.tsx`, `use-effective-theme.ts`, and `tests/unit/landing/hero-title.test.ts`.
  `lib/landing/screens.ts`, the screens under `public/landing/screens/`, the `landing.hero.screens.*` and
  `landing.screens.*` messages and the `[data-motion-paused]` rule in app/globals.css have no reader left on the
  landing; they are not this lane's to delete.

### Round 4 · landing part 1d records (16 Oct 2026, lane L-CHART; the hero chart grown from the Open mark)

**Superseded 16 Oct 2026, part 1e** (the part 1e chart records below): the same file now draws candlesticks, stick by
stick, and the caption speaks plain words. What follows is the record of part 1d as it stood.

The founder, 16 Oct 2026: "hero is too heavy so it's lagging. Also the graph is a good idea I think but it should be
fitting the width of the screen so it will be a part of user's computer and feel better. Also that graph be better
suiting price graph and earning themes." And, of the Open mark (exchange-of-ai-logo/mark-open.svg): "that is our logo
looking like a graph. Which also symbolizes the letters T and E sideways. maybe you can make some design with turning
that to a graph and animate it". The lag was measured (work/landing/perf/before-matrix.json, scripts/landing-perf.ts at
1440 × 900): 2,359 DOM nodes in the hero, 2,220 of them SVG and 92 with an SVG blur filter, 1.4 s of main-thread CPU
in the first 6 s (152 layouts) while the matrix re-rendered 24 times a second, and the whole field transformed on every
frame of the first scroll.

- **Retired: `unlumen/matrix` #24868 — installed 16 Oct 2026 (part 1c), replaced the same day by the canvas chart:
  its 2,220 SVG elements and 92 filters lagged the first scroll.** Deleted, not kept unused (unlike the
  `jelly-animated-hero` precedent, nothing on the landing or in the product reads it): `components/ui/matrix.tsx` (the
  catalog file, C6 struck in the Named deviations table above), `components/landing/index-matrix.tsx` (its wrapper),
  `lib/landing/matrix-frames.ts` (its frames) and `tests/unit/landing/matrix-frames.test.ts`. Backed up before deletion
  in work/landing/part-1d/before/. The part 1c bullet above stays as the record of the install.
- **Searched, and hand-written on purpose: `<IndexChart>` (`components/landing/index-chart.tsx`, `'use client'`).**
  Catalog searched 16 Oct 2026 (`mcp__plugin_21st_21st__search`, "full width canvas area price chart animated draw-in
  hero" and "striped bar area chart logo reveal stock growth line", plus the orchestrator's list); every id read before
  rejecting:
  #35038 Sparkline (kuratlielia) — an SVG with per-point scrubbing marks at inline size; #34512 Sparkline (appica) — a
  KPI-card inline sparkline; #2546 HUD Area Chart — a sci-fi frame round the chart in the candles register; #18252
  Pixel Canvas — a cursor-trail effect, not a chart; #24868 — the matrix itself, retired above; the data-visualization
  collection's recharts area charts (sean0205's line charts, #30642 Gradient Area Chart with Stripe Overlay and #30671
  Area Chart with Glowing Dot Markers among them; uiable's chart-area; corr's area-chart) — a new dependency, axes and
  tooltips in a card, not full-bleed, and no draw-in from the mark; #31482 Dither Growth Chart (pulled) — the nearest
  in kind, a canvas line chart with a pixel-dither fill, but it redraws every frame forever (an ambient loop, the cost
  this part removes), and ships range buttons (four more controls on the first screen), a bordered card, demo data
  built with `new Date()`, a counter in `motion` and `toLocaleString`; #30538 Balance Chart — a wallet chart with
  timeframe controls and high/low marks; #20044 Interactive Dot Grid Hero, #2517 Dynamic Wave Canvas Background, #14681
  Pixel perfect Hero, #33251 Hero Dipole Field — canvas backgrounds that answer the cursor, not charts of a series.
  None is a full-bleed canvas chart that grows out of the brand mark. The house chart `components/charts/line-chart.tsx`
  is the app's own SVG chart for the series pages and is kept for those.
- **What it draws** (geometry: `lib/landing/chart-geometry.ts`, pure, held by `tests/unit/landing/chart-geometry.test.ts`).
  ONE `<canvas>` (device-pixel ratio capped at 1.5, sized by a ResizeObserver on its wrapper's layout box, so the
  first scroll's scaling never redraws it) in a band from the left edge of the screen to the right edge with no gutter,
  touching the stage's bottom edge: `h-[max(240px,38svh)]` from `md`, `h-[max(240px,30svh)]` below. The series is the
  frozen sample's OpenAI GC index (120 days, `components/landing/hero-tiles/sample-data.ts`), its own low..high mapped
  to 12 %..88 % of the band so it ends high, through a monotone cubic (Fritsch–Butland tangents: through every point,
  no overshoot) sampled once a pixel column. The area under it is the mark's bars: horizontal rows in the brand tint
  (`--landing-stage-2`) with the mark's thickness : gap of 3.4 : 1.9 (8 px : 4.5 px at a 342 px band, scaled with the
  band below it, never above 8 — about 27 rows on every screen), stacked from the bottom edge up, each filled wherever
  the curve clears its top edge, so a row may have several segments and the ragged right ends trace the curve the way
  the mark's three bars end at three lengths. On top, the index line, 2 px in the ink (`--landing-stage-1`), ending in a
  soft 6 px end dot (a solid dot and a halo of the ink at 22 %, no filter and no canvas shadow) at the latest value, 16 px
  short of the right edge; past it the bars run on to the edge at the last value. Colours are read once at mount and
  converted to rgba by the technical canvas's converter (`components/charts/technical/engine/theme.ts`, which also reads
  the `lab()` a production CSS build ships). No digit and no word on the canvas.
- **The motion: the logo turning into the graph.** Before the reveal the band holds only the Open mark: its three bars
  as the band's bottom three rows (bar height = the row thickness), left-aligned at the band's left edge, 9 : 16 : 11
  with the long bar 22.5 row thicknesses (180 px at an 8 px row; 133 px on a 390 px phone). Those rows are under the
  curve across the whole width (the curve never drops below 12 % of the band; three rows stand lower). From 1.6 s after
  mount (the title's letters start at 1.2 s) a sweep crosses the band in 1.8 s, eased out (cubic): the mark's three bars
  run on to the right, every other row grows in from the left edge, and the line draws with the same sweep. Each frame
  paints only what the sweep added since the last frame (`sliceRects`; their union is exactly the finished chart, each
  pixel once — a unit test holds it); the last frame repaints the whole chart once and adds the end dot. Then the
  canvas is STILL: no ambient loop, nothing redrawn until the band's size changes. Reduced motion (the scene's own media
  query, passed as `still`): the finished chart at once, no timer, no frame loop. `data-reveal` on the wrapper reads
  `seed` · `running` · `done` for the journeys.
- **The one chart.** The wrapper is `role="img"` named by `landing.hero.figureLabel`, with `data-chart` and
  `data-landing-figure`; `CHART_FILES` (tests/perimeter/boxes-and-charts.test.ts) names
  `components/landing/index-chart.tsx` for `home`, which e2e/budgets.ts `CHART_ROUTES` keeps. The hero now holds two
  figure nodes where the matrix held 2,220 (about 150 elements in all, with the tiles): e2e/journeys/landing.spec.ts (i)
  holds it under 400, with no element carrying a CSS or SVG filter, one canvas and one `[data-chart]`.
- **The caption is DOM, beside the band's top-right corner** — just above the band, right-aligned, in the flow below
  `xl`; from `xl` laid over the foot of the room (`absolute bottom-full`) so the text column keeps the whole room. It
  is rendered on the server by app/[locale]/page.tsx the index tile's way and handed to `<HeroScene>` as
  `figureCaption`: the series' display name (`text-footnote`, muted), the latest value through `<FigureCell>` in the
  series' unit and precision (`text-title`; an `sr-only` "Latest value" — `landing.hero.figure.latest`, new — names it),
  and the kind word with the day through `<Stamp mode="dateOnly">` and the tiles' "Sample" word (`landing.tiles.sample`)
  — all inside ONE `[data-landing-data]` block, because the name carries digits. The observation is the sample's:
  `estimate` / `estimated` / EST, never `transacted` (ADR-07). It sits outside the `role="img"` wrapper, because the
  children of an image are presentational and would be lost to a screen reader.
- **The stage's layout** (components/landing/hero-scene.tsx): a column the screen's height — the room (`flex-1`, the
  h1, the lede, Request access and the never line centred in it, `pt-16` under the overlay header, `pb-6`) and the band
  at its foot. The stage itself has no side padding any more (the room carries `px-4 md:px-6`), so the band is
  edge to edge. The tiles, the track, the bento, the letters, the CTA and the never line are as part 1c left them.

### Round 4 · landing part 1e records — the chart (16 Oct 2026, lane L-CHART; candlesticks drawn stick by stick)

The founder, 16 Oct 2026, of part 1d's chart: "the sell / buy thing must be understood via our hero. So something like
a cryptocurrency graph may be better for our hero. Also the info you provided which is OpenAI GC · US-East · D2 · 6-12
months … is not making readers understand anything cuz it's technical." And: "The animation of the new graph must be
stick by stick from left to right and vertical, not horizontal." The same file, `components/landing/index-chart.tsx`,
and the same geometry module, `lib/landing/chart-geometry.ts`, are rewritten (backed up in work/landing/part-1e/before/);
nothing is installed and nothing is retired.

- **Searched, and hand-written on purpose: `<IndexChart>` as a candlestick chart (`'use client'`).** Catalog searched
  16 Oct 2026 (`mcp__plugin_21st_21st__search`, "candlestick chart canvas animated OHLC" and "full width stock market
  candles hero background chart draw in", plus the orchestrator's list); the two nearest pulled and read
  (`get_component`):
  #29283 Candlestick Chart (bklitai, pulled) — animated candles, but `@visx/*`, `d3-array` and `motion` types (new
  dependencies), one SVG group a candle, grid, axes and a hover tooltip, demo data built with `new Date()`;
  #29290 Candlestick Chart (arihantcodes, pulled) — the nearest in motion (each candle scales in, staggered), but
  `recharts` and `framer-motion`, an SVG group a candle animated by `motion` (house code never imports it), the scale
  taken from the candle's low rather than its open, `Date.now()` for the stagger, grid, axes and a tooltip in a framed
  card; #28470 Market Chart — pure SVG OHLC with a volume pane, a snapping crosshair, a range selector (six more
  controls on the first screen) and a fake live-updating tape: rejected for the per-candle SVG nodes and the invented
  tape; #20107 / #22250 Candle Chart (ssychui) — a trading terminal's candles with a volume histogram, a magnet crosshair
  and a live OHLC legend; #20110 Market Watchlist — every watched coin as a line from one open, a row a coin: a
  watchlist, not one series; #2546 HUD Area Chart — an area chart in a sci-fi frame; #30538 Balance Chart — an area with
  timeframe controls; the recharts set (#5917 Stock Market Tracker Chart, #29257 Indicator Chart, #29532 Portfolio
  Chart) — cards with axes, tooltips and range buttons; #35038 / #34512 Sparkline — inline size; #37635 "candelstick" —
  ASCII art baked to a looping video, not data. None is a full-bleed canvas candlestick chart, drawn stick by stick,
  without a dependency; the hand-written one stays one canvas and two DOM words.
- **What it draws** (geometry: `lib/landing/chart-geometry.ts`, pure, held by `tests/unit/landing/chart-geometry.test.ts`,
  42 tests). The frozen sample's 120 daily index values (the OpenAI series, `components/landing/hero-tiles/sample-data.ts`)
  as candles: two days a candle on a band from 768 px wide (60 candles), four below it (30), counted from the end so the
  last candle closes on the latest value. A candle opens on the previous candle's close (the first on its own first
  value), closes on its bucket's last value, and its high and low are the extremes of its bucket's values and its open —
  every one a value of the series, so no wick is invented and no body sticks out past its wick. Each candle is a slot of
  the band's width (less a 12 px right inset) over n; the body 60 % of the slot (never under 3 px), the wick 8 % (never
  under 1 px, of the body's parity so it sits exactly in the middle), on whole pixels; the series' low..high at
  90 %..10 % of the band, so it ends high. At 1440 × 342: 60 candles, slot 23.8 px, body 14 px, wick 2 px; at 390 × 253:
  30 candles, slot 12.6 px, body 8 px (7.3 at a 1.5 device-pixel ratio), wick 2 px. The body's colour is its direction,
  the sign of close − open, read from `--up` / `--down` / `--flat` (ADR-0008: what those three mean). A doji
  (open = close) is a 1 px body in `--flat` — the series rests often (32 of the 60 candles, 11 of the 30), so in the
  stage's ink they would have been the brightest marks on the chart. The latest close gets a 5 px end dot in the stage's
  ink (`--landing-stage-1`) in the right inset. No grid, no axis, no guide line; no digit and no canvas text. ONE
  `<canvas>`, device-pixel ratio capped at 1.5, sized by a ResizeObserver on its wrapper's layout box; nothing listens to
  the scroll, so the first scroll's transform never redraws it.
- **The motion: stick by stick, left to right, vertical.** From 1.6 s after mount (after the letters) candle i starts
  24 ms · i later (60 candles in about 1.6 s, 30 in about 0.9 s) and grows for 160 ms, eased out: its wick from the open
  price out to its high and its low, its body from the open toward the close — so each stick rises or falls into place.
  Every candle keeps to its own slot column (a unit test holds it), so one requestAnimationFrame loop clears and repaints
  only the columns in motion and stops when the last candle settles; the last frame adds the end dot. Then the canvas is
  still: no ambient loop. Reduced motion (`still`): every candle at once, no timer, no frame loop. `data-reveal` reads
  `seed` · `running` · `done`.
- **The marks: the sell / buy story, from the sample's own dates.** The page (app/[locale]/page.tsx) reads the sample's
  dated events and keeps one only when its day is one of the series' days — never a date made up to fit: the consent's
  `signedOn` (4 Sep 2026, "Approved") and the ticket's `matchedAt` (12 Sep 2026, "Bought"); the sample dates no offer
  and no settlement, so "Offered" and "Sold" are not drawn (their words exist for when it does). Each is a small filled
  triangle in the ink under its candle, pointing up at it, and its word in the DOM (`text-caption`, muted;
  `landing.hero.figure.marks.*`), positioned by `--x` / `--y` from `placeLabels()`: centred on its candle where it fits,
  kept inside the band, under everything drawn in its span, moved down a line where it would touch an earlier word (on
  a phone the two words stack); the words fade in when the chart is done. The words sit under the triangles rather than
  at the band's top edge, because the latest candles reach the top of the band there.
- **The caption, in plain words** (app/[locale]/page.tsx, DOM, server-rendered, one `[data-landing-data]` block): "OpenAI
  compute · price per unit" (`landing.hero.figure.series` — no code, no region, no term), the latest value through
  `<FigureCell>`, the day through `<Stamp mode="dateOnly">` with the "Sample" word, and one line, "Sell what you won't
  use, or buy at the published price." (`landing.hero.figure.line`). The kind word (index / assessment) is gone with the
  code. EN and TR for the translator (`merge-messages --dev` fills them from English).
- **The one chart** is unchanged: `role="img"` named by `landing.hero.figureLabel`, `data-chart`, `data-landing-figure`,
  `CHART_FILES` naming `components/landing/index-chart.tsx` for `home`.

### Round 4 · landing part 1e records — the first scroll and the header (16 Oct 2026, lane L-MORPH; one dark surface, nothing scales as a layer)

The founder, 16 Oct 2026, of part 1c's first scroll: "the hero scaling down until it disappears is not a bad idea
generally but making the whole page scale down looks like a cheap powerpoint design, make the morph more homogeneous."
Part 1f (16 Oct, later): at the founder's ask the lede lost its second sentence ("Your provider signs off."), the band's
caption left the first screen (it lives in the index tile only) and the header lockup turned white (`lockup-open-white.svg`).
And of the brand package's `lockup-open-reversed.svg`: "way better. use that logo on navbar and make our logo a bit
bigger." Every changed file is backed up in work/landing/part-1e/before/. Decisions taken for this build, reversible at
review: the hero section — stage AND bento — is one dark surface in both themes; the header shows only the Open
lockup; the first scroll keeps the five tiles but drops the whole-layer scale.

- **Retired: `youcefbnm/hero-gallery-scroll-animation` #1849 — installed 16 Oct, retired the same day: its whole-layer
  scale read as a slide transition.** Deleted, not kept unused (nothing else reads it):
  `components/ui/hero-gallery-scroll-animation.tsx`. The part 1c bullet above stays, struck, as the record of the
  install. `motion` stays a dependency: other catalog files import it (`stacking-cards`, `card-9`, `area-chart-1` …).
- **Searched, and hand-written on purpose: the first scroll** — `components/landing/hero-scene.tsx` (the composition),
  `components/landing/use-scroll-progress.ts` (one passive scroll listener, throttled to one requestAnimationFrame, and
  the pure maths) and the `.landing-hero` block in app/globals.css (keyframes-free rules driven by `--p`). Catalog
  searched 16 Oct 2026 (`mcp__plugin_21st_21st__search`: "scroll hero shrinks into card slot shared element morph
  sticky", "scroll driven container scale reveal image into grid", "container scroll animation scroll choreography clip
  mask inversion", plus the orchestrator's list); every id read before rejecting:
  #1849 Hero Gallery Scroll Animation — the piece retired above: `ContainerScale` scales the whole hero layer 1 → 0;
  #1081 Container Scroll Animation (manuarora700) — a card tilted in 3D and scaled on scroll, a whole layer; #24466
  Scroll Reveal Image (unlumen) — width, zoom and radius on springs (`motion`): a layer scaled, and smoothed rather than
  scrubbed; #19204 Scroll Choreography (componentry) — four images flown about before one expands to the screen: whole
  layers scaled; #25479 Inversion Circle Scroll Animation — a circle mask grown over the viewport, with a colour flip;
  #31436 SVG Clip Mask (educalvolpz) — a reveal through a morphing mask: a whole layer masked; and, from the same
  searches, #9583 Scroll Morph Hero (cards scattered → circle → arc, `motion`), #23165 Scroll Loop Inception (the page
  zooming into itself — exactly the slide transition), #2025 Immersive Scroll Gallery (images scaled at different
  rates), #20138 Scroll Autoplay (a cross-fading slideshow), #12330 MacBook Neo Hero (an image sequence scrubbed by the
  scroll), #3529 / #24620 / #18675 (`motion`'s scroll hooks and viewport reveals), and #18357 Stagger Reveal Grid
  (pulled: GSAP + ScrollTrigger, a new dependency; it fires once on entering the viewport instead of scrubbing, scales
  from 0.9, and keys on `data-reveal`, the attribute the chart already writes). Rejected because each scales or masks a
  whole layer, or needs `motion` / GSAP (house code under components/landing/** never imports `motion`), and none
  carries one object from its place into another component's slot. The model is openhome's M1
  (work/landing/references/DIGEST.md §3): one gesture, scrubbed and reversible, no smoothing; the house morph is about
  80 lines of CSS variables and one listener.
- **The composition.** The section is the track (`h-[220svh]`, `md:h-[240svh]`) and holds ONE sticky stage (`sticky
  top-0 h-svh`; never `fixed`; no ancestor sets overflow, transform or filter — the journey holds it). p = clamp((scrollY
  − the track's top) / (the track's height − the stage's height), 0, 1); e = 1 − (1 − p)⁴ (openhome's quartic
  ease-out), written to the section as `--p`; `data-landing-morph` = `start` below 0.02, `end` above 0.98, `moving`
  between; `data-landing-text-hidden` past 0.35; the bento `inert` + `aria-hidden` below 0.45. What `--p` drives:
  the TEXT (the room — h1, lede, Request access, the never line — and the band's caption): `opacity: clamp(0, 1 −
  p / 0.35, 1)`, `translate: 0 calc(p · −24px)`, then `visibility: hidden` past 0.35 so Request access cannot be focused
  or clicked behind the tiles; the CHART's wrapper (inside the band's static frame): `transform-origin: 0 0; transform:
  translate(mx · p, my · p) scale(1 + (ms − 1) · p)`, `will-change: transform` only while `moving`; the TILES:
  `opacity: clamp(0, (p − 0.45 − i · 0.06) / 0.35, 1)` and `translate: 0 calc((1 − that) · 32px)`, i = 0 for the index
  and consent, 1 audiences, 2 ticket, 3 quotes; the index tile only fades (its slot must not move). The stagger is 0.06,
  not the brief's 0.07: at 0.07 the fourth tile would stand at 97 % opacity at the end of the track.
- **The chart's move, measured** (use-scroll-progress.ts, on mount and on every resize of the track, the band's frame and
  the index tile's free area): the band's rect is its static frame's (the element holding the transformed wrapper, so
  the move never measures itself); the slot is the largest box of the band's own aspect inside the index tile's free
  area (under its caption), at the area's bottom-left corner, and the hook sizes `[data-landing-chart-slot]` to it; both
  read in the same frame from inside the stage. `--mx` / `--my` = the slot's left / top less the band's; `--ms` = the
  slot's width over the band's — one uniform scale, so the chart is never distorted, and the canvas is never resized
  by the move (transform only; the chart's ResizeObserver reads its layout box). A static estimate from the classes:
  at **1440 × 900** the band is 1440 × 342 at (0, 558), the index tile 1052 × 579 at (16, 16), the slot 1004 × 238 at
  (40, 332) — `--ms` 0.697, `--mx` 40 px, `--my` −226 px; at **390 × 844** the band is 390 × 253 at (0, 591), the index
  tile 358 × 541 at (16, 16), the slot 318 × 206 at (36, 331) — `--ms` 0.815, `--mx` 36 px, `--my` −260 px (the
  caption taken as about 110 px; the slot is width-limited at both, so the caption's real height moves only its top).
  Held by tests/unit/landing/hero-scene.test.ts; measured in no browser in this lane (no server, by brief).
- **One dark surface.** `data-theme="dark"` on the section root in both themes: the stage and the bento are one dark
  island, the tiles' `bg-card` resolves to the dark card, and the chart keeps its colours when it lands in the index
  tile. The ground is `--landing-stage-0` on the section and the stage; the bento draws no ground of its own. The stage
  palette's stock-token mapping (`--foreground`, `--muted-foreground`, `--primary`, `--primary-foreground`) moved from
  the stage onto the section.
- **The bento** is house code now (the catalog's `BentoGrid` went with #1849): its layout is part 1c's — eight columns,
  rows 1 : ½ : ½ : 1, `gap-4 p-4`, the index six columns by three rows (all eight below `md`), consent and audiences two
  by two (not drawn below `md`), ticket and quotes three columns in the last row (four each below `md`) — `absolute
  inset-0` in the stage, after the stage's content in reading order. A cell is `min-w-0 overflow-hidden rounded-xl
  bg-card` and nothing else: the container tier (§11) replaces the catalog composition's `rounded-2xl`, and still no
  border, ring or shadow. The INDEX cell is the scene's own: the chart's caption (the page's `figureCaption` node, the
  same one the band shows) in its top area, right-aligned, over the free area that holds the slot.
  `components/landing/hero-tiles/index.tsx` (`IndexTile`) is no longer rendered on the landing; it stays on disk (its
  unit test renders it), not this lane's to delete. **The five-cell layout is retired 18 Oct 2026, part 8: the bento is
  two cells, the index and the providers tile, one row from `md` (the part 8 records); the consent, audiences, ticket and
  quotes cells are gone with their files. The index cell is this bullet's, unchanged.**
- **Reduced motion, and no JavaScript.** Reduced motion gets the static tree: the stage in the flow (the room and the
  band, the chart finished at once), then the bento in the flow — the index cell with its caption only (no second chart:
  the one-chart rule) and the four tiles; no track, nothing sticky, no `.landing-hero`, so no `--p`. Without
  JavaScript the scroll tree is served and a `<noscript>` rule lays it out the same static way (the track at its own
  height, the stage in the flow, every tile shown, the empty slot not drawn).
- **The header** (`components/landing/landing-header.tsx`): ONE `<img src="/brand/lockup-open-reversed.svg" alt=""
  width={209} height={32} className="h-8 w-auto" data-brand-mark="dark">` — the brand package's reversed Open lockup
  (the Open mark's three bars and the wordmark, #6FB3D6), copied verbatim into `public/brand/` (sha256
  `d057f675424fe89ea2f33d510442940877658075967349e0fe757e45b2411d0d`), 32 px tall where the Solid one was 24 (320 : 49,
  so 209 px wide, over the README's 120 px minimum; the 56 px header leaves 12 px above and below, over the README's
  clear space of twice the bar's thickness, 5.9 px at this size). The link keeps `landing.header.home`, `min-h-11`; the
  header stays the transparent overlay. `lockup-solid.svg` and `lockup-solid-reversed.svg` are deleted from
  `public/brand/` — grepped first: nothing but these records, the header and its journey named them (app/globals.css's
  note on `--landing-stage-2` now points at the Open file, the same #6FB3D6). The Solid mark remains the favicon
  (`app/favicon.ico`), on the browser's own surface, so the README's rule — Solid and Open never share a surface — holds.
- **Tests.** e2e/journeys/landing.spec.ts (i): the header draws one mark, `/brand/lockup-open-reversed.svg`, 32 × 209
  px, and the page no other brand image; the first scroll — at the top `start`, the text at opacity 1, every tile at 0
  and the bento inert and aria-hidden, the stage `sticky` with plain ancestors; at the end of the track `end`, the text
  at 0 and Request access hidden, the chart's box within 4 px of the slot's, the slot inside the index tile, every tile
  whole and inside the viewport, one `[data-chart]`; scrolled back, `start` again; reduced motion: no sticky, the tiles
  in the flow, one chart, the index tile's caption and no slot; the DOM-size guard (under 400 elements, no filter) and
  the 390 tests unchanged. The chart's own test reads the new chart generically (drawn, then still; inside the image
  only the canvas and the marks' words, no digit). tests/unit/landing/hero-scene.test.ts: both trees, the morph's data
  attributes, one `[data-chart]` in each tree, and the maths above.

### Round 4 · landing part 1g records (17 Oct 2026, lane L-STAGE; no red candle, the chart as the stage's backdrop)

Part 1h (17 Oct 2026, orchestrator): the load choreography. The founder saw the lede, the button and the never line (server-rendered, no entrance) show a second before the letters (from 1.2 s) and the candles (from 1.6 s): "some assets load faster than others and page looks buggy … all must have animation and load at the same time". Now nothing shows without an entrance: the header fades in from 0.3 s; the letters light from 0.3 s (LIT_START); the lede, the button and the never line rise in 0.6 s at 0.8 / 0.95 / 1.1 s (`.landing-enter`, `--enter-delay`, app/globals.css, inside `prefers-reduced-motion: no-preference` — under reduced motion they are simply there); the candles start at 0.9 s (CHART_START_MS). Frames: work/landing/part-1h/entrance/.

Orchestrator's amendment (17 Oct 2026): the lane kept every candle below Request access (plot top 40 %), which left the chart under the text and the fade invisible — not the blend the founder asked for. The plot's top is now `plotTop(width)`: 22 % of the band on a wide band (the latest, highest candles at the right rise into the room up to the lede, inside the band's faded top third; under the centred text columns — the middle half of the width — every candle stays below Request access, and none reaches the h1) and 42 % on a phone, where the text spans the whole width. Pinned in tests/unit/landing/chart-geometry.test.ts ("the stage" cases) and e2e/journeys/landing.spec.ts (`expectBackdrop`).

The founder, 17 Oct 2026, verbatim: "1) the red candles can be understood as negative effect by our users, so avoid using
red candles in our graph. 2) Also these text parts can bend into the visual of the part much more, currently they look
separate from the design itself. But they are good." The words stay as they are — the h1, the lede, Request access and
the never line, centred, the same words at the same sizes. Every changed file is backed up in
work/landing/part-1g/before/. Nothing is installed and nothing is retired.

- **Searched, and hand-written on purpose.** Catalog searched 17 Oct 2026 (`mcp__plugin_21st_21st__search`: "hero with
  chart as background fading into ground, headline over candlestick chart" and "hero background graph mask gradient fade
  top text centered stock market"): #29524 Toolkit Hero Section (a cursor glow and a shader), #29786 Hero With Pixel
  Background (a pixel-dissolve shader, `motion`), #7035 Illuminated Hero (glowing text), #32935 Hero Text Ring Funnel,
  #7611 / #8615 (image marquees), #19156 / #19149 / #19151 (cult-ui split heroes over WebGL shaders), #33305 / #33260
  (pointer-driven canvas art), #26183 (a path-drawn name), #8707 Gradient bars Background, #5963 / #10024 (glow and
  radial-gradient heroes), #30994, #29741 Motion Grid (grid lines — banned as a marker), #36492 (a generated WebGL mesh).
  None puts the house's one chart behind the words; each brings a shader, a glow or `motion`. The change is a layout and
  colour change to the hand-written `<HeroScene>` and `<IndexChart>`.
- **No red on this chart (ask 1).** `components/landing/index-chart.tsx` `CHART_INKS`: a rise stays `--up`; a fall is the
  stage's muted ink `--landing-stage-4` (oklch 0.708, neutral), a doji the faint neutral `--landing-stage-3` (oklch 0.62,
  read again for the first time since the LED matrix); a wick takes its body's colour; the end dot and the marks'
  triangles stay the stage's ink `--landing-stage-1`. The chart's code never names `--down`
  (tests/unit/landing/hero-scene.test.ts reads it; the journey counts red pixels on the canvas: none). The colour rule
  for THIS chart: ADR-0008 still holds — `--up` / `--down` / `--flat` mean the sign of a delta and nothing else — but on
  the landing chart the founder bans red, so a down candle is drawn in a neutral muted ink, never `--down`. The
  direction still reads from the candle itself: a body grows up from its open or down from it, stick by stick.
- **The chart becomes the stage's backdrop (ask 2).** The band is no longer a strip under the words: `absolute
  inset-x-0 bottom-0 z-0` at the stage's foot, edge to edge, **62svh from `md` (never under 380 px), 50svh below
  (never under 280 px)**; the room (`relative z-10`) is centred in the stage as a whole (`pt-16 pb-16`: clear of the
  overlay header, the same room below), so its lower half — Request access and the never line — stands on the band,
  and the chart's right-hand rise climbs beside the never line. The words come first in reading order, then the
  chart. Both trees: the static (reduced-motion) stage is `relative` and holds the same backdrop.
- **The y-range: 86 %..40 % of the band** (`lib/landing/chart-geometry.ts` `PLOT_BOTTOM` / `PLOT_TOP`; was 90 %..10 %).
  The rule: no candle and not the end dot above Request access's bottom edge, so nothing ever reaches the h1. The brief's
  86 %..18 % collided — the room is about 258 px tall at 1440 (one 96 px h1 line) and 268 at 390 (two 44 px lines, the
  never line on two), so Request access ends at 537 px of 900 and 496 of 844 (503 in Turkish), while 18 % put the high
  at 442 and 498. Lowering the band to 58svh was not enough on its own (it needs 31 % at 900 and 33 % at 810), so the
  range moved instead, to the smallest share that clears every common height: at **1440 × 900** the band is 1440 × 558
  from 342, the highest candle tops out at 565 and the end dot at 563 (Request access ends at 537, the never line at
  579); at **1440 × 810** (the journey's screen) 509 against 492; at **1280 × 720** 452 against 443; at **390 × 844**
  the band is 390 × 422 from 422, the highest candle at 591 and the dot at 588 (Request access 496, the never line 556;
  Turkish 503 and 563 — so on a phone no candle meets the two-line never line either). The never line keeps its
  contrast: no candle sits behind it, so no ground was added behind the words.
- **The top fade: one mask, on the chart's moving wrapper.** `.landing-band-fade` (app/globals.css): `mask-image` and
  `-webkit-mask-image: linear-gradient(to bottom, transparent 0%, black 30%)` — a mask, not a filter (the hero still
  has none). The brief put it OUTSIDE the transformed element; it sits ON the moving wrapper instead, because a mask
  clips to its own element's box: on the band's static frame it would cut the chart off on its way up into the index
  tile (the slot's top is at 182 px at 1440 × 900, the frame's at 342). On the wrapper it travels with the chart, and
  the wrapper's box is still the band's, so the morph's maths are unchanged (the frame is what the hook measures). With
  the high at 40 %, no candle reaches into the top 30 %: the fade is the band's soft top, not a dimmer on the data.
- **The first scroll, measured from the new band.** The slot keeps the band's aspect (wider than tall at 1440, 2.58;
  taller than wide at 390, 0.92). At 1440 × 900 the 1440 × 558 band lands as **1004 × 389** at (40, 182) in the index
  tile — `--ms` 0.697, `--my` −160 px — inside the tile's free area (1004 × 405 under a 110 px caption); at 390 × 844
  the 390 × 422 band lands as **318 × 344** at (36, 193) — `--ms` 0.815 — inside its area (318 × 375). The canvas is
  still never redrawn by the move. A static estimate from the classes (no browser in this lane, by brief).
- **Tests.** tests/unit/landing/hero-scene.test.ts: the band class (`h-[max(280px,50svh)] md:h-[max(380px,62svh)]`), the
  backdrop (`absolute inset-x-0 bottom-0 z-0`, the room `relative z-10` and `pt-16 pb-16`, the words first), the fade on
  ONE element (the moving wrapper, not the measured frame), `CHART_INKS` and no `--down` in the chart's code, and the
  morph's maths at the new band sizes. tests/unit/landing/chart-geometry.test.ts: the sample at 1440 × 558 and 390 × 422,
  the price map at 86 %..40 %, and on the stage — 1440 × 900 and 390 × 844, English and Turkish — the band reaching
  above Request access and the highest candle and the end dot below it. e2e/journeys/landing.spec.ts (i): the band
  formula (62svh, 380 px floor; 50svh, 280 px floor at 390), the backdrop under the centred room, the topmost painted
  canvas row below Request access's bottom edge, no red pixel, one masked element, the same in the static tree; after
  the first scroll the moving wrapper's box within 4 px of the slot and the slot at the band's aspect.

### Round 4 · landing part 2 records (17 Oct 2026, lane L-HOW; "How a transfer works", pinned, with a product frame)

The founder's choice for part 2, 17 Oct 2026 (relayed by the orchestrator): "How a transfer works — openhome's
SDK-section idea with our subject: a dark band, a big letter-reveal headline, and the four steps (offer → Buy → the
provider signs → paid) shown with the product's own screens rebuilt in HTML inside a dark frame that changes state as
you scroll — pinned, scrubbed, reversible." The section becomes the first one after the hero (hero → how → published →
who → never → questions → closing), so the page is one dark surface from the top through it. The words are the approved
`landing.how.*`, unchanged. Every changed file is backed up in work/landing/part-2/before/. The four screens are lane
L-FRAMES' (`components/landing/how-frames/*`, its own records in offer.tsx); this lane draws the section around them.

- **Retired: `danielpetho/stacking-cards` #25275 — installed 10 Oct 2026 (Round 3 · Stage 10), retired 17 Oct 2026.**
  Deleted, not kept unused (nothing else reads it): `components/ui/stacking-cards.tsx`, its wrapper
  `components/landing/step-stack.tsx` and the section `components/landing/how-it-works.tsx`. Why: cards pinned and
  scaled over one another on `motion` (a whole layer scaled — the founder's "cheap PowerPoint" of part 1e), with no
  place for a product frame and no step state; the Stage 10 bullet stays, struck, as the record. `motion` stays a
  dependency: other catalog files import it (`card-9`, `area-chart-1` …). The house's landing now ships no `motion`
  through this section.
- **Searched, and hand-written on purpose: the pinned steps.** Catalog searched 17 Oct 2026
  (`mcp__plugin_21st_21st__search`, components): "sticky scroll steps with device frame", "feature steps scroll
  pinned", "sticky scroll reveal", "timeline steps scroll". Code pulled (`get_component`) and read before rejecting:
  #29767 Features With Panel (scrollxui) — `motion` + `AnimatePresence`, the active row marked by `ring-1
  ring-foreground` (a ring on a container), the step's number a digit in a filled circle, the panel a bordered `Card`,
  and it changes on click, not on scroll; #20138 Scroll Autoplay (youcefbnm) — `motion`'s `useScroll`, each item only
  fades IN over its slice (the stack order hides the rest), no rows, and the demo's frame is a border, a ring and an
  inset glow; #952 Sticky Scroll Reveal (aceternity) — `framer-motion`, its own inner `overflow-y-auto` scroller instead
  of the page, hued gradients (cyan, emerald, pink, indigo), inactive text at 0.3 opacity; #18041 Scroll 01
  (felipemenezes098) — `motion`, the active item found per item by a scroll window (string props: title, description,
  an image URL), images only; #19203 Scroll Reveal Content A (abui) — `motion`, a 2 px progress line growing beside each
  step (a line as a marker, banned), "01"/"02" digits, three steps fixed by props; #12461 Story scroll — GSAP +
  `@gsap/react`, panels rotated in and pinned (a new dependency, layers transformed); #26064 Sticky Content Wrapper
  (hyperiux, already read for DIGEST.md §6) — GSAP + ScrollTrigger and scroll-snap, the image scales and swaps. Seen by
  description and rejected on it: #3734 / #3736 Stepper (a form stepper, controls), #33309 Services Stack (cards shrink
  under the next, film grain, chips), #35029 Scroll animated timeline and #28273 Growth Story Timeline (a progress line
  that draws — a marker), #857 Timeline (a scroll beam), #26930 Product Timeline (Lenis + GSAP, horizontal), #18674 /
  #18675 / #18676 Scroll Reveal (`motion` viewport reveals), #19240 Reveal (a blur), #24525 Scroll word reveal
  (`motion`), #3723 Parallax Scroll Feature Section (`framer-motion`), #3531 Scroll trigger animations (`motion`),
  #13583 Scroll Portrait Wall (GSAP), #24623 Scroll Horizontal Gallery (`motion`), #11714 Motion Footer (GSAP, a
  glow), #27042 Tile Scrollbar (a 3D progress scrollbar), #29553 (a spotlight border), #23554 Scroll Spy (a sliding
  pill), #28550 (a spring progress pill), #6095 Steps (numbered). Each needs `motion` or GSAP (house code under
  components/landing/** never imports `motion`; GSAP is a new dependency), marks the step by a ring, a border or a line,
  or scales a layer; none pins steps beside a frame of our own. So the section is house code, linearity's M4
  (work/landing/references/DIGEST.md §3) without its step marker.
- **The composition** (`components/landing/how-scene.tsx`, `'use client'`; the data in `components/landing/how-steps.ts`,
  a plain module so the server page can read `HOW_STATE`). `<section id="how" data-landing-section="how"
  data-theme="dark">`, the hero's ground (`--landing-stage-0`) and ink. **From `md`, motion allowed — the pinned tree:**
  the section is a track `h-[400svh]` holding one `sticky top-0 h-svh` stage (never `fixed`; no ancestor sets overflow,
  transform or filter — landing.spec holds it). `components/landing/use-section-progress.ts` (the hero's mechanism
  generalised, `use-scroll-progress.ts` untouched; one passive listener, one requestAnimationFrame) writes `--p` and
  `data-landing-how-step` = floor(`--p` × 4), held to 3 at the end: **0–.25, .25–.5, .5–.75, .75–1 of the track's
  travel (its height less the stage's: 300svh, so 75svh of scrolling a step)**. `--p` takes no curve here on purpose: a
  curve shares the track unevenly (the hero's cubic ease-out would end step three at 37 % of it and leave the last step
  63 %); the movement is eased in time by the CSS instead. The stage is two columns (max-w-7xl, px-6, gap-12;
  `minmax(0,1fr) minmax(0,1.15fr)` from md, `minmax(0,1fr) minmax(560px,640px)` from xl): LEFT the h2 and the four rows,
  RIGHT the frame. Everything that changes is app/globals.css `.landing-how`: an element of step n carries
  `data-how-at="n"`; the step's elements get `--how-on: 1` and `--how-row: 1fr`. The ACTIVE ROW is raised — the light
  location fill (`--accent-ui` through `color-mix`, `rounded-lg px-4 py-3`, 0.4 s) — and its line opens
  (`grid-template-rows` 0fr → 1fr, 0.4 s); the other rows show the title and the state word only. A row whose door has
  the focus opens too (`:focus-within`), so Request access is never focused while folded. THE FRAME is one dark product
  frame (`rounded-xl bg-card`, a fill — no border, ring or shadow; `aria-hidden`, `inert`), a top bar naming the screen in
  plain words (`landing.how.frames.<frame>.screen`, lane L-FRAMES' words: Sell, Buy, Provider portal, Money) and the
  four screens stacked in one grid cell: the active one at opacity 1 and in place, the others at 0 and
  12 px down (0.35 s ease-out). State by fill and expansion; no line, no marker. Scrolled back, everything runs back.
  **Below `md`, at every width under reduced motion, and in a window under 560 px tall (a phone on its side, where one
  screen cannot hold the words and the frame) — the static tree:** no track, nothing sticky, no `--p`: the
  h2, then each row with ITS frame right under it (four frames in the flow, each in its own chrome), every line shown,
  no active row (and so no raised fill). Without JavaScript the pinned tree is served and a <noscript> rule lays it out
  the static way.
- **The headline and the entrance.** `<LitLetters>` gains `as` (the hero's h1, this h2), `size` and `trigger`:
  `mount` is the hero's load run, unchanged; `view` renders the letters unlit (`data-lit-on="view"`; app/globals.css
  `.landing-lit[data-lit-on="view"]:not([data-lit]) > span > span`, opacity 0) until the wrapper gets `data-lit`, then
  the same shuffled glow-to-solid run from 0 s (`.landing-lit[data-lit] > span > span`, beside the load rule, both inside
  `no-preference`). `data-lit` is set by `<LitOnView>` (`components/landing/lit-on-view.tsx`, one IntersectionObserver,
  root margin `0 0 -35% 0`): openhome's SDK heading, "top 65%", once; a block already scrolled past is lit at once. The
  same `data-lit` lets the frame rise in with the letters and the rows a beat after (`landing-enter`, the hero's 0.6 s
  idiom, `--enter-delay` 0 and 300 ms). The h2's size is a display line for a column, `min(clamp(2.25rem, 0.5rem + 4vw,
  4.5rem), …)` capped like the h1 so the longest word fits a phone line — 36 px on a phone to 72 px wide (pending the
  founder's line on the size: the house roles stop at 24 px, as for the h1).
- **The contract kept.** Four `[data-landing-step]` (offer, buy, consent, delivered), each with ONE
  `[data-landing-state=<code>]` gloss (listed, matched, consented, settled — the words of messages/<locale>/states.json),
  never a chip; the number is the CSS counter; only step four carries the door (the outline Request access,
  `data-landing-cta="request-access-outline"`, `h-11 rounded-lg px-4`, routes.auth.signup), so the page keeps ONE filled
  button and TWO outline doors. No frame lives inside a step (a frame's figures are digits inside `[data-landing-data]`).
  The section's prose is the four lines — 29 words in English, under the 30 of landing.spec (f) with no per-section
  allowance. No chart, no `role="img"`, no table, no filter; about 175 elements in the pinned tree with L-FRAMES' screens
  as written on 17 Oct 2026 (about 80 of the section's own, about 95 in the four screens; the static tree about the
  same), under the hero's 400.
- **Tests.** tests/unit/landing/how-scene.test.ts (both trees, the contract in EN and TR, the frames `aria-hidden` and
  `inert` with no control and no `data-slot`, the quarters, the view trigger, the CSS); e2e/journeys/landing.spec.ts
  (the section order, pinned never fixed, the four quarters and back, the letters lit when reached, under 400 elements
  and no filter, the static tree under reduced motion and at 390).

### Round 4 · landing part 2b records (17 Oct 2026, lane L-FRAMES-2; the how-section's screens, enhanced)

The founder, 17 Oct 2026, on part 2's right-hand frames: "can u enhance the right hand side visuals, this simplicity
is perfect but they are too small and too bad whitespace usage. enhance it". Kept: the four screens, their words and
their figures, the frame's chrome and crossfade, every data attribute, the `aria-hidden` / `inert` frame. Every changed
file is backed up in work/landing/part-2b/before/. No message key was added in either locale: every label the
recomposition needs was already a product key.

- **What grew, and why.** (1) THE FRAME: from `xl` the column is `minmax(600px,720px)` (was 560–640; the words keep
  464 px of the 7xl stage), and the pinned screen cell takes the height the stage allows — a capped minimum,
  `min(33rem, 82svh − 6rem)` from `md`, `min(35rem, 82svh − 6rem)` from `xl` (720 × ~600 px on a 1440 × 900 window,
  was 640 × ~430); a minimum, so a taller screen grows the frame and is never clipped. The phone's frames keep their
  natural height (`max-w-[720px]`). (2) EVERY SCREEN IS ONE COLUMN: the FOCAL block at the top — a label, then the
  screen's one figure at display presence (Sell "Your price" $118.00 per PTU-month; Buy "Total" $11,800.00; the
  provider portal "Consent letter" Seller → Buyer with Azure AI Foundry under it; Money "Payout" $11,800.00) — and the
  FOOT pinned to the bottom (`mt-auto`): the supporting rows at `text-body` (muted labels, foreground values, the
  neutral `divide-y` hairline between rows, a 14 px rhythm), then the ACTION ROW last (the drawn button at the stock
  Button's `h-11` with `text-body`, an arrow, the state word on the light fill at `px-3 py-1.5 text-body`). The room a
  tall frame adds opens between the figure and the rows, so no screen leaves an empty lower half and the figure and the
  press keep their place as the four screens cross-fade. Money has no press (ADR-0016): its foot ends with the
  transfer's path, four lines (On offer · Buyer found · Provider approved · Paid to seller), a `size-2 rounded-full`
  dot each, the last in foreground on the light fill — fills only, no line. (3) THE FOCAL SIZE is the landing's display
  exception, as the h1 and the h2: an inline clamp, `FOCAL_SIZE = clamp(2rem, 0.95rem + 5.6cqi, 3.25rem)` in
  components/landing/how-frames/parts.tsx, weight 500, tabular through <Money>; it reads the FRAME's width (`cqi`, the
  screen root is the container), 32 px in a phone's frame to 52 px in the 720 px one. No `text-[Npx]` class, no other
  inline size. (4) "SAMPLE" moved from each screen's foot to the frame's top bar, at the right of the screen's name
  (`landing.tiles.sample`, `data-landing-sample`, text-footnote muted) — once a frame; <HowScene> takes it as `sample`.
  (5) Padding `p-5` below `md`, `p-6` from `md`, `p-8` from `lg` (the bar's sides match).
- **Not drawn: a payout day on Money.** The brief asked for one through <Stamp>; the sample holds no payout date (its one
  transfer still waits for the provider), and rule 2 forbids inventing one.
- **Searched, and hand-written on purpose.** Part 2b's catalog search (components): "payment confirmation sheet large
  amount summary rows pay button" and "vertical order status progress list dots steps tracker"; #37491 Delivery
  progress and #23569 Task Steps pulled and read — real buttons, a progress line between the steps, palette hues,
  `motion`, named sizes. Recorded in offer.tsx's header.
- **Weight.** About 107 elements in the four screens (Sell 24, Buy 30, the portal 29, Money 24; ~95 before), the bar
  +2 a frame; the how section stays well under landing.spec's 400. tests/unit/landing/how-frames.test.ts holds the
  composition (two blocks, one focal figure at `FOCAL_SIZE`, the action row last, ≤ 40 elements a screen, no control,
  every digit inside `[data-landing-data]`, no "Sample" inside a screen); how-scene.test.ts the width, the cell's
  height and the bar's one "Sample".
- **Orchestrator follow-ups, the same day (after viewing the frames).** (a) The foot takes the rest of the height
  (`flex-1 justify-between`, was `mt-auto`): the rows sit right under the figure and only the action row is docked at
  the foot — the product's sheet composition (§11 item 9: content hugs the top, the act is docked); the lane's version
  left a ~200 px hole between the figure and the rows. (b) The cell's minimum fell to `min(29rem, 82svh − 6rem)` from
  `md`, `min(30rem, 82svh − 6rem)` from `xl` (the frame no longer carries height no screen uses; still a minimum).
  (c) Money's path lines take the fact rows' rhythm (`py-3.5`, the first and last flush, no gap) so the path fills the
  height the tallest screen (Buy: four rows and a press) gives every frame — the four cross-fade in one grid cell and
  share that height — instead of a hole between "Receives" and the list. (d) Sell gained the one-screen Sell's own origin
  question as a fact row, answered No (`market-seller.sell.unusual.question`, `market-seller.wizard.no`; still no key
  added), between the chosen commitment and the tick (Sell 28 elements). What remains is 60–100 px of air above each
  frame's docked block (Sell ~100, Buy ~60, the portal ~80, Money ~90 on 1440 × 900): the price of a frame edge that
  never moves between steps. Proof and gates: work/landing/part-2b/REVIEW.md.

### Round 4 · landing part 3 records (17 Oct 2026, lane L3-WHO; the who section, rebuilt)

The founder directs the landing part by part (parts 1 and 2 approved: the dark hero and the pinned "How a transfer
works"). Part 3 is "Who it is for", rebuilt: the section that lets each visitor find themselves, now the FIRST LIGHT
section after the dark island (hero + how) — it opens the page into the visitor's own theme, light by default and dark
when the operating system asks, through theme tokens only (never a fixed colour, never `data-theme`). Its words are the
approved `landing.who.*`, word for word; the three doors keep their hrefs and `data-landing-link` values. No message
key was added in either locale: every word the three screens draw is a product key. Every changed file is backed up in
work/landing/part-3/before/ (app/globals.css and components/landing/how-frames/parts.tsx added there by this lane
before it edited them).

- **The composition** (`components/landing/who-for.tsx`, a server component; `<section id="who"
  data-landing-section="who" aria-labelledby="landing-who">`, `w-full px-6 pt-24 md:pt-32 pb-8`, max-w-7xl). The h2
  (`who.title`) at the how section's display size — `whoTitleSize`, the same formula as how-scene.tsx `howTitleSize`
  (36 px on a phone to 72 px wide, capped so the longest word fits a phone line), light weight and tight as the how h2;
  the formula is repeated, not imported, because how-scene.tsx is a client module whose exports a server component
  cannot call — tests/unit/landing/who-for.test.ts holds the two equal. It is NOT letter-lit: `landing-lit` inks to the
  dark stage's `--landing-stage-1`, which would vanish on the light page; it rises in. Then THREE ROWS in the founder's
  order — people, teams, providers — each `data-landing-reader=<key>`, `gap-16 md:gap-24` apart. ONE GRAMMAR with the
  how section: from `md` each row is `grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]` (`minmax(600px,720px)` for the screen
  from `xl`), `items-center gap-12` — WORDS LEFT, THE PRODUCT RIGHT, the same side every row (alternating sides read as
  a SaaS feature page); below `md` the words, then the screen, `gap-6`. THE WORDS (`flex-col gap-5`): an h3 with
  `who.<key>.name`, a `<p>` with `who.<key>.line` at `text-headline` muted, `max-w-[36ch]` (not smaller: the founder
  called the old `text-callout` line "too small"), and the door as the house `<InlineLink>` at `text-callout` on its own
  44 px line (the anchor's own target, as before). The three lines are the section's only prose: 26 words in English by
  landing.spec (f)'s count (whitespace-separated), under its 30.
- **Named deviation of the type roles: `WHO_NAME_SIZE`.** The h3 is set by an inline clamp, `WHO_NAME_SIZE =
  clamp(1.75rem, 1.15rem + 1.9vw, 2.5rem)` (28 px on a phone to 40 px from about 1300 px wide), weight 500,
  `leading-[1.1]`, `text-foreground`, `max-w-[18ch]` — the landing's SECOND inline clamp after part 2b's `FOCAL_SIZE`,
  and on the same terms: never a `text-[Npx]` class, documented here, pinned by the unit test. Why: the house's largest
  role, `text-display` (24/30), is too small for a reader's name beside a 720 px screen whose focal line reaches 52 px.
  A hyphenated word in a name is kept whole (`<Unbroken>`: "one-person" never breaks at its hyphen at a display size;
  the h1's one-no-wrap-group-a-word idiom, the message unchanged).
- **The panel: one fill, `bg-muted`.** Each screen sits in a light product panel — `rounded-xl bg-muted
  text-foreground`, ONE fill, no border, ring or shadow — `aria-hidden` and `inert`, nothing to press inside (no `<a>`,
  `<button>`, `<input>`, no `data-slot`), `data-landing-who-screen=<key>`. On the dark stage the how frames are
  `bg-card`; on the page the panel's ground is `bg-muted`, so it reads as a surface in light (0.97 on a 1.0 page) and in
  dark (0.269 on 0.145). A top bar like the how frame's: the screen's name in the product's own words at the left
  (`auth.signup.title` "Request access", `market-common.views.label` "Your transfers", `provider.inbox.title` "Consent
  requests"), `landing.tiles.sample` "Sample" at the right (`data-landing-sample`, once a panel), `text-footnote`
  muted, `px-5 md:px-6 lg:px-8 pt-4`. The panel keeps the how frame's minimum-height idiom,
  `md:min-h-[min(26rem,calc(70svh_-_6rem))]` (a capped minimum, never a clip), and its body takes the rest of the height:
  the panel is two grid rows (`grid-rows-[auto_1fr]`, the bar and the body), a sturdier way to the brief's "the body
  `flex-1`" (a percentage height inside a flex item whose container has only a minimum height does not resolve), so a
  screen's last block docks at its foot. On 1440 the screens are taller than that minimum (about 500–560 px), so no
  panel carries air the screen does not use. Contrast, measured from the tokens: muted ink on `bg-muted` is 4.34:1 in
  light (5.83:1 in dark) — the panel is an inert picture of the product (WCAG 1.4.3's incidental case; axe skips an
  `inert` subtree), and every value inside is in foreground ink.
- **The three screens** (`components/landing/who-frames/*.tsx`, async server components like the how frames, built
  from components/landing/how-frames/parts.tsx — FrameScreen, Focal, Facts, FakeButton, Act, StateWord, Progress,
  Amount, Units, Data — every word a product key, every figure the sample's, lib/landing/sample.json):
  (1) PEOPLE · the sign-up's first question (components/auth/signup-form.tsx): FOCAL the question itself,
  `auth.signup.kindLabel` "Who is this account for?", at `FOCAL_SIZE` weight 500 with no label (the bar names the
  screen; a money figure would be a number the sign-up never shows); ROWS the two answers as chooser rows,
  `auth.signup.kindCompany` / `kindCompanyHint` and `auth.signup.kindPersonal` / `kindPersonalHint`, "Just me" CHOSEN
  (`data-landing-frame-chosen`), the other plain at the same inset; then ONE field as a fact row, `auth.signup.emailLabel`
  with `auth.signup.emailHint` as the muted value (no address: the sample holds none); ACTION `<Act>` with
  `<FakeButton>` `auth.signup.submit` "Request access" and nothing after it. (2) TEAMS · a seller's transfer in "Your
  transfers" (app/[locale]/(customer)/market/_regions/mine.tsx): FOCAL the ticket's state, `states.slice.consent_requested`
  "Waiting for provider", under the list's own column word `market-common.rows.col.status` "Status"; ROWS
  `market-buyer.buy.capacity` the instrument, `transfers.buyerConfirm.facts.units` 100 PTU-month,
  `transfers.buyerConfirm.facts.price` $118.00, and `market-seller.detail.matchedAt` "Matched" (the transfer sheet's
  own) 12 Sep 2026 through `<Stamp mode="date">` — the sample's `matchedAt` is recorded, so it may be drawn; FOOT the
  path `<Progress>` On offer · Buyer found · Waiting for provider, the last on the light fill
  (`data-landing-frame-state="consent_requested"`). No press: nothing waits on the team. The state is said twice
  (large at the top, as the path's end) on purpose, as the brief asks — pending the founder's line, the path may go.
  (3) PROVIDERS · a consent request in the provider's inbox (app/[locale]/(provider)/provider/_sheets/request.tsx):
  FOCAL `provider.consents.detailTitle` "Consent request" over Seller → Buyer (`provider.consents.documents.field.
  {seller,buyer}`, the letter's own role words, never a company) with `common.provider.azure_foundry` under it; ROWS
  `provider.consents.documents.field.{instrument,units}`, then `landing.colState` "Status" with
  `provider.states.consentRequestState.sent` "Waiting for an answer" on the light fill (`data-landing-frame-state="sent"`;
  the sample's ticket stands at `consent_requested`, which is that request, sent); ACTION `<FakeButton>`
  `provider.consents.sign` "Consent" → `states.slice.consented` "Provider approved". It is NOT part 2's consent frame
  (the signed LETTER): its bar names the inbox, its focal label the request, its third row the open status where the
  letter shows the signed day, its press the portal's own word. Weight: 19, 36 and 29 elements (≤ 40 each); the section
  131 in all, the hero's 400 far off.
- **Deviation from the brief, on a house rule: "Just me" is chosen on the SOLID fill.** The brief drew it on the light
  location fill (`bg-accent-ui`); on the `bg-muted` panel in light that is a 0.97 → 0.925 step — the faint grey the
  founder refused for a selection (walk loop 2, 10 Oct 2026: "selection is a solid neutral fill, never a faint grey";
  the shadcn toggle row above) — and the CLAUDE.md checklist reserves `bg-accent-ui` for where you are and gives a
  chosen radio `bg-primary`. The product's own chooser draws a checked answer `bg-primary text-primary-foreground`
  with its hint at `opacity-80` (signup-form.tsx `KindRow`), so the picture does the same. One class to flip if the
  founder prefers the light fill.
- **parts.tsx, widened, the how screens unchanged** (tests/unit/landing/how-frames.test.ts still green, its markup
  identical): `WHO_FRAMES` / `WhoFrameKey` beside `HOW_FRAMES`, and `<FrameScreen frame>` takes either; `<Focal
  label>` is optional (the sign-up's question is its own focal line); `<Act state>` is optional (the press alone, no
  arrow). The state word in a fact row sits in an `inline-flex` box so its fill's padding counts in the row's height.
- **The entrance.** The h2 and each row are a `<LitOnView>` (the h2's carries `data-landing-who-title`); when the
  block's top passes 65 % of the viewport it gets `data-lit`. The words block and the screen are `.landing-rise`; in
  app/globals.css, next to `.landing-enter` and inside the same `@media (prefers-reduced-motion: no-preference)`:
  `[data-landing-section="who"] :is([data-landing-reader], [data-landing-who-title]):not([data-lit]) .landing-rise {
  opacity: 0 }` and, lit, `animation: landing-enter 0.6s cubic-bezier(.2,.7,.2,1) both` at `--enter-delay` (the screen
  150 ms after the words). Under reduced motion no rule applies: everything is simply there. Without JavaScript the
  section's `<noscript>` rule shows every `.landing-rise` at once (the how section's idiom).
- **The page order.** app/[locale]/page.tsx draws `<WhoFor locale>` right after `<HowScene>`: hero → how → who →
  published → never → questions → closing (was hero → how → published → who …). The published band keeps its own
  slanted top over the who section's foot.
- **The spec.** e2e/journeys/landing.spec.ts: `SECTIONS` in the new order; one new test (not run here — the
  orchestrator runs the browser), '(i) "who": three reader rows after the dark island, each with its screen on the
  right, words on the left; the rows rise when reached; the panels are pictures' — who right after how, no
  `data-theme`, three `[data-landing-reader]` in order, each with one aria-hidden inert `[data-landing-who-screen]`
  holding no control, chart, canvas or picture wider than 24 px, one h3 and one door; the screen right of the words from
  `md` and below them at 390; each row reached gets `data-lit` and its parts reach opacity 1 within 1.5 s; under reduced
  motion every part at opacity 1 at once, no animation. The (f) budgets are unchanged and hold: no button, no chip, 26
  words of prose; the page keeps ONE filled button, TWO outline doors and ONE chart. Unit tests:
  tests/unit/landing/who-frames.test.ts and who-for.test.ts.
- **Searched, and hand-written on purpose.** CATALOG SEARCH (`mcp__plugin_21st_21st__search`, 17 Oct 2026, by the
  orchestrator): "who it's for audience segments section three columns use cases" — #29418 Split Feature Section (a
  coloured panel, icons, buttons); #1965 Testimonials Columns; #28297 Content Section — PULLED: lucide icons, a Radix
  toggle group, a `text-orange-500` hue, `border` / `divide-y` rails as decoration, mask-image, `text-4xl` / `text-lg`;
  #19886 / #5574 pricing; #29577 marquee pills and a chat mockup; #26826 / #26827 comparison tables; #28310 Split
  Content Section — PULLED: imports `motion/react`, a serif face, react-wrap-balancer, an `outline` ring around the media,
  `filter: blur()` entrances, a remote `<img>`; #30001 statistic tiles. "feature section large product screenshot cards
  light background rounded panels" — #5541 bordered cards with a scrolling options list; #18898 Feature Bento with stat
  tiles; #29553 spotlight-border icon cards; #8706 / #8437 icon grids on framer-motion; #29549 animated illustrated
  cards; #26797 spotlight cards on hairline rails with corner marks; #9311 a carousel. "bento grid features section with
  mockups" — #9594 / #9205 / #6541 / #622 / #1197 bento grids with shadows, hover scale or skew; #27082 hairline lattice
  with metric tiles; #4439 colourful; #25310 About Bento stats. Each is an icon grid, a stat tile, a hue, a border or
  spotlight edge, motion or a carousel — nothing fits unmodified, so the section is hand-written from the house pieces
  (the type roles, `<InlineLink>`, the how-frames parts).

### Round 4 · landing part 3b records (17 Oct 2026, lane L3B-WHO; the who section, redesigned after the founder's reaction)

The founder, on part 3 (17 Oct 2026, verbatim): "good but different kind of users cannot be easily visibly seperated,
they must be, maybe with another animation or sth else. also "call to action" buttons are hard to notice. this part
needs to be improvised visually, and it must be easier to understand and not repeating itself on each part". Three
problems at once: (1) the three readers must be VISIBLY DISTINCT at a glance; (2) the three doors must be NOTICED; (3)
the section must not repeat itself row after row, nor repeat the how section's composition (words left, one frame
right). Kept from part 3: the section's attributes (`data-landing-section="who"`, `id="who"`,
`aria-labelledby="landing-who"`), the h2 and its size, the readers in the founder's order with their kept words
(`who.*.name`, `who.*.line`, `who.*.link` — no key added in either locale, so `pnpm merge-messages` was not needed), the
three hrefs and `data-landing-link` values, `WHO_NAME_SIZE`, `data-landing-reader`, `data-landing-who-screen`
(aria-hidden, inert, nothing to press, no `data-slot` inside), the one "Sample" a screen, <LitOnView> and
`.landing-rise`. Every changed file is backed up in work/landing/part-3b/before/.

- **Three shapes** (each root `data-landing-who-screen=<reader>` + `data-landing-who-shape`, fills only — no border,
  ring, outline or shadow anywhere):
  (1) PEOPLE · THE PHONE (`components/landing/who-frames/people.tsx`): a portrait device whose SHELL IS A FILL —
  `bg-foreground`, `p-2.5`, `rounded-[2.25rem]`, `w-[300px] md:w-[320px]`, centred in its column — with the screen inside
  (`bg-background`, `rounded-[1.75rem]`, `min-h-[560px] md:min-h-[600px]` — **520 / 540 since part 9**, the `@container`). No notch, no home bar, no
  status icons. In dark mode the tokens invert: a light phone with a dark screen, still a phone. The sign-up's first
  question re-flowed for a narrow screen, in the product's words (components/auth/signup-form.tsx): the bar
  `auth.signup.title` / "Sample"; the question `auth.signup.kindLabel`; the two answers as the product's chooser rows (the
  name `text-body` medium, the hint `text-footnote`, as `KindRow`), "Just me" chosen on the solid `bg-primary` fill
  (`data-landing-frame-chosen`); the Email field as the product's Field draws it — the label, an EMPTY `bg-muted` box
  (no address: the sample holds none) and the hint muted under it; the press `auth.signup.submit` full width at the
  screen's foot. 20 elements (cap 40).
  (2) TEAMS · THE DESK (`components/landing/who-frames/teams.tsx`): the widest shape on the page — `rounded-xl bg-muted
  p-5 md:p-6 lg:p-8 min-h-[24rem]`, the 7xl container's full width. The bar is the Market's own title
  (`market-common.workspace.title`, "Market") / "Sample". Two blocks from `md` (`1.2fr` / `1fr`, stacked below): LEFT
  THE BOARD — the hero quote board's keys and row grammar (components/landing/hero-tiles/quotes.tsx, deleted in part 8) at desk size:
  titled `landing.tiles.quotes.title` "Asks and agreed prices" (two of the four sample quotes are agreed prices, so the
  product's "Offers" would be untrue), the instrument and `register.form.unit.*` "per PTU-month" said ONCE under the
  title, then the four `sampleQuotes()` rows — <Units>, the state as a MUTED WORD (`states.<kind>.<code>`, no fill, no
  `data-landing-state`), <Amount> pushed right; a `divide-y` hairline between rows. RIGHT "YOUR TRANSFERS"
  (`market-common.views.label`): the ticket in the same row grammar (the instrument, 100 PTU-month, $118.00) and the
  path <Progress> On offer → Buyer found → Waiting for provider, the last on the light fill. Part 3's "Status" focal is
  gone: the state is said once, at the path's end. 61 elements (cap 64).
  (3) PROVIDERS · THE LETTER (`components/landing/who-frames/providers.tsx`): a PAPER SHEET on a desk — the desk
  `rounded-xl bg-muted p-6 md:p-10`, the sheet `bg-card text-card-foreground rounded-lg max-w-[520px] p-7 md:p-9`, a
  lighter fill with no shadow or ring (in dark mode card on muted is a quieter step, still a sheet). Inside: the bar
  `provider.inbox.title` / "Sample"; the title `provider.consents.documents.letter` "Consent letter" (`text-title`
  medium) and the provider it is addressed to (`common.provider.azure_foundry`, `text-headline` muted); "Seller →
  Buyer" in the letter's own field words; <Facts> with the letter's own fields Instrument and Units; the scope sentence
  `provider.consents.documents.perTransaction` (`text-body` muted, aria-hidden); the act `provider.consents.sign`
  "Consent" → `states.slice.consented` "Provider approved". It differs from part 2's consent frame by shape (light paper
  on a desk), by the scope sentence, by the portal's own press word and by the signing animation. 29 elements (cap 44).
- **Three compositions** (components/landing/who-for.tsx): people — words LEFT, the phone RIGHT
  (`md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] items-center`); teams — the words a BAND ABOVE
  (`md:grid-cols-[minmax(0,1fr)_auto] md:items-end`: the name and the line at the left, the door at the right end),
  the desk the full width below; providers — MIRRORED, the letter LEFT (`md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]`,
  the letter's root `md:order-first`, so the words stay first in reading order and on a phone) and the words right.
  Below `md` every row is words, then its shape (`gap-6`). Rows `gap-20 md:gap-28` apart.
- **Three animations**, each once, after the row rises (`data-landing-who-anim` on the row's <LitOnView>; app/globals.css,
  inside the first `@media (prefers-reduced-motion: no-preference)` beside the `.landing-rise` rules): "choose" — unlit,
  the chosen answer has no fill and the foreground ink; lit, the fill and ink arrive over 320 ms after 600 ms, and the
  phone's press rises on its own `.landing-rise` at `--enter-delay: 900ms`; "path" — the path's lines, each carrying
  `--i` (0, 1, 2), wait at nothing, then enter on `landing-enter` 0.45 s at `500ms + --i × 260ms`; "sign" — the
  letter's drawn press gets the new `landing-press` keyframes (scale 1 → 0.96 → 1, 0.35 s at 700 ms) and the arrow and
  the state (`[data-landing-frame-act] > :not(:first-child)`) wait at nothing, then enter at 950 ms. PARITY: under
  reduced motion none of these rules apply, so the fill, the path and the state are there at once; without JavaScript
  the section's <noscript> rule shows every `.landing-rise`, paints the chosen fill (`var(--primary)`) and shows every
  path line and the act. The entrance itself is part 3's, unchanged.
- **The doors: the landing's outline Button.** Each reader's door is the stock `<Button asChild variant="outline"
  size="lg" className="h-11 w-fit rounded-lg px-4">` over the anchor — how-scene.tsx's `Door` exactly, no arrow — on its
  own line under the words (`mt-2`), or at the right end of the teams band. people: the locale Link to
  `routes.auth.signup` (`data-landing-link="signup"`); teams: a plain `<a href="#how">` (`data-landing-link="how"`; the
  locale Link would prefix the hash with a path); providers: the locale Link to `routes.forProviders()`
  (`data-landing-link="provider"`). None carries `data-landing-cta="request-access-outline"`: the page keeps exactly two
  of those (how step four, the closing) and ONE filled button (the hero's). **landing.spec (f) revised**: the flat "at
  most one button a section" is now a per-section map, `const BUTTONS: Record<string, number> = { who: 3 }`, defaulting
  to 1, with the founder's line as its comment ("founder, 17 Oct 2026 (part 3b): the three readers' doors must be seen —
  one outline door a reader, three in the who section"). The prose budget is unchanged: the three lines, 26 words.
- **parts.tsx, widened again, the how screens unchanged**: `<FakeButton block>` (`w-full` instead of `w-fit`; the
  phone's press) and `<Progress stagger>` (each line's index in `--i`, for the "path" animation). Both default off, so
  the how frames' markup is as it was (tests/unit/landing/how-frames.test.ts green).
- **Named deviations.** (a) The landing's THIRD inline clamp: `PHONE_FOCAL_SIZE = clamp(1.5rem, 1rem + 2.2cqi,
  1.75rem)` (24 px to 28 px on the phone screen's own width, `cqi`), the question's size inside the phone and the ONE
  inline font size in that screen (pinned by tests/unit/landing/who-frames.test.ts); the desk and the letter set none,
  using `text-title` / `text-headline` / `text-body` / `text-footnote` only. FOCAL_SIZE (52 px at the widest) would not
  fit a 280 px screen. (b) The device's radii, `rounded-[2.25rem]` (the shell) and `rounded-[1.75rem]` (the screen),
  outside the five radius tiers: they are a phone's corners, not a UI container's, and nothing else on the page uses
  them. (c) From the brief: the letter's Seller and Buyer are NOT drawn as two label/value fact rows — the sample names
  no company, so the rows would print "Seller  Seller" / "Buyer  Buyer"; the two field words make one "Seller → Buyer"
  line instead (rule 2: if the sample holds no value, draw none). The board keeps all four quotes, so its last row
  ("100 PTU-month · Waiting for provider · $118.00") is the team's own transfer, the one the right block follows.
- **The spec.** e2e/journeys/landing.spec.ts: the header and the DOM contract name the shapes and the animations; (f)
  carries `BUTTONS`; the '(i) "who"' test is rewritten (not run here — the orchestrator runs the browser): the shapes
  phone · desk · letter in order, each a picture; three outline doors with their hrefs, 44 px, no `data-landing-cta`, the
  page still at two request-access doors; from `md` the phone right of its words, the desk below its band at the row's
  full width, the letter left of its words, and at 390 every shape below its words; unlit, the parts at nothing, the
  chosen answer without its fill, the path and the letter's state at nothing; reached, `data-lit` within 1.5 s, the
  parts whole and the end states (the chosen fill equal to the press's primary fill, every path line at opacity 1, the
  act's press, arrow and state at opacity 1) within 2.5 s; under reduced motion all eight `.landing-rise` parts at
  opacity 1 with no animation, the chosen fill there at once, the path and the act unanimated. Unit tests rewritten:
  tests/unit/landing/who-frames.test.ts (shapes, caps 40 / 64 / 44, the one inline size, the chosen fill, the path's
  `--i`, the letter's fields, the two widenings) and who-for.test.ts (the three compositions, the doors as outline
  anchors, the noscript parity, the CSS rules).
- **Searched, and hand-written on purpose.** Part 3's catalog search (above) covered the section; part 3b adds two kinds
  of piece, a device shell and a letter sheet, so ONE more search was run (`mcp__plugin_21st_21st__search`, 17 Oct 2026,
  components): "phone device mockup frame showing an app screen, and a paper document letter sheet" — #23322 Great UI
  Mobile Mockup (a realistic chassis with a status bar and a chat UI), #6474 Iphone Mockup (a wallpaper image slot),
  #29339 iPad Mockup and #1542 iPhone 16 Pro (SVG device frames wider than 120 px, made to hold a screenshot), #23323
  Great UI Macbook Mockup and #1540 Macbook Pro (3D / SVG laptops), #20020 Phone Mockups 1 (an autoplay carousel with
  controls), #36599 Hairline Phone and #36593 Hairline Exploded (isometric line drawings that move with the pointer),
  #24478 Hero Section with Device Mockups (a blur-in hero over a screenshot), #31173 Screenshot Capture (a flash and swipe
  animation), #1111 Safari (an SVG browser frame). No letter sheet came back. Each is an SVG or image frame for a
  screenshot, a status bar or notch, a carousel, a line drawing or motion of its own — where the house draws its own
  screen in HTML from message keys, with the body as a fill. Nothing fits; the shapes are hand-written from house pieces.

- **Follow-up the same day (the orchestrator, after the founder's line on the first 3b capture — "the outer grey thing
  is looking bad, fix").** The letter stood on a second grey panel (a `bg-muted` desk around a `bg-card` sheet): two
  nested containers read as a box in a box. Now the sheet is the only container — the root itself, `rounded-xl
  bg-muted text-foreground`, at most 560 px wide, `p-7 md:p-9`, `md:order-first`; no `bg-card`, no desk. The letter
  reads from its portrait proportions and its words (the phone is a tall dark shell, the desk a wide muted panel, the
  letter a portrait muted sheet). tests/unit/landing/who-frames.test.ts pins one container and no second ground.

### Round 4 · landing part 4 records (17 Oct 2026, lanes L4-BAND, L4-NEVER and L4-REMOVE; the prices band retired, "What we never do" rebuilt and then removed)

- **What went.** The strip of today's values after the who section: `components/landing/published-band.tsx`,
  its client wrapper `components/landing/band-marquee.tsx`, the catalog marquee under it (`components/ui/marquee.tsx`,
  with `components/ui/marquee-utils/use-in-view.ts`) and, in `app/globals.css`, the `--animate-marquee-x|y` properties
  and the two `@keyframes marquee-*`. The hero's bento already shows the price index as a tile with its value and its
  day, and the header's Prices link goes to `/series`, so the band said it a second time. The page renders hero → how →
  who → questions → closing (the never section that stood between who and questions after this lane was built and
  removed the same day; the last bullet). `app/[locale]/page.tsx` no longer reads `publishedSeries()` (the hero's caption is
  the frozen sample's), nor `latestAsOf` / `publishedTableLabels` (both stay: Prices uses them) nor the clock. The
  marquee rows of §5 (the C4 named deviation and the install record) are struck above, not removed.
- **What stayed.** `components/ui/marquee-utils/use-media-query.ts`: the hero and how scenes import it, and
  two unit tests mock it by that path (the folder keeps its name). The message keys `landing.published`,
  `publishedEmpty`, `bandLabel` and `seeAllPrices` have no reader now and are left in place (no test fails on an unused
  key; a later part may use them for the footer); `howBuilt`, `colName`, `colValue` and `colAsOf` are Prices'.
- **Where the beacon's `band` target lives now.** `components/landing/beacon.tsx` keeps its event name and its
  `[data-landing-band]` query. The attribute moved to the hero's bento: the grid that carries `data-landing-tiles`, in the
  static tree and in the scroll tree (only one of the two is ever in the DOM). The scroll tree's grid is on screen from the
  first frame, behind the words, but `inert` until the first scroll brings the tiles in, so an IntersectionObserver alone
  would count every view; the beacon also waits for `inert` to go (a MutationObserver on that one attribute), which
  keeps "band reach" meaning "scrolled to the bento" at every width. The wire contract (`lib/landing/contract.ts`) is
  unchanged but for its comment.
- **The spec.** `e2e/journeys/landing.spec.ts`: `SECTIONS` loses `published`; the beacon test scrolls to the end of the
  hero's track and expects no `band` before it, one after; the band's marquee tests and the reduced-motion hand-scroll
  box test are deleted, with the band's 56 px item height; the doors test takes Prices from the header
  (`a[data-landing-nav-link="prices"]`) and the method from the footer; the number-strings test reads every
  `[data-landing-data]` block of the page instead of the band's links. `tests/unit/charts/prices-page.test.ts` no longer
  renders the front door.

~~**Lane L4-NEVER: "What we never do", rebuilt as the page's second dark island** (`components/landing/never-band.tsx`,
`<NeverBand locale>`; every touched file backed up in work/landing/part-4/before-never/).~~ **REMOVED 17 Oct 2026, part 4 (lane L4-REMOVE; the last bullet). This block stays, struck, as the record of what was built.**

- ~~**What it is.** The page now runs dark (hero, how: letter-lit headlines) → light (who: shapes and doors) → dark again
  for the four promises, so the trust statement bookends the product in the hero's own voice. The section keeps its
  contract (`data-landing-section="never"`, `aria-labelledby="landing-never"`) and gains `id="never"` and
  `data-theme="dark"`, on the stage ground and ink the how island paints (`ISLAND`, the same object as how-scene.tsx
  `GROUND`, which lives in a client module and so is written again here; a unit test holds the two sources equal). The
  words are the approved `neverDo.*`, word for word in both locales; no key was added or changed, so
  `pnpm merge-messages` was not needed. The inner block is `mx-auto w-full max-w-7xl px-6 py-28 md:py-36`; the section
  keeps `mt-24 md:mt-32` of the page's own ground above it (the old band's `mt-32`), since the who section ends at
  `pb-8`.~~

- ~~**The ellipse retired.** The Round 3 band (`bg-foreground` / `text-background` on a layer cut by
  `clip-path: ellipse()`, a two-column list, a text link) is gone: straight edges, as the hero and how islands.~~

- ~~**The h2** is `neverDo.title` as `<LitLetters as="h2" trigger="view">` at the how section's display line,
  `neverTitleSize` (the formula of how-scene.tsx `howTitleSize`, pinned equal by tests/unit/landing/never-band.test.ts,
  as who-for.tsx's `whoTitleSize` is), `mb-12 md:mb-16`.~~

- ~~**The four lines are a litany**: a `<ul role="list">` (`m-0 list-none p-0 flex flex-col gap-6 md:gap-8`), money →
  keys → consent → price, each `<li data-landing-never-line=<key>>` holding one `<LitLetters as="p" trigger="view">` at
  weight 500, leading 1.15, `max-w-[26ch]`. They light IN SEQUENCE on ONE trigger: each run starts at its own offset,
  0 / 350 / 700 / 1050 ms (`NEVER_LINES`), after the section is reached.~~

- ~~**Named deviation of the type roles: `NEVER_LINE_SIZE`.** The lines are set by the inline clamp `NEVER_LINE_SIZE =
  clamp(1.75rem, 1.15rem + 1.9vw, 2.5rem)` (28 px on a phone, 40 px from about 1300 px wide) — the SAME clamp as
  `WHO_NAME_SIZE` (part 3), so the landing has one line size, not a fourth one; a unit test pins the two equal. It is
  written again rather than imported so the section does not depend on the who section's module.~~

- ~~**`<LitLetters>` gained three things** (`components/landing/lit-letters.tsx`): `as="p"` (a line of running text),
  `lineHeight` (unitless, 1.04 by default — the component writes its leading inline, so a `leading-*` class could not
  set it) and `offsetMs` (written once on the root as `--lit-offset`). app/globals.css's letter rule now reads
  `animation-delay: calc(var(--lit-offset, 0ms) + var(--lit-delay))`. Without the two new props the markup is byte for
  byte what it was (the hero's h1 and the how h2; their tests are unchanged and green), and an unset `--lit-offset` is
  0 ms.~~

- ~~**The door** is the landing's outline Button: `<Button asChild variant="outline" size="lg" className="h-11 w-fit
  rounded-lg px-4">` over the locale `Link` to `${routes.method}#fees`, `data-landing-link="fees"`, no
  `data-landing-cta` (the page keeps two request-access doors) — how-scene.tsx's `Door`. Under `data-theme="dark"` the
  Button draws its dark arm (`dark:border-input dark:bg-input/30`, the `dark` custom variant matches `[data-theme="dark"]
  *`), as the how door does. It sits in a `landing-rise mt-12` wrapper (`data-landing-never-door`) that rises in at
  `--enter-delay: 1300ms`: on the Button itself the animation's `both` fill would hold its 1 px press.~~

- ~~**The entrance.** ONE `<LitOnView data-landing-never-lit>` holds the h2, the lines and the door: when its top passes
  65 % of the viewport it gets `data-lit` and so does every `.landing-lit` inside. The rise rules
  (`[data-landing-section="never"] [data-landing-never-lit]…`) sit in the first `prefers-reduced-motion: no-preference`
  block beside the who section's. Reduced motion: no rule applies, letters solid and the door there. Without JavaScript
  the section's `<noscript>` rule shows every letter and the door. Phones: the same tree, the clamps shrink.~~

- ~~**Budgets.** One button in the section (`BUTTONS` default), no chip, no chart, no digit; the four sentences are the
  only prose — 29 words in English by landing.spec (f)'s count (the sr-only copy of each line is counted, the
  aria-hidden letters are not), under its 30. The (h) test holds: `credits` is still said only in this section.~~

- ~~**The spec.** e2e/journeys/landing.spec.ts adds '(i) "never": the second dark island — four promises light line by
  line when reached, one outline door; solid at once under reduced motion' (not run here): after the who section,
  `data-theme="dark"`, the how island's ground, no clip-path; four `[data-landing-never-line]` in order, each one
  `.landing-lit` named by its sentence; unlit below the fold; scrolled to the lit line, `data-lit` within 1.5 s, each
  line's earliest letter starting at 0 / 350 / 700 / 1050 ms, every letter solid and the door in within 3 s; one
  outline anchor to `/<locale>/method#fees`, 44 px, no `data-landing-cta`, the page still at two request-access doors;
  under reduced motion every letter and the door at opacity 1 with no animation. tests/unit/landing/never-band.test.ts
  (22 tests) holds the markup, both locales, the sizes, the CSS and `<LitLetters>`' props.~~

- ~~**Searched, and hand-written on purpose.** ONE catalog search (`mcp__plugin_21st_21st__search`, 17 Oct 2026,
  components, limit 12): "manifesto statements section large typography trust principles list" — #35508 Giant Wordmark
  Footer (a procedural SVG alphabet over a disc-and-slab backdrop: a footer, not a statement list), #36082 Testimonials
  Section with Logo Marquee (quote cards, star ratings, portraits, a marquee), #4582 Minimalist Hero (a portrait photo
  on a yellow circle: a hue and an image), #9637 Editorial Testimonial (one quote with an attribution), #6268 and #6286
  uilayout testimonial (review cards, avatars, social proof), #37262 Typography (text primitives: a second type scale
  beside the house's seven roles), #26568 Vertical Testimonials Marquee (auto-scrolling cards behind edge fade masks),
  #26705 Worth Keeping CTA (a giant marquee behind a heading, a badge and a seal button), #26889 Minimal Logo Kicker
  Strip (a logo row under an uppercase kicker), #18931 Testimonials Five (a quote icon and an avatar), #38220 Newsletter
  Signup Section (condensed capitals and a hard-bordered card holding a form). Each is a testimonial, a marquee, a
  footer or a form — cards with borders, icons, portraits, a hue or motion of its own — where this section is four
  sentences of the house's own copy lit by the hero's own letters. Nothing fits; the section is hand-written from house
  pieces (`<LitLetters>`, `<LitOnView>`, the stock outline `Button`).~~

- **Lane L4-REMOVE: "What we never do" removed** (17 Oct 2026; every touched file backed up in
  work/landing/part-4/before-remove/). The founder, shown the section built an hour earlier: "this looks terrible. "what
  we never do" is not a necessary part on a landing page I think, so this is terrible build by you". So the section is
  gone from the page, not put back to the old inverted band: `components/landing/never-band.tsx` and
  tests/unit/landing/never-band.test.ts are deleted, and `app/[locale]/page.tsx` renders hero → how → who → questions →
  closing (five sections; the header comment says so and why). `components/landing/lit-letters.tsx` is restored byte for
  byte (`cmp` against work/landing/part-4/before-never/: no `offsetMs`, no `lineHeight`, `as` is `h1 | h2` again).
  app/globals.css has its single `animation-delay: var(--lit-delay)` back and loses the two `never` rise rules and the
  part 4 sentence in the letters' comment (a `diff` against the before-never copy is empty; the band lane's marquee
  removal stands). The hero's never line under its button (`landing.never`) carries the promise on its own. The
  `landing.neverDo.*` keys have no reader now and are left in place in both locales (no orphan-key test; the sentences
  may return elsewhere). e2e/journeys/landing.spec.ts: `SECTIONS` is five, the '(i) "never"' test is gone, (g) no
  longer asserts a fees door (the only one lived in the removed section; the method is still the footer's link) and
  (h)'s `credits` allowance is the folds' alone. The §5 rows and the Stage 10 list above are struck, not removed.

### Round 4 · landing part 5 records (17 Oct 2026, lanes L5-Q and L5-CLOSE; the questions removed, the closing rebuilt)

The founder, 17 Oct 2026, after part 4: "only the closing with visual show" — below the readers the landing keeps only the
closing. Each lane backs up every file it touches in work/landing/part-5/before/ (rollback only, never restored).

- **Lane L5-Q: the questions section removed** (17 Oct 2026; mechanical, ahead of the closing's rebuild). Removed 17 Oct
  2026, part 5: the founder — below the readers only the closing; the file is deleted. `components/landing/questions.tsx`
  is deleted (it imported only the house `<Fold>`, `components/app/fold.tsx`, which stays: the app's forms and sheets use it), and
  `app/[locale]/page.tsx` renders hero → how → who → closing (four sections; the header comment says so and why). The
  header's third link is the readers' section: `href="#who"` (a native in-page anchor, like the how link),
  `data-landing-nav-link="who"`, its label the existing `landing.who.title` ("Who it is for" / "Kimler için") — no new key; the
  order is how · prices · who. e2e/journeys/landing.spec.ts: `SECTIONS` is four ("four sections in order"); the "(f) the
  questions are house folds" test is gone; the "(i) the overlay header" test asserts the third link is `who` → `#who`, its text
  `landing.who.title`, and `#who` once; the (f) prose reading no longer leaves out a fold's `summary` or a closed `details`
  (nothing on the page draws one); the (h) `credits` allowance for `[data-fold]` is removed (it was the folds' alone, and the
  five answers never said the word), so every forbidden word is held on the page's whole text with no exception; the DOM
  contract comment loses the questions lines. The `landing.questions.*` message keys have no reader now and are left in
  place in both locales (no orphan-key test; the sentences may return elsewhere), as `landing.neverDo.*` were in part 4.
  `header.nav.prices` stays. The §5 table has no row for the questions; the faq-05 record above and the header-links record
  in the landing rebuild list are struck, not removed.

- **Lane L5-CLOSE: the closing rebuilt as the page's set piece — "the market becomes the mark"** (17 Oct 2026, opus;
  backups in work/landing/part-5/before/). THE FOUNDER (17 Oct 2026, verbatim, asked what stays below the readers):
  "only the closing with visual show. it must be visually best thing the users see in the landing page of ours with trade
  message of "trade unused AI capacity" bla bla thing we have." So the closing says the house message and is the page's
  one visual EVENT after the hero.
  - **The section.** `components/landing/closing.tsx` (a server component) renders the words and the no-script drawing
    and hands both to the client `<ClosingScene>` (`components/landing/closing-scene.tsx`), the pattern of the hero's
    tiles. `<section id="closing" data-landing-section="closing" aria-labelledby="landing-closing" data-theme="dark">` —
    the third and last dark island, on the how section's GROUND object (`--landing-stage-0` / `--landing-stage-1`), after
    the who section with page ground above it (`mt-24 md:mt-32`).
  - **The words, kept.** The h2 is `landing.lede` ("Transfer the AI commitment you won't use." / "Kullanmayacağınız yapay
    zekâ taahhüdünü devredin.") — the founder's "trade unused AI capacity" is that sentence with the house verb; NO new
    key (`closing.title` has no reader now and is left in place). It is `<LitLetters as="h2" id="landing-closing"
    trigger="view">` inside a `<LitOnView data-landing-closing-words>`, at `closingTitleSize` — the same formula as
    who-for.tsx `whoTitleSize` (tests/unit/landing/closing.test.ts holds them equal). Under it, unchanged in words,
    attributes and classes: the outline Request access (`<Button asChild variant="outline" size="lg" className="h-11
    rounded-lg px-4">` over the locale Link, `data-landing-cta="request-access-outline"` — the page's two stay two), the
    waitlist line (`data-join-waitlist`, the link `data-landing-link="waitlist"`), and `<PricesSubscribe>` with its labels
    object key for key. The door with the line and the form are `.landing-rise` parts (`--enter-delay` 350 ms and 500 ms):
    two new rules in app/globals.css's first `prefers-reduced-motion: no-preference` block, keyed on
    `[data-landing-section="closing"] [data-landing-closing-words]`, beside the who section's two (who-for.test now pins
    exactly those four `.landing-rise` rules — tighter, not looser). The section's prose stays "Not ready for an account?",
    the prices sentence, its label and its note (24 words in English by the spec's reading).
  - **The design: the market becomes the mark.** ONE `<canvas aria-hidden="true">` in the mark's column
    (`components/landing/closing-mark.tsx`; no role, no chart attribute, no figure attribute — a decoration, not the
    landing's chart; e2e/fixtures/measure.ts counts none of it). THE GEOMETRY (`lib/landing/mark-geometry.ts`, pure,
    tests/unit/landing/mark-geometry.test.ts): mark-open.svg's 16 × 14 box and its three rectangles (9, 16 and 11 wide,
    3.4 tall, 1.9 apart), scaled uniformly — a unit is the smaller of min(width, 720 px) / 16 and height / 14 — and
    centred; the bars cut into quarter-unit columns, 36 + 64 + 44 = 144 STICKS, each a quarter unit wide (STICK_GAP 0 since
    the first capture, see the follow-up below; fills only) and 3.4 units tall. THE FIELD: every stick also stands on a tape across the whole canvas — 144 places
    at an even pitch with a little jitter, on one baseline at 78 % of the height, 0.6 … 2.6 units tall (a seeded walk
    with noise and a slight rise to the right, so it reads as a market), half the tape's pitch wide; which stick takes
    which place is a seeded shuffle. THE INKS, by the tape's own direction, like the hero's candles: the 18 sharpest rises
    `--up` (12 %), the 37 smallest moves the faint `--landing-stage-3` (26 %), the other 89 the muted `--landing-stage-4`
    (62 %) — NEVER `--down`, never red; the end ink `--landing-stage-1`, the lockup's white; mixed in RGB from
    `oklchToRgba`. Every draw is seeded (a small LCG, its seed mixed from the stick's index): no `Math.random`, so every
    render agrees.
  - **The scroll contract.** From `md` with motion allowed and a window at least 640 px tall: a TRACK `h-[220svh]`
    holding ONE sticky stage (`sticky top-0 h-svh`, never `fixed`), the words left and the mark right
    (`md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] items-center md:gap-12`, `max-w-7xl`), the canvas
    `h-[min(56svh,520px)]`. `components/landing/use-track-progress.ts` (a passive scroll listener, one requestAnimationFrame;
    the hero's `trackProgress`) writes `--p` (0 at the track's top, 1 at its end, four places, only when it changes) and
    `data-landing-closing-phase` field · forming · mark on the section, and hands p to the canvas through a small store.
    THE PHASES (pure functions of p): FIELD p < 0.30 — the tape stands, its heights breathing ±8 % over 4 s in a slow
    swell along the tape (fading out from 0.20); FORMING 0.30 … 0.85 — each stick flies on its own window 0.40 long,
    leaving between 0.30 and 0.45 by its stagger d ∈ [0, 0.25] (three quarters its column, one quarter seeded jitter, so
    the bars grow from their left edge like a bar chart drawing itself), x, y, width, height and ink lerped on an in-out
    cubic, in straight lines — no arc, no rotation, nothing scaled as a whole; MARK p > 0.85 — the three bars, white and
    still. A frame is the position for the current p, so scrolling back takes the mark apart. THE LOOP ends: nothing is
    painted off screen (an IntersectionObserver); a scroll step paints once, inside the scroll's own frame; a
    requestAnimationFrame loop runs only while the field breathes. The canvas is its box at the device-pixel ratio,
    capped at 1.5 (`MARK_DPR_CAP` === the hero chart's `DPR_CAP`); a ResizeObserver recomputes the slots.
  - **The static tree and the no-script bars.** Below `md`, under reduced motion and in a window under 640 px tall: no
    track, nothing sticky, no `--p`, the phase `mark`; the words, then the SAME canvas drawing the finished mark at once
    (`still`: no loop), `h-[40svh] min-h-[220px]` on a phone (`py-20`, `gap-10`, words first), side by side from `md`.
    A still canvas rather than the three fills: it draws the mark made of its sticks, the object the scroll tree ends on.
    WITHOUT JAVASCRIPT the scroll tree is served and a `<noscript>` rule lays it out the static way (the letters and
    rising parts solid, the empty canvas hidden), and a server-side `<noscript>` in the mark's column draws THREE FILLS
    with the bars' proportions (56.25 % / 100 % / 68.75 % wide, 3.4/14 tall, 1.9/14 apart, in a 16 × 14 box at most
    720 px wide and no taller than the canvas, `bg-(--landing-stage-1)`) — no image (the lockup carries the wordmark, and
    a wide picture is not drawn in a section), no SVG.
  - **Deviations from the brief, and why.** (1) `--p` has NO CURVE (the brief: "the hero's eased idiom"): the phases are
    thresholds on p and each stick eases its own flight; the hero's cubic ease-out would have spent the whole flight in
    the first half of the track — the how section's reasoning. (2) The phase attribute switches at 0.30 / 0.85, the
    choreography's own thresholds (the brief: 0.35 / 0.85), so it never says "field" while sticks fly. (3) The brief's
    per-stick formula (q = (p − 0.30 − d·0.55·0.45) / 0.45) ended every flight by 0.81 while its test asked for 1 at 0.85;
    the flights here span exactly 0.30 … 0.85 (the first leaves at 0.30, the last lands at 0.85). (4) A unit is also
    held to the canvas's height / 14: at `min(56svh, 520px)` a 720 px-wide mark (630 px tall) would not fit. (5) A field
    stick is half the tape's pitch wide, not the end width: 144 end-width sticks cannot stand side by side in one canvas;
    a stick widens as it flies. (6) The green is a rise, not a random 12 %: `--up` means direction (CLAUDE.md rule 7). (7)
    The stagger leans left to right (the brief: seeded), so the bars GROW like a chart — still seeded and within
    [0, 0.25]. (8) The short-window guard (640 px) the how section has too. The e2e test reads the canvas with
    `getImageData` (the hero test's way) rather than `toDataURL` through a second canvas.
  - **The spec.** e2e/journeys/landing.spec.ts: '(i) "closing": the third dark island …' — the last section, after who, on
    the hero's ground, the h2 named by the lede; pinned, never fixed, a 2.2-screen track; one aria-hidden canvas, no
    chart, the page's one chart the hero's; the doors two, one form submit; `--p` 0 at the track's top and 1 at its end;
    the phase field / forming / mark at 0 / 0.6 / 1 and the canvas's `data-drawn` with it; at the top the bars' places
    not white, at the end three points inside the three bars white and the gap between bars the ground (nothing
    painted), scrolled back not white again; fewer than 200 elements, no filter. Under reduced motion: no track or
    sticky layer, the mark drawn at once and still, every part solid. At 390: no pin, the words before the mark, the
    canvas 40svh and inside the screen, the bars white, nothing sideways. The geometry the spec samples is the same
    module the canvas paints from.
  - **CATALOG SEARCH** (17 Oct 2026, `mcp__plugin_21st_21st__search`, the orchestrator's): "closing CTA section canvas
    particles form logo scroll animation" — #29769 CTA with floating gallery (images), #4518 Logo Particles (PULLED: 5,000
    cursor-reactive particles sampled from an image on a full-viewport black canvas, fixed hexes, a blue link, hover-only
    — not scroll-driven, not our mark's three rectangles), #1960 gallery CTA, #17441 cinematic product scroll (grayscale
    masks, a slider), #27553 CTA with a neuro-noise shader (a hued shader wash), #10097 cursor particles typography,
    #19341 Tron banner (glow, scanlines, corner marks), #25583 floating dots CTA (a gradient button), #8966, #1679
    Sparkles, #9320, #8386 text marquee; "shader background section dark minimal monochrome" — #19507, #5293, #21812,
    #27236, #26188, #19967, #27237, #35664, #25494, #2510 (WebGL shader washes with 2–5-colour palettes: hued glows the
    references exclude), #7586 grid background, #29387 shader variants; "call to action section big headline email input
    button dark" — #19857, #31727, #38220, #19354, #610, #28155, #18475, #3, #26705, #4708 (centred CTA blocks with their
    own headings and fields; #26705 a monochrome marquee; #31727 a word-by-word headline and an avatar row). The lane's
    own (the same day): "scroll scrubbed bars assemble into logo canvas sticky section" — #19344 scroll-linked video
    scrubber, #26066 Split Canvas (a WebGL pixel-blind image transition), #12213 Hero Scrub (an image sequence, GSAP),
    #12461, #26559 Glyph Portal, #30118 scroll gallery, #26151 / #27531 / #9331 logo marquees, #33309 services stack,
    #31720, #13583 (GSAP portrait wall); "scroll-driven particles morph into shape sticky canvas" — #25612 (an ASCII
    canvas in an iframe), #12432 / #18358 cursor trails, #10097, #7994 (gooey cursor), #2518 fluid, #8084 particle text
    (cursor), #35226 (WebGL image carousel), #25586, #38279, #26169 (WebGL, cursor). Each is an image gallery, a hued
    shader, a cursor toy, a marquee, a video or image scrubber, or a CTA block with its own form; nothing is a
    scroll-driven assembly of our mark from fills, so it is hand-written from the house pieces (the hero's canvas and
    track idioms). No `motion`, no new dependency.

- **Follow-up the same day (the orchestrator, after the first captures).** With a 2 px gap between the landed sticks the
  finished bars were striped — a barcode, not the Open mark. `STICK_GAP` is now 0: the sticks stand half a pitch wide in
  the field, widen in flight to the full quarter unit, and FUSE into the three solid white bars when every stick has
  landed (lib/landing/mark-geometry.ts; the geometry tests re-pinned). The performance probe after part 5
  (work/landing/perf/after-part5.json): 661 page nodes, load CPU 59 ms, scroll CPU 158 ms, no frame over 34 ms, 17 MB.

- **Part 5b — lane L5B-CLOSE: the chart you met first becomes the mark** (17 Oct 2026, opus; backups in
  work/landing/part-5b/before/, the lane's notes work/landing/part-5b/LANE.md). THE FOUNDER (17 Oct 2026, verbatim, on the
  closing built an hour before — a tape of 144 thin sticks floating mid-height in the right column): "the graph you
  created looks independent from the part it belongs, so that makes it look weird, also in the hero section we made this
  graph thing a "candle graph" I think it will be better like that. enhance the design of that". Two orders: the figure
  BELONGS to the stage, and it is the hero's CANDLESTICK chart. Kept from part 5: the set piece (the market becomes the
  mark on scroll, reversible), the words, the door, the waitlist line, the prices form and its labels, the dark island,
  the 220svh track and its sticky stage, `--p` and `data-landing-closing-phase` (field < 0.30 ≤ forming ≤ 0.85 < mark),
  the static tree, the no-script bars, one aria-hidden canvas (no role, no chart attribute, no figure attribute, no image,
  no SVG — it draws candles, yet the landing's one chart stays the hero's), `MARK_DPR_CAP` 1.5, the ResizeObserver, the
  inks read from the section once a run, the tests' shape.
  - **The figure is the stage's backdrop — the hero's BandFigure idiom.** In `closing-scene.tsx` the canvas left the
    grid: the band is `<div class="absolute inset-x-0 bottom-0 z-0" data-landing-closing-figure>` inside the sticky
    stage, full-bleed (no gutter), `h-[max(300px,46svh)] md:h-[max(340px,50svh)]`, the canvas filling it; the hero's
    `.landing-band-fade` top mask is on the canvas's wrapper, the layer that moves; the words are the `relative z-10`
    layer above it. Named `ClosingBand`, apart from the chart library's band component (tests/perimeter/boxes-and-charts
    counts that tag), as the hero's `BandFigure` is.
  - **The field is the hero's chart.** `lib/landing/mark-geometry.ts` no longer invents a tape: `closingField()` runs
    `chartGeometry()` (lib/landing/chart-geometry.ts, the hero's module) on the SAME closes — app/[locale]/page.tsx hands
    `indexValues` to `<Closing values>` → `<ClosingScene>` → `<ClosingMark>` — across the canvas's FULL width with the
    hero's `daysPerCandle` (60 candles from 768 px, 30 below), `plotTop(width)`, `PLOT_BOTTOM`, slot, body and wick
    shares; a candle's shape is the hero's `candleAt` (wick and body). The inks are the hero's `CHART_INKS`, imported
    by the painter (a rise `--up`, a fall `--landing-stage-4`, a doji `--landing-stage-3`, the end `--landing-stage-1`;
    never `--down`, never red).
  - **The column mapping.** The stick count is now the candle count N: the mark is cut into N columns over its three
    bars by their widths 9 : 16 : 11 (`columnsPerBar`: each bar its whole share, the columns left over to the bars
    widest first — 60 → 15 / 27 / 18, 30 → 7 / 14 / 9 — and never a bar without a column from three up), and candle i,
    left to right, takes column i in reading order: the chart's left part becomes the top bar, its middle the long
    middle bar, its right part the bottom bar. A column is a solid slice of its bar on whole canvas pixels, touching its
    neighbours (no gap: the bars fuse into the solid white mark).
  - **The flight.** Per candle, its own progress q (`formProgress`, its stagger d by its slot column, 0 … 0.25 left to
    right; every flight 0.40 long inside 0.30 … 0.85; in-out cubic): its BODY goes from its rect on the chart to its
    column in a straight line (x, y, width and height share one progress); its WICK SHRINKS to nothing — its height ×
    (1 − e), centred on the moving body, never wider than it; its ink goes from the candle's to the stage's white.
    Reversible: after the reveal a frame is a pure function of p.
  - **Where the mark forms.** Inside the band, at the RIGHT, standing on its foot (`markLayout`): its box is 44 % of the
    canvas's width from 768 px, never over 520 px; a unit is the smaller of the box over 16 and (the band's height −
    24 px) over 14; its right edge is the page's content edge (`(width − min(width, 1280)) / 2 + 24 px`, the
    `max-w-7xl px-6` column) and its bottom bar's foot 12 px above the canvas's foot. At 1440 × 810: a 435 × 381 mark
    whose right edge meets the prices form's; at 1440 × 900 the 520 px cap. So the chart gathers into the logo at the
    stage's bottom right, under the right column's air, while the words keep the top left.
  - **The words and the form.** The words are one `<LitOnView data-landing-closing-words>` grid, `mx-auto grid w-full
    max-w-7xl grid-cols-1 items-start gap-12 px-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]`, in the stage's `z-10`
    layer at `pt-[14svh]` (top-anchored, so nothing of theirs sits on the band's mark): LEFT
    `[data-landing-closing-message]` — the h2 (`landing.lede`, `<LitLetters trigger="view">`, `closingTitleSize`), the
    outline Request access and the waitlist line, verbatim; RIGHT `[data-landing-closing-form]` — `<PricesSubscribe>`,
    its labels object key for key, in `landing-rise flex w-full min-w-0 md:max-w-[26rem] md:justify-self-end md:justify-end
    md:pt-2` (its sentence near the h2's first line, its form flush with the content edge). Below `md`: the message,
    the form, then the band. The `.landing-rise` entrances are as before (letters from 0, door 350 ms, form 500 ms under
    `[data-lit]`; the four pinned rules unchanged).
  - **The reveal on reach; the breath removed.** In the field nothing is drawn until the band is REACHED, then the
    chart is revealed once, stick by stick, by the hero's `revealProgress` / `revealDuration` (24 ms apart, 160 ms each,
    each candle growing vertically from its open, as in the hero); one requestAnimationFrame loop runs only for the
    reveal and ends; afterwards the chart is STILL and a scroll step paints one frame. Part 5's breath (±8 % over 4 s)
    is deleted: a chart does not breathe. `data-reveal` seed · running · done on the canvas's wrapper (the hero chart's
    word) is for the journeys. Reached at the mark (a reload at the track's end), nothing is revealed.
  - **The static tree and the no-script bars.** Below `md`, under reduced motion and in a window under 640 px tall: a
    `mt-24 flex min-h-[80svh] w-full flex-col md:mt-32` section — the words (`pt-20 md:pt-[14svh] pb-12`), then the
    SAME band in the flow at its foot (`relative mt-auto`, `h-[max(260px,40svh)] md:h-[max(340px,50svh)]`), drawing the
    FINISHED MARK (p = 1) still, unfaded, at the same bottom-right box. The no-script fills now stand inside the band at
    that box in CSS (`absolute bottom-3 right-[calc((100% − min(100%,1280px))/2 + 24px)] aspect-[16/14]`, 44 % from
    `md`, the content column below, 520 px at most, the band less 24 px tall), outside the faded layer; the `<noscript>`
    rule puts the stage and the band in the flow.
  - **Deviations from the brief, and why.** (1) The band's fade LIFTS as the mark forms: the brief's mark stands 12 px
    under the band's top, so its top bar lies inside the fade's 30 % — a faded top bar would break the logo. One rule
    beside `.landing-band-fade` in app/globals.css, `[data-landing-section="closing"] .landing-band-fade`, sets the
    fade's stop to `30% × (1 − clamp(0, (p − 0.30) / 0.40, 1))`: the hero's fade in the field, none from 0.70, when the
    first column lands (`FADE_LIFTED`); a mask, never a filter; the hero's own rule is untouched. The static tree draws no
    fade. (2) `columnsPerBar` gives the brief's pins (60 → 15 / 27 / 18, 30 → 7 / 14 / 9) by "whole shares, then the
    leftovers to the widest bar"; strict largest-remainder gives 8 / 13 / 9 for thirty. Thirty candles only occur below
    768 px, where the mark is drawn finished, so the choice is invisible. (3) The reveal starts when nine tenths of the
    band are on screen (`REVEAL_SHARE` 0.9), not at the section's 65 % line: the band is the stage's lower half, so at
    that line it lies wholly below the screen and the reveal would be over unseen. (4) Below 768 px the mark's box is
    the content column's width, not 44 %: at 390 the brief's rule made a 172 px mark in the corner of an empty 338 px
    band — the detached look the founder named; now it spans the words' measure. (5) The static tree's band follows the
    words in the flow (`mt-auto`) rather than lying under them: at `min-h-[80svh]` an absolute band would put the form on
    the mark's top bar (at 1440 × 810 the form ends near 313 px, the mark would start at 255). (6) The form's block adds
    `flex md:justify-end` so the 24rem form sits flush with the content edge inside the 26rem block. (7) The hero's end
    dot and mark triangles are not drawn in the band: every shape in the field becomes a column of the mark.
  - **The spec.** e2e/journeys/landing.spec.ts '(i) "closing"': the band is `[data-landing-closing-figure]`, absolute,
    from the left edge to the right, at the stage's foot, `max(340px, 50svh)`, under the words' layer; the canvas is
    the band; the message left of the form, the form flush with the content edge; at p 0, once `data-reveal` is `done`,
    green pixels exist and no bar point is white; at p 1 the three bar points (the same `markLayout`, at the canvas's
    own scale) are white, the gap between bars is the ground and no green is left; scrolled back, not white and green
    again; fewer than 200 elements, no filter. The static (reduced motion) and 390 tests read the band in the flow
    after the words, `max(340px, 50svh)` / `max(260px, 40svh)`, the finished mark white. The hero's tests untouched.
  - **Catalog.** No new search was asked (the pieces are the house's hero chart and track); one was run under CLAUDE.md
    rule 16 on 17 Oct 2026 (`mcp__plugin_21st_21st__search`, "candlestick chart canvas scroll morph into logo"): #29283
    and #29290 Candlestick Chart and #20107 Candle Chart (OHLC charts with axes, grids, tooltips, volume — a dashboard
    chart, not the hero's), #37635 an ASCII candlestick video, #9583 Scroll Morph Hero (images to a rainbow arc), #31554
    Dithered Logo, #26151 Logo Loop, #25586, #31482, #26170, #31480, #2518 (cursor toys and dithered charts). None draws
    the hero's chart or gathers it into our mark, so it stays hand-written from the house's own pieces; no `motion`, no
    new dependency, no 21st AI.

- **Part 5c, the same evening (the orchestrator, after the founder's capture — "last part look like that and dont work
  now").** His pane is about 540 px tall; part 5b's scroll tree required a window of 640 px or more and sent his pane to
  the static tree, where the mark stood below the fold. The hero and how sections run at any height, so the closing
  does too: the `(min-height: 640px)` guard is gone (`CLOSING_TALL` deleted); the band's floors fell to
  `max(240px,46svh)` / `max(260px,50svh)` from md (the no-script box follows); the words layer starts at
  `max(3rem, 10svh)` instead of 14svh — at 540 px the form ends about 40 px above the mark's top bar, at 900 px nothing
  else moves. The static tree (below md, reduced motion) is unchanged. tests/unit/landing/closing.test.ts and the spec's
  band-height pin follow.

- **Part 5d — lane L5D-CLOSE: the sign-off** (17 Oct 2026, opus; backups in work/landing/part-5d/before/, the lane's notes
  work/landing/part-5d/LANE.md). THE FOUNDER (17 Oct 2026, verbatim, on the closing as part 5b/5c left it — the message
  top-left, the prices form top-right, the chart along the foot gathering into the mark at the bottom right as the reader
  scrubbed a 220svh track): "now it appears but the design can be better. it looks like you randomly places assets here,
  and also that morph into the T&E logo from candle graph is requiring too much scroll, it can be a one time only
  animation which happens automatically maybe. redesign please". Two orders: ONE COMPOSED SCREEN with a clear order of
  reading, not assets in corners; the morph a ONE-TIME, AUTOMATIC event when the closing is reached, not a scroll scrub.
  Kept: the words and their keys, the door, the waitlist line, the prices form and its labels object, the dark island,
  the band as the stage's backdrop (the hero's BandFigure idiom, `.landing-band-fade`), the field (`closingField` on
  `chartGeometry`), the column mapping, `flyerAt` / `formProgress` / `departure` / `arrival`, the inks, `MARK_DPR_CAP`,
  the no-script bars, one aria-hidden canvas (no role, no chart attribute).
  - **The composition: one centred axis, message → door → logo.** `<section id="closing" data-landing-section="closing"
    data-theme="dark" class="relative mt-24 flex w-full flex-col md:mt-32">` IN THE FLOW (no track, nothing sticky). Inside,
    ONE stage `relative flex min-h-svh w-full flex-col` (`data-landing-closing-stage`) holding THE WORDS — a centred column
    `relative z-10 mx-auto flex w-full max-w-3xl flex-col items-center px-6 text-center pt-[max(2rem,7svh)]`
    (`data-landing-closing-words`): the h2 (`<LitLetters as="h2" trigger="view">`, `closingTitleSize`, `m-0 max-w-[20ch]
    text-balance`), the outline Request access `mt-8`, the waitlist line `mt-4` — and THE BAND at its foot exactly as
    before (`absolute inset-x-0 bottom-0 z-0`, `h-[max(240px,46svh)] md:h-[max(260px,50svh)]`, the fade on the canvas's
    wrapper). THE PRICES FORM LEFT THE STAGE: a quiet row after it, still inside the section (`data-landing-closing-prices`,
    `relative z-10 mx-auto w-full max-w-7xl px-6 py-10 md:py-12`), `<PricesSubscribe>` with its labels verbatim, at the
    content edge, left; it does not rise. Phones are the same tree (no static tree any more); reduced motion is the same
    tree with the mark drawn at once.
  - **The clock, not the scroll** (`lib/landing/closing-clock.ts`, pure; `phaseAt(elapsedMs, n)` → { reveal, p, phase }).
    t = 0 is the first animation frame after the stage is reached — an IntersectionObserver on the stage cut at
    REACH_LINE 0.5 (its top past the middle of the screen; or the stage wholly above it), once. At t = 0 the words and
    their letters get `data-lit`: the letters light from 0, the door rises at 600 ms and the waitlist line at 750 ms
    (`.landing-rise`, `--enter-delay`; the CSS selectors unchanged). The chart reveals stick by stick from REVEAL_START
    300 ms (the hero's `revealProgress(i, elapsed − 300)`, `revealDuration(60)` = 1 576 ms), HOLDS for HOLD_MS 700, then
    flies for FLIGHT_MS 1 600 from `flightStart(n)` = 300 + revealDuration(n) + 700: p = 0.30 + 0.55 · q into the
    untouched `flyerAt` (the leftmost leaves first, every candle lands by p 0.85); after the flight p = 1, the phase
    `mark`, and the loop ENDS. Sixty candles: the flight at 2 576 ms, the mark at 4 176 ms (thirty: 1 856 / 3 456).
    `data-landing-closing-phase` field · forming · mark, `data-drawn` and `data-reveal` as before. `--p` is written on the
    section by the clock (four places, when it changes; never at render), so the fade-lift rule beside `.landing-band-fade`
    keeps working unchanged — chosen over a class toggled at the flight's start, which would pop the mask instead of
    lifting it with the landing columns. ONE TIME ONLY: the clock lives in a ref, so the effect re-running (strict mode, a
    media query flipping) never replays it; leaving and returning keeps the mark; nothing reacts to the scroll. The clock
    is the frames' own time summed a frame at a time and capped at MAX_STEP_MS 250 a frame (the hero chart's idiom: no
    `performance.now()`, no Date): a hidden tab runs no frames, so a stage reached while hidden starts when shown and an
    event under way pauses with the tab. Reduced motion: p = 1 and the reveal done at once, the words solid.
  - **The centred mark and the short band** (`lib/landing/mark-geometry.ts markLayout`). The box is centred (its centre
    the canvas's), `min(60 % of the width, 560 px)` from 768 px and the content column's width below it; unit = min(box /
    16, (band − MARK_ROOM) / 14) with MARK_ROOM 108 = MARK_AIR 96 + MARK_FOOT 12: the band's top 96 px are never the
    mark's. Whole-pixel snapping kept. AND by construction: the stage's padding under the words is the band less
    RESERVE_LIFT 64 (= MARK_AIR − WORDS_GAP 32; `pb-[calc(max(240px,46svh)_-_64px)] md:pb-[calc(max(260px,50svh)_-_64px)]`),
    so the mark's top is never within 32 px of the waitlist line — on an ordinary window the padding binds nowhere and the
    stage is one screen; on a phone held sideways (844 × 390) it grows the stage to 494 px rather than overlap. The
    arithmetic (words from max(32 px, 7svh); the h2 three lines at 1.04; then 32 + 44 + 16 + 44 px): **1000 × 540** —
    band 270, words end 37.8 + 149.8 + 136 = 323.6, unit 11.57 → a 185 × 162 mark, its top at 366: 42.4 px of air; the
    padding asks 529.6 ≤ 540, one screen. **1280 × 700** — band 350, words end 369.7, unit 17.29 → 277 × 242, top 446:
    76.3 px. **1440 × 900** — band 450, words end 403.7, unit 24.43 → 391 × 342, top 546: 142.3 px. (1440 × 810: 397.4 vs
    501.) The brief's first rule ((band − 24)/14) stood the mark's top at 417 at 1440 × 810, 20 px under the line, and at
    1000 × 540 — even with its 0.78 cap under a 360 px band — at 317.4, on the line; so the room is a constant 96 px over
    the mark, the brief's own `pt-[max(2rem,7svh)]`, and the padding as the guarantee. The no-script bars follow in CSS:
    `absolute inset-x-0 bottom-3 mx-auto aspect-[16/14] w-[min(calc(100%_-_48px),560px,calc((max(240px,46svh)_-_108px)*16/14))]
    md:w-[min(60%,560px,calc((max(260px,50svh)_-_108px)*16/14))]`, outside the faded layer.
  - **Deleted.** `components/landing/use-track-progress.ts` (the track hook and its store), the 220svh track, the sticky
    stage, the static tree, the two-column words grid (`WORDS_GRID`), `[data-landing-closing-layer|message|form]`,
    `data-landing-closing="scroll|static"`, `REVEAL_SHARE`. The words are no longer a <LitOnView> of their own: the clock
    lights them.
  - **The spec.** e2e/journeys/landing.spec.ts '(i) "closing": the sign-off …' — no `position: sticky` (nor fixed) in the
    section, the stage at least one screen; before the reach the phase `field`, `data-reveal` seed and no `--p`; the stage
    scrolled to the top ONCE: the letters lit, the door and the line risen, `data-reveal` done with green candles and no
    white bar point; then, with no further scroll, the phase `mark` within 6 s of the reach (a MutationObserver records
    forming → mark, never back), `--p` 1, the three bar centres (markLayout at the canvas's scale — now centred) white,
    the gap point the ground, no green; the h2, the door and the line centred on the screen's axis in that order; the
    band absolute at the stage's foot, full-bleed, max(260px, 50svh), under the words, the canvas the band; the mark on
    the same axis, its top at least 31 px under the waitlist line; the prices row after the stage, its form at the
    content edge; scrolled away and back, still the mark; one canvas, the door count 2, one submit, fewer than 200
    elements, no filter. Under reduced motion: `mark` and `--p` 1 at once, nothing pinned, the bars white, still, the
    parts solid. At 390: reached, `mark` within 6 s; the words centred, the band at the foot `max(240px, 46svh)`, the mark
    centred and under the words, the prices row under, nothing sideways. Not run by the lane (Playwright is the round's
    gate).
  - **Catalog.** The brief asked for none (house pieces only — the hero's chart, its reveal and its load choreography);
    one was run anyway under the founder's standing rule on 17 Oct 2026 (`mcp__plugin_21st_21st__search`, components,
    "centered closing CTA section with logo reveal animation that plays once on view"): #29769 CTA Section With Floating
    Gallery and #1960 cta section with gallery (image galleries), #26705 Worth Keeping CTA (a centred closing over a giant
    marquee — the nearest in shape, but a marquee, not our chart), #31727 CTA Email Subscribe Section (an avatar row of
    social proof), #19354, #8966 (logos), #19343 (a hover chip, `motion`), #27553 (a noise shader), #28310 (two columns),
    #21466 (a logo cloud). None draws the hero's chart or gathers it into our mark, so the closing stays hand-written from
    the house's own pieces; no `motion`, no new dependency, no 21st AI.

- **Part 5e — lane L5E-CLOSE: the field** (17 Oct 2026, opus; backups in work/landing/part-5e/before/, the lane's notes
  work/landing/part-5e/LANE.md). THE FOUNDER (17 Oct 2026), shown the catalog's candidates for the closing: "pixel flow
  field" / "pixel flow field may be good" — he chose 21st.dev #30145 "Pixel Flow Field" by educalvolpz. Kept: part 5d's
  composition and every word — the stage, the centred column (the h2 `landing.lede`, the outline door, the waitlist
  line), the band at the stage's foot with the hero's fade, the prices row under the stage, the dark island, `RESERVE`.
  Replaced: the band's FIGURE — the candle-to-mark canvas and its clock — by the field shaped from OUR LOCKUP, so the page
  ends with the Open mark and "exchangeof.ai" assembling from pixels at the stage's foot, once, by themselves, then
  drifting quietly and parting around the pointer.
  - ~~**The install: `educalvolpz/pixel-flow-field` #30145 (component 16371) "Pixel Flow Field" — installed, no edits.**~~ **(installed 17 Oct 2026 (part 5e), retired the same evening at the founder's ask — no pointer response, a repeating chart loop instead; the file deleted, with tests/unit/landing/pixel-flow-field-install.test.ts, lib/landing/closing-field.ts and its inv-09 `FENCE_ALLOW` row; its cell-matrix idea kept — part 5f below. The record stays as history.)**
    Pulled through the MCP (`mcp__plugin_21st_21st__get_component`, id 30145; the payload's install command is
    `npx shadcn@latest add "https://21st.dev/r/educalvolpz/pixel-flow-field?api_key=$API_KEY_21ST"`, not run: the shadcn
    and 21st CLIs answer 401 here). `components/ui/pixel-flow-field.tsx` is the payload's `component.componentCode` byte
    for byte (sha256 `d182bafbf1b16b2c7da3ca3c5b7f11d288e0c4fe90784570d0e0252fe143ac99`, 1 081 lines, 32 117 bytes; pinned
    by tests/unit/landing/pixel-flow-field-install.test.ts, so a later edit re-records the hash there and here). No
    registry files and no npm dependency: it imports `cn` from `@/lib/utils` (the house `cn`, no deviation) and
    `useReducedMotion` from `motion/react` (`motion` is installed; a catalog file under components/ui may import it).
    Every gate took the unmodified file — the lane's perimeter set, `lint:copy`, `lint:fmt` (its `toFixed(3)` is an rgba
    alpha and off every money path), `lint:tokens` (it does not read components/ui, so the `#ffffff` sampler fill and the
    `#000000` probe stand), eslint (components/ui is ignored) — and ONE gate needed an allow row instead of an edit: the
    inv-09 automatic fence (tests/perimeter/inv-09-gates.test.ts, "the fence sweeps") sweeps the file as hazardous for its
    four `performance.now()` reads (lines 330, 753, 814, 831: the frame clock of a decorative aria-hidden canvas — frame
    deltas and the re-form's start; no date, no locale, no figure), and closing-scene.tsx imports it, so `FENCE_ALLOW`
    names that file and that importer (found in review: the fence sat outside the lane's test set). The file stays byte
    for byte, so there is NO row under Named deviations (C7 unused).
    What it does: a canvas grid of cells shaped by an image (or a word) sampled at one pixel a cell (luminance × alpha →
    a mask; seven brightness tiers along a three-stop ramp `[field, accent, ink]`, the uncovered cells at FIELD_ALPHA
    0.24); the FIRST time it runs, the cells fly in from a deterministic scatter and re-form over REFORM_MS 1 750 ms with a
    stagger (the covered cells lead); then a slow value-noise flow, the covered cells calmer; the pointer stamps a wake
    that pushes cells apart and decays (pointer events, so a touch drag too); it runs only while on screen and the tab is
    visible (IntersectionObserver + visibilitychange); reduced motion → ONE resolved still frame, no loop, no pointer;
    MIN_COLS 44 densifies a narrow surface, MAX_CELLS 14 000 coarsens a large one, MAX_DPR 2; a radial-gradient dot
    background when canvas is unsupported; its canvas inside an `aria-hidden` box. Why it fits: the founder chose it from
    the picker, and it turns our own lockup into the closing's one event — monochrome, typographic, once. Not used: its
    `text` (passed empty, so its default word "smooth" never draws — before the image decodes or if it fails, only the
    dim field shows), its pink default `colors`, `children` (the words are the band's siblings, over it), `paused`,
    `scatter`, `weight`. Its own quirk, worked around without an edit: its observer effect starts `isOnScreen = true`, so
    mounted below the fold it plays the re-form at mount, unseen — hence the mount on the reach (below).
  - **The source** is the header's white lockup, `public/brand/lockup-open-white.svg` (the Open mark and "exchangeof.ai",
    #FAFAFA on transparent), same origin and CORS-readable; it has `width="320" height="49"` and `viewBox="0 0 320 49"`,
    so an `<img>` of it has an intrinsic size and is sampled (no derived file was needed; the brand file is untouched; the
    §9 brand row says so). The component fits it at min(cols / 320, rows / 49), centred: on every ordinary window the band
    is narrower than 6.5 times its height, so the lockup spans the band's width — 1440 × 220 px at 1440, 1000 × 153 at
    1000, 390 × 60 at 390 — in the middle of its height. A poster-scale sign-off.
  - **The cell arithmetic** (`lib/landing/closing-field.ts`, pure, its header the table). In the lockup's units: the mark
    x 0 … 44 (bars 25 / 44 / 30 wide, 9 tall, 6 apart), the wordmark x 65.4 … 316.3, its x-height 21.28, its stems 5.7.
    The brief's 6 + 3 (step 9) gives 160 columns at 1440 — an x-height of 10.6 cells, reads — but 112 at 1000: 7.45 cells,
    where neighbouring letters merge (simulated: the lockup rasterised on the cell grid and box-filtered as the
    sampler draws it — work/landing/part-5e/sim.py, its outputs sim-*.txt beside it). So the step follows the band's width: `fieldStep(w)` = w / LOCKUP_COLUMNS (135), held between
    STEP_MIN 4 and STEP_MAX 9 px — 135 cells across the lockup make its x-height nine cells from 540 to 1 215 px and
    more above; the cell is two thirds of the step (never under the component's 3 px) and the gap the rest
    (`fieldCells`). 1440 × 900: step 9, 6 / 3, 160 × 50 = 8 000 cells, x-height 10.6, the mark 22 cells wide with bars 4.5
    and gaps 3.0 cells. 1000 × 540: step 7.41, 4.94 / 2.47, 135 × 37 = 4 995 cells, x-height 9.0, the mark 18.6 cells,
    bars 3.8, gaps 2.5 — the three bars survive. 390 × 844: step 4, 3 / 1, 98 × 98 = 9 604 cells, x-height 6.5. 768 × 1024:
    12 150; 1920 × 1080: 12 840 — all under the component's 14 000.
  - **The colours**: `colors={['--landing-stage-4', '--landing-stage-3', '--landing-stage-1']}` (FIELD_INKS) — the
    uncovered cells the muted ink at the component's 0.24 alpha, the accent the faint neutral, the ink white: greys and
    white only (the one green on the page stays the hero's candles). The three are written once, on `:root` (the landing
    stage block of app/globals.css), and no theme block redefines them, so the component's probe span inside its host
    resolves them on the dark island in either theme (the unit test holds it). `shape="square"`, `speed` 0.6,
    `pointerRadius` 140, `pointerStrength` 0.8.
  - **The wiring** (components/landing/closing-scene.tsx). The band (`absolute inset-x-0 bottom-0 z-0`,
    `data-landing-closing-figure`, BAND) holds the `data-landing-closing-canvas` wrapper (`relative h-full w-full
    landing-band-fade`: the hero's top fade KEPT — it softens the field's top rows under the words) and, outside it, the
    no-script lockup. In the wrapper `<PixelFlowField className="h-full w-full" …>` loaded through
    `dynamic(() => import('@/components/ui/pixel-flow-field'), { ssr: false })`: its own chunk, never in the server's
    markup nor the hero's bundle. It MOUNTS when the band is reached — an IntersectionObserver on the wrapper at the how
    and who sections' line (LIT_ROOT_MARGIN, `reached()`: its top past 65 % of the screen, or wholly above it), once —
    and its width is known (a ResizeObserver: the step follows it); under reduced motion it mounts at once. Mounted on
    screen, the re-form plays where it is seen. The 5d fade-lift rule keyed to `--p` is deleted (no `--p` any more); the
    hero's `.landing-band-fade` rule is untouched.
  - **The reach idiom for the words**: part 5d's reach lived in the clock driver; the words column is a `<LitOnView>`
    again (`<LitOnView className={WORDS} data-landing-closing-words="">`, LIT_LINE 0.65), so the h2's letters light and
    the door and the waitlist line rise (`.landing-rise`, 600 / 750 ms; the closing's two rules unchanged) when the words
    are reached; the band's top crosses the same line a moment later and the lockup assembles under them.
  - **No script**: the band's `<noscript>` holds the lockup itself — `<img src="/brand/lockup-open-white.svg" alt=""
    width="320" height="49" class="absolute inset-0 size-full object-contain" data-landing-closing-lockup>`, the field's
    own fit — in place of part 5d's three fills. With JavaScript a <noscript> is text, so the page holds no picture.
  - **Retired.** `components/landing/closing-mark.tsx`, `lib/landing/mark-geometry.ts`, `lib/landing/closing-clock.ts`,
    tests/unit/landing/{mark-geometry,closing-clock}.test.ts; `data-landing-closing-phase`, `data-drawn`, `data-reveal`
    on the closing, `--p`, the fade-lift rule, `MARK_*`, `REACH_LINE`, `MAX_STEP_MS`, `BARS_BOX`, the `values` prop (the
    page renders `<Closing />`; `indexValues` stays the hero's). The orchestrator's work/landing/closing-timeline.ts reads
    `data-landing-closing-phase` and needs the field's pixels instead.
  - **Tests.** tests/unit/landing/closing.test.ts rewritten (32 tests): the section and the stage as in 5d; the words a
    <LitOnView>; the wrapper empty on the server (no canvas, role, chart or picture outside <noscript>) on every tree; the
    dynamic import and the props (our lockup, `text=""`, FIELD_INKS, square, no children); the source file's intrinsic
    size and fill; the inks' definitions (once, on `:root`, chroma 0); the step and the cells; the arithmetic table; the
    no-script lockup; the budgets; the CSS (the rises kept, the lift gone); the retirement. NEW
    tests/unit/landing/pixel-flow-field-install.test.ts (4 tests): the sha256 pin, the payload's shape, its dependencies,
    and that only closing-scene.tsx imports it, through `next/dynamic`.
  - **The spec.** e2e/journeys/landing.spec.ts '(i) "closing": the sign-off …': the section in the flow (no sticky, the
    stage at least one screen, no phase and no `--p`); before the reach the wrapper empty; reached once: the words lit
    and risen, ONE canvas in an aria-hidden box with no role, no `[data-chart]` in the section (the page's one is the
    hero's), the door count 2, one submit; within 4 s, with no further scroll, near-white pixels in the canvas's middle
    rows (40 … 60 %) in windows at 15 / 35 / 50 / 65 / 85 % of its width (±5 %, so a window always holds glyphs: 15 %
    alone is the gap between the mark and the "e") and none above or below the lockup's place (every cell home), no pixel
    with a hue; the h2, door and line centred and in order; the band absolute, full-bleed, at the foot, max(260px, 50svh),
    under the words, the canvas the band; the lockup's first glyph at least 24 px under the waitlist line; the prices row
    after the stage; scrolled away and back, the lockup standing within 250 ms (the re-form never plays again); fewer than
    200 elements, no filter. Reduced motion: the canvas at once before the reach, the lockup resolved, monochrome, the
    canvas hash unchanged over 600 ms, the parts solid. At 390: the words centred, then the band at the foot with the
    lockup across it, inside the screen, nothing sideways. Not run by the lane (Playwright is the round's gate).
  - **Catalog searches the orchestrator ran on 17 Oct 2026 for the closing** (`mcp__plugin_21st_21st__search`):
    "animated logo reveal section brand mark assembles canvas" → logo clouds and marquees (#18216, #29785, #18224,
    #21467, #26922, #23537, #1218 canvas reveal, #18221, #26151, #9319, #9320, #12197); "footer CTA ending section big
    typography dark minimal animated background" → #26705 marquee CTA, #29769, #28147 gradient, #28317 dithered shader,
    #23164 ember fire, #28155, #27553 noise shader, #6738, #8966, #1960, #31727, #5590; "scroll reveal text mask ending
    section cinematic monochrome" → #17441, #19257, #9982, #26076, #28388, #18595, #24286, #19275, #10757, #23571, #24525,
    #2491 (text reveals: our letter-lighting already does this); "huge wordmark ending section footer brand name fills
    width monochrome" → #35508, #37628, #35251, #19358, #872, #35507, #26908, #29772, #25544 particle wordmark, #29773,
    #36128, #32040; "dot matrix LED grid animation logo pixels reveal canvas monochrome" → #24868 LED matrix (rejected in
    part 1 for weight), #25484 dot text, #30424 glyph matrix, #18252 pixel canvas, #12815, #24194, #2507, #36601, #19677,
    #35288, #19448, **#30145 Pixel Flow Field — CHOSEN** (the founder, from the picker); "ascii art animated background text
    section" → baked ASCII videos (#19482, #24109, #32098, #28829, #37954, #25466, #25639, #27910, #20450, #26201, #23535,
    #22980): third-party-hosted video files, excluded (rule 8). The lane pulled only #30145; no 21st AI generation.

- **Part 5e follow-up (the orchestrator, after the first captures at 1440 × 900 and 1000 × 540).** The field fits its
  source to the band's full width and centres it, so the bare lockup stood edge to edge: the mark's first columns and
  the last letters were cropped. The source is now `public/brand/lockup-open-field.svg` — the header's white lockup,
  its paths unchanged inside a `<g transform="translate(40 0)">`, in a 400 × 49 box (a 40-unit margin each side, so the
  lockup spans 80 % of the band and never touches the edge). The brand file itself is untouched; `LOCKUP_COLUMNS` rose
  135 → 170 to keep the letters' cell count. closing.test pins that the derived file carries the header's own paths (since
  part 5f, closing-matrix.test does, and `MATRIX_COLUMNS` 170 keeps the count). **(The derived file was deleted in part 5g with the
  loop that read it: the closing draws the header's own file.)**

- ~~**Part 5f — lane L5F-CLOSE: the chart writes the name**~~ **(the loop retired the same evening at the founder's ask —
  "remove the animations from that part … no animation"; the scene, the matrix, its pure module, its test and the
  derived lockup deleted; the prices row's removal and the catalog file's retirement stand — part 5g below. The record
  stays as history.)** (17 Oct 2026, opus; backups in work/landing/part-5f/before/,
  the lane's notes work/landing/part-5f/LANE.md). THE FOUNDER (17 Oct 2026), shown part 5e: of the weekly prices row,
  "remove that"; and "the animation is great but the location and placement of assets is terrible here in the screenshot
  I took for you. Instead of making the animation responsive to our mouse, make it automatically repeating animation
  which represents the trading graphs but writing exchangeof.ai with themselves. Also that placement of the title and
  button and call to action must be remaked, cuz its looking too amateurish now".
  - **The prices form left the landing.** `components/landing/closing.tsx` no longer draws the prices row: `PRICES_ROW`,
    the `<PricesSubscribe>` import and the `auth` / `common` / locale reads it needed are gone, and
    `components/landing/closing-scene.tsx` takes no `prices` prop. `components/landing/prices-subscribe.tsx` STAYS: its
    `<ConfirmPricesForm>` and `<UnsubscribeForm>` serve /subscribe and /unsubscribe, and `<PricesSubscribe>` is unused
    (its header says so). The `landing.closing.prices.*` keys stay in the JSON (no key added or deleted). The action, the
    `prices_digest` job and the two pages are untouched; CONNECT LIST row 34 notes that the next entry point is open (a
    footer or the prices page). landing.spec (f) now holds NO form submit in any section (it allowed the closing's one);
    tests/perimeter/landing-truth.test.ts (e) holds that the landing draws no form while the field's own file still
    posts to the app's own action.
  - **The catalog component retired, and why.** #30145 is a field shaped from one image that plays its re-form once and
    answers the pointer by design (the wake is its feature); the founder asked for the opposite — nothing on the pointer, a
    loop that plays itself, a trading chart that writes the name. No prop makes it a chart, and rule 16 forbids editing it
    into one. So it is retired and the dot-matrix look he called "great" is rebuilt in house. Deleted:
    `components/ui/pixel-flow-field.tsx`, tests/unit/landing/pixel-flow-field-install.test.ts,
    `lib/landing/closing-field.ts` (its lockup constants moved to `lib/landing/closing-matrix.ts`), and the inv-09
    `FENCE_ALLOW` row for the file (the fence's stale-row half fails on a row whose file is gone). `motion` stays
    installed: other catalog files import it.
  - **Catalog searched first** (CLAUDE.md rule 16; the lane, 17 Oct 2026, `mcp__plugin_21st_21st__search`, components):
    "dot matrix particles morph from chart into text logo canvas loop" → #25484 Dot Text (typed words cycled in a dot
    grid with scramble and fade: a font, not our lockup, and no chart), #8084 ParticleTextCanvas and #10097 (the pointer
    repels the letters), #27535 Canvas Text (a spinning ring resolving into letters, pointer magnetism), #30424 Glyph
    Matrix (a texture), #35288 and #2507 (matrix rain), #17093 Midjourney ASCII Swirl (a WebGL2 engine and a CRT pass),
    #24194 (a baked video), #2567 (hover particles); "animated bar chart pixel grid that forms text" → #29358 Animated
    Chart (bars spring up once), #32784 Chart Bar Halftone (a static SVG), #30648 (Recharts and Motion, hover), #19448 and
    #25971 (baked videos), #30145 (the retired field), #18252 Pixel Canvas (a pointer trail), #37544 Bar Race Chart,
    #2342; "LED matrix text animation canvas" → #26623, #10280, #24868 LED Dot Matrix Display (SVG pixels, rejected in
    part 1 for weight), #1648, #4861 and the above. None is a live chart whose cells travel into a given logo and back
    on a loop, so the figure is hand-written, as the hero chart was. No component code pulled; no 21st AI generation.
  - ~~**The matrix**~~ **(deleted in part 5g)** (`components/landing/closing-matrix.tsx`, client; everything pure in `lib/landing/closing-matrix.ts`).
    THE GRID: square cells, step = clamp(band width / 170, 4, 9) CSS px, the cell two thirds of it and the gap the rest;
    cols = ⌈width / step⌉, rows = ⌈height / step⌉, the rows standing on the band's foot; over 14 000 cells the step
    coarsens until it fits; DPR capped at 1.5. THE MASK: `/brand/lockup-open-field.svg` (400 × 49 with its margins)
    drawn ONCE per grid size into an offscreen canvas of cols × rows, contained and centred (`fitLockup`), read back
    with getImageData; coverage = luminance × alpha (`coverageFromRgba`), a cell lit at 0.5 (`maskFromCoverage`, each
    column's lit rows bottom-up). THE CHART: every column a bar of a seeded walk (`createWalk`, mulberry32, seed
    0x5f17): a price with momentum (MOMENTUM 0.8, KICK 0.6), never more than one cell a column, pulled back toward the
    middle past WALK_REACH 0.25 of the rows (PULL 0.08), held to [2, rows − 2]; once a TICK_MS (90 ms) a value enters
    at the right and the oldest leaves at the left — a tape — in CHART only. A column whose price rose is `--up` (the
    hero's one green); every other is grey, `--landing-stage-4` its body and `--landing-stage-3` its top cell, a cap;
    never `--down`. No dim background grid: the band is the stage's dark ground. THE LOOP (`phaseAt`, `cycleMs` 11 300):
    CHART 5 000 ms → WRITE 1 600 (a column starts (c / cols) × STAGGER 0.35 into the phase and moves over the rest,
    `columnProgress`; its cells pair bottom-up with the letters' — `cellAt`: a pair travels its row eased in-out cubic
    and its ink to white; a bar cell with no partner shrinks where it stands; a letter cell with no partner grows) →
    HOLD 3 500 (the lockup white and still) → DISSOLVE 1 200 (the same stagger undoing it, left to right, back into the
    SAME chart: the tape is held from WRITE to the end of DISSOLVE) → CHART, forever while on screen. It starts in CHART
    the moment the band is reached (its top past LIT_LINE: the canvas mounts there) and not before. RENDERING: one
    requestAnimationFrame loop, running only while an IntersectionObserver sees the band and the tab is visible
    (`visibilitychange`), clocked by the frames' own timestamps (each step capped at MAX_FRAME_MS 100), so it pauses off
    screen and resumes where it was; the canvas is redrawn whole only when something changed (a tick, every frame of
    WRITE and DISSOLVE, once on entering HOLD); every cell a fillRect snapped to device pixels, batched by ink — the
    three bar inks and white, and in WRITE and DISSOLVE the shades between (MIX_LEVELS 12, an RGB lerp of the inks read
    once through `oklchToRgba`). A ResizeObserver rebuilds the grid, the tape and the mask. If the lockup has not
    decoded, the loop waits at the end of CHART with the tape running. Nothing listens to the pointer or the scroll.
    REDUCED MOTION: the lockup standing, white, one paint, `data-loop="still"`. The canvas exists only in the browser
    (a useSyncExternalStore whose server snapshot is false): the server's markup holds the empty wrapper. `data-loop`
    on `[data-landing-closing-canvas]` says chart · write · hold · dissolve · still for the journeys. Decorative: the
    canvas in an `aria-hidden` box, no role, no `data-chart` (the page's one chart is the hero's).
  - ~~**The words, recomposed**~~ **(replaced in part 5g: one centred column under the lockup)**
    (`components/landing/closing.tsx`; the hero's grammar mirrored: words at one edge, the
    figure full-bleed along the foot). WORDS `relative z-10 mx-auto w-full max-w-7xl px-6 pt-[max(3rem,12svh)]` — the
    content edge, top-anchored; the h2 (`landing.lede`, <LitLetters as="h2" trigger="view"> at `closingTitleSize`)
    `max-w-[24ch] text-balance` — two lines at 1440, three on a phone; then ONE row, ROW `mt-8 flex flex-wrap items-center
    gap-x-8 gap-y-3` (`data-landing-closing-row`): the outline Request access (`data-landing-cta="request-access-outline"`,
    rising at 600 ms) and beside it the waitlist line (`landing.notReady` + the <InlineLink> `data-landing-link="waitlist"`,
    44 px tall like the door, rising at 750 ms); on a phone the row wraps, the line under the door. Nothing else above
    the band. The stage keeps 5d's RESERVE idiom with the taller band: BAND `h-[max(300px,52svh)] md:h-[max(340px,56svh)]`,
    RESERVE the band less 64 px. The section's prose is "Not ready for an account?" — five words.
  - ~~**The arithmetic**~~ **(void since part 5g)** (words = pt max(3rem, 12svh) + the h2's lines at 1.04 + 32 + the 44 px row). 1440 × 900: step
    8.47, cell 5.65 / gap 2.82, 170 × 60 = 10 200 cells, x-height 9.0 cells; words 108 + 2 × 68.2 + 76 = 320 px; the band
    504 px from y 396 (76 px clear of the words); the lockup 1440 × 176 px from y 560 — 239 px under the words, its
    first glyph at 257. 1000 × 540: step 5.88, 3.92 / 1.96, 170 × 58 = 9 860, x-height 9.0; words 64.8 + 2 × 49.9 + 76 =
    241 px; the band 340 px from y 200 (the words run 41 px into its faded top, where its ink is at most 40 %); the
    lockup 1000 × 122.5 px from y 309 — 68 px under the words, its first glyph 81. 390 × 844: step 4, 98 × 110 = 10 780,
    x-height 5.2 (small: a phone's lockup is 390 × 48 px); words 346 px (three h2 lines, the row wrapped); the band
    439 px from y 405. 768 × 1024: 136 × 102 = 13 872 (coarsened), x-height 7.2; 1920 × 1080: 210 × 66 = 13 860
    (coarsened from 14 552), x-height 11.2. The mask simulated at the cell grid (work/landing/part-5f/sim.py, its
    sim-*.txt): "exchangeof.ai" reads letter by letter at 170 columns; the three bars of the mark survive everywhere.
  - ~~**Tests.**~~ **(closing-matrix.test deleted and closing.test rewritten in part 5g)** NEW
    tests/unit/landing/closing-matrix.test.ts (28): the grid at 390 / 768 / 1000 / 1280 / 1440 / 1920
    and the 14 000 cap; the source file and `fitLockup`; `coverageFromRgba` and `maskFromCoverage` on synthetic
    coverage; the walk seeded, deterministic, bounded, one cell a column, its UP the sign of its move, price-like; the
    timeline (cycleMs 11 300, `phaseAt` periodic and monotone), the stagger; the pairing (a 3-cell bar into a 2-cell
    letter column: two travel, one shrinks; t = 0 the chart, t = 1 the lockup); the inks (never `--down`); the painter's
    source (one rAF loop, IntersectionObserver + visibilitychange, no ambient clock, no pointer, touch, wheel or scroll
    listener, no `motion`, an aria-hidden box). tests/unit/landing/closing.test.ts rewritten (31): the section and the
    stage; the words LEFT at the content edge; the h2; the row holding the door then the line, nothing else; no form,
    no prices row, one button; the wrapper empty on the server on every tree; the plain import of the matrix; the
    no-script lockup; prose "Not ready for an account?" (5 words) in EN and TR's own line; the CSS; the retirement.
    tests/perimeter/landing-truth.test.ts (e) rewritten as above; tests/perimeter/inv-09-gates.test.ts loses the
    retired file's row.
  - ~~**The spec**~~ **(its closing tests replaced in part 5g by one static test; (f) stands)**
    (e2e/journeys/landing.spec.ts, not run by the lane). (f): no form submit in any section. The closing at
    1440 × 810: the section in the flow; nothing mounted before the reach; no form; reached, ONE canvas in an aria-hidden
    box; CHART first (bars, the up bars green, no near-white and no red pixel); with no further scroll and no pointer,
    `data-loop` chart → write → hold within 8 s; in HOLD near-white pixels in the canvas's middle rows at 15 / 35 / 50 /
    65 / 85 % of its width, none above or below the lockup's place, no green; then dissolve → chart and the chart again;
    the h2 and the door at the content edge, the door and the line on one row (the same top ± 2 px), the band absolute,
    full-bleed, at the foot, max(340px, 56svh), the canvas the band, the lockup under the words with 24 px of air at
    least; scrolled away the canvas is not redrawn and the loop stands; back on screen the tape runs again; fewer than
    200 elements, no filter. Reduced motion: the canvas at once, `data-loop="still"`, the lockup standing, the hash
    unchanged over 900 ms, the parts solid. At 390: the loop writes the lockup by itself; the h2 and the door at 24 px,
    the band under the words at the foot, max(300px, 52svh), inside the screen, nothing sideways.

- **Part 5g — lane L5G-CLOSE: the still sign-off** (17 Oct 2026, opus; backups in work/landing/part-5g/before/, the
  lane's notes work/landing/part-5g/LANE.md). THE FOUNDER (17 Oct 2026), shown part 5f's loop: "remove the animations
  from that part. just put that exchangeof.ai logo on top and place the "transfer the AI commitment you wont use" and
  other things below it in a good design manner, no animation".
  - **The composition** (`components/landing/closing.tsx`, one server component; nothing else renders the section).
    SECTION `mt-24 flex min-h-[80svh] w-full flex-col items-center justify-center px-6 py-24 md:mt-32`, `data-theme="dark"`
    on the stage's ground and ink — the third dark island, in the flow, the footer after it. ONE column, COLUMN
    `flex w-full max-w-4xl flex-col items-center text-center` (`data-landing-closing-words`), holding in order:
    (1) THE LOCKUP — `<img src="/brand/lockup-open-white.svg" alt="" width={320} height={49}>`, LOCKUP
    `h-auto w-[min(100%,640px)]` (`data-landing-closing-lockup`): the header's own file, 640 × 98 px on a wide screen, the
    column's width on a phone; no role (e2e/fixtures/measure.ts counts a wide `[role="img"]` as a chart) and no
    `data-chart`; (2) THE MESSAGE — the h2 `landing.lede` as plain text, TITLE `m-0 mt-14 max-w-[22ch] text-balance
    font-light tracking-tight text-foreground`, the inline size `closingTitleSize` (= who-for.tsx `whoTitleSize`) and a
    1.04 leading: the lit h2s' look (lit-letters.tsx's outer classes and style) without the per-letter spans; (3) THE ROW
    — ROW `mt-10 flex flex-wrap items-center justify-center gap-x-8 gap-y-3` (`data-landing-closing-row`): the outline
    Request access (`h-11 rounded-lg px-4`, `data-landing-cta="request-access-outline"`, routes.auth.signup) and the
    waitlist line (`m-0 text-footnote/5 text-muted-foreground`, `data-join-waitlist`, its <InlineLink>
    `data-landing-link="waitlist"`), verbatim from part 5f less the rise. The prose is still "Not ready for an
    account?" — five words.
  - **The arithmetic** (py 96 + the lockup + 56 + the h2's lines at 1.04 + 40 + the row + 96). 1440 × 900: the lockup
    640 × 98, the h2 at 65.6 px on 2 lines (136.4), the row 44 — the column 374.4 px in a 720 px section (80svh), 172.8 px
    of ground above and below it. 1000 × 540: the lockup 640 × 98, the h2 at 48 px on 2 lines (99.8), the row 44 — the
    column 337.8 px; the section 529.8 px (more than 80svh, 432): the whole sign-off on one 540 px screen, 10 px to
    spare. 390 × 844: the lockup 342 × 52.4, the h2 at 36 px on 3 lines (112.3), the row wrapped (44 + 12 + 44) — the
    column 360.7 px in a 675.2 px section. Line lengths from Geist Light's advances (no kerning, −0.025 em): the English
    lede at 65.6 px balances to 420 / 782 px, at 48 px to 308 / 572 px; the Turkish to 720 / 770 and 526 / 564.
  - **Two deviations from the lane's brief, both for the founder's "fits":** the column is `max-w-4xl` (896 px), not
    `max-w-3xl` — at 768 px the English lede's balanced lines (420 / 782) cannot both fit, so it would take three lines at
    1440; and the padding is `py-24` at every width, not `md:py-32` — 128 px each side would make the section 594 px at
    1000 × 540, taller than the window. On a tall window `min-h-[80svh]` and the centring give the air instead.
  - **Removed.** `components/landing/closing-scene.tsx`, `components/landing/closing-matrix.tsx`,
    `lib/landing/closing-matrix.ts`, tests/unit/landing/closing-matrix.test.ts and `public/brand/lockup-open-field.svg`
    (its last reader was the matrix); the closing's two `.landing-rise` rules and their comment in app/globals.css (a
    one-line note stays where they were; who-for.test now pins exactly the who section's two rules); the closing's
    <LitLetters>, <LitOnView>, `RISE`, `WORDS`, its <noscript> style and its no-script picture. `.landing-band-fade` keeps
    one reader, the hero's band. Nothing in app, components, lib, scripts, tests or e2e names the retired files or
    attributes (closing.test sweeps for them).
  - **Catalog searched first** (CLAUDE.md rule 16; the lane, `mcp__plugin_21st_21st__search`, components): "centered
    footer CTA section with logo on top, heading and button, dark, static" → #26899 Simple Centered Footer (a nav row,
    social icons, a copyright line), #19352 Animated Footer Section (animated links, social icons), #21220 Centered Nav
    Header (a header), #26705 Worth Keeping CTA (a scrolling marquee behind the words — motion), #28155 CTA Section (a
    solid primary fill, a tagline and supporting copy), #2205 Cta 4 (a feature list at the right), #18475 Call to Action
    and #19354 CTA Section (a description paragraph and their own type sizes), #26894 Minimal Centered Hero (an eyebrow
    and a pill button), #19358 Footer Section 5 (a shader panel). None is a logo over a line over a door without extra
    copy, its own sizes or motion — and the founder's sign-off is the house's own parts (the brand file, the display h2,
    the stock outline Button, <InlineLink>). Hand-written; no component code pulled; no 21st AI generation.
  - **Tests.** tests/unit/landing/closing.test.ts rewritten (EN and TR): the section's attributes and classes, the dark
    ground; STILL — no track, sticky, fixed, canvas, <noscript>, letter spans, `data-lit`, rise, delay or animation class
    of ours, two inline styles only; closing.tsx a server component importing no lit or reach component; the column's
    children in order (img, h2, div); the lockup (same origin, `alt=""`, 320 × 49 read back from the SVG, no role, no
    `data-chart`, the header's file); the h2 (the lede verbatim as plain text, the id, the clamp inline, the classes,
    `max-w-[22ch]`); the lit h2s' look read from lit-letters.tsx; `closingTitleSize === whoTitleSize`; the row (the door
    then the line); one `data-slot="button"`, no form, five words of prose, no digit outside attributes, no hue or edge
    class; the retirement (the files gone, a sweep for their names, no closing rule in app/globals.css). The spec
    (e2e/journeys/landing.spec.ts, not run by the lane): ONE static closing test, at 1440 × 810 and then 390 × 844 — the
    section after the readers, dark, on the hero's ground; one outline door here and two on the page, no form, no canvas,
    no chart in it and one on the page; nothing sticky or fixed; `getAnimations({ subtree: true })` empty and no element
    with an `animation-name`; nothing wider than the screen; the lockup loaded, same origin, no role, 640 px or the
    column's width, centred, its bottom above the h2's top; the h2 centred within 2 px; two lines from md (three in
    English at 390); the door and the line on one row from md (tops within 2 px) and stacked at 390. The reduced-motion
    and 390 closing tests are deleted (nothing animates); the header test now finds two brand images on the page, the
    header's and the closing's.

- **Part 6 · the doors (17 Oct 2026, the orchestrator; the founder: "enhance the buttons, some of them has visual bugs
  and unnecessary background borders. find fix them all").** Every door on the landing but the hero's filled CTA was
  the stock `outline` Button: on the dark island a translucent box (`dark:bg-input/30`) inside a hairline
  (`dark:border-input`), on the light page a white box inside a grey border, and over the how section's lit row a box in
  a box. All of them are now the stock `secondary` Button — a fill with a transparent border, no hairline, no shadow:
  how step four, the three reader doors, the closing's Request access. The `data-landing-cta="request-access-outline"`
  id stays (the spec and the budget key on it); the budget's "filled" count reads `data-variant="default"` only, so
  P01's one filled button still holds. The other buttons were checked one by one in both themes, at rest and on hover
  (work/landing/part-6-buttons/): the hero's filled CTA, the header's ghost Sign in, the screens' drawn presses and the
  waitlist link draw no edge; the "unreachable" hovers in the first pass were Playwright's stability wait during the
  rows' entrance, not a dead control — a probe with `elementFromPoint` reaches every door.

### Round 4 · landing part 7 records (17 Oct 2026, the audit's fifteen)

The landing audit of 17 Oct 2026 (work/landing/audit/AUDIT.md: five reviewers — focus, motion, accessibility, copy,
performance — over captured evidence, and one synthesis that verified the top five against the code) ranked fifteen
findings. Part 7 applied them in five lanes: A (the hero, the header and the footer), B (the how section), C (the readers,
the desk, the letter and the closing), D (the sign-up page) and E (the spec, these records and the gates). The words are
the founder's approved copy, applied to messages/{en,tr}/landing.json before the lanes began. Rollback copies of every
file a lane changed are in work/landing/part-7-audit/before/ (for rollback only, never restored). The new e2e tests are
written but not run (the gate runs once at the end of the round).

- **Rank 1 · one door, and the pictures' presses a tier below.** The how step's door, the three reader doors and the
  closing's Request access are the shared `<Door>` (components/landing/door.tsx): the stock `secondary` Button with the
  landing's own fill, `.landing-door` in app/globals.css — the location fill (`--accent-ui`: a step stronger than the
  page on light, a step lighter than the stage on dark), its hover eight per cent toward the ink, and on the how
  section's lit row the stage ground, so the door is never darker than its own row. A fill, never a border or a shadow;
  44 px, the control radius; who-for.tsx and closing.tsx import no Button of their own. The drawn presses inside the
  pictures (`FakeButton`, how-frames/parts.tsx) are an eight per cent ink wash with `text-foreground`, never `bg-primary`;
  the phone's chosen "Just me" keeps the solid `bg-primary` and is now the phone's only solid fill. The page's one filled
  button is still the hero's `default`. Spec: every door carries `landing-door`, and the drawn press is never the primary
  fill (the primary is read off a probe element, since the press no longer carries it).
- **Rank 2 · a shorter track, step four the long end.** The how track is `h-[300svh]`, a 200svh travel (400svh before).
  The steps start at 0, .2, .4 and .6 of `--p` (`HOW_STARTS`, components/landing/how-steps.ts); `--p` stays linear and
  reversible, so the thresholds are exact. At 1440 × 900 steps one to three get 360 px each and step four 720; the door
  opens at scrollY 2790 where it was 3735, about a screen earlier, and the page is 900 px shorter. The static trees
  (phones, reduced motion, windows under 560 px tall — the 540 pane among them) are unchanged: the finding does not reach
  them. Pending the founder's line, since he approved the pinned how in part 2.
- **Rank 3 · the finance team's door goes forward.** The teams door is the locale Link to `/signup?kind=company`,
  "Join as a company" (TR "Şirket olarak katılın"), `data-landing-link="signup"`; the old `#how` door sent the finance
  lead some 4,700 px back up the page. No door in the who section is an in-page link now.
- **Rank 4 · sign-up opens on the answer the door promised.** The people door is `/signup?kind=personal`. The sign-up
  page reads `?kind=` (`personal` or `company`; anything else — missing, empty, another case, a repeated key — is the
  form's own first answer, never a 404) and hands it to the form as `initialKind`; the chooser only STARTS there, the
  other answer is one press away, the server action still reads the posted radio and never the query, and the
  other-language link keeps the kind. No CSS changed: a person's shape is 524 of the phone's 617 px. The section's
  `data-landing-link` set is signup · signup · provider, none a request-access door, so that count stays two.
- **Rank 5 · who holds the money, and what it costs.** Step four reads "A licensed payment firm pays the seller."; the
  closing gains ONE still footnote under its row, "Sellers pay a share only when a transfer completes." and a plain
  `<InlineLink>` "Fees" to `/method#fees` (`data-landing-link="fees"`, `data-landing-closing-fees`, `text-footnote`
  muted, `mt-6`); and the header's "Prices" is "Price index" (TR "Fiyat endeksi"). The fees line's 42 px came out of the
  section's padding: `py-24` is `py-18` (48 px in all, on the 4 px scale), so at 1000 × 540 the section is
  72 + 379.8 + 72 = 523.8 px, 16.2 to spare (part 5g's was 10.2). The closing's prose is thirteen words (4 + 9), under
  thirty. Catalog searched ("footnote fine print line with inline link under CTA"): #19261, #26016 and #34934 draw
  underlines, #19343 and #18653 move; the house link is the answer.
- **Rank 6 · the first screen's own line.** The hero reads `landing.hero.lede` ("Sell unused AI capacity, or buy it from
  those with too much."), which speaks to a seller and a buyer; `landing.lede` stays the closing's h2, once on the page,
  so two of the first screen's three lines no longer say the same thing. At 1440 × 900 Turkish, Request access moves
  down 12 px; the chart tests hold.
- **Rank 7 · the plot's top keys on height, and the short window's bento.** In the founder's 1000 × 540 pane a green
  candle ran through the never line (y 373–398 against 370–388). `plotTop(width, height)` (lib/landing/chart-geometry.ts)
  keeps 22 % only for a band at least 768 px wide and 434 px tall — from md, a stage of 700 px or more — and is 42 % below
  that: the candle sits at 409–425 and every candle under the line's span starts at 408 or lower. Tall windows keep the
  founder's "bend into the visual". The audit's other half, the last row `auto`, would have left the index 175 px, less
  than its caption needs (174), so the chart would have landed in nothing; and the tiles do clip at that height (every
  page tile cut its foot, "Sample" included). So from md and under 700 px tall the bento is laid by its content in two
  bands (the index and consent; audiences, ticket and quotes) and runs past the screen: the stage grows to it, still
  sticky, and the track adds a 90svh spacer (`data-landing-track-spacer`), so the travel is still 90svh. At 1000 × 540
  the bento is 725 px, the chart lands as 489 × 186, and the first band is whole at the end of the travel. Pending the
  founder's line: the end-of-track composition in that pane is two bands, not the five-cell stagger. **The short window's
  bento is retired 18 Oct 2026, part 8: two tiles fit one screen at 1000 × 540 (the chart lands as 551 × 209), so the
  media block, the spacer and their no-JavaScript rules are deleted (the part 8 records). The plot-top half stays.**
- **Rank 8 · the first scroll's ease is a square.** The cubic hid Request access after 127 px (76 px at 540 tall),
  often before its entrance had finished. `e = 1 − (1 − p)²` (`easeOutQuad`, use-scroll-progress.ts) leaves the words at
  42 % after one 100 px notch; they go at 183 px (p = 0.2254), the last tile is whole at 695 px, and 115 px of the track
  are still (220 before).
- **Rank 9 · "Not ready to apply?"** names the heavy path with the product's own word; "Join the waitlist" stays the
  link. The key is shared with the sign-in card, which reads well with it.
- **Rank 10 · the steps are links, and focus jumps to its step.** Each how row's h3 holds a plain anchor to
  `#how-step-<key>` — no class, no underline, no arrow, no hover fill, so the rows look as before — whose target is a
  zero-height inert mark on the track at the middle of the step's share (.1, .3, .5, .8 of the travel). A click jumps
  there at once (`toStep`, from `useSectionProgress`), does not follow the hash and takes no focus from a pointer; a
  modified click stays the browser's. When a row takes the focus — its link, or step four's door — the window jumps to
  that step (step four: the track's top + travel × 0.8) unless the stage is already pinned on it, so the raised row, the
  frame and the focus agree and Tab tours the four steps, then the door. Pinned tree only: the static tree has no raised
  row, no mark and no jump. Catalog searched ("clickable scroll steps list that jumps to step in pinned sticky
  section"): #26064, #3733, #23554, #18676, #18041, #29767, #28550 and #12461, each rejected in the part 2 records.
- **Rank 11 · the static bento is laid by its content.** Under reduced motion and without JavaScript the index cell was a
  1050 × 580 dark box with four small lines in its corner, which read as a failed load. The static grid has no screen
  height, no fractional rows (`auto-rows-min`) and no row spans — two bands whose edges line up — and the caption's value
  is set at the display role (`data-landing-index-value`). At 1440 × 900 the bento is about 628 px instead of 900 and the
  ticket no longer cuts its "Sample". The no-JavaScript rule lays the scroll tree out the same way; the scroll tree is
  otherwise unchanged and the page still draws one chart. **Since part 8 (18 Oct 2026) the static bento is one band from
  `md`, the index and the providers tile, about 366 px at 1440 × 900 (398 with the gutters).**
- **Rank 12 · Sign in and Price index past the first screen.** The overlay header scrolls away, so the landing's footer
  row now starts with "Sign in" and "Price index" — the header's own words — through two OPTIONAL SiteFooter labels that
  only `<LandingFrame>` passes (`data-footer-lead`; every other page's footer is the markup it was). On a phone the ghost
  Sign in sits in the header's third column (`col-start-3`) at 44 px (`h-11 px-3`), at the right gutter and about 79 px
  clear of the lockup, where it sat at 32 px beside it.
- **Rank 13 · the bento says one thing once, and names no provider.** The index tile's series is "OpenAI capacity, in
  dollars", its line "Sell what you won't use, or buy what others can spare.", the quotes tile "Offers and agreed
  prices"; the consent tile, step three's letter in the how frame (`how-frames/consent.tsx`, under "Consent letter")
  and the who letter name the provider by its role, "Your provider", TR "Sağlayıcınız" (`landing.tiles.yourProvider`;
  `data-landing-provider-role`, `data-landing-letter-to`) — a named provider's dated, signed approval on the front door
  reads as a claim to that provider's counsel, so no part of the page prints "Azure AI Foundry" (the how frame did until
  the fix lane, 17 Oct 2026); and the teams desk draws only "Your transfers" at the full width (24 elements, was 61;
  the cap is 32), so the board appears once, in the bento. **The consent and quotes tiles are retired 18 Oct 2026, part 8
  (the files deleted), so the board appears nowhere on the page; step three's letter and the who letter keep the role,
  and `data-landing-provider-role` has no element left. The bento's providers tile names six providers in type, as where
  the holders' commitments sit — never a signed approval (the part 8 records, the claims note).**
- **Rank 14 · the landing no longer waits on JavaScript to be seen.** Five parts hold at nothing until `<LitOnView>`
  lights them (the how rows and frame, the readers' rows, the headings lit on view, the desk's path, the letter's arrow
  and state). The hero's first effect sets `data-hydrated` on `<html>`; while it is missing, each held part runs a
  zero-length animation at 6 s that lands on its visible state (`landing-failsafe`, app/globals.css, inside
  `no-preference`). The h1's letters light on load in CSS and are not in the rule. Open: the audit's first half — check on
  `next start` whether the loading skeleton really precedes the hero, and if it does give the landing its own route group
  whose loading.tsx paints only the stage ground — is not done.
- **Rank 15 · the lines describe outcomes.** Steps: "The buyer pays on one screen." and "We send the AI provider a letter
  to sign." (with rank 5 the how section is twenty-nine words); readers: "Using AI for your own work? You can sell what's
  left.", "Sell a commitment you won't need, or buy capacity now.", "No transfer goes ahead without your written yes."
  (twenty-nine words, not the brief's twenty-eight); the how letter's press says "Sign" (TR "İmzala"). Pending the
  founder's line: the who letter's drawn press stays the portal's own word, "Consent" (`provider.consents.sign`), so the
  act has two names on the page — rename the portal key, or keep them.
- **Left open (none blocks the part).** The instrument line "Azure provisioned throughput" stays in the consent tile, the
  who letter and the how frames' rows (the instrument's own name; one line each if counsel wants no provider
  inferable). The scroll tree's bento clips at 700 px tall and above too: at 1440 × 900 the fourth row is 273 px against
  the ticket's 312, so its "Sample" is cut — switching the ticket's wide composition at `@md` (448) would make it about
  198. (Both closed by part 8, 18 Oct 2026: the consent and ticket tiles are retired.) The how section's `:focus-within` raises any focused row, so a keyboard user who Tabs to a link and then scrolls
  with the arrow keys keeps that row raised; scoping it to the door (`.landing-how-row:has([data-landing-cta]:focus)`)
  fixes it and moves one pin in how-scene.test.ts.
- **Tests.** Unit: hero-scene, hero-tiles, chart-geometry, how-scene, how-frames, who-for, who-frames, closing,
  personal-forms and the new tests/unit/auth/signup-page.test.ts were re-pinned or extended, none loosened. Spec
  (e2e/journeys/landing.spec.ts, auth.spec.ts, not run by the lanes): the hero's own line, once; the 300svh track and the
  step thresholds at .19/.21, .39/.41, .59/.61; the step links, marks, jump, Tab tour and the door on the stage ground;
  the three door hrefs and the shared fill; the fees link; the footer's row; the consent tile and step three's letter by
  role (how-frames.test.ts pins the letter in both locales and no provider's name on any how screen); the hydration flag
  and the failsafe; the static bento's bands; the phone header; the 1000 × 540 pane (no painted pixel under the never
  line, the bento run past the screen, the closing's 523.8 px). e2e/budgets.ts needs no row: the footer is outside
  `<main>`, where the harness counts.

### Round 4 · landing part 8 records (18 Oct 2026, lane L8-BENTO; the second screen: two tiles)

The founder, 18 Oct 2026, shown the screen after the hero — the five-tile bento the chart glides into: "what's this
screen for, maybe we can change it because we already explain all those on our landing page later on". Asked what it
should become, he chose "index + what changes hands", and added: "we target from all providers like openai, anthropic,
elevenlabs and etc. all". So the bento keeps the chart's glide into the index tile and gains one tile naming the
providers; the transfer, quotes, consent and audiences tiles go, each told again in the how and who sections. The words
were applied to messages/{en,tr}/landing.json before the lane began (`landing.tiles.providers.*`). Rollback copies of
every file the lane changed or deleted are in work/landing/part-8-bento/before/ (for rollback only, never restored).

- **Retired: four hero tiles** — `components/landing/hero-tiles/{consent,audiences,ticket,quotes}.tsx`, each retired
  18 Oct 2026, part 8: the founder — the screen after the hero repeated what the page explains later; the file deleted.
  Their part 1c records are struck, not removed. `index.tsx` stays on disk (its unit test renders it). `sample-data.ts`
  keeps `sampleTicket`, `sampleConsent` and `sampleSeries` (the chart, the how frames and the who screens read them);
  `sampleQuotes` is unread on the page and kept with a one-line note (the sample JSON and a who-frames test read the
  quotes). The keys `landing.tiles.{consent.title, consent.line, ticket.title}` are unread now and `quotes.title` is
  read only by a who-frames test's negative check; the JSON is the copy lane's, so they stay.
- **Hand-written on purpose: the providers tile** (`components/landing/hero-tiles/providers.tsx`, an async server
  component in the audiences tile's idiom: `TILE_ROOT`, `data-landing-tile="providers"`, `data-layout`). Catalog searched
  18 Oct 2026 (`mcp__plugin_21st_21st__search`: "text-only list of company names typographic, no logos, in a card",
  "supported providers list wordmarks text bento tile"): #12815 Pixel Logo Grid, #21466 Logo Cloud with CTA Card and
  #21465 Logo Cloud draw logos, which the claims rule forbids; #35508 Giant Wordmark Footer is one brand's footer;
  #8320, #27082, #18898, #622, #38308, #26901, #6541 and #26904 are whole bento grids with their own cells, icons,
  metric tiles and borders, where the scene owns the grid; #9658 Analytics Bento is a chart card, #10457 Bento Card a
  tabbed card. None draws six names in type inside a given cell. The tile: the label `tiles.providers.title` ("What
  changes hands", `text-footnote` muted), the line `tiles.providers.line` ("Reserved capacity and minimums at these
  providers.", `text-body` muted, `max-w-[30ch]`), then one `<ul>` of six `<li data-landing-provider=<key>>` in the
  founder's order — openai · anthropic · azure · bedrock · vertex · elevenlabs, the values of
  `tiles.providers.names.*`, the same strings in both locales — at `text-title font-medium`, then `tiles.providers.more`
  ("and others", `text-body` muted). `square` (from `md`): the names one a line at the cell's foot (`mt-auto`; **8d: the rows share the free height,
  `flex-1 auto-rows-fr`**), and `@sm:text-display` once its content box is 24 rem wide (`@sm` on the tile's `@container` reads the content box inside
  `p-6`: the cell at 432 px). `portrait` (the phone): the names flowed in rows (`flex-wrap gap-x-4 gap-y-1`,
  `whitespace-nowrap`), so the tile was about 252 px tall — **since part 8b two columns; since 8c/8d at the callout role with a 1.2em mark, about 232 px, one column under a 19.5 rem content box**. No link (**8c: the marks, the founder's call, as masks**), no colour, no identity dot, no
  "Sample", no `[data-landing-data]`, no digit — nothing on it is data. A tile of names is not a stat tile.
- **The claims note.** The providers are named in type as a description of the holders' commitments: the master brief
  §0.2 (say only what is true) and ADR-0015 — Anthropic is stage 0, and AWS refused the transfer of Bedrock's
  provisioned throughput in writing (`bedrock_pt` stays desk). Hence "reserved capacity and minimums at these
  providers", never "bought here"; the marks (8c) are the founder's call, framed by that line.
- **The grid** (`components/landing/hero-scene.tsx`). Scroll tree: `grid h-svh w-full grid-cols-8
  grid-rows-[minmax(0,1fr)_auto] gap-4 p-4 md:grid-rows-1` (`absolute inset-0 z-0`, `data-landing-tiles`,
  `data-landing-band` — the beacon's target, kept), the index `col-span-8 md:col-span-5` (about 62 % of the row) and
  the providers `col-span-8 md:col-span-3`, one row from `md`; below `md` the index takes what the providers tile, as
  tall as its content, leaves of the screen. The index cell is unchanged inside (the caption block over the chart's
  free area and slot). The 8-column idiom, not `grid-cols-[minmax(0,1.6fr)_minmax(280px,1fr)]`: at 1440 it gives the
  index 874 px where 1.6fr gives 857. The static tree (reduced motion) and the no-JavaScript rule lay the same two
  cells by their content (`auto-rows-min`; the value at the display role): one band from `md`, about 366 px at
  1440 × 900. The tiles' stagger rule is unchanged: the index `--i` 0, the providers `--i` 1, whole at e = 0.86 (507 px
  of the 810 px travel at 1440 × 900); the chart lands at 1. The morph's code (use-scroll-progress.ts) is unchanged
  but for its comment. **Part 8b (below) makes the row a content-sized band centred in the grid from `md`
  (`md:grid-rows-[auto] md:content-center`) and caps the index cell; the grid itself stays `h-svh`.**
- **The arithmetic** (from the classes; the caption taken as 110 px, `p-6` from `md`; the hook measures the real boxes,
  pinned in tests/unit/landing/hero-scene.test.ts). 1440 × 900: the index cell 874 × 868 (part 1c's 1052 × 579: larger,
  narrower), its free area 826 × 694; the 1440 × 558 band lands as 826 × 320 at (40, 540), scale 0.574 (was 1004 × 389,
  0.697). 1280 × 700: the index 774 × 668, the slot 726 × 246; the providers cell 458 px wide, so the names are display
  lines and the tile about 366 px of 668. 1000 × 540: the index 599 × 508, the 1000 × 380 band lands as 551 × 209 (over
  the brief's 180); the providers cell 353 × 508 holds its about 342 px (label 18, line 48, list 200, "and others" 28,
  padding 48). 390 × 844: the providers tile about 252 px (**238 since 8b**), the index 358 × 544, the 390 × 422 band lands as 318 × 344 —
  the size it had in part 1g (a list one name a line, about 334 px, would have shrunk it to 274 × 296). A phone on its
  side, 844 × 390 (from `md`), leaves the providers tile 358 px for its 342. **Superseded from `md` by part 8b's
  arithmetic (below); the phone's 318 × 344 holds.**
- **Pending the founder's look: the glide's direction at 1440.** The slot sits at the foot of the index cell's free
  area (part 1e's mechanism). With the index cell a screen tall, its foot is where the chart already is, so at 1440 × 900
  the chart now settles toward its own foot — its bottom edge ends 40 px above the band's, its top edge 198 px lower —
  where part 1c's five-tile bento made it rise 160 px into a cell two thirds of the screen tall. Two reversible ways
  back to the rise, neither taken: the index six columns and the providers two (the slot is 1004 × 389 again, but the
  providers cell is 340 px at 1440 and 172 at 768, where "Google Vertex AI" breaks), or the free area's slot at its top
  (`items-start`), which leaves the space under the chart empty and changes the index cell inside. **Part 8b (below)
  changes the reading: the chart's top edge now holds (11 px under the band's) and its foot rises 227 px — pending the
  founder's look in the same way.**
- **The short window is retired** (part 7, rank 7). Two tiles fit one screen at 1000 × 540, so app/globals.css's
  `@media (min-width: 48rem) and (max-height: 699.98px)` block, the track's 90svh spacer (`data-landing-track-spacer`)
  and three no-JavaScript rules left with nothing to undo (the spacer, the room's layer, the row spans) are deleted. Every window
  keeps the one screen-tall bento and a 90svh travel (**8b: the bento is a content-sized band centred in the stage; the travel stays 90svh**).
- **Tests.** Unit: tests/unit/landing/hero-tiles.test.ts — the index tile unchanged, and the providers tile: the six
  names in order from the messages in both locales (the same strings), the label, the line and "and others" in order,
  no digit, no link, no logo, no "Sample", no `[data-landing-data]`, the contract every tile keeps, and the `tiles` keys;
  tests/unit/landing/hero-scene.test.ts — two cells in both trees, the index first, the absent slugs, the grid's
  classes, `data-landing-band` on both grids, no spacer, the stagger (index 0, providers 1), the no-JavaScript rule
  without its short-window parts, the arithmetic above, and no short-window block in the stylesheet. Spec
  (e2e/journeys/landing.spec.ts, not run by the lane): the first scroll counts two tiles (`index`, `providers`), reads
  the providers' words and names from the messages and finds no image, link or data in the tile, and its mechanism
  checks are unchanged (the chart within 4 px of the slot, the slot in the index tile, every tile whole on the screen);
  the static bento is one band; the 1000 × 540 pane holds both tiles in one band (**screen-tall until 8b, centred since**) with the chart in a slot at
  least 180 px tall and nothing clipped. (f) and (h) are unchanged.
- **Left open.** Comments in files outside the lane still cite the retired tiles as history:
  components/landing/who-frames/{teams,providers}.tsx, components/landing/how-frames/consent.tsx and
  tests/unit/landing/who-frames.test.ts ("the board appears once, in the bento"). The page reads true without them.

**Part 8b (18 Oct 2026, lane L8B-BAND; the orchestrator's capture).** The orchestrator captured part 8 at 1440 × 900,
1000 × 540 and 390 × 844 (work/landing/part-8-bento/shots/end-*.png). The geometry was right and the composition was
not. From `md` the one-row bento was a screen tall, so at 1440 × 900 the index cell was 874 × 868 and its free area
826 × 694: the slot was width-bound (826 × 320) at the cell's foot, with 374 px of dead air between the caption (top
right) and the chart. The providers tile held its label at the top and its names at the foot, with about 500 px of
nothing between. The founder has rejected exactly this twice: "too bad whitespace usage" (part 2b) and "it looks like
you randomly placed assets" (the closing, 5d). The phone was fine. Rollback copies of every file this lane changed are
in work/landing/part-8-bento/before-8b/ (part 8's own copies in before/ are untouched).

- **The change: a content-sized band, centred** (`components/landing/hero-scene.tsx`).
  - The scroll tree's grid is `grid h-svh w-full grid-cols-8 grid-rows-[minmax(0,1fr)_auto] gap-4 p-4
    md:grid-rows-[auto] md:content-center`. From `md` it holds one `auto` row, centred (`align-content: center`). The
    grid element stays `h-svh absolute inset-0 z-0`, so the stage and the grid are still the screen's height. Below `md`
    nothing changes.
  - The index cell (scroll tree only) gains `md:max-h-[calc(100svh-2rem)]`, the stage less its gutters.
  - Its free area is `mt-auto flex min-h-0 w-full flex-1 items-end md:flex-initial md:aspect-(--band-aspect)`. Below
    `md` it fills the cell as before. From `md` it is `flex: 0 1 auto`, as wide as the cell, at the band's aspect, so
    its height is the cell's width over that aspect, shrinkable under the cap. The slot (`h-0 w-full shrink-0`, sized by
    the hook) fills it, and the chart sits under the caption with only the gap-4 between them.
  - The static tree (reduced motion), the no-JavaScript rule and app/globals.css are unchanged.
- **`--band-aspect`** (`components/landing/use-scroll-progress.ts`). This is the hook's one new number: the band's
  width over its height, four decimals, written on the section in `measure()`. It is written after the band is read
  and checked, and before the area is measured, because the area's height comes from it. The stylesheet reads nothing
  new; the scene's `md:aspect-(--band-aspect)` reads it. `fitSlot`, `chartMove` and the `--mx/--my/--ms` transform are
  untouched, and the canvas is never redrawn by the move.
- **The cap.** A phone on its side meets it. At 844 × 390 the natural index cell would be 378 px; the cap is 358, so
  the area shrinks to 184 and `fitSlot` gives a height-bound slot, 408.7 × 184, at the area's bottom-left.
- **The phone's names in two columns** (`components/landing/hero-tiles/providers.tsx`, `portrait`).
  - The list is `grid grid-cols-2 gap-x-4 gap-y-1`, each name `text-headline font-medium whitespace-nowrap`.
  - Three rows: OpenAI · Anthropic / Microsoft Azure · Amazon Bedrock / Google Vertex AI · ElevenLabs.
  - At 390 wide a column is (318 − 16) / 2 = 151 px, and "Amazon Bedrock" is about 136 px at 17 px.
  - The tile is about 238 px tall (it was about 252, flowing at the title role).
  - `square` is unchanged.
  - Catalog searched again 18 Oct 2026 (`mcp__plugin_21st_21st__search`):
    - "two column list of company names text only no logos inside a card": #21466, #12815, #7496 and #29329 draw
      logos; #5737, #7303, #1775, #28132, #4759 and #1108 are whole cards with their own borders, images, prices or
      motion.
    - "bento row vertically centered content height two cells chart card": #9205, #1197, #37507, #9206, #9594, #622,
      #18898, #17354, #13814 and #10457 are whole grids or cards that would own the scene's grid.
    - Nothing fits, so it is still hand-written.
- **The arithmetic** (from the classes). From `md`:
  - col = (vw − 32 − 7 × 16) / 8; the index cell is 5 col + 64 wide, and its inner width is that less 48.
  - The band is vw × max(380, 0.62 vh), aspect = vw / that height. The area is inner × inner / aspect.
  - The index cell is 48 + 110 (the caption) + 16 + the area's height, capped at vh − 32.
  - The providers tile is 342 at the title role (a content box under 24 rem: the cell under 432 px) or 366 at display.
  - The row is the taller of the two cells, and the cells' top is 16 + (vh − 32 − row) / 2.
  - Pinned in tests/unit/landing/hero-scene.test.ts; the hook measures the real boxes.

  | Window | Index cell | Band (aspect) | Area | Providers | Row; cells at y | Slot | Move |
  |---|---|---|---|---|---|---|---|
  | 1440 × 900 | 874 × 494 | 1440 × 558 (2.5806) | 826 × 320.07 | 366 (518 wide, display) | 494; 203 … 697 | 826 × 320 at (40, 353) | `--my` 11, `--ms` 0.574 |
  | 1280 × 700 | 774 × 420 | 1280 × 434 (2.9493) | 726 × 246.2 | 366 (458 wide) | 420; 140 … 560 | 726 × 246 at (40, 290) | `--my` 24 |
  | 1000 × 540 | 599 × 383 | 1000 × 380 (2.6316) | 551 × 209.4 | 342 (353 wide, title) | 383; 78 … 462 | 551 × 209 at (40, 228) | `--my` 68, `--ms` 0.551 |
  | 768 × 1024 | 454 × 510 | 768 × 634.9 (1.2097) | 406 × 335.7 | 342 (266 wide; 218 inside, "Google Vertex AI" about 157) | 510; 257 … 767 | 406 × 336 | — |
  | 844 × 390 | 501.5 × 358 (cap; natural 378) | 844 × 380 (2.2211) | 453.5 × 184 | 342 | 358; 16 … 374 | 408.7 × 184, height-bound | — |
  | 390 × 844 | 358 × 558 | 390 × 422 (0.9242) | 318 × 392 | about 238 (two columns) | — | 318 × 344 | `--ms` 0.815 (part 1g's size) |

- **The glide at 1440 × 900, read again. Pending the founder's look, as part 8's deviation 1 was.** The chart's top
  edge holds: it lands 11 px under the band's (342). Its foot rises 227 px, from 900 to 673. Part 8 had the chart
  settle toward its own foot (`--my` 198); part 1c's rose 160 px.
- **Tests.**
  - Unit, tests/unit/landing/hero-scene.test.ts:
    - the grid pinned to the new string;
    - the index cell's `md:max-h-[calc(100svh-2rem)]` and the area's classes pinned in the scroll tree, and absent
      from the static tree;
    - `estimate()` rewritten for the band;
    - the cases 1440 × 900 (494 tall, the slot 826 × 320.075 filling the area, its top the caption's bottom + 16,
      `--my` 10.96, `--ms` 0.574), 1000 × 540 (383, the slot 551 × 209.38, `--my` 68.31), 1280 × 700 (420,
      726 × 246.16), 768 × 1024 (510), 844 × 390 (the cap: 358, the slot 408.7 × 184, height-bound) and 390 × 844
      (318 × 344, 0.815);
    - the floors, the centring in every window worked through, and the providers tile summed (342, 366, 238);
    - a source check that the hook writes `--band-aspect` after the band check and before the area is measured, that
      the scene reads it and that the stylesheet does not. The pure parts take no element, so this is read from the
      source.
  - Unit, tests/unit/landing/hero-tiles.test.ts: the portrait list `grid grid-cols-2 gap-x-4 gap-y-1`, each name
    `text-headline font-medium whitespace-nowrap`, in order; the square case is unchanged.
  - Spec, e2e/journeys/landing.spec.ts (not run by the lane):
    - the first scroll at 1440 × 810: the two cells share their top and bottom, the band is centred in the stage
      (within 1 px), and the slot starts 16 px under the caption (within 2 px);
    - the 1000 × 540 pane: the stage and the grid are still the screen's height; the band is centred, the slot is at
      least 180 px tall (about 209), the index cell's top is about 78 px (± 2), and there is no air beyond the 16 px.

### Round 4 · landing part 9 records (18 Oct 2026, lanes A and B; the editorial scale)

The founder, 18 Oct 2026, shown the second screen at his full window (1728 × 975): "the main texts and titles are fucking
small but examples and logos and etc. are fucking big. Whole landing page is full of those and bad space usage find them
all and fix them." An audit measured the whole page first (work/landing/audit-type/), then two lanes moved the words.
Lane A wrote the scale and moved the hero and the bento (`app/globals.css`, `components/landing/hero-scene.tsx`,
`app/[locale]/page.tsx`, `components/landing/hero-tiles/{index,providers}.tsx`, the three hero unit tests and the
spec). Lane B moved the how, who and closing sections (`how-scene.tsx`, `how-frames/parts.tsx`, `who-for.tsx`,
`closing.tsx` and their tests). Rollback copies of every file either lane changed are in
work/landing/part-9-scale/before/ (for rollback only, never restored). No word changed: nothing in
messages/{en,tr}/landing.json moved, so lint:copy and the claims rule stand as they were.

- **The audit** (work/landing/audit-type/: `type-audit.ts`, `AUDIT.md`, one PNG per section state and a
  `<width>x<height>.json` per window). It measures every visible text element's computed size per section state, at
  1728 × 975, 1440 × 900 and 1000 × 540, and sorts them into the section's own words and its examples (the drawn
  screens, the marks, the lockup). At 1728 × 975, before part 9:

  | section | the words, as measured (px) | the examples, as measured |
  |---|---|---|
  | hero | h1 96 · lede 17 · never line 13 · the caption's label, day and last line 13 · its value 20 (24 in the static tree) · the providers' label 13, line 14, "and others" 14 | the six names at 24 · the chart band 1728 × 605 · the providers tile 626 × 526 |
  | how | h2 72 · step names 17 (counter 13) · state words 13 · step lines 14 | the focal figure 52, in a 720 × 522 frame whose rows are 14 and 13 |
  | who | h2 72 · the reader's name 40 · the reader's line 17 | the people phone 320 × 620 |
  | closing | h2 72 · the waitlist line 13 · the fees line 13 | the lockup 640 × 98 |
  | footer | caption 12 | none |

  **The inversion.** The h1 and the h2 were as big as a landing's are (96 and 72), but the words that explain them sat at
  the app's roles, 13 to 17, while the illustration outranked them: a 52 px figure beside a 17 px step name (3×), a mark
  at 1.2em (28.8 px) beside a 24 px name, a 640 px lockup, a 620 px phone, and the providers' names at 24 above a label
  at 13 and a line at 14. The 1440 and 1000 windows read the same (h1 74 at the pane, the figure still 52 in the pane's
  static 720 frame, the lockup 640 at every window). The seven roles are an app's, made for a table and a sheet. A
  landing's words are its whole page, and they need a scale of their own.

- **THE NAMED DEVIATION: the landing editorial scale.** House code has seven roles (caption 12 · footnote 13 · body 14 ·
  callout 15 · headline 17 · title 20 · display 24; §11), and the checklist lets the landing and `/method` override them
  (CLAUDE.md: "overrides only in landing and `/method`"). Part 9 makes that override one thing, written once and named
  here: FIVE steps, each a clamp of the viewport's width with a leading of its own (as a role has), in
  `app/globals.css` after `.landing-door`.

  | step | utility | clamp (on `[data-landing]`) | leading | 390 | 1000 | 1440 | 1728 | floor until | cap from |
  |---|---|---|---|---|---|---|---|---|---|
  | lede | `landing-t-lede` | `clamp(1.125rem, 0.9rem + 0.6vw, 1.5rem)` (`--landing-lede`) | 1.35 | 18 | 20.4 | 23.04 | 24 | 600 | 1600 |
  | name | `landing-t-name` | `clamp(1.25rem, 1rem + 0.5vw, 1.625rem)` (`--landing-name`) | 1.2 | 20 | 21 | 23.2 | 24.64 | 800 | 2000 |
  | line | `landing-t-line` | `clamp(1rem, 0.85rem + 0.35vw, 1.25rem)` (`--landing-line`) | 1.45 | 16 | 17.1 | 18.64 | 19.65 | 686 | 1829 |
  | label | `landing-t-label` | `clamp(0.875rem, 0.8rem + 0.2vw, 1.0625rem)` (`--landing-label`) | 1.4 | 14 | 14.8 | 15.68 | 16.26 | 600 | 2100 |
  | value | `landing-t-value` | `clamp(2rem, 1.25rem + 1.5vw, 3rem)` (`--landing-value`) | 1.1 | 32 | 35 | 41.6 | 45.92 | 800 | 1867 |

  Pixels at the window's width, rounded; "floor until" and "cap from" are the viewport widths where the clamp leaves its
  floor and reaches its cap. At the founder's 1728 only the lede is at its cap; the other four are still rising, and a
  phone sits on every floor. Each floor is at or above the role it replaces at its site (label 14 over footnote 13, line
  16 over body 14, lede 18 and name 20 over headline 17, value 32 over display 24). At 1280 / 844 / 768 the label is
  15.36 / 14.49 / 14.34, the line 18.08 / 16.55 / 16.29 and the value 39.2 / 32.66 / 32.

  - **Where it lives.** The five properties are set on `[data-landing]`, the landing's `<main>`
    (components/landing/landing-frame.tsx), so nothing outside the landing resolves them; a utility used elsewhere
    computes to nothing and the text inherits. The five `@utility` rules read them, each with its own `line-height`; a
    `leading-*` beside a step is deleted exactly as beside a role.
  - **Why `@utility`, and not a plain class or `@theme`.** The page reaches a step through variants: the static bento
    sets the caption's value as `[&_[data-landing-index-value]]:landing-t-value` (hero-scene.tsx `STATIC_VALUE`) and
    the how counter takes `before:landing-t-label` (how-scene.tsx). A variant reaches a real utility, never a plain
    class. Lane A compiled all of it in-process with Tailwind 4.3.3 (`@tailwindcss/node` `compile().build()`; no server
    started): the five `.landing-t-*` rules, the arbitrary variant (it emits `… [data-landing-index-value]{font-size:var(--landing-value);line-height:1.1}`) and
    `before:landing-t-label` (on `::before`) all emit, as does the nested media of SHORT_ROOM (below). Not `@theme`:
    a `--text-*` token is a role, a new role goes in three places (`@theme`, `TYPE_ROLES`, the codemod; §5 checklist), and
    the scale is a deviation from the roles, not an eighth. `@theme static` is untouched and tests/unit/landing/hero-scene.test.ts
    pins the seven roles as they were.
  - **Why custom properties.** The no-JavaScript rule (hero-scene.tsx `NO_SCRIPT`) is a stylesheet string; it now reads
    `font-size:var(--landing-value)!important;line-height:1.1!important`, the same number the utility does, never a
    second copy.
  - **Never `text-[Npx]`, never a named size, never an inline `fontSize`** on the landing, except the title and focal
    clamps below. house-style rule 9 matches only those spellings, so it accepts the five names; no perimeter test was
    loosened.
  - **A box is still filled by rhythm and by its words, never by scaling type to it (part 8d).** No step reads a box:
    every one is a function of the viewport's width. The only container-relative size on the page is still the how
    frames' `FOCAL_SIZE` (`cqi`), and it went down.

- **Where each step is used** (site → before → after).

  | site | file | before | after |
  |---|---|---|---|
  | hero lede | hero-scene.tsx (the room) | `text-headline` 17, `max-w-2xl` | `landing-t-lede`, `max-w-3xl` |
  | hero never line | hero-scene.tsx | `text-footnote` 13, `max-w-xl` | `landing-t-label`, `max-w-2xl` |
  | caption: series label, day line | app/[locale]/page.tsx `figureCaption` | `text-footnote` 13 | `landing-t-label` |
  | caption: value | page.tsx; `STATIC_VALUE`, `NO_SCRIPT` in hero-scene.tsx | `text-title` 20 (24 in the static tree and the no-script rule) | `landing-t-value font-medium`, in both trees |
  | caption: last line | page.tsx | `max-w-xs text-footnote` 13 | `max-w-sm landing-t-line` |
  | providers: label, "and others" | hero-tiles/providers.tsx | `text-footnote` 13; `text-body` 14 | `landing-t-label` both |
  | providers: the line | providers.tsx | `text-body` 14, `max-w-[30ch]` | `landing-t-line`, `max-w-[30ch]` kept |
  | providers: the marks | providers.tsx | `size-[1.2em]` | `size-[1em]` |
  | index tile (not drawn on the page; hero-tiles.test renders it) | hero-tiles/index.tsx | label and kind line `text-footnote`, name `text-callout`, value `text-display` | label and kind line `landing-t-label`, name `landing-t-line`, value `landing-t-value` |
  | how: step name | how-scene.tsx | `text-headline` 17 | `landing-t-name` |
  | how: counter | how-scene.tsx | `before:text-footnote` 13 | `before:landing-t-label` |
  | how: state word | how-scene.tsx | `text-footnote` 13 | `landing-t-label` |
  | how: step line | how-scene.tsx | `text-body` 14 | `landing-t-line` |
  | how: stage top | how-scene.tsx `STAGE_TOP` | `pt-[18svh]` | `pt-[max(3rem,calc(50svh_-_16.5rem))]` |
  | how: the focal figure | how-frames/parts.tsx `FOCAL_SIZE` | `clamp(2rem, 0.95rem + 5.6cqi, 3.25rem)` | `clamp(1.75rem, 0.9rem + 4.4cqi, 2.5rem)` |
  | who: the reader's line | who-for.tsx | `text-headline` 17, `max-w-[36ch]` | `landing-t-lede`, `max-w-[36ch]` kept |
  | closing: the waitlist line | closing.tsx | `text-footnote/5` 13 | `landing-t-line`; its `<InlineLink>` drops `text-footnote` and inherits |
  | closing: the fees line (`FEES`) | closing.tsx | `text-footnote` 13 | `landing-t-label` |

  Turkish takes the same line counts at each of these sites unless a row below says otherwise.

- **What stays.**
  - **The four title and focal clamps, the only inline sizes the landing keeps:** `FOCAL_SIZE` (now lower),
    `WHO_NAME_SIZE` (`clamp(1.75rem, 1.15rem + 1.9vw, 2.5rem)`), `PHONE_FOCAL_SIZE`
    (`clamp(1.5rem, 1rem + 2.2cqi, 1.75rem)`), and the section title's clamp (`howTitleSize` = `whoTitleSize` =
    `closingTitleSize`: the h2 at 72 / 65.6 / 48). The hero's h1 stays hero-05's (96 / 74).
  - **The stock Button's 14 px label.** The hero's one filled button and the two request-access doors keep their own
    size (rules 6 and 16: a catalog component is never restyled); the door labels are 14 px at every window. Installed
    catalog components keep theirs.
  - **The frames' app-sized facts.** The how and who screens are drawings of the app, so their rows stay at the house
    roles (body 14, footnote 13): a drawing of the app at the landing's scale would no longer be a drawing of the app.
    The providers' names stay `text-title @sm:text-display` (the phone's at callout), the footer at caption 12, and
    `SampleLabel` at caption.
  - **Open, not changed: the closing lockup, 640 × 98.** The founder's "logos" is this and the marks; the marks went
    down (below), the lockup was left to the orchestrator and is listed under Pending.

- **The focal figure 52 → 40.** `FOCAL_SIZE` at the frame's own width (`cqi`; the screen root is the container):

  | content box (the frame's width) | 656 (720, `lg` padding) | 672 (720, `md`) | 435.5 (483.5) | 318 (358, a phone) |
  |---|---|---|---|---|
  | before | 52 (cap) | 52 (cap) | 39.6 | 33 |
  | after | 40 (cap) | 40 (cap) | 33.6 | 28.4 |

  40 px in the 720 px frame, pinned from `xl` and in the static tree from 768 wide, so the founder's 1000 × 540 pane
  reads 40 (the audit caught 52 there); about 33.6 in the md-to-xl pinned frame (a frame 484 to 496 px wide at 1000 to 1024); 28.4 in
  a 358 px phone frame. The figure now sits a step under the h2 (65.6 / 72), beside the step name (23.2 / 24.6), and no
  longer outranks the words of its own section.

- **The marks 1.2em → 1em** (part 8d's rule moves one notch). `size-[1em]`: the mark is its name's size, 20 beside a
  title-role name, 24 beside a display name, 15 on the phone (it was 24, 28.8 and 18). The spec checks each mark within
  0.5 px of its name.

- **The arithmetic that moved.** Widths below are Geist's advances (public/fonts/geist-sans-variable.woff2, read with
  fontTools) less 2 % for kerning, calibrated on audit-type/1728x975.json: the 13 px never line comes out at 383 px
  (the capture: 383) and the 17 px lede at 458 (459). Lane B calibrated its own on the audit's 249 px for step three's
  title (254.7 by advances, ×0.98).

  *The caption.* It was a fixed 110 px at every window. It is now 2 × 1.4 × label + 1.1 × value + 2 × 1.45 × line +
  3 × gap-1 (4): the label and the day line, the value, a last line that takes two lines at every window in both
  languages ("Sell what you won't use, or buy what others can spare." is 24.6 em, the Turkish line 27.6 em, and
  `max-w-sm` holds 384 px, so the first line holds up to 384; at 390 it wraps at 318 px and still takes two).

  | window | 1728 | 1440 | 1280 | 1000 | 844 | 768 | 390 |
  |---|---|---|---|---|---|---|---|
  | caption (was 110) | 165.01 | 155.72 | 150.56 | 141.53 | 136.50 | 134.58 | 132.80 |

  *The bento cells.* From `md` the index cell is 48 + caption + 16 + inner / aspect, capped at vh − 32; the cells' top
  is 16 + (vh − 32 − row) / 2. Wherever the cell is under its cap the slot does not move in size: **the caption grows the
  row, not the chart** (the "was" figures in brackets are part 8b's table).

  | window | index cell | cells at y | slot | `--my` | scale |
  |---|---|---|---|---|---|
  | 1728 × 975 | 1054 × 580.9 | 197.0 … 778.0 | 1006 × 351.9 at y 402.0 | 31.5 | 0.582 |
  | 1440 × 900 | 874 × 539.8 (494) | 180.1 … 719.9 (203 … 697) | 826 × 320.1 at 375.8 (353) | 33.8 (11) | 0.574 |
  | 1440 × 810 | 874 × 507.8 | 151.1 … 658.9 | 826 × 288.1 | none | none |
  | 1280 × 700 | 774 × 460.7 (420) | 119.6 … (140 …) | 726 × 246.2 at 310.2 (290) | 44.2 (24) | none |
  | 1000 × 540 | 599 × 414.9 (383) | 62.5 … 477.5 (78 … 462) | 551 × 209.4 at 244.1 (228) | 84.1 (68) | 0.551 |
  | 768 × 1024 | 454 × 534.2 (510) | 244.9 … (257 …) | 406 × 335.6 | none | none |
  | 844 × 390 | 501.5 × 358 (the cap; natural 404.7, was 378) | 16 … 374 | 349.8 × 157.5, height-bound (408.7 × 184) | none | none |
  | 390 × 844 | 358 × 556.4 (564) | none | 318 × 344.1 | none | 0.815 |

  At 1440 × 900 the chart's top edge now ends 34 px under the band's (8b: 11) and its foot rises 204 px (8b: 227); the
  glide stays pending the founder's look, as 8b left it. At 844 × 390 the area is 157.5 tall (it was 184), still over
  150, so the height-bound slot needs no flag. At 390 × 844 the area is 318 × 367.6 (it was 398) and the slot is the
  size it was. At 1000 × 540 both tiles are whole: the row of 414.9 is under the 508 the stage leaves, the cells sit
  inside 16 … 524, and the new e2e centre is 16 + (508 − 414.9) / 2 = 62.5, pinned as 63 ± 12.

  *The providers tile's floor.* From `md`: 48 + label × 1.4 + (8 + lines × line × 1.45) + 16 + six rows (26 at the
  title role, 30 at display) + (8 + label × 1.4). The phone: 40 + label + (8 + two lines) + 24 + 3 × 22 + 2 × 4 +
  (8 + label).

  | window | 390 (phone) | 1000 (title) | 1440 (display) | 1728 (display) | 1280 (display) | 844 (title) | 768 (title) |
  |---|---|---|---|---|---|---|---|
  | needed (was) | 239.6 (232) | 327.0 (314) | 358.0 (338) | 362.5 | 355.4 | 324.6 | 347.0 |

  The rows still share the free height by `auto-rows-fr` (part 8d): 60 px a row at 1440, 66 at 1728, 41 at 1000. At 844
  the need is 33 px under the 358 cap; at 768 the line takes three lines in a 218 px box. A phone row ("Amazon Bedrock"
  plus a 1em mark and the gap) is about 147 of the 151 px available, the tightest fit this part leaves. The static
  bento at 1440 is the index cell at 48 + 156 = 204 beside the providers tile at 358, a band 358 tall (390 with its
  gutters) under 810.

  *The how rows.* A folded row is py-3 (24) + the name's 1.2 box, the state word and counter baseline-aligned inside
  it; a state word on its own line adds gap-y-1 (4) + the label's 1.4 box; a lit row adds pt-2 (8) + the line's 1.45
  box + pb-1 (4); step four adds the door, mt-3 (12) + 44; rows are gap-1 (4) apart; the words block is the h2 + gap-8
  (32) + the stack. The words column is 464 px from `xl` (432 inside a row), (window − 96) / 2.15 below.

  | window | name / label / line | folded | row three | lit adds; step four adds | stack, steps 1 to 3 / 4 | words block | frame |
  |---|---|---|---|---|---|---|---|
  | 1728 × 975 | 24.6 / 16.3 / 19.6 | 53.6 (48) | 80.3 | 40.5; 96.5 | 293.5 / 349.5 | 149.8 + 32 + stack = 475.3 / 531.3 | 522 |
  | 1440 × 900 | 23.2 / 15.7 / 18.6 | 51.8 | 77.8 | 39.0; 95.0 | 284.3 / 340.3 | 136.4 + 32 + stack = 452.8 / 508.8 | 522 (still the taller) |
  | 1000 × 560 | 21 / 14.8 / 17.1 | 49.2 | 73.9 | 36.8; 92.8 | 270.3 / 326.3 | 99.8 + 32 + stack = 458.2 at step four | none |

  At 1728 the words (475 to 531) and the frame (522) are about one height, step four 9.3 px the taller; at 1440 the
  frame is the taller at every step. The lit row's line never wraps in English from 1000 up (step one's, the longest, is
  361 of 440 px at 1728); Turkish step three's now takes two lines at 1728 (564 px). At 768 English lines one, three and
  four take two. Row three's state word ("Provider approved", 136 px) no longer fits beside "The provider says yes in
  writing" (384 px) in 432, so `flex-wrap` drops it onto its own line, left-aligned; it already did at 1000 and 768, and
  Turkish row four does it at 1728, 1000 and 768. Stacking every state word would add about 80 px and overflow 1000 × 560,
  so it is kept as wrapped.

  *The how stage.* Before: at 1728 × 975 the words ran 175.5 to 593.3 (step two) and the frame 175.5 to 697.5, a foot of
  277.5 px (over the 220 px threshold). The taller rows nearly balance the frame; the foot is closed by **centring the
  block with a padding**, `STAGE_TOP = pt-[max(3rem,calc(50svh_-_16.5rem))]`, which centres a 33 rem block (the frame's
  32.6 rem; the words' 33.2 at step four) and never sits closer than 3 rem to the top. Not `justify-center` (the column
  is as tall as its content, so it does nothing) and not `content-center` (the grid would glide the h2 and the frame by
  4.6 px at step four in English, 18 px in Turkish, each time a row opens).

  | window | top padding (was) | frame bottom | foot under the frame (was) | step four's words end |
  |---|---|---|---|---|
  | 1728 × 975 | 223.5 (175.5) | 745.5 | 229.5 (277.5) | 754.8 (pb-12 limit 927) |
  | 1440 × 900 | 186 (162) | 708 | 192 (216) | none |
  | 1440 × 810 | 141 (145.8) | none | none | step four's door ends at about 634 of 810 |
  | 1366 × 657 | 64.5 (118) | none | none | none |
  | 1000 × 560 | 48 (100.8) | none | none | 506.2 (546.6) |
  | 768 × 560 | 48 (100.8) | none | none | 527.9 (527.3) |

  Under 624 px tall the top is the 3 rem floor. Keeping part 2b's 18svh with the bigger rows would have put 768 × 560's
  door row at 580.7, past the window. `SCREENS_HEIGHT` is unchanged: its 82svh − 6rem cap is conservative under the new
  padding at every height. The founder's 1000 × 540 pane is under `TALL` (560 px) and gets the **static** how tree, so no
  pinned check runs at the pane (the words-beside-frame check was done at 1000 × 560 and 768 × 560); in the static tree
  the rows are 736 px wide and every line fits.

  *The who rows.* The reader's line is the lede step: 24 at 1728, 23 at 1440, 20.4 at 1000, 18 on a phone, at 1.35. Its
  `36ch` grows with it (573 / 550 / 487 px). Words block = name lines × 1.1 + 20 + line + 20 + door 8 + 44. At 1728:
  people 212.4 (was 204; Turkish 245 on two lines), the teams band 193 (176), providers 168.4 (160); at 1000: people
  229 (two lines), providers 188 (two lines). The English people line is 570 px in a 573 px `36ch`: it fits, by 3 px, at
  every width where the column is at least `36ch`, as before. Every row is still `items-center` against its shape. Two
  shapes stand over 1.6× the words and were not changed: the people phone, 620 / 212.4 = **2.9×** (2.5× in Turkish),
  and the providers letter, about 415 / 168.4 = **2.5×**; the teams band sits above a full-width desk, so the ratio does
  not apply.

  *The closing column.* The column is the lockup + 56 + the h2's lines at 1.04 + 40 + the row + 24 + the fees lines at
  the label's 1.4; the section is the taller of 80svh and 72 + the column + 72 (`py-18`). The row stays 44 (the waitlist
  link's `min-h-11` box).

  | window | column (was) | section | air above and below the column |
  |---|---|---|---|
  | 1728 × 975 | 98 + 56 + 149.8 + 40 + 44 + 24 + 22.8 = 434.5 | 780 (80svh) | 172.7 |
  | 1440 × 900 | 420.4 (416.4) | 720 | 149.8 |
  | **1000 × 540** | 98 + 56 + 99.8 + 40 + 44 + 24 + 20.7 = **382.6** (379.8) | 72 + 382.6 + 72 = **526.6** (523.8): 13.4 to spare against 540 (16.2); the column fits inside `py-18`, at most 396 | none |
  | 390 × 844 | 423.9 (420.7): row 44 + 12 + 44, fees on two lines × 19.6 | 675.2 | 125.7 |

  The waitlist line is about 303 px at 1000, so the door and the line stay on one row from `md`; Turkish at 390 still
  takes two lines (436 px at 16; it already wrapped at 13). The fees line is one line from `md` (399 px in English,
  412 in Turkish at 1000) and two on a phone (377 / 390 px at 14 in 342).

- **Deviations and what the lanes found.**
  1. **SHORT_ROOM (hero-scene.tsx; pending the founder's view).** From `md` on a stage under 700 px tall the room is
     `md:[@media(max-height:699.98px)]:gap-4 md:[@media(max-height:699.98px)]:pb-24`: the gap 24 → 16 and the bottom
     padding 64 → 96, which raises the centred block 16 px. Why: chart-geometry's short stage failed on the scale
     alone. At 1000 × 540 the centred room put the never line's foot at y 390.7 over candles that start at 392; the
     line's span widened from 382 to 438 px (x 281 to 719) and now reaches the chart's right-hand rise. English cleared
     by 1.3 px against the 8 px rule; Turkish crossed (its lede on two lines is 767 px in a 768 px box, the foot at
     404.5). With SHORT_ROOM the foot is at 362.7 (376.5 in Turkish), clear by 29 (15) px, and the h1 still sits under
     the 56 px header. 700 matches the chart's SHORT_BAND exactly. Set aside: raising `PLOT_TOP_NARROW`
     (lib/landing/chart-geometry.ts, not the lane's file), and a globals.css media block (hero-scene.test bans the
     retired short-window block's exact query). At 844 × 390 the first screen already overflowed before part 9 (the h1
     is two lines at 66 px); the block's top is now about 41 px, 6 px higher than its 47, still under the header, and
     unpinned.
  2. **Centring the how stage by padding, not `justify-center`** (above).
  3. **The spec's `expectBackdrop` mask list was already broken, and is fixed.** It expected `['landingChartMove']`,
     but since part 8c the six provider marks are CSS masks too; it now expects the chart's wrapper and then six
     `landingProviderMark`, exactly. Every run of it (1440 × 810, static, 390) would have failed.
  4. **`STATIC_VALUE` no longer changes the size.** The page's value span is `landing-t-value` in both trees, so the
     constant only holds that size where the static tree sets it; kept as the brief specified.
  5. **The waitlist link lost its `text-footnote`.** "Inherits" needs the class gone.
  6. **how-scene.tsx's part 2b note said "33 / 35 rem, 720 × 600"**; the code (and the audit) are 29 / 30 rem and
     720 × 522. The comment is corrected.
  7. **Catalog: not searched this part.** No UI was built or replaced: the work is the scale, class swaps on existing
     house components and one padding. The providers tile's searches (part 8, 8b) stand.

- **Tests.** Unit (run by both lanes):
  - tests/unit/landing/hero-scene.test.ts: a module-level `SCALE` / `step()`; `caption(vw)` and `providersNeed(vw)`
    replace the fixed 110 and the providers constants, and `estimate()` reads both; cases re-pinned at 1440 × 900,
    1000 × 540, 1280 × 700, 768 × 1024, 844 × 390 and 390 × 844, and a new one at 1728 × 975; the `STATIC_VALUE` and
    `NO_SCRIPT` pins; the room's lede and never-line classes in both trees and the SHORT_ROOM classes; the stylesheet
    itself (the five clamps exactly, checked against `SCALE`, the five utilities and their leadings, the computed px
    table, the seven roles untouched).
  - tests/unit/landing/hero-tiles.test.ts: the providers' class pins use `landing-t-*` with no house role on its
    words; the mark is `size-[1em]`; the index tile's words are on the scale.
  - tests/unit/landing/chart-geometry.test.ts: the stages' lede and never heights come from the scale; new stages at
    1728 × 975 and 1440 × 810 (the journeys' window), each in EN and TR; the short stage carries the scale, the wider
    never span (281 to 719) and SHORT_ROOM; one new test that centred the larger words would meet the candles and the
    short room lifts the never line's foot by 28 px.
  - tests/unit/landing/how-scene.test.ts: the h3 pin; the contract in both trees pins the state word, the line and
    "no app role on a row's words"; a new describe, "part 9: the rows' arithmetic…" (6 tests), which reads the scale from
    globals.css and the spacing from the rendered markup and pins the row heights and stacks at 1728 × 975, 1440 × 900
    and 1000 / 768 × 560, the stage top, the frame against the words and the centring class.
  - tests/unit/landing/how-frames.test.ts: the `FOCAL_SIZE` pin and the computed 40 · 40 · 33.6 · 28.4 for boxes
    656 · 672 · 435.5 · 318.
  - tests/unit/landing/who-for.test.ts: the line is `landing-t-lede`, with no app role on the reader's words.
  - tests/unit/landing/closing.test.ts: the waitlist `<p>`; the link has no size of its own; `FEES`; `ARITHMETIC` reads
    `--landing-label` and `@utility landing-t-label` from globals.css (14.8 px, a 20.72 box, column 382.6, section
    526.6, column at most 540 − 2 × 72).
  - tests/unit/landing/who-frames.test.ts: unchanged (it still asserts the who screens never use `FOCAL_SIZE`).
  - Spec, e2e/journeys/landing.spec.ts (lane A's; unrun until the gate): `LANDING_SCALE` / `scaleAt` / `offScale`;
    the first scroll checks each mark against its name (0.5 px), the caption's label, value, day and line and the
    providers' label, line and "and others" each against their step (0.05 px), and the room's lede and never line; the
    static hero's value against the value step (it was `'24px'`); the 1000 × 540 index top about 63 ± 12 (it was 78); the
    corrected `expectBackdrop`.
  - Gates (lane reports, 18 Oct 2026): lane A's nine files, 245 passed and 1 skipped; lane B's ten, 253 passed and 1
    skipped (the skip is not part 9's: no-coloured-edges, "an allowance excuses only its own span"); landing-truth,
    house-style, no-coloured-edges, no-underlines and quiet-pass inside both runs, no test loosened; lint:copy (1493
    files), lint:fmt (1448), lint:tokens (398) and eslint clean, with `eslint --no-ignore` on the spec. Typecheck, the
    build and Playwright are the orchestrator's and were not run by either lane.

- **Pending the founder's look.** SHORT_ROOM (the room tighter and raised at 1000 × 540); the glide at 1440 × 900 read
  again (the chart's top edge 34 px under the band's, its foot up 204 px); the closing lockup at 640 × 98 (the logo
  still big; unchanged on purpose); the two shapes over 1.6× their words (the people phone 2.9×, the providers letter
  2.5×); the phone provider row, 147 of 151 px.

- **Spec follow-ups** (e2e/journeys/landing.spec.ts is lane A's file; lane B did not edit it; items 1 and 2 applied by
  the part 9 fix pass, 18 Oct 2026, comments only, no assertion edited):
  1. APPLIED. The closing comment (line 1535): `72 + 379.8 + 72 = 523.8 px` → `72 + 382.6 + 72 = 526.6 px`. The assertions do not
     move and still pass (section 526.6 at most 540; column 382.6 at most 540 − 2 × 72 = 396).
  2. APPLIED. The wording at line 52 (the header) and the line near 561: the fees line is no longer "one still footnote"; it is
     at the label step ("one still line (the label step)", "the closing's fees link"; closing.tsx and closing.test.ts
     say "one still line" too).
  3. The how thresholds: nothing moves. The 0.19 / 0.21 / … step checks are shares of the travel; the track stays
     300svh, the marks stay at .1 / .3 / .5 / .8, and `stageTop === 0` is unaffected by the new top padding.
  4. The 1000 × 540 describe meets the static how tree (`TALL` is 560), so no pinned how check runs at the pane.

- **Earlier records this part supersedes** (history; read them as the state before part 9, not edited): part 2b's
  `FOCAL_SIZE = clamp(2rem, 0.95rem + 5.6cqi, 3.25rem)` and "52 px"; part 3 and 3b's reader's line at `text-headline`;
  part 5's waitlist class `text-footnote/5`; parts 5g and 7's closing at "523.8 px, 16.2 to spare"; part 8's "caption
  taken as 110 px", its cells and its `--my` / slot-top figures, and part 8b's table; part 8c and 8d's mark at
  `size-[1.2em]` and the providers line and "and others" at `text-body`; and the 1000 × 540 index top "about 78 px".

## 6 · Type

Geist Sans for everything, numbers in tabular figures; Geist Mono only for copy-verbatim
strings (hashes, ids, tickers, key prefixes, recovery codes), `<kbd>`, and the printed report
(AM-W1-1, 24 Sep 2026). Headings, labels, chips, nav, body copy, money, dates and names are
never mono. No uppercase and no added letter-spacing outside `<kbd>` and ISO inputs, and no
text under 12px (`tests/perimeter/quiet-pass.test.ts`). The sizes themselves are seven named roles (§11): screen code
says `text-body`, never `text-[14px]` or `text-sm`. The one named deviation is the landing's editorial scale
(`landing-t-*` on `[data-landing]`, §5 "Round 4 · landing part 9 records").

## 7 · Copy

- Plain second person. "Your organisation", "your role", "this page".
- Fifteen words a sentence at most. No page intro except `/`, `/method` and `/series`; one
  instruction sentence of fifteen words at most is allowed (§2).
- A page does not explain how the system works. That is the method page and the tour.
- Words to retire from visible copy: "seat", "venue" as a speaker, "the record's own
  word", "nothing realistic saves it", "converts an abstraction into a deadline".
- **The banned words are `tests/unit/messages/plain-words.ts`** (Wave 7): the founder's bans ("demo" anywhere,
  the weekday name of the weekly review anywhere, an officer word in anything a customer reads, their mail
  included), the plan §6 glossary, the staff words and the three words held for counsel. A word is banned by adding
  a row there; an exception is a row in `plain-words-allow.ts` with one of five reasons (legal, sense, name,
  audience, debt), never a looser pattern. Legal texts are listed once, in `tests/unit/messages/legal-keys.ts`, and
  `customer-sentences.test.ts` holds every customer sentence to fifteen words, its debt capped and shrinking.
- Every empty state is one sentence and one action. A card with nothing to show is not
  rendered; it is never an em dash in a box.
- EN and TR change together, as always.

## 8 · Working method

- ONE AREA AT A TIME (founder decision, 20 Sep 2026, replacing one page at a time). Build
  the area's exemplar page, screenshot at 1440 and 390 wide in both themes, check the
  screenshot against sections 2 to 7, then stop and show the founder. On approval, finish
  that whole area before starting the next. Eight checkpoints, not 133.
- Do not carry a pattern to a second AREA until the first is approved.
- Measure in a VISIBLE viewport. A chart that measures its own container — reaviz, and
  recharts' ResponsiveContainer — draws nothing while the browser tab is hidden, because
  ResizeObserver does not deliver. A hidden pane reports every element as 0x0 and every
  chart as empty, and both readings are lies. Screenshot first, then measure.
- When a test asserts the old layout, update the test to assert the new one. Never restore
  old layout to keep a test green, and never weaken an assertion into a tautology.

## 9 · Colour: who, where, what is active — 23 September 2026

ADR-0010. **Never a coloured edge** — the founder, 23 Sep 2026, shown a 2px provider hue along
the top of each instrument card: *"these colorful thingds around those things are AI-slope,
dont use them anymore never"*. Colour goes INSIDE the content (a dot beside a name, a chart's
marks, a delta's ink, a filled chip or button) and never AROUND a container: no hued border,
rule, ring, outline, edge shadow, glow or gradient edge on a card, panel, strip, chip, tab or
header — and that includes the state red: an alert, a note, a refusal or an overdue row keeps
its red in its icon, its words, its chip or a tint fill, and its frame is the neutral hairline.
The one exception is a CONTROL's own edge (an outline button's border, an invalid field's
ring), listed by name with its reason in the test's `CONTROL_EDGES`.
`tests/perimeter/no-coloured-edges.test.ts` fails the build on anything else. Before adding
any colour, ask: is it inside the content, or around it? If around, don't.

Colour carries five meanings and nothing else — plus the brand mark, which is a picture, not a token (the last row, 14 Oct 2026):

| meaning | token | drawn as |
|---|---|---|
| transacted | `--signal` (ADR-07) | the figure's ink |
| direction | `--up` / `--down` / `--flat` (ADR-0008) | the delta's ink and arrow |
| which provider | `--identity-<instrument kind>` | `<IdentityMark>`: an 8px dot beside the provider's name or code; a chart's marks |
| where you are | `--accent-ui` (+ `-foreground`) — neutral | a light LOCATION fill under the page's own ink (D2, below): the current rail item, page tab, settings section, step, the bottom bar's current capsule, the selected card's code; the selected table row takes the table's own `bg-muted`. A chosen VALUE (a pressed filter chip, toggle, radio, checkbox, switch) is the solid `bg-primary` |
| which state group | `--state-progress` / `--state-action` / `--state-done` / `--state-refused` (+ `-foreground`) | the FILL and INK of a `<StateChip>` (and the Your-move chip) — nothing else |
| the brand (14 Oct 2026; the Open lockup since 16 Oct 2026, part 1e; white since part 1f) | none on the page: the header's lockup is `public/brand/lockup-open-white.svg` — the brand package's `lockup-open-reversed.svg` with its fill set to the stage ink (#FAFAFA) at the founder's ask of 16 Oct ("the hero is mostly white and black so it will look better in white"); the blue originals stay in the package for other surfaces; the Solid files of 14 Oct are deleted — no hex and no brand token in code, no brand hue in app/globals.css | the white Open lockup in the landing header, 32 px tall — ~~the page's only brand element~~ (one of two since part 5g: the closing's, below) — and nothing else: never an edge, a surface, a link or a state (`components/landing/landing-header.tsx`). The Solid mark stays the favicon, on the browser's own surface, so the README's one-mark-a-surface rule holds. Since 17 Oct 2026, part 5g, the closing draws the SAME file at its top — `<img src="/brand/lockup-open-white.svg" alt="" width="320" height="49">`, up to 640 px wide (98 px tall), the column's width on a phone — so the page shows the white lockup twice, the header's and the closing's sign-off, still on the dark stage, never an edge or a link (`components/landing/closing.tsx`). Each stands on its own dark island, more than a screen apart, so one mark a surface holds island by island; the founder asked for this one by name ("just put that exchangeof.ai logo on top"). ~~The derived copy `public/brand/lockup-open-field.svg` (the header file's paths with a 40-unit margin each side, part 5e follow-up), which part 5f's matrix rasterised into its cells~~ is deleted with the loop (part 5g); the brand file itself was never edited. |

- **Identity follows the entity.** The same hue wherever that provider appears; always beside
  its name or code, never text colour, never alone, never on the bare plane, never an edge.
  Several identities side by side go in the enum order (`byIdentityOrder`) — it is the order
  the six hues are validated in.
- **Surfaces say where, in neutral steps.** A workspace sits on `--surface-plane`; each region
  is a `--surface-panel` closed by the neutral `--panel-ring` hairline, its title bar the
  `--surface-band`; a hovered card steps to `--surface-raised`. Use the utilities
  (`bg-surface-panel`, `ring-panel-ring`, `bg-surface-band`), passed through a shadcn
  component's own `className` — never an edit in `components/ui/**`.
- **The location fill (D2, founder, 11 Oct 2026; replaces AM-W1-4's mid-grey slab).** `--accent-ui` is a light grey
  — light `oklch(0.925 0 0)`, dark `oklch(0.34 0 0)`, print as light — with the page's own ink on it (`oklch(0.145 0 0)`
  light, `oklch(0.985 0 0)` dark): the dark slab said "selected value" when it meant "you are here" and was the loudest
  thing on every page. Two meanings, two fills: WHERE you are is this light fill, and the current item also takes
  `font-medium` (`nav-group.tsx` CURRENT `data-active:font-medium`; PageTabs and the settings nav keep their classes);
  WHAT you chose is the solid `bg-primary text-primary-foreground` (the toolbar `ChipLink` when `aria-pressed`, a toggle,
  a radio, a checkbox, a switch). WCAG 1.4.11 is carried by `aria-current`, the weight and the ink, not by the fill's own
  edge contrast, so the accent's 3:1 MARK pairs left `pairs()`; `tests/unit/lib/contrast.test.ts` "the location fill"
  holds the ink on the fill at ≥ 4.5:1 in every mode and a ΔE floor from the hover fills (`--muted`,
  `--sidebar-accent`).
- **The accent is for the active thing only, it carries no hue, and it is a fill, never a
  line** (founder, 24 Sep 2026: underlines are banned "in any place of design"). Not a series, not a status, not a delta. **A state is a
  `secondary` Badge painted by its group** — needs you, done, refused (ADR-0010
  §7) — through the chip's own fill and ink; in progress and everything else stay the stock grey (D5, below). Never a
  state colour on a border, row, rail or card; never `--state-*` outside `<StateChip>`; never
  *needs you* without a predicate the page already holds.
- **A timeline is grey; a list of records keeps its groups** (ADR-0010 §7). An EVENT TIMELINE —
  the transitions of ONE record: its audit trail, state history, revisions, a transfer's steps —
  is neutral on every row, refusals included; the record's own chip at the head of the page
  carries the group. A LIST OF RECORDS — runs, checks, jobs, transfers, requests, in a History
  view or anywhere else — shows each record's own outcome group, the same chip it carries where
  it is the subject. The test is identity, not age: a row with its own id (its own page, sheet
  or export row) is a record and keeps its group; a row that is only a step of another record
  is an event and is grey.
- **Chips: three painted groups, and where a chip may stand (D5, founder, 11 Oct 2026).** The "in progress" group draws
  as the stock grey `secondary` chip (`STATE_PAINT.progress = undefined`, `components/figure/state-chip.tsx`): most chips
  on a page are open work someone else moves next, and a page of pale pills hid the three states that ask something of
  the reader — needs you, done, refused. The caller still passes `tone="progress"` and the chip still carries
  `data-state-group="progress"` and its code. A STATUS COLUMN keeps its chips (a list of records, above); a TITLE has none
  (a record's chip sits in the sheet's `status` line, §11); an ATTRIBUTE — a series' kind, a revision — is a word in the
  meta line, never a chip (debt #89, closed). `--state-progress*` stay in the stylesheet: the needs-you fill is the same hue.
- **A session-wide state (today: impersonation) is an inverted neutral strip:** the page's ink
  as its ground, an icon and the words, its exit inside it. Never a hue: amber is transacted,
  red is a refusal, and a tint of either is ≈1.2:1 against the page.
- Components from the catalog keep their own colours (rule 16); the hooks live in
  `components/app/*` and the pages.

## 10 · Lines — 24 September 2026

The founder, shown the selected instrument card's 2px foot rail: *"The underline on these
provider boxes are banned. You are banned to use them in any place of design from now on."*
So: no text underline (links included — weight and an arrow, `<InlineLink>`), no rail, bar or
border under, over or beside anything selected, current or hovered, and no one-sided rule of
2px or more as emphasis — a note is a tinted box (`rounded-md bg-muted px-3 py-2`), a kicker
is a label. A 1px hairline between two regions is structure. Focus is the house outline in
`--foreground` (19.79:1 light, 17.16:1 dark) — never an underline.
`tests/perimeter/no-underlines.test.ts` enforces it.

## 11 · The polish system — Round 4 · Part 1, 11 Oct 2026

The founder, shown the screens: calm, precise, typographic; nothing boxed that already has rules; one size per job. The
decisions D1–D8 are in ADR-0017 §1; the rules they leave behind are these. Each names the test or gate that holds it.

**Type roles.** Seven named sizes, defined once in `app/globals.css` (`@theme static`: `--text-<role>` with its own
`--text-<role>--line-height`), used as utilities. Screen code uses no other size, except the landing's editorial scale
(`landing-t-*` on `[data-landing]`, the one named deviation; §5 "Round 4 · landing part 9 records").

| role | size / leading | for |
|---|---|---|
| `text-caption` | 12 / 16 | hints, stamps, footers, chip text; replaces `text-[12px]`, `text-xs` |
| `text-footnote` | 13 / 18 | labels (500), secondary lines, meta; replaces `text-[13px]` |
| `text-body` | 14 / 20 | body, cells, nav, row titles (500); replaces `text-[14px]`, `text-sm` |
| `text-callout` | 15 / 22 | h2 (500), landing paragraphs; replaces `text-[15px]`, `text-[16px]`, `text-base` |
| `text-headline` | 17 / 24 | landing card titles; replaces `text-[17px]`, `text-lg` |
| `text-title` | 20 / 26 | h1 (600); replaces `text-[20px]`, `text-[22px]`, `text-xl` |
| `text-display` | 24 / 30 | `.kpi`, a sheet's hero number, landing h2; replaces `text-[24px]`, `text-[28px]`, `text-2xl` |

The base layer reads the same variables: body 14/20, h1 20/26, h2 15/22, h3 14/20, h4 13/18, `.label` 13/18, `.kpi` 24/30.
A `leading-*` beside a role is deleted (the role carries its own line); the only overrides are `components/landing/**`
and `/method`, written on the role (`text-callout/6`, `text-display/8`), plus three kept exceptions the codemod lists
(`keepLeading`): `leading-none` where a leading is box geometry (the segmented toggles, the `⌘K` kbd, the label pinned
over the password field), `components/figure/figure.tsx` `leading-[1.6]` (the printed report's row, pinned by its golden)
and `components/auth/field.tsx` `leading-4` (the phone sign-up's arithmetic). House-style rule 9
(`tests/perimeter/house-style.test.ts`): no `text-[Npx]` and no named Tailwind size in screen code; `components/ui/**`
(installed unmodified, rule 16), the report (`components/report/**`, `app/r/**`) and print are exempt, with negative
controls. `scripts/codemods/type-roles.ts` made the move and stays rerunnable: a dry run reports nothing to rewrite.

A role lives in three places, held together by `tests/unit/lib/cn.test.ts`: `app/globals.css` (`@theme static`),
`TYPE_ROLES` in `lib/cn-roles.ts` (the class merger must know a role is a font size, or `text-footnote` would sit beside
the catalog's `text-sm` and whichever the stylesheet emits last would win; the merger's tables are compiled once by
`tsx scripts/gen-cn-tables.ts` into `lib/cn-tables.generated.js`, never in the browser) and the codemod's
`ROLE_LEADING_PX`. The bare `cn` specifier the catalog imports is aliased to `lib/cn.ts` in `tsconfig.json` and both
vitest configs — import no other merger.

**Radius tiers.** Five, on Tailwind's `rounded-*` over `--radius` (10 px): **inline** `rounded-sm` 6 (`InlineLink` hover,
`<kbd>`) · **item** `rounded-md` 8 (a rail item, `PageTabs`, the settings nav, a row's hover, the note box) · **control**
`rounded-lg` 10 (Button, Input, select, chooser, every CTA, the landing hero's included — the C3 amendment, §5) ·
**container** `rounded-xl` 14 (Card, the auth card, catalog dialogs) · **capsule** `rounded-full` (`StateChip`/Badge, the
bottom bar's current capsule, an identity dot — only these). A pill on anything else is wrong.

**Hairlines are structure, not boxes.** Kept: the app header rule, the rail edge, the PageHeader rule; a table's header
rule and its row rules, a list's `divide-y`; a sheet's header and footer rules, the site footer, settings rows; the
Market's region rings. Removed: the box around anything that already has row rules — `WorkList`, a non-`fill`
`DataTable`, `EmptyState` (box and background), `KeyValueList` (`bordered` defaults to false: `divide-y px-0`), the offers
and rows tables, the landing FAQ's box and divider (the FAQ itself removed 17 Oct 2026, part 5), the bell's bordered count. The `.pnl`, `.pnl-h`, `.dt` and `.kv*` shim
(`app/globals.css`) is retired from all seventeen files that used it: a `Card` (`CodeBlock`, `StateRail`, `RevisionDiff`,
`GhostPanel`), or an unboxed section on `KeyValueList` or the stock `Table`. `KeyValueList`'s `dense` (6 px rows) is passed
only where a `.kv-r` row stood — the consent letter and schedule, the invite and waitlist facts — so those lists keep their
rhythm; every other list keeps the 10 px row. **At most one
hairline between the h1 and the first row** (the table header's rule is the only allowed second).

**Alignment.** `WorkList` fills the well; a row's sentence is `max-w-[68ch]`; the action column ends where the PageHeader's
actions end; rows are `-mx-3 px-3` so the hover reaches past the text and the text stays on the page's x. The `fit` well
is `p-4 md:px-6` (horizontal only; the Market's vertical fold is counted in the 16). Key-value rows, form labels, first
table cells (`pl-0` unboxed) and list rows share one x; no `-mx-3.5` hacks (`KeyValueList` drops a legacy `-mx-3.5` from its className, `LEGACY_PULL`, so the rule holds at render time; the dead classes at call sites are a follow-up to delete). A form is one column, `max-w-[28rem]`,
`w-full` fields; numeric pairs `grid-cols-2`.

**Control heights.** A page-level action is `h-8` (the default Button). `size="sm"` (`h-7`) is for in-row and toolbar
controls only; PageHeader actions and sheet footers are default. A phone docked action is `h-11`, an auth field `h-10`
below `md`, the bottom bar's targets ≥ 44, the landing CTAs `h-11`.

**Chrome.** The inbox bell's trigger is `ghost`; the `CommandPalette` trigger is the stock `Button variant="ghost"
size="icon"` (`md:w-auto md:px-2.5`, with its label and `⌘K` `<kbd>` from `md` up). A bar that already has a rule holds
no bordered box.

**The fold marker.** `summary { list-style: none }` and `summary::-webkit-details-marker { display: none }` in the base
layer; `FoldChevron` (`components/app/fold.tsx`: lucide `ChevronRight`, `size-3.5`, muted, `[details[open]>summary>&]:rotate-90` (turns only with its own fold, never inside an open parent),
`motion-reduce:transition-none`, `aria-hidden`) stands before the summary text; a hint is `ml-auto` in a flex summary.
Adopted by `Fold`, `Refusal`, the session actions, the provider record, the consent documents and the CSV form
(`fold.test.ts`: the chevron is `aria-hidden`).

**A sheet** (`components/app/route-sheet.tsx`). A name-only title; under it the `status` slot — the record's one chip and
its stamp, footnote size, muted (`data-sheet-status`); the body `px-4 md:px-6 pb-8`; the footer
(`[data-sheet-footer]`) holds the act — right-aligned on desktop, full width on a phone — with
`pb-[calc(0.75rem+env(safe-area-inset-bottom))]`. The subject comes first: a `.kpi` when the sheet is about one number,
otherwise unboxed facts; sections are 24 px apart; detail goes in Folds. The measure counts a footer as docked.

**A field** (`components/auth/field.tsx`: `Field`, `SelectField`). The label is 13/500 foreground above the control; a
required `*` is muted; a hint is a muted caption, drawn only where a rule needs one (`hintBeside` when it is four words
or fewer); an error is a destructive caption with `role="alert"` below. Input `h-8` on desktop, `max-md:h-10`.

**A table.** Unboxed. Numeric columns are right-aligned, tabular and carry `Column.width` (money 12ch, rate and count
10ch, date 14ch, chip 16ch); when every column declares a width, `DataTable` renders `table-fixed w-auto max-w-full`, so a
table does not spread to the well's width. Offers and Prices declare theirs.

**Settings rows** (`components/settings/settings-row.tsx`) take the fact-row grammar: the label is the question (13/500
muted), the value the answer (14 foreground; `KeyValueList`'s own value is 13), a detail a caption beneath.

**Held by.** `tests/perimeter/house-style.test.ts` (rule 9), `tests/unit/lib/contrast.test.ts` ("the location fill"),
`tests/golden/**` (the type-role move regenerated the golden HTML, proved by the reverse token map: mapping the new
golden back through the role table reproduces the old one byte for byte), `tests/unit/components/**` (the workspace-kit
sha256 pins, re-pinned by their own procedure), `e2e/budgets.ts` and `e2e/journeys/budgets.spec.ts` (the dead-end
finding; the one-hairline rule above is a review rule, no finding counts the rules between the h1 and the first row), and `scripts/lint-tokens.ts`.

#### Part 8c (18 Oct 2026, the orchestrator; the founder's three lines on the two tiles' space)

- **The founder**, shown the providers tile at his full window: "the space usage here is terrible. fix it"; then "you can
  use maybe their logo too"; then, shown the teams desk in "Who it is for": "the sapce usage here is also terrible, fix
  this too".
- **The providers tile — 8c, then 8d the same day.** The names were six title/display lines at the foot of a 494 px
  cell with about 130 px of air under the line (part 8b) — small type in a big box. Part 8c filled the box by SCALING
  the names to it (a width-and-height clamp on a size container, 44 px at 1440 and 50 px at the founder's window),
  and the founder: "logos and texts are fucking stacked. looking absurdly big. fix this as an UX UI expert". **Part 8d
  fills it by RHYTHM, which is the rule from now on:** the names stay at the house roles — `text-title`, and
  `@sm:text-display` once the tile's content box is 24 rem (the cell at 432 px) — the mark is `size-[1.2em]` (a little
  over the cap height), and the `<ul>` is `flex-1` in the tile's column as a grid of six `auto-rows-fr` rows, so the
  rows share the cell's free height evenly, each row's mark and name centred in its band. At 1440 × 900 the six rows
  share 336 px (56 a row for a 30 px line); at 1728 × 975, 60; in the 1000 × 540 pane, 37 for a 26 px line. The list
  runs from under the line to "and others" at every window, with no block of air and no oversized type. The size
  clamp, the size container and `providerNameSizePx` are gone (they lived for one hour); `@sm:text-display` is back.
  Captured: work/landing/part-8-bento/shots/8d-end-*.png (8c-end-*.png is the rejected scaled cut).
- **The marks.** Each provider's own mark before its name, vendored under `public/brand/providers/<key>.svg` and drawn as
  a CSS MASK on a `<span>` filled with the current ink (`inline-block size-[1.2em] shrink-0 bg-current mask-center
  mask-contain mask-no-repeat`, `mask-image: url(/brand/providers/<key>.svg)` inline; `aria-hidden`,
  `data-landing-provider-mark`): a silhouette in the tile's white whatever the source's colours, one family; not an
  `<img>`, not an inline `<svg>` — the budgets' image and `[role=img]` counts and the one-chart rule are untouched — and
  this origin's file, so no third-party request (rule 8; egress). Sources (18 Oct 2026): svgl.app (MIT) for OpenAI
  (`openai_dark.svg`), Microsoft Azure (`azure.svg`) and Amazon Web Services (`aws_dark.svg`, for Bedrock, an AWS
  service); simpleicons.org (CC0) for Anthropic, Google Cloud (for Vertex AI, a Google Cloud service) and ElevenLabs,
  which svgl lacks. The marks remain their owners'. Raw files: work/landing/part-8-bento/marks-sources/. The claims
  rule (the brief §0.2, ADR-0015) is carried by the line over the marks — "reserved capacity and minimums at these
  providers" — and the marks were the founder's call. The phone (`portrait`): two columns of mark + name at the callout
  role (a 1.2em mark; at 390 a column is 151 px, the longest row about 150), the tile about 232 px.
- **The teams desk** (components/landing/who-frames/teams.tsx). Its one block sat in the top-left quarter of a 24 rem
  floor. Now the panel is as tall as its content (the floor is gone), "Your transfers" is at the title role, the ticket's
  row at the display role with the units at the left edge and the price at the right (`ml-auto`), and the path runs
  ACROSS from `md`: `<Progress stagger across>` (how-frames/parts.tsx, a new optional prop — the four how screens never
  pass it, their markup unchanged) lays the three states as `md:grid md:grid-cols-3 md:gap-x-6`, each at the title role
  with a 2.5 dot, the last on its fill (`StateWord` gained an optional `className`). The desk is 1280 × 292 at 1440
  (952 × 276 in the pane), its width carrying the content; the "path" entrance now lights left to right. Captured:
  work/landing/part-8-bento/shots/8c-desk-*.png.
- **Tests.** hero-tiles.test.ts: the marks (six, in order, the class list, the inline mask URL, the file on disk), the
  rhythm (the list's classes, no inline size, no size container), the phone's callout columns.
  hero-scene.test.ts: the phone tile 232; the providers model noted as "what the tile needs at its floor". who-frames.test.ts:
  no floor, the display row, the across path (the one grid outside the block's single column). landing.spec.ts: the
  first-scroll test checks the six masks resolve to this origin and the names are never under the title role; the who test
  checks the desk's three states share a row left to right, the price at the right edge, no floor. (Unrun until the gate.)
- **Not done, on purpose.** Nothing else in the who section changed; the letter and the phone keep their part 3b shapes.

- **The sign-up phone's floor (the orchestrator, after the lanes).** The audit's one "example" left standing out: the
  people phone at 320 × 620 beside a words block of about 210 px at 1728 × 975 (2.9×). Its floor comes down from
  `min-h-[560px] md:min-h-[600px]` to `min-h-[520px] md:min-h-[540px]` (who-frames/people.tsx; the test pin follows): its
  content needs about 420 px, so nothing is cut, and the phone is still the section's tallest shape. The desk and the
  letter (2.5×) are left; the lockup (640 px) stays by the founder's own ask for the logo on top.

### Round 4 · landing part 10 records (18 Oct 2026; go-live phase 1 — the public site)

The founder: "prepare this website for 'prod' phase. We need to make it live." Four read-only audits (hosting and tiers, the
public surface, the sign-up and form dependencies, the build gate) and the round's ONE gate (work/gate/, the same day) fixed
the shape: **phase 1** is the public site on the real domain in the staging tier (`APP_ENV=staging`, every adapter `mock`) —
the only tier in which the code boots on a public address today, since production refuses a mock and the real mail,
key-store, identity, payment and domain-proof adapters are stubs until stages C–H. Every form stores its row; no mail
leaves; nobody is approved. **Phase 2** (accounts that complete) needs KMS (stage C), Postmark and mail DNS (stage D), an
approver seat path at T&E (new work) and domain proof or Sumsub. The plan: work/prod/PLAN.md; the founder's runbook:
docs/runbooks/go-live.md; the lane reports: work/prod/LANE-A.md, LANE-B.md, GATE-FIX.md.

- **Found and shared (lane A).** `lib/site/metadata.ts` (pure) and `lib/site/page-metadata.ts`: `metadataBase` from the
  app URL, title, description (`landing.hero.lede`), Open Graph and Twitter defaults, icons, hreflang `en`/`tr`/`x-default`
  and canonical per public page (query variants canonicalise to the bare path). **Indexing is one switch,
  `SITE_INDEXING=on`, off by default** (the exact string only): off, every page is `noindex` as before; on, the eleven
  public pages (`/`, `/method`, `/series`, `/series/<code>`, `/contact`, the four legal pages, `/login`, `/signup`) opt in
  and twenty-three always-noindex prefixes (built from `lib/routes.ts`) stay out whatever the switch says. The root layout
  says `noindex` always and the public pages opt in through `robotsFor(path)` — default-deny, because the area groups
  cannot take a layout (`tests/perimeter/area-gates.test.ts`) and the `(auth)` group holds token pages beside public ones.
  `app/robots.ts` and `app/sitemap.ts` (dotted paths, so the proxy's matcher passes them; the sitemap's series come from
  the stranger's reader and `lastModified` from data, never a clock). The brand icons from the logo package: `favicon.ico`
  (16 px only, as the package ships it), `icon.svg`, `apple-icon.png`; the Open Graph image `public/og/landing.png`
  (1200 × 630, the white Open lockup on the stage ground, generated by work/prod/og-image.ts). Tests:
  tests/unit/lib/{site-metadata,site-robots-sitemap,page-metadata}.test.ts.
- **The landing's own loading state.** `app/[locale]/page.tsx` → `app/[locale]/(landing)/page.tsx` with a `loading.tsx`
  that paints only the stage ground (`--landing-stage-0`, `aria-busy`): no white skeleton before the dark hero (the audit's
  rank 14). A move, not an addition: the page census stays 55 (ceiling 51 + 4). `app/global-error.tsx`: a client page in
  both languages with the mark and "Try again".
- **The footer for strangers.** components/app/shell.tsx draws `<SiteFooter>` after `<main>` for a reader with no session
  (`/method`, `/legal/*`, `/series/[id]` and any other signed-out Shell page); the Staging chip is hidden from strangers.
  Test: tests/unit/shell/shell-footer.test.ts.
- **Copy that read as dev** (EN + TR): `auth.forgot.sent` (no more "outbox"), `auth.login.lede` (not invitation-only),
  the sign-up lede ("We review every request."), the Turkish CTA register (`landing.requestAccess` and
  `nav.items.requestAccess` "Erişim talep edin"; `auth.signup.submit` stays "Erişim talep et", clicked by name in
  auth.spec). Two personal-account hints in Settings › Invoice details (GATE-FIX §5). All four to the Turkish native pass.
- **The pipeline (lane B).** `.github/workflows/deploy.yml`: `env:check --tier` before the build, `vercel deploy --prebuilt`
  to a deployment URL, `scripts/smoke.ts` against it (with the optional protection-bypass header), `vercel promote` only
  after, then the public-origin smoke; the staging environment is the phase-1 target. The runbook docs/runbooks/go-live.md:
  the decisions, the repository, Neon, the seven secrets, the Vercel project, DNS, the deploy's secrets, the bootstrap
  (`--tier staging`), the reference seed, the first deploy, the first operator, the smoke by hand, the first day, rollback,
  then phase 2. Every env NAME, never a value.
- **The gate** (work/gate/summary.txt): lints, env-check, migration-lint, typecheck, eslint, golden, contract replay green;
  db 2 failed (one stale job-kind tail assertion fixed; `core.two_step_recovery`'s regulator policy the founder's);
  e2e 1285 passed / 19 failed (the landing's step-four jump: the test focused an already-focused door — fixed in the test
  and hardened in `use-section-progress.ts` with a next-frame re-run; the theme tests compared a colour string that this
  Chromium serialises as `lab(…)` — now compared between elements; the Turkish CTA failures an artefact of a build older
  than the copy; S23 the payment-method sheet `set filled max 0` as S16/S18; five app journeys: one personal-account
  regression in the invoice hints fixed, four stale expectations); unit 4 failed (two allowlist rows with reasons, one
  probe rewritten around 0611's lifecycle trigger, the facts snapshot updated for thirteen sourced TM keys). The rerun of
  the failed files on a fresh build (work/prod/rerun-e2e.log): 191 passed, then settings.spec 26 passed after a second
  visible-only count; left red only by the founder's two lines (budgets EN TOTALS; invariants `reg_r`). The production
  checks on that build (work/prod/GATE-FIX.md, "Rerun and close"): every phase-1 item served as designed. **Pending the founder's line:** the TOTALS ceilings
  (controls 386 > 355, words 5904 > 4986 at EN 1440 — the four legal pages and the landing), the payment-method sheet's
  one filled button, the regulator and recovery rows, indexing, the canonical host, the legal pages' banner, the fees line.

- **The founder's answers (18 Oct 2026, after the gate).** The canonical host is `exchangeof.ai` (the apex; `www`
  redirects); **index at launch** (`SITE_INDEXING=on` in the phase-1 variables); the legal pages ship with the
  "Counsel is still reviewing" banner; the fees line keeps "Not final"; the page-budget TOTALS rise to measured + 5 %
  (controls 406, words 6202; chips 93 stands — e2e/budgets.ts, with the line); the regulator is blind to
  `core.two_step_recovery`. `tests/db/invariants.test.ts` `REGULATOR_BLIND` names it and the secret vault
  `ops.secret_envelope` (1302, ADR-0017 §3 decision 9 — the second table the gate's first failure had hidden) and asserts
  both stay without `reg_r`; ADR-0017 §2 records the decision. The runbook and work/prod/PLAN.md carry the answers.
  Still open: the "who we are" line and the company's name on the site.
- **Proven after the answers.** `tests/db/invariants.test.ts` with the two regulator-blind tables, the job-kind test, grants
  coverage and the secret-envelope suite: 100 passed. `budgets.spec` EN on a fresh production build, strict: 4 passed, the
  totals controls 386 ≤ 406, words 5906 ≤ 6202, chips 90 ≤ 93. The working tree committed onto `main` in nine commits by
  layer (database; domain and adapters; library; app and components; messages; tests; end-to-end; docs; tooling).
