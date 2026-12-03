# exchangeof-ai

The Exchange of AI application: register, desk, assignment market, index administration,
compliance, provider portal — Next.js 16 + React 19 + TypeScript strict, EN + TR, every
integration behind an adapter and mocked by default (`docs/connect-list.md` says what is live). The plan is `docs/design/panel/*` and the ADRs in `docs/adr/`. Read
`docs/adr/0003-panel-decisions.md` before changing anything that touches money, time,
lifecycle or the index barrier.

## Hard rules

Inherited from the website's `CLAUDE.md` §2 (rules 4/5/8/9/10 dropped — they describe a
static marketing site) and extended for an authenticated app.

1. **No number reaches the DOM except through `<Figure>` / `<FigureCell>` / `<Money>` /
   `<Rate>`**, formatted by `lib/fmt` (fmt-v0) with a unit and the column's precision.
   `<Figure>` still REQUIRES `methodHref`, and an observation still carries `quality`,
   `sourceKind`, `n` and `observedAt` in UTC as props; `assertObservation` still throws at
   render on a missing or malformed one, and a published price without `n` still throws.
   **Provenance is required data. Since 19 Sep 2026 it is no longer required ink.**
   `lint:copy` rejects a bare digit in JSX text and in `messages/**`.

   **Density (19 Sep 2026).** `density="quiet"` is the default and renders the value, its
   unit and an optional delta — nothing else. Quality, source kind, `n`, pairs,
   completeness, the UTC stamp, the methodology version and the method link render in a
   provenance popover opened on hover, focus or tap. **The trigger is the value itself (24 Sep
   2026):** a real `<button>` wrapping the number, whose accessible name is the number followed
   by the translated `common.figure.provenance`, and the panel stays in the accessibility tree
   whether or not it is drawn — a screen reader never loses the provenance a sighted reader has
   to ask for. **No glyph, dot or icon beside a number on screen.** The founder, 24 Sep 2026:
   "these gray dots … are looking bad and useless, The UI should NOT be complicated … we
   should not show every single info on a single screen which is making users to get exhausted
   by just looking." `<FigureCell>` draws the value alone; its per-row facts ride in `title`,
   its column's in the header popover. On a screen a `density="full"` row prints the quality
   as its WORD; the report alone keeps the glyph, and only on paper (`hidden print:inline` —
   `/r/<id>` is a web page too). `density="full"` draws the whole row inline and is allowed **once per detail
   page**, on the one figure that page is about, plus unconditionally on the report and the
   PDF, which are printed and cannot carry a popover. Why the row moved rather than
   shrank, and what was weighed against it: ADR-0005.

2. **Never invent a figure, date, percentage or count.** Corpus-sourced figures live in
   `content/facts.ts` with a source and a provenance tag; a fact without a source fails a
   unit test. If data is missing, render the em dash and leave it.
3. **Money is `Decimal` (`domain/decimal.ts`) or a decimal string — never a JavaScript
   number.** `lint:fmt` bans `toFixed`, `parseFloat`, `Number()` on money paths,
   `toLocaleString` and `Intl.*` outside `lib/fmt/`. Negatives are U+2212, never
   parentheses. TRY renders as `TRY 1,250,000.00`; USD as `$1,250,000.00` (ADR-06).
4. **`lib/clock.ts` is the only clock.** `new Date()` and `Date.now()` are banned by
   ESLint everywhere else. Business time comes from `clock()`. Since Round 3 (9 Oct 2026,
   ADR-0016) it is the REAL date unless `MOCK_CLOCK=1`: the demo clock is an opt-in dev tool,
   and only then does the database override move with `pnpm clock advance`. Tests and the
   end-to-end run pin `MOCK_CLOCK=1` themselves. A timestamp read at render time is a
   fabricated observation.
5. **Three enums, never the bare word "phase".** A provider is `integration_depth` ×
   `price_mode` × `market_form` (`domain/enums.ts`). `lint:enums` fails the build.
