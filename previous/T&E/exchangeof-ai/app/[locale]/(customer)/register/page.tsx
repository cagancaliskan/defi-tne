/* /register — HOME (W2 F2, 24 Sep 2026; BUILD-SPEC §3.2, DECISIONS-SPEC §3.3 L2, DESIGN-DIRECTION
   T1 and AM-W2-2/3). It was a dashboard — four number boxes, a chart and a table — and it
   answered "what do I do next" last. The founder: radical simplicity, "even a dumbass must be
   able to use it", never every fact on one screen.

   So Home is three things, in this order:
     1. the title, "Home";
     2. ONE sentence, the only prose (≤ 25 words): how much of the commitments will likely go
        unused — a whole-dollar <Figure> (AM-W2-3) and the "early estimate" button — for the
        seats that decide about money (owner, finops, finance, signing officer), and only when
        there are commitments; "not enough history yet" when every forecast refused, never $0;
     3. the list of what waits for you (components/app/work-list.tsx): the count as its first
        row, then the rows — each one sentence and one button — then what waits on someone else.

   No header button, no boxes, no chart, no table. The numbers the dashboard carried live on the
   pages that own them (Commitments, Spend, Reports), one menu entry away.

   The list is the bell's list (lib/queries/work.ts, read once per request): Home's count is the
   bell's count (R14). The headline keeps its `where` id, `register:overview:expected-stranded`,
   so e2e/journeys/register.spec.ts still finds it.

   BACK FROM A SETUP STEP (W4, B1-R; w4-settings-front.md §5.2). A Home setup row opens its
   Settings sheet with `from=home`, and that sheet's last save returns here with
   `?done=<setupKey>`. Home then draws ONE status line above the list — "{step}: done." with the
   row's own title — only when the organisation's own facts say the step is done AND its row is
   gone. A row still there (a verification now waiting on compliance) says so itself, and a
   crafted `?done=` never claims a step that is not done.

   PERSONAL AND JUST ME (Round 3 Stage 2, 9 Oct 2026; plan Part 2). These two experiences have no
   Commitments entry in the menu: their commitments live here. With none yet, the list carries
   "Add a commitment" (lib/queries/work.ts); with some, one muted line under the list opens them
   ("Your commitments →", `data-home-commitments`). "Nothing needs you." then points at the Market
   or Spend — an entry of their own menu — never at a page the menu does not carry. */
import type { ReactNode } from 'react'
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { InlineLink } from '@/components/app/inline-link'
import type { RelativeLabels } from '@/components/app/relative'
import { WorkList } from '@/components/app/work-list'
import { needsSentence, renderWorkRows } from '@/components/app/work-rows'
import { EarlyEstimate } from '@/components/figure/early-estimate'
import { Figure } from '@/components/figure/figure'
import type { AlertAck } from '@/components/register/alert-inbox'
import { RegisterFrame, loadRegister } from '@/components/register/frame'
import { METHOD, moneyObs } from '@/components/register/obs'
import { fillParts } from '@/components/register/sentence'
import type { Locale } from '@/i18n/routing'
import type { CustomerRole } from '@/lib/auth/roles'
import { clock } from '@/lib/clock'
import { CUSTOMER_MENU, customerMenuOf, isCustomerRole, type MenuKey } from '@/lib/nav/customer'
import { entityViewerOf } from '@/lib/queries/auth/shell'
import { overviewView } from '@/lib/queries/register/governance'
import { SETUP_HREF, loadWork, waitingCount, type SetupFacts, type SetupKey, type WorkRow } from '@/lib/queries/work'
import { routes } from '@/lib/routes'
import { isOnePerson, type Experience } from '@/lib/ui/audience'

/** The seats that read the likely-unused headline: the ones that decide about money. */
const HEADLINE_ROLES: ReadonlySet<CustomerRole> = new Set(['owner', 'finops', 'finance', 'signing_officer', 'trader'])

/** Where "Nothing needs you." sends each seat: its own work elsewhere, always an entry of its own
 *  menu — Personal and Just me have no Commitments entry, so theirs is the Market (or Spend). */
function openKey(role: CustomerRole, experience: Experience): MenuKey {
  if (role === 'buyer_officer' || role === 'signing_officer' || role === 'trader') return 'market'
  if (role === 'engineer' || role === 'viewer') return 'spend'
  if (isOnePerson(experience)) return customerMenuOf(role, experience).includes('market') ? 'market' : 'spend'
  return 'commitments'
}

/** True when the organisation's own facts say `key` is done — the same facts the setup rows are
 *  drawn from (lib/queries/work.ts `setupRows`). */
function stepDone(key: SetupKey, f: SetupFacts): boolean {
  switch (key) {
    case 'company':
      return f.profileDone
    case 'people':
      return f.holders.sign.length > 0 || f.holders.buy.length > 0
    case 'verification':
      return f.kybLatest !== null
    case 'data':
      return f.hasData
    case 'payout':
      return f.payoutDone
    case 'finality':
      return f.signed.includes('finality')
    case 'provider_account':
      return f.buyer?.providerAccount === true
    case 'payment_method':
      return f.buyer?.paymentMethod === true
    case 'mirror_ack':
      return f.buyer?.mirrorAck === true
    case 'nda':
      return f.buyer?.nda === true
    case 'agreements':
      return f.signed.includes('telemetry_licence') && f.signed.includes('marketing_constraints')
    // Round 4 · Part 3 (lane L9): done when no invoice waits for the organisation's tax details.
    case 'invoice':
      return (f.invoicesWaiting ?? 0) === 0
  }
}

