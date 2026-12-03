# T&E / Exchange of AI - Notes: organisation, team, governance, roadmap, naming, brand, site

Prepared 13 Oct 2026 as a factual base for the master document. Slice: team, roles, governance, hiring plan, operating plan, the YC roadmap and milestones, naming and name architecture, visual identity and brand, the site plan.
Source files were read in full. Where later documents change a position, both are recorded and the later one is marked as governing.

## 0. Reader's guide

### 0.1 Source keys

| Key | File | Written |
|---|---|---|
| OP | `docs/09-operating-plan.md` | 26 Aug 2026 |
| YC | `docs/14-yc-roadmap.md` (V3 revision) | 26 Aug 2026 |
| NAM | `docs/15a-naming.md` | 26-27 Aug 2026 |
| VI | `docs/18-visual-identity.md` | 26 Aug 2026 (logo section updated 27 Aug) |
| LOGO-R | `logo/README.md` | 27 Aug 2026 (Turkish) |
| LOGO-B | `logo-brief.md` | 27 Aug 2026 (Turkish; closed) |
| SP1 | `site/PLAN.md` | 27 Aug 2026 (Turkish) |
| LAND | `site/landing.html` (copy only) | 27 Aug 2026 |
| ATAMA | `atama.md` (Turkish) | 27 Aug 2026 |
| FLOG | `founder-log.md` (Turkish) | 27 Aug 2026 |
| WK1 | `week-1-checklist.md` (Turkish) | 27 Aug 2026 |
| TODO-C | `todo-C-teknik.md` (Turkish) | 28 Aug - 4 Sep 2026 |
| TEP | `docs/16-technical-execution-plan.md` | 26 Aug 2026 |

Cross-checks used to find supersession (read only for that purpose, not my slice):

| Key | File | Date |
|---|---|---|
| SP2 | `website/site-plan-v2.md` ("Supersedes `site/PLAN.md`") | 27 Aug 2026 |
| WEB | the built marketing site in `website/` (hero, legal, security pages) | 28 Aug 2026 |
| BRIEF | `Desktop/T&E/PROJECT-BRIEF.md` | 14 Sep 2026 |
| D19, D20, D06v2 | `token-trade/19-provider-integration-scenario.md`, `20-assignment-market-structure.md`, `06-v2-transfer-rail-addendum.md` | v0.2 / v0.2 / v2.1, 14 Sep 2026 |
| FM | `financial-model.csv`, Section 5 headcount; `financial-model-v2.csv` | 26 Aug / 14 Sep 2026 |
| APP | the built app (`exchangeof-ai/CLAUDE.md`, ADRs 0006/0007/0008/0010, `messages/en/landing.json`, `app/fonts.ts`) and the plan files `build-the-whole-system-silly-seahorse.md`, `now-we-must-turn-abundant-lollipop.md` | 14 Sep - 13 Oct 2026 |

### 0.2 Provenance tags

The corpus tags figures [HARD], [MED], [SOFT], [EST] or UNVERIFIED. In this slice most figures are untagged; the source documents tag compensation bands [EST] and three model assumptions [SOFT]. "Untagged" below means the source line carries no tag. Nothing here has been rounded, combined or re-derived unless the line says "derived by me" (only the headcount table in 7.4 is a lookup from the model CSV).

### 0.3 The five-minute picture

- **What the organisation is today (13 Oct 2026):** two founders, no employees, no incorporated entity, no revenue. The public site says so in plain words ("a project operated from Istanbul by two people. No company has been incorporated yet") [WEB `app/legal/page.tsx`, 28 Aug]. As of 11 Oct 2026 the build plan still says "nothing incorporated yet" [APP plan `now-we-must-turn-abundant-lollipop.md`, Round 4 founder answers].
- **The two founders:** Cagan (Ç, "technical, writes all the code") and a non-technical cofounder ("CF", commercial, legal, brand, desk) [YC header and section 1]. The built site's contact line names two people, Çağan Çalışkan and Mehmet Buğra Alageyik [WEB `app/legal/page.tsx`]. The corpus never states which initials map to which name; CF = Alageyik is an inference, not a stated fact.
- **The names:** platform "Exchange of AI" (`exchangeof.ai`); company "T&E" = Token and Exchange, a holding entity that is never marketed [NAM Decision].
- **The plan of record for hiring:** 2 founders at M1, 11 heads at M12, 37 at M24, 65 at M36, 86 at M48, Istanbul-based [OP "How to read this"; FM Section 5 confirms].
- **The 8-week programme:** 31 Aug - 23 Oct 2026, ending in a YC application, five falsifiable facts, and a public CFTC comment letter scheduled for filing on 13 Oct 2026 (today). The sources do not say whether it was filed [YC header, section 0].
- **Visual identity:** a three-bar mark cut from a solid block, a lowercase `exchangeof.ai` wordmark, one deep-blue colour. Settled 27 Aug 2026. The built app has since moved to a stock neutral theme and Geist type (see 2.6).

### 0.4 Supersession legend used in headings

CURRENT = still governs. PARTLY SUPERSEDED = a later source changes part of it. SUPERSEDED = do not use. HISTORICAL = record of how a decision was reached.

---

## 1. Company identity and name architecture (CURRENT)

### 1.1 The two-tier structure

Decision recorded 26-27 Aug 2026; the founder chose it [NAM "Decision - 26 Aug 2026" and Status banner "CLOSED"]. The document header says the search closed on 26 Aug in one place and 27 Aug in another; the Status banner and the Decision sentence say 27 Aug. Treat "26-27 Aug 2026" as the date.

| | Name | Where it appears |
|---|---|---|
| Platform (what the market says) | **Exchange of AI** | The site, the product, letterhead, outbound mail, decks, the report PDF, founders' email signatures, anywhere a customer or journalist reads |
| Company (legal entity) | **T&E - Token and Exchange** | Incorporation, contracts, invoices, the CFTC letter signature block, entity line in any filing, the cap table. "Never marketed, never in a headline" |
| Primary domain | `exchangeof.ai` | Site and mail |
| Secondary domain | `exchangeofai.com` | Redirect to the primary. RDAP-verified available on 26 Aug 2026 [NAM] |
| Layer names | **Register / Desk / Clear / Index** | Unprefixed in anything a customer sees; "T&E Register / T&E Desk / T&E Clear / the T&E Index" in internal documents only. "Exchange of AI Register" is "five syllables of prefix and is never used" |

Pattern cited: "the S&P Global / Platts pattern" - a holding entity nobody outside a contract says aloud, and a name the market uses [NAM Decision].

Stated one-sentence company description (externally): "T&E builds the price of compute" [YC header, "Governing strategy"]. Three activities "are the method, not the product line" [YC header].

### 1.2 Rules that came with the name (all CURRENT)

1. "Exchange of AI" is a proper noun and never a description. Say "Exchange of AI"; never "our exchange," "the exchange we operate," "trade on our exchange," "an exchange for AI capacity" [NAM Decision, "The rule that has to hold"].
2. The CFTC comment letter is signed by the entity, not the brand. Letterhead and signature block read "Token and Exchange" because an entity name asserts nothing about what is operated [NAM Decision, consequence 1].
3. Use the full "Token and Exchange" on first mention in finance-facing material (decks, one-pagers, the CFTC letter, contracts, invoices, cold-email subject lines), then "T&E" once the referent is established [NAM, "One documented risk, stated once"]. Reason: "T&E" is the standard finance abbreviation for "Travel & Entertainment" and is the dominant meaning for CFOs, FP&A and FinOps leads. Treated as a documented risk to manage, "not an argument to reopen the decision".
4. Year one sells measurement under a venue name, and the buyer will notice. The gap is an objection that the go-to-market document answers as objection 10 (turned into an asset: it states the ambition out loud) [NAM Decision, consequence 2, citing `07-go-to-market.md` section 7.4]. That answer text is outside my slice.
5. The Layer 0 rename from "Meter" to "Register" is confirmed. Reason: a registry is what defines title in every market that works; the EU ETS defines ownership as existence in a Union Registry account; "Register" outgrows "metering," which sounds like a utility bill [NAM "Product naming"].

### 1.3 Pre-incorporation status (CURRENT and important for any deck)

- Roadmap starting position: "zero code, zero brand, zero customers, zero revenue, zero entity" [YC header].
- Confirmed 27 Aug 2026: "there is no incorporated entity" [SP2 defect K and section 13].
- The built site footer carries "people and a city", no company name, because a registry lookup "takes nine seconds" [WEB `components/site-footer.tsx` comment; `app/legal/page.tsx`].
- The proposed and built legal-page sentence: "Exchange of AI is a project operated from Istanbul by two people. No company has been incorporated yet; when one is, this page will name it and its registration." [SP2 defect K; the shipped page words it "No company has been incorporated yet. When one is, this page will name it and its registration."]
- Delaware: "not an eight-week bar". A week-1 question to counsel (what entity signs the filing; what the first cash-settled contract will require); incorporation target "month 6-9", before the first cash-settled contract and not before [YC section 0, citing `../diger/01-V3-the-flywheel.md` section 5]. Rule: "No incorporation beyond what counsel says the filing requires" [YC section 4].
- BRIEF (14 Sep) says "There's a Turkish entity plus Delaware exposure." The 11 Oct plan says "nothing incorporated yet" and "entities = globally; be prepared for everything (TR to US, US to TR, TR to TR, US to US)". The 11 Oct statement is later; no source says either entity now exists. Open question 15.1.
- The built app's go-live list still carries "F25 the US and TR companies with bank accounts" as a founder-supplied item [APP plan, Round 4 "What the founder supplies"].

### 1.4 Naming history (HISTORICAL; kept because the deck can use the story, and so nobody reopens the search)

Ten passes in roughly one week produced no name that survived availability checks and the founder's taste until the founder chose a descriptive two-tier structure. Facts for a "how we named it" slide or for a FAQ:

- The brief set six ordered criteria: institutional register (a CFO cites it in a footnote); sayable and spellable after one hearing, by a Turkish speaker and an American; survives the pivot from meter to index; verb-able is a bonus; not boxed to AI; obtainable [NAM "The brief"]. Benchmark references named in the brief: Platts, the Baltic Dry Index, Henry Hub, LBMA.
- Candidates reviewed (not exhaustive): Assay, Hallmark, Karat, Touchstone, Mihenk, Datum, Meridian, Plumb, Cardinal, Therm, Tick, Assize, Novate; Basis, Spread, Par, Mizan, Terazi, Kantar, Grade, Warrant, Tally; Metron, Groma, Statera, Nomia; Zygon, Emporion, Obrussa, Trutin, Examen and others; Varuna, Orlog, Nabu, Annona, Horkos, Gjallarhorn, Anubis, Metis, Concordia, Portunus; Gildnir, Skilnir, Vegnir, Merknir; Sanadir, Stathmir, Daftir, Deikir; Vergild; Miyardar, Muhtesib, Ayarhane, Narhname, Narhdar, Mizanhane.
- Recommendations by pass (each superseded by the next): Datum (pass 1), Basis (passes 1-2 shortlist), Metron with Groma second (pass 3), Zygon/Statera (pass 4), Varuna (pass 5), Gildnir (passes 6-7), Vergild (pass 8), Miyardar Markets (pass 9-10). None was adopted.
- Method finding: pass 6 corrected earlier passes, which had used DNS resolution as an availability proxy; "RDAP (Verisign's registry endpoint) is authoritative: HTTP 404 = genuinely unregistered". Every previously recommended name turned out to be registered (examples with registration year: varuna.com 1996, zygon.com 1997, annona.com 2000, horkos.com 2001, portunus.com 2002, orlog.com 2003).
- Structural finding: "every pronounceable real word in every language is registered"; the only available names were coined ones, e.g. ending in `-ir` [NAM "Final - the complete verified list"].
- Competitive-awareness finding (tenth pass): descriptive compute domains were being registered by others in the prior fourteen months, "one eleven days ago": computegrade.com registered 15 Aug 2026; computebasis.com 10 Jul 2026; computeclear.com 6 May 2026; benchex.com 31 Dec 2025; computestandard.com 11 Dec 2025; computeregistry.com 28 Jan 2025; wergild.com 28 Jan 2026; mancipa.com 28 Jun 2026; tamgadar.com 27 Feb 2026. NAM's reading: "Somebody else is running the same searches. This is not a market where deliberation is free." (Untagged; registration dates from RDAP checks by the author, not independently verified by me.)
- A line the corpus itself rates as "the best single line available to this company, whatever it ends up called": **"we are building the muhtasib for compute."** A muhtasib was the Ottoman market inspector who tested weights and measures, verified goods and punished fraud (institution: hisba) [NAM ninth pass]. It is for the founding essay, not a brand name.
- The motto the founder had floated, "token & exchange regulations," was rejected: "this company does not regulate anything, and claiming it does invites the exact CFTC attention doc 03 says to avoid. It also is not about tokens - tokens failed as the contract unit (doc 04 section 1)" [NAM tenth pass, correction to the brief]. Suggested expansions of an initialism if ever wanted: "Compute, Capacity, Clearing, Standard, Reference, Index."
- Name-pass domain availability is a snapshot from Aug 2026. Trademark status was never checked: NAM says "I cannot verify domain availability or trademark status" and lists the registers to check (USPTO TESS, EUIPO, TÜRKPATENT in classes 9, 35, 36, 42; handles on X, LinkedIn, GitHub). The roadmap puts "confirming the Turkish trademark register is clear" in week 3 as "thirty minutes, not three days" [YC week 3]. No source records the result. Open question 15.2.

---

## 2. Brand and voice

### 2.1 The brief (CURRENT in intent)

One line: **"Look older and more established than you are."** Rationale: "The entire business rests on people trusting the number enough to write it into their own contracts... institutional credibility is the product. An index nobody believes is a blog with a chart." Reference set: Platts, Baltic Exchange, ICE Benchmark Administration, LBMA, LME. "A benchmark administrator never looks fun." [VI "The brief, in one line"]

### 2.2 Three forbidden aesthetics (CURRENT as stated; the app later reinforced them)

1. AI startup: purple-to-blue gradients, glowing orbs, neural-network motifs, Inter, hero with a floating 3D shape.
2. Crypto exchange: neon on near-black, "trading" energy, green-and-red candles, aggressive motion. "Especially dangerous here" because the strategy is differentiation from a grey market that traffics in that look.
3. Generic B2B SaaS: rounded cards, pastel spot illustrations, three-column feature grid, soft gradient CTA.
[VI "The three forbidden aesthetics"]

### 2.3 Voice (CURRENT)

Register taken from SF Compute's founder: "We sell GPUs. We rent them to you." Precise, unhyped, numerate. "State the number and the method. No superlatives, no 'revolutionising,' no 'democratising.'" [VI "Voice"]

### 2.4 Number discipline as brand (CURRENT; the app enforces it in code)