6. **Colour comes from the shadcn theme variables. Components installed from 21st.dev keep
   their own classes and are never restyled.** (Founder decision, 19 Sep 2026 — it is
   rule 6 here and the founder called it rule 4; the colour rule is meant either way.)

   `app/tokens.css` is deleted. The palette is shadcn's stock `neutral` base colour, light
   and dark, written in `app/globals.css` exactly as `shadcn init` writes it: `--background`,
   `--foreground`, `--card`, `--muted`, `--muted-foreground`, `--border`, `--primary`,
   `--destructive`, `--accent`, `--ring`, `--chart-1…5`, `--sidebar*`. There is no brand
   hue, no blue surface and **no alias for an old token name** — `--color-fg`, `--edge`,
   `--surf-hover` and the rest are gone, not renamed.

   **Three exceptions.** `--signal`: the amber that means `sourceKind === 'transacted'` and
   nothing else (rule 7, ADR-07). `--up` / `--down` / `--flat` (22 Sep 2026, ADR-0008):
   direction and nothing else, in every palette and the print block, exposed as `text-up` /
   `text-down` / `text-flat`. `components/ui/badge-delta.tsx` paints them — a recorded edit
   (`docs/ui-rules.md` §5) — and carries `data-delta`. And `--state-*` (accepted 24 Sep 2026,
   ADR-0010 §7): the FILL and INK of a state chip by its group — in progress, needs you, done,
   refused — painted only by `<StateChip>` through `STATE_PAINT`; everything else about a
   state is the stock grey. Plus the six provider identity hues (ADR-0010), which only ever
   colour a dot or a chart mark.

   **Never a coloured edge, never an underline** (founder, 23 and 24 Sep 2026). No hue on a
   border, rule, ring, outline or edge shadow of any container — colour lives inside the
   content (`tests/perimeter/no-coloured-edges.test.ts`, whose `CONTROL_EDGES` lists the only
   allowances). And **no line as a marker, anywhere** — the founder, 24 Sep 2026: "The underline
   on these provider boxes are banned. You are banned to use them in any place of design from
   now on." No text underline: a link is marked by weight and an arrow (`<InlineLink>`,
   `components/app/inline-link.tsx`), never by a line — except a link that fills a whole table
   cell, which is plainly the row's name and takes `<InlineLink arrow={false}>`. No rail, bar or border under, over or
   beside a selected card, tab, chip, nav item or row: where you are is the light
   location fill (`bg-accent-ui text-accent-ui-foreground`), a chosen value the solid `bg-primary`; hover is a neutral fill (`hover:bg-muted`). No
   one-sided rule of 2px or more as emphasis. A 1px hairline that divides two regions is
   structure and stays. `tests/perimeter/no-underlines.test.ts` fails the build on anything
   else; its `LINE_ALLOWANCES` names the one exception.

   **A pulled component is not adapted to us any more.** `scripts/debrand-ui.ts` — which
   rewrote every installed component's radius, accent and surface classes into the house
   palette after every `shadcn add` — is deleted. Markup, classes, spacing, radius, type
   sizes and motion stay as the author shipped them. The only edits allowed on install are
   real data in, strings to `messages/**`, links through `@/i18n/navigation`, and numbers
   through `<Figure>`.

   `lint:tokens` is correspondingly small: **no hex literal and no Tailwind palette hue
   class (`text-green-600` …) in `app/**` and `components/{app,charts,figure}`**, and
   nothing else. It does not read `components/ui/**`, because a gate that failed the build
   over a catalog component's `#fff` would force the restyling this rule forbids.
   Rationale: ADR-0006, widened by ADR-0008.

   **A component only keeps its look if the page lets it.** `@layer base` in
   `app/globals.css` styles bare elements — headings, paragraphs, the body's size and numeric
   variant, the focus ring's radius — and a bare element inside an installed component is still a bare element, so
   those rules were restyling every catalog component at render the way
   `scripts/debrand-ui.ts` used to restyle it on install. `.catalog` reverts the five that
   reach in, and it goes on the WRAPPER (`components/app/*`, `components/charts/*`), never
   on a file in `components/ui/**`. Rationale: ADR-0007.

   **Motion needs an escape, not permission.** Animate freely; the
   `prefers-reduced-motion` block at the end of `app/globals.css` collapses it, and
   `tests/perimeter/loading-states.test.ts` requires a skeleton's motion to be `.shimmer`
   rather than a bare Tailwind `animate-*` that inherited a default.

