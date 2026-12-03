/* /register/commitments/[id] — one commitment: what it is, what it says, and the one thing to do
   with it next. `?verify=1` is VERIFY MODE: the same page, read by the second person against the
   Order Form, with the act at the end (W3-L2, 26 Sep 2026; w3-register.md §4.2–§4.3, §4.9;
   BUILD-SPEC-W3-7 V5, V6, V24, §8.1, §8.4; DESIGN-DIRECTION T3 "the record page", T4, X1).

   THE RECORD, TOP TO BOTTOM (one column, ≤ 960 px):
     1. the title, ONE chip (Terms not entered › On offer › Not checked yet › Checked), `⋯` and
        exactly one action — Put it on offer, Finish the terms, Verify, or Edit terms (outline);
        when a sell term is pending and this seat sells a listable record, Put it on offer is the
        button (Sell asks the missing terms itself) and Finish the terms is a link on the status
        line (`data-commitment-secondary`; the transfer walk Z4–Z8, 10 Oct 2026);
        since 9 Oct 2026 (founder, plan 3a) only the two terms a transfer reads are "Terms not
        entered", and a sale waits for neither the other terms nor the colleague's check, which
        reads "Checked by {name}" / "Not checked yet — it can still be sold.";
     2. one fact line: "Ends in 108 days · $90,000 prepaid credit · $15,710 likely unused (early
        estimate) · Price chart →";
     3. one status sentence with at most one control — the terms still to enter, who can check
        them, "Verify your company first", Ask us to check, what we returned, "Checked by
        Exchange of AI on {date}.";
     4. Usage — the Simple chart only (V7; CHARTS-SPEC §4.1: no fan, no Technical here);
     5. Terms — The money and The exits, every row with where the Order Form says it
        (<TermsList>, from the one list `VERIFIABLE_TERMS`);
     6. closed folds: Other details · Forecast · Price vs list · Accounting check (company
        accounts) · Alerts · History.
   Gone: the four boxes, the five cards, "Run the forecast now" (the job runs nightly), the chips
   for kind, listing and desk engagement (the chip, the fact line and History say them).

   WHO MAY VERIFY, WHO MAY ASK, ARE SERVER FACTS (V6). `verifierStanding` (SECURITY-R2's read,
   the same facts and order the two actions refuse in) answers `canVerify`, `mayAskUs` and why
   not; this page never recomputes them from `can()` plus "authored no term". A T0 company reads
   "Verify your company first. Then we can check its terms." and, for a seat that can, Start
   verification (Settings › Company, the verify sheet).

   VERIFY MODE (§4.3, §8.1). The header keeps the title, the chip and "Download the Order Form"
   (the audited handler: the verifier must open it after this version, or Confirm answers
   `order_form_not_opened`). Then one instruction, every term in three groups — The money, The
   exits, Where and how it can be used — and after the last one the legal act (<LegalAct> with
   <VerifyAct>). Usage, the folds and the status sentence are not drawn. A seat without the verb
   reads the plain record; anyone else who cannot verify reads why in one sentence, never a
   refusal box; a verified record reads "Verified by {name} on {date}." where the act was.

   The chip and the one action are components/register/commitment-status.ts's two pure answers
   (A3 §6.1), the same ones the Commitments table reads, so a row and its record never disagree.

   DEPARTMENTS (Round 3 · Stage 3; 0208). In the Departments experience only, "Other details" has a
   Department row: the live department the commitment is filed under, or "No department"; a seat
   that writes commitments sees it as a select and one button (<CommitmentDepartmentForm>), so the
   Commitments chips have something to narrow by. A label, never a term: filing it changes no
   term, no verification and no author. */
import { Fragment, type ReactNode } from 'react'
import { notFound } from 'next/navigation'
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { Fold } from '@/components/app/fold'
import { KeyValueList, type KeyValueItem } from '@/components/app/key-value-list'
import { LegalAct, signingAsLine } from '@/components/app/legal-act'
import { MoreMenu, type MoreMenuItem } from '@/components/app/more-menu'
import { Relative, type RelativeLabels } from '@/components/app/relative'
import { ChartLegend } from '@/components/charts/crosshair'
import { LineChart } from '@/components/charts/line-chart'
import { dayIndex, fromDayIndex } from '@/components/charts/paths'
import { EarlyEstimate } from '@/components/figure/early-estimate'
import { Figure, NotFinal } from '@/components/figure/figure'
import { Money } from '@/components/figure/money'
import { Rate } from '@/components/figure/rate'
import { StateChip } from '@/components/figure/state-chip'
import { Stamp } from '@/components/figure/stamp'
import { ActionButton } from '@/components/register/action-button'
import { AskUsToCheck } from '@/components/register/ask-us-to-check'
import { BasisMix } from '@/components/register/basis-mix'
import { lineDrawable } from '@/components/register/chart-gate'
import { CommitmentDepartmentForm } from '@/components/register/commitment-department'
import { commitmentAction, commitmentStatus, statusChip } from '@/components/register/commitment-status'
import { RegisterFrame, loadRegister } from '@/components/register/frame'
import { InlineLink } from '@/components/register/links'
import { METHOD, daysObs, moneyObs, pctObs, rateObs } from '@/components/register/obs'
import { RevisionDiff, groupRevisions, revisionFieldLabels } from '@/components/register/revision-diff'
import { fillParts } from '@/components/register/sentence'
import { termLabels, termValue } from '@/components/register/term-value'
import { TermsList, termLines, type TermLine, type TermSection, type TermsListWords } from '@/components/register/terms-list'
import { VerifyAct } from '@/components/register/verify-act'
import { Button } from '@/components/ui/button'
import { fact } from '@/content/facts'
import { dec } from '@/domain/decimal'
import { REFERENCE_BASIS, type ReferenceBasis } from '@/domain/enums'
import { BASICS, TERM_GROUP_LABEL, VERIFIABLE_TERMS, sellTermsPending, type TermGroup } from '@/domain/register/terms'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { withdrawTermsCheckAction } from '@/lib/actions/register/terms-check'
import { personalTextsSignable } from '@/lib/auth/personal-texts'
import type { AppSession, TenantContext } from '@/lib/auth/session'
import { chartLinkable, viewerOf } from '@/lib/charts/entitlement'
import { clock } from '@/lib/clock'
import { count, date, dateOnly, money } from '@/lib/fmt/fmt-v0'
import { listOf } from '@/lib/fmt/list'
import { log } from '@/lib/log'
import { chartableSeriesIn } from '@/lib/queries/charts/index'
import { candidatesOf, chartSeriesFor } from '@/lib/queries/charts/pick-series'
import { publishedSeries } from '@/lib/queries/index/public'
import { commitmentById, listRevisions, listStepChanges, type CommitmentRow } from '@/lib/queries/register/commitments'
import { enteredByIn, latestForecastsIn, latestLeasesIn, latestSpreadsIn, listingsByCommitmentIn, openEngagementsIn } from '@/lib/queries/register/computations'
import { commitmentDepartmentIn, liveDepartmentsIn, type LiveDepartment } from '@/lib/queries/register/department-filter'
import { alertsView } from '@/lib/queries/register/governance'
import { commitmentOrderFormPath } from '@/lib/queries/register/order-form'
import { recordFacts } from '@/lib/queries/register/record'
import { asRegisterTenant } from '@/lib/queries/register/sql'
import { termsCheckView, verifierStanding, type TermsCheckView, type VerifierStanding } from '@/lib/queries/register/terms-check'
import { frameworkName } from '@/lib/register/framework'
import { routes } from '@/lib/routes'
import { settingsHref } from '@/lib/settings/sections'
import { accountKindOf, experienceOf } from '@/lib/ui/audience'
import { dataClassLabel, instrumentLabel, providerLabel, regionLabel } from '@/lib/ui/labels'

