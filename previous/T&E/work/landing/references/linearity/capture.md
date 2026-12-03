# linearity.io capture (16 Oct 2026)
Chromium headless, 1440x900, DSF 1, en-US, Chrome 131 UA. HTTP 200, title "Linearity | AI Design Generator: Editable, On-Brand Campaigns", Nuxt 3 app. Not blocked. No cookie banner rendered (Cookiebot script loads, dialog element never appears; nothing clicked). Total document height after hydration 28292 px. All scroll values below are scrollY px at 1440x900. The page is dark only: html bg #000000, sections transparent.

## First screen (scroll 0)
- Header: fixed, 98 px tall, transparent (no bg, no border). Logo svg 8rem x 1.5rem at x=34. Nav: Use cases, Products, Business (chevron), Enterprise, Blog, Guides, Learn (chevron), Pricing, Company; Inter 13.71px/400, white (75% idle, 100% hover). Right: "Log in" 12px/500 text, glass pill "Get started" 97x38. Behind header: .blur-overlay 200 px, 8 stacked backdrop-filter layers (blur 0.08 / 0.16 / 0.33 / 0.66 / 1.3 / 2.6 / 5.3 / 10.5 px) each masked by a 12.5%-step linear-gradient (progressive blur) over a black-to-transparent gradient.
- Header hides (translateY -97.7 px, 0.3 s ease) once scrollY passes ~150-200; reappears on scroll up (at 450 after scrolling up it is shown).
- h1, centred, 2 lines. Line 1 "Let [avatar pill] from [team pill] create [asset pill]" AcidGrotesk 34.29px (2.5rem)/500, ls -0.01em, lh 1.16; plain words rgba(255,255,255,.42); pills are inline buttons (radius 9999, bg rgba(255,255,255,.10), 1px inset ring rgba(255,255,255,.16), blur .5rem; team pill tinted green rgba(52,199,89,.3) with .8 ring). Line 2 "On brand. Every time." 45.25px (1.32em)/700, #fff.
- Prompt box 500x151 at x=470,y=393: bg rgba(255,255,255,.10), radius 25.7px, blur .75rem, 1px spinning conic ring; typewriter text "Slides for [My Brand]'s ..." (Inter ~10px), orange round arrow-up submit button bottom-right. Under it a 10.29px/14.4px paragraph rgba(255,255,255,.4).
- CTAs y=602: glass "Get started" 127x41 and orange "Contact sales" 127x41 (12px/500, bg #ff4800, inset glow #ffd900).
- "Scroll down to explore" (shimmer text, bouncing arrow) y~790-811. Bottom bar y~838: 1 px hairline, glass play button + "Watch the 60-second demo", logo marquee (Apple, SUPERWALL, cada, snaptrude, dash0, Meta...) edge-masked, "Editor's Choice / App of the Year" laurel badge (cross-fades on a timer).
- No intro animation on load: content is server-rendered and visible at first paint (frames/load-*.jpg from 0.7 s). Glow canvas absent until first scroll/pointer input.

## Sections (document y at 1440x900)
1. 0-5310 Hero scene. Sticky grid (h-screen) pinned 0-4410. Layers: A prompt hero; B "REAL OUTPUTS / Prompted | Designed | Created in seconds / On-brand & Editable." + 3 dots + paragraph; C 24 scattered poster/thumbnail cards (12.6-17.1 rem wide) in a 3510 px tall list; D fixed WebGL edge glow.
2. 4410-10710 "HOW IT WORKS / Describe it. Tweak it. Use it everywhere." (h-[700vh]=6300 px, pinned 4410-9810). Left: dark device frame 677x480 (bg rgba(255,255,255,.05), radius 17.14px, blur 171px) holding a lottie "design canvas" + toolbar; right: 3 step rows with icon tiles, Get started / Contact sales.
3. 10710-11782 "THE DIFFERENCE / They build image generators. We built a design engine." Two phone-format poster mock-ups (flat bitmap vs layered file with LAYERS panel + colour dots), captions, 2 CTAs; two #08C380 arcs draw behind.
4. 11782-24944 Capabilities scene (section pinned 11800-24000): horizontal pan "Everyone creates. Brand stays in control." (roles flow diagram) -> "Your brand, built in." -> "More campaigns. Same team." with a 6243 px wide #08C380 brush path, then "One brand. Every team asset" (rotating logo emblem ring, posters drifting up, 5 role rows with icon tiles: Marketing, Social, Ecommerce, Performance, Events).
5. 24405-25473 Pricing "Pay for speed. Keep the control.": 5 cards Free $0, Pro $10, Studio $30, Business $80, Enterprise Custom; monthly/yearly toggle; heading column sticky at top 51 px.
6. 25472-26422 FAQ "You've got questions. We've got answers" (accordion rows).
7. 26423-27007 "One prompt, every marketing asset." h2 75.43px, ls -0.754px, prompt box.
8. 27006-28292 Footer: link columns (Download, Linearity AI, Solutions, Design Apps, AI Features, Features, Compare, Company, Support, Resources) + wordmark at ~full width + logo marquee.

## Fonts (all self-hosted, www.linearity.io/fonts; no external font host; 5 requests 455 KB)
- AcidGrotesk (FFF Acid Grotesk) 400/500/700: headings, hero, h2/h3, prices. Inter 400/500: body, nav, buttons. AcidGroteskSubset (inline base64) for footer/fallback. MonumentGrotesk declared, never loaded.
- html font-size 0.9523809524vw (13.714px at 1440, 16px from 1680); everything is rem so the layout scales proportionally.
- h2 3.25rem=44.57px/400/lh 1em/ls normal; h3 1.5rem 20.57px/500; body 13.71px/20.57px rgba(255,255,255,.55); eyebrow .75rem/500 uppercase ls .165rem rgba(255,255,255,.5); nav 13.71/400; buttons 12px/500.

## Colour system
- Bg #000000. Text #ffffff and white at .75 / .6 / .55 / .5 / .42 / .4. Surfaces rgba(255,255,255,.05) (40 elements), .06 (tiles), .10 (pills, prompt box), rgba(0,0,0,.1) overlays. Hairlines rgba(255,255,255,.08) and #FFFFFF0F.
- Accent orange #fd7c0f (--kp-orange), #ff5e23, hover #e54e1b, tint #230f05; primary button #ff4800 with inset #ffd900. Green #08C380 (brush strokes), #34c759 (team pill tint). Button halo gradient #08C380 > #FD7C0F > #FF2B2B > #9500FF (blurred 1.375rem, 65%). Edge glow shader colours #ffff22 #ff9cff #54ffff #ff9638. Pricing hover glow radial #7f3e08 > #fd7c0f > #ffd900.
- Radii: pill buttons/pills 9999px; cards and device frame 17.14px (1.25rem); step rows 18px; prompt box 25.7px; icon tiles 10.29px (.75rem); button halo 2.75rem; tokens --kp-radius sm .75 / md 1 / lg 1.5rem.
- Layout: container max 1680, px 2.5rem, 16-col grid gap 1.25rem. Sections have no dividers or colour changes; separation is overlap (negative margins mt -100dvh, -25rem, -60dvh) and opacity hand-offs between pinned scenes. 1 px .h-line hairline only in hero bottom bar and footer.

## Assets
- 98 img, all same-origin (/images/..., /.netlify/images resizer): svg 47 (logos, icons), jpg 30, png 20, webp 1. No video. 57 inline svg (line icons 24 px, brush paths). Posters/thumbnails are finished campaign designs (ads, covers, social cards). Device UIs are HTML/SVG, not screenshots.
- 1 canvas: canvas.glow-overlay 1440x900 fixed, WebGL, custom GLSL (rotating 4-colour field, squircle edge mask, blue-noise dither, bloom, pulse), mounted after first interaction. TresJS/Three module loaded, no canvas mounted. 1 lottie (vue3-lottie) in the device frame; frame ranges per step 47-420, 420-615, 615-1439.
- Transfer: scripts 176 req 2.38 MB, images 136 req 1.60 MB, fonts 455 KB, css 22 KB (+inline), same-origin total 3.66 MB; third parties GTM, Facebook, HubSpot, Hotjar, Cookiebot, Ahrefs, chatbot.com, lemlist.

## Libraries
Nuxt/Vue 3; Lenis (window.lenis, html.lenis; duration 1.2, easing min(1,1.001-2^(-10t)); a 400 px wheel moves scroll 0 to 400 over ~1.15 s, native is instant); GSAP + ScrollTrigger (scrub:true everywhere) + SplitText; Swiper (fade, autoplay, pagination); vue3-lottie; own WebGL. No framer-motion, rive, spline. 14 window scroll listeners, 0 IntersectionObserver instances.

## What animates
Load: nothing. Continuous (time): pill rotation one pill per ~3.4 s (asset, team, person in turn; vertical 0.16em slide + blur .16em + opacity, .36s cubic-bezier(.32,.72,0,1)) with the prompt typewriter retyping a matching sentence (~10 characters per 0.26 s); logo marquees linear 19 s and 26 s; glass ring spin 4 s linear; text shimmer 6 s; arrow bounce 1 s; badge cross-fade.
Hover (frames hover-*.png, hover.json): buttons: label is two stacked copies, translateY 0 to -100% in .65s cubic-bezier(.785,.135,.15,.86), inset glow grows (orange 14.6 to 17.6 px blur; glass 9.4 to 14.4 px, alpha .16 to .24). Pricing card: inner radial glow opacity 0 to 1. Hero thumbnails: blue selection frame plus name label appear (draggable, cursor-grab). HIW step row: no computed change. Nav items: colour .75 to 1 in .2 s; dropdown panels.
Scroll (px):
- 0-800: layer A opacity 1 to 0 (.99@100, .54@400, .12@600, 0@800); prompt wrap scale 1 to .6 (.906@300, .764@450, .649@600, .6@800), power1.inOut.
- ~150: header slides up out of view.
- 800-1100: layer B opacity 0 to 1 (.11@850, .65@950, .99@1050); fades out 3250 to 4100.
- 0-4410: thumbnails list is stuck until scrollY 900, then scrolls up 1:1; each card tweens y (-150 to -450), scale .9 to 1.1, x drift +-3-6vw (randomised per load), inner image scale 1.2 to .9.
- Headline word swaps (vertical 46.8 px slide, masked, opacity swap within ~100 px): Prompted>Designed ~1700 (probe 2) / ~1950 (probe 1), Designed>Created ~2500 / ~2700; ScrollTrigger refresh shifts these by ~250 px between runs. Squiggle underline #08C380 redraws on each swap (dashoffset 239 to 0).
- ~3510-4410: device frame rises from below (1:1), then pins; layer B gone by 4100.
- 4410-9810 HIW (1 unit = 1200 px): device frame translateX 252 to 0 (power2.inOut) 4410-5610; right panel opacity 0 to 1 and x 40 to 0 over 4650-5850; step tiles draw at 5610-6810, 6810-8010, 8010-9210; lottie advances per step.
- 10200-11400: two brush arcs draw (dashoffset 1134/1164 to 0).
- 11800-24000 capabilities pinned; horizontal pan; big brush dashoffset 7139 to 0 over ~11200-16800; role tiles draw in order Marketing 18850-19150, Social 19300-20260, Ecommerce ~20260-21220, Performance ~21220-22180, Events ~22180-23200.
- No shape morph found. Masks: marquee edges, header progressive blur, glass-border mask-composite, glow squircle mask.

## The disliked scroll border (details: border-kinds.json, border-dom.json)
- It is an SVG <rect> overlay on a dark icon tile. Tile: 3rem square (41.14px at 1440, 48px at >=1680), radius .75rem, bg rgba(255,255,255,.06), icon 1.5rem white line svg. Overlay svg viewBox 0 0 48 48, rotate(-90deg), filter drop-shadow(0 0 4px rgba(255,255,255,.25)); rect x1 y1 w46 h46 rx11, fill none, stroke white, stroke-width 2, stroke-linecap round, stroke-dasharray 165.2 (perimeter), stroke-dashoffset scrubbed 165.2 to 0.
- Driver (HIW): GSAP timeline scrub, stepProgress 0 to 3 linear, JS sets --desktop-stroke-offset on the section, CSS maps it to stroke-dashoffset. One tile draws at a time; finished tiles stay fully outlined, waiting tiles have no outline. Roles list uses the same rect with a 100 ms linear transition. Mobile: 4 s CSS keyframe drawProgress.
- Frames: frames/tile-draw-hiw-* (5500-6900 step 25), frames/tile-draw-roles-* (18500-19900 step 25), 3x crops frames/border-tile-draw-*, strips border-draw-strip-hiw.png / -roles.png.
- Other white borders, not scroll-driven: spinning conic glass ring (4 s) on buttons and prompt box; static 1 px gradient hairlines (mask-composite).

## App-icon tiles
Only the 3rem tile above (and the 5 role rows): flat rounded square, no gradient, no shadow, no border on step tiles (role tiles add 1 px rgba(255,255,255,.08)), white outline icon centred; sits left of title+paragraph inside a row card (18px radius, gradient white .04 to .02, 1 px rgba(255,255,255,.08), padding 1.25rem).

## Not captured / limits
- full.png: pixels below y=16384 are white (Chromium capture limit) and scroll-driven content shows its scroll-0 state; use frames/ for the real page. Sequences are capped at 60 frames: whole page at 464 px steps; dense 100/120 px runs on hero, HIW; capabilities at 240 px. Mobile widths, dark/light variants, FAQ open state, pricing toggle states, video demo modal not captured. Scroll thresholds vary ~250 px between loads.
