# exchangeof.ai — site plan v2

**27 August 2026** · Supersedes `site/PLAN.md` · Prototype audited: `site/landing.html`
**Sources:** `docs/18-visual-identity.md` · `docs/12-source-provenance-and-open-questions.md` · `docs/07-go-to-market.md` §7.3 §7.4 · `docs/17-distribution-and-audience.md` §3 §4 §9 · `docs/14-yc-roadmap.md` §2 W4 · `docs/11-cftc-comment-letter.md` Part 2.3 · `docs/02-market-and-competition.md`

---

## 0 · Decisions taken

| | |
|---|---|
| **Stack** | Next.js 16.3 App Router, static-first, Tailwind v4 tokens, shadcn primitives only |
| **Scope** | Full site — `/`, `/method`, `/security`, `/legal`, and `/notes` live from day one |
| **Headline figure** | Rebuild the dispersion dataset in-house and publish the method with it |
| **Deliverable** | Plan only. No code written. Build sequence in §12 |

**The premise the whole plan rests on:** nobody arrives here by accident. Every visitor was sent — by a hand-written email, a warm intro, or a federal docket — and arrives to check whether you are real. The site is a credential, not a funnel.

---

## 1 · The audit — twelve defects in `landing.html`

Ranked by what each costs when the wrong person finds it. The prototype is better than most seed-stage sites; that is exactly why the defects matter, because a page this composed invites a slow, careful read, and three of these fail that read.

### A · FATAL — the page makes a claim that is disproved by one search

Section 2 closes with *"In every market that works, that gap closes because somebody publishes the price. Nobody publishes this one."* — set beneath a chart of **posted on-demand rates**.

Posted rates are published, by several people, with better provenance than this page currently offers. One independent comparison site lists H100 hourly rates across nine-plus named vendors, dated *"last verified July 2026,"* links every vendor's own pricing page as its method, declines to infer rates for quote-only vendors, and states it carries no affiliate placements. At least two other aggregators publish comparable tables. And per doc 02, Silicon Data publishes SDH100RT on Bloomberg while Ornn publishes OCPI — two exchanges have announced futures settling against them.

The sentence is not merely wrong. It is wrong inside the one subject where this company claims authority, and it is refuted by a site doing the provenance work better. Every other number on the page is then retroactively suspect.

**Fix — and it makes the thesis stronger.** The corpus already contains the correct sentence: the CFTC observing that *"certain published compute price series are constructed from posted rates that compute capacity providers themselves administer."* That is the real gap — **posted rates are published; transacted rates are not.** A posted rate is what a seller says, administered by the seller. What no one publishes is what companies actually pay under committed contracts. Replacement paragraph in §6.

> ⚠ Re-verify that CFTC quote verbatim first. Doc 12 §2.1 item C marks it UNVERIFIED, and misquoting a regulator inside that regulator's own docket is the highest-consequence error available to this company.

### B · FATAL — the provenance line fabricates its own timestamp

`setStamp()` writes `new Date()` into the line reading *"observed across providers · [timestamp] · based on published rates from 9 providers."* The dataset is eighteen hard-coded constants that have not moved since the file was written. **Every visitor is shown an observation timestamped to their own page load.**

For a company whose product is provenance, this is a manufactured data point rendered inside the trust line. It is the only defect on this list a regulator would describe with a verb.

**Fix.** The timestamp is a build-time constant read from the dataset file. Enforced structurally in §5.

### C · SEVERE — the headline figure is on doc 12's do-not-publish list

`$2.19–$11.06` and `5.05× dispersion` are the visual centrepiece. Doc 12 §2 marks that range **UNVERIFIED** and calls it *"the deck's headline number."* `INDEX.md` calls the same figure `[HARD]`. The two contradict; doc 12 governs, and its own rule is *"not 'probably fine.' Cut."*

Worse: it is rendered in `--signal` amber, the token doc 18 reserves for live measured figures. The design system is making its strongest available truth claim on the weakest number on the page.

**Fix.** Rebuild it — doc 12's own instruction (*"This one we can and must own"*). Protocol in §6. Until the rebuild lands, the figure does not ship. After it lands it is still not amber, because posted rates are not transacted prices — see §5.

### D · SEVERE — the sample count contradicts the chart above it

