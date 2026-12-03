/* The canonical route map. Plan "Page map"; ADR-08: the active organisation lives in the
   session, so no route carries an org slug. Every path here is an INTERNAL pathname —
   locale-less — and `Link`/`redirect` from `@/i18n/navigation` prefix `/en` or `/tr`.

   Rules:
   - Components never write a path string; they import from here. `e2e/routes.ts` (P6)
     walks this object to smoke every page in both locales.
   - Dynamic segments are functions so a typo in an id cannot become a route.
   - Routes under `outside` are NOT under `[locale]`: the report link and the APIs. The
     proxy matcher excludes them.
   - Authored in P0 and frozen in P2 before the wave-2 fan-out. Reopened 22 Sep 2026 for the
     customer workspaces. A key may be renamed or removed only in the same commit as its
     `RETIRED` row, its `DYNAMIC`/`SUPPRESSIBLE`/`VARIANTS` entries in `e2e/routes.ts`, and the
     redirect that keeps the old path answering 308 — a retired path never 404s.
   - `withQuery` and `RETIRED` live BESIDE `routes`, never inside it: `e2e/routes.ts` walks
     every leaf of `routes` as a page to sweep, and neither of those is a page.
   - This file imports nothing. `next.config.ts` reads `RETIRED` from it, and `e2e/routes.ts`
     and `lib/nav/tabs.ts` import it outside the Next runtime. */

