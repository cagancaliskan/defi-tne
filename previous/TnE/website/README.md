# exchangeof.ai

The public site for Exchange of AI. Static Next.js 16, no client runtime, six routes.

Read **CLAUDE.md** before changing anything — it carries BUILD.md §2 verbatim plus every
decision taken during the build that a future session would otherwise reverse.

## The freeze

> **After this ships, the only directories that may change are `data/` and
> `content/notes/`, until 23 October 2026.**

This is a schedule constraint, not a quality one. `14-yc-roadmap.md` §4 and
`17-distribution-and-audience.md` §9 both forbid design-system work inside the eight weeks
to 23 October, and doc 18 is blunt about why: *"a week spent on CSS is the documented way a
technical founder loses a batch cycle."*

The site is finished so that the eight weeks do not have to pay for it. Adjusting the
letter-spacing in week three is the failure mode this rule exists to prevent — so if you
want to, you have to argue with this paragraph in writing first.

Filling the amber slot is a `data/` change: two values in `data/measured.json`.
Publishing a note is a `content/notes/` change. Both are inside the freeze by design.

## Commands

```
pnpm dev              # next dev
pnpm build            # guard -> subset fonts -> lint -> build -> strip runtime -> headers -> measure
pnpm check            # everything below, in order, and what CI runs
pnpm lint:copy        # 69 forbidden strings, 4 patterns, 13 annotated allowlists
pnpm lint:data        # schema, evidence on disk, marks === n, method anchors resolve
pnpm test:golden      # fmt-v0 byte-for-byte, run twice: en_US and tr_TR
pnpm test:e2e         # 49 gates, desktop
pnpm test:e2e:all     # plus 320px
pnpm lighthouse       # all six routes, mobile throttling
pnpm capture:evidence # re-file the pricing-page evidence for a capture
pnpm fonts            # re-subset the three faces
```

## The monthly recapture

The whole point of the dataset is that it repeats. Same protocol, same day of month, as a
**new immutable file** — a published figure is never edited.

```bash
cp data/h100-posted-2026-08.json data/h100-posted-2026-09.json   # edit rows + capturedAt
pnpm capture:evidence data/h100-posted-2026-09.json
pnpm lint:data
```

Three captures make a time series with a stated method, which is the first artefact in this
project's life that genuinely looks like index work.

## Things that will look wrong and are not

- **The amber slot on the home page is empty.** It stays empty until a real brokered
  transaction exists. BUILD.md §19 names filling it as the most likely and most costly
  temptation in the build. The empty slot is the argument.
- **There is no React on the client.** `scripts/strip-runtime.mjs` removes it after export,
  and `scripts/guard-no-client.mjs` fails the build on any `'use client'`. That is what buys
  the 60 KB budget and the nonce-free strict CSP. Read the header comment in either file
  before changing it.
- **Three providers on the dispersion plot have no rate.** They are counted, named and
  excluded. Dropping them would flatter the sample.
- **`--faint` and `--ghost` never carry text.** Measured, they fail AA. See CLAUDE.md.
