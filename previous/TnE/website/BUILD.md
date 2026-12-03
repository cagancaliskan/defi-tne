# exchangeof.ai — BUILD

**A build specification for Claude Code. Read this file completely before writing anything.**

You are building the public website for **Exchange of AI**, a pre-incorporation project operated from Istanbul by two people. The company measures committed AI compute capacity — what a company contracted, when it expires, and how much will go unused.

This is not a normal marketing site and the usual instincts are wrong for it. Read §1 before you touch a file.

---

## 0 · How to use this file

1. Read §1 (non-negotiables) and §2 (write `CLAUDE.md`) first. Do both before any other work.
2. Build in the phases in §16, in order. Each phase has acceptance criteria. Do not start a phase until the previous one passes.
3. **Copy in §9 is verbatim.** Do not rewrite it, improve it, shorten it, or make it punchier. It has been through a legal review that a build agent cannot reproduce.
4. **Never invent a number.** Not a price, not a percentage, not a count, not a date. Placeholders in this file are designed to fail the build until a human fills them with a real observation. Leave them failing.
5. If you believe something in this file is wrong, say so and stop. Do not route around it.

**Prerequisites the human must supply before Phase 3:**

| Token | What | Status |
|---|---|---|
| `FOUNDER_2` | Second founder's name as it should appear in print | needed |
| `CONTACT_NAME` | Named security/data contact — recommended: Çağan Çalışkan | confirm diacritics |
| `CONTACT_EMAIL` | Real alias, recommended `cagan@exchangeof.ai` | needs creating |
| `data/h100-posted-*.json` | The dispersion capture (§8) | human-collected, ~2 h |

---

## 1 · Non-negotiables

These come from a strategy corpus of ~180,000 words. Each has a specific reason and several are legal rather than stylistic.

### 1.1 Voice

Precise, unhyped, numerate. State the number and the method. The register to aim at is a benchmark administrator's: **Platts, the Baltic Exchange, ICE Benchmark Administration, LBMA, LME.** A benchmark administrator never looks fun.

The governing brief for every visual and verbal decision is one line: **look older and more established than you are.**

### 1.2 Forbidden strings — legal, not stylistic

Never, on any surface, including alt text, meta descriptions, commit messages and OG images:

```
lock in today's price · your credits appreciate · returns · yield · ROI
investment · asset class · portfolio · position value
we buy credits · we resell credits · save 30% (or any savings percentage, ever)
your auditor will require this · guaranteed savings
prices will rise · get ahead of the increase
revolutionise · democratise · seamless · cutting-edge · game-changing
```

The reason, once: there is a four-part US test for whether something is a security, and the fourth part asks whether the buyer's profit comes from *our* efforts. The moment marketing says a buyer makes money because of something this company does, it has written the government's case in its own words on its own website. That is how *Munchee* was decided — the structure was arguably fine and the copy convicted them.

### 1.3 Claims about what the company operates

Permitted: **"we are building"**, **"we have measured"**.
Forbidden: **"we operate"**, **"we clear"**, **"we publish an index"**, **"our members"**, **"our exchange"**.

There is no index. There is no venue. There are no members. The site must look like there aren't.

Also: **`exchange` never appears as a common noun.** It appears only inside the brand name *Exchange of AI*.

### 1.4 Numbers

Every figure rendered anywhere carries three things, always:

1. **Its unit** — `$/GPU-hr`, never a bare number
2. **Its timestamp and timezone** — `12 Sep 2026 09:00 UTC`
3. **Its sample count** — `n = 11`

The third is an IOSCO Principle 7 requirement and almost nobody does it. It is the strongest trust signal available to this project and it is free. Enforced by the type system in §7, not by memory.

`font-variant-numeric: tabular-nums` is global on `body`. Decimal places are constant within a column: `$2.19` and `$11.06`, never `$2.190` beside `$11.1`.

### 1.5 The three forbidden aesthetics

| # | Look | Why it is fatal here |
|---|---|---|
| 1 | **AI startup** — purple-to-blue gradients, glowing orbs, neural-net motifs, Inter, floating 3D shapes | You become one of thousands of 2026 companies and the claim to be a price reference dies in the first second |
| 2 | **Crypto exchange** — neon on near-black, candles, aggressive motion | **Especially dangerous.** The entire strategic position is differentiation from a grey market that looks exactly like this |
| 3 | **Generic B2B SaaS** — rounded cards, pastel illustration, three-column feature grid, soft gradient CTA | Harmless and completely forgettable, which for a company whose asset is *being remembered as the reference* is its own failure |

And specific to this site, all absent: customer logo strip · testimonials · "trusted by" · pricing page · live chat · cookie banner · fake counters · any savings percentage.

### 1.6 Scope discipline

The site is **six routes and no more**: `/`, `/method`, `/security`, `/legal`, `/notes`, `/notes/[slug]`. Do not add an about page, a team page, a careers page, a blog CTA, a newsletter signup, or a pricing page. If you think one is missing, you have misread §3 of the plan: the page is a credential read by one skeptical person after an email, not a funnel.

---

## 2 · Step 0 — write `CLAUDE.md` at repo root

