# Visual Identity

**Prepared:** 26 August 2026
**Companion page:** the live specimen artifact — type at real sizes, colour tokens, number formatting, components.

---

## The brief, in one line

> **Look older and more established than you are.**

Everything follows from this. The entire business rests on people trusting the number enough to write it into their own contracts. A two-person company in Istanbul has to read as an institution — not out of vanity, but because institutional credibility *is* the product. An index nobody believes is a blog with a chart.

**Reference set:** Platts · Baltic Exchange · ICE Benchmark Administration · LBMA · LME. Restrained, typographic, data-forward, almost no illustration. **A benchmark administrator never looks fun.**

---

## The three forbidden aesthetics

**1 · AI startup.** Purple-to-blue gradients, glowing orbs, neural-network motifs, Inter, a hero with a floating 3D shape. Adopt this and you become one of thousands of 2026 companies, and the claim to be a price reference dies in the first second.

**2 · Crypto exchange.** Neon on near-black, "trading" energy, green-and-red candles, aggressive motion. **Especially dangerous here**, because the whole strategic position is differentiation from a grey market that traffics in exactly this look. Adopting it makes you resemble the thing you are defining yourself against.

**3 · Generic B2B SaaS.** Rounded cards, pastel spot illustrations, three-column feature grid, a soft gradient CTA. Harmless and completely forgettable — which for a company whose asset is being *remembered as the reference* is its own kind of failure.

---

## Logo

**SETTLED — 27 August 2026.** The identity exists and is approved. Files live in `logo/`; the usage rules are in `logo/README.md` and they govern.

| | | |
|---|---|---|
| **Mark · Solid** | A filled 24×24 block with three horizontal bars cut out of it as negative space — lengths **9 · 16 · 11**, thickness **3.4**, the middle bar longest | Favicon, avatar, app icon, stamp, every small or square placement |
| **Mark · Open** | The same three bars with the block removed, 16×14 | The mark standing alone where there is air |
| **Wordmark** | `exchangeof.ai`, lowercase, single weight | Set by the founder, not generated |
| **Lockups** | Mark + wordmark, solid and open variants; separate lockups pair the mark with **T&E** for entity use | `lockup-solid.svg` is primary |

**What the mark means, and it is the reason this one survived.** Three observations at three levels; one of them extends and becomes the reference. That is doc 04 §8.3's five-print threshold drawn in four rectangles — many transactions resolving into one published price. It also reads as a sideways **T** and as an **E**.

**The rule that keeps it a system rather than two logos:** Solid and Open never appear on the same surface. One page carries one of them. Their geometry is identical to the decimal, so they read as one mark in two states.

**Two rejected directions, recorded so they are not revisited.** A drawn-line arrangement of separate floating bars — it reads as a diagram, not a mark, and dissolves at favicon size. And an E with a vertical spine — it is a monogram, and a monogram reads as a brand where a mark reads as an institution.

**Wordmark primary. Symbol optional and secondary.**

**The wordmark is "Exchange of AI"** — the platform name, three words, set in type. The entity name *Token and Exchange* gets no mark at all; it is a contract string, and a holding entity that markets itself is a holding entity doing the wrong job. **Design consequence: this is a long wordmark**, so the lockup problem is horizontal space, not the usual squeeze — which pushes toward a stacked lockup for square placements and argues for a compact secondary mark carrying only "EoA" or the symbol alone at favicon and avatar sizes.

Platts has no symbol. MSCI is a wordmark. Bloomberg is a wordmark. **For a benchmark administrator a wordmark reads as an institution; a symbol reads as a brand.** Institutions get cited in contracts.

**If a mark is wanted, one idea is worth the work: the Ordnance Survey bench mark.** The physical symbol cut into British buildings — a horizontal bar with a broad arrow beneath it pointing up into the bar — meaning *the height at this point is precisely known*. A centuries-old surveying mark, used to fix a reference. A benchmark mark, for a benchmark company. Abstract, geometric, prints in one colour, survives at favicon size, and carries a story.

**Reject:** balance/scale icons (everyone does it, too literal), an upward chart line (generic), chain links, gears, a stylised "AI" anything.

**Mechanical requirements:** must work at 16px, in one colour, reversed out of dark, embroidered, and stamped. If it needs a gradient to read, it fails.

**Three faults learned from the first generated round, 27 Aug 2026 — all three were prompt errors, and the reject list above did not catch them:**

1. **A mark is one shape, not an arrangement.** A composition of separate floating strokes reads as a diagram and dissolves at favicon size. **Cut the negative space out of a solid form** instead of drawing lines in air — the Ordnance Survey mark is *cut into stone*, and rendering it as line-work loses exactly the quality that makes it a mark.
2. **Square envelope, not wide.** Anything much wider than tall fails as an avatar, an app icon and a favicon, which are three of the five places the mark will actually live.
3. **A bar resting on a triangle is a balance, and balances are on the reject list.** Add *"a bar on a triangular fulcrum"* and *"separate floating dashes"* to the rejects explicitly — the first round produced both.

