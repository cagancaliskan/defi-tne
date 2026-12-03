# Lane A: the app code for go-live phase 1 (18 Oct 2026)

Items A to E of `work/prod/PLAN.md` (brief items A1 to A9). All of them are built and tested. Every public page is still `force-dynamic`. Nothing was committed. No server, database, Playwright, `.next/`, `e2e/` or `db/seed/**` was touched. The backups are in `work/prod/before/`.

## Files

**Added**
- `lib/site/metadata.ts`: a pure module. It holds `siteUrl`, `indexable`, `PUBLIC_ROUTES`, `NOINDEX_ALWAYS`, `NOINDEX`, `sitePath`, `isNoindexAlways`, `robotsFor`, `localizedPath`, `alternatesFor(path, locale)`, `disallowedPrefixes`, `siteMetadata` and `pageMetadata`, plus the constants `SITE_NAME` and `OG_IMAGE`.
- `lib/site/page-metadata.ts`: the server half, `publicPageMetadata()`. It reads the one translated string, `landing.meta.ogAlt`.
- `app/robots.ts` and `app/sitemap.ts`: both `force-dynamic`, both served at dotted paths.
- `app/icon.svg` is the package's `mark-solid.svg`. `app/apple-icon.png` is the package's `png/mark-solid-180.png`.
- `app/global-error.tsx`: a client component with its own `<html>` and `<body>`.
- `app/[locale]/(landing)/loading.tsx`: one `<div>` that fills the screen with the dark stage colour (`--landing-stage-0`) and carries `aria-busy`. No skeleton, no text.
- New tests:
  - `tests/unit/lib/site-metadata.test.ts`
  - `tests/unit/lib/site-robots-sitemap.test.ts`
  - `tests/unit/lib/page-metadata.test.ts`
  - `tests/unit/components/app/global-error.test.ts`
  - `tests/unit/shell/shell-footer.test.ts`

**Moved**
- `app/[locale]/page.tsx` → `app/[locale]/(landing)/page.tsx`. It only uses `@/` imports, so nothing broke. The page census stays at 55. `e2e/budgets.ts` is untouched (the key `home` still points at `/`).

**Replaced**
- `app/favicon.ico` is now the package's `favicon.ico`.

**Changed**
- `app/[locale]/layout.tsx`: `export const metadata` became `generateMetadata`, which returns `siteMetadata(...)`.
- These pages gained `generateMetadata`:
  - the landing, `method/page.tsx`, `series/page.tsx` and `series/[id]/page.tsx`;
  - `(auth)/contact/page.tsx`, `(auth)/login/page.tsx` and `(auth)/signup/page.tsx`;
  - `legal/_parts/legal-document.tsx` (`legalMetadata`) and the four legal `page.tsx` files.
- `series/[id]/page.tsx` now reads its headline through `cache()`, so `generateMetadata` and the page share one database read per request.
- `components/app/shell.tsx`:
  - a new `ShellFooter` type and `footer` prop; `<SiteFooter>` is drawn after `<main>` (outside it) when `!user && footer`;
  - the Staging chip now shows only when someone is signed in (see deviation 5).
- `components/app/shell-data.ts`: `ShellData.footer`, built for every shell.
- `lib/queries/auth/shell.ts`: a signed-in session's shell gets `footer: null`.
- Messages in EN and TR, then `pnpm merge-messages` (which rewrote `.generated/messages/{en,tr}.json`):
  - `auth.json`, `landing.json`, `method.json`, `index.json`, `legal.json` in both locales;
  - `tr/nav.json` only.
- `docs/ownership.json`: P0-scaffold gained rows for the two `(landing)` files, which replace the old `app/[locale]/page.tsx` row. It also gained `app/icon.svg`, `app/apple-icon.png`, `app/global-error.tsx`, `app/robots.ts`, `app/sitemap.ts`, `lib/site/**` and `public/og/**`, and one sentence in `$comment`. The ownership sweep reports none of these as unowned or as claimed by two packages.
- `.env.example`: one commented line, `# SITE_INDEXING=`, above the Part 3 marker (see deviation 11).
- Path references to the moved page:
  - code that reads the file: `tests/perimeter/{quiet-pass,no-underlines,area-gates}.test.ts` and `tests/unit/landing/closing.test.ts`;
  - comments only: `tests/unit/landing/{hero-scene,hero-tiles,chart-geometry}.test.ts`, `components/landing/{index-chart.tsx,how-steps.ts,hero-scene.tsx,how-scene.tsx}`, `components/index/published-table.tsx` and `lib/auth/landing.ts`.
  - The historical note at `tests/perimeter/no-underlines.test.ts:1214` keeps the old path on purpose.

## What the switch does