Before anything else, create `CLAUDE.md` with exactly this content. It is what keeps future sessions inside the rules.

```markdown
# exchangeof.ai

Public site for Exchange of AI. Static Next.js. Read BUILD.md before changing anything.

## Hard rules

1. No number reaches the DOM except through `<Figure>`. No exceptions, including in MDX.
2. Never invent a figure, date, percentage or count. If data is missing, the build fails. Leave it failing.
3. Forbidden strings: see BUILD.md §1.2. `pnpm lint:copy` enforces them and must stay green.
4. Never write "we operate", "we clear", "we publish an index", "our members". There is no index and no venue.
5. `exchange` is never a common noun. Only the brand name.
6. Colour comes only from the five tokens in `app/tokens.css`. No hex literals in components.
7. Amber (`--signal`) is for transacted figures only. Posted rates are `--accent`. This is a truth claim, not a style choice.
8. Zero third-party network requests. No CDN, no Google Fonts, no analytics beacon, no CAPTCHA.
9. Every route renders correctly with JavaScript disabled. Animate away from the final frame, never toward it.
10. Motion budget: two events, six seconds, page-wide. A third animation must replace one.

## Freeze

After the site ships, the only directories that may change are `data/` and `content/notes/`
until 23 October 2026. Everything else is frozen. This is a schedule constraint, not a
quality one — see BUILD.md §16.

## Commands

pnpm dev · pnpm build · pnpm lint:copy · pnpm lint:data · pnpm test:e2e · pnpm check (all)
```

---

## 3 · Stack

| Layer | Choice | Notes |
|---|---|---|
| Framework | **Next.js 16.3.3+** App Router | 16.3.3 was a security release (25 Aug 2026). Do not pin below it |
| Runtime | React 19.2, React Compiler on | Write plain components. Do not hand-memoize |
| Bundler | Turbopack (default in 16) | |
| Rendering | **Static, every route** | `export const dynamic = 'force-static'`. No middleware on content routes. Do not use PPR or Cache Components — this site needs neither and they cost portability |
| Language | TypeScript, `strict: true` | |
| Styling | **Tailwind v4**, CSS-first `@theme` | Tokens in one file, the only colour source |
| Components | **shadcn/ui — seven only** | `button` `input` `table` `dialog` `tooltip` `separator` `toggle-group`. **Do not install `card`.** If it is not in the repo, nobody reaches for it at 1 a.m. |
| Content | MDX + zod-typed frontmatter | |
| Fonts | `next/font/local`, self-hosted | §5 |
| Package manager | pnpm | |
| Deploy | Vercel or Cloudflare Pages | Must remain servable as pure static output |

```bash
pnpm create next-app@latest exchangeof-ai --typescript --app --tailwind --eslint --use-pnpm
```

---

## 4 · Design tokens — verbatim

`app/tokens.css`. These values are settled and approved. Do not adjust them, do not "improve contrast", do not add a sixth colour.

```css
@theme {
  /* light is the base */
  --color-bg:       #fdfdfc;
  --color-panel:    #f6f6f4;
  --color-sunk:     #f0f0ed;
  --color-fg:       #16202a;
  --color-mut:      #5a6874;
  --color-faint:    #8593a0;
  --color-line:     #e2e6ea;
  --color-hair:     #eceff2;

  --color-accent:   #1B4D6B;  /* structure: headings, rules, links, POSTED figures */
  --color-signal:   #8A5A00;  /* TRANSACTED figures only. nothing else, ever */
  --color-critical: #9E1B2A;  /* errors, delivery failures, breaches. never decoration */
  --color-ok:       #1F5F44;  /* verified, settled, delivered */
  --color-ghost:    #c3cbd2;  /* empty, unfilled, not yet measured */
}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    --color-bg:#0f1519; --color-panel:#151d23; --color-sunk:#121a1f;
    --color-fg:#e8edf1; --color-mut:#8fa0ad; --color-faint:#6d7d8a;
    --color-line:#232e36; --color-hair:#1b242b;
    --color-accent:#6FB3D6; --color-signal:#E3A93C;
    --color-critical:#E8737F; --color-ok:#6BC49B; --color-ghost:#39454e;
  }
}
:root[data-theme="dark"] {
  --color-bg:#0f1519; --color-panel:#151d23; --color-sunk:#121a1f;
  --color-fg:#e8edf1; --color-mut:#8fa0ad; --color-faint:#6d7d8a;
  --color-line:#232e36; --color-hair:#1b242b;
  --color-accent:#6FB3D6; --color-signal:#E3A93C;
  --color-critical:#E8737F; --color-ok:#6BC49B; --color-ghost:#39454e;
}
```

Three theme states, not two: an explicit choice stamps `data-theme`; the default system setting stamps nothing and is separated only by `prefers-color-scheme`. **Never define a colour only inside a media query or a `[data-theme]` block** — that is how a page ends up rendering one theme's text on the other theme's ground.

Neutrals are cool, never pure grey. A slight blue bias reads as chosen; `#808080` reads as unconsidered.

Border radius is `2px` everywhere. No shadows. No blur. No `backdrop-filter` except the nav's existing subtle one, which may also be dropped.

---

## 5 · Typography