Eighteen points plotted; the line beneath says *"9 providers."* Doc 18 §Numbers calls the sample count *"both an IOSCO requirement and the strongest trust signal available — and almost nobody does it."* Printing it and then contradicting it in the same viewport is worse than omitting it, because it demonstrates the discipline and then fails it.

**Fix.** Marks rendered = `n`, always, derived from the same array. Never typed twice.

### E · SEVERE — the page's central sentence is invisible without JavaScript

`.verdict{opacity:0}` with `.on` added by script. No JS, no sentence — and the sentence is *"Almost nobody can fill this in. It is not a competence problem — the data is not published anywhere."* The whole argument. The dispersion `<pre>` is likewise empty until script fills it, so section 2 renders as a blank bordered box.

This costs real readers: locked-down corporate proxies, text and reader modes, some link-preview fetchers, and anyone whose bundle failed on hotel wifi.

**Fix — and this is why Next.js is the right call.** Server-render the **final** state into HTML, then let client script *remove* it to play the animation. No-JS correctness stops being something you remember and becomes the default the framework hands you. Formalised as the frame test in §9.

### F · SEVERE — no social metadata at all

No `og:*`, no `twitter:card`, no canonical, no JSON-LD. Doc 17 §4 makes the CFTC filing "the launch moment" — meaning the highest-value event in the next eight weeks is **a link pasted into Slack, LinkedIn, and an email to a regulator's staff.** Right now that unfurls as a bare grey URL.

**Fix.** Build-time OG images via `next/og`, per route and per note. Template carries the wordmark, the title, and — the detail nobody does — the observation date and sample count when the page carries a figure. Link previews then ship provenance.

### G · MODERATE — the Google Fonts request contradicts the pitch

Two `preconnect`s and a stylesheet to `fonts.googleapis.com` / `fonts.gstatic.com`. Every visitor's IP goes to a third party before first paint. This company is Istanbul-based under KVKK, sells into EU and UK finance, and the sixth objection it must answer is *"what happens to our data?"* (doc 07 §7.4). A security questionnaire asking about third-party requests gets an awkward answer for the sake of a webfont.

**Fix.** Self-host. `next/font/local` with variable woff2 — IBM Plex Sans and Mono from the `@ibm/plex` package, Newsreader from Fontsource. Latin subset, `font-display:swap`, matched fallback metrics so CLS is 0.000. Zero third-party requests becomes an assertion in CI.

### H · MODERATE — the chart is inaccessible, and the fix is the provenance you want anyway

`aria-label` on a bare `<pre>` is not reliably exposed — a generic element with no role, so assistive tech may ignore the label and read the interpuncts. A screen-reader user gets silence or noise.

**Fix.** `role="img"` plus a real `<table>` of the observations — provider, SKU, rate, capture URL — visually hidden but present. You want that table regardless: it *is* the workings, it is what `/method` links to, and it is what prints. One artefact solves accessibility, provenance and print at once.

### I · MODERATE — the one conversion on the page keeps no record

The form validates an email then hands off to `mailto:`. Nothing stored — no timestamp, no source page, no queue. It fails silently for anyone on webmail without a registered handler, which is most people on a work laptop. And *"We reply by hand, usually the same day"* is a public promise with nothing behind it.

**Fix.** A real endpoint writing `{email, ts, path, referrer}` plus an email to you. Honeypot and submit-timing check, **no CAPTCHA** — a Turnstile widget is a third-party script and a data transfer, which reopens defect G. Keep `mailto:` as the `<noscript>` and failure fallback. Either keep the same-day promise or delete the sentence.

### J · MINOR — no print stylesheet

The buyer is a finance signatory. Finance people print things and carry them into meetings in a folder. Doc 18's reference set — Platts, Baltic, LBMA — all produce documents designed to be printed.

**Fix.** Light tokens forced, nav and theme switch dropped, chart replaced by its table, URL and observation date in the running footer, links footnoted with hrefs. Two hours, and the cheapest institutional signal on this list.

### K · MINOR — the footer names a company that may not exist yet

*Istanbul · Token and Exchange · hello@*. If the entity is not yet incorporated, an institutional footer asserting a company name is the same category of claim doc 11 Part 2.3 forbids elsewhere.

**Confirmed 27 Aug: there is no incorporated entity.** An institutional footer asserting a company name is then the same category of claim doc 11 Part 2.3 forbids elsewhere — and it is the one a diligence process checks first, because a registry lookup takes nine seconds.