export const routes = {
  home: '/',

  /* /CONTACT (Round 3 · Stage 6, lane B; plan Part 5a; founder, 10 Oct 2026). One signed-out form for
     a person not ready for an account: "Contact us", "Join the waitlist" (`?about=waitlist`) and an AI
     provider's enrolment (`?about=provider` — the landing's future "For providers" link). The two
     builders are the same page with its title switched, swept as `contact` (e2e/routes.ts). */
  contact: '/contact',
  joinWaitlist: (): string => withQuery(routes.contact, { about: 'waitlist' }),
  forProviders: (): string => withQuery(routes.contact, { about: 'provider' }),

  auth: {
    login: '/login',
    signup: '/signup',
    waitlist: '/waitlist',
    invite: (token: string) => `/invite/${token}` as const,
    forgot: '/forgot',
    reset: (token: string) => `/reset/${token}` as const,
    /* The safety net for reset links minted before SECURITY-R1 (SEC-003): Better Auth sent
       people to `/reset?token=…` (or `?error=INVALID_TOKEN`), and only `/reset/:token` was a
       page. It forwards a token to `reset(token)` and says a broken link has expired. Nothing
       links here; it exists so an old mail still lands. */
    resetLegacy: '/reset',
    /* The applicant's email confirmation link (SEC-L2; founder decision 29 Sep 2026, option A).
       Reachable signed out like `reset`; opening it confirms nothing — the page's one button
       does, so a mail scanner's prefetch cannot spend the link. */
    verifyEmail: (token: string) => `/verify/${token}` as const,
    /* The sign-in code step (SEC-011): after the password, when two-step sign-in is on. */
    mfa: '/mfa',
    /* THE WEEKLY PRICES EMAIL (Round 4 · Part 2; L-PRICES). The two links its mails carry, each
       an AuthCard page reachable signed out with one sentence and one POST button — opening the
       link does nothing, so a mail scanner's prefetch cannot confirm or unsubscribe anyone.
       `subscribe` confirms a pending address (`prices.confirm`, 48 h); `unsubscribe` deletes the
       row (`prices.weekly`'s footer). Each token is one-time and only its SHA-256 is kept
       (core.prices_subscriber, 1007). Under `auth` because they are its flow pages
       (app/[locale]/(auth)/{subscribe,unsubscribe}/[token]): public, like `verifyEmail`. */
    subscribe: (token: string) => `/subscribe/${token}` as const,
    unsubscribe: (token: string) => `/unsubscribe/${token}` as const,
  },

  /* THE PERSON'S OWN PAGES (SECURITY-R1 SEC-036, 25 Sep 2026). Not an area: every signed-in
     person reaches them, whatever seat they hold — staff, index, regulator, provider,
     customer, or none yet — and a session held at two-step enrolment or at the trading
     prohibition still reaches them (lib/auth/session.ts `hold`). `security` is the password,
     two-step sign-in, the sessions and the recent activity; `confirm` is the step-up a
     sensitive act sends a person to (`requireStepUp`, lib/auth/step-up.ts), with `?next=`. */
  account: {
    security: '/account/security',
    confirm: '/account/confirm',
  },

  /** Every `Figure.method` anchor resolves here: `/method#strand-v0.1`. */
  method: '/method',

  /* THE LEGAL PAGES (Round 4 · Part 3 · Stage A, lane L11; CONNECT LIST row 38). Four public
     documents on the method page's frame, English and Turkish, each section either drafted plainly
     or marked pending counsel: the privacy notice, the terms of use, the cookie notice and the
     KVKK notice. Not an area: signed out or in, anyone opens them, and the signed-out footer
     (components/app/site-footer.tsx) links all four. Four pages raise the page census 51 -> 55 and
     PAGE_CEILING 47 -> 51 by the founder's line of 11 Oct 2026 (the Round 4 plan's approval; F3). */
  legal: {
    privacy: '/legal/privacy',
    terms: '/legal/terms',
    cookies: '/legal/cookies',
    kvkk: '/legal/kvkk',
  },

  /* No `onboarding` group (B1-R, 26 Sep 2026; w4-settings-front.md §2.1): every onboarding step
     is a section or a sheet of /settings, and setup itself is rows on Home. `RETIRED` keeps
     /onboarding and its five steps answering 308. */

  register: {
    root: '/register',
    commitments: '/register/commitments',
    commitmentNew: '/register/commitments/new',
    commitment: (id: string) => `/register/commitments/${id}` as const,
    commitmentEdit: (id: string) => `/register/commitments/${id}/edit` as const,
    reports: '/register/reports',
    /* WAVE 3 (B1-C0, 26 Sep 2026; w3-register.md §3.1). Query-state builders over the pages
       above — one-line arrows with plain parameter names, like the Market's: e2e/routes.ts
       gives each a DYNAMIC entry that says where its values are swept. The term flow is a
       state of the edit page, verify mode a state of the record, the accounting checks a view
       of Commitments; Spend's views and sheets and Reports' sheets are states of those pages.

       B1-R (26 Sep 2026) deleted the ten pages Wave 3 retired and their keys — `timeline`,
       `position`, `consumption`, `stranding`, `price`, `lease`, `attribution`, `alerts`,
       `alertsDigest`, `commitmentVerify` — and Wave 4's four (`sources`, `sourceNew`,
       `sourceCsv`, `audit`): each old path answers 308 through its `RETIRED` row below. */
    commitmentTerm: (id: string, term: string): string => withQuery(routes.register.commitmentEdit(id), { term }),
    verifyMode: (id: string): string => withQuery(routes.register.commitment(id), { verify: '1' }),
    accounting: (): string => withQuery(routes.register.commitments, { view: 'accounting' }),
    spend: '/register/spend',
    spendView: (v: string): string => withQuery(routes.register.spend, { view: v }),
    spendBy: (by: string): string => withQuery(routes.register.spend, { by }),
    spendGroup: (by: string, key: string): string => withQuery(routes.register.spend, { by, sheet: 'group', key }),
    spendRules: (): string => withQuery(routes.register.spend, { sheet: 'rules' }),
    report: (id: string): string => withQuery(routes.register.reports, { sheet: 'report', id }),
    weeklySummary: (week: string): string => withQuery(routes.register.reports, { sheet: 'weekly', week }),
    generate: (kind: string): string => withQuery(routes.register.reports, { sheet: 'generate', kind }),
    /* The Order Form's two route handlers (B1-S N-3; BUILD-SPEC-W3-7 V4; SECURITY-R2 SEC2-021,
       hand-off H-13): the upload (`POST`, lib/actions/register/order-form-handler.ts), stored
       before the commitment that cites it, and one commitment's file read back (`GET`,
       lib/queries/register/order-form.ts). Files, not pages — builders, so e2e/routes.ts can
       say why the sweep does not open them as pages. */
    orderFormUpload: (): string => `${routes.register.commitments}/order-form`,
    commitmentOrderForm: (id: string) => `/register/commitments/${id}/order-form` as const,
    /* The two register CSVs (B1-R; BUILD-SPEC-W3-7 V27): route handlers beside Commitments, not
       pages — the whole book at machine precision, and the reviewed uncommenced-lease schedule
       beside the accounting view. Moved from /register/timeline/export and
       /register/lease/export, which answer 308 here (`RETIRED`, longer path first).
       e2e/routes.ts lists both in `HANDLERS`, where the sweep expects a CSV. */
    commitmentsExport: '/register/commitments/export',
    accountingExport: '/register/commitments/export/accounting',
    /* The usage CSV upload as a route handler (Round 4 · Part 2, debt register #56; L-REGISTER):
       the order-form pattern — origin, session, declared length and type before a byte is read
       (401/403/413/415), then a 303 back to the page. POST only, so a builder like
       `orderFormUpload`, which e2e/routes.ts does not open as a page. */
    usageCsv: (): string => `${routes.register.root}/usage-csv`,
  },

  settings: {
    root: '/settings',
    /* WAVE 4 (B1-C0; w4-settings-front.md §2.1): the one Settings page. A section is a query
       state of it, never a page — swept as `settings.root#tab:<section>` (TABS.settings). Its
       sheets, the inline form and `from=home` are composed by `settingsHref`
       (lib/settings/sections.ts), which fixes the parameter order. */
    section: (s: string): string => withQuery(routes.settings.root, { section: s }),
    /* The company audit trail's CSV (B1-R; V27): a route handler, not a page (HANDLERS). Moved
       from /register/audit/export, which answers 308 here. */
    auditExport: '/settings/audit/export',
    /* B1-R deleted `org`, `members`, `billing`, `payout` and `security` with their pages, and
       W5-S the last old key, `roles`, with the shell's palette clause that named it; each old
       path answers 308 to its section (`RETIRED`) — `/settings/roles` to People's roles sheet. */
  },

  /* No `signatures` group (M4, 23 Sep 2026). One signed document is `market.document`; every
     signed text is Settings › Agreements (B1-R). `RETIRED` keeps /signatures and
     /signatures/:id answering 308. */

  market: {
    root: '/market',
    /* M4 (23 Sep 2026): the pages the workspace absorbed are deleted, and their keys with
       them — `listings`/`listing`, `matches`/`match`, `rfq`/`rfqNew`/`rfqDetail`, `quotes`,
       `browse`, `settlements`, `invoices`. Each old path answers 308 through its `RETIRED` row
       below; a link to what one of them showed is `market.view(…)`, `market.sheet(…)`,
       `market.buy(…)`, `market.ask(…)` or `market.documents()` (W2). */
    /* The listing wizard (M1, 22 Sep 2026; was `listingNew` at /market/listings/new). */
    transferNew: '/market/transfers/new',
    evidence: (packId: string) => `/market/evidence/${packId}` as const,
    /* The pack as canonical JSON — a route handler beside the page, not a page (SEC-050). */
    evidenceJson: (packId: string) => `/market/evidence/${packId}/json` as const,
    /* One document, opened (M1; was `signatures.document` at /signatures/:id). */
    document: (id: string) => `/market/documents/${id}` as const,
    /* The blotter's CSV (M2, 22 Sep 2026): a route handler answering `text/csv`, not a page.
       It takes the workspace's own query (`?tab=&view=&i=`), so every tab exports what it
       shows. e2e/routes.ts lists it in `HANDLERS`, where the sweep expects a CSV. */
    export: '/market/export',
    /* THE WORKSPACE'S QUERY STATE (22 Sep 2026, plan §1.1). `/market` is one page and its
       tabs, sheets and mobile region are query parameters on it, so these are builders over
       `withQuery`, not pages: e2e/routes.ts gives each a DYNAMIC entry with
       `skip: 'swept as market.root variants'` and sweeps the real values through its
       `VARIANTS` table. Keep them one-line arrows with plain parameter names —
       `placeholders()` (e2e/routes.ts) reads the names out of `fn.toString()`. The return
       type is annotated because the body reads `routes` from inside its own initialiser. */
    sheet: (kind: string, id: string): string => withQuery(routes.market.root, { sheet: kind, id }),
    /* WAVE 2 (C0, BUILD-SPEC §3.0): the Market by role. `view` is Your transfers' open /
       history / money; `buy` opens the Buy sheet on one offer; `ask` the Ask-for-prices sheet
       on one instrument. Builders over `/market` like the three above, swept as `market.root`
       variants (e2e/routes.ts). B1-R (W4) deleted `paymentMethod`, `nda` and `documents()`:
       the payment method and the NDA are Settings sheets, and every signed text is Settings ›
       Agreements. The two pages answer 308 (`RETIRED`); `/market?sheet=documents` answers a
       308 from the Market page itself, because a query is not a `RETIRED` row. */
    view: (v: string): string => withQuery(routes.market.root, { view: v }),
    buy: (listingId: string): string => withQuery(routes.market.root, { sheet: 'buy', id: listingId }),
    ask: (i: string): string => withQuery(routes.market.root, { i, sheet: 'ask' }),
    /* ROUND 3 · STAGE 6 (lane C, "capacities I want"): the Market opened on one instrument — the
       link a `want.offered` / `want.asked` mail and the bell's capacity row carry — and the
       seller's "Capacities you follow" sheet. Builders over `/market`, swept as `market.root`
       variants like the ones above. */
    instrument: (i: string): string => withQuery(routes.market.root, { i }),
    follow: (): string => withQuery(routes.market.root, { sheet: 'follow' }),
  },

  desk: {
    root: '/desk',
    /* WAVE 5 (W5-C, 26 Sep 2026; w5-staff-lists.md §7.1). `/desk` is Today, the desk's one list;
       the Weekly review moved to Reports. */
    reports: '/desk/reports',
    /* A transfer opened as a sheet over Today (Today's own rows): `id` is a listing, slice or
       consent-request id. A builder over `/desk`, not a page — swept as `desk.root` variants
       (e2e/routes.ts). Every other link to a transfer is `transfer(id)`, over Transfers. */
    sheet: (kind: string, id: string): string => withQuery(routes.desk.root, { sheet: kind, id }),
    deals: '/desk/deals',
    /* One unverified authority's channel evidence: a download handler beside Providers › People
       who can consent, for the person who confirms it (SECURITY-R2 SEC2-003, hand-off H-7). */
    authorityEvidence: (id: string) => `/desk/authorities/${id}/evidence` as const,
    providers: '/desk/providers',
    /* WAVE 6 (W6-C0, W6-R, 26 Sep 2026; w6-staff-merges.md §7.2, BUILD-SPEC-W3-7 §4.2, V13). The
       desk is six pages: Today, Transfers (Open · Ended; every transfer's home), Deals (Deals ·
       Seller leads · Buyer leads), Providers (Providers · People who can consent), Rates (List
       rates · Model prices · FX rates) and Reports (Weekly review · Reconciliation · Renewals ·
       Customer registers). W6-R deleted the sixteen keys of the pages they absorbed —
       `registerOps`, `leadsSellers`, `leadsBuyers`, `pipeline`, `matching`, `consents`,
       `consentNew`, `consent`, `execution`, `authorities`, `instruments`,
       `referencePricePoints`, `referenceInstrumentRates`, `referenceFx`, `reconciliation`,
       `renewals` — and each old path answers 308 through its `RETIRED` row below. The record
       builders open a record over its page and are swept as that page's variants; `deal` and
       `provider` kept their names when their pages retired, so every caller now opens the sheet. */
    transfers: '/desk/transfers',
    rates: '/desk/rates',
    transfer: (id: string): string => withQuery(routes.desk.transfers, { sheet: 'transfer', id }),
    deal: (id: string): string => withQuery(routes.desk.deals, { sheet: 'deal', id }),
    lead: (view: string, id: string): string => withQuery(routes.desk.deals, { view, sheet: 'lead', id }),
    provider: (p: string): string => withQuery(routes.desk.providers, { sheet: 'provider', id: p }),
    /* Round 3 · Stage 6 (lane B): one /contact message opened over Deals › Enquiries. */
    enquiry: (id: string): string => withQuery(routes.desk.deals, { view: 'enquiries', sheet: 'enquiry', id }),
  },

  compliance: {
    root: '/compliance',
    /* WAVE 5 (W5-C; A5 §7.1, BUILD-SPEC-W3-7 V11). One item of To do opened as a sheet over
       `/compliance`: `kind` is the row's kind (`waitlist`, `kyb`, `holds`, `payouts` …) and `id`
       its record (a KYB check's organisation, a hold's review, a four-eyes request …). A builder,
       not a page: swept as `compliance.root` variants. */
    sheet: (kind: string, id: string): string => withQuery(routes.compliance.root, { sheet: kind, id }),
    /* The two halt sheets live on Records › Halts (W6-R flipped them from the retired halts page;
       BUILD-SPEC-W3-7 V12): `halt-new` is the Halt… form (the header link), `halt` one halt's
       record. A bookmarked `/compliance/halts?sheet=halt-new` still opens the form, because its
       `RETIRED` row merges the request's query. Swept as `compliance.records` variants. */
    haltNew: (): string => withQuery(routes.compliance.records, { view: 'halts', sheet: 'halt-new' }),
    haltSheet: (id: string): string => withQuery(routes.compliance.records, { view: 'halts', sheet: 'halt', id }),
    /* W2 (DECISIONS-SPEC D8, R23): the Order Form one terms check names — a route handler that
       answers the file, not a page. The terms checks themselves are To do items (W5). */
    termsOrderForm: (id: string): string => `/compliance/terms/${id}/order-form`,
    /* WAVE 6 (W6-C0, W6-R; A6 §7.2). Members (the member file, one organisation's home, V13) and
       Records (the examiner view: Screening · Decisions · Penalties and appeals · Halts · Limits ·
       Rule changes), and the Records CSV — a route handler, not a page (HANDLERS). `member` opens
       one member's file over Members. W6-R deleted the fourteen keys of the queue and record pages
       they and To do absorbed — `waitlist`, `kyb`, `reverification`, `sanctions`, `provenance`,
       `holds`, `tm`, `tmTuningLog`, `ladder`, `appeals`, `concentration`, `payouts`, `halts`,
       `terms` — each old path answering 308 through its `RETIRED` row below. */
    members: '/compliance/members',
    records: '/compliance/records',
    recordsExport: '/compliance/records/export',
    member: (id: string): string => withQuery(routes.compliance.members, { sheet: 'member', id }),
    /* Members search by name or organisation, never email (Round 4 · Part 2, debt register #68;
       L-COMPLY): the form POSTs here so the query never rides in a URL, and the handler seals it
       and answers 303 to Members — the `/admin/orgs/find` pattern. POST only: a builder. */
    membersFind: (): string => `${routes.compliance.members}/find`,
  },

  index: {
    root: '/index',
    /* WAVE 5 (W5-C; A5 §7.1): a proof pack opened as a sheet over Today (`kind` 'pack', `id`
       the slice). A builder, swept as `index.root` variants. */
    sheet: Object.assign((kind: string, id: string): string => withQuery(routes.index.root, { sheet: kind, id }), {
      /* THE INDEX SHEET AND FOLD BUILDERS (Round 4 · Part 2 W0, debt register #70), lifted byte for
         byte from components/index/hrefs.ts `indexHref` (W6-L4), which L-INDEX deletes once its
         callers read `routes.index.sheet.*`. `routes.index.sheet(kind, id)` is still Today's pack
         sheet; these hang off it because every one opens a sheet or a fold over an index page.
         e2e/routes.ts walks `index.sheet` as ONE dynamic leaf (a function), so these need no
         DYNAMIC entry; what they open is swept through each page's VARIANTS rows. */
      /** One published day of a series, as a sheet over the series page (`?sheet=day&date=`). */
      day: (seriesId: string, date: string): string => withQuery(routes.index.series(seriesId), { sheet: 'day', date }),
      /** One transfer's evidence pack, over Inputs › Transfers in (`?sheet=intake&id=<slice>`). */
      intake: (sliceId: string): string => withQuery(routes.index.inputs, { sheet: 'intake', id: sliceId }),
      /** Inputs on one view; the default (Transfers in) is written as no view at all. */
      inputs: (view: string): string => (view === 'intake' ? routes.index.inputs : withQuery(routes.index.inputs, { view })),
      /** One proposed rule change, over Index › Rules (`?sheet=proposal&id=<document>`). */
      proposal: (documentId: string): string => withQuery(routes.index.rules, { sheet: 'proposal', id: documentId }),
      /** The "Propose a change…" form, over Index › Rules. */
      propose: (): string => withQuery(routes.index.rules, { sheet: 'propose' }),
      /** A fold of Index › Rules, open (`?open=api` is where /index/api-docs lands, A6 §3.4). */
      rulesOpen: (fold: (typeof RULES_FOLDS)[number]): string => withQuery(routes.index.rules, { open: fold }),
      /** One of Governance's form sheets. */
      governanceSheet: (kind: GovernanceSheet): string => withQuery(routes.index.governance, { sheet: kind }),
      /** A fold of Index › Governance, open. */
      governanceOpen: (fold: GovernanceFold): string => withQuery(routes.index.governance, { open: fold }),
    }),
    seriesList: '/index/series',
    /* A series stays a page (A6 §0.3 item 1): it hosts the chart workspace and the publication
       decision. One published day is a sheet over it (W6-R flipped `publication`, whose page
       retired), swept as `index.series` variants. */
    series: (id: string) => `/index/series/${id}` as const,
    publication: (series: string, date: string): string => withQuery(routes.index.series(series), { sheet: 'day', date }),
    /* WAVE 6 (W6-C0, W6-R; A6 §7.2): Inputs (Transfers in · Reference set), Rules and Governance.
       W6-R deleted the ten keys of the pages they absorbed — `intake`, `reference`,
       `methodology`, `oversight`, `contributors`, `coi`, `entity`, `licences`, `cessation`,
       `apiDocs` — each old path answering 308 through its `RETIRED` row below. */
    inputs: '/index/inputs',
    rules: '/index/rules',
    governance: '/index/governance',
  },

  /** Public series page ("assessment" label below threshold). Under the locale. */
  series: (id: string) => `/series/${id}` as const,
  /* PRICES (Round 3 · Stage 2, 9 Oct 2026; founder: "charts reachable in ≤ 2 clicks"). The list
     of published series every seat reaches from its menu (lib/nav/customer.ts `prices`) and the
     Market header's static "Prices →"; each row opens `series(code)`. The landing draws the same
     table for a stranger (components/index/published-table.tsx). */
  prices: '/series',

  provider: {
    root: '/provider',
    /* WAVE 5 (W5-C; A5 §7.1): one request opened as a sheet over Requests (`kind` 'request',
       `id` a consent-request or slice id). A builder, swept as `provider.root` variants. W6-R
       deleted `consent`, `execution` (W5's retired records) and `carveOuts` (now Your record ›
       Standing carve-outs); each old path answers 308 through its `RETIRED` row below. */
    sheet: (kind: string, id: string): string => withQuery(routes.provider.root, { sheet: kind, id }),
    record: '/provider/record',
    briefing: '/provider/briefing',
  },

  admin: {
    root: '/admin',
    orgs: '/admin/orgs',
    audit: '/admin/audit',
    /* WAVE 6 (W6-C0, W6-R; A6 §7.2). Health (with Job runs as its second state, `?view=jobs`),
       Organisations (Organisations · People, search-first, V15), Rules (Instrument rules ·
       Features · Who can do what), Audit, Test tools (the clock and the mocked services; 404 in
       production) and the audit CSV — a route handler (HANDLERS). `org` opens one organisation
       and `person` one person over Organisations, `rule` one instrument rule over Rules; `org`
       kept its name when its page retired (W6-R). W6-R deleted `users`, `instruments`, `flags`,
       `mocks`, `clock` and `jobs`; each old path answers 308 through its `RETIRED` row below. */
    rules: '/admin/rules',
    tools: '/admin/tools',
    auditExport: '/admin/audit/export',
    org: (id: string): string => withQuery(routes.admin.orgs, { sheet: 'org', id }),
    person: (id: string): string => withQuery(routes.admin.orgs, { view: 'people', sheet: 'person', id }),
    rule: (id: string): string => withQuery(routes.admin.rules, { sheet: 'rule', id }),
  },

  regulator: '/regulator',

  /** Dev-only surfaces; `notFound()` in production. */
  dev: {
    components: '/dev/components',
    /* The reference wall (19 Sep 2026). The four 21st.dev components the founder chose,
       rendered UNTOUCHED with their own demo data, so a rebuilt page can be held against
       the thing it is supposed to look like rather than against a memory of it. */
    reference: '/dev/reference',
  },

  /** Locale-less. Excluded from the proxy matcher. */
  outside: {
    report: (id: string) => `/r/${id}` as const,
    reportPdf: (id: string) => `/api/r/${id}/pdf` as const,
    reportCsv: (id: string) => `/api/r/${id}/csv` as const,
    reportJson: (id: string) => `/api/r/${id}/json` as const,
    indexPoint: (series: string, date: string) => `/api/v1/index/${series}/${date}` as const,
    indexHistory: (series: string) => `/api/v1/index/${series}/history` as const,
    indexRestatements: '/api/v1/index/restatements',
    jobs: (kind: string) => `/api/jobs/${kind}` as const,
    auth: '/api/auth',
    /** ERR boundary: the opaque twelve-digit reference recorded for a render error's digest —
     *  never the audit row id (SECURITY-R1 SEC-070; lib/db/request-error.ts). */
    errorReference: (digest: string) => `/api/errors/${encodeURIComponent(digest)}` as const,
    /** One view of the Regulator page as CSV (W6-C0; A6 §6.8): a read-only GET for the
     *  regulator's seat, a gated stub until W6-L3 fills it. */
    regulatorCsv: (view: string) => `/api/regulator/${view}` as const,
  },
} as const