| Role | Face | Where |
|---|---|---|
| Display | **Newsreader** 400/500 | `h1`, ledes, the ask headline |
| Body | **IBM Plex Sans** 400/500 | paragraphs, step descriptions |
| Data | **IBM Plex Mono** 400/500 | every figure, every label, form rows, nav, section headings |

Self-host all three. Zero third-party requests is a hard rule (§1) — this project sells careful data handling and cannot ship a page that transmits every visitor's IP to a font CDN.

```bash
pnpm add @ibm/plex   # Plex Sans + Mono variable woff2
# Newsreader: download variable woff2 from Fontsource, place in public/fonts/
```

Use `next/font/local`, latin subset, `display: 'swap'`, and **matched fallback metrics** (`adjustFontFallback` or explicit `size-adjust` / `ascent-override`) so CLS lands at exactly 0.000. CLS zero is a gate in §16, and it is the tell that the type was set by someone who cared.

Section headings are **not** styled as headings. They are uppercase IBM Plex Mono, 12–13px, `letter-spacing: .13em`, muted colour. They read as labels on a corporate document, not as titles. This single detail does more work than anything else in the design.

Running text near 65 characters. `text-wrap: balance` on `h1`. Uppercase labels get letter-spacing; nothing else does.

---

## 6 · File tree

```
exchangeof-ai/
├─ CLAUDE.md                       ← §2, written first
├─ BUILD.md                        ← this file
├─ app/
│  ├─ layout.tsx                   root: fonts, theme script, footer, metadata base
│  ├─ tokens.css                   §4, verbatim
│  ├─ globals.css                  base type, print stylesheet
│  ├─ page.tsx                     /
│  ├─ method/page.tsx
│  ├─ security/page.tsx
│  ├─ legal/page.tsx
│  ├─ notes/page.tsx
│  ├─ notes/[slug]/page.tsx
│  ├─ og/[...slug]/route.tsx       build-time OG images
│  ├─ rss.xml/route.ts
│  ├─ sitemap.ts
│  ├─ robots.ts
│  └─ not-found.tsx
├─ components/
│  ├─ figure.tsx                   ← §7. THE critical file
│  ├─ provenance-chip.tsx
│  ├─ dispersion-plot.tsx          ASCII scatter + visually-hidden data table
│  ├─ blank-form.tsx               the hero's four lines
│  ├─ theme-switch.tsx             [LIGHT|DARK], toggle-group
│  ├─ ask-form.tsx
│  ├─ nav.tsx
│  └─ site-footer.tsx
├─ content/notes/
│  └─ h100-posted-rates-2026-09.mdx
├─ data/
│  ├─ schema.ts                    zod
│  ├─ h100-posted-2026-09.json     ← human-collected. immutable once published
│  ├─ measured.json                the empty amber slot. ships with n: 0
│  └─ evidence/2026-09-12/*.png    screenshots, one per provider
├─ scripts/
│  ├─ lint-copy.ts                 §11
│  └─ lint-data.ts                 validates data/ against schema.ts
├─ e2e/                            playwright: no-js, themes, 320px, print
├─ public/
│  ├─ fonts/*.woff2
│  ├─ favicon.ico  icon-512.png  apple-touch-icon.png
│  └─ .well-known/security.txt
└─ next.config.ts                  headers: CSP etc.
```

---

## 7 · The Figure contract — the most important file in the repo

`components/figure.tsx`. Everything else is ordinary web work; this is the part that makes the site institutional.

