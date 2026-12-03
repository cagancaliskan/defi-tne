# Lane D (opus): sign-up opens on the answer the door promised (audit #4)

## Files changed
- `app/[locale]/(auth)/signup/page.tsx`: reads `searchParams.kind` and passes it to the form as `initialKind`. The footer's other-language link (`here`) keeps the kind.
- `components/auth/signup-form.tsx`: new optional prop `initialKind?: 'company' | 'personal'`, and `useState<Kind>(initialKind ?? 'company')`. The kind type is now exported as `SignupKind` (type only) so the page can name it.
- `tests/unit/components/auth/personal-forms.test.ts`: new describe, "where the chooser starts (initialKind)", with four tests.
- `tests/unit/auth/signup-page.test.ts`: new file with five tests. It is covered by P2-auth's `tests/unit/auth/**` glob in docs/ownership.json, so it needs no ownership row.
- Rollback copies of the three existing files are in `work/landing/part-7-audit/before/`. The new test file has no "before".

I edited no other file. No JSON, frozen file or landing component was touched.

## What item #4 became
- **The page.** `kindOf(v)` returns `'personal'` or `'company'` only for those exact strings. Anything else gives `undefined`: a missing key, an empty value, `Personal`, `COMPANY`, ` personal` or a repeated key (`string[]`). This copies `/contact`'s `aboutOf` pattern, so a query value never causes a 404 or a guess.
- **The form.** `initialKind ?? 'company'` is the starting state. The radio, its `onValueChange`, the fill, the fields of each answer, the action and the phone layout are unchanged. With `initialKind: 'company'` the markup is byte for byte the default's (after normalising the per-render idempotency key). With `'personal'`, everything before the answer's fields matches the default except which row is chosen: its checked state, the radio's dot and the roving tab stop.
- **Server and no-JS paths.**
  - The server renders the chosen answer and the client hydrates with the same prop, so there is no mismatch.
  - Without JavaScript, Radix's hidden radio posts the chosen kind. The test pins this: `personal` posts `['personal']` and the default posts `['company']`.
  - The server action still reads the posted `kind`, with its zod default `'company'`, and never reads the query.
- **Language switch.** `here = withQuery(routes.auth.signup, { kind })`, so switching language on `/signup?kind=personal` keeps "Just me". With no kind it is plain `/signup`, as before. This copies `/contact`'s `here` (see deviations).
- **Layout arithmetic (signup-form.tsx header, the D3 budget).** At 390×760 there are 617 px between the header and the footer.
  - A person's shape takes 524 px, so opening on "Just me" leaves 617 − 524 = 93 px spare.
  - That is the shortest of the three shapes: company 578, company on free mail 599.
  - Only the starting state changed and no CSS changed, so the 1440×810 `fits` budget (P03) and the landing at 1000×540 are untouched.
- **The other half of #4 is not in my files.** Linking the landing's people door to `?kind=personal` (and #3's teams door to `?kind=company`) is a change in `components/landing/who-for.tsx`, which belongs to the who lane. My page accepts both values today, so either door can land in any order.

## For lane E

### e2e/journeys/auth.spec.ts: one new test
Paste it inside `test.describe('open signup → waitlist (founder decision "Signup")', …)`, after the first test, so `kindRow` is in scope. It sends nothing. The `beforeEach` network header is harmless for a GET.

```ts
  /* Where the chooser starts (landing audit #4, 17 Oct 2026). The landing's "Join as yourself" opens
     /signup?kind=personal beside a picture with "Just me" chosen, so the form opens there too;
     "Join as a company" opens ?kind=company. Any other value, or none, is the form's own first
     answer. It is only where the chooser starts: the other answer is one press away. Nothing is sent. */
  test('?kind= sets where the chooser starts: "Just me" for personal, "A company" otherwise', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await page.goto(`/${locale}/signup?kind=personal`)
    await expect(kindRow(page, locale, 'personal')).toHaveAttribute('data-state', 'checked')
    await expect(kindRow(page, locale, 'company')).toHaveAttribute('data-state', 'unchecked')
    await expect(page.locator('[data-kind-fields="personal"]')).toBeVisible()
    await expect(page.locator('[data-kind-fields="company"]')).toHaveCount(0)
    // Only the start: the other answer is one press away (retried until the form has hydrated).
    await expect(async () => {
      await page.locator('[data-kind-option="company"]').click()
      await expect(kindRow(page, locale, 'company')).toHaveAttribute('data-state', 'checked', { timeout: 1_000 })
    }).toPass()
    await expect(page.locator('[data-kind-fields="company"]')).toBeVisible()

    for (const q of ['?kind=company', '?kind=anything', '']) {
      await page.goto(`/${locale}/signup${q}`)
      await expect(kindRow(page, locale, 'company'), q || 'no kind').toHaveAttribute('data-state', 'checked')
      await expect(page.locator('[data-kind-fields="company"]'), q || 'no kind').toBeVisible()
    }
  })
```

### e2e/journeys/landing.spec.ts
My markup needs nothing here: no landing selector, count or copy changes because of lane D. These two changes follow the who lane's door hrefs (#3 and #4). Apply them once, together with that lane's record if it sends the same edit.