- **Only `SITE_INDEXING=on`, exactly, turns indexing on.** Unset, empty, `ON`, `true`, `1` or `" on"` all mean off, and off is how this build ships:
  - every page says `noindex, nofollow`, as before this lane;
  - `/robots.txt` says `Disallow: /`, then lists every always-noindex prefix too.
- **With the switch on:**
  - each public page says `index, follow`;
  - robots.txt says `Allow: /` and disallows only the always-noindex prefixes;
  - the sitemap is named either way: `<siteUrl>/sitemap.xml`.
- **The switch is read on every request.** All callers are dynamic. On Vercel, changing it takes a redeploy.
- **`siteUrl()`** uses `BETTER_AUTH_URL`, then `NEXT_PUBLIC_APP_URL`, then `http://localhost:3000`, and keeps only the origin. In staging and production it is always https.
  - This restates `appUrl()` rather than importing `lib/auth/server.ts`, which would start Better Auth and require its secret. `lib/auth/passkey-policy.ts` already does the same.
- **The sitemap** lists the eight public routes in both locales (16 URLs), each with its `en`, `tr` and `x-default` alternates. It then adds `/series/<code>` in both locales for each published series, read through `publishedSeries()`. Delisted series are left out.
  - `lastModified` comes from data, never from the clock: a series URL uses its `asOf` date, `/series` uses the newest of those dates, and the other pages carry none.

## The always-noindex list (`NOINDEX_ALWAYS`)

Each prefix covers the path and everything under it, with or without the locale, with or without a query string:

`/reset` · `/verify` · `/invite` · `/subscribe` · `/unsubscribe` · `/waitlist` · `/mfa` · `/forgot` · `/account` · `/settings` · `/register` · `/market` · `/desk` · `/compliance` · `/index` · `/provider` · `/admin` · `/regulator` · `/dev` · `/go` · `/back` · `/r` · `/api`

The prefixes are built from `lib/routes.ts` (`routes.*`, `AREAS`, `goHref`, `backHref`), not typed in by hand.

In robots.txt they appear as `/en/<prefix>` and `/tr/<prefix>`, except `/r/` and `/api/`, which have no locale. A test proves that none of these Disallow prefixes matches the start of any public URL, including `/series/<code>`, `/login` and `/signup`.

## Metadata, page by page

- **Root layout:**
  - `metadataBase = siteUrl()`;
  - title `{ default: 'Exchange of AI', template: '%s — Exchange of AI' }`;
  - description from `landing.hero.lede` in the page's locale;
  - Open Graph: `type: website`, site name, locale `en_GB`/`tr_TR` with the other as `alternateLocale`, one image `/og/landing.png` at 1200 × 630 with alt text from `landing.meta.ogAlt`;
  - Twitter: `summary_large_image` with the same image;
  - icons: `/favicon.ico`, `/icon.svg`, `/apple-icon.png`;
  - **`robots: noindex` always** (see deviation 1).
- **Public pages:** `title`, `description`, `alternates` (canonical plus `en`/`tr`/`x-default`→English, all absolute URLs), `robots: robotsFor(path)`, and a full `openGraph` (title, description, url, image). The page has to repeat the whole Open Graph block because Next replaces the layout's block rather than merging into it.

| Page | Title | Description | Canonical |
|---|---|---|---|
| `/` | `landing.title` (absolute: no template) | `landing.meta.description` | `/<l>` |
| `/method` | `method.title` | `method.meta.description` | `/<l>/method` |
| `/series` | `index.prices.title` | `index.meta.prices` | `/<l>/series` |
| `/series/[id]` | the series' display name | `index.meta.series` (`{name}`) | `/<l>/series/<code>`, even when opened by UUID or with `?chart=technical` |
| unknown series key | `index.prices.title` | none | none; `robots: noindex` |
| `/contact` | `auth.contact.title{Contact,Waitlist,Provider}`, chosen by `?about=` | `auth.contact.metaDescription` | always the bare `/<l>/contact` |
| `/login` | `auth.login.title` | `auth.login.lede` | `/<l>/login` (with or without `?next=`) |
| `/signup` | `auth.signup.title` | `auth.signup.metaDescription` | `/<l>/signup` (with or without `?kind=`) |
| `/legal/*` (four pages) | `legal.<kind>.title` | `legal.meta.<kind>` | `/<l>/legal/<kind>` |

**New message keys** (EN and TR; each sentence at most 15 words; no digits; `lint:copy` and the message tests pass):

`landing.meta.{description,ogAlt}` · `method.meta.description` · `index.meta.{prices,series}` · `auth.contact.metaDescription` · `auth.signup.metaDescription` · `legal.meta.{privacy,terms,cookies,kvkk}`

**Changed copy (A8):**