/* The chunked upload's two endpoints (Round 4 · Part 3 · Stage A, lane L7; ADR-0017 §3 decision 10): POST opens a
   session, PUT sends one 4 MiB part (lib/uploads/handlers.ts). Beside `routes`, never inside it — neither is a page or a
   download e2e/routes.ts could open — and fetched by components/app/chunked-upload.tsx only. Locale-less, under /api,
   outside the proxy matcher (proxy.ts), so a part's body is never the proxy's 2 MB copy. */
export const uploadRoutes = {
  open: '/api/uploads',
  part: (id: string, n: number) => `/api/uploads/${id}/parts/${n}` as const,
} as const

/* The Index's sheet and fold names (Round 4 · Part 2 W0, debt register #70), lifted byte for byte
   from components/index/hrefs.ts with the builders above — beside `routes`, never inside it, since
   none of them is a page. */

/** The folds of Index › Governance, in page order (`?open=`, A6 §6.17). */
export const GOVERNANCE_FOLDS = ['oversight', 'entity', 'contributors', 'conflicts', 'licences', 'cessation'] as const
export type GovernanceFold = (typeof GOVERNANCE_FOLDS)[number]

/** The form sheets over Index › Governance, one per fold's write (A6 §6.17). */
export const GOVERNANCE_SHEETS = ['entity', 'attestation', 'conflict', 'barrier-test', 'licence', 'fallback', 'cessation'] as const
export type GovernanceSheet = (typeof GOVERNANCE_SHEETS)[number]