/** IAS 37.68 — the least net cost of exiting; the label's clause number is an identifier. */
const IAS_CLAUSE = '37.68'

/** A standing that offers nothing: what the page assumes when the read fails (fail closed). */
const NO_STANDING: VerifierStanding = { canVerify: false, verifyRefusal: null, mayAskUs: false, askRefusal: null }

/** The revision fields History counts as terms: every verifiable term but the derived capacity
 *  type, and the basics. Bookkeeping (the verification stamp, the terms still to enter, the
 *  clause map, the rate's unit and currency columns) is not a change of terms. */
const HISTORY_FIELDS: ReadonlySet<string> = new Set([...VERIFIABLE_TERMS.map((t) => t.key).filter((k) => k !== 'instrument'), ...BASICS])

export default async function CommitmentPage({ params, searchParams }: PageProps<'/[locale]/register/commitments/[id]'>) {
  const { locale, id } = await params
  const q = await searchParams
  setRequestLocale(locale)
  const t = await getTranslations('register')
  const cm = await getTranslations('common')
  // The root translator: provider, region and instrument names and the term labels are full paths.
  const root = await getTranslations()
  const page = await loadRegister(locale as Locale)
  const base = { page, current: routes.register.commitments }
  if (!page.tenant || !page.session) return <RegisterFrame {...base} title={t('commitments.title')}>{null}</RegisterFrame>
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const session = page.session
  const tenant = page.tenant
  const c = await commitmentById(tenant, id)
  if (!c) notFound()

  const unverified = c.dataQuality !== 'verified'
  /* The Department row: the Departments experience only (lib/ui/audience.ts `experienceOf`). */
  const byDepartment = experienceOf({ accountKind: accountKindOf(tenant), activeMembers: tenant.activeMembers, departments: tenant.departments ?? 0 }) === 'departments'
  const [facts, extra, revisions, steps, alerts, checks, standing, chartCode, parent] = await Promise.all([
    recordFacts(tenant, id),
    asRegisterTenant(tenant, async (tx) => ({
      departments: byDepartment ? await liveDepartmentsIn(tx) : ([] as LiveDepartment[]),
      filedUnder: byDepartment ? await commitmentDepartmentIn(tx, id) : null,
      forecast: (await latestForecastsIn(tx)).get(id) ?? null,
      spread: (await latestSpreadsIn(tx)).get(id) ?? null,
      lease: (await latestLeasesIn(tx)).get(id) ?? null,
      engagement: (await openEngagementsIn(tx)).get(id) ?? null,
      listing: (await listingsByCommitmentIn(tx)).get(id) ?? null,
      entered: await enteredByIn(tx, id),
    })),
    listRevisions(tenant, id),
    listStepChanges(tenant, id),
    alertsView(tenant),
    // The line is optional: an unreadable view draws no line.
    termsCheckView(tenant.tenantId, [id]).catch((error: unknown) => {
      log.warn('register.commitment.terms_check_unreadable', { error })
      return new Map<string, TermsCheckView>()
    }),
    // Fail closed: an unreadable standing offers neither Verify nor Ask.
    unverified
      ? verifierStanding(session, id).catch((error: unknown) => {
          log.warn('register.commitment.standing_unreadable', { error })
          return NO_STANDING
        })
      : Promise.resolve(NO_STANDING),
    priceChartFor(session, tenant, c),
    c.parentCommitmentId ? commitmentById(tenant, c.parentCommitmentId) : Promise.resolve(null),
  ])
  const { forecast: f, spread: s, lease: l, engagement, listing, entered, departments, filedUnder } = extra
  const pending = facts?.termsPending ?? []
  const v = checks.get(id)
  const now = clock().iso()
  const fl = page.figureLabels
  const mh = page.methodHref
  const personal = tenant.accountKind === 'personal'
  const mayWrite = page.can('register.commitment.write')
  const verifyMode = q.verify === '1' && page.can('register.commitment.verify')

  /* Listable is about the RECORD (tier, time left, not promotional); whether this seat may list is
     `listing.create`, and a personal account lists only once its texts are signable. */
  const minDays = Number.parseInt(fact('market.listing_min_commitment_days').value, 10)
  const listable = (tenant.kybTier === 'T2' || tenant.kybTier === 'T3') && c.daysRemaining >= minDays && !c.promotional

  const status = statusChip(commitmentStatus({ termsPending: pending, dataQuality: c.dataQuality, listingState: listing?.state ?? null }), { canWrite: mayWrite })
  const action = commitmentAction(
    { id, termsPending: pending, dataQuality: c.dataQuality, listable },
    { canWrite: mayWrite, canVerify: standing.canVerify, canSell: page.can('listing.create'), textsSignable: personalTextsSignable(tenant) },
  )
  const filled = action?.variant === 'default'
  const chip = <StateChip code={status.code} gloss={root(status.key)} tone={status.tone} />

  /* ── the terms ─────────────────────────────────────────────────────────────────────────── */
  const TL = termLabels(t, cm('notStated'))
  const raw = rawTerms(c)
  const dash = <span className="text-muted-foreground">—</span>
  const valueOf = (key: string): ReactNode => {
    switch (key) {
      // One row each since V5: "exchangeable" no longer carries the final exchange beside it.
      case 'exchangeable':
        return c.exchangeable ? TL.yes : TL.no
      case 'final_exchange_used':
        return c.finalExchangeUsed ? TL.yes : TL.no
      case 'promotional':
        return c.promotional ? TL.yes : TL.no
      case 'region':
        return c.region ? <span data-code={c.region}>{regionLabel(root, c.region)}</span> : dash
      case 'data_class':
        return c.dataClass ? <span data-code={c.dataClass}>{dataClassLabel(root, c.dataClass)}</span> : dash
      case 'instrument':
        return c.instrument ? <span data-code={c.instrument}>{instrumentLabel(root, c.instrument)}</span> : dash
      default:
        return termValue(c, key, TL)
    }
  }
  const words: TermsListWords = {
    notEntered: t('terms.notEntered'),
    noCitation: t('terms.noCitation'),
    silent: t('detail.clauseSilent'),
    unstated: t('detail.clauseUnstated'),
    citation: (p, quote) => (p === null ? `“${quote}”` : t('terms.citation', { page: count(p), quote })),
  }
  const basics: TermLine[] = [
    {
      key: null,
      label: t('terms.provider'),
      value: (
        <span title={c.provider} data-code={c.provider}>
          {providerLabel(root, c.provider)}
        </span>
      ),
      state: 'basic',
      hasValue: true,
    },
    {
      key: null,
      label: t('terms.kind'),
      value: (
        <span data-code={c.kind} className="inline-block first-letter:uppercase">
          {t(`enum.kind.${c.kind}`)}
        </span>
      ),
      state: 'basic',
      hasValue: true,
    },
  ]
  const section = (group: TermGroup): TermSection => {
    const lines = termLines({
      group,
      pending,
      clauseRefs: c.clauseRefs,
      label: (term) => root(term.label),
      raw: (key) => raw[key],
      value: valueOf,
      note: (key) => (key === 'instrument' ? t('terms.instrumentNote') : undefined),
    })
    return { group, title: root(TERM_GROUP_LABEL[group]), lines: group === 'money' ? [...basics, ...lines] : lines }
  }

  /* ── who has entered and checked it ────────────────────────────────────────────────────── */
  const enteredLine = entered.name && entered.at ? t('commitment.history.entered', { name: entered.name, date: date(entered.at) }) : null
  /* `decidedAt` is an INSTANT, so `date`, never `dateOnly`. */
  const checkedByUs = !unverified && v?.state === 'verified' && v.decidedAt ? cm('work.termsCheck.checkedBy', { date: date(v.decidedAt) }) : null
  const verifiedLine = checkedByUs ?? (c.verifiedAt ? t('commitment.history.verified', { name: c.verifiedByName ?? '—', date: date(c.verifiedAt) }) : null)
  const others = (v?.colleagues ?? []).filter((p) => p.userId !== session.userId)
  const names = listOf(
    others.map((p) => p.name),
    page.locale,
  )

  /* ── the one status sentence (§4.2 item 3; V6, §8.4) ───────────────────────────────────── */
  const ask = <AskUsToCheck commitmentId={id} locale={page.locale} label={cm('work.action.askCheck')} pendingLabel={t('common.working')} banner={page.banner} />
  let line: StatusLine | null = null
  /* Commitment without paperwork (founder, 9 Oct 2026; plan 3a): only the two terms a transfer
     reads stand between this record and a sale. The other terms are optional details, and the
     colleague's check is optional too — "Not checked yet — it can still be sold." A verify
     control is offered here when the header's one action is not Verify (Sell comes first now). */
  const sellPending = sellTermsPending(pending)
  const verifyLink =
    standing.canVerify && action?.kind !== 'verify' ? (
      <Button asChild variant="outline" size="sm">
        <Link href={routes.register.verifyMode(id)} data-status-action="verify">
          {root('register.commitments.verify')}
        </Link>
      </Button>
    ) : null
  /* 0209 (Round 3 · Stage 5 lane D): with the sell terms entered, our check no longer waits for the
     other terms, so "Not checked yet" with details pending is only the FALLBACK — an open, returned
     or askable check is said first. A colleague's verify still waits for every term (`canVerify`
     is false then, and `colleagues` empty). */
  const notChecked: StatusLine =
    unverified && pending.length > 0
      ? { state: 'unchecked', next: false, sentence: pending.length === 1 ? t('commitment.notCheckedDetailsOne') : t('commitment.notCheckedDetailsMany', { n: count(pending.length) }) }
      : { state: 'unchecked', next: false, sentence: t('commitment.notChecked'), control: verifyLink }
  if (sellPending.length > 0) {
    const missing = sellPending.length === 1 ? t(`commitment.sellPending.${sellPending[0]}`) : t('commitment.sellPending.both')
    // Walk Z4–Z8 (10 Oct 2026): when Put it on offer is the button, Sell asks the missing sell
    // terms itself — the line says so, and Finish the terms is its one quieter link.
    const second = action?.kind === 'sell' ? action.secondary : undefined
    line = second
      ? {
          state: 'pending',
          next: true,
          sentence: `${missing} ${sellPending.length === 1 ? t('commitment.sellAsks.one') : t('commitment.sellAsks.both')}`,
          control: (
            <InlineLink href={second.href} data-commitment-secondary={second.kind}>
              {root(second.labelKey)}
            </InlineLink>
          ),
        }
      : { state: 'pending', next: true, sentence: missing }
  } else if (unverified) {
    if (v?.state === 'open') {
      line = {
        state: 'waiting',
        verification: true,
        next: true,
        sentence: cm('work.termsCheck.waiting'),
        control:
          mayWrite && v.requestId ? (
            <Fold name="more" summary={root('transfers.sheet.fold.more')} className="basis-full">
              <ActionButton action={withdrawTermsCheckAction} locale={page.locale} hidden={{ requestId: v.requestId }} label={t('verify.withdraw')} pendingLabel={t('common.working')} banner={page.banner} refreshOnOk />
            </Fold>
          ) : null,
      }
    } else if (standing.canVerify) {
      // The header's Verify is theirs when it is the one action; otherwise it rides here.
      if (verifyLink) line = notChecked
    } else if (tenant.kybTier === 'T0') {
      line = {
        state: 'tier',
        verification: true,
        next: true,
        sentence: personal ? t('commitment.askNeedsTierPersonal') : t('commitment.askNeedsTier'),
        control: page.can('settings.org.write') ? (
          <Button asChild variant="outline" size="sm">
            <Link href={settingsHref('company', { sheet: 'verify' })} data-status-action="start-verification">
              {t('commitment.askNeedsTierAction')}
            </Link>
          </Button>
        ) : null,
      }
    } else if (v?.state === 'returned') {
      line = { state: 'returned', verification: true, next: true, sentence: cm(`work.termsCheck.returned.${v.returnReason ?? 'other'}`), control: standing.mayAskUs ? ask : null }
    } else if (mayWrite && v?.superseded) {
      line = { state: 'changed', verification: true, next: true, sentence: t('refusals.terms_changed'), control: standing.mayAskUs ? ask : null }
    } else if (others.length > 0 && !standing.mayAskUs) {
      // The server lets this person ask us only when no colleague can verify (`colleague_can_verify`).
      line = { state: 'colleagues', verification: true, next: true, sentence: t('verify.colleagues', { names }) }
    } else if (!c.sourceDocumentId) {
      // The Order Form is optional (9 Oct 2026): without it nobody checks the terms, and it sells.
      line = notChecked
    } else if (standing.mayAskUs) {
      line = {
        state: 'ask',
        verification: true,
        next: true,
        sentence: (
          <>
            {cm('work.termsCheck.ask')} {cm('work.termsCheck.sla', { days: count(fact('terms_check.sla_business_days').value) })}{' '}
            <NotFinal label={cm('figure.founderInput')} />
          </>
        ),
        control: ask,
      }
    }
    line ??= notChecked
  } else if (checkedByUs) {
    line = { state: 'checked', next: false, sentence: checkedByUs }
  } else if (page.can('listing.create') && !listable && !personal) {
    line = { state: 'not-listable', next: false, sentence: t('commitment.notListable') }
  } else if (!filled && verifiedLine) {
    line = { state: 'verified', next: false, sentence: verifiedLine }
  }

  const orderFormHref = c.sourceDocumentId ? `/${page.locale}${commitmentOrderFormPath(id)}` : null
  const frame = { ...base, current: routes.register.commitment(id), title: c.label }

  /* ── verify mode ───────────────────────────────────────────────────────────────────────── */
  if (verifyMode) {
    const refusal = standing.verifyRefusal
    let top: ReactNode = null
    let act: ReactNode = null
    if (!unverified) {
      act = (
        <div data-verified-line="" data-sheet-nothing="" className="flex flex-col gap-1">
          <p role="status" className="m-0 text-body" data-checked-by-us={checkedByUs ? '' : undefined}>
            {verifiedLine ?? t('verify.already')}
          </p>
          {facts?.marketReferenceId ? (
            <Fold name="market-reference" summary={cm('details')} className="text-caption">
              <p className="m-0 text-muted-foreground">{t('verify.reference')}</p>
              <code translate="no" className="break-all" data-market-reference={facts.marketReferenceId}>
                {facts.marketReferenceId}
              </code>
            </Fold>
          ) : null}
        </div>
      )
    } else if (standing.canVerify) {
      top = (
        <div data-verify-instruction="">
          <p className="m-0 text-body">{t('verify.sideBySideNote')}</p>
          {enteredLine ? <p className="m-0 mt-1 text-caption text-muted-foreground">{enteredLine}</p> : null}
        </div>
      )
      act = (
        <LegalAct act="verify" title={t('verify.act.title')} body={t('verify.confirm')} signingAs={await signingAsLine(session, tenant)}>
          <VerifyAct
            commitmentId={id}
            locale={page.locale}
            cancelHref={routes.register.commitment(id)}
            labels={{
              tick: root('market-buyer.buy.act.tick'),
              tickFirst: cm('sign.tickFirst'),
              submit: t('verify.act.submit'),
              submitting: t('common.working'),
              cancel: t('verify.cancel'),
              banner: page.banner,
            }}
          />
        </LegalAct>
      )
    } else if (refusal === 'verifier_must_differ' && others.length > 0) {
      top = <StatusSentence line={{ state: 'author', next: true, sentence: t('verify.authorOnly', { names }) }} />
    } else if ((refusal === 'verifier_unconfirmed' || refusal === 'committed_rate_not_positive' || refusal === 'attested_rate_implausible') && t.has(`refusals.${refusal}`)) {
      top = <StatusSentence line={{ state: refusal, next: true, sentence: t(`refusals.${refusal}`) }} />
    } else if (line) {
      top = <StatusSentence line={line} />
    }
    return (
      <RegisterFrame
        {...frame}
        meta={chip}
        actions={
          orderFormHref ? (
            <Button asChild variant="outline">
              <a href={orderFormHref} download data-order-form="">
                {t('commitment.more.orderForm')}
              </a>
            </Button>
          ) : null
        }
      >
        <div data-template="record" data-verify-mode="" className="flex max-w-[60rem] flex-col gap-8">
          {top ? <div>{top}</div> : null}
          <TermsList sections={[section('money'), section('exits'), section('where')]} mode="verify" words={words} />
          {act}
        </div>
      </RegisterFrame>
    )
  }

  /* ── the record ────────────────────────────────────────────────────────────────────────── */
  const more: MoreMenuItem[] = [
    ...(mayWrite && action?.kind !== 'edit' ? [{ label: t('detail.edit'), href: routes.register.commitmentEdit(id) }] : []),
    ...(orderFormHref ? [{ label: t('commitment.more.orderForm'), href: orderFormHref, download: true, testId: 'order-form' }] : []),
  ]

  /* The fact line: when it ends, what it is, and what is likely left — whole units (AM-W2-3). */
  const fm = f !== null && f.quality !== 'insufficient_history' ? f : null
  const currency = c.currency === 'TRY' ? 'TRY' : 'USD'
  const factParts: ReactNode[] = [
    c.daysRemaining >= 0
      ? fillParts(t.raw('commitment.fact.ends') as string, { when: <Relative iso={c.endsOn} now={now} labels={cm.raw('relative') as RelativeLabels} /> })
      : fillParts(t.raw('commitment.fact.ended') as string, { date: <Stamp iso={c.endsOn} mode="dateOnly" /> }),
    ...(c.amount !== null ? [fillParts(t.raw('commitment.fact.amount') as string, { amount: <Money v={c.amount} currency={currency} decimals={0} />, kind: t(`enum.kind.${c.kind}`) })] : []),
    ...(fm && fm.strandedP50 !== null
      ? [
          fillParts(t.raw('commitment.fact.unused') as string, {
            value: <Figure o={{ ...moneyObs(fm.strandedP50, c.currency, { observedAt: fm.computedAt, methodologyVersion: fm.modelVersion, method: METHOD.strand }), decimals: 0 }} where="register:commitment:expected" labels={fl} methodHref={mh} />,
            estimate: <EarlyEstimate />,
          }),
        ]
      : f !== null
        ? [t('commitment.fact.notEnough')]
        : []),
  ]

  /* Usage (Simple only, V7): used so far, the likely path, and the straight line from nothing at
     the start to the whole amount at the end — a dashed neutral reference, never red (X4). */
  const pathSeries = fm
    ? [
        { name: t('commitment.usage.used'), points: fm.observedCum.map(([d, y]) => ({ x: dayIndex(d), y: dec(y).toNumber() })), tone: 'ok' as const },
        { name: t('commitment.usage.likely'), points: fm.p50Cum.map(([d, y]) => ({ x: dayIndex(d), y: dec(y).toNumber() })), tone: 'mut' as const },
        {
          name: t('commitment.usage.needed'),
          points: [
            { x: dayIndex(c.startsOn), y: 0 },
            { x: dayIndex(c.endsOn), y: dec(c.amount ?? '0').toNumber() },
          ],
          tone: 'mut' as const,
          dashed: true,
        },
      ]
    : []
  const drawable = pathSeries.length > 0 && lineDrawable(pathSeries)

  const where = section('where')
  const wherePending = where.lines.filter((x) => x.state === 'pending').length
  const commitmentAlerts = alerts.alerts.filter((a) => a.commitmentId === id)
  const openAlerts = commitmentAlerts.filter((a) => !a.acknowledgedAt && !a.suppressedReason).length
  const basisLabels = Object.fromEntries(REFERENCE_BASIS.map((b) => [b, t(`basis.${b}`)])) as Record<ReferenceBasis, string>

  /* History: revisions grouped by person and day, each field a grey line (RevisionDiff flat). */
  const fieldLabels: Record<string, string> = { ...revisionFieldLabels(t, cm('fingerprint')) }
  for (const term of VERIFIABLE_TERMS) fieldLabels[term.key] = root(term.label)
  const groups = groupRevisions(revisions, (field) => HISTORY_FIELDS.has(field)).filter((g) => g.changedBy !== null && facts?.names.has(g.changedBy))
  const changedSentence = (name: string, n: number, day: string) =>
    n === 1 && t.has('commitment.history.groupedOne') ? t('commitment.history.groupedOne', { name, date: dateOnly(day) }) : t('commitment.history.grouped', { name, n: count(n), date: dateOnly(day) })
  const codeWord = (field: string, code: string): string | undefined => {
    switch (field) {
      case 'provider':
        return providerLabel(root, code)
      case 'kind':
        return t.has(`enum.kind.${code}`) ? t(`enum.kind.${code}`) : undefined
      case 'rollover':
        return t.has(`enum.rollover.${code}`) ? TL.rollover(code) : undefined
      case 'overage_rate_basis':
        return t.has(`enum.overage.${code}`) ? TL.overage(code) : undefined
      case 'economic_structure':
        return t.has(`enum.structure.${code}`) ? TL.structure(code) : undefined
      case 'region':
        return regionLabel(root, code)
      case 'data_class':
        return dataClassLabel(root, code)
      default:
        return undefined
    }
  }

  /* The department (0208): the name for a reader, the select for a writer; "No department" for a
     row under none or under one that has ended. Drawn only when the company has a live department. */
  const departmentRow: KeyValueItem[] =
    byDepartment && departments.length > 0
      ? [
          {
            label: t('departments.label'),
            value: mayWrite ? (
              <CommitmentDepartmentForm
                commitmentId={id}
                locale={page.locale}
                current={filedUnder ?? 'none'}
                options={[...departments.map((d) => ({ value: d.id, label: d.name })), { value: 'none', label: t('departments.none') }]}
                labels={{ field: t('departments.label'), submit: t('departments.save'), pending: t('common.working') }}
                banner={page.banner}
              />
            ) : (
              <span data-department={filedUnder ?? 'none'}>{departments.find((d) => d.id === filedUnder)?.name ?? t('departments.none')}</span>
            ),
          },
        ]
      : []
  const detailRows: KeyValueItem[] = [
    ...departmentRow,
    ...(parent
      ? [
          {
            label: t('form.field.parentCommitmentId'),
            value: <InlineLink href={routes.register.commitment(parent.id)}>{parent.label}</InlineLink>,
          },
        ]
      : []),
    ...(steps.length
      ? [
          {
            label: t('form.field.stepChanges'),
            value: (
              <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
                {steps.map((st) => (
                  <li key={st.id}>
                    <Stamp iso={st.effectiveOn} mode="dateOnly" /> · <Rate v={st.factor} unit="×" decimals={2} />
                    {st.note ? ` ${st.note}` : null}
                  </li>
                ))}
              </ul>
            ),
          },
        ]
      : []),
    ...(c.sourceDocumentSha256
      ? [
          {
            label: cm('fingerprint'),
            // Copied, never read: 12 px, inside this closed fold, and in every export.
            value: (
              <code translate="no" className="break-all text-caption" data-document-sha256={c.sourceDocumentSha256}>
                {c.sourceDocumentSha256}
              </code>
            ),
          },
        ]
      : []),
  ]

  const accountingHint = pending.length > 0 ? t('commitment.accounting.waits') : l?.reviewedBy ? t('commitment.accounting.reviewed', { name: l.reviewedByName ?? '—' }) : t('commitment.accounting.draft')
  const seesAccounting = page.can('register.lease.review') || page.can('register.export')

  return (
    <RegisterFrame
      {...frame}
      meta={
        <>
          {chip}
          <div data-fact-line="" className="text-body text-muted-foreground">
            {factParts.map((part, i) => (
              <Fragment key={i}>
                {i > 0 ? ' · ' : null}
                {part}
              </Fragment>
            ))}
            {chartCode ? (
              <>
                {' · '}
                <InlineLink href={routes.series(chartCode)} data-chart-link>
                  {root('charts.link.priceChart')}
                </InlineLink>
              </>
            ) : null}
          </div>
        </>
      }
      actions={
        more.length || action ? (
          <>
            <MoreMenu label={t('commitments.more.label')} items={more} />
            {action ? (
              <Button asChild variant={action.variant}>
                <Link href={action.href} data-commitment-action={action.kind}>
                  {root(action.labelKey)}
                </Link>
              </Button>
            ) : null}
          </>
        ) : null
      }
    >
      <div data-template="record" className="max-w-[60rem]">
        {line ? <StatusSentence line={line} /> : null}

        {drawable ? (
          <section aria-labelledby="usage-title" className="mb-8" data-chart="commitment-usage">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
              <h2 id="usage-title">{t('commitment.usage.title')}</h2>
              <ChartLegend
                items={[
                  { name: t('commitment.usage.used'), tone: 'var(--foreground)' },
                  { name: t('commitment.usage.likely'), tone: 'var(--muted-foreground)' },
                  { name: t('commitment.usage.needed'), tone: 'var(--muted-foreground)', dashed: true },
                ]}
              />
            </div>
            <LineChart
              title={t('commitment.usage.title')}
              hoverLabel={t('consumption.chartHover')}
              series={pathSeries}
              height={200}
              xLabel={(x) => dateOnly(fromDayIndex(Math.round(x)))}
              yLabel={(y) => money(dec(y), currency, 0)}
            />
          </section>
        ) : f !== null ? (
          <section aria-labelledby="usage-title" className="mb-8">
            <h2 id="usage-title" className="mb-2">
              {t('commitment.usage.title')}
            </h2>
            <p className="m-0 text-body text-muted-foreground">{t('commitment.usage.thin')}</p>
          </section>
        ) : null}

        <section aria-labelledby="terms-title" className="mb-8">
          <h2 id="terms-title" className="mb-3">
            {t('detail.terms')}
          </h2>
          <TermsList sections={[section('money'), section('exits')]} mode="record" words={words} />
        </section>

        <div data-record-folds="" className="flex flex-col">
          <FoldRow name="details" summary={t('commitment.fold.details')} hint={wherePending > 0 ? t('commitment.fold.detailsPending', { n: count(wherePending) }) : t('commitment.fold.detailsHint')}>
            <TermsList sections={[where]} mode="record" words={words} />
            {detailRows.length ? <KeyValueList bordered={false} className="-mx-3.5 mt-3" items={detailRows} /> : null}
          </FoldRow>

          {f !== null ? (
            <FoldRow
              name="forecast"
              summary={t('detail.forecast')}
              hint={fm ? <span className="inline-block first-letter:uppercase">{cm('figure.earlyEstimate')}</span> : t('commitments.unused.notEnough')}
            >
              {fm ? (
                <KeyValueList
                  bordered={false}
                  className="-mx-3.5"
                  items={[
                    ...(fm.pStrand !== null ? [{ label: t('col.pStrand'), value: <Figure o={pctObs(fm.pStrand, { observedAt: fm.computedAt, method: METHOD.strand })} where="register:commitment:p" labels={fl} methodHref={mh} /> }] : []),
                    { label: t('col.band1090'), value: <Figure o={moneyObs(fm.strandedP10, c.currency, { observedAt: fm.computedAt, valueHigh: fm.strandedP90 })} where="register:commitment:band" labels={fl} methodHref={mh} /> },
                    ...(fm.exhaustionDateP50 ? [{ label: t('detail.kpiExhaustion'), value: <Stamp iso={fm.exhaustionDateP50} mode="dateOnly" /> }] : []),
                    ...(fm.lockDate ? [{ label: t('col.lockDate'), value: <Stamp iso={fm.lockDate} mode="dateOnly" /> }] : []),
                    { label: t('col.daysObserved'), value: <Figure o={daysObs(fm.daysObserved, { observedAt: fm.computedAt, quality: 'measured' })} where="register:commitment:days" labels={fl} methodHref={mh} /> },
                    { label: t('col.quality'), value: <span data-code={fm.quality} className="inline-block first-letter:uppercase">{t(`enum.forecastQuality.${fm.quality}`)}</span> },
                  ]}
                />
              ) : (
                <p className="m-0 text-footnote">{t('commitment.fact.notEnough')}</p>
              )}
              {fm?.unverified ? <p className="m-0 mt-2 text-footnote">{t('detail.unverifiedForecast')}</p> : null}
              {fm?.ambiguityFlag ? <p className="m-0 mt-2 text-footnote">{t('stranding.ambiguity')}</p> : null}
              <p className="m-0 mt-2 text-footnote">
                <InlineLink href={`${routes.method}${METHOD.strand}`}>{t('commitment.forecast.how')}</InlineLink>
              </p>
            </FoldRow>
          ) : null}

          {s ? (
            <FoldRow name="price" summary={t('commitment.fold.price')} hint={t('price.listNotIndex')}>
              <KeyValueList
                bordered={false}
                className="-mx-3.5"
                items={[
                  { label: t('col.realisedRate'), value: <Figure o={rateObs(s.realisedCommittedRate, { observedAt: s.computedAt, methodologyVersion: s.engineVersion })} where="register:commitment:realised" labels={fl} methodHref={mh} /> },
                  { label: t('col.sameMixRate'), value: <Figure o={rateObs(s.sameMixListRate, { observedAt: s.computedAt, methodologyVersion: s.engineVersion })} where="register:commitment:same-mix" labels={fl} methodHref={mh} /> },
                  ...(s.spreadTotalUsd !== null
                    ? [
                        {
                          label: t('spend.price.diff'),
                          value: (
                            <Figure
                              /* Withheld above a 0.80 posted/modelled share: the figure carries its
                                 reason and shows the number only when asked. */
                              o={
                                s.dollarHeadlineSuppressed
                                  ? { ...moneyObs(s.spreadTotalUsd, 'USD', { observedAt: s.computedAt, method: METHOD.spread }), suppressed: { reason: 'posted_modelled_share_over_0_80', show: money(s.spreadTotalUsd, 'USD', 2) } }
                                  : moneyObs(s.spreadTotalUsd, 'USD', { observedAt: s.computedAt, method: METHOD.spread })
                              }
                              where="register:commitment:spread-total"
                              labels={fl}
                              methodHref={mh}
                            />
                          ),
                        },
                      ]
                    : []),
                  {
                    label: t('col.exitCap', { clause: IAS_CLAUSE }),
                    value:
                      s.provisionRelevantUsd !== null ? (
                        <Figure o={moneyObs(s.provisionRelevantUsd, 'USD', { observedAt: s.computedAt, method: METHOD.spread })} where="register:commitment:exit-cap" labels={fl} methodHref={mh} />
                      ) : (
                        t('detail.feeNull')
                      ),
                  },
                  { label: t('col.basisMix'), value: <BasisMix mix={s.referenceBasisMix} labels={basisLabels} /> },
                  { label: t('col.routing'), value: <span data-code={s.routingSignal} className="inline-block first-letter:uppercase">{t(`price.routing.${s.routingSignal}`)}</span> },
                ]}
              />
              <p className="m-0 mt-2 text-footnote">
                {s.onerousIndicated
                  ? s.dollarHeadlineSuppressed
                    ? t('price.reasonAboveSuppressed')
                    : t('price.reasonAbove')
                  : s.realisedCommittedRate && s.sameMixListRate
                    ? t('price.reasonAtOrBelow')
                    : t('price.reasonNoComparison')}
              </p>
            </FoldRow>
          ) : null}

          {!personal && l ? (
            <FoldRow name="accounting" summary={t('detail.lease')} hint={accountingHint}>
              <KeyValueList
                bordered={false}
                className="-mx-3.5"
                items={[
                  { label: t('col.verdict'), value: <span data-code={l.verdict} className="inline-block first-letter:uppercase">{t(`enum.leaseVerdict.${l.verdict}`)}</span> },
                  { label: t('col.framework'), value: <span data-code={l.framework}>{frameworkName(l.framework)}</span> },
                  ...(l.precedent.length ? [{ label: t('col.precedent'), value: l.precedent.join(', ') }] : []),
                  ...(t.has(`lease.rationale.${l.verdict}`) ? [{ label: t('col.rationale'), value: t(`lease.rationale.${l.verdict}`) }] : []),
                  ...(l.reviewedBy && l.reviewedAt
                    ? [
                        {
                          label: t('col.reviewedAt'),
                          value: (
                            <>
                              {t('commitment.accounting.reviewed', { name: l.reviewedByName ?? '—' })} · <Stamp iso={l.reviewedAt} mode="date" />
                            </>
                          ),
                        },
                      ]
                    : []),
                ]}
              />
              {seesAccounting ? (
                <p className="m-0 mt-2 text-footnote">
                  <InlineLink href={routes.register.accounting()}>{t('commitment.accounting.open')}</InlineLink>
                </p>
              ) : null}
            </FoldRow>
          ) : null}

          {commitmentAlerts.length > 0 ? (
            <FoldRow
              name="alerts"
              summary={t('commitment.fold.alerts')}
              hint={openAlerts === 0 ? t('commitment.fold.alertsNone') : openAlerts === 1 ? t('commitment.fold.alertsOne') : t('commitment.fold.alertsMany', { n: count(openAlerts) })}
            >
              {engagement ? <p className="m-0 mb-2 text-footnote">{t('detail.alertsSuppressed')}</p> : null}
              <ul className="m-0 flex list-none flex-col p-0">
                {commitmentAlerts.map((a) => (
                  <li key={a.id} data-bucket={a.bucket} data-code={a.alertType} className="border-t border-border py-2 text-footnote first:border-t-0">
                    <p className="m-0">{t.has(`alerts.say.${a.alertType}`) ? t(`alerts.say.${a.alertType}`) : t(`alerts.type.${a.alertType}.name`)}</p>
                    <p className="m-0 text-caption text-muted-foreground">
                      <Stamp iso={a.firedAt} mode="date" />
                      {a.severity === 'critical' ? ` · ${t('alerts.severity.critical')}` : null}
                      {a.suppressedReason ? ` · ${t(`alerts.suppressed.${a.suppressedReason}`)}` : null}
                      {a.acknowledgedAt ? (
                        <span data-acknowledged-at={a.acknowledgedAt}>
                          {' · '}
                          {t('col.acknowledged')} <Stamp iso={a.acknowledgedAt} mode="date" />
                        </span>
                      ) : null}
                    </p>
                  </li>
                ))}
              </ul>
            </FoldRow>
          ) : null}

          <FoldRow name="history" summary={t('commitment.fold.history')} hint={enteredLine ?? undefined}>
            <div className="flex flex-col gap-1 text-footnote">
              {enteredLine ? <p className="m-0">{enteredLine}</p> : null}
              {!unverified && verifiedLine ? (
                <p className="m-0" data-checked-by-us={checkedByUs ? '' : undefined}>
                  {verifiedLine}
                </p>
              ) : null}
              {engagement ? <p className="m-0">{t('commitment.history.desk', { stage: root(`states.dealStage.${engagement.stage}`) })}</p> : null}
            </div>
            {groups.length ? (
              <div className="mt-2">
                {groups.map((g) => (
                  <RevisionDiff
                    key={`${g.changedBy}|${g.day}`}
                    flat
                    title={changedSentence(facts?.names.get(g.changedBy as string) ?? '—', g.changed.length, g.day)}
                    changed={g.changed}
                    labels={{ none: t('detail.revisionNone'), fields: fieldLabels, yes: TL.yes, no: TL.no, details: cm('details'), currency, words: codeWord }}
                  />
                ))}
              </div>
            ) : null}
          </FoldRow>
        </div>
      </div>
    </RegisterFrame>
  )
}