```ts
export type SourceKind = 'posted' | 'transacted' | 'derived' | 'estimate'
export type Provenance = 'VERIFIED' | 'SECONDARY' | 'ESTIMATE'
// NOTE: 'UNVERIFIED' is deliberately absent from Provenance.
// It is not expressible, therefore it is not shippable. This is the point.

export type Observation = {
  value:        number | null      // null renders the honest em-dash
  unit:         '$/GPU-hr' | '$/M dTok' | 'USD' | '×'
  decimals:     number             // constant within a column
  observedAt:   string             // ISO 8601, always Z. NEVER new Date()
  n:            number             // sample count. IOSCO P7
  sourceKind:   SourceKind
  method:       `/method#${string}`
  provenance:   Provenance
  attribution?: string             // REQUIRED when provenance === 'SECONDARY'
}
```

Rules the component enforces, at build time, by throwing:

1. `observedAt` must parse as ISO 8601 with a `Z`. A value derived from `Date.now()` or `new Date()` at render time is a fabricated observation and must be impossible. Add an ESLint rule banning `new Date()` inside `app/` and `components/`.
2. `provenance === 'SECONDARY'` without `attribution` throws.
3. `method` must resolve to an existing anchor on `/method`. Validate against the built page in `lint:data`.
4. `n === 0` forces `value: null` and the ghost treatment. **A figure with no observations behind it cannot display a number.**

### The colour rule, and why it matters more than it looks

```
sourceKind === 'transacted'  →  --signal   (amber)
everything else              →  --accent   (blue)
value === null               →  --ghost
```

Amber is the colour of an old terminal display and it belongs to this market's language. Reserving it for transacted figures turns it into a promise the design system keeps: **amber means we saw the transaction.**

Today there are no transactions, so **the amber slot on the homepage renders empty, and that is correct.** Do not fill it. Do not add a placeholder value "for the design". The empty slot is the most honest element on the site and it is the visual form of a rule that governs a future federal filing.

### Rendering

```
$2.19 – $11.06 /GPU-hr
posted · n = 11 · 12 Sep 2026 09:00 UTC · method ↗
```

Value in Plex Mono at display size. Chip beneath in Plex Mono 11px, muted, with `sourceKind` uppercase and letter-spaced. The method link is real and goes to the anchor.

---

## 8 · Data

`data/schema.ts` — zod mirror of the `Observation` type plus the capture record:

```ts
export const Capture = z.object({
  dataset:     z.string(),                       // 'h100-posted'
  capturedAt:  z.string().datetime({ offset:false }),  // must end in Z
  instrument:  z.string(),                       // 'H100 80GB SXM, on-demand list rate'
  excludes:    z.array(z.string()),              // storage, egress, support, spot, commitment
  rows: z.array(z.object({
    provider:   z.string(),
    sku:        z.string(),
    url:        z.string().url(),
    evidence:   z.string(),                      // path under data/evidence/
    listed:     z.number().nullable(),           // null iff quoteOnly
    perNode:    z.boolean(),
    divisor:    z.number().default(1),           // 8 for p5.48xlarge
    region:     z.string(),
    currency:   z.literal('USD'),
    stratum:    z.enum(['hyperscaler','neocloud','marketplace']),
    quoteOnly:  z.boolean().default(false),
  })).min(1),
})
```

**The range is computed, never typed.** `n` = rows where `quoteOnly === false` and `stratum !== 'marketplace'`. Marks plotted = `n`. It must be impossible for the chart to disagree with the label, because in the prototype it did.

`data/measured.json` ships as `{ "value": null, "n": 0 }`. It stays that way until a real brokered transaction exists.

**Ship with `data/h100-posted-2026-09.json` absent.** The build must fail with a clear message: `no capture found for dataset h100-posted — run the capture protocol in BUILD.md §8 before shipping`. Do not scaffold it with example numbers. Do not "temporarily" fill it. The failing build is the feature.

### Capture protocol — for the human, ~2 hours

Panel, two strata, declared on `/method`:

- **Hyperscaler** — AWS, Azure, GCP, OCI. Node-priced; record the divisor as its own field.
- **Neocloud** — CoreWeave, Lambda, Nebius, Crusoe, Together, RunPod, DataCrunch, Hyperstack, Voltage Park.
- **Marketplace** — Vast.ai and similar. Counted, reported, **excluded from the range.** A marketplace floor is not a rate, and this is precisely where an index gets attacked.

Per provider record: name · exact pricing-page URL · screenshot to `data/evidence/<date>/` · listed price as printed · SKU · per-GPU or per-node · divisor · region · UTC timestamp · `quoteOnly: true` for anyone who does not post a rate.

Providers who refuse to publish are **counted in the panel and reported as such.** That is not a gap in the data — it is the finding closest to the thesis.

Recapture monthly, same protocol, same day of month, as a new immutable file. Three captures is a time series nobody else has published with a stated method.

---

## 9 · Copy — verbatim

Everything in this section ships exactly as written. Where a page is given as an outline rather than final text, write in the §1.1 voice, invent no facts, and run `lint:copy`.

### 9.1 Nav

Wordmark left (open mark SVG + `exchangeof.ai`, the `.ai` in muted). Right: `Method` · `Notes`, then the `[LIGHT|DARK]` switch. `/security` and `/legal` live in the footer, which is where institutions put them.

Never place the solid and open logo marks on the same surface. One page carries one of them. The site uses **open**.

### 9.2 Home — `/`

**Kicker** (mono, uppercase, letter-spaced):
> Committed AI capacity

**H1** (Newsreader, max 19ch, `text-wrap: balance`):
> Four numbers your finance team does not have.

**The four lines** — a panel, four rows, mono. Not real inputs; a cursor tries each and gives up (§10):

```
1   Committed AI spend, all providers                 $ ______
2   Expiry date of the nearest tranche                  ______
3   Projected consumption against it                  $ ______
4   Projected stranded value, and the date it dies    $ ______ / ______
```

**Verdict** (below the panel, Plex Sans, present in the server-rendered HTML):
> **Almost nobody can fill this in.** It is not a competence problem. The amount sits in a signed order form, the expiry sits in a reservation console, and the billing export carries neither.

---

**§2 label:** `Posted rates for identical hardware`

Dispersion plot (§10), then the provenance line, generated from the dataset — never typed:
> H100 80GB SXM · on-demand list rate · `n` providers · captured `<date>` UTC · [method](/method#h100-posted)

Then, verbatim:
> Posted rates are published. Several sites publish them, they are administered by the sellers, and they disagree with each other. What is not published anywhere is what companies actually pay under committed contracts — and that is the price a CFO has to defend to a board, the price that turns a committed rate above market into a provision question, and the price a futures contract would have to settle against.

⚠ **The old line "Nobody publishes this one" must not appear.** It is false — several sites publish posted-rate comparisons with dated methods — and it is false inside the one subject this project claims authority over.

---

**§3 label:** `Why the four lines stay blank`

Three facts, numbered `01 02 03`, no cards, no icons:

> **01** — Commitment terms are not exposed through an API by AWS, Azure, Google Cloud or OpenAI. The amount, the expiry, the rollover treatment and the true-up rights sit in a signed order form and a reservation console.
>
> **02** — Reserved capacity bills whether it is called or not. Amazon Bedrock Provisioned Throughput charges by the hour for the term you bought, used or idle, so consumption against a commitment is not something the invoice tells you.
>
> **03** — Waste has no line item. It arrives in the billing export as spend, and there is no row for capacity that expired unused.

⚠ These replace the prototype's facts 01 and 02, which were universal negatives ("no provider…", "every provider…") sourced to an uncited vendor claim. A universal negative is refuted by one counterexample, and the reader most likely to find it is a provider's account team. Named and specific beats sweeping, always.

---

**§4 label:** `What we do`

Lede (Newsreader):
> We build the price of compute.

Three steps, `dt` in mono uppercase accent, `dd` muted:

> **Register** — Read-only across a company's AI spend. Produces the four numbers above, in writing, with the method attached.
>
> **Desk** — Where a commitment is going to expire unused, we restructure it with the provider or place it with a counterparty who needs the capacity. Fee on value recovered. Some of these rights are dated: Azure reservations for savings-plan-supported services become non-exchangeable from 1 February 2027, with one final Azure exchange available for reservations bought before that date.
>
> **Index** — Every closed transaction is one observation. Enough of them, from enough unrelated parties, and a reference price exists.

Closing paragraph, verbatim:
> The order matters and it is not the obvious one. A venue with no price is an empty room. A price with no venue is still a price — and other people's contracts can settle against it.

*(Verify the 1 Feb 2027 date against Microsoft Learn's exchange-and-refund policy before publishing. It is the one legitimate urgency argument this project has, and it is only legitimate because it is dated rather than invented.)*

---

**§5 label:** `The number, when we have it`

Dashed-border slot, `<Figure>` fed from `data/measured.json`:

```
$ —
measured across 0 companies · not yet published
```

> We will publish this with the sample count beside it, the date it was measured, and the method that produced it. A figure without those three things is an opinion.

---

**§6 — the ask**

Headline (Newsreader, 19px):
> Read my AI bill.

> Read-only access to your billing, scoped to cost and usage, revocable in one click. Thirty days. You get the four numbers in writing. No obligation, mutual NDA if you want one.

Email field + `Send`. Fine print:
> We reply by hand, usually the same day.

⚠ That last line is a public service promise. Either the human commits to honouring it or it is deleted. Do not soften it into marketing.

### 9.3 Footer — every route

Left `Istanbul` · centre `Çağan Çalışkan · {{FOUNDER_2}}` · right `hello@exchangeof.ai`.
Second row, links: `Method` `Security` `Legal` `Notes`.
Third row, the standing perimeter line, verbatim:

> Exchange of AI does not operate a trading venue, does not publish an index, and holds no client funds and no credentials with write access.

Three denials, all currently true, all independently checkable. It answers three of the ten standard objections before they are asked. **No company name in the footer** — none is incorporated, and a registry lookup takes nine seconds.

`{{FOUNDER_2}}` must fail the build until replaced. Add it to `lint:copy` as a forbidden string.

### 9.4 `/method`

The general contract first: what a figure on this site always carries (unit, timestamp, sample count, source kind), and what each `sourceKind` means. Then one anchored subsection per dataset — today only `#h100-posted`, carrying: the instrument definition, the panel with both strata listed by name, the exclusions, the capture protocol, the full observations table, and links to the evidence screenshots.