/** The folds of Index › Rules (`?open=`). */
export const RULES_FOLDS = ['earlier', 'api'] as const

/* THE VENDOR DOORS (Round 4 · Part 3 · Stage A, lane L1; ADR-0017 §3 decision 2). A vendor's own page — the
   processor's onboarding, its card form, a bank's 3-D Secure step, the identity vendor's verification and video
   check — is reached ONLY by a top-level navigation the server prepares: a plain anchor to `/go/<purpose>`, whose GET
   handler (app/[locale]/go/[purpose]/route.ts) asks the purpose's resolver (lib/vendor-nav/registry.ts) for the
   vendor's URL and answers 303 to it. The vendor sends the person back to `/back/<purpose>`, which answers 303 to the
   page the purpose belongs to. Never an embed, never a form post (so CSP `form-action` never applies), never a vendor
   script. In dev and the e2e run the same round trip goes through the mock hosted pages at `/dev/mock-hosted/<kind>`.

   Beside `routes`, never inside it: none of these is a page the sweep opens (e2e/routes.ts walks `routes`). */

/** The purposes a person leaves for a vendor's page, and the mock hosted page that stands in for each. */
export const VENDOR_PURPOSES = ['verify', 'liveness', 'payout-account', 'payment-method', 'payment-action'] as const
export type VendorPurpose = (typeof VENDOR_PURPOSES)[number]