| Key | EN | TR |
|---|---|---|
| `auth.forgot.sent` | "If that address has an account, we have sent a reset link." | "Bu adrese ait bir hesap varsa sıfırlama bağlantısı gönderdik." |
| `auth.login.lede` | "Use the address you signed up or were invited with." | "Kaydolduğunuz ya da davet edildiğiniz adresi kullanın." |
| `auth.signup.lede` | "We review every request." | "Her başvuruyu inceliyoruz." |
| `landing.requestAccess` and `nav.items.requestAccess` | unchanged | both "Erişim talep edin" (they were the same string, and still are) |

## Footer for signed-out readers (A7)

In `<Shell>`, when nobody is signed in, `<SiteFooter>` is drawn after `<main>` (outside it) inside the shell's column. It uses the same labels as the landing's footer:

- the legal line;
- Sign in (`nav.items.login`) and Price index (`landing.header.nav.prices`);
- Method, Contact, the four legal links;
- English · Türkçe, where the other language opens the same page (`here` is the shell's `current` path).

Signed-in pages render exactly as before: `authedShellData` sets `footer: null`, and the Shell also checks `!user`.

The test asserts:
- a signed-out shell has exactly one `<footer>`, after `</main>`;
- a signed-in shell has none, even when the footer words are passed in;
- `authedShellData(null)` keeps the footer words and a session's shell data has `footer: null`.

## Global error page (A6)

It renders:
- its own `<html lang="en">` and `<body>`, with the app's stylesheet and self-hosted fonts and no theme stamp (it follows the operating system's theme);
- the Solid mark as inline SVG in `currentColor` (no request, no hex colour);
- "Something went wrong" (`h1`) and "Bir şeyler ters gitti" (`p lang="tr"`);
- one outline `Button`, "Try again", which calls `reset()`.

It shows no digits, no error digest and no external URL. The test calls the button's `onClick` and checks that `reset` ran.

## What the orchestrator must do

1. **Generate `public/og/landing.png`** (file still to be generated; no placeholder was made): 1200 × 630, locale-neutral, the white Open lockup on the dark stage colour. The root layout, every public page's `openGraph.images` and `twitter.images` already point at `/og/landing.png`. Until the file exists, link previews show no image.
2. **Typecheck and build.** I did not run either. The transpile pass is clean. Things to watch:
   - the `generateMetadata` parameter types: I used `{ params: Promise<{ locale: string }> }`, plus `id` for `series/[id]` and `searchParams` for contact, the same pattern the legal pages' default exports already use;
   - the `Record<'en'|'tr'|'x-default', string>` languages object against Next's `Languages<string>`;
   - the `ShellData.footer` field, which is now required: only `shellData()` builds a full `ShellData`, and `authedShellData` spreads it;
   - `app/global-error.tsx` imports `@/app/globals.css` and `@/app/fonts` (`next/font/local`) inside a client component.