State plainly, in the project's own words, that these are **posted rates administered by the sellers**. Applying the criticism to your own data before anyone else does is the entire move.

Never the words *index* or *benchmark* about anything currently produced. The heading for the dataset is: `A dated observation of posted rates`.

### 9.5 `/security`

Answers doc 07's sixth objection — *"you're two people in Istanbul, what happens to our data?"* — as a page rather than a sentence. Required content:

- Read-only scope **named per provider** (the exact role or scope string requested, e.g. OpenAI `api.usage.read` and `api.costs.read`; Azure Cost Management Reader at billing-profile scope; AWS cross-account IAM role with `ExternalId`)
- One-click revoke, and what happens when it is used
- Write access: none, anywhere. Credentials carrying write capability are refused at connect time
- Funds and keys held: none
- Sub-processor list, data region, retention period
- DPA available on request
- **Named contact:** `{{CONTACT_NAME}}`, `{{CONTACT_EMAIL}}`
- "If we disappear you export everything and you have lost a monthly fee."
- The no-analytics position stated as a decision: no cookies, no beacons, no third-party requests — which is why there is no cookie banner

### 9.6 `/legal`

The perimeter, in the same voice as the rest of the site. Not a disclaimer — a positioning asset. Required statements:

- Exchange of AI is **a project operated from Istanbul by two people. No company has been incorporated yet; when one is, this page will name it and its registration.**
- Broker and never dealer: quotes are solicited and routed, never made as principal
- No custody of funds, no instrument, no leverage, no financing
- No trading venue is operated. No index is published
- Nothing on this site is an offer, a price quotation, or investment advice
- Provider terms are respected: no credits are resold or transferred; where capacity clears, the provider delivers to the buyer under the buyer's own agreement