export function isVendorPurpose(v: unknown): v is VendorPurpose {
  return typeof v === 'string' && (VENDOR_PURPOSES as readonly string[]).includes(v)
}

/** The anchor that leaves for the vendor's page: `/go/<purpose>?id=<the app's own id for the subject>`. */
export function goHref(purpose: VendorPurpose, id?: string | null): string {
  return withQuery(`/go/${purpose}`, { id: id ?? null })
}

/** Where the vendor sends the person back. `outcome` is what the vendor said, never trusted as the record (the
 *  signed webhook is the record; ADR-0017 §3 decision 3). */
export function backHref(purpose: VendorPurpose, q: { outcome?: 'complete' | 'cancel' | null; ref?: string | null } = {}): string {
  return withQuery(`/back/${purpose}`, { outcome: q.outcome ?? null, ref: q.ref ?? null })
}

/** The mock hosted page standing in for the vendor's page (dev and e2e only; notFound when the adapter is real or
 *  the tier is production). */
export function mockHostedHref(purpose: VendorPurpose, q: { ref: string; return?: string | null }): string {
  return withQuery(`/dev/mock-hosted/${purpose}`, { ref: q.ref, return: q.return ?? null })
}

/** Where the mock hosted page posts its form (the same page's `/complete`). */
export function mockHostedCompleteHref(purpose: VendorPurpose): string {
  return `/dev/mock-hosted/${purpose}/complete`
}

