# Landing references: digest for part 1

Two references, captured 16 Oct 2026 (Chromium headless, 1440×900, desktop only). Sources: `/Users/cagancaliskan/Desktop/T&E/work/landing/references/openhome/` and `.../linearity/`, plus eight lens analyses (design, motion, structure and tech for each site). Nothing was installed and nothing was started.

**The reading in one line:** take the look and the scene-to-scene feel from linearity. Take two mechanisms from openhome: the hero that becomes an object, and many parts that become one form.

## 1. The two sites

**openhome.com** sells an open platform and a hardware devkit for voice AI. Its first screen is near-black (#0e0e15) and carries one idea: a single light slab-serif headline at 103 px, one short line, one outlined button, and a 2D Rive canvas of blue pixel squares (a voice equalizer) filling the lower half. A row of partner logos sits at the bottom, and content waits about three seconds behind a logo loader. The first scroll is the wow. For 450 px the hero and the next section are both pinned. The hero is clipped (`clip-path: inset(… round …)`) and shifted down until the whole dark page has become a 1200×488 capsule on a cream page, exactly in the slot where the next section wants its picture. The hero text is gone by 180 px; the next headline is already printed above the capsule. It works mechanically for four reasons. One gesture does three things: it swaps the headline, flips the ground and turns the background into an object. Nothing is copied, so the continuity is literal: the canvas that was the background is the figure. A front-loaded quartic ease puts 63% of the change into the first 100 px, so the first wheel tick produces a large visible change. And the state is a pure function of scroll with no smoothing, so it feels attached to the hand and reverses exactly. The SDK section ("A Complete SDK for Voice AI Agents (and their developers)") turns the same principle into a set piece. A non-pinned 1440×1168 canvas has its geometry driven by 1303 px of scroll: about 150 coloured cells and small app-icon tiles fill in as an equalizer silhouette, thin out and scatter, then fly into the slots of a pixel-block "500+". It works because the reader causes many parts to resolve into one legible form. Two clocks run at once: geometry obeys scroll (jump back and forth and it lands on the right state instantly), while cell contents reshuffle on a time loop, so it never looks frozen. Its headline glows in letter by letter, in shuffled order.

**linearity.io** sells an AI design generator for on-brand campaigns. Its first screen is pure black, server-rendered and still on load. It holds a centred sentence-headline whose three inline chips (person, team, asset) swap one at a time every ~3.4 s, a glass prompt box with typewriter text, a glass pill and an orange pill button, and a logo bar. The first scroll happens inside one sticky scene 4410 px long. Over 800 px the hero fades to nothing while the prompt box shrinks to 60%. A second layer ("Prompted / in seconds / On-brand & Editable.") fades in, and finished campaign posters rise past it at different speeds, scales and arcs. The header slides away at ~150 px, and Lenis turns every wheel tick into a ~1.15 s glide. Further down, a dark device frame of rebuilt HTML UI rises, pins and slides while three step rows open in turn, and a horizontal pan carries the capabilities. What he loved works mechanically because the system has one ground and one ink. Every element differs only in size and white alpha, so scenes overlap and cross-fade without seams or bands. Colour lives only in content (posters, product mocks) and in the one orange action, so the eye knows where to go. The product is shown as simplified rebuilt UI inside a frame, never as a screenshot. What he disliked is one mechanism: on the step and role rows, a white line draws itself around a dark rounded-square icon tile as you scroll.

## 2. The look: linearity.io as a design system

Verdicts are against the house rules: **compatible**, **adapt**, **excluded**.

| # | Trait (what linearity does) | Verdict |
|---|---|---|
| 1 | **Ground.** #000 everywhere. No section ever changes colour; scenes separate by space, overlap and opacity. | compatible (dark landing next to a light app: Q2) |
| 2 | **Ink.** White at an alpha ladder (1 / .75 / .6 / .55 / .5 / .4). No grey hexes. | compatible |
| 3 | **Display.** A regular-weight grotesk (Acid Grotesk 400): 44.6 px heads, 75.4 px closer, line-height 1.0, −1% tracking. Bold once on the page. | adapt: needs landing display roles above the app's 24/30, and a licensed face |
| 4 | **Body and labels.** Inter 10.3–13.7 px at .4–.55 alpha. Uppercase tracked eyebrows over every head. | adapt: body ≥ 15 px and brighter (the answer never greyer than its question); eyebrows excluded |
| 5 | **Accent.** One orange (#ff4800) on the primary action and tiny tokens only. Green only as brush strokes. Saturated colour otherwise lives inside imagery. | compatible for the one filled button; brush strokes excluded (stroke-draw family) unless the founder says yes |
| 6 | **Surfaces.** Glass: white .05 / .06 / .10 fills with backdrop blur, no shadows. | compatible as fill; the double rim, gradient ring and spinning conic ring excluded |
| 7 | **Radius.** Full pill for buttons and chips, ~17 px frames and cards, ~10 px tiles, ~26 px input. | adapt to the house tiers (control 10, container 14, capsule for chips); pill buttons are the founder's call |
| 8 | **Imagery.** The product is never a screenshot: UI rebuilt in HTML/SVG inside a dark device frame. Proof of output is a field of art-directed posters at mixed scale and depth. | compatible for rebuilt UI; the field adapts to our own artefacts (no digits, no provider marks) |
| 9 | **Glow.** WebGL rainbow viewport-edge glow, warm wash behind the hero, four-colour halo under buttons, yellow inset glow, pricing radial. | excluded |
| 10 | **Grid and density.** rem-proportional scale (html .952vw), 16 columns, 34 px gutters. One heading, ≤ 2 buttons and one visual per viewport; h2 wraps at 3–4 words. | compatible |
| 11 | **Chrome.** Small left wordmark, no header bar or border, an 8-layer progressive blur behind it. Hides on scroll down, returns on scroll up. | compatible (the nav must fit the five-control rule) |
| 12 | **Motion personality.** Nothing on load. Long sticky scenes that hand off by opacity and scale. Lenis glide. Small time loops (chip swap, typewriter); hover label roll. | compatible; length adapts (78% of a 31-screen page is pinned); stroke draws and rings excluded |

## 3. The motion

Five mechanisms worth borrowing, openhome's two first. Cost is rebuild size in Next 16 with `motion`: S, M or L. No new dependency unless named.

### M1 · The hero becomes the next section's figure (openhome, first scroll)
**What.** The full-bleed hero shrinks into a rounded object that lands in the next section's media slot, while the headline hands off.
**Mechanism.** Wrap the next section in a container as tall as that section plus 450 px. Make the next section `position: sticky; top: 0` and lay the hero over it (absolute, full viewport, higher z). Read `useScroll().scrollY` with no spring; openhome's `scrub: true` has no smoothing. Drive two progress values: f = 1 − (1 − s/450)^4 and g = 1 − (1 − s/180)^2. GSAP's power3.out is quartic, not cubic; f(100) = .634 matches the capture. From f, build `clip-path: inset(T·f px L·f px round R·f px)` and `translateY(Y·f)` with `useMotionTemplate`. From g, drive hero text opacity 1→0 and the visual's scale 1→.85 and y 0→−118 px. Measure T, L, R and Y from the destination slot with a ResizeObserver: Y = slot centre − viewport centre, T = slot top − Y, L = side inset, R = the end radius. At 450 px release to normal flow; the clipped hero now sits exactly in the slot, and because it is the same element no swap shows. Gate it with `matchMedia(min-width)`. Below that width, and under reduced motion, render the end state statically.
**Cost.** M: one client component, no new dependency. clip-path repaints every frame (openhome accepts this); test it on the 8 GB machine.
**Verdict.** Compatible: it is a mask, not a stroke. Two founder calls remain: the end radius (openhome ends as a full capsule; the house container tier is 14 px) and whether the ground flips (Q2).

### M2 · Many parts become one form (openhome, SDK section)
**What.** A scroll-scrubbed stage where scattered cells assemble into one legible form, and come apart again if you scroll back.
**Mechanism.** Build a stage about 1.3 viewports tall, not pinned. `useScroll({ target, offset: ["start 0.95", "end 0.8"] })` gives p from 0 to 1 over ~1300 px, which is openhome's exact trigger. Precompute ~120–150 cells. Each has a start slot (scatter or silhouette), an end slot in the target form (or an exit), a colour band and a stagger d. Per cell, local progress = clamp((p − phaseStart − d) / span), eased in-out; lerp x, y and size from it. openhome's phases: fill in up to p .62, thin and drift over .68–.80, fly to the form over .86–.93, then hold and scroll away. Render as transformed divs (compositor only) or as one 2D canvas with DPR capped near 1.25. A separate slow timer swaps a few cells' contents; pause it off-screen and under reduced motion. Cells are `aria-hidden`; the real sentence stays in the DOM.
**Cost.** L. The slot maps and choreography tuning are the work. No Rive and no WebGL needed; openhome itself draws in 2D.
**Verdict.** Adapt. The payoff must be a word or a shape, never a number (no counters, no digits). Cells are fill-only: no outline, no glow. Use fewer, quieter cells than openhome's icon swarm, which reads as noise.

### M3 · Scene hand-off by fade and scale (linearity, first scroll)
**What.** Inside one sticky scene, the hero dissolves while the next idea fades in over it and objects drift past.
**Mechanism.** One sticky scene several viewports tall, driven by one `scrollYProgress`. Layer A (headline, focal object, buttons): opacity 1→0 over the first 800 px (close to power1.inOut), focal object scale 1→.6 from its centre. Layer B: opacity 0→1 over 800–1100 px, out again near the scene's end. A field of objects starts below the fold, holds until ~900 px, then rises 1:1 with 150–450 px extra lift each. Each also scales .9→1.1, its inner image counter-zooms 1.2→.9, and it drifts a little in x. Animate opacity and transform only. linearity adds Lenis (5.4 KB, a new dependency) so every tick glides; native scroll also works but snaps more (Q6).
**Cost.** M.
**Verdict.** Compatible. Fill linearity's dead beat: between ~500 and 800 px its screen is almost black.

### M4 · Pinned steps with a rebuilt product frame (linearity, how it works)
**What.** A pinned "how it works" where one rebuilt product frame changes state as three step rows open in turn.
**Mechanism.** A section 700vh tall with a sticky viewport. The frame rises 1:1, pins, then slides x 252→0 px (power2.inOut) over the first 1200 px while the text column fades in with x 40→0. step = floor(progress × 3), so each step gets 1200 px. The active row opens with `grid-template-rows: 0fr → 1fr` (.5 s) and a raised fill; inactive rows show the title only. The frame's content changes per step. Build it from our real app components with layout animations rather than a Lottie; the captured Lottie player alone is 81 KB.
**Cost.** M–L (L if every step animates real components).
**Verdict.** Compatible once linearity's step marker is gone. Show state by fill and expansion, and drop the 1 px white/8% row border.

### M5 · Small motion (both sites)
**What.** The small motions that give linearity its finish.
**Mechanism.** Header: the wordmark and a few items sit over a stacked progressive backdrop blur. Past ~150 px of downward scroll the header slides up 98 px in .3 s, and it returns on any upward scroll. Button hover: the label is two stacked copies that move together (−100%, and 100%→0) in .65 s `cubic-bezier(.785,.135,.15,.86)`. openhome's hover radius morph (square→round in .5 s) can sit on a filled button.
**Cost.** S: CSS plus a scroll-direction hook.
**Verdict.** Compatible. The radius morph passes between house radius tiers, so it is the founder's call.

### Avoid: the border draw
linearity's tile stroke is an SVG rect (rx 11, dasharray 165.2 = its own perimeter, rotated −90°, white with a 4 px white drop-shadow) laid over a dark icon tile. Its dashoffset is scrubbed 165.2→0 over ~1200 px, so a line crawls round the tile as a step progress bar.
It is banned twice over: by his veto, and as a ring plus glow on a container edge. Never put dash-offset or `pathLength` on an outline that follows a container, never build perimeter progress, never use rotating conic rings; show step state by fill.

## 4. Assets

| Kind | openhome | linearity | What Exchange of AI would own | Who makes it |
|---|---|---|---|---|
| Living hero visual | Rive 2D pixel equalizer and neon waves on a time loop | none; the prompt box is the visual | one living figure of our own: the published index drawn as quiet marks, or a field of commitment tiles | in-house, canvas or SVG. Rive would need a motion designer, self-hosted wasm and a CSP change |
| Scroll set piece | one Rive file (149 KB): cells → "500+" | brush paths drawn on scroll | the many→one assembly (M2) | in-house; a motion designer would refine timing but is not required |
| Product UI | none (links out) | rebuilt HTML/SVG in dark device frames, one Lottie | Sell screen, Buy sheet, the provider's sign-off, the register, built from our real components with demo data | in-house. Our strongest asset, since the product exists |
| Proof imagery | dithered duotone stills | about 24 art-directed campaign posters, some in AI-render style | a field of our artefacts: sign-off letters, listing cards, transfer records | in-house as HTML rendered to stills; a graphic designer would lift them to linearity's level |
| Brand motif | the pixel square, in font, arrow, numerals and loader | the mark, green brush, emblem ring | one geometric motif used everywhere | a design decision first; execution in-house |
| Display type | PP Right Slab Light, FT Activica Pixel | FFF Acid Grotesk | one licensed display face, self-hosted | a purchase; the founder chooses (Q5) |
| Icons | flat two-tone tiles, app icons | 24 px white line icons on .06 fill tiles | a small line set on fill-only tiles | in-house SVG |
| 3D, video, photography | none | none on the page (a demo video behind a link) | none needed | would need a render pipeline or a shoot; not recommended |

- Neither wow needs 3D, video or WebGL. openhome is 2D canvas; linearity is transforms and opacity. Both can be built in-house inside the CSP.
- What we cannot make well alone: art-directed imagery at linearity's level, and a typeface. Both are buys or commissions.
- Figures inside a rebuilt product frame are data, not prose. They must still read as illustrative, and no index value may look like a market claim (founder's line).
- Zero third-party requests: fonts, images and any wasm are self-hosted. Both sites break this rule (Google Fonts, unpkg, CMS image hosts, analytics).

## 5. Structure

0. Header
1. Hero
2. The first scroll: the hero becomes the figure ◀ **first product proof** (the published index, or the Sell screen)
3. What changes hands
4. How a transfer works ◀ **the rebuilt product frame**, pinned, three steps
5. The provider signs off in writing (the many→one set piece)
6. What we never hold
7. Four ways in
8. The price index
9. What we have built, what we are building
10. Questions
11. Close
12. Footer

openhome shows no product until 4.6 screens. linearity shows its input on screen one, outputs from the first scroll and rebuilt UI from about screen four. This skeleton follows linearity's timing and openhome's mechanism. Length is the founder's line; linearity runs 31 screens, openhome 11.

## 6. Catalog

For the build lane when the founder asks for a part; these are not proposals to him. The house rule installs 21st.dev items unmodified, so anything needing changes is **reference**: read its code, write our own.

| id | Name · author | What for | Fit |
|---|---|---|---|
| 18015 | Edge Blur · cult-ui | header progressive blur (M5) | install; no deps; one mask where linearity bands eight |
| 1673 | Progressive blur · ibelick | header progressive blur, banded (M5) | install; uses motion, already in the app |
| 31720 | Portfolio Scroll Grid · ruixen.ui | pinned title with a field of objects passing over it (M3) | install for the field; per-object parallax is ours |
| 20139 | Horizontal Scroll Gallery · pulkitxm | pinned horizontal pan | install; no deps |
| 1483 | Word Rotate · magicui | whole-chip or word swap in a sentence headline (sketch C) | install; a moving headline is the founder's call |
| 27105 | Text Blur Reveal · wensity | headline reveal by word or line, screen-reader text kept | install for a word fade; reference for openhome's glow |
| 26790 | Gooey Counter · hyperiux | many→one: glyph maps and nearest-slot assignment (M2) | reference only: timer → scroll; drop its goo filter and white grid stroke |
| 30145 | Pixel Flow Field · educalvolpz | a grid of cells shaped from text or an image (M2 target form) | reference |
| 31436 | SVG Clip Mask · educalvolpz | reveal through a mask that morphs on scroll (M1) | reference; an alternative to clip-path inset |
| 24466 | Scroll Reveal Image · unlumen | scroll-driven scale and radius (M1) | reference; it animates width with springs, openhome uses neither |
| 26064 | Sticky Content Wrapper · hyperiux | split-screen pinned steps (M4) | reference; GSAP inside, port to motion |
| 27355 | Phone Scroll Hero · ruixen.ui | a device frame climbing over the headline on scroll (M4) | reference; linearity's frame rises flat, with no tilt |

Held back: 18352 Line Draw SVG (stroke-draw family). Also 21901 Pulsing Border, 10382 Gradient Borders Button, 35186 Dash Button, 37564 Glowing Pricing Tiers and 18483 Waveform, which all carry edges or glows. Every logo marquee is out (no logo strips).

## 7. Concept sketches for part 1 (the hero + first scroll)

All three sit in linearity's look: black, white-alpha ink, one orange filled button. Headlines are placeholders. Both references break the five-control rule on screen one (openhome eight controls, linearity about twenty). Each sketch holds five: wordmark, two links, sign in, one filled button. Sign-in wording is the founder's line, since it implies a running venue.

**A · The surface becomes the figure** (M1)
- First screen: black. "[Headline]" in a large regular display, one short line, the filled button. The lower half is the published price index drawn as slow, fine marks, with no axes and no digits.
- First scroll: 450 px, pinned. The whole hero clips into a rounded object that settles into section 2's slot. The headline is gone by 180 px; "[Second headline]" already sits above the object, which is now the index chart in its frame.
- Ground: stays black, with the object lifted by tone, or flips light like openhome (Q2).
- Media: in-house canvas or SVG fed by our own index series.
- Cost: M.
- Risk: on black the object separates by tone alone. A moving index can read as a live market, so it must be the published series, not a ticker.

**B · Many become one** (M2, brought forward)
- First screen: black. "[Headline]", one line, the filled button. The lower half is a quiet field of small fill-only rounded tiles, a few drifting on a slow clock, in white alphas plus one accent.
- First scroll: ~1300 px, scrubbed and reversible. The tiles leave the scatter and assemble into one form: the shape of a single signed sheet, or the product's name. "[Second headline]" fades in over it.
- Media: ~150 DOM tiles or one 2D canvas, in-house.
- Cost: L.
- Risk: swarms read as noise (openhome's did). Dark rounded tiles sit close to the one he disliked, so they must never gain an edge. The payoff cannot be a number.

**C · Sentence, then the sheet** (M3 + M4)
- First screen: black. "[Headline]" is one sentence with up to three filled, non-interactive chips that swap whole (who, what, to whom), plus the filled button. Under it sits the rebuilt Sell screen, half in view and at rest.
- First scroll: 800 px inside a sticky scene. The text fades out while the Sell screen rises to centre and pins. "[Second headline]" fades in beside it; later beats advance the screen one state each (listed, signed off, transferred).
- Media: real app components with demo data inside a dark frame; no screenshots.
- Cost: M.
- Risk: swapping chips sit close to the rejected rolling headline. The one product object must not drift toward the rejected screenshot band.

## 8. Questions for the founder

1. Which part-one sketch do we build first: A, B or C, or a mix you name?
2. After the first scroll, does the page stay black like linearity, or flip to a light ground like openhome?
3. Should the headline appear at once, fade in as a whole line, or glow in letter by letter like openhome? (On 15 Oct you rejected a rolling per-letter headline.)
4. Header: a small left wordmark that hides on scroll, or openhome's centred mark above the wordmark? (On 15 Oct you rejected a brand-lockup header.)
5. Display face: a light slab serif like openhome, or a regular grotesk like linearity? And may we buy a licence?
6. Scroll feel: linearity's gliding smooth scroll, or native scroll like openhome?

## 9. What the capture could not see

- **Desktop only.** One viewport (1440×900) in headless Chromium. No mobile, tablet, Safari or Firefox. openhome's pin breakpoint is unknown.
- **Feel was not measured.** We have frames and fitted curves, not how it feels on a real trackpad. Lenis versus native (Q6) is best judged by hand.
- **openhome's Rive files were not saved.** Scene timing, state machines and the pointer effect on the SDK canvas are inferred from frames.
- **linearity's scripts were not saved.** GSAP settings, and whether its Lottie is scrubbed or played, are inferred. Its thresholds drift ~250 px between loads, and full.png is blank below 16384 px.
- **Reduced motion** was not emulated on either site.
- **The uploaded image** was matched by eye to the tile stroke (`border-kinds.json` #1). The capture also found a time-driven white ring, the spinning conic glass border. Both are excluded. Readings differ on whether finished tiles stay outlined; frame hiw-0031 shows them bare.
- **Not seen:** font licence terms, the purpose of openhome's 938 KB bundle, linearity's dropdowns, FAQ answers, pricing toggle and demo video.
- **Performance numbers** come from their sites, third parties included; ours would differ. Nothing was measured on this 8 GB machine.