"For a benchmark company, the identity is how you set a price table." Six rules [VI "Numbers"]:
1. Tabular numerals everywhere digits align.
2. Decimal places constant within a column ("$2.19 and $11.06, never $2.190 beside $11.1").
3. The unit is always present ("$/M dTok", "$/GPU-hr"); never a bare number.
4. Timestamp and timezone beside every published figure (example: `26 Aug 2026 14:00 UTC`).
5. The sample count beside every published price ("Based on 7 transactions from 4 counterparties" is the document's own example wording; the example is illustrative, not a data claim). Described as "both an IOSCO requirement and the strongest trust signal available".
6. Never round in a way that flatters; label an assessment as an assessment, not an index.

### 2.5 Original token set (PARTLY SUPERSEDED; see 2.6)

| Token | Light | Dark | Meaning |
|---|---|---|---|
| `--accent` | `#1B4D6B` | `#6FB3D6` | Structure: headings, navigation, rules, links |
| `--signal` | `#8A5A00` | `#E3A93C` | Live figures only: prices, index values, measurements ("amber is reserved for numbers") |
| `--critical` | `#9E1B2A` | `#E8737F` | Errors, delivery failures, breaches |
| `--ok` | `#1F5F44` | `#6BC49B` | Verified, settled, delivered |
| `--ghost` | `#c3cbd2` | `#39454e` | Empty, unfilled [SP1 section 5] |

Neutrals "must be cool, never pure grey" (a slight blue bias). Typography: Display = Newsreader (alt Spectral); Body/UI = IBM Plex Sans; Data = IBM Plex Mono; `font-variant-numeric: tabular-nums` mandatory; running text near 65 characters; uppercase labels with letter-spacing about .1em [VI "Typography", "Colour"]. Motion: "almost none"; hover and focus only [VI "Layout and motion"].

### 2.6 What changed later in the built product (use these for anything about "how the product looks today")

The marketing site (28 Aug) followed VI closely. The app, built from 14 Sep, did not keep it:

| Topic | VI / SP1 (Aug) | Later position and source |
|---|---|---|
| Typeface | Newsreader + IBM Plex Sans + IBM Plex Mono | "The Newsreader serif + IBM Plex pairing that came from the marketing site is gone; it read as the thing the founder called AI-slop." Now **Geist Sans + Geist Mono**, self-hosted, two faces; rebuilt 18 Sep 2026 on the founder's direction [APP `app/fonts.ts` header comment] |
| Palette | Blue `#1B4D6B` structure, cool neutrals | 19 Sep 2026 founder decision (ADR-0006): the theme is shadcn's stock neutral; "no brand hue, no blue surface". Cost stated: green/red no longer mean verified/failed as palette. A blue-ish palette was rejected 18 Sep [APP ADR-0006, ADR-0010 context] |
| Amber | Live numbers | Narrowed to one truth claim: amber = `sourceKind = transacted` only (settled prices, accepted prints, published series points). Corridor, quotes, forecasts, estimates carry no colour [APP CLAUDE.md rule 7] |
| Direction colour | Not specified (VI forbids green-and-red "trading" energy) | 22 Sep 2026 founder: "upwards green, downwards red... choose for me" - `--up/--down/--flat` mean the sign of a delta only; flat is grey, never yellow [APP ADR-0008; memory note on UI overhaul] |
| Provider identity | None | 24 Sep 2026: six provider hues as a dot beside a name or a chart mark; four state-group fills (in progress, needs you, done, refused) on chips only. Founder: "looks great" [APP ADR-0010] |
| Dark mode | Light and dark tokens | Dark by default for signed-in areas; light forced for print, PDF and the report page (founder decision 18 Sep) [memory: UI overhaul] |
| Coloured container edges | Not addressed | Banned 23 Sep 2026. Founder: "these colorful things around those things are AI-slop, dont use them anymore never" [APP ADR-0010 section 0; CLAUDE.md rule 6] |
| Underlines | "Hover states and focus rings" only | Banned 24 Sep 2026 as a design element (no underline rails under selected cards or tabs, no decorative text underlines). Founder: "You are banned to use them in any place of design from now on" [APP CLAUDE.md rule 6] |
| Simplicity | Spec-sheet density | 24 Sep 2026: "the result must be fucking simple to use, even a dumbass must be able to use"; no provenance dots next to numbers; one primary action per region [memory: radical simplicity; APP CLAUDE.md rule 1]. Provenance stays as data and appears on hover or tap |
| Register of polish | Benchmark-administrator austerity | 11 Oct 2026 founder: "most professional and Apple style": seven type roles (12/16 up to 24/30), five radius tiers, at most one hairline, light location fill for navigation [memory: Apple register] |
| Component sourcing | Build by hand; 21st.dev "primitives, never sections" [SP2 section 8] | Components installed from the 21st.dev catalogue keep their own classes and are never restyled (founder decision 19 Sep 2026) [APP CLAUDE.md rule 6] |
| Target look | "Older and more established" institution | "A venue terminal (Bloomberg/ICE density), not a retail crypto exchange" [memory: UI overhaul, 18 Sep] |

Two things from the original identity survived in the app: no third-party requests from the browser (fonts self-hosted) and the number-formatting contract (`fmt-v0`; units, precision, UTC stamps; no number reaches the screen without provenance as data) [APP CLAUDE.md rules 1-3, 8]. Use the later list when describing the product; use VI only for the institutional intent.

---

## 3. Logo and mark (CURRENT: settled 27 Aug 2026)

### 3.1 What exists

| Item | Spec | Use |
|---|---|---|
| Mark - Solid | Filled 24x24 block with three horizontal bars cut out as negative space; bar lengths 9 / 16 / 11, thickness 3.4; the middle bar longest. Cut positions: top x 4-13, y 5.0-8.4; middle x 4-20, y 10.3-13.7; bottom x 4-15, y 15.6-19.0. Sharp corners | Favicon, avatar, app icon, stamp, social profile, every small or square placement |
| Mark - Open | The same three bars, block removed; viewBox 16x14 | Letterhead, site header, report cover, lockup with wordmark, large "airy" placements |
| Wordmark | `exchangeof.ai`, lowercase, single weight, "set by the founder, not generated" | Primary identity |
| Lockups | Mark + wordmark, solid and open; separate lockups pair the mark with "T&E" for entity use. `lockup-solid.svg` primary | |
| Files | `mark-solid.svg`, `mark-open.svg`, reversed (dark) variants in `#6FB3D6`, PNG exports 16-2048 px, `favicon.ico` (16, 32, 48, 64, 128, 256) | |

[VI "Logo"; LOGO-R]

Colour: single colour. `#1B4D6B` on light, `#6FB3D6` on dark. "Never a gradient, never two-colour, never a shadow." Clear space: 2x the bar thickness (6.8 units) on every side. Minimum size: Solid 16 px; Open 24 px wide, below that use Solid. Lockup: mark height = wordmark cap-height x 1.4; horizontal gap = half the mark width; vertical gap = half the mark height. **Hard rule: Solid and Open never appear on the same surface** [LOGO-R].

Acceptance test (all five must pass): readable at 16 px; works in one colour; works reversed out of dark; embroiders; stamps. "If it needs a gradient to read, it fails." [LOGO-R; LOGO-B section 5]

### 3.2 The meaning (usable in a story slide)

"Three observations at three levels; one of them extends and becomes the reference. That is doc 04 section 8.3's five-print threshold drawn in four rectangles - many transactions resolving into one published price. It also reads as a sideways T and as an E." [VI "Logo"] The "T" and "E" reading is a coincidence with the company initials noted by the document; the five-print threshold is the index-publication rule (many prints, one published point).

### 3.3 Wordmark and entity mark

- The wordmark is the platform name. The entity "Token and Exchange" "gets no mark at all; it is a contract string, and a holding entity that markets itself is a holding entity doing the wrong job" [VI "Logo"].
- Rationale for wordmark-first: "Platts has no symbol. MSCI is a wordmark. Bloomberg is a wordmark. For a benchmark administrator a wordmark reads as an institution; a symbol reads as a brand. Institutions get cited in contracts." [VI]
- Rationale for the symbol existing at all: a "bench mark" idea (Ordnance Survey cut mark: a horizontal bar with an upward broad arrow, "the height at this point is precisely known") inspired the direction; the final mark is a different, abstract construction.
- Internal wrinkle: the VI body text still says "The wordmark is 'Exchange of AI'... set in type" while the settled table says `exchangeof.ai` lowercase. LOGO-B's closing banner resolves it: "the wordmark was not set in Newsreader, it was built as `exchangeof.ai`". The lowercase domain form governs.

### 3.4 Rejected directions (do not revisit)

- A drawn-line arrangement of separate floating bars (reads as a diagram; dissolves at favicon size).
- An "E" with a vertical spine (a monogram reads as a brand, not an institution).
- Reject list: balance/scale icons, an upward chart line, chain links, gears, a stylised "AI" anything, brain, neural network, circuit trace, hexagon, globe, shield, purple-to-blue gradient, neon, glowing orb; also "a bar resting on a triangular fulcrum" and "separate floating dashes" (added after the first generated round) [VI; LOGO-B "Kesin ret listesi"].
- Three lessons recorded from the first generated round (27 Aug): a mark is one shape, not an arrangement; use a square envelope; a bar on a triangle reads as a balance. Governing rule: "a logo does not diagram what the company does" [VI "Three faults"].
- Four symbol directions were prompted (A Ordnance Survey bench mark, B datum/gauge, C assay punch, D scattered observations resolving to one line); the closing banner says direction D won, and Round 2 redrew it as the block-with-cut-bars. A second round proposed A' (benchmark cut from a block), B' (an E-datum monogram with unequal arms 14/9/12) and C' (a block with a single slit, "safest") [LOGO-B Round 2]. The shipped construction is the three-bar block.

### 3.5 Timing note

The roadmap forbids design-system work inside the 8 weeks. The identity was delivered over a weekend that sat outside the sprint ("so it cost the eight weeks nothing"); item 3 (wordmark) and item 4 (symbol) of the build order are marked DONE 27 Aug 2026 [VI "Build order"]. A "full type scale, component styling, a brand book" is deferred to after 23 Oct. In practice the app's design system has been built since (see 2.6).

---
## 4. The site

Three generations exist. Use the newest for facts about what is live.

### 4.1 The prototype and its plan (SUPERSEDED by 4.2): `site/landing.html` + `site/PLAN.md`, 27 Aug 2026

Page architecture, eight blocks, in order (SP1 section 1): Nav (logo + theme switch only; no menu, no "Book a demo") / Hero "four blank lines" / Dispersion (ASCII scatter) / "Why the four lines stay blank" (three facts) / "What we do" (Register, Desk, Index) / "The number, when we have it" (an empty slot) / Ask ("Read my AI bill") / Footer (Istanbul, Token and Exchange, hello@exchangeof.ai). Logic of the order: the visitor first fails (hero), learns why (dispersion + three facts), who solves it (method), the proof (the number), then the exit (ask). "A page that opens with a claim is forgotten; a page that opens with a diagnosis is not." [SP1 section 1]

Motion rule: "The page moves only where the motion carries information." Allowed: measurement in progress (cursor fails to fill a field), data being plotted, time passing, a value updating. Forbidden: scroll fade-in, parallax, ambient loops, breathing gradients, cards that grow on hover. `prefers-reduced-motion` shows the final frame. Timing in `steps(1,end)` like a teleprinter. The hero runs once and does not loop [SP1 sections 0, 2].

Must-nots for this page: customer-logo strip, testimonials, "Trusted by", pricing page ("the product is measurement, price is in conversation"), live chat, cookie banner (no analytics, so no banner), fake counters, any savings percentage "ever, anywhere" [SP1 section 7]. Performance budget: a single HTML file, 20 KB or less, no framework, no JS dependency [SP1 section 8].

Prototype copy (verbatim lines, all superseded by 4.2 and 4.3 where noted):
- Title: "Exchange of AI - the price of compute". Meta description: "We measure committed AI capacity: what a company contracted, when it expires, and how much will go unused."
- Kicker: "Committed AI capacity - measured". (SP2 changed it to "Committed AI capacity" because "measured" in the present tense claims an operating capability.)
- H1: **"Four numbers your finance team does not have."**
- The four blank lines: "1. Committed AI spend, all providers $ ______ / 2. Expiry date of the nearest tranche ______ / 3. Projected consumption against it $ ______ / 4. Projected stranded value, and the date it dies $ ______ / ______".
- Verdict: **"Almost nobody can fill this in.** It is not a competence problem - the data is not published anywhere."
- Section 2 heading "The same hardware, two prices"; chart of 18 H100 prices from $2.19 to $11.06 per GPU-hour with "5.05x dispersion", provenance "based on published rates from 9 providers"; closing sentence "Two companies buying identical capacity can pay five times apart and neither can tell. In every market that works, that gap closes because somebody publishes the price. Nobody publishes this one." [All three of these claims were flagged; see 4.2 and section 12.4.]
- Section 3 "Why the four lines stay blank": (01) "No provider discloses whether unused committed capacity rolls over or is forfeited. The contract says what you owe, never what you lose." (02) "Utilisation visibility is broken across every provider. Reserved throughput bills by the hour whether it is called or not." (03) "It arrives in a billing export as spend. Never as waste. There is no line item for capacity that expired unused."
- Section 4 "What we do": lede "We build the price of compute." Register: "Read-only across a company's AI spend. Produces the four numbers above, in writing, with the method attached." Desk: "Where a commitment is going to expire unused, we restructure it with the provider or place it with a counterparty who needs the capacity. Fee on value recovered." Index: "Every closed transaction is one observation. Enough of them, from enough unrelated parties, and a reference price exists." Then: "The order matters and it is not the obvious one. A venue with no price is an empty room. A price with no venue is still a price - and other people's contracts can settle against it."
- Section 5 "The number, when we have it": slot "$ -", caption "measured across 0 companies - not yet published"; "We will publish this with the sample count beside it, the date it was measured, and the method that produced it. A figure without those three things is an opinion."
- Section 6 ask: "Read my AI bill. Read-only access to your billing, scoped to cost and usage, revocable in one click. Thirty days. You get the four numbers in writing. No obligation, mutual NDA if you want one." Input "work email", button "Send". Fine print: "We reply by hand, usually the same day."
- Footer: Istanbul / Token and Exchange / hello@exchangeof.ai.
[LAND; SP1]

The empty number slot is deliberate: "Bunu doldurmuyoruz, çünkü doldurulmuş bir rakam yalan olur" - filling it would be a lie; it visualises the rule "do not claim to operate what you do not operate" [SP1 section 4]. Two variables fill it later (`MEASURED`, `COMPANIES`).

### 4.2 Site plan v2 (CURRENT for the marketing site as built; PARTLY SUPERSEDED by the app landing page in 4.4), 27 Aug 2026 [SP2]

"Supersedes `site/PLAN.md`." Premise: "nobody arrives here by accident. Every visitor was sent - by a hand-written email, a warm intro, or a federal docket - and arrives to check whether you are real. The site is a credential, not a funnel." The page has one job: "Convert a named person who already has a reason to look you up into a reply."

Twelve defects found in the prototype (the first, third, and last matter for any deck that reuses the dispersion chart or the three facts):

| # | Severity | Defect | Fix chosen |
|---|---|---|---|
| A | Fatal | "Nobody publishes this one" is refuted by one search: posted H100 rates are published by several aggregators, and Silicon Data (SDH100RT, Bloomberg) and Ornn (OCPI) publish series | Replace with the posted-versus-transacted distinction (see section 11). The CFTC quote used for it was itself marked UNVERIFIED in doc 12 and must be re-verified verbatim first |
| B | Fatal | The page timestamp was `new Date()` (every visitor sees an observation stamped to their own load) | Build-time constant |
| C | Severe | The range $2.19-$11.06 and "5.05x dispersion" is on doc 12's do-not-publish list (marked UNVERIFIED there) while `INDEX.md` calls it [HARD]; doc 12 governs. It was also rendered in amber | Rebuild from underlying observations and publish the method; keep it out of amber because posted rates are not transacted prices |
| D | Severe | 18 plotted points but "9 providers" in the caption | Marks rendered = n, from the same array |
| E | Severe | Central sentence invisible without JavaScript | Server-render the final state |
| F | Severe | No social metadata | Build-time OG images carrying observation date and sample count |
| G | Moderate | Google Fonts request contradicts a data-handling pitch | Self-host |
| H | Moderate | Chart inaccessible | `role="img"` plus a visually hidden table |
| I | Moderate | Form hands off to `mailto:` and keeps no record | Real endpoint, honeypot, no CAPTCHA |
| J | Minor | No print stylesheet | Add one |
| K | Minor | Footer names a company that does not exist yet | People and a city; `/legal` discloses pre-incorporation |
| L | Severe | Facts 01 and 02 are an uncited vendor claim (Finout) stated as universal negatives ("No provider...", "every provider") | Replace with named, dated, provider-specific facts: Bedrock Provisioned Throughput bills hourly regardless of use (documented by AWS); the Azure reservation-exchange threshold of 1 Feb 2027 is in Microsoft's own exchange-and-refund policy |

What survived untouched: the four blank lines as the hero; the empty number slot ("It ships empty"); amber reserved for live figures; the LIGHT|DARK monospace switch; no cookie banner; no logo strip, testimonials, "trusted by", or pricing page; uppercase mono section labels [SP2 section 2].

Routes: `/` / `/method` / `/security` / `/legal` / `/notes` (with `rss.xml`, `sitemap.xml`, OG images, `.well-known/security.txt`, a plain 404). Stack: Next.js 16.x, static, Tailwind v4, a small set of shadcn primitives, self-hosted fonts, MDX notes, strict CSP with no third-party origins (target: securityheaders.com A+). The marketing-copy lint (a string denylist) and a "no bare number outside `<Figure>`" rule are build gates. Launch notes planned: (1) H100 posted-rate dispersion with method (W4), (2) the CFTC letter as filed with its source table (W7), (3) a second capture a month later. Cadence sentence (final): **"We publish when a measurement changes or a document is filed. Not on a schedule - a publishing calendar would only tempt us to fill it."** Definition of done includes Lighthouse >= 99/100/100/100, homepage <= 60 KB, zero third-party requests, correct with JavaScript disabled. Freeze: after Friday 25 Sep 2026, only `data/` and `notes/` change until 23 Oct. Site hours: 12-16 h over a weekend outside the sprint, 2 h (W3 capture), 4 h (W4 publish), 1 h (W7), all CF [SP2 sections 4, 7, 11, 12; WEB README].

Answered 27 Aug: entity incorporated? No. Named human on `/security`? Yes, Çağan Çalışkan with a real alias (recommended). `exchangeofai.com` redirect? "Not yet" - promoted to a launch blocker. Turkish version? No (English only, `lang="en"`). Cadence sentence written [SP2 section 13].

### 4.3 What the marketing site says today (28 Aug build) [WEB]

- Hero H1 unchanged: "Four numbers your finance team does not have." Lede: "Companies are committing to AI compute the way they once committed to power and shipping - and there is no reference price for any of it. We measure what a company actually contracted, when it expires, and how much of it will die unused." Buttons: "Read my AI bill" and "How a figure is produced".
- Verdict line: "Almost nobody can fill this in. It is not a competence problem. Classical reservations are well instrumented and the AI commitments are not; each provider exposes a different part of the answer in a different place, and nothing reconciles them into four numbers a board will accept."
- Replacement paragraph for the dispersion section: "Posted rates are published. Several sites publish them, they are administered by the sellers, and they disagree with each other. What is not published anywhere is what companies actually pay under committed contracts - and that is the price a CFO has to defend to a board, the price that turns a committed rate above market into a provision question, and the price a futures contract would have to settle against." (Appears in SP2 section 6 and in the built page.)
- Footer perimeter line, verbatim: **"Exchange of AI does not operate a trading venue, does not publish an index, and holds no client funds and no credentials with write access."** Three denials "all currently true, all independently checkable".
- `/legal` perimeter headings: Broker, never dealer / No trading venue / No index / No custody / No instrument / No write access. Notable sentences: "The rule is: solicit, route, never make"; "It is worth saying plainly that we intend to build one" (an index); "We are not licensed or registered with any financial regulator, in any jurisdiction, and we do not hold ourselves out as being."; "Nothing on this site is an offer, a solicitation, a price quotation, or investment advice."
- Contact block names "Çağan Çalışkan - Mehmet Buğra Alageyik, Istanbul, hello@exchangeof.ai"; `/security` lists a named contact for security and data protection. `/security` also states the standing objection answer ("you are two people in Istanbul - what happens to our data?").

### 4.4 The product's own landing page (CURRENT as of Oct 2026) [APP `messages/en/landing.json`]

This is the app's public front door, after the pivot to the assignment market (Round 3, 10 Oct 2026). Copy, verbatim:
- Title "Exchange of AI". Tagline: "For finance and platform teams, people and small companies, and AI providers."
- Lede: **"Transfer the AI commitment you won't use. Your provider signs off."**
- "We are never a party to a transfer, and never hold keys or money."
- How a transfer works: "Offer it - Pick the commitment and set your price." / "Someone buys it - The buyer presses Buy and answers one sheet." / "The provider says yes in writing - We send the letter; they sign." / "Delivered, then paid - The provider moves it; the seller is paid."
- Who it is for: "People and one-person companies - Sign-up asks whether it is a company or just you." / "Finance and platform teams - Transfer a commitment you won't use, or buy capacity sooner." / "AI providers - Nothing moves without your written consent."
- What we never do: "We never hold your money. We never ask for or keep your keys or credits. Nothing moves without the provider's written consent. We never name a price for you."
- Questions: "Is it allowed by my provider? Only with their written consent. We send them the letter, and nothing moves until they sign." / "Who holds the money? A licensed payment provider holds it. The seller is paid after delivery. We never hold it." / "What does it cost? The seller pays a share when a transfer completes. Nothing is charged before that." / "Can a person join? Yes. When you sign up, choose 'Just me' instead of a company." / "Where do prices come from? From completed transfers, entered in the index. The method page shows how each price is built."
- Closing: "Bring the commitment you won't use." Weekly email: "Get new published prices by email on Mondays." / "One email a week. Stop it any time." Also "Request access", "Join the waitlist", "Not ready for an account?"
- Note the shift: the August site led with measurement ("four numbers"); the October app leads with the transfer. Both are live-able positions, but the deck must choose one lead. The 7 Sep pitch note recorded in D19 section 10 says: "The transfer frame is the VC-facing headline where the audience thinks in marketplaces; price remains the second beat." Open question 15.4 asks which is the lead today.

---

## 5. Team

### 5.1 What the sources say about the people (thin)

- Two founders. Çağan ("Ç", technical): "writes all the code" [YC header]; named Çağan Çalışkan on the site contact and `/security` [WEB]. The cofounder ("CF", "one non-technical cofounder") owns sell, desk, brand, legal and (with Ç) story [YC section 1]. The site's second named person is Mehmet Buğra Alageyik; the corpus never connects "CF" to a name.
- Headquarters: Istanbul. Both founders are Istanbul-based per the footer and `/legal` ("operated from Istanbul by two people").
- Founder pay in the model: $2,500 per month each until the seed [OP "How to read this"]; the model's M1 people cost is $5,000 for 2 heads (FM). "That is not a typo and it is not a flex; it is what makes a nine-month unmonetised measurement phase survivable." [OP]
- The founder-log has six open questions that the corpus itself says are answerable now and were not answered at the time of reading: (1) who are you, the two sentences that put you next to this problem; (2) who your cofounder is, how long you have known each other, what they built, how equity was split; (6) whether Istanbul helps or hurts, "the real answer, not the diplomatic one". Questions 3, 4, 5 (the starting moment; why AI tokens and not something else; what you know that most people building AI infrastructure do not) were meant to fill in over time [FLOG]. The log shows one blank template entry dated 2026-08-27. Instruction: "Hikâyeyi 6. haftada bundan yazacağız" - the founder story is to be written from the log in week 6. Rule: "write verbatim, in the language it was said; no milestones; never edit the past" [FLOG "Üç kural"]. Therefore the sources contain no founder biographies, prior companies, education, equity split, or advisors by name. Do not invent them. Open questions 15.3.
- Staffing model cited: SF Compute hires "financial systems engineers" alongside kernel engineers; the corpus uses this as the template for a venue-as-fintech hiring profile [OP 2.3].

### 5.2 How the two founders divide work (CURRENT during the 8-week sprint) [YC section 1]

| Track | Owner | Never touched by |
|---|---|---|
| Build: connectors, normalisation, forecast, spread engine, PDF, demo | Ç | CF, "including 'just this one copy change'" |
| Sell: list, outbound, calls, NDAs, credential handover, readouts, references | CF | Ç, except as the technical voice on a call CF has already booked |
| Desk: the 30-name desk list, counterparty search, provider consent, papering the first print | CF | Ç. Desk delivery never draws on build hours |
| Brand: name, domain, one-page site, the letter's published register | CF | Ç provides zero hours |
| Legal: counsel selection and engagement, the marketing-constraints policy, entity | CF | n/a |
| Story: the source table, the CFTC letter, the number, the application, the video | Ç drafts the source table and the number; CF drafts the letter and the application; both sign off | n/a |

One shared artefact: a single spreadsheet, five rows, updated Fridays: emails sent / calls held / tenants connected / reports delivered / days to CFTC filing. "Nothing else goes on it." [YC section 1]

Never-do rules: Ç never spends an hour on landing-page CSS, logo, colour, font; never builds a connector no partner asked for; never builds a dashboard before a PDF; never takes a sales call CF has not qualified; never refactors ("Nothing in this codebase needs to survive January"). CF never waits for product to start selling; never promises a feature ("The only promise is: four numbers, in writing, in thirty days, free, read-only, revocable in one click"); never uses a forbidden phrase in any channel "including WhatsApp"; never negotiates price during the free assessment; never books a meeting Ç must attend without three business days' notice [YC section 1].

Rituals: Monday 09:00, 30 minutes, standing (each founder states the one thing that ships, the one thing that could block it, what they need). Friday 17:00, 45 minutes, seated (the five numbers; a live ship review; one decision: what is being cut next week - "Every Friday cuts something"). A five-minute 18:00 call only if something is on fire. Decision rule: the track owner decides immediately and the other implements without relitigating; on direction, "whichever option produces a falsifiable fact soonest" - "not the better option, the faster-to-be-proved-wrong one". Direction is not reopened before 24 Oct. One day off per week: "Take the Sunday - every week, both founders, non-negotiable" [YC sections 1, 6 R5, R9].

Sprint ownership sheet (27 Aug): Ç has 6 items (repo, OpenAI + Anthropic Admin API connectors, commitment-terms form, ingest idempotency, CI marketing lint, CFTC docket reading); CF has 8 (120-name list, 40 emails, two counsel, marketing policy, standard pack, signing-entity question, desk open, smallest-deal discipline). Rule: every line needs a name; "'Ikimiz' (both of us) is not a name"; a task with two owners has none. If CF cannot take all eight, the one-person cut keeps in order: counsel (CF3+CF6), desk emails (CF7), repo and two connectors (Ç1+Ç2), marketing policy (CF4); defers the list to 40 names, the standard pack, the terms form, the docket read; and explicitly accepts "three and a half facts" instead of five. "Counsel and desk" cannot be dropped in any cut [ATAMA]. (Lightly paraphrased from Turkish.)

### 5.3 Planned hires (see section 7 for the full plan)

First hire is a founding engineer at M2. "No hiring" in the 8-week sprint: "not a frontend contractor, not a designer, not an intern. The first hire before product-market fit is a management job neither founder has time to do" [YC section 4].

---

## 6. Governance

### 6.1 The conflict governance exists to solve

"T&E intends to operate a venue and publish the index that prices what trades on it. That is the conflict CFTC Appendix C and IOSCO Principles 3 and 5 both single out" [OP 1.1]. Also the desk's incentive: "The desk's own hunger for prints is a conflict - it earns fees on slices and publishes their prices" [D20 section 9, line ~254]. Retrofitting governance onto a benchmark already in use "is expensive, visible, and reads as remediation", so it is written while the company is two people [OP 1.1].

### 6.2 Month-one governance artefacts GOV1-GOV4 (PARTLY SUPERSEDED on GOV1 timing; see 6.3) [OP 1.1]

Named GOV1-GOV4 (not G1-G4) because doc 04 already uses G1-G4 for the four capability grades.

| # | Artefact | Owner | Due | Content |
|---|---|---|---|---|
| GOV1 | Index entity separation plan | Founder + US counsel | M1 | The incorporation path for **T&E Benchmark Administration** as a separate legal entity, "not a division", with its own accounts, staff, systems and an independent chair, plus the trigger: the first published index point. "A dated plan in month one, an entity before the first published index point. Not before the first print" |
| GOV2 | Oversight committee charter | Founder + US counsel | M1 | Composition: a majority independent of both the venue and the contributor panel (doc 04 section 8.4 requirement); at least one member with no economic interest in venue volume; a documented right to reject a methodology change, exercised in writing and minuted. The buy-side / sell-side / independent-chair split is this document's own choice |
| GOV3 | Information-barrier policy | Founder, then Risk and Compliance lead (M13) | M1; tested annually from the first print | Named roles on each side, access-control lists enforced in the systems rather than by convention, a written escalation path, a logged annual test |
| GOV4 | Employee-trading prohibition | Founder | M1; signed on joining | Covers compute derivatives and any instrument settling against the T&E Index, binding on both entities, reaffirmed annually. CFTC Appendix C names "lock-downs, prohibitions against derivatives trading by employees". "The cheapest credibility asset available before anything is filed with any regulator" |

Sits alongside the one-page marketing-constraints policy (6.5) as "the four one-page documents that a month-one company can write and a month-thirty company cannot write cheaply".

### 6.3 Later positions on the index administrator (SUPERSEDING GOV1's trigger) 

- D20 (14 Sep): "the administrator is a separate governed entity from month one"; "Index administrator: the separately governed entity that receives evidence packs and publishes - 13 Tension 5, month-one governance artefact". BRIEF section 8: "The administrator is a separate entity from month one."
- D19 section 3 Phase C: Phase C is defensible "to the extent that the registry is multi-provider and the index is separately governed before any provider asks for it. That is why 13 Tension 5's index-entity separation is a month-one governance artefact rather than a Layer 3 one."
- YC section 7 "If YC says yes": start "immediately" the index entity separation - "a separate legal entity, an oversight committee with at least one member holding no economic interest in venue volume, information barriers, and a written employee-trading prohibition".
- Conflict: OP (26 Aug) sets the entity trigger at the first published index point; D19/D20/BRIEF (14 Sep) say month one. The later documents govern. But no entity of any kind exists (1.3), and the shipped site says no index is published. A deck must not claim a separate administrator exists. Open question 15.1.

### 6.4 Decision rights (OP section 5; CURRENT in intent, written for the 86-head plan)

- Founder/CEO: pricing, hiring, the perimeter, anything with a regulator on the other end.
- Founder/CTO: schema, architecture, what does not get built.
- Risk and Compliance lead (from M13): "unilateral authority to suspend a seller or block a settlement run - never consensus, never overridable by revenue".
- Head of Compliance (from M25): unilateral authority to halt index publication.
- Listing Committee admits sellers. Index Oversight Committee (external majority) owns methodology and cessation.
- "Nobody has authority to add a field to the ledger that creates leverage, margin, financing, or a holdback past 28 days."

### 6.5 Committees, bodies and cadence

| Rhythm | Forum | Reviewed | Decisions |
|---|---|---|---|
| Daily (once Layer 2 live) | Settlement stand-up, 15 min: financial systems engineer + market ops | Reconciliation breaks, failed runs, imbalance postings, overnight surveillance flags | Block or release the settlement run |
| Weekly | Metrics review, 60 min, leadership | "The twelve metrics", in order. Metric 11 (guarantee losses divided by provision) "read aloud every week". Runway = cash divided by trailing-3-month net burn | Anything under $25k |
| Weekly | Listing Committee, 30 min: risk lead (chair), market ops, surveillance engineer | New sellers, provenance attestations, sanction-ladder transitions | Admit, defer, reject, delist |
| Weekly | Pipeline, 45 min: sales/CS + desk lead | Scans booked and delivered, scan-to-paid cohort, desk pipeline value (target >= 5x trailing-quarter desk revenue) | Deal pricing within band |
| Monthly | Business review, 2 h: leadership + board observer | Financials vs model, loaded CAC and gross-margin payback, NRR, index cell coverage, connector roadmap vs pipeline | Hiring plan, budget reallocation |
| Monthly | Risk and Compliance review, 90 min | Provision adequacy, seller concentration, KYB exceptions, sanctions hits, marketing-copy audit against the constraints policy, incident log | Provision reset, seller caps |
| Quarterly | Board | All of the above plus the thesis watch | Layer sequencing |
| Quarterly | Index Oversight Committee, external majority | Methodology, data sufficiency, complaints, contributor conduct, cessation readiness | Methodology changes, publication halts |
| Quarterly | Pre-mortem re-read, 60 min, whole company | The eight pre-mortem risks, scored red/amber/green | What to stop doing |

The "thesis watch": one slide a quarter. Pre-mortem risk 8 is that the 2027 Rubin/Hopper stranding never arrives because providers absorb it through renegotiation - "the one risk that is not fully mitigable". Four observables: renewal terms across the Register base, provider public pricing moves, neocloud utilisation and pre-commitment rates, and the ratio of Layer 1 plays ending in restructure versus write-off. If three of four move against the thesis for two consecutive quarters, the exchange thesis is re-underwritten at board level and Layer 2 hiring throttles to the bear curve. "Register and Desk remain a real company at a $10.2M run-rate. That is the bear case, and it is not a failure case." [OP section 5]

### 6.6 External oversight (structural, not optional) [OP section 3]

- Index oversight "must be external - structurally": CFTC Appendix C expects third-party index providers to carry safeguards including lock-downs and bans on employee derivatives trading; IOSCO P5 requires an oversight function with genuine challenge. Build a committee with a majority of external members: one buy-side, one sell-side, one independent chair, plus external assurance at $10.5k per month from M29.
- Benchmark harness: grade-floor sampling runs under UK AISI Inspect via OpenBench, "the Henry Hub incorporation-by-reference pattern", so the index is insulated from "the charge that we grade to our own book".
- Providers: D19 rung 4 of the offer ladder is "a seat on the index oversight committee" (one seat per provider, providers never a majority, no provider sees another's input data, they cannot administer their own price). Committee "constituted with the first provider seat offered" in M10-M12 (Jun-Aug 2027) in the 12-month plan [D19 sections 4, 9].
- Index-related separation rules that became product invariants: desk staff are prohibited from trading; T&E never acts as principal; related-party prints are excluded from the index; an unflagged series point needs at least five arm's-length transactions from at least three unrelated pairs, no pair above 40%, no contributor above 30% (all [EST]) [BRIEF sections 6, 8; D20].

### 6.7 Marketing-constraints policy (CURRENT; listed here because it is the first governance document)

One page, both founders sign, dated, "binding on every channel including private messages". Text lives in `07-go-to-market.md` section 7.3 ("do not improve it"). Signing is "before a single email goes out" [ATAMA CF4, WK1 item 13]. Reasoning: "We lose the Howey analysis on our own marketing copy, not on our structure." Audited monthly [OP principle 5; YC section 1].

### 6.8 Advisory board plan [OP section 4] (CURRENT intent; nothing in the sources says any advisor is recruited)

Five profiles, "recruit for the unblock, not the logo"; paid in advisor equity on a two-year vest with a one-year cliff, not cash; two in place before the seed, all five before the Series A.
1. Commodity-exchange market-design person (has lived through a failed contract launch). Unblocks the ten-gate self-assessment, grade-band definition, imbalance-price calibration, and "why is this not one of the 64% of futures contracts launched 1975-82 that failed" (64% figure untagged in OP; source is doc 04 / Silber).
2. Ex-provider commercial or partnerships leader (AWS, Azure, Google Cloud or a large neocloud; owned a partner programme or marketplace P&L). Validates the Azure CSP path.
3. Payments / money-transmission lawyer (US, fintech-native). Unblocks the Stripe acceptable-use conversation and the never-take-custody architecture.
4. Turkish regulatory advisor (ex-CBRT, SPK, EPİAŞ/EXIST, or a payments-institution compliance head). Note: "With over 60% of Turkish non-adopters citing legal uncertainty as their top barrier" (untagged in OP).
5. FinOps practitioner who owns a $50M+ cloud and AI budget. Unblocks whether the four output numbers are right and the 24.5% [SOFT] scan-to-paid assumption.
Deliberately not recruited: a celebrity AI-lab name ("manufactures the appearance of provider endorsement we do not have") and anyone who trades compute for their own account.

### 6.9 Outsource versus hire [OP section 3]

Test: "outsource anything whose failure mode is a cost; hire anything whose failure mode is the company."

| Function | Decision |
|---|---|
| Legal, US regulatory | Outsource permanently. Model carries $2.03M legal and compliance over 48 months, spikes at M2-3 (the letter), M17-20 (rulebook, KYB, 50-state MTL analysis), M25-27 (benchmark administration, EU BMR) |
| Legal, Turkish | Outsource, retained from M1 (Law 6493 payments/e-money perimeter, MASAK AML, Law 6563/7416, KVK Art. 30 withholding) |
| Legal, commercial | Outsource to about M30, templates after the first twenty |
| Compliance operations | Hybrid: buy KYB/AML tooling, hire the accountable person ("You cannot outsource an accountable officer to a vendor") |
| Accounting and payroll | Outsource: Turkish YMM for statutory books; a US firm for Delaware franchise, federal filings, 83(b)/409A |
| Audit | Reviewed statements from the seed, audited from the Series A |
| Index oversight | Must be external, structurally (6.6) |
| Benchmark harness | Outsource evaluations (UK AISI Inspect via OpenBench) |
| Security audit | Outsource annually: external pen test from M12; SOC 2 Type II observation window months 9-15, report by month 16 (Vanta/Drata); bug bounty from Layer 2 GA |
| Payments | "Outsource. Permanently." Stripe Connect (NMLS #1280479). Building it means a 50-state MTL programme at $1-3M and 18-36 months. If Stripe's risk team declines, the answer is Adyen for Platforms or Trolley, not a licence programme. Alternative tested by month six |

Note a contradiction inside the corpus: YC section 4 says "No SOC 2" in the 8-week window ("Three to six months and five figures for a certificate no partner has demanded"; "Name a start date in month five if a bank asks"), while OP and TEP say SOC 2 Type I at month nine and Type II report at month 16. Different horizons, not a conflict of intent.

---
## 7. Organisation and hiring plan

STATUS: PARTLY SUPERSEDED. The OP plan (26 Aug) is built on the four-layer plan (Register / Desk / Clear / Index) with a venue opening about M19 and a stranding-fee desk. After 7-14 Sep the company's centre of gravity moved to the **assignment market** (transfer of consented slices, doc 20) with the standardised venue deferred to M31 [D06v2 D7, D14]. Role timings that depend on the venue (surveillance, market operations) are therefore later than OP says; headcount totals in the base model were not restated. Details in section 14. The shape of the plan (what kind of person, in what order, why) is still the best statement of the hiring thesis.

### 7.1 Where the team sits

Istanbul is the engineering, data, desk and market-operations base: "that is the plan, not a talking point": $15.3M of people cost over 48 months for a team reaching 86 heads "is roughly what 30 US heads cost, and it is why an eighteen-month unmonetised measurement phase is survivable". Three roles are exceptions, hired wherever the person is: provider BD (counterparties are in San Francisco, Seattle, Mountain View), head of compliance (the perimeter is American), index administration (customers are institutions). "Budget the founder onto a plane roughly one week in six from M12; the travel share of the model's $4.63M other-opex line is not optional." [OP 1.3] (The "eighteen-month" wording in OP 1.3 contrasts with "nine-month" in "How to read this"; see section 14.)

### 7.2 The first nine months: "there is no org"

Two founders; engineers by month 4: 4 heads at M4, 6 at M7, 9 at M10. Everything else is founder work: "sales, the CFTC comment letter, counsel management in two jurisdictions, provider outreach, the Stripe risk conversation, the marketing-constraints policy, hiring, and the first ten design-partner interviews." Two things never delegated: (1) the design-partner conversations ("A founder has to hear that silence thirty times to build the right product"); (2) the CFTC comment letter ("Counsel reviews it; the founder writes it") [OP 1.1].

### 7.3 Three stages of the organisation (OP calls them Phases A/B/C; use "stage" in decks, because "Phase A/B/C" now also names provider-integration depth)

| Stage | Months | Headcount (model) | The company is | Functions that exist | Functions that do not |
|---|---|---|---|---|---|
| A - Measure | M1-M9 | 2 to 8 | "A FinOps product company with a policy agenda that is already brokering" | Engineering, founder-sales, founder-desk (from M0), founder-legal | Compliance, finance, marketing, BD, market ops, index |
| B - Recover | M10-M18 | 9 to 24 | "A software company with a reclamation desk attached" | + Desk as a hired function, Sales/CS, Data/Index, Risk and Compliance (1 head from M13), G&A (1 from M13), Provider BD | Market ops, index oversight, security engineering |
| C - Clear | M19-M30 | 27 to 51 | "A venue with an underwriting book" | + Market Operations, Surveillance engineering, Financial systems engineering, Security, Index administration, Head of Compliance | "A trading desk of our own (never), a market-making book (never)" |

Founder-desk is a stage A function: one closed brokered trade within eight weeks "does not require software, data or a hire - it requires a phone" [OP 1.2; YC section 0 fact 5].

Gates between stages (restated as hiring gates):
- A to B: 3 design partners live and reporting a stranding number; the comment letter filed and public; a Layer 1 play executed end to end at least once. Split: the print (a closed brokered trade, expected inside eight weeks) versus the collectable success fee (needs a signed, frozen baseline). "Gate on the print; invoice on the baseline."
- B to C: >= 10 paying Register customers; >= $45M spend under management; >= 1 desk engagement closed with documented recovered value; the venue rulebook drafted; a KYB programme "a bank would recognise". "These are the seed-round gates from the financial model" [OP 1.2].

### 7.4 Headcount by function from the financial model (derived by me from `financial-model.csv` Section 5, base scenario, end of month; this is the plan of record behind OP)

| Month | Engineering | Data/Quant/Index | Desk | Sales/CS | Risk/Compliance/MktOps | G&A/Finance/People | Total | People cost, USD per month |
|---|---|---|---|---|---|---|---|---|
| M1 | 0 | 0 | 0 | 0 | 0 | 0 | 2 | 5,000 |
| M4 | 2 | 0 | 0 | 0 | 0 | 0 | 4 | 14,507 |
| M7 | 3 | 0 | 1 | 0 | 0 | 0 | 6 | 23,688 |
| M10 | 4 | 1 | 1 | 1 | 0 | 0 | 9 | 38,377 |
| M12 | 4 | 1 | 2 | 2 | 0 | 0 | 11 | 47,275 |
| M13 | 6 | 2 | 2 | 2 | 1 | 1 | 16 | 79,920 |
| M18 | 8 | 3 | 3 | 5 | 2 | 1 | 24 | 120,735 |
| M24 | 12 | 4 | 4 | 9 | 4 | 2 | 37 | 216,001 |
| M36 | 20 | 8 | 7 | 17 | 7 | 4 | 65 | 534,554 |
| M48 | 26 | 10 | 9 | 24 | 9 | 6 | 86 | 902,250 |

(The founders are the 2 heads at M1 and are not in the function columns. Model: M1 = Sep 2026, M48 = Aug 2030 [BRIEF section 11].) Bear and bull scenario totals exist in the CSV (BEAR 42.3 and BULL 101.1 heads at M48). Headline totals the OP prose states: 2 at M1, 11 at M12, 37 at M24, 65 at M36, 86 at M48; $15.3M people cost over 48 months [OP]; total 48-month spend $31.76M and operating expense $22.64M (so people = 68% of operating expense and 48% of total spend) [OP 2.8, "The FX gap"]; implied average fully loaded cost per head about $60k at M13 and about $126k at M48 [OP "How to read this"]. All untagged except where a band is [EST].

### 7.5 The hiring sequence (OP 2.1; "Model line" is the function in the model)

| # | Role | Hire at | Why that month |
|---|---|---|---|
| 1 | Founding engineer, connectors and normalisation | M2 | "The connector matrix is the product. Nothing else can start." |
| 2 | Founding engineer, platform and forecast | M4 | The stranding forecast must be calibrated before anyone is shown a number |
| 3 | Desk lead (reclamation) | M7 | First revenue in the model is M7; Layer 1 is "the bridge if YC does not land" |
| 4 | Data/index engineer #1 | M8 | Price panel starts M10, publication M24-M26: "a 14-16 month lead time that cannot be compressed" |
| 5 | Founding AE / solutions seller | M9 | Founder-sales caps at about 1.3 effective reps |
| 6 | Connector engineers #3-4 | M7, M10 | "Deals are won or lost on whether the prospect's connector exists" |
| 7 | Desk consultant #2 | M12 | 0.8 engagements per month per FTE |
| 8 | Engineering lead / staff platform | M13 | Team goes from 4 to 8 between M13 and M16; someone must own the schema |
| 9 | Risk and Compliance lead | M13 | The legal line spikes at M17-20 |
| 10 | G&A / finance ops #1 | M13 | 16 heads, two entities, TRY/USD payroll |
| 11 | Financial systems engineer #1 | M13 | Ledger must be reconcilable before the first cleared lot at M19 |
| 12 | Provider BD lead | M15 (now: when two providers are past stage 2) | 9-18 month cycle |
| 13 | Surveillance / verification engineer | M18 (now: with the standardised form) | Panel hits 150 routes at M18, first seller lists M19 |
| 14 | Market operations manager | M20 (now: with the standardised form) | Someone must run the listing committee and it cannot be an engineer |
| 15 | Financial systems engineer #2 | M20 | Settlement and guarantee accounting cannot be one person deep |
| 16 | Security engineer | M22 | "We hold read-only credentials into every customer's billing surface. One incident ends Layer 0." |
| 17 | Index / benchmark administrator | M25 | External assurance starts M29; administrator predates it |
| 18 | Head of Compliance | M25-28 | "The Series A gate. Compliance stops being the founder's job here." |
| 19 | Controller / head of finance | M25 | Guarantee reserve and loss provision become audited numbers |

### 7.6 Role profiles and compensation bands (all compensation figures [EST] in the source)

Istanbul figures are fully loaded USD per year (including employer SGK, severance accrual and the 13th-month convention where it applies); San Francisco figures are cash base only, excluding equity [OP "How to read this"].

| Role | Istanbul / SF band [EST] | Profile (one line) | "Too early / too late" |
|---|---|---|---|
| Founding engineer, connectors (M2) | $45-62k / $175-215k base | Data engineer who has integrated hostile third-party billing APIs; cares about restatement, backfill and pagination; does not need ML | Too late: founders write throwaway connectors and the schema, the company's real asset, gets designed by a deadline |
| Founding engineer, platform and forecast (M4) | $48-65k / $185-230k | Backend generalist with statistical literacy; "refuses to ship a point estimate without a band" | Too late: first ten reports go out uncalibrated; the baseline a 15% success fee rests on becomes indefensible |
| Desk lead (M7) | $50-68k + 10-20% variable / $155-195k + variable (variable is split, see 7.7) | "Not a salesperson": a cloud procurement or FinOps practitioner who has sat on the customer side of an enterprise-agreement renegotiation | Too early (for the fee, not the print): no Layer 0 data means no collectable fee |
| Data/index engineer #1 (M8) | $55-75k / $200-255k | Quantitative data engineer; commodity or energy market-data background ideal; must understand why a composite index dies the way BIFFEX died and a route-specific one lives | Too late: "probe data cannot be backfilled" |
| Founding AE / solutions seller (M9) | $40-55k base + roughly equal variable / $135-165k + equal variable | Enterprise seller who runs technical discovery unaided; Turkish market first | Too early: burns the Turkish enterprise list; "perhaps sixty companies in Turkey with a meaningful AI commitment" (untagged) |
| Financial systems engineer (M13, second M20) | $60-88k fully loaded (about a 30% premium over a general backend engineer) / $215-285k | Has built a ledger, payouts system or reconciliation engine; in Istanbul: İyzico, Papara, Param, Paycell, Craftgate, bank core-banking; "Ex-Borsa İstanbul or Takasbank settlement engineering is the ideal profile" | Too late is "the one to fear": ledger on a `balance` column is migrated under regulatory scrutiny |
| Data and connector engineering (M2, M7, M10, M13, M16, up to 8 heads) | $42-60k / $170-210k | "Deliberately unglamorous. Someone who finds a sign error in cache accounting satisfying." Anti-signal: wants to work on the exchange | CAC is $23.2k in Y3, $26.1k with 20% of engineering loaded in; "use the loaded number externally" (untagged) |
| Surveillance / verification engineer (M18) | $58-82k / $205-265k | ML engineer with an adversarial instinct, statistically careful, cost-disciplined | Hard cap $8 per seller-endpoint per day and <= 0.5% of the seller's trailing-7-day notional |
| Provider BD lead (M15) | US $180-225k base + $80-140k variable, weighted to milestones (partner status, consent terms signed) rather than revenue | Ex-provider VP or senior director who ran a partner programme, co-sell or marketplace P&L inside a hyperscaler or large neocloud; second-best: a telecoms wholesale interconnect lead | Cycle 9-18 months |
| Risk and Compliance lead (M13) | $58-80k / $195-255k | Fintech or exchange compliance officer, 4-8 years; the Turkish pool exists because of the Law 6493 payments-licensing wave | |
| Head of Compliance (M25-28) | $95-135k / $250-330k | Ex-regulator, ex-exchange, or ex-benchmark-administrator | "That is not a fine; that is the Layer 3 thesis dying quietly" |
| Engineering lead / staff platform (M13) | $70-95k / $230-290k | Owns schema, review discipline, on-call | |
| G&A / finance ops #1 (M13) | $38-52k / $130-165k | Two entities, TRY/USD payroll | |
| Market operations manager (M20) | $45-65k / $140-180k | Listing-committee secretariat, seller queue, dispute intake | |
| Security engineer (M22) | $58-82k / $205-255k | Post-Type-II control ownership, key management | |
| Index / benchmark administrator (M25) | $72-98k / $205-265k | Methodology, cell coverage, oversight papers, cessation policy | Publishing without one fails IOSCO P5 on day one |
| Controller / head of finance (M25) | $52-72k / $175-215k | Audited statements, guarantee reserve, revenue recognition, FX | |

The Financial-systems-engineer rationale also states the idea behind the whole company's staffing: "a compute venue is a fintech with an inference problem, not an infrastructure company with a billing screen" [OP 2.3]. Five interview questions are listed (idempotent webhook handler without a distributed lock; where FX crosses in a double-entry system; what breaks if you allow UPDATE on a journal table; reconciling against a source that restates for three days; close process).

Provenance of the signals behind roles: "An audit of 17 relay services found 45.83% failed model-identity verification" (untagged; OP 2.5); "LLMmap/MET agreement is only 74.1%" (untagged; OP 2.5 table); probe cost per seller-endpoint per day $0.39-$1.04 steady state (G1 $1.043, G2 $0.606, G3 $0.390, G4 $0.791), up to $1.71 per day with amortised forensics; $911k of probe inference across 48 months (untagged; OP 2.5, from `05-prd.md` 4.2).

### 7.7 Desk compensation design (an example of governance by pay)

The obvious plan (pay the desk a share of gross recovered value) "is wrong in a way that does not show up for two years": every dollar Layer 1 restructures in place is a dollar that never clears on the venue; the desk recovers roughly 55% of stranded exposure bilaterally (untagged here). A desk paid purely on bilateral recoveries has "a standing, rational, individually-correct incentive to keep flow off the venue... precisely how a broker-owned exchange dies". Rule: split the variable component between recovered value and venue-routed volume so the desk is indifferent to where a deal clears; both limbs pay comparably per dollar of customer value; the routing rule is non-discretionary (volume problems go to the desk, price problems to the venue; the `routing_signal` field); introduce the venue limb before the venue exists (from about M20). The desk lead's plan is written with the split from the M7 offer letter. The cost consequence is unquantified until the first five desk engagements produce a close rate [OP 2.2 #3; references corrections A6 and A4 in doc 06]. After the pivot the same logic applies to the assignment market: desk fees are 10% of face value on success (see D20; `PROJECT-BRIEF.md` section 7).

### 7.8 Compliance: when it stops being the founder's job (twice)

M13: Risk and Compliance lead, who "owns the machine, not the perimeter" (KYB programme and vendor, MASAK AML, sanctions and PEP screening, rulebook draft, marketing-constraints policy as an enforced control, SOC 2 evidence trail). M25-M28: Head of Compliance, because the company starts publishing a benchmark third parties settle against and underwriting delivery from a reserve; "the founder reads the statute" stops being a defensible governance answer to a Series A investor, an anchor institution, or a regulator. External index assurance starts at $10.5k per month from M29 [OP 2.7].

### 7.9 FX exposure (named gap)

The financial model has no FX exposure model despite a TRY cost base against USD revenue; "the biggest omission on the cost side". Owned by the controller from M25 with a written policy, and by the founder as a quarterly agenda item until then. "A 25% TRY move against an unhedged people line that is 68% of operating expense ($15.30M / $22.64M) and 48% of total 48-month spend ($15.30M / $31.76M) is a larger number than the entire delivery-guarantee provision." [OP 2.8]

### 7.10 What the plan assumes about a hire's job (founder hiring policy, short)

- Hire for the failure mode of the company, outsource for the failure mode of a cost (6.9).
- Connectors are customer acquisition: "in a FinOps product, building connectors is customer acquisition" [OP 2.4].
- Anti-signal for infrastructure engineers: wants to work on the exchange.

---

## 8. Operating plan: runbooks, principles, tooling (STATUS: PARTLY SUPERSEDED; the runbook shapes still apply to the transfer market, some steps are replaced)

### 8.1 Six operating principles [OP section 8] (CURRENT in spirit; wording is useful for decks and investor Q&A)

1. **We refuse cheap inventory.** "A deep discount is a rejection reason, not a win." A liquid venue selects for the cheapest supply and in this market the cheapest supply is stolen (the observed 40-98% grey-market discount band, untagged). "We will never beat a fraud relay on price and must never try. We sell what a relay structurally cannot: recourse, provenance, and a data processing agreement."
2. **Liquidity is a consequence, not a cause.** No subsidising a market into existence, no seeded order book, no market-making, no principal inventory. "What compounds is hedging demand; liquidity follows it."
3. **Measure before you trade.** "Nothing gets listed that is not instrumented." The most likely betrayal is Layer 2 being more fun than Layer 0.
4. **Never touch the money, never touch the key.** One-way doors. "Both constraints are enforced in the schema, not in a policy document, and no revenue justifies an exception."
5. **Write every sentence as if the regulator reads it.** No "lock in today's price", no "your credits appreciate", no returns, no yield, no performance of other participants.
6. **Failure is a price, not a lawsuit.** Automatic imbalance settlement, a guarantee, no arbitration; "we publish the misses". "An institution's credibility is cumulative and is built entirely out of things it published before it had to."

### 8.2 Runbooks (format fixed: trigger, owner, SLA, steps, escalation; "A step never executed is deleted; a step executed from memory is not a runbook") [OP section 6]

Seven runbooks (a-g). Business-relevant content only; step lists are in OP.

- (a) **Onboarding a Layer 0 customer**: first stranding number within 10 business days of kickoff. Credentials are read-only and scope-verified at connect; "A credential carrying write capability is refused at the UI" (this is the answer to the CFO's security question, "and it sells"). Reconcile to the customer's own invoice; a break over 2% blocks the report. Commitment terms are entered by a human reading the Order Form (no provider exposes them by API) and marked unverified until a second human confirms. Output: the four numbers with data-quality labels, completeness percentage and methodology version.
- (b) **Stranding assessment end to end**: 15 business days; no dated commitment means no stranding and no product ("protecting the scan's meaning matters more than the logo"); forecast on a pinned model version with a confidence interval and a date; independent recompute, a discrepancy over 1% blocks delivery; present one number to the CFO, the timeline to FinOps, price-per-capability to the CTO.
- (c) **Executing a Layer 1 reclamation deal**: 10-16 weeks to invoice. Freeze a customer-countersigned baseline before work starts ("otherwise we are grading our own homework and the invoice is indefensible"). Order of plays: internal reallocation (2-4 weeks, zero legal risk), Azure reservation exchange (front-loaded because Microsoft's policy says "Starting February 1, 2027, reservations for services supported by savings plans become non-exchangeable except for one final exchange if purchased before that date"; this is model month M6, not M18), OpenAI Guaranteed Capacity re-pointing, Vertex GSU scope change, renegotiation support, provider-consented reassignment last. "We draft, the customer signs." "T&E never touches the recovered value."
- (d) **Onboarding a seller onto the venue**: 15 business days. Membership of $4,000 per year first, as "the anti-adverse-selection device" (not a revenue line). KYB, then a provenance attestation per unit ("the load-bearing step"): accepted = direct provider contract, reseller agreement, owned or leased hardware; not accepted = promotional or startup credits of any kind, capacity from an unnameable intermediary. Price screen against the T&E index for the same grade/region/data class, not provider list price: "A listing 60% below the prevailing T&E index for the same (G,R,D) is stolen inventory"; legitimate acquisition can be about 0.30 x on-demand list. Terms include a 10% performance bond and an audit right. Every seller starts capped for 90 days. (Venue-form runbook; see the note below.)
- (e) **Provider cease-and-desist**: acknowledge in 2 hours, reply within 5 business days, only the founder speaks. "Do not reply, do not post, do not call the provider." Facts are established against four structural defences: never hold credits, never transfer keys, never appear in the token payment chain, Layer 1 is advisory and the customer signs. Customers are told before the provider does. The issuer arc is "hostile, co-opt, compete-and-capture".
- (f) **Delivery-failure claim**: automatic settlement T+1, guarantee make-whole 5 business days, forensic 15 business days. "Settle first, argue later" (the Nord Pool mechanism); losses post against the provision, not revenue; the sanction ladder is public; if cumulative losses exceed cumulative provision for two consecutive quarters, stop listing new sellers. (Venue-form runbook.)
- (g) **Security incident**: triage 1 hour, customer notification within 24 hours of confirmed exposure, blameless review within 5 business days. The real blast radius is that T&E "holds read-only credentials into the billing surface of every customer". Supply-chain threat cited: a compromised CI pipeline shipped backdoored gateway releases that "harvested AI provider keys across ~2,488 corporate domains and ~434,000 pipeline runs" (untagged; also ~153 GB exfiltrated, TEP section 10).

Note: runbooks (d) and (f) and part of (c) were written for the standardised venue. The assignment market replaces the quality-substitution surface (the provider delivers, so there is no seller-endpoint surveillance) with a smaller one: attestation, consent, controls A1-A8 [D20 section 8; BRIEF section 8]. The $4,000 membership and the 10% bond are not restated in D20; treat them as venue-form items.

### 8.3 Tooling (OP section 7; the app was built differently, see 8.4)

OP chose a small, single-language stack "for one reason: a small team cannot afford to operate two of anything": Python/FastAPI backend, TypeScript/Next.js frontend, one PostgreSQL primary with financial constraints in the database, a Postgres queue ("Do not run Kafka. A nightly-batch problem wearing a costume"), Stripe Connect for payments, UK AISI Inspect via OpenBench for evaluations, Vanta or Drata for SOC 2 evidence, HubSpot for pipeline but with the fee baseline kept in the company's own database ("The fee baseline never lives in a CRM"), git-versioned Markdown for runbooks.

### 8.4 What was built instead (CURRENT facts about the product's operating stack, from the build plan)

TypeScript end to end (Next.js 16, React 19), Postgres 17, Drizzle, Better Auth, English and Turkish [memory note on the project; APP CLAUDE.md]. Founder answers 11 Oct 2026: hosting = Vercel + Neon Postgres (founder creates accounts and hands over keys); identity vendor = Sumsub (KYC, KYB, liveness, screening); signatures = first-party simple e-signature now, qualified only where counsel requires; payment model = "marketplace split, T&E instructs" (processor safeguards funds; collect on consent, hold, release within 28 days, refund; fee invoiced apart, never netted); payments routed by book and payee residency (TR to TR in TRY via iyzico; USD via Stripe Connect); invoicing via Stripe Invoicing and Paraşüt; region EU Frankfurt for hosting [APP plan, Round 4 founder answers and stage A design]. All real vendors are behind adapters and mocked until accounts and legal entities exist; `docs/connect-list.md` has 49 rows tracking each connection mock to live [memory: connect list; plan file]. This is relevant to a business reader only as "the product runs end to end on sandboxes; nothing is live with real money".

---
## 9. The 8-week YC roadmap (31 Aug - 23 Oct 2026)

STATUS: the plan of record for the sprint; the first print and several details were reframed later (see 9.8 and section 14). The corpus does not record what actually happened in the sprint beyond 4 Sep; see section 15.

### 9.1 Frame

- Title: "The 8-Week Roadmap to YC-Ready". Governing strategy: `diger/01-V3-the-flywheel.md`. Covers Monday 31 Aug - Friday 23 Oct 2026. Team: Ç and CF. Starting position: zero code, zero brand, zero customers, zero revenue, zero entity [YC header].
- Hard external date: CFTC docket CFTC-2026-1850 closes 20 Oct 2026; "We file 13 October" [YC header]. (Docket number, RIN 3038-AF77 and FR citation 91 FR 54259 are quoted throughout; the site plan says doc 12 section 3 item C marks the docket details unconfirmed - verify before any public use. See 12.4.)
- Before anything: confirm the exact application deadline for the YC batch on ycombinator.com; every date is anchored to submission Friday 23 Oct; "the CFTC filing date does not move, so weeks 1-6 absorb the compression" [YC header]. The batch targeted is not named anywhere.
- "A strategy document is not traction and must never be sent to YC." The eighteen internal documents total about 177,000 words (YC section 0: "~177,000-word teardown"; untagged). "A partner reading a ~177,000-word teardown from a pre-product team concludes the team writes instead of shipping." Five things leave the building: the product, the reports, the number, the letter, the application.

### 9.2 The definition of done: five facts, each true or false on 23 Oct [YC section 0]

| # | Fact | How it is falsified |
|---|---|---|
| 1 | Three companies have handed us read-only access to their AI billing surface, data is flowing, and each has received a written report with four numbers | Count tenants with >= 30 days of ingested history and a delivered PDF. "A signed NDA with no credentials is zero." |
| 2 | One hard number exists, computed bottom-up from those companies' own data: "We read the AI bills of N companies. They hold $X of committed AI spend they are on track not to consume. The nearest tranche dies on date D." | Every term traceable to a source line; if extrapolated from a market estimate "the number is void" |
| 3 | The CFTC comment letter is filed, on the public docket, under the company's name, with a tracking number and permalink | "Filed by an individual with no entity and no title does not count" |
| 4 | A working product can be shown to a stranger in 90 seconds: connect, four numbers, expiry calendar, PDF | A stranger operates it unaided while you say nothing; a recorded walkthrough plus a live instance both exist |
| 5 | One closed brokered trade, any size - the first print. Two counterparties, an agreed price, the provider's written consent for that transaction, documentation good enough to enter the index as an arm's-length transaction | "Both sides signed, or it did not happen. An LOI is not a trade." Internal reallocation inside one customer is real desk revenue but not a print |

Why fact 5 matters: it moves the pitch from "we measure things" to "we cleared a trade and published the price." It "does not require software": "it requires a phone, a stranded commitment, a counterparty who needs capacity, and the provider's written consent for that one deal" (a commercial conversation, not a policy change), so desk outreach starts in week 1. "Take the smallest deal that closes." Size is irrelevant; "a $40k reassignment that both sides sign is worth more than a $2M deal still in legal on 23 October" (an illustrative comparison, not a data claim) [YC section 0].

Founder-side refinements written into the plan: attendance of the finance signatory at the readout is the load-bearing part of fact 1; fact 2 needs N >= 6 (below roughly $1M do not lead with it; "a small honest number beats a large soft one"); the 90-second walkthrough and the one-minute YC founder video are two artefacts; track hours-to-close from the first conversation because "isn't this consulting?" is answered only by a trend line (does the tenth deal close cheaper than the first?); a sixth fact (a paying customer) is "upside, not the plan". Explicitly not on the list: revenue, a pitch deck, a venue, an index, a matching engine, a brand system, a funding round, a team [YC section 0].

Note on Delaware: an earlier V3 draft carried "Delaware entity incorporated" as fact 5; superseded in the same revision; "if any document still shows that version it is stale - this document is the operating plan and it governs" [YC section 0].

### 9.3 Week by week [YC section 2; metrics are targets, not results]

| Week | Theme | What ships Friday | Metric | Failure signal |
|---|---|---|---|---|
| 1 · 31 Aug-4 Sep | Foundations, counsel, forty conversations | Ç: repo, Postgres, OpenAI + Anthropic Admin API connectors, commitment-terms form, CI marketing lint, CFTC docket read (23 questions; 12 selected). CF: 120-name target list; 40 emails; two counsel retained; marketing-constraints policy signed; standard pack drafted; signing-entity question to Turkish counsel; the desk opened (30-name list, 15 desk emails) | 40 emails, >= 6 replies, >= 3 calls booked; desk: >= 1 stranded commitment with a named expiry | Fewer than two replies from forty emails = a copy signal; or no US firm commits to an early-October turnaround |
| 2 · 7-11 Sep | First partner connected | Partner #1's real production billing data in the system; four numbers computing ("badly is acceptable, absent is not"). CF: 12 wedge calls, 3 NDAs, 1 credential handover, +40 emails, Stripe risk conversation opened, Azure CSP paperwork started | 1 connected tenant with >= 90 days history; 80 emails cumulative; >= 12 calls | Nobody hands over a read-only key within ten days of a good call: fall back to a signed upload URL and a CSV/Parquet export |
| 3 · 14-18 Sep | T&E Register v0, report #1 delivered | Register v0 (connect, ingest, four numbers, PDF); stranding forecast v0 with a confidence band; price-spread engine v0; report #1 read out in 60 minutes with the finance signatory in the room; partners #2, #3 to credentials; trademark check; letterhead in use | 1 report, 3 tenants connected or in handover, 120 emails | Report #1 consumes more than five days of Ç's time ("a consultancy with a database attached") |
| 4 · 21-25 Sep | First provider conversation; brand and site live | Multi-tenancy hardening, audit log, one-click revoke; scope verification; 90-second demo v1; site live (one page, white, hero = the four blank lines); first provider conversation (Microsoft or a Turkish Azure distributor) leading with the second argument ("a public reference price shortens their enterprise sales cycle"); Azure CSP application; security pack; desk deal #1 with both sides named and provider consent requested in writing | 3 tenants, 2 reports, 160 emails, 1 provider meeting, 1 desk deal at consent stage | "The hardest stop in the plan": zero design partners connected by Friday = building stops Monday, both founders sell five straight days |
| 5 · 28 Sep-2 Oct | Letter drafted, source table built | Source table (every load-bearing claim to figure, primary source, URL, date, sample size); `price_point` table started; cross-tenant roll-up; CFTC letter draft (1,500-2,500 words, answers only the marked twelve questions; "ask for nothing"; "it is not a marketing document"); YC application v0 "every question answered badly" in 90 minutes; scans #4, #5. CME's H100 and B200 rental-index futures list on NYMEX on Monday 5 October, pending regulatory review (a citable event) | Letter drafted; 3 connected + 2 in flight; 200 emails; 3 reports | More than three load-bearing claims fail source verification: re-scope to the questions answerable from own tenant data |
| 6 · 5-9 Oct | Counsel review | Feature freeze Wednesday; time-to-first-number below 72 hours; aggregate number dry run; letter to counsel Monday with three specific questions (registration, overstatement, defamation); cold read by an outsider (analysis or pitch?); signing entity and public business address confirmed (everything filed is published verbatim and permanently); YC application v1 | Counsel comments received; 4+ tenants; < 72 h | Counsel silent past Thursday 8 Oct: escalate by phone, offer a rush fee, engage the second firm; "Filing without a legal review is not one of the options" |
| 7 · 12-16 Oct | File the letter: Tuesday 13 October | CF files via regulations.gov (docket CFTC-2026-1850, document CFTC-2026-1850-0001; title "Request for Comment on the Listing of Compute Derivatives Contracts" and RIN 3038-AF77 in the subject and Re: line; signed PDF on letterhead with a named individual, title, entity; summary pasted in the box); capture the tracking number; Wednesday publish an analytic post; Thursday re-touch about 200 contacts (and the week-4 provider contact and Vectoral); Friday confirm posting. Ç: final 90-second demo, methodology page. Desk deal #1 closed - the first print | Tracking number by 13 Oct; >= 20 conversations re-opened | No tracking number: refile the same day by mail to the Secretary of the Commission (Christopher Kirkpatrick, CFTC, Three Lafayette Centre, 1155 21st Street NW, Washington DC 20581) and by courier |
| 8 · 19-23 Oct | The number, the application, the video | Aggregate number with its methodology note (read hostilely first); demo deployed (a YC partner sees a real product within ten seconds, no signup wall); docket check on 20 Oct; written permissions from each partner (aggregate use + a reference call); video Thursday (one minute, both founders, <= 6 takes); print documented and entered as index input #1; application submitted Friday 23 Oct, not on the deadline | All five facts true and checkable | Number rests on fewer than three companies or lands below roughly $1M: do not lead with it or inflate it; "An inflated number is the one unrecoverable mistake in this plan" |

Margin on the filing: 13 October leaves four clear business days (Wed 14, Thu 15, Fri 16, Mon 19) before the 20 October receipt deadline, which is "an unqualified receipt deadline, not a postmark deadline" [YC week 7, R4].

Dependency chains with no slack: counsel retained W1 to letter reviewed W6 to filed W7; partner #1 key W2 to Register v0 W3 to reports W3-W7 to the number W8; desk emails W1 to both sides named W4 to consent W4-W6 to closed W7. Brand, site, CSP, Stripe and the provider meeting "can slip a week without consequence" [YC section 3]. The one blocker with no internal owner: a partner's willingness to hand over credentials.

### 9.4 Deliberately not done during the eight weeks [YC section 4] (a list worth showing investors as discipline)

Product: no venue, order book or matching engine ("An empty book in week 8 is worse than no book"); no index publication; no payments, escrow, custody or held funds; no tokenisation ("Turkish Law 7518 and EU MiCA both define perimeter by distributed-ledger technology... three to five years' imprisonment"); no buying, reselling or brokering credits ("Seven providers wrote clauses voiding transfer"); no mobile app; no self-serve signup, billing integration or free tier; no dashboard before the PDF; no desk delivery work that consumes the technical founder's build hours; no connector nobody asked for ("Eleven exist in the PRD; you will ship three or four").
Company: no SOC 2; no hiring; no fundraising other than YC ("Turkish Q1 2026 funding was $559M; it will still be there in November" - untagged); no incorporation beyond what counsel says the filing requires; no Gulf expansion ("Larger commitments than anywhere in Turkey and unreachable by two people remotely"); no conference, podcast, Product Hunt or newsletter ("The CFTC filing is the launch: free and permanent"); no design system, brand guidelines, illustration or custom font; no competing with OpenRouter on routing ("The price is 0% at Vercel and Cloudflare, the incumbent is owned by Stripe"); no arguing with Touchmark ("They hold the forward-contract layer with ex-CFTC counsel and supply-side inventory, and they need an index and delivery verification. Be the layer beneath; never mention them first."); no refactoring; no pitch deck ("YC does not want one").

### 9.5 The design partner playbook [YC section 5] (internal go-to-market method; part of it is shareable in a company or user deck)

- The exact ask: **"Let us read your AI bill for free and tell you what you are going to strand."** Read-only, 30 days, one written report, no obligation, mutual NDA on request, revocable in one click. "The ask is a credential, not a budget." The wedge question: **"How much AI commitment do you hold, when does it expire, and can you tell me today how much of it you'll strand?"** "The pause is the product. Do not fill it."
- What the partner gets: four numbers in writing with method and confidence bands; a dated expiry calendar; effective realised price normalised across providers; three named recovery routes (no fee); a 60-minute readout; least-privilege credentials with an audit log and one-click revoke; a DPA and sub-processor list. What we get: credentials, the Order Form (rates may be redacted, amount and end date may not), the finance signatory in the readout, written permission to use numbers anonymously in aggregate, a reference call from the two best partners.
- Target list: 120 names in one day, then +40 per week (about 200 by week 7). Order: warm paths first; Istanbul gaming and AI-natives (Dream Games, Peak, Rollic, Spyke, Bigger Games and the Q1 2026 funded AI cohort - "grant a key the same week"); e-commerce, marketplaces, travel, retail, holding tech arms (Trendyol, Hepsiburada, Getir, Çiçeksepeti, Migros, Yemeksepeti, Turkish Airlines' technology arm, Pegasus, LC Waikiki, Boyner, and the technology companies of Koç, Sabancı, Eczacıbaşı, Zorlu, Doğuş); banking and telco (Garanti BBVA, İşbank/Softtech, Akbank, Yapı Kredi, QNB, DenizBank/Intertech, Turkcell, Türk Telekom, Vodafone Türkiye), opened in week 3 because they are slow and "never counted toward the three". These are outreach targets, not customers; do not present them as clients.
- Qualify: holds an existing Azure/AWS/GCP commitment; an AI line or a separate OpenAI/Anthropic Order Form; "the signer is not the consumer"; 250+ employees or 50-500 FTE where inference is cost of revenue. Disqualify out loud: no commitment and under $150k per year on-demand; fully self-hosted; individuals and sub-$50k per year teams ("explicitly out" in the 8-week plan; the October product then added personal and one-person accounts - see section 14).
- Conversion path: day 0 email; day 3-8 20-minute call; day 8-12 NDA + credentials; +72 h first number; +30 d report delivered in a readout; +30-45 d **Register Business at $3,500 per month** "or an honest no". Three partners at that price are "roughly $126k of ARR" (derived in the source; $3,500 x 12 x 3 = $126,000). Follow-up exactly three touches (day 3, 8, 15). A partner counts only when data is flowing.
- The cold email (English and Turkish) is verbatim in YC section 5; subject "how much AI commitment expires at [Company] this year?" / Turkish subject "[Şirket]'in bu yıl sona eren AI taahhüdü ne kadar?". Key claims inside it: "no AI vendor discloses whether unused committed capacity rolls over or is forfeited" (the Finout claim marked UNVERIFIED in doc 12; the site plan removed the universal form from public copy - do not reuse the sentence), and "Bedrock Provisioned Throughput bills hourly whether you call it or not".

### 9.6 Eight-week risk register [YC section 6]

R1 no design partner by Friday week 4 (drop the ask to one billing export file and a 45-minute call; widen N); R2 Ç blocked on a connector for more than two days (CSV hatch; ask the reseller; drop the fourth number; "Never let a connector block a report"); R3 counsel slow (two firms, 5-business-day October turnaround; "Filing unreviewed is not an option - filing a shorter letter is"); R4 CFTC date slips (cut to two questions; file 16 Oct; zero margin 19 Oct); R5 founders disagree (track owner decides; direction not reopened before 24 Oct; write it down and schedule for the week after submission); R6 a security review kills the integration (bank/telco; take a billing export under NDA); R7 the aggregate number comes out embarrassingly small (widen N; reframe from stranded value to the spread between committed rate and market rate); R8 a provider or competitor reacts publicly to the filing ("Answer factual corrections once... Never name Touchmark first"); R9 burnout (take the Sunday).

### 9.7 After the application [YC section 7]

- If YC says no: convert the partners (3 at Register Business is roughly $126k ARR); open the Desk (15% of documented value recovered; the Azure exchange play is "a wasting asset" - from 1 Feb 2027 reservations for savings-plan-supported services become non-exchangeable except for one final exchange if purchased before that date); raise locally and small; reapply with six months of data. "The honest floor, which belongs in every investor conversation: if none of the five compulsory-demand channels achieves adoption, T&E is a good FinOps company with a good desk attached. Survivable, unexciting, and better named than discovered."
- If YC says yes: do not change the plan; work the batch as the Wave 5 scan population (batch companies hold startup credits with a hard twelve-month expiry: AWS Activate up to $500k via YC, Google Cloud up to $350k over two years, Azure Founders Hub $100k - untagged, from the source; "It is not the revenue segment"); start the index entity separation and the Stripe risk conversation immediately; the Demo Day narrative "is the index, not the Register... The bridge sentence already exists: when a committed rate goes above market it becomes a provision question, the customer needs a defensible number, there is no market price today, and we publish one."

### 9.8 What changed after the roadmap (do not use the original fact-5 wording for the October story)

- Fact 5 was restated in the model as "one closed slice with a complete evidence pack" (the YC gate in the funding table, ~2 cumulative by M6) [D06v2 section 6]. The first print is dated "by 23 Oct 2026 (M2)" in the brief [BRIEF section 10].
- The YC date appears as "M6 (Feb 2027)" in D19, D06v2 and BRIEF: capital line "$500k M6 (YC)". The roadmap's application is Friday 23 Oct 2026. The two are consistent if the batch starts early 2027; no source names the batch.
- The 8-week technical plan (TEP) built Register v0 in 21 days; the assignment market's data model (listing, slice, consent instrument, execution confirmation, evidence pack, corridor) was sketched in W3 as an additional deliverable [D19 section 9].

---

## 10. Milestones and timeline

### 10.1 Technical milestones: the three-week Register v0 plan [TEP section 9; TODO-C]

Scoping principle: "v0 exists to produce ONE number, for ONE company, from ONE provider's data, and to be believed when it does." [TEP section 1]. Where the PRD and TEP disagree, "the PRD wins at month 9 and this plan wins at day 21".

| Day | Work |
|---|---|
| Week 1 (spine on synthetic data) | Day 1: repo, Fly app + Neon DB, audit chain, CI (SHA-pinned actions, secret scanning). Day 2: usage and price tables, hand-entered rates for about 40 models across five providers. Day 3: canonical row and idempotent ingest. Day 4: adapters (Anthropic console CSV, OpenAI usage export, Azure export). Day 5: `dtok-v0` normalisation and the two cache-accounting fixtures (Anthropic exclusive, OpenAI inclusive). Day 6: reconciliation harness: monthly cost sum against the customer's invoice with a 0.5% gate - "the day that decides whether anyone believes the product". Day 7: buffer, "Do not schedule work here" |
| Week 2 (computations and artefact) | Day 8-9: `strand-v0` forecast; day 10: `spread-v0` and the market-reference table (with a `desk_brokered` basis for the first print - "the desk's only engineering dependency"); day 11: `fmt-v0` number formatter and the report renderer; day 12 charts and print stylesheet; day 13: data-quality propagation, copy lint and number-format lint (golden-file test also under a Turkish locale: "`$2,19` in a price table is invisible in Istanbul and fatal in San Francisco"); day 14: full synthetic tenant, the demo and regression fixture |
| Week 3 (real customer) | Day 15: 90-minute intake with the design partner, "Write no code today"; days 16-18: ingest, break, fix adapters, reconcile to within 0.5% or name the delta in one sentence; day 19: run the forecast, check every number by hand; day 20: generate the report, read as the CFO, rewrite the headline until it is one sentence with one number and one date; day 21: deliver live, get written confirmation that committed-spend total matches their records |

Weeks 4-8 add (TEP section 12): hardening and a third connector; row-level security before partner #2's data lands; report history and weekly digest in week 6; the connector the pipeline demands in week 7 (Azure if partners are Azure-heavy: "the 1 February 2027 exchange cliff"); a permanently maintained synthetic demo tenant ("Northwind Systems", twelve months of history, three commitments) in week 8. Calendar warning: TEP counts weeks from 26 Aug; the roadmap counts from Monday 31 Aug and governs; "Block the week of 13 October... for it now, and let the demo slip rather than the filing."

Day-by-day Ç list (TODO-C, 28 Aug - 4 Sep, 41 items) reaches the same milestones: skeleton and CI on Friday 28 Aug; data model and the Anthropic connector Saturday; OpenAI connector and cache-accounting tests Sunday; CI lint rule and the CFTC docket read on Monday 31 Aug (12 questions marked: 1(a), 1(c), 1(e), 1(f), 1(g), 2(a), 2(b), 2(d), 2(f), 2(g), 3(c), 3(d); no position on 4(a)-(b)); commitment-terms form Tuesday; normalisation function Wednesday; reconciliation harness Thursday ("the day that decides whether anyone believes the product"); synthetic tenant Friday 4 Sep. The Friday-night test is three things: both connectors pull real data, reconciliation within 0.5% (or explained in one sentence), CI lint green and breaking on a forbidden string.

Security minimums (non-negotiable at v0), to quote to a design partner: "We are one person and we are not SOC 2 certified - Type I is scheduled for month nine and I will put that date in the agreement. Here is exactly what we read: read-only billing and usage endpoints, nothing that can spend money or change a resource. Your credential lives in our platform secret store and never touches our database or our build system... If you would rather not give us a credential at all, send CSV exports instead." [TEP section 10] (The "one person" wording reflects the technical build; the company has two founders.)

### 10.2 Provider and commercial timeline (from D19 section 9, which interlocks with the roadmap; later than my slice but needed for the milestone view)

| Period | Provider track | Done when |
|---|---|---|
| W2 7-11 Sep | Holding pilot candidate named; warm paths to Microsoft Türkiye partner development manager and one neocloud mapped; consent letter brief to counsel | Names on paper |
| W3 14-18 Sep | Counterparty search opened; counsel answers the conditional-search question; slice data model sketched | Counsel's written answer |
| W4 21-25 Sep | Azure partner-development-manager meeting; CSP indirect-reseller application; pilot 1 consent requested in writing | One provider meeting written up |
| W5-W6 28 Sep-9 Oct | Neocloud briefing with the first stranding curve (>= 3 tenants); pilot 1 consent received or refused; CME listing 5 Oct | Pilot 1 status known |
| W7-W8 12-23 Oct | CFTC letter filed 13 Oct (describes measurement and price formation, "never the transfer venue"); pilot 2 both sides named, consent requested | First print "or a dated reason why not" |
| M3-M4 Nov-Dec 2026 | Pilot 2 closed; second neocloud; CSP status granted [EST]; "Three closed slices across two providers = Phase A exit" | |
| M5-M6 Jan-Feb 2027 | Azure cliff 1 Feb; OpenAI Partner Network application; YC (M6) | Cliff passed with N final exchanges executed |
| M7-M9 Mar-May 2027 | First standing carve-out requested; Google Partner Advantage | Carve-out draft in a provider's legal queue |
| M10-M12 Jun-Aug 2027 | Carve-out signed or refused; index oversight committee constituted with the first provider seat offered; provider BD lead brought forward if two providers are past stage 2 | One standing carve-out; oversight committee constituted |

Provider order: Azure, then neoclouds (first arm's-length print, M2-4), then OpenAI Guaranteed Capacity, Google, AWS (data only), Anthropic (stage 0) [BRIEF section 10]. Pilots: (1) intra-group holding (two subsidiaries, Azure, weeks 3-8; desk revenue, not a print); (2) two unrelated parties (weeks 6-12; the first print); (3) standing carve-out (months 6-12). Pilot kill switches: a provider asks T&E to hold keys or credits; a provider asks T&E to quote a discount; a counterparty fails KYB; a slice priced more than 60% below reference. Only work commitments with 120 or more days remaining until the consent cycle time is known [BRIEF section 10].

### 10.3 Funding gates and capital (from D06v2 section 6 and BRIEF section 11; the model is a plan, not results)

| Round | Month | Gate (base, 06 section 5) | Add in v2 | Model (A) |
|---|---|---|---|---|
| YC | M6 | 3 design partners live; CFTC letter filed and public; 2 paying or 5 LOIs | One closed slice with a complete evidence pack | about 2 cumulative (1.8; fee-waived) |
| Seed | M12 | >= 10 customers; >= $45M spend under management; >= 1 desk engagement; >= $500k run-rate; NRR >= 110% | >= 5 executed slices, >= 2 providers consenting, `days_to_consent` measured | 8.3 slices |
| Series A | M28 | >= 60 customers; >= $5M run-rate; index v1 with 2 anchors; >= 1 settlement licence; venue-notional line retired, replaced by >= $10M trailing-12-month executed face value | >= 1 standing provider carve-out; >= 50 slices cumulative; first index series published unflagged | 52 slices at M28; T12M executed face value $13.2M |

Capital inputs: $400k at M1, $500k at M6 (YC), $6.5M at M12 (seed), $14M at M28 (Series A) [BRIEF section 11; `financial-model-v2.csv`, row "Capital raised in month"]. Minimum unrestricted cash $125k at M5 (v2.1; the original model said $141k in M5, OP 2.2 - superseded). The fund-raising round detail belongs to another slice; this section is only the organisational milestone view.

Key dates [BRIEF section 10]: W3 14-18 Sep counsel's conditional-search answer, slice data model; W4 21-25 Sep Azure meeting, pilot 1 consent request; 5 Oct CME listing; 13 Oct CFTC letter ("measurement only, never the transfer venue"); first print by 23 Oct 2026 (M2); 1 Feb 2027 Azure cliff; M6 Feb 2027 YC; M12 Aug 2027 seed; M28 Dec 2028 Series A.

### 10.4 Built-product milestones (founder decisions, Sep-Oct 2026) [memory notes; APP plan files]

- 14 Sep: build plan approved (20 ADRs, invariants, page map, waves P0-P6); app begun at `Desktop/T&E/exchangeof-ai`.
- 18 Sep: founder's verdict on the first gate-green build "looks like plain HTML"; overhaul to a "venue terminal" (see 2.6).
- 19-24 Sep: stock theme, direction colours, provider identity colours, bans on coloured edges and underlines, radical-simplicity directive.
- 25 Sep: personal users and tiny companies with no officers must have a simple path; no "demo switch".
- 9-10 Oct (Round 3, complete 10 Oct): real date; one demo organisation per account type; four derived experiences (Personal, Just me, Team, Departments); Seller / Buyer / Trader roles ("No 'officer' anywhere"); all paperwork made digital (sell = one screen "Put it on offer"; buy = one press); public waitlist and contact form; landing page; user guide; gate green.
- 11-13 Oct (Round 4): polish system ("most professional and Apple style"); debt register brought to zero; real-platform seams (sandbox adapters for payments, identity, mail, FX, e-sign, invoicing) built behind mocks; connect list tracks 49 rows; stage A build complete 13 Oct; final gate and demo rebuild pending.

---
## 11. Copy bank (verbatim; quote marks are the source's; status in brackets)

### 11.1 Company and positioning lines

| Line | Source | Status |
|---|---|---|
| "T&E builds the price of compute." Externally "the company is one sentence" with three activities that are "the method, not the product line" | YC header | Aug position; the Oct product leads with transfer (see 4.4) |
| "We build the price of compute." (section lede) | LAND/SP1; kept in SP2 ("Fine alone; only survives a hostile read if the perimeter is stated somewhere findable") | Aug; usable if the perimeter line travels with it |
| "Four numbers your finance team does not have." (H1) | LAND; SP2 "The H1 stays... Do not improve it."; WEB | CURRENT on the marketing site |
| "Almost nobody can fill this in. It is not a competence problem - the data is not published anywhere." | LAND | Superseded by the WEB version in 4.3 |
| "Companies are committing to AI compute the way they once committed to power and shipping - and there is no reference price for any of it. We measure what a company actually contracted, when it expires, and how much of it will die unused." | WEB hero lede | CURRENT on the marketing site |
| "Committed AI capacity" (kicker; was "Committed AI capacity - measured") | SP2 section 10 | CURRENT |
| "Transfer the AI commitment you won't use. Your provider signs off." | APP landing lede | CURRENT in the product |
| "Bring the commitment you won't use." | APP landing closing | CURRENT |
| "We are never a party to a transfer, and never hold keys or money." | APP landing | CURRENT |
| "Read my AI bill." (the call to action) | LAND, WEB | CURRENT on the marketing site |
| "The order matters and it is not the obvious one. A venue with no price is an empty room. A price with no venue is still a price - and other people's contracts can settle against it." | LAND | Aug; strategy statement, still the flywheel logic |
| "we are building the muhtasib for compute" ("the best single line available to this company, whatever it ends up called") | NAM ninth pass | Founding-essay line, not a tagline |
| "Posted rates are published. Several sites publish them, they are administered by the sellers, and they disagree with each other. What is not published anywhere is what companies actually pay under committed contracts - and that is the price a CFO has to defend to a board, the price that turns a committed rate above market into a provision question, and the price a futures contract would have to settle against." | SP2 section 6; WEB | CURRENT (replaces the false "Nobody publishes this one") |
| "Exchange of AI does not operate a trading venue, does not publish an index, and holds no client funds and no credentials with write access." | SP2 section 10; WEB footer | CURRENT; "When one of the three stops being true, you change the line - and that day is a good day." |
| "Exchange of AI is a project operated from Istanbul by two people. No company has been incorporated yet; when one is, this page will name it and its registration." | SP2 K; WEB `/legal` | CURRENT until an entity exists |
| "We publish when a measurement changes or a document is filed. Not on a schedule - a publishing calendar would only tempt us to fill it." | SP2 section 13 | CURRENT |
| "The strongest sentence available to this company is 'we brokered a trade between two enterprises, both sides signed, and we published the price'" - moves the application "from 'we measure things' to 'we cleared a trade and published the price.'" | YC week 8 | Conditional on the print existing; do not use unless true |
| "We read the AI bills of N companies. They hold $X of committed AI spend they are on track not to consume. The nearest tranche dies on date D." | YC section 0 fact 2 | A template; never fill N, X, D without real data (and "we" claims need the future tense if not done) |
| "we read N companies' AI bills and found $X they cannot consume, expiring on D, and we filed the arithmetic behind it on the CFTC's own docket" | YC week 8 | Template; true only after filing and the number |
| The bridge sentence: "when a committed rate goes above market it becomes a provision question, the customer needs a defensible number, there is no market price today, and we publish one." | YC section 7 | "we publish one" is a forward claim; under the claim rules write "we are building" |
| "Let us read your AI bill for free and tell you what you are going to strand." | YC section 5 | The design-partner ask |
| "How much AI commitment do you hold, when does it expire, and can you tell me today how much of it you'll strand?" | YC week 2; OP 1.1 | The wedge question |
| "We sell GPUs. We rent them to you." | VI voice | The register to emulate (SF Compute founder), not our line |
| "Failure is a price, not a lawsuit." / "We refuse cheap inventory." / "Liquidity is a consequence, not a cause." / "Measure before you trade." / "Never touch the money, never touch the key." / "Write every sentence as if the regulator reads it." | OP section 8 | Six operating principles; the first, fourth and sixth are strong investor lines |
| "An institution's credibility is cumulative and is built entirely out of things it published before it had to." | OP principle 6 | |
| "Failure mode of the company vs failure mode of a cost" - "outsource anything whose failure mode is a cost; hire anything whose failure mode is the company." | OP section 3 | |
| "a compute venue is a fintech with an inference problem, not an infrastructure company with a billing screen" | OP 2.3 | |
| "A benchmark administrator never looks fun." / "Look older and more established than you are." | VI | Brand brief lines |

### 11.2 The provider argument (OP 2.6; verbatim; the document's own "only argument that has ever worked in an analogous market")

> "Transferability is not a leak in your commitment product. It is the feature that makes customers willing to sign a bigger one. RIPE - 24-month hold, no needs test - absorbed 6.8 million addresses in 2025. LACNIC, which bans leasing, had its steepest-ever outflow. Whichever of you makes commitments transferable first will win the commitment demand."

Delivered as revenue, not a plea, and from the position of "the party that raises their renewal rate", never "the party reselling their product" [OP 2.6]. For the first provider meeting, lead with the second argument: "a public reference price shortens their enterprise sales cycle, because the customer's CFO can finally justify a $50M commitment to their board" (the $50M figure is illustrative in the source, untagged) [YC week 4]. Attribution in the source: "Silicon Data's CEO made that argument inside CME's own press release."

### 11.3 The cold email (English; verbatim from YC section 5; Turkish version in the same section)

> Subject: how much AI commitment expires at [Company] this year?
> [Name] - I'm [CF], cofounder of T&E. We measure committed AI spend.
> One question: how much AI commitment does [Company] hold, when does it expire, and can you say today how much of it you'll strand?
> Almost nobody can answer that, and it isn't a competence problem - no AI vendor discloses whether unused committed capacity rolls over or is forfeited, and Bedrock Provisioned Throughput bills hourly whether you call it or not. It shows up in your billing export as spend, never as waste.
> The offer: read-only access to your AI billing for 30 days, and we send you four numbers in writing - total committed spend and its expiry dates, projected consumption against it, projected stranded value and the date it becomes worthless, and your effective price per unit of capability normalised across providers.
> Free. Read-only, scoped, revocable in one click. No obligation. Mutual NDA if you want one.
> 20 minutes this week?

Guardrail on this copy: the sentence "no AI vendor discloses..." is the Finout claim that doc 12 marks UNVERIFIED and the site plan calls a universal negative (12.4). Turkish subject: "[Şirket]'in bu yıl sona eren AI taahhüdü ne kadar?". Follow-ups: exactly three (day 3 "worth 20 minutes?", day 8 the CFTC letter or one concrete fact, day 15 "closing the loop - should I come back in Q1?").

### 11.4 Security answer to quote [TEP section 10] - see 10.1.

### 11.5 Supporting phrases from the roadmap that deck writers may reuse

- "The site is a credential, not a funnel." [SP2 section 0]
- "A strategy document is not traction." [YC section 0]
- "The pause is the product." [YC week 2]
- "Disqualifying loudly buys more credibility than any pitch." [YC section 5]
- "Size is irrelevant here; existence is the whole point." [YC section 0]
- "Buying information beats being right." (decision rule, Eight weeks and no information) [YC section 1]
- "An inflated number is the one unrecoverable mistake in this plan." [YC week 8]
- "It costs nothing and it is worth more than any structural change we could make." (the marketing-constraints policy) [OP principle 5]
- "The honest floor... T&E is a good FinOps company with a good desk attached. Survivable, unexciting, and better named than discovered." [YC section 7]
- "Platts has no symbol. MSCI is a wordmark. Bloomberg is a wordmark." [VI]

---

## 12. Guardrails

### 12.1 Banned words and strings (cumulative; the lists get longer over time; the latest count is the marketing site's lint)

| Group | Strings | Source |
|---|---|---|
| Voice list (legal, not stylistic): "Every one of these is Howey evidence manufactured by your own marketing." | lock in today's price · prices will rise · your credits appreciate · returns · investment · get ahead of the increase | VI "Voice" |
| CF never says (any channel "including WhatsApp") | "lock in today's price," "your credits appreciate," "save 30-70%," "your auditor will require this" ("Three manufacture evidence in a securities analysis; the fourth gets corrected by a Big Four partner in the first meeting.") | YC section 1 |
| CI lint group A (Howey risk) | lock in · appreciate · returns · yield · investment · guaranteed savings · save 30 · auditor will require | TODO-C Ç-25; WK1 item 17 |
| CI lint group B (grey-market language) | credits (as something T&E touches) · marketplace · exchange (as a common noun) · secondary market · second-hand · resale · surplus · excess capacity · cheap · discount · % off · wholesale · bulk · arbitrage · spread capture · savings · unused API credits · expiring credits · startup credits · risk-free · instant · no KYC · anonymous | TODO-C Ç-25 |
| Only exemption | "Exchange of AI" capitalised as a proper noun, and `exchangeof.ai` / `exchangeofai.com`. The lint passes the capitalised proper noun and rejects the lower-case common noun | TODO-C Ç-25 |
| Site-plan additions | any savings percentage "in any form, anywhere"; the operating-claim verbs "we operate," "we clear," "we publish an index," "our members"; bare digits not wrapped in the figure component; "provision," "onerous," "your auditor" (TEP day 13 adds these to the report lint) | SP2 section 5; TEP day 13 |
| Count on the built site | 69 forbidden strings, 4 patterns, 13 annotated allowlists (the allowlist exists, for example, so the required denial "investment advice" in the legal page can stand) | WEB README, `pnpm lint:copy` |
| Words to avoid for what the company currently produces | "index" and "benchmark" on the method page; call it "a dated observation of posted rates" | SP2 section 4, section 6 |
| App customer copy (11 Oct 2026) | "corridor" -> "allowed price range"; "desk-brokered" -> "arranged by the T&E desk"; "mirror intermediation" -> "own-use pledge"; no "officer" anywhere; internal names ("Friday sheet") are renamed by what they are for the reader ("Weekly review") | APP plan Round 4 Q3; memory notes |
| Terms that mark T&E as a reseller | A provider communication using "resale," "reseller" or "intermediation" about T&E is a trigger in the provider risk register; "Say it first" that the slice is billed by the provider to the buyer | D19 R4 |

### 12.2 Claim rules

1. "We are building" yes; "we operate" no. Every verb in a public statement "must be true on the filing date" (the standing rule from doc 11 Part 2.3 as quoted in NAM and SP2). Allowed: "we are building," "we have measured." Not allowed: "we operate," "we clear," "we publish an index," "our members" [SP2 section 5].
2. "Exchange of AI" is a proper noun and never a description (1.2).
3. The company "T&E" is never marketed; first mention in finance-facing material is "Token and Exchange" (1.2).
4. Never claim an entity, a licence, a venue or an index that does not exist: no company is incorporated; "We are not licensed or registered with any financial regulator, in any jurisdiction" [WEB `/legal`].
5. Broker, never dealer: "solicit, route, never make"; no quotes as principal, no inventory [WEB `/legal`].
6. Never name a price for a party; "We never name a price for you" [APP landing]. Never quote a discount percentage on a provider's product to that provider's commercial team [D19 section 4].
7. Never inflate the number; never fill the empty amber slot with a placeholder ("the empty slot is the argument") [WEB; YC week 8].
8. Provider terms respected: "No provider credits and no API keys are bought, sold, brokered, held, moved or transferred by us" [WEB `/legal`].
9. The CFTC letter "asks for nothing" and describes measurement and price formation, "never the transfer venue" [YC week 5; D19 section 9].
10. Never name Touchmark first; never argue with them [YC sections 4, 6 R8].
11. Never send the strategy documents to YC or anyone as evidence of progress [YC section 0].
12. Never promise a certification not held: "Type I is scheduled for month nine" is the only SOC 2 statement the corpus allows [TEP section 10; SP2 `/security` row "Must not: promise a certification you do not hold"].
13. Gate rule inside the product: "A number without a source does not go out"; no invented figure, date, percentage or count; if data is missing, render an em dash [APP `content/facts.ts` header; CLAUDE.md rule 2].

### 12.3 Visual and tone guardrails

Forbidden aesthetics (2.2); forbidden logo shapes (3.4); "no coloured container edges," "no underlines as design," "no decorative markers next to numbers" (2.6); never a gradient on the mark; Solid and Open never on the same surface; theme toggles must not sit beside both marks; no logo strip, testimonials, "trusted by," pricing page or fake counters on the marketing site (4.1); no cookie banner because no analytics; no motion unless it carries information and passes the four-part motion contract (frame, referent, once, budget: at most two events and 6 seconds in total) [SP2 section 9].

### 12.4 Unverified-claims blocklist (as stated in the corpus; I did not read doc 12 itself, so these rest on SP2's citations of it; check doc 12 before use)

| Claim | Why blocked | Source |
|---|---|---|
| The H100 price range $2.19 to $11.06 and "5.05x dispersion" (18 points, "9 providers") | Doc 12 section 2 marks it UNVERIFIED and "the deck's headline number"; `INDEX.md` calls it [HARD]; "Doc 12 governs" and its rule is "not 'probably fine.' Cut." The page also stamped the visitor's clock as the observation time and the point count (18) disagreed with the provider count (9). Rebuild with a published protocol before use. The marketing site later published a rebuilt capture file dated Aug 2026 (`h100-posted-2026-08.json`), which I did not read | SP2 defects B, C, D, section 14 |
| "No provider discloses whether unused committed capacity rolls over or is forfeited" and "Utilisation visibility is broken across every provider" | The Finout claim, UNVERIFIED in doc 12 ("the single most exploitable claim in the package, and it is uncited"); universal negatives that one counterexample refutes. Replace with named, dated, provider-specific facts | SP2 defect L |
| "Nobody publishes this one" / "in every market that works, that gap closes because somebody publishes the price" | Refuted: posted H100 rates are published by several sites; Silicon Data (SDH100RT, Bloomberg) and Ornn (OCPI) publish series | SP2 defect A |
| The CFTC quote that "certain published compute price series are constructed from posted rates that compute capacity providers themselves administer" | Doc 12 section 2.1 item C UNVERIFIED; re-verify verbatim before any use, "misquoting a regulator inside that regulator's own docket is the highest-consequence error available to this company" | SP2 defect A box |
| CFTC docket number (CFTC-2026-1850), RIN (3038-AF77), FR citation (91 FR 54259), deadline (20 Oct 2026) and both quotes | Doc 12 section 3 item C marks them unconfirmed, per SP2 section 13. The roadmap treats them as fact | SP2 section 13 |
| The Azure date 1 Feb 2027 | Not blocked: the corpus quotes it as Microsoft's own exchange-and-refund policy wording (OP runbook c; SP2 defect L calls it a survivable, checkable fact). I did not check it against Microsoft; cite with attribution and verify before print | OP; SP2 defect L fix |
| Numbers in OP marked [SOFT]: 24.5% scan-to-paid; 3.8% to 1.6% delivery-failure rate; 55% seller recovery; 2.02% to 0.85% guarantee provision | Model assumptions, flagged weakest | OP 2.2, 2.3 |
| Untagged statistics used in OP prose: 64% of futures contracts launched 1975-82 failed; 45.83% of 17 relay services failed model-identity; 74.1% LLMmap/MET agreement; 40-98% grey-market discount band; over 60% of Turkish non-adopters cite legal uncertainty; about 60 companies in Turkey with a meaningful AI commitment | No tag in my slice; trace to docs 02/04/08/12 before putting in a deck | OP |

---
## 13. Figures register (slice figures; value, unit, tag, source)

Tags: the sources tag compensation [EST], three model rates [SOFT]; everything else is "untagged" in the source line unless a tag is shown. Model figures are plan values, not results.

### 13.1 Organisation, people cost and headcount

| Figure | Value and unit | Tag | Source |
|---|---|---|---|
| Founder pay (each) until the seed | $2,500 per month | untagged | OP "How to read this" |
| Headcount, end of month | 2 (M1), 4 (M4), 6 (M7), 9 (M10), 11 (M12), 37 (M24), 65 (M36), 86 (M48) | untagged | OP "How to read this"; FM Section 5 |
| Model start | M1 = Sep 2026, M48 = Aug 2030 | untagged | BRIEF section 11 |
| People cost, 48 months | $15.3M ($15.30M) | untagged | OP; OP 2.8 |
| Operating expense, 48 months | $22.64M | untagged | OP 2.8 |
| Total spend, 48 months | $31.76M | untagged | OP 2.8 |
| People share of opex / of total spend | 68% / 48% | untagged (OP computed from the three above) | OP 2.8 |
| Other-opex line (incl. travel) | $4.63M | untagged | OP 1.3 |
| Legal and compliance, 48 months | $2.03M | untagged | OP section 3 |
| Average fully loaded cost per head | about $60k at M13; about $126k at M48 | untagged | OP "How to read this" |
| Comparison | $15.3M for 86 heads "is roughly what 30 US heads cost" | untagged | OP 1.3 |
| Probe inference cost, 48 months | $911k | untagged | OP 2.5 |
| Probe cost per seller-endpoint per day | $0.39-$1.04 steady state (G1 $1.043, G2 $0.606, G3 $0.390, G4 $0.791); up to $1.71 with amortised forensics; hard cap $8 per day and 0.5% of seller's trailing-7-day notional | untagged | OP 2.5 |
| External index assurance | $10.5k per month from M29 | untagged | OP section 3, 2.7 |
| CAC (Y3) | $23.2k; $26.1k with 20% of engineering loaded | untagged | OP 2.4 |
| Scan-to-paid conversion | 24.5% | [SOFT] | OP 2.2 #5 |
| Scans per rep per month | 3.4 | untagged | OP 2.2 #5 |
| Founder-sales effective reps | about 1.3 | untagged | OP 2.1 |
| Desk engagements per month per FTE | 0.8 capacity; about 0.3 closed (base) | untagged | OP 2.1; D06v2 |
| Guarantee provision / failure rate / seller recovery | 2.02% falling to 0.85%; 3.8% falling to 1.6%; 55% | [SOFT] | OP 2.3 |
| Guarantee levy (2·2) | 80 bps | EST | D06v2 |
| Bear-case run rate | $10.2M | untagged | OP section 5 |
| Unrestricted cash trough | $141k at M5 (OP, v1 model) | untagged | OP 2.2 (superseded) |
| Unrestricted cash trough | $125k at M5 (v2.1 base); $123k scenario B | untagged | D06v2 section 6, BRIEF section 11 |
| Capital in the model | $400k at M1; $500k at M6; $6.5M at M12; $14M at M28 | untagged | `financial-model-v2.csv` "Capital raised in month" row; BRIEF section 11 |
| Revenue (A) | Y1 $336k; Y2 $2.10M; Y3 $8.40M; Y4 $24.19M; 48 months $35.03M; EBITDA +$4.14M; EBITDA-positive M33; peak burn $227k (M19) | model output | BRIEF section 11; D06v2 |

### 13.2 Compensation bands [EST] (Istanbul fully loaded / San Francisco cash base, USD per year)

Connectors $45-62k / $175-215k · platform and forecast $48-65k / $185-230k · desk lead $50-68k + 10-20% variable / $155-195k + variable · data/index engineer $55-75k / $200-255k · founding AE $40-55k + roughly equal variable / $135-165k + equal variable · financial systems engineer $60-88k / $215-285k · connector/data track $42-60k / $170-210k · surveillance engineer $58-82k / $205-265k · provider BD lead US $180-225k base + $80-140k variable · Risk and Compliance lead $58-80k / $195-255k · Head of Compliance $95-135k / $250-330k · engineering lead $70-95k / $230-290k · G&A $38-52k / $130-165k · market operations manager $45-65k / $140-180k · security engineer $58-82k / $205-255k · index administrator $72-98k / $205-265k · controller $52-72k / $175-215k. All [EST], source OP 2.2-2.8.

### 13.3 Thresholds, fees, timings

| Figure | Value and unit | Tag | Source |
|---|---|---|---|
| Gate A to B | 3 design partners; letter filed; one Layer 1 play end to end | untagged | OP 1.2 |
| Gate B to C | >= 10 paying customers; >= $45M spend under management; >= 1 desk engagement; rulebook; KYB | untagged | OP 1.2 |
| Seller membership | $4,000 per year | untagged | OP runbook (d) |
| Performance bond | 10% | untagged | OP runbook (d) |
| Stolen-inventory price screen | listing 60% or more below the reference = reject | untagged (in D20: [EST]) | OP (d); D20 section 9 |
| Grey-market observed discount band | 40-98% | untagged | OP principle 1 |
| Legitimate-acquisition example | about 0.30 x on-demand list; Azure PTU "up to 70% savings" | untagged | OP runbook (d) |
| Payout clock | within 28 days | HARD in app facts (source doc 03 section 5) | OP principle 4; APP facts `settlement.payout_days_max` |
| Reconciliation gate | monthly cost within 0.5% of the invoice; > 2% blocks the report (OP) | MED in app facts | TEP day 6; OP runbook (a); APP facts |
| Independent recompute | discrepancy over 1% blocks delivery | MED in app facts | OP runbooks (b), (c) |
| Layer 0 onboarding SLA | first number within 10 business days | untagged | OP runbook (a) |
| Stranding assessment SLA | 15 business days | untagged | OP runbook (b) |
| Time to first number target | below 72 hours | untagged | YC week 6 |
| Layer 1 deal SLA | 10-16 weeks to invoice | untagged | OP runbook (c) |
| Desk lead threshold | $150k of projected stranding | EST in app facts | OP runbook (a) |
| Delivery SLAs | automatic settlement T+1; guarantee make-whole 5 business days; forensic 15 business days; escalate any claim over $100k or two claims in 30 days | untagged | OP runbook (f) |
| Security SLAs | triage 1 hour; customer notice within 24 hours of confirmation; blameless review within 5 business days | untagged | OP runbook (g) |
| C&D SLAs | acknowledge 2 hours; reply within 5 business days; board note within 5 business days | untagged | OP runbook (e) |
| New-seller cap | low notional ceiling for 90 days | untagged | OP runbook (d) |
| Azure CSP indirect-reseller entry | $1,000 of trailing-12-month CSP revenue | untagged | OP 2.6; YC week 2 |
| Azure exchange cliff | 1 Feb 2027 (model month M6); one final exchange if purchased before that date | untagged (policy quoted verbatim) | OP runbook (c); YC section 7 |
| Pre-mortem | eight risks, risk 8 "not fully mitigable" | untagged | OP section 5 |
| Stripe | NMLS #1280479; MTL programme alternative $1-3M and 18-36 months | untagged | OP section 3 |
| Index oversight | majority external; one buy-side, one sell-side, one independent chair | untagged | OP section 3 |
| Register Business price | $3,500 per month; 3 partners = about $126k ARR | untagged | YC section 5, section 7 |
| Desk success fee | 15% of documented value recovered (YC, BRIEF); fee rate inside the 10-20% band (OP); 5-25% (app facts, source doc 03 section 5, tag MED) | untagged / MED | YC section 7; OP runbook (c); APP `content/facts.ts` |
| Assignment-market fees | Desk 10% seller; RFQ 8%; Posted 8% + 2% buyer; provider share <= 50% of seller fee (Phase C only) | EST / FOUNDER INPUT | BRIEF section 7; D20 section 6 |
| Provider fee share | from M24; native share ramps to 60% over 12 months | EST / FOUNDER INPUT | D06v2 |
| DGT venue GA | M31 (was M25) | stand-in | D06v2 D14 |
| Wash-print thresholds | >= 5 arm's-length transactions from >= 3 unrelated pairs; no pair > 40%; no contributor > 30% | EST | BRIEF section 8 |
| Security incidents referenced | ~2,488 corporate domains, ~434,000 pipeline runs (OP); ~153 GB exfiltrated (TEP) | untagged | OP runbook (g); TEP section 10 |
| IPv4 analogue | RIPE absorbed 6.8 million addresses in 2025 | untagged | OP 2.6 |
| Turkish funding | Q1 2026 startup funding $559M, "more than seven times the prior year" | untagged | YC section 4, section 7 |
| Startup credits | AWS Activate up to $500k via YC; Google Cloud up to $350k over two years; Azure Founders Hub $100k | untagged | YC section 7 |
| Qualification thresholds | 250+ employees or 50-500 FTE; disqualify under $150k per year on-demand with no commitment; individuals and sub-$50k per year teams | untagged | YC section 5 |
| YC document corpus size | about 177,000 words, eighteen documents | untagged | YC section 0 |
| Sprint targets | 120-name list (+40/wk, about 200 by week 7); 40 emails per week; 30-name desk list; 15 desk emails; 12 wedge calls in week 2; 3 NDAs; 1 credential handover | targets | YC sections 2, 3, 5 |
| CFTC letter | 1,500-2,500 words; 12 of 23 questions answered; filed 13 Oct; deadline 20 Oct 2026 | untagged (docket details unconfirmed per doc 12) | YC; TODO-C Ç-27 |
| Brand mark | 24x24 block; bars 9 / 16 / 11, thickness 3.4; clear space 6.8 units; minimum 16 px (Solid), 24 px (Open); colours `#1B4D6B` and `#6FB3D6` | design spec | LOGO-R |
| Site targets | homepage <= 60 KB; Lighthouse >= 99/100/100/100; LCP < 1.0 s; CLS 0.000; INP < 100 ms; one HTML file <= 20 KB (v1) | targets | SP2 section 11; SP1 section 8 |

---

## 14. Conflicts and supersessions

| # | Topic | Earlier position (date, source) | Later position (date, source) | Governs |
|---|---|---|---|---|
| 1 | Central product narrative | Measurement first: Register produces "four numbers"; Desk recovers; Index later (26-27 Aug; YC, SP1, WEB) | Assignment market first: "Transfer the AI commitment you won't use. Your provider signs off." (Round 3, 10 Oct; APP landing); the "transfer frame is the VC-facing headline where the audience thinks in marketplaces; price remains the second beat" (7 Sep; D19 section 10) | Later. Deck must pick the lead (open question 15.4) |
| 2 | What the first print is | A closed brokered trade of a stranded commitment (YC fact 5) | An executed slice with a complete evidence pack (D06v2 section 6; D20) | Later, same idea restated |
| 3 | Index entity timing | Dated plan at M1; entity before the first published index point, "not before the first print" (OP 1.1 GOV1) | Separate governed entity "from month one" (D20 section 9, BRIEF section 8, D19 section 3) | Later; but no entity exists (15.1) |
| 4 | Venue timing and hires | Venue about M19 (Clear); surveillance engineer M18; market ops manager M20; provider BD M15 (OP) | Standardised venue GA M31 (D06v2 D14); "The market operations role arrives with the standardised form of the market, not at a model month" (D20 section 13); surveillance (08 section 1.2, 6) "only from the standardised form"; provider BD lead "two providers past stage 2" (D19 section 10) | Later. The headcount model (FM, 86 at M48) was not restated; venue opex "is not shifted" (D06v2) - conservative |
| 5 | Minimum cash | $141k in M5 (OP 2.2) | $125k at M5 (D06v2, 14 Sep) | Later |
| 6 | Org "Phase A/B/C" | Org phases Measure / Recover / Clear (OP 1.2) | "Phase A/B/C" is provider-integration depth (consented / partner / native); three enums, never bare "phase" (D13, 14 Sep, BRIEF section 2) | Later. Use "stage" for org |
| 7 | Unmonetised phase | "nine-month" (OP "How to read this") vs "eighteen-month" (OP 1.3) | n/a | Internal inconsistency; OP model start of revenue is M7; use "about nine months" |
| 8 | Desk compensation and fee | Variable on recovered value; fee rate inside 10-20% (OP); 15% (YC, BRIEF); app facts 5-25% [MED] (doc 03 section 5) | Assignment market fee on face value: 10% / 8% / 8+2 (D20 section 6) | Three values for the Desk success fee coexist; check doc 03 and doc 06 |
| 9 | Typeface and palette | Newsreader / IBM Plex; blue `#1B4D6B`, amber, cool neutrals (VI, SP1, WEB) | Geist Sans + Geist Mono (18 Sep); stock neutral theme, no brand hue (19 Sep ADR-0006); direction and provider and state colours (ADR-0008, ADR-0010) | Later for the product; WEB (marketing site) still follows VI |
| 10 | Wordmark | "Exchange of AI... set in type" in Newsreader (VI body, LOGO-B) | `exchangeof.ai` lowercase built by the founder (27 Aug; VI Logo table; LOGO-B banner) | Later. Wordmark and lockup SVGs are named in VI/LOGO-R but are not in the `logo/` folder on disk (only marks, reversed marks, PNGs, favicon) - open question 15.14 |
| 11 | Naming date | "Decision - 26 Aug 2026" heading | "The founder has chosen... 27 Aug 2026" (NAM) | Same decision; date 26-27 Aug |
| 12 | Entity existence | "There's a Turkish entity plus Delaware exposure" (BRIEF, 14 Sep) | "there is no incorporated entity" (SP2, 27 Aug); site says so (28 Aug); "nothing incorporated yet" (plan, 11 Oct) | No-entity position; BRIEF wording is loose |
| 13 | Funding | "No fundraising other than YC - no angel meetings, no pre-seed conversations" (YC section 4) vs model capital $400k at M1 | n/a | Source of the $400k M1 capital is not in the corpus (15.9) |
| 14 | SOC 2 | "No SOC 2" in the 8 weeks (YC section 4); Type I at month nine, Type II report month 16 (OP, TEP) | n/a | Different horizons |
| 15 | Individuals as customers | "Individual developers and sub-$50k/yr teams - explicitly out" (YC section 5) | Personal users and one-person companies are a supported path in the product and the landing page (25 Sep, 9-11 Oct; APP) | Later |
| 16 | Use of the word "Index" | "Never call it an index... call it a dated observation of posted rates" (SP2 section 6) | Demo series publishes "Index" (founder 11 Oct "keep 'Index'"); a demo trade publishes as "Assessment" (9 Oct) | Product labels are mock data; marketing-site rule holds until a real series exists |
| 17 | Languages | Marketing site English only (SP2) | App is English and Turkish (APP) | Both true: site EN, app EN+TR |
| 18 | "One person" | TEP security script: "We are one person" | Two founders (YC) | Script predates the 'two people' footer; update for decks |
| 19 | Technical stack | Python + FastAPI backend (OP section 7) | TypeScript / Next.js 16 end to end, Drizzle, Better Auth (14 Sep plan; recorded deviation) | Later |
| 20 | Connector order | OpenAI connector weeks 4-5 (TEP earlier draft) | Both connectors in week 1 (YC; TEP updated) | YC |
| 21 | Hosting | Fly.io + Neon (TODO-C) | Vercel + Neon, Frankfurt (11 Oct) | Later |
| 22 | Dispersion chart on landing | 5.05x, "Nobody publishes this one" (LAND) | Replaced by posted-versus-transacted paragraph (SP2/WEB) | Later |

---

## 15. Open questions: what a deck needs that these sources do not answer

15.1 **Entity and index administrator.** Has T&E (Token and Exchange) or any Turkish or Delaware entity been incorporated since 11 Oct? Which jurisdiction is the legal entity? Does a separate index-administrator entity exist or have a dated plan (GOV1)? Do GOV1-GOV4 documents exist (no source says they were written)? The sources say none exists.
15.2 **Trademark and domain.** Result of the Turkish trademark register check (planned week 3), USPTO/EUIPO checks, handles on X/LinkedIn/GitHub, whether `exchangeofai.com` is registered and redirected ("not yet", promoted to a launch blocker in SP2).
15.3 **The founders.** Biographies, prior companies and roles, education, how long they have known each other, equity split, who is "CF" (the corpus gives initials; the site names Mehmet Buğra Alageyik and Çağan Çalışkan without roles), why this problem, the founding moment, why Istanbul. The founder-log questions 1, 2, 3, 4, 5, 6 are all blank. Any advisors, angel supporters, or counsel firms by name: none stated.
15.4 **Lead narrative.** Which story leads each audience today: measurement ("four numbers") or transfer ("Transfer the AI commitment you won't use")? Is the Register still sold as a standalone product at $3,500 per month, or has the product reduced to the transfer market?
15.5 **Outcome of the 8-week sprint.** No source records the status of the five facts: number of connected tenants and reports delivered, the aggregate number, whether the CFTC letter was filed on 13 Oct (today) and its tracking number, whether a first print occurred, whether the YC application and video were done. Also the result of the Azure partner meeting, the pilots, the counsel engagements, the CSP application.
15.6 **YC specifics.** Which batch and its deadline; whether the application is the 23 Oct submission; what "YC, M6 (Feb 2027)" corresponds to.
15.7 **Customers, partners and references.** Any named design partner, LOI, paid pilot, or permitted reference. The corpus names only outreach targets. Without them a deck must say "pre-revenue, pre-customer".
15.8 **Capital.** Source of the $400k in M1; cash on hand; the current ask, valuation and use of funds (not in my slice); whether any pre-seed or angel money exists.
15.9 **Actual headcount and plan after the pivot.** Whether any hire exists; a restated org plan and cost base for the assignment-market-first plan (the 86-head model has not been restated); who would be the desk lead; how advisory and legal retainers are budgeted.
15.10 **Regulatory standing in the founders' own words.** Counsel's opinions are not in the corpus (e.g., Monex actual-delivery question, conditional-search question, slice versus novation). The deck should not assert legal conclusions.
15.11 **Competitor and partner statements.** The treatment of Touchmark, Silicon Data, Ornn, OpenRouter, SF Compute, CME in public decks (the plan says never name Touchmark first).
15.12 **A locked external tagline.** The corpus offers several; none is stamped final for a deck. The H1 "Four numbers your finance team does not have." is called "do not improve" by SP2 for the marketing site; the product's lede differs.
15.13 **Government and public-audience facts.** The sources contain regulatory positioning (CFTC filing, MASAK/CBRT perimeter, KVKK/GDPR contacts, perimeter statements) but no statements aimed at policymakers beyond the comment letter, no public-interest claims, no impact figures. Do not invent.
15.14 **Brand assets.** Wordmark and lockup SVG files; whether the marks are in use on the live site (`public/mark-open.svg` exists there); an open Turkish-language brand book; whether the Geist-based app has any logo treatment at all (the app `public/` has no logo files; I did not inspect components for a logo).
15.15 **Team location and operations detail.** Whether Istanbul remains the only base; US presence; travel plan; the real cost base of the two founders today.

*End of notes.*