Saying the incorporation status plainly costs nothing and cannot be caught out. Almost every pre-incorporation company pretends otherwise.

### 9.7 `/notes`

Cadence statement at the top, verbatim:

> We publish when a measurement changes or a document is filed. Not on a schedule — a publishing calendar would only tempt us to fill it.

Then the dated list. **One post ships with the site**: `h100-posted-rates-2026-09` — the method, the panel, the workings, the observations table, and the honest framing of what posted rates are and are not.

---

## 10 · Motion

Two events. Six seconds. Page-wide. That budget is fully spent by the two below; a third animation must *replace* one, not join it.

### The animate-away pattern — non-negotiable

Server-render the **final** state into HTML. Client script then removes it to play the animation. Never the reverse.

```tsx
// correct: the verdict is in the HTML; script hides it, then reveals it
<p className="verdict" data-animate>…</p>
// css: .verdict { opacity: 1 }
//      [data-js] .verdict[data-animate] { opacity: 0 }   ← only once JS confirms it runs
```

This makes no-JS correctness structural rather than remembered. In the prototype the page's central sentence was invisible without JavaScript.

### Event 1 — the hero cursor, ~5.3s

A block cursor blinks on row 1, fails to fill it, moves to row 2, and so on. 1150ms per row, `steps(1, end)` blink at 900ms. After row 4 the verdict appears. **Runs once. Never loops.** Timing is stepped, never eased — an eased curve reads as designed, a mechanical counter reads as instrumentation.

### Event 2 — the dispersion plot, ~1.7s

ASCII scatter drawn character by character at 90ms intervals when the container enters the viewport, then held. On completion the computed range label appears. `IntersectionObserver`, disconnect after first fire.

Markup: `role="img"` with an `aria-label`, plus a real `<table>` of the observations, visually hidden. That table is also what prints and what `/method` links to — one artefact solving accessibility, provenance and print together.

### Reduced motion

Handled in **CSS**, not JavaScript, so it is correct before hydration and correct when hydration fails. `prefers-reduced-motion: reduce` disables both events and shows the final frame — which, given the animate-away pattern, is simply the server-rendered HTML.

---

## 11 · `scripts/lint-copy.ts`

Runs in `prebuild` and CI. Non-zero exit fails the build.

```ts
const DENY = [
  // doc 07 §7.3 — securities-law exposure
  "lock in", "locked in today", "appreciate in value", "your credits",
  "yield", "roi", "asset class", "portfolio", "position value",
  "we buy credits", "we resell", "resell credits",
  "auditor will require", "auditors will require", "guaranteed savings",
  "prices will rise", "get ahead of the increase",
  // doc 11 Part 2.3 — operating claims
  "we operate", "we clear", "we publish an index", "our members", "our exchange",
  // house style
  "revolutionis", "revolutioniz", "democratis", "democratiz",
  "seamless", "cutting-edge", "game-chang", "best-in-class",
  // unfilled placeholders
  "{{FOUNDER_2}}", "{{CONTACT_NAME}}", "{{CONTACT_EMAIL}}", "lorem",
]

const PATTERNS = [
  /\b(save|saving|reduce|cut)\w*\s+\d+\s*%/i,        // any savings percentage
  /\b\d+\s*%\s*(savings|cheaper|less|off)\b/i,
  /\bexchange\b(?!\s+of\s+AI)/i,                      // common-noun use
  />\s*[^<]*?\$?\d[\d,.]*\s*[^<]*?</,                 // bare digit in JSX/MDX text
]
```

Scope: `app/**`, `components/**`, `content/**`, and generated metadata. **Exclude `scripts/`, `BUILD.md` and `CLAUDE.md`** — the rule file necessarily contains the strings it bans, and so does this document.

Three notes, because this is the part that breaks if implemented naively:

- **The bare-digit rule is what actually holds the line.** The denylist catches yesterday's mistakes; this one catches tomorrow's. Every number goes through `<Figure>` or is allowlisted with a comment saying why.
- **It will false-positive** on the `01 02 03` section markers and the four numbered hero rows. Allowlist those by node, never by disabling the rule.
- **Negation and attribution are not exceptions — they are the whole point of matching on `we …`.** The footer's `does not publish an index` must pass, so the denylist entry is `we publish an index`, not `publish an index`. Never loosen an entry to a bare verb phrase; you would ban the sentence the site most needs to say. There are exactly **two** deliberate allowlists in shipping copy, and both must be annotated in the source so nobody strips them at 1 a.m.:

| Allowed string | Where | Why it is not a violation |
|---|---|---|
| `one final Azure exchange` | `/` §4 Desk | Microsoft's own term for a reservation swap, qualified by the vendor's name, so it cannot be read as something this project operates |
| `investment advice` | `/legal` | It appears only inside the denial *"Nothing on this site is an offer, a price quotation, or investment advice."* Removing it to satisfy the linter deletes a required disclaimer — the exact inversion the rule exists to prevent |