/* ── the status sentence ─────────────────────────────────────────────────────────────────── */

type StatusLine = {
  /** `data-status-line`; the terms-check states also carry it as `data-verification-line`. */
  state: string
  sentence: ReactNode
  control?: ReactNode
  /** Names what happens next (`data-sheet-next`), or says there is nothing to do (`data-sheet-nothing`). */
  next: boolean
  verification?: boolean
}

function StatusSentence({ line }: { line: StatusLine }) {
  return (
    <div
      data-status-line={line.state}
      data-verification-line={line.verification ? line.state : undefined}
      data-checked-by-us={line.state === 'checked' ? '' : undefined}
      data-sheet-next={line.next ? '' : undefined}
      data-sheet-nothing={line.next ? undefined : ''}
      className="mb-8 flex flex-wrap items-center gap-x-3 gap-y-2 text-body"
    >
      <p className="m-0 max-w-[68ch]">{line.sentence}</p>
      {line.control}
    </div>
  )
}

/* ── one closed fold: 40 px, a hairline above, the hint in words on the right ───────────── */

function FoldRow({ name, summary, hint, children }: { name: string; summary: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="border-t border-border py-2.5">
      <Fold name={name} summary={summary} hint={hint}>
        <div className="pb-2">{children}</div>
      </Fold>
    </div>
  )
}

