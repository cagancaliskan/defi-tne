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

---

# Build-time decisions recorded below this line

Everything above is BUILD.md §2, verbatim. Everything below is a decision taken during
the build, each one recorded because a future session would otherwise reverse it.

## Contrast — the §16 gate is scoped, the §4 tokens are NOT changed

BUILD.md §16 asks for "body contrast ≥ 7:1 in both themes". BUILD.md §4 forbids adjusting
the tokens. Measured, both cannot hold. The tokens win; the gate is scoped. Measured WCAG
ratios from §4's own hex values:

| token | on --bg light | on --bg dark | on --panel light |
|---|---|---|---|
| --fg    | 16.19 AAA | 15.61 AAA | 15.23 AAA |
| --mut   |  5.63 AA  |  6.83 AA  |  5.29 AA  |
| --faint |  3.09 lg  |  4.34 AA-lg |  2.91 FAIL |
| --signal|  5.82 AA  |  8.77 AAA |  5.48 AA  |
| --ghost |  1.61 FAIL|  1.87 FAIL|  1.52 FAIL |

The rules that follow from it, and they are binding:

1. `--fg` carries body copy. It clears 7:1 at 16:1. The gate applies here and only here.
2. `--mut` has an explicit AA floor of 4.5:1 and keeps the step descriptions and the
   provenance chip. That two-tone register is doc 18's load-bearing detail.
3. `--faint` never carries text at all. Measured 3.09:1 in light, which fails AA for any
   text below 18.66px, and 2.91:1 on `--panel`, which fails outright. It is a rule for
   non-text only. Four places broke this on the first pass and axe-core caught all four.
4. `--ghost` never carries a glyph. The empty slot's em-dash is `--mut` inside a `--ghost`
   dashed frame. Otherwise the most honest element on the site sits at 1.61:1.

Do not "fix" this by darkening a token. §4 is settled and approved.

## Locale — the build machine is Turkish and the buyer is not

PRD §2.11.3. Turkish locale renders `2.190,50` where a US CFO expects `2,190.50`.

- No formatting call may read the ambient locale. Every one passes `'en-US'` explicitly.
- Bare `toLocaleString()` is banned by ESLint inside `app/` and `components/`, alongside
  `new Date()` and `Date.now()`.
- `pnpm test:golden` runs twice — once normally, once under `LC_ALL=tr_TR.UTF-8` — and
  fails on any byte difference. It is part of `pnpm check`.

## The copy denylist is 43 strings, not BUILD.md §11's 34

INDEX.md says "26 strings, doc 07 §7.3 and doc 17 §9". Both halves are wrong: the second
table is doc 17 **§8.1**, and the real distinct count is 43. `scripts/deny.ts` is built
from the corpus's own merged list in `paket-1-insa.md`, not from §11's transcription.

BUILD.md §11 claims "exactly two deliberate allowlists". That is false against §9's own
copy. The real set lives in `scripts/allowlist.ts`, every entry carrying the corpus line
that authorises it. Never add one without that citation.

## `n` is three numbers, not one

BUILD.md §8 counts only rated rows. It also says providers who refuse to publish are
"counted in the panel and reported as such — the finding closest to the thesis", and then
§9.2 renders only "n providers", which silently drops them. `Observation` therefore
carries `n` (rated), `panelSize`, and `quoteOnly`, and the provenance line reports all
three.

## Motion is 6.0s, not §10's 7.0s

§10 specifies 5.3s + 1.7s and §16 accepts only ≤ 6s. The hero cadence is 950ms per row,
not 1150ms: 3.8 + 0.5 + 1.7 = 6.0s.

## §1.5 and §4 are overridden — presentation only, and the line is exact

Three rounds of visual rejection ended with the diagnosis that §4 (five flat tokens, 2px
radius, no shadows) and §1.5 (no gradients, no depth, no hero) TOGETHER SPECIFY a
well-typeset HTML document — which is what was being rejected. A fourth pass inside them
would have produced the same page. Depth, gradient, glow, grain, a hero and a module layout
are in, on Cagan's instruction.

What is NOT relaxed is anything carrying a truth claim rather than a taste one:

- amber still means transacted, appears exactly once, and the empty slot stays empty
- no number reaches the DOM outside the capture and the `<Figure>` contract
- no customer logos, no testimonials, no fake counters, no savings percentage
- every route still renders complete with JavaScript disabled
- the denylist, the provenance chain and the corrections log are untouched

The dark ground was deepened from §4's `#0f1519` to `#090d10`. §4's five HUES are unchanged;
what changed is the surface they sit on, because a mid-slate reads as "default dark mode".

## Two colour systems, and they must never meet

1. **`figureTone()` in `lib/observation.ts`** maps `sourceKind` to colour for every
   `<Figure>`. Only `'transacted'` is amber. This is enforced by the type system and is the
   most load-bearing colour decision in the project.
2. **The rate ramp** in `components/market-table.tsx` — twelve buckets between
   `--color-ok` and `--color-critical`, green at the panel low through red at the panel
   high. It lives ONLY in the market table, on posted rates.

The ramp exists because Cagan asked for Binance's green-cheap/red-expensive encoding
"while explicitly telling what we know", so the table caption states in full that colour
marks position within the panel's posted range and nothing else — these are not
like-for-like products and green is not a recommendation. Never let the ramp touch a
`<Figure>`, and never let amber touch a posted rate.

`.pm-on` / `.pm-off` on the disclosure matrix use the same two hues for the one binary that
needs no disclaimer: the seller printed a rate, or did not.

## Display face: Martian Mono, and it is the SECOND override of §5

§5 mandates Newsreader. Departure Mono replaced it; Cagan retired Departure at the fourth
visual pass because a bitmap face degrades at display scale. Martian Mono (OFL-1.1, via
`@fontsource-variable/martian-mono`) is instanced at `wght=800 wdth=80` before subsetting —
`varLib.instancer` MUST run before `pyftsubset` or the gvar deltas survive and the file
barely shrinks.

Coverage is the Google Fonts **latin** cut, verified by hand: it carries ASCII, the dashes,
the curly quotes and `×`, and it does NOT carry the Turkish letters or the arrow and maths
signs. That is correct because the display face only ever sets UI strings we author — but a
future heading in Turkish would render tofu. **There is no `scripts/check-glyphs.mjs`.** The
note in `scripts/glyphs.json` that claimed one was wrong; nothing verifies this automatically.

## Binance is the structural reference, and its type is BinanceNova

Read from the live product, not from secondary sources: panels separate by a 4px GUTTER on a
darker canvas, not by borders; data tables have ZERO row borders and hover is a rounded inset
fill; the type scale is 10/12/14/16/20 and nothing between; semantic colour lands on the
semantic cell only, never the whole row; and their neutrals are blue-cast, never pure grey.

Their product face is **BinanceNova**. BinancePlex is legacy and now survives only inside
their cookie widget. Do not repeat the claim that Binance uses IBM Plex — it is unverified,
and IBM's OFL Reserved Font Name makes the obvious inference legally awkward.

The one thing deliberately NOT taken is Binance's gold. That hue is `--color-signal` here.