3. **After `next start`, check:**
   - `/robots.txt` and `/sitemap.xml` (dotted paths, so the proxy skips them);
   - `/icon.svg`, `/apple-icon.png`, `/favicon.ico` and the `<link rel=icon>` tags (when both exist, Next's file-based icons override the `icons` field in the metadata);
   - `/` loads with a dark ground and no white skeleton;
   - `<head>` on `/en/method` shows `noindex` with the switch off, and `index` plus canonical and hreflang with `SITE_INDEXING=on`.

## Commands and verbatim results

| Command | Result |
|---|---|
| `pnpm merge-messages` | `merge-messages: en, tr — 7083 keys, 26 namespaces → .generated/messages/` |
| `pnpm lint:copy` | `lint:copy: clean — 1499 files, 75 strings, 5 patterns, 31 allowlist rows, TR denylist pending` |
| `pnpm lint:fmt` | `lint:fmt: clean — 1454 files` |
| `npx eslint` over every changed or added `.ts`/`.tsx` (directories for `lib/site`, `(landing)`, `series`, `legal`, `tests/unit/landing`) | `eslint exit 0`, no findings |
| `ts.transpileModule` pass (`reportDiagnostics`) | `transpile: 40 files, 0 with diagnostics` |
| Lane suite (below) | `Test Files 19 passed (19)` · `Tests 224 passed (224)` |
| Regression set (below) | `Test Files 37 passed (37)` · `Tests 827 passed \| 1 skipped (828)` |

**Lane suite:**

```
NODE_OPTIONS=--max-old-space-size=1536 npx vitest run --maxWorkers=2 \
  tests/unit/lib/site-metadata.test.ts tests/unit/lib/site-robots-sitemap.test.ts \
  tests/unit/lib/page-metadata.test.ts tests/unit/components/app/global-error.test.ts \
  tests/unit/shell/shell-footer.test.ts tests/perimeter/page-census.test.ts tests/unit/messages
```

**Regression set** (run because these tests read the files this lane changed; same flags, run one after the other):
- quiet-pass, no-underlines, area-gates, loading-states, inv-24-message-keys, house-style
- client-namespaces, landing-truth, env-names, env-boot, swallowed-reads
- no-third-party-browser, no-coloured-edges, ownership
- `tests/unit/legal`, `tests/unit/shell`, `tests/unit/auth/shell-palette`
- `tests/unit/charts/{series-page,prices-page,index-frame-fit}`
- `tests/unit/components/{account/pages,auth/customer-gate-hold}`
- `tests/unit/lib/{i18n-missing-message,page-states}`, `tests/unit/landing`

Two failures came up during the work and were fixed:
- `tr-vocabulary` rejected "the waitlist" outside `auth.contact.*`. The contact and signup descriptions moved to `auth.contact.metaDescription` and `auth.signup.metaDescription`.
- `closing.test.ts` built the old landing path with `join(...)`. It is updated.

## Deviations, each with its reason

1. **Default-deny instead of noindex on each private page.** The brief had the layout use the switch's setting and each always-noindex page or group layout turn indexing off.
   - Adding a layout to `(customer)`, `(staff)` or `(provider)` is not possible: `tests/perimeter/area-gates.test.ts` requires every layout under the area groups to be an area gate.
   - The token pages, `/waitlist`, `/mfa` and `/forgot` live in `(auth)` next to `login`, `signup` and `contact`, so one `(auth)` layout cannot tell them apart.
   - So the layout always says noindex, and the 11 public pages opt in through `robotsFor(path)`. The result matches the brief's rule ("index only when the switch is on AND the path is not always-noindex"), and it fails closed: a new page, a 404 or an unknown series is never indexable by accident.
   - `tests/unit/lib/page-metadata.test.ts` proves this two ways. It calls the layout's and every public page's `generateMetadata`. It also reads the source tree: exactly those 11 pages opt in, none sits under an always-noindex prefix, and no page or layout writes `index: true`.
2. **`alternatesFor(path, locale)` takes the locale as well**, because the canonical depends on which language the page is in.
3. **`/login` and `/signup` also got titles and opt in.** Under the brief's design they would have been indexable with the switch on; they are not in the sitemap.
4. **Description keys:** contact and signup use `auth.<page>.metaDescription`, because `tr-vocabulary` only exempts `auth.contact.*`. The other namespaces use `meta.*`. The legal descriptions sit in `legal.meta.*`, outside each document's subtree, because `tests/unit/legal/legal-pages.test.ts` allows only the declared section keys inside a document. Counsel's legal texts are untouched.
5. **The Staging chip is now hidden from signed-out readers.** PLAN phase 1 says it "shows on signed-in pages only; strangers see nothing of it", but the Shell drew it whenever the tier was staging. The fix is one condition (`tier && user`), and a test covers it.
6. **The footer appears on every signed-out Shell, not only the three pages named.** Other pages a stranger can reach inside the Shell (for example the signed-out refusal on `/index`) get it too, because the rule is "no session". It sits outside `<main>`, so the page budgets are unaffected.
7. **The `icons` metadata field is redundant** with the file-based icons, which take precedence. I kept it because the brief asked for it.
8. **Open Graph locale is `en_GB`**, because the copy uses British spelling.
9. **The sitemap does not catch a database error.** If the read fails, `/sitemap.xml` returns an error instead of a list with no series (the swallowed-reads rule).
10. **The package's `favicon.ico` holds only a 16 × 16 image**, although the package README says it holds sizes 16 to 256. I copied it as instructed. The 180 px apple icon and the SVG cover larger sizes.
11. **`SITE_INDEXING` is not in `scripts/env-check.ts`.** `tests/perimeter/env-names.test.ts` requires that table to equal the ADR-0017 §3 names paragraph plus `BETTER_AUTH_URL`. If `pnpm env:check` should list the switch, the ADR paragraph and `ENV_GROUPS` have to change together. That is for lane B or the orchestrator. The name is documented as a commented line in `.env.example` (above the Part 3 marker).
12. **`auth.signup.submit` is still "Erişim talep et" in Turkish.** It was not in the brief, and `e2e/journeys/auth.spec.ts` clicks that button by that exact name. The landing button and the nav item now say "Erişim talep edin".
13. **The global error page's Turkish line** is the brief's "Bir şeyler ters gitti". `errors.json` says "Bir sorun oluştu", but that file cannot be read from this page.
14. **Unrelated, already present:** the ownership sweep lists `public/brand/**` (8 files) as unowned. This lane did not create them.