export function isGovernanceSheet(v: unknown): v is GovernanceSheet {
  return typeof v === 'string' && (GOVERNANCE_SHEETS as readonly string[]).includes(v)
}

/** Append query parameters to an internal path. `null`, `undefined` and `''` are dropped, so
 *  a caller passes its whole state and only what is set reaches the URL; the remaining keys
 *  keep the order given (the canonical URL the rail compares against depends on it); values
 *  are encoded by `URLSearchParams`; a path that already carries a query gains `&`, and a
 *  `#fragment` stays last. Beside `routes`, never inside it — see the header. */
export function withQuery(path: string, q: Record<string, string | number | null | undefined>): string {
  const params = new URLSearchParams()
  for (const [k, v] of Object.entries(q)) {
    if (v === null || v === undefined || v === '') continue
    params.append(k, String(v))
  }
  const qs = params.toString()
  if (!qs) return path
  const hashAt = path.indexOf('#')
  const base = hashAt === -1 ? path : path.slice(0, hashAt)
  const hash = hashAt === -1 ? '' : path.slice(hashAt)
  const sep = !base.includes('?') ? '?' : base.endsWith('?') || base.endsWith('&') ? '' : '&'
  return `${base}${sep}${qs}${hash}`
}

/** Paths the customer workspaces retired, and where each one now lives (plan §2.1). Served
 *  as 308s by `redirects()` in next.config.ts under both locale prefixes; swept by
 *  e2e/journeys/redirects.spec.ts. `from` and `to` are internal, locale-less paths; `to` may
 *  carry a query, which wins over the request's own on a collision (Next merges the request
 *  query UNDER the destination's — `{ ...request, ...destination }`, so on the wire the
 *  request's own keys come first and the destination's follow). Phase M1 landed the first two
 *  rows, M3 the rest of the market's: a row is added in the same commit as the route it
 *  retires, never before the destination exists. A row OUTLIVES its page: M4 deleted the
 *  market pages and the signatures inbox and their keys above, and every row stays, because a
 *  bookmark, an emailed link or an audit row that quotes the old path must still land. */