7. **Amber (`--signal`) is for `sourceKind='transacted'` only** — settled transfer
   prices, accepted prints, published series points. Corridor, list-equivalent, quotes,
   forecasts and estimates carry no colour at all — they are plain foreground text, which
   is what makes the amber mean something. This is a truth claim, not a style choice
   (ADR-07).

   **Direction (22 Sep 2026, ADR-0008).** `--up`/`--down`/`--flat` mean DIRECTION and
   nothing else — the sign of a delta. Never a state (`Badge` variants), never an action
   (`Button`), never provenance (amber). Flat is muted grey, not yellow, because yellow on a
   figure is a provenance claim. Colour is never the only carrier: every directional element
   carries `data-direction="up|down|flat"` and an arrow or a signed number. Semantics = sign
   of the movement. Test: if removing the colour would remove information a `Badge` or a
   word already carries, the colour was a state. The sign is `directionOf(diff, decimals)`
   (`lib/fmt/direction.ts`), taken at the precision the delta is printed at, so the arrow
   never contradicts the number.
8. **No third party reaches the browser; every vendor is reached from the server, through an adapter, on one path.**
   Zero third-party requests from the browser stays: fonts are self-hosted, CSP `connect-src 'self'`, no CDN, no
   analytics, no CAPTCHA, no embedded vendor page and no vendor script. Every server-side vendor call goes through an
   adapter behind `adapters/types.ts`: the mock (a DB-backed state machine with input-keyed outcomes) is the default in
   development and in every test, and `adapters/real/*` is chosen per adapter by `ADAPTER_<NAME>=mock|real`
   (`adapters/select.ts`; `MOCK_*=1` stays as a dev-only alias). A vendor's own page is reached only by a
   server-prepared top-level navigation (`/go/<purpose>`, a plain anchor, so `form-action` never applies) and answered
   by a signed webhook into `ops.webhook_event` (`/back/<purpose>` is only where the person lands again). The network is
   reached only through `adapters/shared/http.ts`, which holds the per-vendor host, method and path allowlist, the
   idempotency key, the timeouts and retries, and logs no body. `APP_ENV` is `dev`, `staging` or `production`
   (`lib/env/app-env.ts`), and the key-mode guard refuses a live key in staging and a test key in production. What is
   live is the CONNECT LIST (`docs/connect-list.md`), and nothing else. (Replaced 13 Oct 2026 by ADR-0017 §3; the
   Round 1 text read "Zero third-party network requests … Every integration is an adapter … mocked", which described a
   build in which no vendor was real.)
9. **Forbidden strings** — `scripts/copy-gate/deny.ts` (groups A–K, both locales, plus the
   TR seed set). `pnpm lint:copy` must stay green. Add an allowlist row WITH the corpus
   line or change the copy; never loosen a rule. Group G (operating claims) is allowed
   only in `messages/*/index.json` and `messages/*/desk.json` (ADR-19).
10. **Enum codes are never translated, and since 19 Sep 2026 `<StateChip>` leads with the
    gloss.** The chip renders the translated gloss as its visible text; the code travels in
    `title` and in `data-code`, and is what every export, API payload, CSV row and audit
    row carries — unchanged and still authoritative. Tickers, units, ISO codes, model
    slugs, methodology versions and CSV/JSON keys are still identical in both locales. What
    changed is which of the two the reader meets first, never whether the code is the
    record's own word. `<StateChip code gloss>` keeps both props; `density="full"` on the
    chip prints `code · gloss` for the report and the PDF.
11. **Every href goes through `@/i18n/navigation`** and every path through `lib/routes.ts`.
    `next/link` and `next/navigation`'s `redirect`/`usePathname`/`useRouter` are banned.
12. **File ownership.** A package edits only what `docs/ownership.json` gives it. Shared
    files (`lib/db/schema/index.ts`, `lib/nav/index.ts`, `lib/actions/registry.ts`,
    `.generated/messages/*`) are generated — `pnpm gen-barrels`, `pnpm merge-messages` —
    never edited. Migrations use the owner's number range.
13. **The index barrier is physical.** `index.*` is readable only by `app_index` /
    `app_regulator`; the Index root layout refuses and logs a session holding a staff
    role; a user may not be a member of both `te_staff` and `benchmark_admin` (ADR-09/10).
14. **T&E never holds credits, keys, funds or a provider account.** No `*key|secret|token*`
    column except `*_sha256` / `secret_name` (`lint:schema`). A pasted inference key is
    refused, its prefix logged, the value discarded; `lib/log.ts` redacts credential shapes
    from every log line.