1. Import: `import { routes, withQuery } from '../../lib/routes'` (it is `import { routes } from '../../lib/routes'` today).
2. The who doors (around line 969). Replace the `DOORS` table:
```ts
    const DOORS = [
      { key: 'people', link: 'signup', href: `/${locale}${withQuery(routes.auth.signup, { kind: 'personal' })}` },
      { key: 'teams', link: 'signup', href: `/${locale}${withQuery(routes.auth.signup, { kind: 'company' })}` },
      { key: 'providers', link: 'provider', href: `/${locale}${routes.forProviders()}` },
    ] as const
```
   In the file header (line 20), `signup · how · provider · waitlist` becomes `signup · signup · provider · waitlist`. The counts are unchanged: three `a[data-landing-link]` in who, no `[data-landing-cta]` in who, and two `request-access-outline` on the page.
3. A follow-through test. Add it under "(g) the doors", after "(g) the provider door opens the provider page":
```ts
  test('(g) the reader doors open sign-up on the answer their picture shows (audit #4)', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    for (const [key, kind] of [['people', 'personal'], ['teams', 'company']] as const) {
      await openLanding(page, locale)
      await page.locator(`main [data-landing-reader="${key}"] a[data-landing-link="signup"]`).click()
      await page.waitForURL((u) => u.pathname === `/${locale}${routes.auth.signup}` && u.searchParams.get('kind') === kind)
      await expect(page.locator(`[data-kind-option="${kind}"] [role="radio"]`)).toHaveAttribute('data-state', 'checked')
    }
  })
```

### docs/ui-rules.md §5 record text
Append under the part 7 records:

- **Part 7 · lane D: sign-up opens on the door's answer** (17 Oct 2026, opus; audit #4; backups in work/landing/part-7-audit/before/). "Join as yourself" sat beside a phone with "Just me" chosen, but it opened a form set to "A company". `/signup` now reads `?kind=`: `personal` opens on "Just me" and `company` on "A company". Any other value, or none, is the form's own first answer, never a 404. It only sets where the chooser starts. The visitor can still change it, the server reads the posted radio, and the other-language link keeps the kind. No CSS changed; a person's shape is 524 of the phone's 617 px. No catalog search: nothing was drawn, only a starting value wired through (`app/[locale]/(auth)/signup/page.tsx`, `components/auth/signup-form.tsx`).

## Commands (verbatim results)
- Rollback: `mkdir -p …/part-7-audit/before && rsync -R --ignore-existing "app/[locale]/(auth)/signup/page.tsx" components/auth/signup-form.tsx tests/unit/components/auth/personal-forms.test.ts …/before/`. Then `diff -q` of each copy against its file returned nothing, so the copies match the pre-edit files.
- `NODE_OPTIONS=--max-old-space-size=1536 npx vitest run tests/unit/components/auth/personal-forms.test.ts tests/unit/auth/signup-page.test.ts`
```
 Test Files  2 passed (2)
      Tests  15 passed (15)
   Duration  440ms (import 55%, transform 41%, tests 4%, worker 1%)
```
- Mutation check: I temporarily reverted the form to `useState<Kind>('company')`, ran the form tests and restored the file. Result: `× "personal" opens on "Just me": that row chosen, only a person's fields, nothing answered for them` · `Tests  1 failed | 9 passed (10)`. The restore was confirmed with `grep -c "initialKind ?? 'company'"`, which returned `1`.
- `npx eslint "app/[locale]/(auth)/signup/page.tsx" components/auth/signup-form.tsx tests/unit/components/auth/personal-forms.test.ts tests/unit/auth/signup-page.test.ts` printed no output: `eslint exit=0`.
- Not run, per the brief: typecheck, build, Playwright, the full vitest suite and the perimeter suite. The orchestrator and checker should cover:
  - **Typecheck** of the new optional prop. `exactOptionalPropertyTypes` is off, and `/contact` passes `initialInterest={… : undefined}` the same way.
  - **The perimeter and unit files that name the page as text:**
    - `tests/perimeter/loading-states.test.ts`: its EXEMPT reason, "reads no row", still holds, since a query parameter is not a row.
    - `tests/perimeter/quiet-pass.test.ts`: `auth.signup.lede` is unchanged.
    - `tests/unit/lib/contrast.test.ts` TEXT_SURFACES: no class was added.

  None of them pins the page's props.
- No server was started or stopped; the :3000 dev server was not touched. No database was touched and no .env value was read.

## Deviations
1. **The `here` prop carries the kind.** This was not in the audit's Change text. It is one expression in my page, following `/contact`'s `withQuery(routes.contact, { about })`. Without it, a Turkish visitor who switched language on `?kind=personal` would land on "A company" again, which is the same broken promise. Its output is `/signup` when there is no kind, so nothing changes for anyone else.
2. **The new page test file** (`tests/unit/auth/signup-page.test.ts`). The brief asks for unit tests of "both values and the default". Exporting `kindOf` from a Next page would be an invalid page export, and from the `'use client'` form it would be a client reference the server cannot call. So the page is rendered with its form and card stubbed, following the precedent of `tests/unit/auth/recovery-pages.test.ts`.
3. **The door hrefs are not mine.** The audit's "Link the people door to `?kind=personal`" is `components/landing/who-for.tsx`, the who lane's file. My side accepts both values now. The landing.spec edits above depend on that lane's hrefs.
4. **No catalog search** (21st.dev rule). This lane draws no UI: it wires a URL value into an existing component's starting state, which falls under the behaviour/bugfix exemption.
5. **No browser check.** Per the standing rules, I started no server and did not use the :3000 one. The orchestrator's captures cover the page. The fit arithmetic above rests on the form's own recorded D3 budget.