export const RETIRED: readonly { from: string; to: string }[] = [
  // M1 (22 Sep 2026): the listing wizard and the document record move into the market.
  { from: '/market/listings/new', to: '/market/transfers/new' },
  /* M3 (23 Sep 2026): every other market page the workspace absorbed, and the signatures
     inbox — not /market/payment-method or /market/nda, which answered until Settings had a home
     for them (their rows are W4's, below; plan §2.1: a key whose destination admits more seats
     than it did is deleted in the same commit as its redirect). A record opens as a sheet over /market,
     `sheet` then `id`, the workspace's canonical order (workspaceHref); a list becomes its
     tab. `/market/listings/new` stays ABOVE `/market/listings/:id`; the uuid constraint is
     what decides between them. */
  /* W2-L3 (25 Sep 2026): every `to` names the Market by role's own URL, so no link redirects
     twice — the tabs became views (`?view=`) and sheets (`?sheet=`), and `?ticket=request`
     became the Ask sheet. */
  { from: '/market/listings', to: '/market' },
  { from: '/market/listings/:id([0-9a-f-]{36})', to: '/market?sheet=transfer&id=:id' },
  { from: '/market/matches', to: '/market' },
  { from: '/market/matches/:id([0-9a-f-]{36})', to: '/market?sheet=transfer&id=:id' },
  { from: '/market/rfq/new', to: '/market?sheet=ask' },
  { from: '/market/rfq', to: '/market' },
  { from: '/market/rfq/:id([0-9a-f-]{36})', to: '/market?sheet=request&id=:id' },
  { from: '/market/quotes', to: '/market' },
  { from: '/market/browse', to: '/market' },
  { from: '/market/settlements', to: '/market?view=money' },
  { from: '/market/invoices', to: '/market?view=money' },
  /* B1-R (W4): re-pointed from '/market?sheet=documents' — that sheet is retired, and a row
     never chains through a page that redirects again. */
  { from: '/signatures', to: '/settings?section=agreements' },
  { from: '/signatures/:id([0-9a-f-]{36})', to: '/market/documents/:id' },
  /* W3 (B1-R, 26 Sep 2026; w3-register.md §3.2, BUILD-SPEC-W3-7 §3.7): ten register pages retire
     into five places; the two register exports move with them (V27) — a download row, checked
     by redirects.spec.ts as a 308 then a CSV. Every `to` is the Wave 3 URL itself, so no link
     redirects twice. `:id?verify=1` is a path then a query: Next splits the destination's query
     before it compiles the path, and redirects.spec.ts asserts the exact `location`. */
  { from: '/register/timeline/export', to: '/register/commitments/export' },
  { from: '/register/lease/export', to: '/register/commitments/export/accounting' },
  { from: '/register/commitments/:id([0-9a-f-]{36})/verify', to: '/register/commitments/:id?verify=1' },
  { from: '/register/timeline', to: '/register/commitments' },
  { from: '/register/position', to: '/register/commitments' },
  { from: '/register/stranding', to: '/register/commitments' },
  { from: '/register/lease', to: '/register/commitments?view=accounting' },
  { from: '/register/consumption', to: '/register/spend' },
  { from: '/register/price', to: '/register/spend?view=price' },
  { from: '/register/attribution', to: '/register/spend?sheet=rules' },
  { from: '/register/alerts/digest/:week(\\d{4}-\\d{2}-\\d{2})', to: '/register/reports?sheet=weekly&week=:week' },
  { from: '/register/alerts', to: '/register' },
  /* W4 (B1-R; w4-settings-front.md §2.2): every settings, onboarding and setup page is a section
     of /settings, and setup itself is rows on Home. Each `to` is the final URL. /settings/payout
     and /settings/billing land on Payments, where a seat that cannot read it meets the section
     refusal — a bookmark keeps refusing exactly the seats it refused before. */
  { from: '/settings/org', to: '/settings?section=company' },
  { from: '/settings/members', to: '/settings?section=people' },
  { from: '/settings/roles', to: '/settings?section=people&sheet=roles' },
  { from: '/settings/billing', to: '/settings?section=payments' },
  { from: '/settings/payout', to: '/settings?section=payments' },
  { from: '/settings/security', to: '/settings?section=security' },
  { from: '/onboarding/profile', to: '/settings?section=company&edit=details' },
  { from: '/onboarding/kyb', to: '/settings?section=company&sheet=verify' },
  { from: '/onboarding/providers', to: '/settings?section=connections' },
  { from: '/onboarding/payout', to: '/settings?section=payments' },
  { from: '/onboarding/acknowledgements', to: '/settings?section=agreements' },
  { from: '/onboarding', to: '/register' },
  { from: '/register/sources/new', to: '/settings?section=connections&sheet=connect' },
  { from: '/register/sources/csv', to: '/settings?section=connections&sheet=upload' },
  { from: '/register/sources', to: '/settings?section=connections' },
  { from: '/register/audit/export', to: '/settings/audit/export' },
  { from: '/register/audit', to: '/settings?section=security' },
  { from: '/market/payment-method', to: '/settings?section=payments&sheet=payment-method' },
  { from: '/market/nda', to: '/settings?section=agreements&sheet=read&id=nda' },
  /* W5 (W5-C, 26 Sep 2026; w5-staff-lists.md §7.2): the staff records the work-list sheets
     absorbed. W6-R (BUILD-SPEC-W3-7 V13) re-pointed the three desk id rows at Transfers, every
     transfer's home — its sheet resolves a listing, slice or consent-request id alike (A5 §5.2),
     and matching keeps its step — and the KYB row at the member file's Checks. `/desk/consents/new`
     never took an id (its anchor was `#slice-<id>`, which a redirect cannot carry into a sheet),
     so it keeps W5's Today, where every "Send letter" row is. `new` is not a uuid, so the order
     below is belt and braces. */
  { from: '/desk/matching/:listingId([0-9a-f-]{36})', to: '/desk/transfers?sheet=transfer&id=:listingId&step=match' },
  { from: '/desk/consents/new', to: '/desk' },
  { from: '/desk/consents/:id([0-9a-f-]{36})', to: '/desk/transfers?sheet=transfer&id=:id' },
  { from: '/desk/executions/:sliceId([0-9a-f-]{36})', to: '/desk/transfers?sheet=transfer&id=:sliceId' },
  { from: '/compliance/kyb/:orgId([0-9a-f-]{36})', to: '/compliance/members?sheet=member&id=:orgId&part=checks' },
  { from: '/provider/consents/:id([0-9a-f-]{36})', to: '/provider?sheet=request&id=:id' },
  { from: '/provider/executions/:sliceId([0-9a-f-]{36})', to: '/provider?sheet=request&id=:sliceId' },
  /* W6 (W6-R, 26 Sep 2026; w6-staff-merges.md §3, BUILD-SPEC-W3-7 §4.3). The staff pages the
     merges absorbed: 47 rows, one hop each — no `to` names a retired `from`, and every `view`
     is a value of its page's strip (lib/nav/tabs.ts). A list lands on its view, a record on its
     sheet; a view the reader may not read is refused at the landing with its audit row, exactly
     as the old page refused it (`QUERY_READ`). With the seven W5 rows above: 54 staff rows. */
  // ── desk (14) ──
  { from: '/desk/register-ops', to: '/desk/reports?view=registers' },
  { from: '/desk/leads/sellers', to: '/desk/deals?view=sellers' },
  { from: '/desk/leads/buyers', to: '/desk/deals?view=buyers' },
  { from: '/desk/deals/:id([0-9a-f-]{36})', to: '/desk/deals?sheet=deal&id=:id' },
  { from: '/desk/pipeline', to: '/desk/transfers' },
  { from: '/desk/consents', to: '/desk/transfers' },
  { from: '/desk/authorities', to: '/desk/providers?view=people' },
  // A provider is its enum code (`azure_foundry`), not a uuid: one segment, unconstrained.
  { from: '/desk/providers/:p', to: '/desk/providers?sheet=provider&id=:p' },
  // Instrument rules are Admin › Rules now; a desk seat meets the admin area's refusal there.
  { from: '/desk/instruments', to: '/admin/rules' },
  { from: '/desk/reference/price-points', to: '/desk/rates?view=models' },
  { from: '/desk/reference/instrument-rates', to: '/desk/rates' },
  { from: '/desk/reference/fx', to: '/desk/rates?view=fx' },
  { from: '/desk/reconciliation', to: '/desk/reports?view=reconciliation' },
  { from: '/desk/renewals', to: '/desk/reports?view=renewals' },
  // ── compliance (14): the nine queues are To do items (W5, V14), the rest Records views ──
  { from: '/compliance/waitlist', to: '/compliance' },
  { from: '/compliance/kyb', to: '/compliance' },
  { from: '/compliance/reverification', to: '/compliance' },
  { from: '/compliance/sanctions', to: '/compliance/records?view=screening' },
  { from: '/compliance/provenance', to: '/compliance' },
  { from: '/compliance/holds', to: '/compliance' },
  { from: '/compliance/tm/tuning-log', to: '/compliance/records?view=rules' },
  { from: '/compliance/tm', to: '/compliance' },
  { from: '/compliance/ladder/appeals', to: '/compliance' },
  { from: '/compliance/ladder', to: '/compliance/records?view=penalties' },
  { from: '/compliance/concentration', to: '/compliance/records?view=limits' },
  { from: '/compliance/payouts', to: '/compliance' },
  // V12: `?sheet=halt-new` / `?sheet=halt&id=` ride along — Next merges the request's query.
  { from: '/compliance/halts', to: '/compliance/records?view=halts' },
  { from: '/compliance/terms', to: '/compliance' },
  // ── admin (7) ──
  { from: '/admin/orgs/:id([0-9a-f-]{36})', to: '/admin/orgs?sheet=org&id=:id' },
  // An old `?q=` bookmark lands on the empty search: the page never reads `q` (V15, LP2-05).
  { from: '/admin/users', to: '/admin/orgs?view=people' },
  { from: '/admin/instruments', to: '/admin/rules' },
  { from: '/admin/flags', to: '/admin/rules?view=features' },
  { from: '/admin/mocks', to: '/admin/tools?open=mocks' },
  { from: '/admin/clock', to: '/admin/tools' },
  { from: '/admin/jobs', to: '/admin?view=jobs' },
  // ── index (11) ──
  { from: '/index/intake', to: '/index/inputs' },
  { from: '/index/reference', to: '/index/inputs?view=reference' },
  { from: '/index/publications/:series/:date', to: '/index/series/:series?sheet=day&date=:date' },
  { from: '/index/methodology', to: '/index/rules' },
  { from: '/index/api-docs', to: '/index/rules?open=api' },
  { from: '/index/oversight', to: '/index/governance?open=oversight' },
  { from: '/index/contributors', to: '/index/governance?open=contributors' },
  { from: '/index/coi', to: '/index/governance?open=conflicts' },
  { from: '/index/entity', to: '/index/governance?open=entity' },
  { from: '/index/licences', to: '/index/governance?open=licences' },
  { from: '/index/cessation', to: '/index/governance?open=cessation' },
  // ── provider (1) ──
  { from: '/provider/carve-outs', to: '/provider/record?open=carve-outs' },
]