/** The step `?done=` names, when Home may say it is done: a real setup key, done by the facts,
 *  and no row of it left (§5.2). */
function doneStep(done: string | string[] | undefined, rows: readonly WorkRow[], f: SetupFacts): SetupKey | null {
  if (typeof done !== 'string' || !Object.hasOwn(SETUP_HREF, done)) return null
  const key = done as SetupKey
  if (rows.some((r) => r.kind === 'setup' && r.setup === key)) return null
  return stepDone(key, f) ? key : null
}

/** The title the step's own row carried (components/app/work-rows.tsx `setupWords`). */
const STEP_TITLE: Record<SetupKey, (f: SetupFacts) => { key: string; values?: Record<string, string> }> = {
  company: (f) => ({ key: f.personal ? 'common.work.setup.company.personalTitle' : 'common.work.setup.company.title' }),
  people: (f) => (f.personal || f.solo ? { key: 'common.work.setup.people.soloTitle', values: { org: f.org } } : { key: 'common.work.setup.people.title' }),
  verification: (f) => ({ key: f.personal ? 'common.work.setup.verification.personalTitle' : 'common.work.setup.verification.title' }),
  data: () => ({ key: 'common.work.setup.data.title' }),
  payout: () => ({ key: 'common.work.setup.payout.title' }),
  finality: () => ({ key: 'onboarding.acknowledgements.kinds.finality.name' }),
  provider_account: () => ({ key: 'common.work.setup.providerAccount.title' }),
  payment_method: () => ({ key: 'common.work.setup.paymentMethod.title' }),
  mirror_ack: () => ({ key: 'onboarding.acknowledgements.kinds.mirror_intermediation_ban.name' }),
  nda: () => ({ key: 'market-common.nav.nda' }),
  agreements: () => ({ key: 'common.work.setup.agreements.title' }),
  invoice: () => ({ key: 'common.work.setup.invoice.title' }),
}

export default async function HomePage({ params, searchParams }: PageProps<'/[locale]/register'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations()
  const page = await loadRegister(locale as Locale)
  const title = t('nav.customer.home')
  const frame = { page, current: routes.register.root, title }
  if (!page.tenant || !page.session) return <RegisterFrame {...frame}>{null}</RegisterFrame>

  const role = isCustomerRole(page.tenant.role) ? page.tenant.role : null
  const headline = role !== null && HEADLINE_ROLES.has(role)
  const [work, o] = await Promise.all([loadWork(page.session, page.tenant), headline ? overviewView(page.tenant) : Promise.resolve(null)])
  const now = clock().iso()

  /* THE ONE SENTENCE (AM-W2-3: whole dollars — an estimate is whole units). */
  let lede: ReactNode = undefined
  if (o && o.commitments > 0) {
    if (o.forecastsCounted > 0 && o.expectedStrandedUsd !== null) {
      const figure = {
        ...moneyObs(o.expectedStrandedUsd, 'USD', { observedAt: o.forecastComputedAt ?? now, methodologyVersion: 'strand-v0.1', method: METHOD.strand }),
        decimals: 0,
      }
      lede = fillParts(t.raw('register.home.likelyUnused') as string, {
        value: <Figure o={figure} where="register:overview:expected-stranded" labels={page.figureLabels} methodHref={page.methodHref} />,
        estimate: <EarlyEstimate />,
      })
    } else {
      lede = t('register.home.notEnoughHistory')
    }
  }

  const ack: AlertAck | null = page.can('register.alert.prefs')
    ? { locale: page.locale, label: t('register.alerts.gotIt'), pendingLabel: t('register.common.working'), banner: page.banner }
    : null
  const entries = renderWorkRows(work.rows, {
    t,
    locale: page.locale,
    viewer: entityViewerOf(page.session),
    now,
    relative: t.raw('common.relative') as RelativeLabels,
    surface: 'home',
    ack,
    org: work.setup.org || page.session.organizationName || '',
  })
  const n = waitingCount(work.rows)
  const finished = doneStep((await searchParams).done, work.rows, work.setup)
  const finishedTitle = finished ? STEP_TITLE[finished](work.setup) : null
  const to = role ? openKey(role, work.setup.experience) : 'commitments'
  const open = { label: t('register.home.open', { page: t(CUSTOMER_MENU[to].labelKey) }), href: CUSTOMER_MENU[to].href }
  /* Personal and Just me: their commitments, one line under the list (no menu entry carries them). */
  const commitmentsLine =
    isOnePerson(work.setup.experience) && work.setup.hasCommitments && page.can('register.read') ? (
      <p className="m-0">
        <InlineLink href={routes.register.commitments} data-home-commitments="">
          {t('register.home.yourCommitments')}
        </InlineLink>
      </p>
    ) : undefined

  return (
    <RegisterFrame {...frame} lede={lede}>
      {finishedTitle ? (
        <p role="status" data-setup-done={finished} className="m-0 mb-4 text-body">
          {t('common.work.setup.done', { step: t(finishedTitle.key, finishedTitle.values) })}
        </p>
      ) : null}
      <WorkList
        entries={entries}
        count={n}
        heading={needsSentence(t, n)}
        othersName={t('common.work.othersName')}
        open={open}
        status={work.partial ? t('common.inbox.partial') : undefined}
        after={commitmentsLine}
      />
    </RegisterFrame>
  )
}