15. **Stop every server you start.** Before reporting: `lsof -nP -iTCP -sTCP:LISTEN`.
    `pnpm ports` refuses to start on a port held by a process that is not this project's.
    `pnpm db:down` after `pnpm db:up`. Never kill what you did not start.
16. **Install from 21st.dev before hand-writing UI, and install it UNMODIFIED.** The
    components the founder chose are listed in `docs/ui-rules.md` §5, along with every
    named deviation from this rule and which of them are actually on disk. Markup, classes,
    spacing, radius, type sizes and motion stay as shipped (rule 6). The only edits are
    real data in, strings to `messages/**` in both locales, links through
    `@/i18n/navigation`, and numbers through `<Figure>`. If a component cannot be used
    without breaking a gate, stop and say which gate and why — never silently hand-roll an
    equivalent. Never 21st AI generation.

## The house checklist (for anything that renders)

- [ ] colour comes from the shadcn theme variables; a component from the catalog keeps its own
- [ ] radius comes from `--radius` through five tiers and nothing else (`docs/ui-rules.md` §11): inline `rounded-sm` (6) ·
      item `rounded-md` (8: rail item, tab, row hover, note) · control `rounded-lg` (10: Button, Input, every CTA) ·
      container `rounded-xl` (14: Card, auth card) · capsule `rounded-full` (StateChip/Badge, the bottom bar's current
      capsule, an identity dot — only these); shadows from `shadow-*`
- [ ] a container is a shadcn `Card`, a table a shadcn `Table`, the rail a shadcn `Sidebar`;
      `components/app/*` are thin wrappers over those and never hand-rolled markup
- [ ] every row, card and tile that is clickable has a hover state; the current tab, chip, card
      or nav item is a fill (the light location fill `bg-accent-ui`; a chosen value — toggle, radio, pressed
      filter chip — is the solid `bg-primary`) — never a line under, over or beside it