/** The areas of the shell's area switcher, in display order, with their root path. */
export const AREAS = [
  { key: 'register', root: routes.register.root },
  { key: 'market', root: routes.market.root },
  { key: 'desk', root: routes.desk.root },
  { key: 'compliance', root: routes.compliance.root },
  { key: 'index', root: routes.index.root },
  { key: 'provider', root: routes.provider.root },
  { key: 'admin', root: routes.admin.root },
  { key: 'regulator', root: routes.regulator },
] as const

export type AreaKey = (typeof AREAS)[number]['key']

/** The path of an internal href: everything before its first `?` or `#`.
 *
 *  THE WORKSPACES PUT THEIR STATE IN THE QUERY (22 Sep 2026, plan §1.1). `/market?tab=money`
 *  is the market as surely as `/market` is, but a prefix test reads it as neither the root
 *  (`=== '/market'`) nor under it (`startsWith('/market/')`), so before this every in-
 *  workspace href — the rail's four tabs, a sheet, a region — resolved to no area at all: no
 *  area tab lit, no rail, and an area gate that waved the URL through as "not an area". Every
 *  matcher that takes an href strips it here first, so none of them has to remember to. */
export function pathOf(href: string): string {
  const cut = href.search(/[?#]/)
  return cut === -1 ? href : href.slice(0, cut)
}

/** Which area a locale-less pathname belongs to, or null (auth, onboarding, method, home).
 *  Takes an href as readily as a pathname: the query and the fragment are not the path. */
export function areaOf(pathname: string): AreaKey | null {
  const path = pathOf(pathname)
  for (const a of AREAS) {
    if (path === a.root || path.startsWith(a.root + '/')) return a.key
  }
  return null
}

/** Flatten every static (non-function) route for smoke tests and the command palette. */
export function staticRoutes(): string[] {
  const out: string[] = []
  const walk = (node: unknown) => {
    if (typeof node === 'string') out.push(node)
    else if (node && typeof node === 'object') Object.values(node).forEach(walk)
  }
  const { outside: _outside, ...underLocale } = routes
  void _outside
  walk(underLocale)
  return Array.from(new Set(out)).sort()
}