**Fix — and it is an asset, not an embarrassment.** Footer carries **people and a city**, not a company-shaped string. `/legal` states it outright:

> Exchange of AI is a project operated from Istanbul by two people. No company has been incorporated yet; when one is, this page will name it and its registration.

Almost every pre-incorporation company pretends otherwise. Saying it plainly costs nothing, cannot be caught out, and is the same move as the empty number slot — the site telling the truth about its own stage before anyone asks. It also forces the doc 14 W1 question (which entity signs a federal filing) to be answered rather than deferred.

### L · SEVERE — two of the three facts in §3 are an uncited vendor claim stated as universal fact

Fact 01 — *"No provider discloses whether unused committed capacity rolls over or is forfeited"* — and fact 02 — *"Utilisation visibility is broken across every provider"* — are both the Finout claim. Doc 12 §2 marks it **UNVERIFIED** and adds the sting: *"This is the single most exploitable claim in the package, and it is uncited."*

They are also **universal negatives.** "No provider" and "every provider" are refuted by one counterexample, and the reader most likely to find that counterexample is a provider's own account team — the people you are about to open BD conversations with in W4.

**Fix — narrow to what you can show.** Replace both with named, dated, provider-specific facts a reader can check and no counterexample defeats. Bedrock Provisioned Throughput billing hourly regardless of use is documented by AWS. The Azure reservation exchange threshold of **1 February 2027** is in Microsoft's own exchange-and-refund policy. Both are specific, both survive a hostile read, and specificity is free — doc 07 §7.4's closing rule is *"never win an objection by being vague."* Exact replacement copy is in the build file.

---

## 2 · What survives untouched

Listed because a rebuild is where good decisions get quietly thrown away.

- **The four blank lines as the hero.** The visitor tries to answer and cannot. Diagnosis before claim. Do not replace this with a value proposition.
- **The empty number slot.** `$ —` and *"measured across 0 companies · not yet published"* is the most honest thing on the page and the clearest demonstration of doc 11 Part 2.3 anywhere in the corpus. **It ships empty.**
- **Amber reserved for live figures**, two sites only. The discipline is right; §5 makes it enforceable.
- **The `[LIGHT|DARK]` monospace switch** rather than a rounded toggle. Reads as a terminal setting. Keep, as a shadcn `toggle-group`.
- **No cookie banner, because no analytics.** Keep the position; state it on `/security` so it reads as a decision rather than an omission.
- **No logo strip, no testimonials, no "trusted by," no pricing page.** Doc 18 and doc 17 §9 both forbid these. They stay forbidden.
- **Section labels as uppercase mono, not headings.** Corporate-document register. The single detail doing the most work in the current file.

---

## 3 · The page has one job

> **Convert a named person who already has a reason to look you up into a reply.**

Doc 17 lists six audiences; the site serves one motion. There is no organic traffic and there will not be any before 23 October: distribution is ~200 hand-sent emails, a federal comment letter, and warm intros. The page is read **after** the email, not before it — by one skeptical person, slowly, often with a second tab open checking your claims.

Consequences:

- Density is a feature. This reader wants more information, not less.
- Every number must be checkable, because it will be checked.
- Speed matters for a different reason than usual — not bounce rate, but the impression of competence in the first 400 ms.
- There is no "above the fold" argument to win. There is a document to be trusted.

**The test for any proposed section:** would a skeptical CFO's associate, told to check these people out before a meeting, come away *more* willing to take that meeting? If not, it is decoration, and doc 18 has already ruled on decoration.

---

## 4 · Routes

| Route | Job | Must not |
|---|---|---|
| `/` | The eight blocks from `PLAN.md` with §10's copy changes. Diagnosis → evidence → method → the empty number → the ask | Carry any figure not wrapped in `<Figure>` |
| `/method` | How a figure on this site is produced. The general contract — unit, timestamp, sample count, source kind — then one anchored subsection per dataset | Use the words *index* or *benchmark* about anything you currently produce |
| `/security` | Read-only scope named per provider. One-click revoke. Sub-processor list. DPA on request. Data region. Retention. Named human. What happens if you disappear | Promise a certification you do not hold |
| `/legal` | The perimeter, plainly: broker and never dealer, no custody, no instrument, no venue, no published index. Doc 11 Part 2.3 as a public commitment | Read as a disclaimer. It is a positioning asset — same voice as the rest |
| `/notes` | Dated, indexed, with a feed. Live at launch | Sit empty, or state a cadence you will break |
| `/notes/[slug]` | MDX, typed frontmatter. A note citing a dataset must reference a real file in `data/` or the build fails | Carry a figure without its method link |