- [ ] type is Geist Sans (`font-sans`) / Geist Mono (`font-mono`), self-hosted, in seven named roles and no other size:
      `text-caption` 12 · `text-footnote` 13 · `text-body` 14 · `text-callout` 15 · `text-headline` 17 · `text-title` 20 ·
      `text-display` 24 (page title 20, section title 15, KPI 24, labels 13 muted sentence case, nothing above 30px in house code; installed catalog components keep their own sizes, so the landing hero's h1 is hero-05's);
      screen code never writes `text-[Npx]`, `text-xs`, `text-sm`, `text-base`… (house-style rule 9; report and print exempt),
      and a `leading-*` beside a role is deleted (overrides only in landing and `/method`, on the role: `text-callout/6`, the landing's words on the editorial scale (`landing-t-*`, docs/ui-rules.md §5 part 9));
      a new role goes in three places — `app/globals.css` `@theme`, `TYPE_ROLES` in `lib/cn-roles.ts` (then
      `tsx scripts/gen-cn-tables.ts`) and `scripts/codemods/type-roles.ts` — and `tests/unit/lib/cn.test.ts` holds them
      together; the bare `cn` the catalog imports is aliased to `lib/cn.ts`; no uppercase tracking except `<kbd>`
- [ ] every number wrapped in `<Figure>` / `<FigureCell>`; every enum in `<StateChip>`
- [ ] figures are `density="quiet"` unless the page is about that one number; provenance is
      reachable by keyboard and named, never inline furniture and never a glyph — the number is
      the control
- [ ] no underline and no marker line anywhere; a link in a sentence is `<InlineLink>` (weight +
      arrow); a zero count is not drawn
- [ ] an action that destroys goes through `<ConfirmSubmit>`; its confirming submit is the stock
      `default` Button — house code never renders the stock `destructive` variant (debt #41,
      24 Sep 2026)
- [ ] motion has a reduced-motion escape
- [ ] both locales render identical number strings
- [ ] no page intro: a `lede` only from the allowlist in tests/perimeter/quiet-pass.test.ts (`/`, `/method`, `/series`,
      or one instruction of ≤ 15 words); a region with nothing in it is not drawn
- [ ] a chart draws only with ≥ 6 observations that vary (`chartable()`, lib/ui/observations.ts; AM-W1-2)
- [ ] codes are words: snake_case, UUIDs and hashes go in a <Fold> (components/app/fold.tsx, native <details>), an export
      or the audit log; no uppercase outside <kbd>, and monospace only for copy-verbatim strings (hashes, ids,
      tickers), <kbd> and the printed report — number cells are sans tabular figures (AM-W1-1)
- [ ] a refusal is one sentence plus a Details fold (<Refusal>)
- [ ] a customer sees one menu (lib/nav/customer.ts, ≤ 5, no headings, no breadcrumb); a detail page gets the back link
- [ ] the phone bottom bar is drawn only on a page owned by one of the seat's menu entries (≤ 5, exactly one lit);
      Settings, the account pages and any page outside the seat's menu draw no bar and the header's back link is the way
      back (D1, Round 4)
- [ ] the shell header (back link, bell, Search) is outside `<main>`: chrome and the page's well are siblings in the
      shell's column, never nested; a page is budgeted inside `<main>` only
- [ ] every Home, bell and Market row action comes from lib/queries/work-actions.ts; the bell count is Home's count
- [ ] a permission is asked through can()/permits() (grant-aware), never hasPermission(x.role, …)
- [ ] no officer or role word on a page a personal or one-person account can open; "you" or names instead
- [ ] a staff page has its read rule in lib/auth/page-read.ts, a staff query its verb in lib/queries/staff-reads.ts
- [ ] nothing switches seats: no demo switch; walkthroughs, journeys and shots sign in as the seat
- [ ] the experience (Personal · Just me · Team · Departments) is derived by `experienceOf` (lib/ui/audience.ts), never
      stored and never asked at sign-up; a department is a label and a filter, never a permission; Prices is in every menu
- [ ] no paperwork (founder, 9 Oct 2026, ADR-0016): Sell is one screen, Buy is one sheet, the consent letter goes out by
      itself, and after delivery nobody signs; a new step that asks a customer to sign or confirm, or that waits for a
      person at T&E a job could replace, needs a founder line first
- [ ] no customer-facing answer reveals that another company or person is a customer; a video check starts after a consent tick
- [ ] a passkey with user verification counts as two-step on its own (founder Q4, ADR-0017 §2): signing in with one has no /mfa step,
      and only a seat with two-step on adds one, after "Confirm it's you" (`lib/auth/passkey-policy.ts`); a seat without
      two-step is refused `passkey_needs_two_step`
- [ ] a covering standing carve-out stands as consent (migration 0609, ADR-0017 §2): a slice inside a provider's signed and applied
      carve-out is consented in the same transaction and the provider gets a notice, not a request; a carve-out with no cap, in another
      currency or past its cap does not cover, and that slice is asked per transaction as before
- [ ] a commitment term reads "Not entered yet" until it is entered or marked "the Order Form doesn't say" (F5, ADR-0014);
      only the two sell terms (`SELL_TERMS`: the committed rate and the model lock) gate a sale, and the terms check reads
      only those two (0209); a sale never waits for the second-person check or for the Order Form (founder, 9 Oct 2026,
      ADR-0014 amendment), while a colleague's verification and the accounting review still wait for every term (0206)
- [ ] a file upload is an authenticated route handler, never a server action (BUILD-SPEC-W3-7 V4; SECURITY-R2 SEC2-021)
- [ ] a Seller, Buyer or Trader seat (`signing_officer`, `buyer_officer`, `trader`) is appointed by an owner (ADR-0003 #9,
      SECURITY-R2 SEC2-002, 0107); the slugs never reach a screen, and a customer reads "Seller", "Buyer", "Trader" and
      never the old word (`tests/unit/messages/no-officer-words.test.ts`)
- [ ] a retired page answers 308 through `RETIRED` (lib/routes.ts), a download included, and its key goes in the same
      commit as its row — `e2e/routes.ts` throws on a key whose old path lands on a page that admits other seats
- [ ] a staff landing is a T1 list: a row is a link, or carries one link-button that opens its record at that step — never a form
- [ ] a two-person approval shows Was / Now and one "Approve and apply"; the requester sees who can approve, never a button
- [ ] the desk never reads a halt reason, a screening result or a case file; officers see compliance counts, not names
- [ ] "Halt…" is in the header for every halt.* holder and offers only the scopes that seat holds
- [ ] a page stays inside its template's budget (`e2e/budgets.ts`), and `pnpm test:e2e` measures it as the seat that
      acts; a new page or sheet gets a row first (page census 55: 51 + 4 named additions, BUILD-SPEC-W3-7 V25; the ceiling is 51 since the founder's line of 11 Oct 2026, which added the four legal pages)
- [ ] a vendor call happens outside a transaction, after an intent row, with an idempotency key (`market.processor_operation`
      for money, the outbox for mail; the call goes through `adapters/shared/http.ts` and nowhere else; ADR-0017 §3)
- [ ] a vendor page is reached by navigation, never embedded: `/go/<purpose>` is a plain anchor to a server-prepared
      top-level navigation, `/back/<purpose>` is where the person lands, and the verdict arrives as a signed webhook (rule 8)
- [ ] a banned word is added to `tests/unit/messages/plain-words.ts`, never allowed without one of its five reasons
      (`plain-words-allow.ts`); a legal key is listed once, in `tests/unit/messages/legal-keys.ts`

After `shadcn add` or `21st add`, run NOTHING. `scripts/debrand-ui.ts` is deleted (19 Sep
2026): repainting every installed component into a house palette is exactly what rule 6 now
forbids. `pnpm lint:tokens` checks `app/**` and `components/{app,charts,figure}` for hex
literals and Tailwind palette hue classes, and does not read `components/ui/**` at all.

## Commands

`pnpm dev` · `pnpm build` · `pnpm check` (every gate) · `pnpm lint:copy` · `pnpm lint:fmt`
· `pnpm lint:enums` · `pnpm lint:tokens` · `pnpm lint:density` · `pnpm lint:schema` · `pnpm test` · `pnpm test:db`
· `pnpm test:golden` (runs twice, second under `LC_ALL=tr_TR.UTF-8`) · `pnpm test:contract` (every vendor's recorded fixtures replayed through the one network path; `CONTRACT_LIVE=1` reads the sandbox instead; `tests/contract/README.md`) · `pnpm test:e2e` ·
`pnpm db:up|down|migrate|seed` · `pnpm db:reset` (truncate → migrate → seed, needs `CONFIRM_DB_RESET=1`; never drops the volume; `--e2e` aims it at `exchangeof_ai_e2e`) · `pnpm db:e2e:create` · `pnpm db:nuke` (drops the volume) · `pnpm clock set|advance|reset` (the demo clock, `MOCK_CLOCK=1` only) · `pnpm jobs run <kind|due|all>`
· `pnpm env:check [--tier dev|staging|production]` (which environment-variable NAMES are present or missing for the tier — names only, never a value; `.env.example` lists them all, ADR-0017 §3) · `pnpm fx backfill --from <YYYY-MM-DD> [--to <date>]` (files the rates of record from TCMB with the ECB cross-check; refuses the mock adapter) · `pnpm exec tsx scripts/db-bootstrap.ts --tier staging|production [--dry-run]` (a hosted database's one-time bootstrap: extensions, roles, `app.env`, migrate; there is no `db:bootstrap` script in package.json) · `pnpm walkthrough [--repark]` (the demo procedure is `docs/delivery.md`) · `pnpm te commitment load <yaml>` · `pnpm te org create` · `pnpm ports` · `pnpm sweep` (the founder-stop screenshots and the budget
report, against a server the operator started and stops; it refuses to run beside an e2e run)

## Working with agents

Agent model routing (founder, 9 Oct 2026): route by level and always pass the model explicitly — Sonnet for easy,
well-specified work, Opus when Sonnet cannot (or the task is plainly beyond it), Fable only when Opus cannot; a lane that
cannot finish says exactly what, and the task is re-issued one level up. The full e2e, accessibility, database and golden
checks run once at the end of a round; lanes run targeted tests. Details: ADR-0016 §13 and the founder's agent memory
`agent-model-routing`.

## Repository map

`docs/ownership.json` is the authority. In one line: `app/[locale]/<area>` pages ·
`components/{ui,figure,app,charts}` · `lib/{fmt,clock,log,ids,routes,auth,db,env,actions,queries,report,jobs,nav,mail,webhooks,payments,identity,invoicing,crypto,uploads,vendor-nav}`
· `domain/*` (pure TS, decimal.js, no I/O) · `adapters/{types,index,select,errors,shared,real,mock,csv,fixtures}` ·
`app/api/{webhooks,uploads,jobs,mail,health}` · `db/{roles.sql,migrations,seed}` · `messages/{en,tr}/<area>.json` · `scripts/*` gates ·
`tests/{unit,db,actions,perimeter,contract,golden}` · `e2e/{journeys,staging}`.