Also add `scripts/lint-data.ts`: validate every file in `data/` against `schema.ts`, confirm every `method` anchor resolves, and confirm plotted marks equal `n`.

---

## 12 · Headers, robots, security.txt

With no inline scripts and no third-party origins you can ship a **nonce-free strict CSP**, which almost nobody manages. In `next.config.ts`:

```
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self';
  img-src 'self' data:; font-src 'self'; connect-src 'self';
  frame-ancestors 'none'; base-uri 'none'; form-action 'self';
  upgrade-insecure-requests
Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=(), payment=()
```

Target A+ on securityheaders.com and Mozilla Observatory. That is a checkable third-party artefact, produced by a config file, that can be named in an enterprise security questionnaire.

`public/.well-known/security.txt`:

```
Contact: mailto:{{CONTACT_EMAIL}}
Expires: 2027-08-27T00:00:00.000Z
Preferred-Languages: en, tr
Canonical: https://exchangeof.ai/.well-known/security.txt
```

`robots.ts` allows everything. `sitemap.ts` lists all six routes plus each note. Canonical on every route points at `https://exchangeof.ai/...` regardless of which domain served it.

---

## 13 · OG images

`app/og/[...slug]/route.tsx` using `next/og`, generated at build time.

Template: dark ground, the open mark, the wordmark, the page title in Newsreader, and — the part nobody does — **when the page carries a figure, the observation date and sample count in mono along the bottom.** Link previews then ship provenance.

1200×630. Validate by actually pasting links into Slack, LinkedIn, iMessage and X. This matters more than it looks: the single highest-value distribution event in the next eight weeks is a link pasted into an email to a regulator's staff.

Add `twitter:card = summary_large_image`, `og:type`, `og:url`, and JSON-LD `Organization` — with **no** `foundingDate` or legal-entity fields, since none exists.

---

## 14 · Form endpoint

One edge function. Stores `{ email, ts, path, referrer }` and emails `{{CONTACT_EMAIL}}`.

- Honeypot field + submit-timing check. **No CAPTCHA** — Turnstile and reCAPTCHA are third-party scripts and data transfers, which breaks the zero-third-party rule and the `/security` claims in the same stroke.
- Progressive enhancement: the form works as a plain POST without JS; `mailto:` is the last-resort fallback.
- Store no UTM parameters and set no cookie.
- Error copy says what went wrong and how to fix it: `That address is missing an @.` Not `Invalid input.`

---

## 15 · Print stylesheet

The buyer is a finance signatory who prints things and carries them into meetings.

Force light tokens. Drop nav, theme switch and the ask form. Replace the ASCII plot with its data table. Running footer carries the URL and the observation date. Expand links to their hrefs as footnotes. Test on A4 and Letter.

---

## 16 · Phases

Each phase must pass its acceptance test before the next begins.

| # | Phase | Accepts when |
|---|---|---|
| **1** | Scaffold, tokens, fonts, layout shell, theme switch, nav, footer | Both themes correct in all three states (light / dark / unstamped system). CLS 0.000. Zero third-party requests in the network panel |
| **2** | `<Figure>`, schema, both lint scripts, CI wiring | `lint:copy` and `lint:data` both fail loudly on a deliberately planted violation, then pass when it is removed. Build fails with the intended message when `data/h100-posted-*.json` is absent |
| **3** | `/`, static, no motion yet | Every §9.2 string present and byte-identical. Renders complete with JS disabled. Lighthouse ≥99 mobile |
| **4** | `/method`, `/security`, `/legal` | Every `method` anchor referenced by a `<Figure>` resolves. `lint:copy` green |
| **5** | `/notes` + `[slug]` + MDX + RSS + first post | A note citing a non-existent dataset fails the build |
| **6** | Motion — the two events only | Correct with JS off. Correct with `prefers-reduced-motion`. Total motion ≤ 6s |
| **7** | OG, headers, security.txt, print, 404 | securityheaders.com A+. OG validated in four clients. Prints correctly on A4 |
| **8** | E2E + gates | Eight Playwright baselines (320px/desktop × light/dark × reduced-motion on/off). axe-core zero violations. Full keyboard walkthrough |

### Definition of done

- Lighthouse ≥ 99 / 100 / 100 / 100, mobile throttling, **all six routes**
- LCP < 1.0s Slow 4G · CLS 0.000 · INP < 100ms
- Homepage ≤ 60 KB transferred including fonts · **zero third-party requests, asserted in CI**
- Correct with JavaScript disabled
- axe-core zero violations · body contrast ≥ 7:1 in both themes
- `lint:copy` green · `lint:data` green
- Every figure traceable to a capture file. Nothing invented
- **The hostile read** — a person who is not the author is given the URL and asked to find one claim they can disprove in five minutes. Ship when they fail.

---

## 17 · Skills and plugins

### `cinematic-web-surfaces` — use it for Phase 1 only

Its Mode B produces exactly this scaffold: Next.js App Router, TypeScript, Tailwind v4, shadcn/ui, deploy-ready. Use it for the project skeleton and the build config.