Plus `rss.xml`, `sitemap.xml`, `/og/[slug].png`, `/.well-known/security.txt`, and a 404 that is not cute.

### The cadence problem you took on

`/notes` live from day one is the higher-variance option, and it obligates one thing: **a substantive post on the day it launches, and never a stated cadence.** Doc 17 §9 bans a weekly newsletter precisely because it is *"a cadence obligation you will break in Week 5, in public."* An index page holding one post dated six weeks ago says the same thing more quietly.

Publish a **rule** instead of a schedule — *"We publish when the sample changes materially"* — and let the pipeline do the rest:

| # | Note | When | Where it comes from |
|---|---|---|---|
| 1 | H100 posted-rate dispersion — method and workings | W4, with the site | The §6 capture you are doing anyway for the homepage figure |
| 2 | The comment letter, as filed, with the source table | W7, on filing | Doc 11, already drafted |
| 3 | Second capture — what moved in a month | mid-Oct | Recapture, same protocol. Two points is a series |

Three posts by end of October, none invented, none requiring a week you do not have.

---

## 5 · The provenance system

**This is the part that makes the site institutional rather than merely well-made.**

Doc 18: *"for a benchmark company, the identity is how you set a price table."* Doc 12: check every number before anything leaves the building. Both are rules that depend on a person remembering them at 2 a.m. in week six. Make them mechanical.

### The rule

**No number reaches the DOM except through `<Figure>`, and `<Figure>` will not build without provenance.**