**And the governing one, which the reference set already proves:** a logo does not diagram what the company does. Palantir's compact circle-and-pointer explains nothing about data analytics; the wordmark carries the identity and the symbol is secondary. A mark that tries to draw the business produces a chart, not a logo.

---

## Typography

Three roles, all three necessary.

| Role | Face | Why |
|---|---|---|
| **Display** | **Newsreader** (alt: Spectral) | A serious text serif. Authority without costume. Does not read as an AI startup |
| **Body / UI** | **IBM Plex Sans** | Institutional-technical register. Avoids Inter's genericness |
| **Data** | **IBM Plex Mono** | Every number, ticker, code and identifier |

**Non-negotiable:** `font-variant-numeric: tabular-nums` anywhere digits align in a column. A price table with proportional figures is the single fastest way to look amateur to a market participant.

Running text near 65 characters. `text-wrap: balance` on headings. Uppercase labels get letter-spacing around `.1em`; nothing else does.

---

## Colour

Four roles, each carrying meaning. Nothing decorative.

| Token | Light | Dark | Used only for |
|---|---|---|---|
| `--accent` | `#1B4D6B` | `#6FB3D6` | Structure — headings, navigation, rules, links |
| `--signal` | `#8A5A00` | `#E3A93C` | **Live figures only.** Prices, index values, measurements |
| `--critical` | `#9E1B2A` | `#E8737F` | Errors, delivery failures, breaches. Never decoration |
| `--ok` | `#1F5F44` | `#6BC49B` | Verified, settled, delivered |

**Amber is reserved for numbers.** It is the colour of an old terminal display and it belongs to this market's language. The moment amber appears on something that is not a live figure, it stops meaning anything.

**Neutrals must be cool, never pure grey.** A slight blue bias reads as chosen; `#808080` reads as unconsidered.

---

## Numbers — the section that actually matters

**For a benchmark company, the identity is how you set a price table.** The logo is a rounding error beside this. If someone looks at your data and thinks *these people know what they are doing*, it will not be because of a mark.

Fix these before anything else:

1. **Tabular numerals everywhere digits align.** Always.
2. **Decimal places constant within a column.** `$2.19` and `$11.06`, never `$2.190` beside `$11.1`.
3. **The unit is always present.** `$/M dTok`, `$/GPU-hr`. Never a bare number.
4. **Timestamp and timezone beside every published figure.** `26 Aug 2026 14:00 UTC`.
5. **The sample count beside every published price.** *"Based on 7 transactions from 4 counterparties."* This is both an IOSCO requirement and the strongest trust signal available — and almost nobody does it.
6. **Never round in a way that flatters.** If it is an assessment rather than an index, label it an assessment.

---

## Layout and motion

Spec-sheet discipline. Generous rules, tight tables, no cards floating on gradients. Wide content — tables, code, diagrams — scrolls inside its own container; the page body never scrolls sideways.

**Motion: almost none.** A benchmark does not animate. Hover states and focus rings, nothing else. Scroll-triggered reveals and ambient movement both read as marketing, which is the register being avoided.

---

## Voice

The register from SF Compute's founder: *"We sell GPUs. We rent them to you."* Precise, unhyped, numerate. State the number and the method. No superlatives, no "revolutionising," no "democratising."

**Forbidden in all public copy** (this is a legal constraint, not a stylistic one — see `03-legal-and-regulatory-playbook.md`): *lock in today's price · prices will rise · your credits appreciate · returns · investment · get ahead of the increase.* Every one of these is Howey evidence manufactured by your own marketing.

---

## Build order

**Scope, and it is binding.** `14-yc-roadmap.md` §4 and `17-distribution-and-audience.md` §9 both forbid design-system work inside the eight weeks to 23 October — a week spent on CSS is the documented way a technical founder loses a batch cycle. **Item 1 applies now, because it ships inside the product rather than around it: number formatting is how a price table reads, not decoration. Items 2–4 are post-23-October and no hours go to them before that date.** Until then the site is one page, white background, system font.

1. The number formatting rules — they appear in the product on day one · **now**, and they are now scheduled: specified as the `fmt-v0` contract in `05-prd.md` §2.11, built on **day 11** of `16-technical-execution-plan.md`, linted on day 13, and gated by Layer 0 acceptance criterion 13
2. Type scale and colour tokens · **after 23 October**
3. ~~Wordmark~~ · **DONE, 27 Aug 2026** — `logo/wordmark.svg`. Delivered ahead of schedule over a weekend that sat outside the sprint, so it cost the eight weeks nothing
4. ~~Symbol~~ · **DONE, 27 Aug 2026** — `logo/mark-solid.svg` and `logo/mark-open.svg`

**Nothing further is owed here before 23 October.** The identity is finished to the level the eight weeks require: a mark, a wordmark, four lockups, a favicon and a colour system. What remains — a full type scale, component styling, a brand book — is item 2 and it waits.