**Then override its art direction entirely with §4, §5 and §1.5 of this file.** That skill optimises for award-caliber marketing surfaces, which is a different register from a benchmark administrator, and its defaults will push toward gradients, large heroes and animated backgrounds — items 1 and 3 on the forbidden list.

### `design:accessibility-review` — Phase 8

Run it against all six routes before the gates.

### `engineering:code-review` — before the freeze

Run it on the full diff once, at the end of Phase 8.

### 21st.dev — primitives only, never sections

Searched against this brief: the top results for "minimal editorial serif hero" describe themselves as *"soft gradient wash background… floating integration logo cloud"* and *"animated WebGL shader gradient background."* That is forbidden aesthetics 1 and 3, in the seller's own words. Not a problem with the library — a problem with the category, because marketplace *sections* are tuned to the median 2026 SaaS landing page.

| Take | Never take |
|---|---|
| table, input, button, dialog, tooltip, tabs, toggle-group, scroll-area, separator | hero sections, feature grids, bento grids |
| command palette (⌘K across the six routes reads as terminal, not marketing) | pricing tables, testimonials, logo clouds |
| code block, copy-to-clipboard, citation patterns | animated backgrounds — aurora, shader, particles, beams |

Do not install a 21st.dev theme. The palette is settled in §4.

### The de-branding gate — applies to **every** generated component

Whatever produced it — 21st.dev, a skill, a plugin, you — nothing enters `app/` or `components/` without passing all four:

1. Every colour literal deleted and repointed to the five tokens. **If it needs a sixth colour, it is the wrong component.**
2. `border-radius: 2px`. Every `shadow-*`, `blur` and `backdrop-filter` removed.
3. Type stack replaced with the three faces. Every number wrapped in `<Figure>`.
4. Motion stripped to hover and focus, then re-added only if it passes §10's budget.

### `atelier`

The human uses a personal plugin called **atelier**. It is not in the claude.ai plugin catalog and is not among their enabled cloud plugins, so it is a local Claude Code plugin under `~/.claude/plugins/` and its specification could not be read while this file was written.

**How to slot it in.** Run `/plugin` in Claude Code, or read its `plugin.json` and any `SKILL.md` files, and then classify it:

- **If it is a scaffolding or infrastructure plugin** — use it for Phase 1 in place of `cinematic-web-surfaces`.
- **If it is an art-direction, styling or component plugin** — its output goes through the de-branding gate above, without exception. Consider using it for the OG image template and the `/notes` cover treatment, which are the two surfaces with genuine room for a visual point of view. Do **not** use it for page layout: the layout is already specified by §9, and it derives from a settled visual identity that outranks any generator.
- **If it is a workflow, review or QA plugin** — use it in Phase 8 alongside the accessibility and code review skills.

In all three cases §1 outranks the plugin. If atelier's guidance conflicts with a non-negotiable, the non-negotiable wins, and you say so rather than resolving it silently.

---

## 18 · Launch blockers

Ship only when all of these are true.

- [ ] `data/h100-posted-*.json` populated by a real capture, with evidence screenshots filed
- [ ] `{{FOUNDER_2}}`, `{{CONTACT_NAME}}`, `{{CONTACT_EMAIL}}` all replaced; `cagan@exchangeof.ai` (or the chosen alias) actually receives mail
- [ ] **`exchangeofai.com` 301s to `exchangeof.ai`.** Currently not configured. A parked page on the sibling domain is worse than nothing when a regulator's staffer looks the project up
- [ ] The **marketing-constraints policy** signed and dated by both founders (a W1 deliverable). This page is public copy and must not go live before it
- [ ] The **CFTC quote on `/method`** re-verified verbatim against the Federal Register text, or cut. Misquoting a regulator inside that regulator's own docket is the highest-consequence error available to this project
- [ ] The **1 February 2027 Azure date** re-checked against Microsoft Learn
- [ ] `INDEX.md` in the strategy corpus corrected: it lists the H100 dispersion range as `[HARD]` while doc 12 §2 marks it UNVERIFIED. Doc 12 governs, and INDEX.md is the file everyone drafts from
- [ ] Favicon, apple-touch-icon and `icon-512.png` at root
- [ ] Checked at 320px in both themes

---

## 19 · Things you will be tempted to add. Do not.

Each of these is a reasonable instinct on a normal site and wrong on this one.

- A hero image, an illustration, or any figure that is not data
- A features grid, a "how it works" diagram with icons, or a comparison table against named competitors — **never name a competitor first**
- Scroll-triggered reveals, parallax, an ambient gradient, a "breathing" anything
- A newsletter signup, a Calendly embed, a live chat widget
- A cookie banner (there is nothing to consent to — keep it that way)
- Any percentage describing savings, in any context, ever
- A counter that animates up to a number
- Rounded cards floating on a gradient
- A sixth colour
- Filling the amber slot "so the section isn't empty"

That last one is the most likely and the most costly. **The empty slot is the argument.**

---

*Prepared 27 August 2026. Companion documents: `site-plan-v2.md` (rationale and the twelve-defect audit of the prototype), `docs/18-visual-identity.md` (the visual system), `docs/12-source-provenance-and-open-questions.md` (what may and may not be published).*