/** Each verifiable term's stored value, by its column name. */
function rawTerms(c: CommitmentRow): Record<string, unknown> {
  return {
    amount: c.amount,
    starts_on: c.startsOn || null,
    ends_on: c.endsOn || null,
    committed_rate: c.committedRate,
    min_draw_per_period: c.minDrawPerPeriod,
    overage_rate_basis: c.overageRateBasis,
    termination_fee: c.terminationFee,
    rollover: c.rollover,
    true_up_right: c.trueUpRight,
    early_cancel_terms: c.earlyCancelTerms,
    model_locked: c.modelLocked,
    exchangeable: c.exchangeable,
    final_exchange_used: c.finalExchangeUsed,
    exchange_policy_cliff: c.exchangePolicyCliff,
    economic_structure: c.economicStructure,
    dedicated_hardware: c.dedicatedHardware,
    instrument: c.instrument,
    region: c.region,
    data_class: c.dataClass,
    scope_changeable: c.scopeChangeable,
    portable: c.portable,
    promotional: c.promotional,
  }
}

/* "Price chart →" (A-CA3, J18): only for a seat that will see a chart there — chart-entitled, and a
   published series of this commitment's instrument and region that its OWN tenant session could
   chart (`chartableSeriesIn`, codes only). An optional link: a failed read draws no link. */
async function priceChartFor(
  session: AppSession | null,
  tenant: TenantContext,
  c: { instrument: string | null; region: string | null; dataClass: string | null },
): Promise<string | null> {
  if (!c.instrument) return null
  try {
    if (!chartLinkable(await viewerOf(session))) return null
    const published = await publishedSeries()
    const card = { instrument: c.instrument, region: c.region ?? 'global', dataClass: c.dataClass }
    const candidates = candidatesOf(card, published)
    if (candidates.length === 0) return null
    return chartSeriesFor(card, published, await asRegisterTenant(tenant, (tx) => chartableSeriesIn(tx, candidates)))
  } catch (error) {
    log.warn('register.commitment.chart_link_unreadable', { error })
    return null
  }
}