```ts
type Observation = {
  value:       number
  unit:        '$/GPU-hr' | '$/M dTok' | 'USD' | '×'
  decimals:    number      // constant within a column — doc 18 §Numbers r.2
  observedAt:  string      // ISO 8601, always Z. never new Date()
  n:           number      // sample count — IOSCO P7, doc 18 §Numbers r.5
  sourceKind:  'posted' | 'transacted' | 'derived' | 'estimate'
  method:      `/method#${string}`   // required. no exceptions
  provenance:  'VERIFIED' | 'SECONDARY' | 'ESTIMATE'   // doc 12 vocabulary
  attribution?: string     // required when provenance === 'SECONDARY'
}
```

Two things fall out of that type, and they are the whole point.

**One — `UNVERIFIED` is not in the union.** There is no way to express it, so there is no way to ship it. Doc 12's discipline stops being a checklist someone runs before publishing and becomes a compile error. That is the difference between a rule and a control.

**Two — `sourceKind` drives the colour, and that resolves defect C without deleting the chart.** Only `transacted` renders in `--signal` amber. Posted rates render in `--accent`. The dispersion chart is posted-rate data, so it is blue, honestly, and the amber slot stays empty until the first brokered print exists.

> **What this buys you.** Amber becomes a promise the design system keeps: **amber means we saw the transaction.** The empty amber slot on the homepage is then not a gap in the page — it is the system telling the truth about its own evidence, in colour, before anyone reads a word. That is doc 18's brief (*"look older and more established than you are"*) executed in CSS rather than asserted in copy.

### Data on disk

One `data/` directory, JSON, committed to git, **one file per capture, immutable once published.** A new observation date is a new file, never an edit. That is a versioned audit trail for free — which is what an index administrator has to be able to produce anyway, and which you will be glad of the first time someone asks what your number said in September.

### The copy lint, promoted from a script to a gate

Doc 14 W1 already schedules a string denylist in the product's CI. Build it once here, export it, import it there. Then extend it, because a denylist only catches yesterday's mistakes:

1. The 26 forbidden strings from doc 07 §7.3 and doc 17 §8.1. Build fails on match.
2. The operating-claim verbs from doc 11 Part 2.3 — `we operate`, `we clear`, `we publish an index`, `our members`. Allowed: `we are building`, `we have measured`.
3. `exchange` as a common noun: zero occurrences outside the brand name.
4. Any savings percentage, in any form, anywhere.
5. **Any bare digit in JSX text not inside `<Figure>`.** This is the rule that actually holds the line — the others catch known mistakes, this one catches the mistake nobody has made yet.

---

## 6 · Rebuilding the dispersion figure

Doc 12: *"This one we can and must own. Rebuild it from the underlying observations, publish the method, keep the workings, and state the sample and its date."* Roughly two hours of work, once.

### What is being measured — and stating it is most of the credibility

Posted on-demand list rate for **H100 80GB SXM**, per GPU-hour in USD, no commitment, no spot or preemptible tier, default published region, excluding storage, egress and support. Every one of those qualifiers left unstated makes the number meaningless. Stating them is what separates you from the aggregators.

### The panel, declared in two strata

| Stratum | Members | Note |
|---|---|---|
| Hyperscaler | AWS · Azure · GCP · OCI | Node-priced. Record the divisor (e.g. p5.48xlarge ÷ 8) as a field, never bake it in |
| Neocloud / specialist | CoreWeave · Lambda · Nebius · Crusoe · Together · RunPod · DataCrunch · Hyperstack · Voltage Park | Mostly per-GPU published rates |
| Marketplace | Vast.ai and similar | **Excluded from the range,** or plotted as a separate mark. A marketplace floor is not a rate, and this is exactly where every index gets attacked |

### Capture protocol

One person, one afternoon, one spreadsheet exported to JSON. Per provider record:

1. Provider name and the exact pricing-page URL
2. A screenshot filed to `data/evidence/<capture-date>/<provider>.png`
3. The listed price as printed, the SKU or instance name, and whether it is per-GPU or per-node
4. The divisor, if any, as its own field
5. Region, and the currency as listed
6. Capture timestamp in UTC
7. `quoteOnly: true` for any provider that does not post a rate — **counted in the panel, excluded from the range, and reported.** Reporting who refuses to publish is itself a finding, and it is the finding closest to your thesis

### Publishing rules

Doc 17 §3.4's seven rules apply in full. The load-bearing ones:

- State `n`, state the date, state the exclusions, link the workings.
- State plainly that these are **posted rates administered by the sellers** — the CFTC's own criticism, applied to your own data before anyone applies it for you.
- Never call it an index. Never call it a benchmark. Call it what it is: *a dated observation of posted rates.*
- Never round in a way that flatters. If the spread is 4.3× this month, it is 4.3× this month.

> **The compounding part.** Recapture monthly, same protocol, same day of month. After three captures you hold a **time series nobody else has published with a stated method** — the first artefact in this company's life that genuinely looks like index work. Six hours total, no product, no partner, no permission.

### The paragraph that replaces "nobody publishes this one"

> Posted rates are published. Several sites publish them, they are administered by the sellers, and they disagree with each other. What is not published anywhere is what companies actually pay under committed contracts — and that is the price a CFO has to defend to a board, the price that turns a committed rate above market into a provision question, and the price a futures contract would have to settle against.

True, checkable, sharper than the original, and it positions you against Silicon Data and Ornn on methodology rather than against a strawman.

---

## 7 · Stack

| Layer | Choice | Why this and not the obvious alternative |
|---|---|---|
| Framework | Next.js 16.3.x | 16.3.3 shipped 25 Aug 2026 as a security release — start there. Turbopack is default, React Compiler is stable, so you write plain components and hand-memoize nothing |
| Rendering | static, all routes | `dynamic = 'force-static'` everywhere. No middleware on content routes. Cache Components and PPR exist; this site needs neither, and taking them costs you the ability to serve from anywhere |
| Styling | Tailwind v4 | CSS-first `@theme`. The five doc 18 tokens declared once, the only colour source in the repo. Lint rule banning hex literals in components |
| Components | shadcn, seven only | `button · input · table · dialog · tooltip · separator · toggle-group`. **Do not install `card`.** Doc 18 rejects rounded cards; if it is not in the repo, nobody reaches for it at 1 a.m. |
| Type | `next/font/local` | Self-hosted variable woff2 — Plex Sans and Mono from `@ibm/plex`, Newsreader from Fontsource. Latin subset. Matched fallback metrics. Fixes defect G, gets CLS to zero |
| Content | MDX + zod frontmatter | A note declaring `datasets: ['h100-posted-2026-09']` that does not resolve to a file in `data/` fails the build |
| OG | `next/og` at build | Per route and per note, carrying the observation date and sample count where one exists |
| Forms | one edge function | Writes `{email, ts, path, referrer}`, emails you. Honeypot + timing. No CAPTCHA — third-party script, reopens defect G |
| Measurement | server logs | Doc 17 §10 needs three numbers a week. Read the access log, or self-host Plausible. Any third-party beacon costs the no-banner position, which is worth more than the dashboard |
| Host | Vercel or Cloudflare Pages | Either, *provided the build stays servable as pure static.* Do not take a platform dependency you cannot walk away from |

### Headers — a free credential for objection six

With no inline scripts and no third-party origins you can run a **nonce-free strict CSP**, which almost nobody manages:

```
default-src 'self'; script-src 'self'; style-src 'self';
img-src 'self' data:; font-src 'self'; connect-src 'self';
frame-ancestors 'none'; base-uri 'none'; form-action 'self';
upgrade-insecure-requests
```

Plus HSTS with preload, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and a `Permissions-Policy` denying everything. That is A+ on securityheaders.com and Mozilla Observatory — a checkable third-party artefact you can name in a security questionnaire, produced by a config file. Add `/.well-known/security.txt` with a contact and a PGP key; twenty minutes, and every enterprise questionnaire asks for it.

---

## 8 · Using 21st.dev without becoming a 2026 AI startup

Searched against this brief. Of the top ten results for "minimal editorial serif hero," the vendors' own descriptions include *"soft gradient wash background, pill call-to-action, floating integration logo cloud,"* *"animated WebGL shader gradient background,"* *"overlapping, floating layout to create depth,"* and *"a vibrant yellow circle."*

That is doc 18's forbidden aesthetic #1 and #3, described in the seller's own words. Not a problem with the library — a problem with the category. Marketplace *sections* are optimised for the median 2026 SaaS landing page, which is the exact register this company is defined against.

> **The rule: 21st.dev is a primitives source, not a sections source.** Take the parts, never the compositions.

| Take | Never take |
|---|---|
| table, input, button, dialog, tooltip, tabs, toggle-group, scroll-area, separator | hero sections, feature grids, bento grids |
| command palette — `⌘K` across `/`, `/method`, `/notes` is genuinely useful on a documentation-shaped site and reads as terminal, not marketing | pricing tables, testimonials, logo clouds, "trusted by" strips |
| code block, copy-to-clipboard, footnote and citation patterns | animated backgrounds — aurora, shader, particles, beams, meteors |
| data-table primitives for the observations table | marquees, 3D anything, glassmorphism, spotlight-follow-cursor |

### The de-branding procedure — four steps, every component, no exceptions

1. Delete every colour literal; repoint to the five tokens. *If a component needs a sixth colour, it is the wrong component.*
2. `border-radius: 2px` globally. Delete every `shadow-*`, every `blur`, every `backdrop-filter`.
3. Replace the type stack with the three faces. Every number becomes `<Figure>`.
4. Strip motion to hover and focus only — then re-add only what passes §9.

A component that does not survive those four steps was never for you. Also: the catalogue offers themes. **Do not install one.** Your palette is doc 18's and it is already correct.

---

## 9 · The motion contract

`PLAN.md` resolves the tension well — *"the page moves only where motion carries information."* The problem is that a principle without a test gets renegotiated at 2 a.m. by the person who wants the thing to fade in. Make it a gate with four conditions, all of which must pass.

| Test | Passes | Fails |
|---|---|---|
| **Frame** — the final frame contains all the information | Cursor gives up on four fields; the fields are readable regardless | Anything whose content only exists mid-animation |
| **Referent** — you can name the real thing that is changing | Points landing = observations arriving. Countdown = time passing | "Fades in on scroll" names nothing that is happening |
| **Once** — it runs a single time | The hero sequence, played once on load | Any loop. A loop is ambience, and ambience is decoration |
| **Budget** — ≤ 2 events, ≤ 6 s combined, page-wide | Hero cursor ≈ 5.3 s + plot draw ≈ 1.7 s. Spent | A third animation. It must *replace* one, not join them |

Three implementation rules make the contract self-enforcing:

- **Render the final frame in HTML; animate away from it.** Script removes state rather than adding it. Defect E then cannot recur — no-JS correctness is structural, not remembered.
- **Timing in `steps()`, never an easing curve.** An eased curve reads as designed; a mechanical counter reads as instrumentation. `PLAN.md` already had this right.
- **`prefers-reduced-motion` handled in CSS, not JS**, so it is correct before hydration and correct when hydration fails.

---

## 10 · Copy changes

| Where | Now | Change to | Why |
|---|---|---|---|
| §2 close | "…Nobody publishes this one." | The posted-vs-transacted paragraph in §6 | Defect A. Currently false and checkable |
| §2 provenance | live `new Date()` · "9 providers" | Build-time constant · `n` derived from the array · method link | Defects B and D |
| hero kicker | "Committed AI capacity — measured" | "Committed AI capacity" | *Measured* in the present tense claims an operating capability. Doc 11 Part 2.3 permits *"we have measured"* about work done, not a standing claim in a kicker |
| §4 lede | "We build the price of compute." | Keep — and make `/legal` state in terms that no index exists today | Fine alone; only survives a hostile read if the perimeter is stated somewhere findable |
| §6 fine print | "We reply by hand, usually the same day." | Keep it and honour it, or delete it | A public service promise with no queue behind it is the cheapest thing to be caught on |
| footer | Istanbul · Token and Exchange · hello@ | Add the standing perimeter line, on every route | Doc 17 §8.4 wants three public commitments in writing. This is the first, and it costs one line |

### The footer line, verbatim

> Exchange of AI does not operate a trading venue, does not publish an index, and holds no client funds and no credentials with write access.

Three denials, all currently true, all independently checkable, sitting under every page. It answers objections 1, 6 and 8 before they are asked, it is doc 11 Part 2.3 turned into a public commitment, and it is the single highest-trust sentence available to a two-person company. When one of the three stops being true, you change the line — and that day is a good day.

### The H1 stays

*"Four numbers your finance team does not have."* No superlative, no verb you cannot defend, states a fact the reader is about to verify against themselves, passes the lint. **Do not improve it.**

---

## 11 · Definition of done

Gates, not aspirations. The site ships when every box is ticked, and the last one is the only one that matters.

- [ ] **Lighthouse ≥ 99 / 100 / 100 / 100** — mobile throttling, all six routes, not just the homepage
- [ ] **LCP < 1.0 s on Slow 4G · CLS 0.000 · INP < 100 ms** — CLS zero is achievable only with matched font fallback metrics, and it is the tell that the type was set properly
- [ ] **Homepage ≤ 60 KB transferred, fonts included · zero third-party requests** — assert the request count in CI so it cannot regress quietly
- [ ] **Correct with JavaScript disabled** — all copy present, chart present as its table, form falls back to mailto
- [ ] **Eight screenshot baselines in CI** — 320 px and desktop × light and dark × reduced-motion on and off
- [ ] **axe-core zero violations · full keyboard walkthrough · body contrast ≥ 7:1 both themes** — AAA on body text; you can afford it and the reference set reads that way
- [ ] **Prints correctly on A4 and Letter** — URL and observation date in the running footer, chart prints as the table
- [ ] **securityheaders.com A+ · Mozilla Observatory A+ · `security.txt` live**
- [ ] **Copy lint green · bare-number lint green · `data/` schema validation green**
- [ ] **OG image renders for every route and note** — validated by actually pasting the link into Slack, LinkedIn, iMessage and X
- [ ] **Every figure traced to doc 12** and found VERIFIED, SECONDARY-with-attribution, or ESTIMATE-labelled. Nothing UNVERIFIED
- [ ] **The hostile read** — hand the URL and doc 12 to someone who is not you, ask them to find one claim they can disprove in five minutes. Ship when they fail

---

## 12 · Sequence — and where the hours are allowed to come from

> ⚠ **The binding constraint.** Doc 17 §9, doc 14 §4 and doc 18's build order all forbid design-system work inside the eight weeks to 23 October. Doc 18 is blunt about the mechanism: *"a week spent on CSS is the documented way a technical founder loses a batch cycle."* Nothing here is permitted to violate that — **which is a scheduling problem, not a quality problem.**

The corpus already contains the solution and you have used it once. The logo shipped because it was *"delivered ahead of schedule over a weekend that sat outside the sprint, so it cost the eight weeks nothing."* Do exactly that again.

| When | Work | Hours | Whose |
|---|---|---|---|
| **Now → Sun 30 Aug** *(outside the sprint)* | Scaffold, tokens, self-hosted type, four static routes, `<Figure>`, both lints, headers, OG pipeline, `/notes` plumbing. Deploy to a preview URL. **Do not publish.** | 12–16 | CF |
| **W1 · 31 Aug** | Nothing on the site. The sprint owns the week. *Exception:* the copy lint is already a W1 deliverable — write it once here, import it into the product repo | 0 | — |
| **W2 · 7 Sep** | Nothing | 0 | — |
| **W3 · 14 Sep** | The §6 capture. One afternoon. **Bill it to sales, not design** — it is competitive research that also arms the wedge conversation | 2 | CF |
| **W4 · 21–25 Sep** *(the roadmap's slot)* | Publish. Remaining work is content, not CSS: paste the dataset, write note #1, ship Friday | 4 | CF |
| **W7 · 12 Oct** | Drop `notes/cftc-comment-letter.mdx` on filing | 1 | CF |
| **W8+** | The number slot fills when the first print exists. Two variables in one JSON file | 0.2 | CF |

Doc 14's W4 line — *"Site live by Friday. One page. White background."* — is met by a site several levels above what it asked for, at four hours of that week instead of five days. The eight weeks are untouched.

> **Freeze rule.** After Friday 25 September, no commit to this repository that is not inside `data/` or `notes/`, until 23 October. Write it at the top of the README so that future-you, who will want to adjust the letter-spacing, has to argue with it in writing.

---

## 13 · Open questions, and what would rewrite this plan

### Answered, 27 August — all five closed

| Question | Answer | What it changes in the build |
|---|---|---|
| Entity incorporated? | **No** | Footer carries people and a city. `/legal` discloses pre-incorporation status plainly. Defect K resolved |
| Named human on `/security`? | see below | A person's name and a direct address on `/security` and in `security.txt` |
| `exchangeofai.com` redirect? | **Not yet** | **Promoted to a launch blocker.** Canonical points at `exchangeof.ai` on every route regardless |
| Turkish version? | **No** | Locked. `lang="en"`, no hreflang, no locale routing, no i18n dependency |
| Cadence sentence | Written | Final wording below, shipping on `/notes` |

#### On the named human — what the question was actually asking

Not a marketing byline. Three specific things need a person's name attached, and none of them accepts an inbox:

- **Every enterprise security questionnaire** has a field for the security and data-protection contact. `hello@` in that field reads as a company with nobody accountable — the exact impression a two-person pre-incorporation project cannot afford.
- **`security.txt` requires a `Contact:` line**, and it is the first place a researcher looks before disclosing something to you.
- **KVKK and GDPR** expect a reachable contact for data-subject and controller enquiries. No DPO is required at this size; a named person is.

Doc 07 §7.4 objection 6 is *"you're two people in Istanbul — what happens to our data?"* The answer to that question is a name, not a form. **Recommendation:** Çağan Çalışkan, with `cagan@exchangeof.ai` as a real alias, listed on `/security` and in `security.txt`. Confirm the spelling and diacritics you want in print — it goes on a federal filing eventually, and the two should match.

#### The cadence sentence, final

> **We publish when a measurement changes or a document is filed. Not on a schedule — a publishing calendar would only tempt us to fill it.**

It states the rule, gives the reason, and the reason is the credential: a company whose product is measurement declining to manufacture content is making a claim about its standards in the one place readers actually test them. It passes the lint, and it is true today, which the alternatives were not.

### Three things that would make me rewrite this

- **A brokered print lands before W4.** The page changes shape — the amber slot fills and the dispersion chart stops being the centrepiece. §5 already makes that a data change rather than a redesign, which is most of why §5 is built that way.
- **The CFTC docket details fail re-verification.** Doc 12 §3 item C marks the docket number, RIN, FR citation, deadline and both quotes as unconfirmed. If they do not survive, note #2 disappears and `/notes` holds one post for six weeks — the cadence risk accepted by choosing a live publishing surface. **Verify these first, before anything else on doc 12's list.**
- **Counsel gates the site behind the marketing-constraints policy.** Then W4 slips, and this plan does not care: the site is finished and waiting, which is the entire point of building it this weekend.

---

## 14 · One correction to file against the corpus

`INDEX.md` lists `$2.19 – $11.06 · 5.05× dispersion` under *"verified figures you can put on the page,"* sourced *"from published prices."* Doc 12 §2 marks the same figure **UNVERIFIED** and names it the deck's headline number.

**Doc 12 governs. Fix `INDEX.md` now, before someone drafts from it** — that is precisely the propagation failure doc 12 §3 item D records for the two research files, repeating itself in the index everyone reads first.
